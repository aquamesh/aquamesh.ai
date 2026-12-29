"""Browser wrapper. All the math is in replay.py, unchanged. This only tidies files on the way in."""
import contextlib, csv, io, json, os, re, sys
import replay as r

BASE = list(r.FMT)
SLASH = re.compile(r"^\s*(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4}|\d{2})\b")
TIMES = ("%H:%M:%S", "%H:%M", "%I:%M:%S %p", "%I:%M %p", "%H:%M:%S.%f")


def norm(src, dst):
    """Any common CSV to comma-separated UTF-8."""
    b = open(src, "rb").read()
    if b[:2] == b"PK":
        r.stop("That looks like an Excel workbook. In Excel, use Save As and pick CSV, then add that file.")
    if b[:2] in (b"\xff\xfe", b"\xfe\xff"):
        t = b.decode("utf-16")
    else:
        try:
            t = b.decode("utf-8-sig")
        except UnicodeDecodeError:
            t = b.decode("cp1252", "replace")
    first = t.split("\n", 1)[0]
    d = max(",;\t", key=first.count)
    with open(dst, "w", newline="", encoding="utf-8") as f:
        if d == ",":
            f.write(t)
        else:
            w = csv.writer(f)
            for row in csv.reader(io.StringIO(t, newline=""), delimiter=d):
                w.writerow([re.sub(r"^\s*(-?\d+),(\d+)\s*$", r"\1.\2", x) for x in row] if d == ";" else row)


def order(vals):
    """day, month, ask, or None when dates aren't written 1/2/2026."""
    m = [x for x in (SLASH.match(v or "") for v in vals) if x]
    if not m:
        return None
    if any(int(x[1]) > 12 for x in m):
        return "day"
    return "month" if any(int(x[2]) > 12 for x in m) else "ask"


def use(o, example):
    """One date order for the whole file, so 03/04 can never be read both ways."""
    r.FMT[:] = BASE
    if o in ("day", "month"):
        a = "%d{0}%m" if o == "day" else "%m{0}%d"
        f = [a.format(s) + s + y + " " + t for s in "/-." for y in ("%Y", "%y") for t in TIMES]
        f.sort(key=lambda x: 0 if _ok(example, x) else 1)
        r.FMT[:] = f


def _ok(s, f):
    from datetime import datetime
    try:
        datetime.strptime((s or "").strip(), f)
        return True
    except ValueError:
        return False


def hist():
    norm("/in/h", "/w/h.csv")
    with open("/w/h.csv", newline="", encoding="utf-8") as f:
        rd = csv.reader(f)
        head = [h.strip() for h in next(rd, [])]
        low = [h.lower() for h in head]
        if len(head) < 2:
            r.stop("The sensor file needs a header row and at least two columns.")
        ti = next((i for i, h in enumerate(low) if h in ("timestamp", "time", "datetime", "date", "date/time")), 0)
        long = "tag" in low and "value" in low
        col, times, n, seen, end = {}, [], 0, {}, ""
        a, b = (low.index("tag"), low.index("value")) if long else (0, 0)
        for row in rd:
            if len(row) <= ti:
                continue
            n += 1
            end = row[ti]
            if n % 50 == 1:
                times.append(row[ti])
            if long:
                if len(row) > max(a, b):
                    k = row[a].strip()
                    seen[k] = seen.get(k, 0) + 1
                    if seen[k] % 7 == 1:
                        col.setdefault(k, []).append(row[b])
            elif n % 7 == 1:
                for i, x in enumerate(row[:len(head)]):
                    if i != ti:
                        col.setdefault(head[i], []).append(x)
    tags = []
    for k, v in col.items():
        if not k:
            continue
        g = [x for x in map(r.num, v) if x is not None]
        words = {x.strip() for x in v if x.strip()}
        if len(g) > .5 * len([x for x in v if x.strip()] or [1]):
            tags.append(dict(tag=k, lo=r.pct(g, .02), mid=r.pct(g, .5), hi=r.pct(g, .98)))
        else:
            tags.append(dict(tag=k, text=True, n=len(words)))
    return dict(tags=tags, rows=n, order=order(times), first=times[0] if times else "", last=end)


def log():
    norm("/in/l", "/w/l.csv")
    with open("/w/l.csv", newline="", encoding="utf-8") as f:
        rows = [x for x in csv.reader(f) if any(c.strip() for c in x)]
    if len(rows) < 2:
        r.stop("The downtime log needs a header row and at least one entry.")
    return dict(head=[h.strip() for h in rows[0]], rows=rows[1:20001], order=order([c for x in rows[1:2000] for c in x]))


def clean_log(m, o):
    from datetime import timedelta
    with open("/w/l.csv", newline="", encoding="utf-8") as f:
        rows = [x for x in csv.reader(f) if any(c.strip() for c in x)][1:]
    g = lambda row, k: row[m[k]].strip() if m.get(k) is not None and m[k] >= 0 and m[k] < len(row) else ""
    use(o, next((g(x, "start") for x in rows if g(x, "start")), ""))
    with open("/w/log.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["start", "end", "step", "reason", "type"])
        for x in rows:
            st = m["steps"].get(g(x, "step"), "")
            if st == "-":                                      # equipment that isn't part of this line
                continue
            a = r.when(g(x, "start"))
            b = r.when(g(x, "end"))
            if not b and a and m.get("mins", -1) >= 0:
                v = r.num(g(x, "mins"))
                b = a + timedelta(minutes=v) if v else None
            ty = m["types"].get(g(x, "type") or g(x, "reason"), "stop")
            iso = lambda t: t.strftime("%Y-%m-%d %H:%M:%S") if t else ""
            w.writerow([iso(a), iso(b), st, g(x, "reason"), ty])


def run(q):
    spec = q["spec"]
    json.dump(spec, open("/w/plant.json", "w", encoding="utf-8"), ensure_ascii=False)
    args = ["replay.py", "run", "/w/plant.json", "/w/h.csv", "--out", "/w/out", "--sold-out", q["sold"]]
    if q.get("log"):
        clean_log(q["log"], q.get("order"))
        args += ["--log", "/w/log.csv"]
    use(q.get("order"), q.get("first"))
    sys.argv = args
    r.main()
    return dict(results=json.load(open("/w/out/results.json", encoding="utf-8")), html=open("/w/out/replay.html", encoding="utf-8").read())


def call(name, arg):
    out = io.StringIO()
    try:
        with contextlib.redirect_stdout(out):
            v = dict(hist=hist, log=log, run=run)[name](*([json.loads(arg)] if arg else []))
        return json.dumps(dict(ok=True, v=v), ensure_ascii=False)
    except SystemExit:
        return json.dumps(dict(ok=False, error=out.getvalue().replace("STOPPED: ", "").strip()), ensure_ascii=False)
    except MemoryError:
        return json.dumps(dict(ok=False, error="This file is too big for the browser. Export fewer sensors, or one reading every 5 minutes."))


os.makedirs("/w", exist_ok=True)
