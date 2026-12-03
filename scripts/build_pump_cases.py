#!/usr/bin/env python3
"""Build one page per pump-monitoring case study: case-studies/pump-<id>.html.
Photo credits come from assets/case-studies/pumps/credits.json (Wikimedia Commons, open licenses)."""
import json, os, sys, html
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pump_cases_data import CASES as ALL_CASES

# Only these eight are published; the rest stay in the data file but get no page.
KEEP = ['tampa', 'california', 'tarrant', 'hamilton', 'altoona', 'lift-station', 'pump-scale', 'five-plants']
CASES = [c for c in ALL_CASES if c['id'] in KEEP]

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CRED = json.load(open(os.path.join(ROOT, 'assets/case-studies/pumps/credits.json')))


def para(t):
    return t if t.lstrip().startswith('<table') else f'<p>{html.escape(t)}</p>'

def page(i):
    d = CASES[i]
    cid, kick, title, focus = d['id'], d['kicker'], d['title'], d['focus']
    stats, quote, src = d['stats'], d['quote'], d['source']
    prev_, next_ = CASES[i - 1], CASES[(i + 1) % len(CASES)]
    c = CRED[cid]
    e = html.escape
    stat_html = ''.join(f'<div><b>{e(v)}</b><span>{e(l)}</span></div>' for v, l in stats)
    secs = ''.join(f'<section><h2>{e(h)}</h2>{"".join(para(t) for t in ps)}</section>' for h, ps in d['sections'])
    facts = ''.join(f'<dt>{e(k)}</dt><dd>{e(v)}</dd>' for k, v in d['facts'])
    q = f'<blockquote>&ldquo;{e(quote[0])}&rdquo;<cite>{e(quote[1])}</cite></blockquote>' if quote else ''
    take = f'<div class="take"><h2>What it means for a water utility</h2><p>{e(d["takeaway"])}</p></div>'
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)} | AquaMesh</title>
<meta name="description" content="{e(d['summary'][:155])}" />
<link rel="canonical" href="https://aquamesh.ai/case-studies/pump-{cid}.html" />
<meta property="og:title" content="{e(title)}" />
<meta property="og:image" content="https://aquamesh.ai/assets/case-studies/pumps/{cid}.jpg" />
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml" />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
<style>
  :root {{ --blue:#1B9DD1; --ink:#0F1B24; --mute:#5B6B77; --line:#E3E9ED; --soft:#F4F8FA; --night:#0B141B; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; font-family:Inter,system-ui,sans-serif; color:var(--ink); background:#fff; line-height:1.55; }}
  a {{ color:var(--blue); }}
  .top {{ max-width:1040px; margin:0 auto; padding:22px 24px; display:flex; justify-content:space-between; font-family:"IBM Plex Mono",monospace; font-size:12px; letter-spacing:.08em; text-transform:uppercase; }}
  .top a {{ color:var(--mute); text-decoration:none; }} .top a:hover {{ color:var(--blue); }}
  .hero {{ position:relative; max-width:1040px; margin:0 auto; height:460px; overflow:hidden; border-radius:4px; }}
  .hero img {{ width:100%; height:100%; object-fit:cover; object-position:{focus}; display:block; }}
  .hero:after {{ content:""; position:absolute; inset:0; background:linear-gradient(180deg,rgba(11,20,27,0) 30%,rgba(11,20,27,.86) 100%); }}
  .hero .txt {{ position:absolute; left:32px; right:32px; bottom:28px; z-index:1; color:#fff; }}
  .kick {{ font-family:"IBM Plex Mono",monospace; font-size:12px; letter-spacing:.1em; text-transform:uppercase; color:#8FD0EA; }}
  h1 {{ font-family:"Space Grotesk",sans-serif; font-size:42px; line-height:1.1; margin:10px 0 0; max-width:820px; font-weight:700; }}
  .credit {{ max-width:1040px; margin:6px auto 0; padding:0 24px; font-size:11px; color:var(--mute); text-align:right; }}
  .credit a {{ color:var(--mute); }}
  .wrap {{ max-width:1040px; margin:0 auto; padding:0 24px 72px; }}
  .stats {{ display:grid; grid-template-columns:repeat(3,1fr); margin-top:28px; border-top:1px solid var(--line); border-bottom:1px solid var(--line); }}
  .stats div {{ padding:22px 18px 22px 0; }}
  .stats b {{ display:block; font-family:"Space Grotesk",sans-serif; font-size:52px; line-height:1; color:var(--blue); font-weight:600; }}
  .stats span {{ display:block; margin-top:8px; font-size:15px; color:var(--mute); }}
  .lede {{ font-size:22px; line-height:1.45; margin:34px 0 0; max-width:860px; }}
  .body {{ display:grid; grid-template-columns:minmax(0,1fr) 290px; gap:56px; margin-top:40px; align-items:start; }}
  article section {{ margin-bottom:30px; }}
  article h2 {{ font-family:"Space Grotesk",sans-serif; font-size:24px; margin:0 0 10px; font-weight:600; }}
  article p {{ font-size:17px; line-height:1.65; margin:0 0 14px; color:#24343F; }}
  aside {{ position:sticky; top:24px; background:var(--soft); padding:22px 22px 8px; border-top:3px solid var(--blue); }}
  aside h3 {{ font-family:"IBM Plex Mono",monospace; font-size:12px; letter-spacing:.1em; text-transform:uppercase; color:var(--blue); margin:0 0 12px; font-weight:500; }}
  dl {{ margin:0; }} dt {{ font-size:12px; color:var(--mute); text-transform:uppercase; letter-spacing:.04em; }}
  dd {{ margin:2px 0 14px; font-size:15px; font-weight:500; }}
  table.mini {{ width:100%; border-collapse:collapse; font-size:16px; margin:4px 0 14px; }}
  table.mini td {{ padding:10px 0; border-bottom:1px solid var(--line); vertical-align:top; }}
  table.mini td.num {{ text-align:right; font-family:"IBM Plex Mono",monospace; white-space:nowrap; padding-left:16px; }}
  table.mini tr.tot td {{ font-weight:600; border-bottom:0; border-top:2px solid var(--ink); color:var(--blue); }}
  .take {{ margin-top:36px; padding:26px 28px; border:1px solid var(--line); border-left:4px solid var(--blue); }}
  .take h2 {{ font-family:"IBM Plex Mono",monospace; font-size:12px; letter-spacing:.1em; text-transform:uppercase; color:var(--blue); margin:0 0 8px; font-weight:500; }}
  .take p {{ font-size:19px; line-height:1.5; margin:0; }}
  blockquote {{ margin:40px 0 0; padding:22px 26px; background:var(--soft); border-left:4px solid var(--blue); font-family:"Space Grotesk",sans-serif; font-size:24px; line-height:1.3; }}
  cite {{ display:block; margin-top:10px; font-family:Inter,sans-serif; font-style:normal; font-size:14px; color:var(--mute); }}
  .src {{ margin-top:28px; font-family:"IBM Plex Mono",monospace; font-size:11px; color:var(--mute); }}
  .nav {{ display:flex; justify-content:space-between; gap:16px; margin-top:44px; border-top:1px solid var(--line); padding-top:18px; }}
  .nav a {{ text-decoration:none; color:var(--ink); max-width:46%; }}
  .nav a span {{ display:block; font-family:"IBM Plex Mono",monospace; font-size:11px; letter-spacing:.08em; text-transform:uppercase; color:var(--blue); }}
  .nav a b {{ font-family:"Space Grotesk",sans-serif; font-size:16px; font-weight:600; }}
  .nav a.nx {{ text-align:right; }}
  .cta {{ margin-top:40px; padding:30px; background:var(--night); color:#fff; display:flex; align-items:center; justify-content:space-between; gap:20px; flex-wrap:wrap; }}
  .cta h3 {{ font-family:"Space Grotesk",sans-serif; font-size:24px; margin:0; }}
  .cta p {{ color:#B9C7D1; margin:4px 0 0; }}
  .btn {{ display:inline-block; background:var(--blue); color:#fff; text-decoration:none; font-weight:600; padding:12px 20px; }}
  .btn.ghost {{ background:none; border:1px solid rgba(255,255,255,.4); margin-right:8px; }}
  @media (max-width:760px) {{
    .hero {{ height:360px; border-radius:0; }} .hero .txt {{ left:18px; right:18px; bottom:18px; }} h1 {{ font-size:28px; }}
    .stats {{ grid-template-columns:1fr 1fr 1fr; }} .stats b {{ font-size:28px; }} .stats span {{ font-size:12px; }}
    .body {{ grid-template-columns:1fr; gap:28px; }} aside {{ position:static; order:-1; }} .lede {{ font-size:18px; }} blockquote {{ font-size:19px; }}
  }}
</style>
</head>
<body>
<div class="top"><a href="water-utility-pump-stations.html">&larr; Pump stations</a><a href="water-utility-pump-stations-results.html">All 14 case studies</a></div>
<div class="hero"><img src="../assets/case-studies/pumps/{cid}.jpg" alt=""><div class="txt"><div class="kick">{e(kick)}</div><h1>{e(title)}</h1></div></div>
<div class="credit">Photo: {e(c['artist'])}, <a href="{e(c['page'])}">{e(c['lic'])}</a>.</div>
<div class="wrap">
  <p class="lede">{e(d['summary'])}</p>
  <div class="stats">{stat_html}</div>
  <div class="body"><article>{secs}{q}{take}</article><aside><h3>Key facts</h3><dl>{facts}</dl></aside></div>
  <div class="src">Source: {e(src)}. Results as published by the operator.</div>
  <div class="cta"><div><h3>Want this on your pump stations?</h3><p>See the ROI for your system in a minute.</p></div><div><a class="btn ghost" href="water-utility-pump-stations.html#roiCalc">ROI calculator</a><a class="btn" href="mailto:info@aquamesh.ai?subject=Pump%20station%20monitoring">Book a demo</a></div></div>
  <div class="nav"><a href="pump-{prev_['id']}.html"><span>&larr; Previous</span><b>{e(prev_['title'])}</b></a><a class="nx" href="pump-{next_['id']}.html"><span>Next &rarr;</span><b>{e(next_['title'])}</b></a></div>
</div>
</body>
</html>
'''

for i, cs in enumerate(CASES):
    open(os.path.join(ROOT, f'case-studies/pump-{cs["id"]}.html'), 'w').write(page(i))
print(len(CASES), 'pages')
