#!/usr/bin/env python3
"""Build one page per pump-monitoring case study: case-studies/pump-<id>.html.
Photo credits come from assets/case-studies/pumps/credits.json (Wikimedia Commons, open licenses)."""
import json, os, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CRED = json.load(open(os.path.join(ROOT, 'assets/case-studies/pumps/credits.json')))

# id, kicker, title, photo focus, stats [(value, label)], blocks [(head, text)], quote, source
CASES = [
 ('tampa', 'Florida · Wastewater', 'City of Tampa: a $500 fix instead of a $175K rebuild', '50% 60%',
  [('$175K', 'repair avoided'), ('<$500', 'cost of the early fix'), ('350×', 'return on one catch')],
  [('The system', '224 pump stations and 8 major stations feeding a 96 MGD plant.'),
   ('What they did', 'Continuous vibration sensors on a 700 HP pump and motor, alarms straight into SCADA.'),
   ('What it caught', 'Rising vibration and cavitation during early-morning low flow.'),
   ('Result', 'Fixed for under $500. A failed unit this size can cost $175K to repair or $450K to replace. The city then rolled monitoring out to every major station.')],
  None, 'Pumps & Systems, 2008'),
 ('california', 'California · Drinking water', 'Bearings in 3 weeks, not a motor in 6–12 months', '50% 45%',
  [('3 wk', 'repair, not 6–12 months'), ('$29K', 'saved in the period reported'), ('5–25', 'pump failures a year before')],
  [('The system', 'A utility serving over a million people, losing 5 to 25 motor-pumps a year to failures.'),
   ('What they did', 'Online vibration and motor electrical monitoring on its critical motor-pumps.'),
   ('What it caught', 'A bearing fault developing, before it damaged the motor.'),
   ('Result', 'Only the bearings were replaced: $16K saved on that job and back in service in three weeks, instead of a 6–12 month wait for a new motor.')],
  None, 'Published case study; Water & Wastes Digest'),
 ('tarrant', 'Texas · Water supply', 'Tarrant Regional Water District: 20% lower emergency maintenance', '50% 55%',
  [('−20%', 'emergency maintenance cost'), ('−50%', 'staff needed for new stations'), ('4', 'defects caught before acceptance')],
  [('The system', 'Six pump stations over 150 square miles, supplying 2 million+ people. Running at 80% of capacity with little standby.'),
   ('Before', 'A technician visited each station monthly. If a pump was off that day, no data.'),
   ('What they did', 'Online vibration on the big pumps, shown in SCADA next to pressure and flow.'),
   ('Result', 'Emergency maintenance cost down 20%, critical failures minimized, and four bad pumps and motors sent back under warranty.')],
  ('There’s no way we would ever build a new station without a system.', 'SCADA Operations Manager'), 'Published case study, 2019'),
 ('hamilton', 'New Zealand · Water and wastewater', 'Hamilton City: half the machine faults', '50% 50%',
  [('−50%', 'machine faults'), ('+50%', 'longer service intervals'), ('$30K', 'saved a year on overhauls')],
  [('The problem', 'Aeration blower motors failed their bearings within months of commissioning.'),
   ('What they did', 'Fixed the root cause, then put 128 water and wastewater machines on vibration monitoring.'),
   ('What it caught', 'Developing faults across pumps, blowers and motors, before they failed.'),
   ('Result', 'Half the machine faults, major services stretched 50%, and $30,000 a year saved on overhauls.')],
  None, 'Published case study'),
 ('altoona', 'Pennsylvania · Wastewater', 'Altoona Water Authority: $14,904 in the first 30 days', '50% 55%',
  [('$14.9K', 'saved in 30 days'), ('75×', 'return on a $199 pilot'), ('8–10 wk', 'motor lead time avoided')],
  [('What they did', 'A $199 real-time monitoring pilot on a critical motor.'),
   ('What it caught', 'A sudden vibration spike. Crews had been opening the wrong plug when greasing, packing the bearing.'),
   ('The fix', 'Excess grease removed and the greasing procedure corrected. Readings returned to normal.'),
   ('Result', '$14,904 saved in the first month, no 8–10 week wait for a new motor, and up to two weeks of cleanout avoided.')],
  None, 'Published case study'),
 ('lift-station', 'Texas · Lift station', 'Rags cleared before they wrecked the pumps', '50% 55%',
  [('$18–35K', 'rebuild avoided per pump'), ('0', 'confined-space entries'), ('Email', 'alert as each pump clogs')],
  [('The problem', 'Rags kept clogging the submersible pumps, causing cavitation and damage. Each repair cost $18,000 to $35,000.'),
   ('What they did', 'Wireless vibration sensors on the discharge piping, above ground, with email alerts.'),
   ('What it caught', 'Vibration climbing as each pump’s suction began to clog.'),
   ('Result', 'Crews cleared the rags before serious damage, so pumps no longer had to be pulled and rebuilt.')],
  None, 'Published case study, 2023'),
 ('fairfield', 'Ohio · Drinking water', 'City of Fairfield: loose bolts found before a failure', '50% 60%',
  [('44K', 'people served'), ('1', 'critical station protected'), ('0', 'unplanned outage')],
  [('The system', 'A 5.1 MGD water system with a pump station critical to the city.'),
   ('What they did', 'Vibration readings on the station’s pump and motor.'),
   ('What it caught', 'Severe looseness: most bearing flange and support bolts were loose, and the coupling was short of grease.'),
   ('Result', 'Bolts tightened and coupling serviced on a routine visit, then confirmed with follow-up readings.')],
  None, 'WaterWorld, 2012'),
 ('pump-scale', 'Hard water · Pumps', 'Scale on a critical pump: $116,800 saved', '50% 50%',
  [('$117K', 'avoided'), ('16 h', 'downtime avoided'), ('0', 'new pumps bought')],
  [('The problem', 'A critical pump on mineral-heavy water tripped. Current at 200% of normal, pressure up 30%. The plan: replace it.'),
   ('What it caught', 'A vane-pass spike in the vibration: impeller vanes rubbing on calcium scale.'),
   ('The fix', 'An acid flush, without removing the pump. Current, pressure and vibration all back to normal.'),
   ('Result', '$60K pump, 16 hours of downtime worth $50K+, and $6K of labor avoided.')],
  None, 'Published case study, 2025'),
 ('five-plants', 'Manufacturing · 5 plants', '$661,500 saved in the first 12 months', '50% 50%',
  [('$661K', 'saved in year one'), ('2,500+', 'wireless sensors'), ('8 → 0', 'catastrophic failures a year')],
  [('The rollout', 'A six-month trial at one plant, then five plants: pumps, motors, fans, gearboxes and spindles.'),
   ('Biggest saves', 'Spindles $213K · pump scale $117K · fan bearings $116K · fan lubrication $100K · gearbox $73K.'),
   ('Also', 'One plant: reliability up 3.5% (worth $1.44M a year), throughput up 23%, key maintenance cost down 66%.'),
   ('Return', 'Single catches returned up to 200% of their cost.')],
  None, 'Published case study, 2025'),
 ('frito-lay', 'Food · 38 plants', 'Frito-Lay: 4,500 hours of downtime avoided', '85% 60%',
  [('4,500 h', 'downtime avoided'), ('~900', 'breakdowns headed off'), ('38', 'plants')],
  [('The rollout', 'Pilot in four plants, then 36 sites in the US and Canada and two in the UK.'),
   ('Result', 'About 900 unplanned downtime events headed off, an estimated 4,500 hours saved.'),
   ('One plant', 'Coventry, UK alone avoided 650,000+ in costs and 65+ hours down.')],
  ('We used to run our equipment to destruction or until the line came down.', 'Condition Monitoring Specialist'), 'Published customer results, 2024'),
 ('colgate', 'Consumer goods', 'Colgate-Palmolive: one catch saved 192 hours', '50% 55%',
  [('192 h', 'downtime avoided'), ('$39K', 'motor and costs avoided'), ('4 mo', 'payback across 6 plants')],
  [('What it caught', 'Rising temperature on a motor drive, traced to a fault in its water cooling.'),
   ('Result', 'Fixed before it failed: 192 hours of downtime and 2.8M units of output protected.'),
   ('At scale', 'At its pet food business, savings paid for the full annual program across six plants in four months.')],
  None, 'Automation World, 2021'),
 ('food-biochem', 'Food and biochemicals', '17 faults found in year one', '50% 50%',
  [('17', 'faults found, 5 serious'), ('144 h', 'downtime prevented a year'), ('€30K', 'saved')],
  [('The rollout', '50 wireless sensors on pumps (including a 250 kW cooling-water pump), cooling tower fans, agitators and chillers.'),
   ('Result', '17 faults in the first year, 5 of them serious, and six days of unplanned downtime prevented a year.')],
  None, 'Published case study, 2022'),
 ('pump-systems', 'Industrial plants · Pumps', 'Hundreds of sensors on central pump systems', '50% 60%',
  [('350', 'sensors on pump systems'), ('31', 'central systems covered'), ('€36K', 'net saved a year')],
  [('The rollout', '150 sensors on the pumps of 14 central systems at one plant, 200 on the motors, pumps and couplings of 17 at another.'),
   ('Result', '€18,161 and €17,953 net a year after equipment cost, assuming just one avoided breakdown a year each.')],
  None, 'Published case study'),
 ('port-cranes', 'Ports · Crane fleet', '150%+ return in the first year', '50% 50%',
  [('150%+', 'ROI in year one'), ('−30%', 'unscheduled downtime'), ('−25%', 'maintenance cost')],
  [('The rollout', 'Wireless vibration and temperature sensors on a container port’s cranes, starting with the most critical.'),
   ('Result', '30% less unscheduled downtime, 25% lower maintenance cost, 15% higher efficiency and over 150% ROI in the first year.')],
  None, 'Published case study'),
]

def page(i):
    cid, kick, title, focus, stats, blocks, quote, src = CASES[i]
    prev_, next_ = CASES[i - 1], CASES[(i + 1) % len(CASES)]
    c = CRED[cid]
    e = html.escape
    stat_html = ''.join(f'<div><b>{e(v)}</b><span>{e(l)}</span></div>' for v, l in stats)
    blk = ''.join(f'<div class="blk"><h3>{e(h)}</h3><p>{e(t)}</p></div>' for h, t in blocks)
    q = f'<blockquote>&ldquo;{e(quote[0])}&rdquo;<cite>{e(quote[1])}</cite></blockquote>' if quote else ''
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)} | AquaMesh</title>
<meta name="description" content="{e(title)}. {e(stats[0][0])} {e(stats[0][1])}." />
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
  .story {{ display:grid; grid-template-columns:1fr 1fr; gap:26px 40px; margin-top:36px; }}
  .blk h3 {{ font-family:"IBM Plex Mono",monospace; font-size:12px; letter-spacing:.1em; text-transform:uppercase; color:var(--blue); margin:0 0 6px; font-weight:500; }}
  .blk p {{ font-size:18px; margin:0; line-height:1.45; }}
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
    .story {{ grid-template-columns:1fr; }} .blk p {{ font-size:16px; }} blockquote {{ font-size:19px; }}
  }}
</style>
</head>
<body>
<div class="top"><a href="water-utility-pump-stations.html">&larr; Pump stations</a><a href="water-utility-pump-stations-results.html">All 14 case studies</a></div>
<div class="hero"><img src="../assets/case-studies/pumps/{cid}.jpg" alt=""><div class="txt"><div class="kick">{e(kick)}</div><h1>{e(title)}</h1></div></div>
<div class="credit">Photo: {e(c['artist'])}, <a href="{e(c['page'])}">{e(c['lic'])}</a>. Representative image.</div>
<div class="wrap">
  <div class="stats">{stat_html}</div>
  <div class="story">{blk}</div>
  {q}
  <div class="src">Source: {e(src)}. Results as published by the operator.</div>
  <div class="cta"><div><h3>Want this on your pump stations?</h3><p>See the ROI for your system in a minute.</p></div><div><a class="btn ghost" href="water-utility-pump-stations.html#roiCalc">ROI calculator</a><a class="btn" href="mailto:info@aquamesh.ai?subject=Pump%20station%20monitoring">Book a demo</a></div></div>
  <div class="nav"><a href="pump-{prev_[0]}.html"><span>&larr; Previous</span><b>{e(prev_[2])}</b></a><a class="nx" href="pump-{next_[0]}.html"><span>Next &rarr;</span><b>{e(next_[2])}</b></a></div>
</div>
</body>
</html>
'''

for i, cs in enumerate(CASES):
    open(os.path.join(ROOT, f'case-studies/pump-{cs[0]}.html'), 'w').write(page(i))
print(len(CASES), 'pages')
