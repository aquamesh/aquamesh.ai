#!/usr/bin/env python3
"""Replay a plant's history and show what held output back. Standard library only.

historian.csv can also be a folder of CSV files, such as one export a week.

  python3 replay.py tags   historian.csv
  python3 replay.py check  plant.json historian.csv [--log downtime.csv]
  python3 replay.py run    plant.json historian.csv [--log downtime.csv] [--out results] [--sold-out yes|no] [--margin 0.12]

plant.json is described in references/plant-file.md.
"""
import argparse, bisect, csv, json, math, os, random, statistics as st, sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta

FMT = ["%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M:%S", "%m/%d/%Y %H:%M:%S", "%m/%d/%Y %H:%M", "%m/%d/%Y %I:%M:%S %p",
       "%m/%d/%Y %I:%M %p", "%d/%m/%Y %H:%M", "%d-%b-%y %H:%M:%S", "%d-%b-%Y %H:%M:%S", "%d-%b-%y %H:%M"]


def stop(m):
    print("STOPPED: " + m)
    sys.exit(2)


def when(s, fmt=None):
    s = (s or "").strip()
    if fmt:
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        pass
    for f in FMT:
        try:
            return datetime.strptime(s, f)
        except ValueError:
            pass
    return None


def num(s):
    try:
        v = float(str(s).replace(",", ""))
        return v if math.isfinite(v) else None
    except ValueError:
        return None


def pct(v, q):
    v = sorted(v)
    return v[min(len(v) - 1, int(q * len(v)))] if v else None


def load(path, plant):
    """Wide (timestamp + one column a tag) or long (timestamp, tag, value). Returns grid minutes, start, {tag: list}."""
    fmt = plant.get("time_format")
    files = [path]
    if os.path.isdir(path):
        files = sorted(os.path.join(path, x) for x in os.listdir(path) if x.lower().endswith(".csv") and not x.startswith("."))
        if not files:
            stop("There are no CSV files in the historian folder.")
    ptag, data, bad, n, islong = plant.get("product_tag"), defaultdict(list), 0, 0, None
    for file in files:
        with open(file, newline="", encoding="utf-8-sig") as f:
            r = csv.reader(f)
            head = [h.strip() for h in next(r, [])]
            low = [h.lower() for h in head]
            if len(head) < 2:
                stop(f"{os.path.basename(file)} needs a header row and at least two columns.")
            tcol = plant.get("time_column")
            ti = head.index(tcol) if tcol in head else next((i for i, h in enumerate(low) if h in ("timestamp", "time", "datetime", "date", "date/time")), 0)
            long = "tag" in low and "value" in low
            if islong not in (None, long):
                stop("The historian files use different layouts. Export them all the same way.")
            islong = long
            a, b = (low.index("tag"), low.index("value")) if islong else (0, 0)
            for row in r:
                if len(row) <= ti:
                    continue
                n += 1
                t = when(row[ti], fmt)
                if t is None:
                    bad += 1
                    continue
                if islong:
                    if len(row) > max(a, b):
                        data[row[a].strip()].append((t, row[b]))
                else:
                    for i, x in enumerate(row[:len(head)]):
                        if i != ti:
                            data[head[i]].append((t, x))
    if n == 0 or bad > .05 * n:
        stop(f"{bad} of {n} timestamps could not be read. Set \"time_format\" in the plant file, such as \"%d/%m/%Y %H:%M\".")
    every = sorted({t for v in data.values() for t, _ in v})
    if len(every) < 100:
        stop("Too few readings. At least two weeks is needed for a useful result.")
    gaps = sorted((y - x).total_seconds() / 60 for x, y in zip(every, every[1:]))
    dt = plant.get("grid_minutes") or max(1, min(60, round(gaps[len(gaps) // 2])))
    dt = next((d for d in (1, 2, 5, 10, 15, 20, 30, 60) if d >= dt), 60)
    if islong:
        dt = max(dt, 5)
    t0 = every[0].replace(second=0, microsecond=0)
    N = int((every[-1] - t0).total_seconds() / 60 // dt) + 1
    out = {}
    for tag, v in data.items():
        v.sort(key=lambda x: x[0])
        col = [None] * N
        if tag == ptag:
            for t, x in v:
                col[int((t - t0).total_seconds() / 60 // dt)] = x.strip() or None
        else:
            s, c = [0.] * N, [0] * N
            for t, x in v:
                y = num(x)
                if y is not None:
                    i = int((t - t0).total_seconds() / 60 // dt)
                    s[i] += y
                    c[i] += 1
            col = [s[i] / c[i] if c[i] else None for i in range(N)]
        last, age = None, 0                                # carry short gaps forward, 30 minutes at most (change-only logging: 6 h)
        hold = (360 if islong else 30) // dt
        for i in range(N):
            if col[i] is not None:
                last, age = col[i], 0
            else:
                age += 1
                if last is not None and age <= hold:
                    col[i] = last
        out[tag] = col
    return dt, t0, N, out


class Plant:
    def __init__(s, spec, path, logpath):
        s.spec, s.warn = spec, []
        s.dt, s.t0, s.N, s.d = load(path, spec)
        s.steps = {x["id"]: x for x in spec.get("steps", [])}
        s.tanks = {x["id"]: x for x in spec.get("tanks", [])}
        need = [(x["id"], x.get("rate_tag")) for x in s.steps.values()] + [(x["id"], x["level_tag"]) for x in s.tanks.values() if x.get("level_tag")]
        miss = [f"{i}: {t}" for i, t in need if t not in s.d]
        if miss:
            stop("These tags are not in the historian file. Fix the match before running: " + "; ".join(miss))
        for x in s.steps.values():
            for k in ("from", "to"):
                if x.get(k) and x[k] not in s.tanks:
                    stop(f"{x['id']} points to tank {x[k]}, which is not in the plant file.")
        s.final = [x for x in s.steps.values() if x.get("final")]
        if not s.final:
            stop("Mark the last step of the line with \"final\": true.")
        for x in s.steps.values():
            for g in ("settings", "utilities", "health_tags"):
                for y in list(x.get(g, [])):
                    if y["tag"] not in s.d:
                        s.warn.append(f"{y['tag']} ({x['name']}) is not in the historian file, so it was left out.")
                        x[g].remove(y)
        s.prod = s.d.get(spec.get("product_tag")) or [None] * s.N
        s.per = 1 if spec.get("rate_per", "min") == "min" else 1 / 60       # rate -> per minute
        s.rate = {k: [None if v is None else v * s.per for v in s.d[x["rate_tag"]]] for k, x in s.steps.items()}
        s.level = {k: s.pctlevel(x) for k, x in s.tanks.items() if x.get("level_tag")}
        s.caps()
        s.events(logpath)

    def pctlevel(s, x):
        v = s.d[x["level_tag"]]
        full = x.get("level_full", 100)
        return [None if y is None else 100 * y / full for y in v]

    def caps(s):
        s.cap = {}
        for k in s.steps:
            by = defaultdict(list)
            top = pct([v for v in s.rate[k] if v is not None], .98) or 0
            for v, p in zip(s.rate[k], s.prod):
                if v is not None and top and v > .3 * top:
                    by[p].append(v)
            allv = [v for g in by.values() for v in g]
            if len(allv) < 30:
                stop(f"{k} ({s.steps[k]['name']}) hardly ever runs in this file. Check that {s.steps[k]['rate_tag']} is its rate.")
            lim = s.steps[k].get("rated")
            c = {p: pct(g, .95) if len(g) >= 100 else pct(allv, .95) for p, g in by.items()}
            c["*"] = pct(allv, .95)
            if lim and c["*"] > 1.15 * lim * s.per:
                s.warn.append(f"{s.steps[k]['name']} runs above its stated rating. Check the rating or the units.")
            s.cap[k] = c

    def C(s, k, i):
        return s.cap[k].get(s.prod[i], s.cap[k]["*"])

    def events(s, path):
        s.ev = []
        s.at = {k: [None] * s.N for k in s.steps}
        if not path:
            s.warn.append("No downtime log, so stops are listed without reasons.")
            return
        names = {}
        for k, x in s.steps.items():
            for n in [k, x["name"], *x.get("aliases", [])]:
                names[n.lower().strip()] = k
        with open(path, newline="", encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))
        skip = 0
        for r in rows:
            r = {(k or "").lower().strip(): (v or "").strip() for k, v in r.items() if isinstance(v, (str, type(None)))}
            a, b, k = when(r.get("start"), s.spec.get("log_time_format") or s.spec.get("time_format")), when(r.get("end"), s.spec.get("log_time_format") or s.spec.get("time_format")), names.get(r.get("step", "").lower())
            if not (a and b and k and b > a):
                skip += 1
                continue
            typ = r.get("type", "stop").lower() or "stop"
            i, j = max(0, int((a - s.t0).total_seconds() / 60 // s.dt)), min(s.N, math.ceil((b - s.t0).total_seconds() / 60 / s.dt))
            if j <= i:
                continue
            e = dict(i=i, j=j, step=k, reason=r.get("reason") or "No reason given", type=typ)
            s.ev.append(e)
            for t in range(i, j):
                o = s.at[k][t]
                if o is None or (o["j"] - o["i"]) < (j - i):
                    s.at[k][t] = e
        if skip:
            s.warn.append(f"{skip} of {len(rows)} log rows were skipped: unknown step name, or a start or end time that could not be read.")

    def T(s, i):
        return (s.t0 + timedelta(minutes=i * s.dt)).strftime("%Y-%m-%d %H:%M")

    # ---- what a step was doing, looking only at that step
    def local(s, k, i):
        """None = running at its proven rate or no data; else (kind, label)."""
        v, x = s.rate[k][i], s.steps[k]
        if v is None:
            return None
        c = s.C(k, i)
        e = s.at[k][i]
        if v >= .95 * c:
            return None
        if e:
            if e["type"] == "no_orders":
                return "no_orders", e["reason"]
            if e["type"] == "cleaning":
                std = x.get("cleaning_standard_min")
                over = std and (i - e["i"]) * s.dt >= std
                return ("clean_over", "Cleaning past its standard time") if over else ("cleaning", "Cleaning")
            return ("planned" if e["type"] == "planned" else "stop"), e["reason"]
        for u in x.get("utilities", []):
            y = s.d[u["tag"]][i]
            if y is not None and ((u.get("max") is not None and y > u["max"]) or (u.get("min") is not None and y < u["min"])):
                return "utility", f"{u.get('name', u['tag'])} outside its limit"
        return ("stop", "Stop with no reason logged") if v < .1 * c else ("slow", "Ran below its proven rate")

    def starved(s, k, i):
        t = s.steps[k].get("from")
        L = s.level.get(t)
        return bool(L and L[i] is not None and L[i] <= s.tanks[t].get("low", 8))

    def full(s, k, i):
        t = s.steps[k].get("to")
        L = s.level.get(t)
        return bool(L and L[i] is not None and L[i] >= s.tanks[t].get("high", 85))

    def blame(s, k, i, depth=0):
        """Share the shortfall at step k, time i, between causes: {(step, kind, label): share}."""
        if depth > 8:
            return {(k, "unknown", "Could not be traced"): 1.}
        e = s.at[k][i]
        if not s.starved(k, i) or (e and e["type"] in ("no_orders", "cleaning", "planned", "stop")):
            w = s.local(k, i)
            if w and w[0] == "slow" and s.full(k, i):
                w = ("downstream", "Waiting on what comes next")
            return {(k, *w): 1.} if w else {(k, "unknown", "Could not be traced"): 1.}
        up = [x["id"] for x in s.steps.values() if x.get("to") == s.steps[k]["from"]]
        if not up:
            return {(k, "supply", f"{s.tanks[s.steps[k]['from']]['name']} ran empty"): 1.}
        key = (k, i * s.dt // 30)
        if key in s.memo:
            return s.memo[key]
        s.memo[key] = {(k, "unknown", "Could not be traced"): 1.}
        L = s.level[s.steps[k]["from"]]
        a = max(0, i - 24 * 60 // s.dt)
        peak = max((L[t] or 0) for t in range(a, i + 1))
        a = max(t for t in range(a, i + 1) if (L[t] or 0) >= peak - 3)      # the last time the tank was as full as it got
        got = defaultdict(float)
        for u in up:
            for t in range(a, i + 1):
                v = s.rate[u][t]
                if v is None or s.full(u, t):
                    continue
                gap = s.C(u, t) - v
                if gap <= .05 * s.C(u, t):
                    continue
                if s.starved(u, t):
                    for c, q in s.blame(u, t, depth + 1).items():
                        got[c] += q * gap
                else:
                    w = s.local(u, t)
                    if w:
                        got[(u, *w)] += gap
        tot = sum(got.values())
        if tot:
            r = {c: q / tot for c, q in got.items()}
        else:
            slow = min(up, key=lambda u: s.C(u, i))
            r = {(slow, "capacity", "Running flat out, but too slow for the next step"): 1.}
        s.memo[key] = r
        return r

    def ledger(s):
        s.memo = {}
        lost, hours, days = defaultdict(float), defaultdict(float), defaultdict(lambda: defaultdict(float))
        s.track = [None] * s.N
        s.lossat = [0.] * s.N
        nodata = made = 0
        proven = 0.
        for f in s.final:
            k = f["id"]
            for i in range(s.N):
                v = s.rate[k][i]
                if v is None:
                    nodata += 1
                    continue
                c = s.C(k, i)
                made += v * s.dt
                proven += c * s.dt
                gap = (c - v) * s.dt
                if v >= .95 * c:
                    continue
                b = s.blame(k, i)
                for cause, q in b.items():
                    lost[cause] += q * gap
                    hours[cause] += q * s.dt / 60
                    days[cause][i * s.dt // 1440] += q * gap
                top = max(b, key=b.get)
                if gap > s.lossat[i]:
                    s.track[i], s.lossat[i] = top, gap
        s.made, s.proven = made, proven
        s.nodata = nodata / (s.N * len(s.final))
        names = lambda c: s.steps[c[0]]["name"]
        aside = {c: v for c, v in lost.items() if c[1] in ("no_orders", "planned")}
        real = {c: v for c, v in lost.items() if c not in aside}
        tot = sum(real.values()) or 1
        s.lost = tot if real else 0
        rows = [dict(step=c[0], step_name=names(c), kind=c[1], cause=c[2], lost=round(v), share=round(v / tot, 3), hours=round(hours[c], 1),
                     worst_days=[(s.t0 + timedelta(days=int(d))).strftime("%Y-%m-%d") for d, _ in sorted(days[c].items(), key=lambda x: -x[1])[:3]],
                     tags=[s.steps[c[0]]["rate_tag"]] + ([s.tanks[s.steps[c[0]]["to"]].get("level_tag")] if s.steps[c[0]].get("to") else []))
                for c, v in sorted(real.items(), key=lambda x: -x[1])]
        s.key = {(r["step"], r["kind"], r["cause"]): n for n, r in enumerate(rows)}
        return rows, [dict(cause=c[2], kind=c[1], step_name=names(c), hours=round(hours[c], 1), output_not_made=round(v)) for c, v in aside.items()]

    # ---- does the data agree with the drawing?
    def drawing(s):
        W = 60 // s.dt or 1
        res, notes = {}, []
        for k, x in s.tanks.items():
            if k not in s.level or not x.get("volume"):
                notes.append(f"{x['name']}: no level tag or volume, so its flows could not be checked.")
                continue
            ins = [(s.d.get(t), s.per) for t in x["in"]] if "in" in x else [(s.d[y["rate_tag"]], s.per * y.get("makes", 1)) for y in s.steps.values() if y.get("to") == k]
            outs = [(s.d.get(t), s.per) for t in x["out"]] if "out" in x else [(s.d[y["rate_tag"]], s.per * y.get("uses", 1)) for y in s.steps.values() if y.get("from") == k]
            if not ins or not outs or any(v is None for v, _ in ins + outs):
                notes.append(f"{x['name']}: a flow in or out has no meter in the file, so it could not be checked.")
                continue
            L, tries = s.level[k], []
            for off in (0, 1):                                  # level may be logged just before or just after the flow it goes with
                r, thru = [], 0
                for a in range(0, s.N - W - 1, W):
                    rng = range(a + off, a + off + W)
                    if L[a] is None or L[a + W] is None or any(v[t] is None for v, _ in ins + outs for t in rng):
                        r.append(None)
                        continue
                    q = sum(v[t] * f for v, f in ins for t in rng) * s.dt
                    o = sum(v[t] * f for v, f in outs for t in rng) * s.dt
                    thru += o
                    r.append((L[a + W] - L[a]) / 100 * x["volume"] - (q - o))
                good = [abs(v) for v in r if v is not None]
                tries.append((st.median(good) if good else 1e99, off, r, thru))
            _, _, r, thru = min(tries, key=lambda z: z[:2])
            ok = [v for v in r if v is not None]
            if len(ok) < 100 or not thru:
                continue
            med = st.median(ok)
            mad = 1.4826 * st.median(abs(v - med) for v in ok) or 1e-9
            low = sorted(ok, key=abs)[:len(ok) // 2]
            sig = 1.4826 * st.median(abs(v) for v in low) * 2 or 1e-9        # noise from the quiet half, so a frequent leak can't hide itself
            res[k] = dict(r=r, sig=min(mad, sig), gap=sum(ok) / thru)
        out, paired = [], set()
        for a in res:
            for b in res:
                if a == b:
                    continue
                A, B = res[a], res[b]
                hit = [(x, y) for x, y in zip(A["r"], B["r"]) if x is not None and y is not None and x < -4 * A["sig"] and y > 4 * B["sig"]]
                loses = sum(1 for x, y in zip(A["r"], B["r"]) if x is not None and y is not None and x < -4 * A["sig"])
                joined = any({x.get("from"), x.get("to")} == {a, b} for x in s.steps.values())
                if joined or len(hit) < 12 or len(hit) < .5 * loses:
                    continue
                va, vb = -sum(x for x, _ in hit), sum(y for _, y in hit)
                if .6 < va / vb < 1.67:
                    paired |= {a, b}
                    out.append(dict(type="hidden_connection", tanks=[a, b], text=f"{s.tanks[a]['name']} loses liquid at the same times {s.tanks[b]['name']} gains about the same amount, and the drawing shows no connection between them.",
                                    hours_seen=len(hit), amount=round((va + vb) / 2), tags=[s.tanks[a]["level_tag"], s.tanks[b]["level_tag"]], check="Walk the line between them. Look for an open or passing valve, a shared drain, or an undrawn pipe."))
        for k, x in res.items():
            if k not in paired and abs(x["gap"]) > .04:
                out.append(dict(type="does_not_balance", tanks=[k], text=f"{s.tanks[k]['name']}: metered flows miss the level change by {abs(x['gap']) * 100:.0f}% of what passes through ({'more' if x['gap'] > 0 else 'less'} liquid than the meters say).",
                                tags=[s.tanks[k]["level_tag"]], check="Check the meters and tank volume, then look for a flow that isn't on the drawing."))
        s.balance = [dict(tank=k, name=s.tanks[k]["name"], miss_pct=round(100 * x["gap"], 1)) for k, x in res.items()]
        return out, notes

    # ---- settings in use when the step ran better, like for like
    def unlock(s, rows):
        out = []
        for k, x in s.steps.items():
            for q in x.get("settings", []):
                y = s.d[q["tag"]]
                blk = defaultdict(list)
                for i in range(s.N):
                    v = s.rate[k][i]
                    if v is None or y[i] is None or v < .3 * s.C(k, i) or s.at[k][i] or s.starved(k, i) or s.full(k, i):
                        continue
                    w = s.local(k, i)
                    if w and w[0] == "utility":
                        continue
                    blk[(i * s.dt // 480, s.prod[i])].append((y[i], v, i))
                B = [(st.median(a for a, _, _ in g), st.fmean(b for _, b, _ in g), p, d, g[0][2]) for (d, p), g in blk.items() if len(g) >= max(3, 60 // s.dt)]
                if len(B) < 24:
                    continue
                diffs, halves, n = [], [], 0
                conf = {}
                lo_all, hi_all = [], []
                for p in sorted({b[2] for b in B}, key=str):
                    g = [b for b in B if b[2] == p]
                    if len(g) < 12:
                        continue
                    m = st.median(b[0] for b in g)
                    lo, hi = [b for b in g if b[0] <= m], [b for b in g if b[0] > m]
                    if len(lo) < 5 or len(hi) < 5:
                        continue
                    lo_all += lo
                    hi_all += hi
                    diffs.append((lo, hi))
                    mid = s.N * s.dt / 480 / 2
                    for test in (lambda b: b[3] < mid, lambda b: b[3] >= mid):
                        a, c = [b[1] for b in lo if test(b)], [b[1] for b in hi if test(b)]
                        if a and c:
                            halves.append(st.fmean(a) - st.fmean(c))
                if not diffs:
                    continue
                D = lambda sets: sum(len(a) + len(b) for a, b in sets) and sum((st.fmean(x[1] for x in a) - st.fmean(x[1] for x in b)) * (len(a) + len(b)) for a, b in sets) / sum(len(a) + len(b) for a, b in sets)
                d = D(diffs)
                R = random.Random(7)
                boot = sorted(D([(R.choices(a, k=len(a)), R.choices(b, k=len(b))) for a, b in diffs]) for _ in range(600))
                lo5, hi5 = boot[15], boot[584]
                cap = s.cap[k]["*"]
                if lo5 * hi5 <= 0 or any(h * d <= 0 for h in halves) or abs(d) < .02 * cap:
                    continue
                best, other = (lo_all, hi_all) if d > 0 else (hi_all, lo_all)
                for o in x.get("settings", []) + x.get("utilities", []):
                    if o["tag"] != q["tag"]:
                        z = s.d[o["tag"]]
                        a, c = [z[b[4]] for b in best if z[b[4]] is not None], [z[b[4]] for b in other if z[b[4]] is not None]
                        sd = st.pstdev(a + c) if len(a + c) > 5 else 0
                        if a and c and sd and abs(st.fmean(a) - st.fmean(c)) > .5 * sd:
                            conf[o["tag"]] = o.get("name", o["tag"])
                f = 1 / s.per
                loss = next((r["lost"] for r in rows if r["step"] == k and r["kind"] in ("slow", "capacity")), 0)
                out.append(dict(step=k, step_name=x["name"], setting=q.get("name", q["tag"]), tag=q["tag"], unit=q.get("unit", ""), better_when="lower" if d > 0 else "higher",
                                already_ran=[round(pct([b[0] for b in best], .1), 1), round(pct([b[0] for b in best], .9), 1)], rate_gain=round(abs(d) * f, 2), rate_gain_low=round(min(abs(lo5), abs(hi5)) * f, 2), rate_gain_high=round(max(abs(lo5), abs(hi5)) * f, 2),
                                rate_gain_pct=round(100 * abs(d) / cap, 1), periods_compared=len(lo_all) + len(hi_all), output_this_step_cost=loss, also_different=list(conf.values()),
                                holds_output_back=loss > 0))
        return sorted(out, key=lambda r: -r["output_this_step_cost"])

    # ---- was there a warning before the big stops?
    def warnings(s):
        out, H = [], 60 // s.dt or 1
        nh = s.N // H
        for k, x in s.steps.items():
            by = defaultdict(list)
            for e in s.ev:
                if e["step"] == k and e["type"] == "stop" and (e["j"] - e["i"]) * s.dt >= 60:
                    by[e["reason"]].append(e)
            for reason, E in by.items():
                E = [e for e in E if e["i"] * s.dt > 8 * 1440]
                if len(E) < 3:
                    continue
                for q in x.get("health_tags", []):
                    y, v = s.d[q["tag"]], s.rate[k]
                    hr = []
                    for a in range(nh):
                        g = [y[t] for t in range(a * H, a * H + H) if y[t] is not None and v[t] is not None and v[t] > .5 * s.C(k, t)]
                        hr.append(st.fmean(g) if len(g) >= H / 3 else None)
                    al, runlen, first = [], 0, None
                    for a in range(168, nh):
                        base = [z for z in hr[a - 168:a - 24] if z is not None]
                        if hr[a] is None or len(base) < 40:
                            continue
                        m = st.median(base)
                        sg = max(1.4826 * st.median(abs(z - m) for z in base), .01 * abs(m), 1e-9)
                        if abs(hr[a] - m) > 5 * sg:
                            runlen += 1
                            first = first if first is not None else a
                            if runlen >= 3:
                                if not al or al[-1][1] < a - 24 or any(al[-1][1] * H < e["i"] <= a * H for e in E):
                                    al.append([a, a])       # counted from when it was confirmed, not from hindsight
                                al[-1][1] = a
                        else:
                            runlen, first = 0, None
                    hit, used = [], set()
                    for e in E:
                        c = [n for n, (a, b) in enumerate(al) if a * H < e["i"] and b * H >= e["i"] - 12 * H]
                        if c:
                            n = c[-1]
                            used.add(n)
                            hit.append(dict(start=s.T(e["i"]), warned=s.T(min(s.N - 1, al[n][0] * H + H)), hours_before=round((e["i"] - al[n][0] * H - H) * s.dt / 60, 1)))
                    hit = [h for h in hit if h["hours_before"] > 0]
                    false = len(al) - len(used)
                    if len(hit) >= max(2, .6 * len(E)) and false <= len(E):
                        out.append(dict(step=k, step_name=x["name"], stop=reason, tag=q["tag"], sign=q.get("name", q["tag"]), stops=len(E), warned=len(hit), typical_hours_before=round(st.median(h["hours_before"] for h in hit), 1),
                                        false_alarms=false, days=round(s.N * s.dt / 1440), hours_stopped=round(sum((e["j"] - e["i"]) * s.dt / 60 for e in E), 1), examples=hit))
        return out

    def quality(s):
        out = []
        for k, x in s.steps.items():
            for q in x.get("health_tags", []) + x.get("utilities", []):
                s.flat(q["tag"], q.get("name", q["tag"]), out)
        for k, x in s.tanks.items():
            if x.get("level_tag"):
                s.flat(x["level_tag"], x["name"] + " level", out)
                L = [v for v in s.level[k] if v is not None]
                if L and (max(L) > 115 or min(L) < -10):
                    out.append(f"{x['name']} level goes outside 0–100%. Set \"level_full\" to the reading when full.")
        for k, x in s.steps.items():
            n = sum(v is None for v in s.rate[k]) / s.N
            if n > .02:
                out.append(f"{x['name']} has no rate reading for {n * 100:.0f}% of the time.")
        for e in s.ev:
            if e["type"] == "stop" and (e["j"] - e["i"]) * s.dt >= 60:
                g = [s.rate[e["step"]][t] for t in range(e["i"], e["j"]) if s.rate[e["step"]][t] is not None]
                e["ran"] = bool(g) and st.fmean(g) > .5 * s.C(e["step"], e["i"])
        E = [e for e in s.ev if "ran" in e]
        if E and sum(e["ran"] for e in E) > .2 * len(E):
            out.append(f"{sum(e['ran'] for e in E)} of {len(E)} long stops in the log happen while the historian shows the step running. The two clocks may not match.")
        return out

    def flat(s, tag, name, out):
        v, run_, best, at = s.d[tag], 1, 1, 0
        for i in range(1, s.N):
            run_ = run_ + 1 if v[i] is not None and v[i] == v[i - 1] else 1
            if run_ > best:
                best, at = run_, i
        if best * s.dt >= 720 and len({z for z in v if z is not None}) > 20:
            out.append(f"{name} ({tag}) reads exactly the same for {best * s.dt / 60:.0f} hours up to {s.T(at)}. The sensor or logger may be stuck.")


def frames(s, rows):
    """Hourly pictures for the replay."""
    W = max(1, 60 // s.dt)
    F = []
    for a in range(0, s.N - W + 1, W):
        c, g = Counter(), 0.
        for t in range(a, a + W):
            if s.track[t]:
                c[s.track[t]] += s.lossat[t]
        avg = lambda v: (lambda g: round(st.fmean(g), 1) if g else None)([v[t] for t in range(a, a + W) if v[t] is not None])
        top = c.most_common(1)[0][0] if c else None
        n = s.key.get(top, -2 if top else -1)              # -1 = running well, -2 = no orders or planned
        F.append([n, round(sum(c.values())), [avg([None if v is None else 100 * v / s.C(k, t) for t, v in [(t, s.rate[k][t]) for t in range(a, a + W)]]) if 0 else
                  (lambda g: round(st.fmean(g)) if g else None)([100 * s.rate[k][t] / s.C(k, t) for t in range(a, a + W) if s.rate[k][t] is not None]) for k in s.steps],
                  [(lambda z: None if z is None else round(z))(avg(s.level[k])) if k in s.level else None for k in s.tanks]])
    return F


def tags(path):
    dt, t0, N, d = load(path, {})
    print(f"{len(d)} tags, {N} rows of {dt} minutes from {t0}")
    print("tag | lowest | typical | highest | share at zero | share missing")
    for k, v in d.items():
        g = [x for x in v if x is not None]
        if g:
            top = pct(g, .98)
            print(f"{k} | {pct(g, .02):.4g} | {st.median(g):.4g} | {top:.4g} | {sum(abs(x) < .01 * abs(top) for x in g) / len(g):.0%} | {1 - len(g) / N:.0%}")
        else:
            print(f"{k} | no numbers (text, such as a product name)")


def main():
    if sys.argv[1:2] == ["tags"] and len(sys.argv) == 3:
        try:
            return tags(sys.argv[2])
        except OSError as e:
            stop(str(e))
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("mode", choices=("check", "run"))
    p.add_argument("plant")
    p.add_argument("historian")
    p.add_argument("--log")
    p.add_argument("--out", default="results")
    p.add_argument("--sold-out", choices=("yes", "no", "unknown"), default="unknown")
    p.add_argument("--margin", type=float)
    a = p.parse_args()
    try:
        spec = json.load(open(a.plant, encoding="utf-8"))
    except (OSError, ValueError) as e:
        stop(f"Could not read the plant file: {e}")
    try:
        s = Plant(spec, a.historian, a.log)
    except (OSError, KeyError) as e:
        stop(f"Missing file or field: {e}")
    days = s.N * s.dt / 1440
    if days < 14:
        s.warn.append(f"Only {days:.0f} days of data. Treat every result as a first look.")
    q = s.quality()
    if a.mode == "check":
        s.drawing()
    if a.mode == "check":
        print(json.dumps(dict(from_=s.T(0), to=s.T(s.N - 1), days=round(days, 1), minutes_per_reading=s.dt,
            steps=[dict(id=k, name=x["name"], tag=x["rate_tag"], proven_rate=round(s.cap[k]["*"] / s.per, 1), running_share=round(sum(1 for v in s.rate[k] if v and v > .1 * s.cap[k]["*"]) / s.N, 2)) for k, x in s.steps.items()],
            tanks=[dict(id=k, name=s.tanks[k]["name"], tag=s.tanks[k]["level_tag"], typical=[round(pct([v for v in L if v is not None], .1) or 0), round(pct([v for v in L if v is not None], .9) or 0)]) for k, L in s.level.items()],
            tags_not_used=sorted(set(s.d) - set(json.dumps(spec).replace('"', " ").replace(",", " ").split()))[:60], tank_balance=getattr(s, "balance", []), log_events=len(s.ev), warnings=s.warn + q), indent=1, ensure_ascii=False))
        return
    rows, aside = s.ledger()
    draw, notes = s.drawing()
    unl, warn = s.unlock(rows), s.warnings()
    lossless = s.lost < .03 * s.proven
    res = dict(plant=spec.get("name", "Plant"), unit=spec.get("output_unit", "units"), start=s.T(0), end=s.T(s.N - 1), days=round(days, 1),
        summary=dict(made=round(s.made), made_if_always_at_proven_rate=round(s.proven), lost=round(s.lost), lost_pct_of_proven=round(100 * s.lost / s.proven, 1), little_held_back=lossless, no_data_share=round(s.nodata, 3)),
        proven_rate_note="Proven rate = the 95th percentile of each step's own running rate for that product. Not a nameplate or theoretical rate.",
        lost_output=rows[:12], not_counted=aside, drawing_check=draw, drawing_not_checked=notes, setting_to_trial=unl, early_warning=warn, data_notes=s.warn + q, sold_out=a.sold_out,
        caution="Causes overlap. Fixing one usually returns less than its line shows, because the next limit takes over. Don't add lines together as a savings claim.")
    if a.margin is not None:
        if a.sold_out == "yes" and a.margin > 0:
            for r in rows:
                r["margin_lost"] = round(r["lost"] * a.margin)
        else:
            res["data_notes"].append("No money value shown: extra output is only worth its margin if the plant can sell it.")
    os.makedirs(a.out, exist_ok=True)
    json.dump(res, open(os.path.join(a.out, "results.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    view = dict(res, not_connected=spec.get("not_connected", []), steps=[dict(id=k, name=x["name"], frm=x.get("from"), to=x.get("to"), sheet=x.get("sheet")) for k, x in s.steps.items()], tanks=[dict(id=k, name=x["name"]) for k, x in s.tanks.items()], frames=frames(s, rows))
    tpl = os.path.join(os.path.dirname(os.path.abspath(__file__)), "replay.html")
    if os.path.exists(tpl):
        html = open(tpl, encoding="utf-8").read().replace("__DATA__", json.dumps(view, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c"))
        open(os.path.join(a.out, "replay.html"), "w", encoding="utf-8").write(html)
    print(json.dumps(res, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
