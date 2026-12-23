{
  const $ = i => document.getElementById(i), B = window.Brine, still = matchMedia('(prefers-reduced-motion: reduce)').matches, zero = new Float32Array(10);
  const plant = { gpm: 100, haul: .1 }; let mine = { ...B.TODAY, seed: 8, flow: .8, every: 180 }, base, now, playing = !still, dots = [], best = null, busy = 0;
  const seedOf = v => Math.round(2 * Math.pow(20, v / 100) * 2) / 2, vOf = s => 100 * Math.log(s / 2) / Math.log(20);
  const usd = v => Math.abs(v) >= 1e6 ? '$' + (v / 1e6).toFixed(2) + 'M' : '$' + Math.round(v / 1e3) + 'K', n0 = v => Math.round(v).toLocaleString('en-US'), trucks = r => r.hauled / 5500;
  function calc() { base = B.simulate(B.TODAY, plant); now = B.simulate(mine, plant) }
  function words() {
    $('cost').textContent = usd(now.cost.total); $('costl').textContent = `a year. Today it’s ${usd(base.cost.total)}`; $('truck').textContent = n0(trucks(now)); $('truckl').textContent = `truckloads a year. Today it’s ${n0(trucks(base))}`;
    $('o-seed').textContent = mine.seed + ' g/L'; $('o-flow').textContent = Math.round(mine.flow / B.TODAY.flow * 100) + '% of today'; $('o-every').textContent = mine.every + ' days'; $('o-gpm').textContent = plant.gpm + ' gal/min'; $('o-haul').textContent = '$' + plant.haul.toFixed(2) + '/gal';
  }
  function sliders() { $('seed').value = vOf(mine.seed); $('flow').value = mine.flow; $('every').value = mine.every; $('gpm').value = plant.gpm; $('haul').value = plant.haul }
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  function plot() {
    const c = $('dots'), W = c.clientWidth, H = c.clientHeight, k = Math.min(devicePixelRatio, 2); c.width = W * k; c.height = H * k; const x = c.getContext('2d'); x.scale(k, k); const l = 56, r = 14, t = 14, b = 44, soft = css('--soft'), line = css('--line');
    const hi = (dots.length ? Math.max(...D_ALL.top, base.cost.total) : base.cost.total * 1.7) * 1.04, X = e => l + (e - 10) / 345 * (W - l - r), Y = v => t + (1 - v / hi) * (H - t - b); x.font = '14px Barlow, sans-serif'; x.fillStyle = soft; x.strokeStyle = line;
    const step = [2e5, 5e5, 1e6, 2e6, 5e6, 1e7].find(s => hi / s < 5) || 2e7; for (let v = 0; v < hi; v += step) { x.beginPath(); x.moveTo(l, Y(v)); x.lineTo(W - r, Y(v)); x.stroke(); x.textAlign = 'right'; x.fillText(v ? '$' + (v / 1e6).toFixed(1) + 'M' : '$0', l - 8, Y(v) + 5) }
    x.textAlign = 'center'; for (const e of [20, 100, 180, 260, 340]) x.fillText(e, X(e), H - b + 18); x.fillText('Days between cleans', (l + W - r) / 2, H - 4);
    for (const q of dots) { const u = Math.log(q.d.seed / 2) / Math.log(20); x.fillStyle = `rgba(${95 + 30 * u | 0},${130 + 95 * u | 0},${135 + 90 * u | 0},${.35 + .45 * u})`; x.beginPath(); x.arc(X(q.d.every) + (q.d.flow - 1) * 9 * W / 700, Y(q.c), 2.2, 0, 7); x.fill() }
    const mark = (d, c, col, name, dy) => { const px = X(d.every) , py = Y(c); x.fillStyle = col; x.strokeStyle = css('--bg'); x.lineWidth = 3; x.beginPath(); x.arc(px, py, 8, 0, 7); x.stroke(); x.fill(); x.lineWidth = 4; x.font = '600 15px Barlow, sans-serif'; x.textAlign = px > W - 130 ? 'right' : 'left'; const tx = px + (px > W - 130 ? -13 : 13); x.strokeText(name, tx, py + dy); x.fillText(name, tx, py + dy); x.lineWidth = 1 };
    mark(B.TODAY, base.cost.total, css('--hot'), 'Today', 5); mark(mine, now.cost.total, css('--ink'), best ? 'Cheapest found' : 'Your plan', best ? 22 : 5);
  }
  const D_ALL = { top: [0] };
  function all() { calc(); words(); plot() }
  const wipe = () => { dots = []; best = null; $('dt').textContent = 'Each dot is one way to run the plant for a year'; $('dc').textContent = 'Lower is cheaper.' };
  for (const k of ['seed', 'flow', 'every']) $(k).addEventListener('input', e => { if (busy) return; mine[k] = k === 'seed' ? seedOf(+e.target.value) : +e.target.value; best = null; all() });
  for (const k of ['gpm', 'haul']) $(k).addEventListener('input', e => { if (busy) return; plant[k] = +e.target.value; wipe(); all() });
  $('reset').onclick = () => { if (busy) return; mine = { ...B.TODAY }; Object.assign(plant, { gpm: 100, haul: .1 }); wipe(); sliders(); all() };
  function find() {
    if (busy) return; busy = 1; const todo = B.designs(); for (let i = todo.length - 1, s = 11; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1);[todo[i], todo[j]] = [todo[j], todo[i]] }
    dots = []; let i = 0, top = null; const N = todo.length; $('find').disabled = true; const ctl = ['seed', 'flow', 'every', 'gpm', 'haul', 'reset']; ctl.forEach(c => $(c).disabled = true); const saved = mine; D_ALL.top = [B.simulate({ seed: 2, flow: .4, every: 340 }, plant).cost.total, B.simulate({ seed: 40, flow: 1, every: 20 }, plant).cost.total]; 
    if (innerWidth < 860) $('dots').scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    const go = () => { const end = Math.min(N, i + 22); for (; i < end; i++) { const c = B.simulate(todo[i], plant).cost.total; dots.push({ d: todo[i], c }); if (!top || c < top.c) top = { d: todo[i], c } } mine = { ...top.d }; now = B.simulate(mine, plant); words(); sliders(); plot(); $('dc').textContent = `${n0(i)} of ${n0(N)} plans tested. Cheapest so far ${usd(top.c)}.`; $('find').textContent = 'Testing…';
      if (i < N) return requestAnimationFrame(go); busy = 0; best = top; ctl.forEach(c => $(c).disabled = false); $('find').disabled = false; $('find').textContent = 'Search again'; $('dt').textContent = `${usd(base.cost.total)} a year down to ${usd(top.c)}`; $('dc').textContent = `${n0(N)} plans tested. Lower is cheaper, brighter means more seed. Seed stops at 40 g/L here, to avoid plugging.`; all() };
    go();
  }
  $('find').onclick = find;
  // The story. Always the made-up plant, always the same two plans, whatever the sliders below say.
  const S0 = B.simulate(B.TODAY), S1 = B.simulate({ seed: 40, flow: 1.3, every: 180 }), at = (r, d) => ({ th: r.scale[d], rate: r.rate[d], clean: !r.rate[d] }), T0 = Math.round(trucks(S0)), T1 = Math.round(trucks(S1));
  const icon = c => `<svg viewBox="0 0 30 17" aria-hidden="true"><path fill="${c}" d="M1 4a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3v8H1zM21 4h4.500l3.500 4v4h-8z"/><circle cx="6" cy="13.500" r="2.800" fill="${c}" stroke="#071e21"/><circle cx="24" cy="13.500" r="2.800" fill="${c}" stroke="#071e21"/></svg>`;
  const row = (name, n, cost, c) => `<div><strong>${name}: ${n0(n)} truckloads, ${cost} a year</strong><span class="trucks">${icon(c).repeat(Math.round(n / 100))}</span></div>`;
  const sheet = `<table class="set"><tr><th>Setting</th><th>Today</th><th>New</th></tr><tr><td>Seed crystals</td><td>3 g/L</td><td>40 g/L</td></tr><tr><td>Flow per tube</td><td>1×</td><td>2.6×</td></tr><tr><td>Clean every</td><td>120 days</td><td>180 days</td></tr><tr><td>Truckloads a year</td><td>${n0(T0)}</td><td>${n0(T1)}</td></tr><tr><td>Yearly bill</td><td>${usd(S0.cost.total)}</td><td>${usd(S1.cost.total)}</td></tr></table>`;
  const li = a => '<ol class="do">' + a.map(x => `<li>${x}</li>`).join('') + '</ol>';
  const STEPS = [
    { n: 'Problem', s: 6, v: 'machine', h: 'This machine keeps clogging.', p: 'It boils factory wastewater. Clean water comes off as steam, and the minerals stay behind on its tubes.', pins: ['water', 'clean', 'brine'] },
    { n: 'Cost', s: 8, v: 'one', h: 'Clogged tubes cost this plant $1.45M a year.', p: 'Crust blocks the heat, so the machine boils less. The rest leaves by truck.', pins: ['steam', 'flow', 'crust'], x: row('Today', T0, usd(S0.cost.total), '#ff7d52') + '<small>Each truck here is 100 loads.</small>' },
    { n: 'Model', s: 9, v: 'model', h: 'We rebuilt the tube in software.', p: 'We cut it into 10 slices. For every slice, for every day of the year, we calculate:', pins: [], x: li(['how much heat still gets through', 'how much mineral is left in the water', 'how much crust that adds']) },
    { n: 'Check', s: 8, v: 'check', h: 'We checked it against published tests.', p: 'If the model can’t match what others measured, its advice is worthless.', pins: [] },
    { n: 'Search', s: 8, v: 'search', h: 'We tested 2,142 ways to run it.', p: 'Each dot is a full simulated year with different settings for seed crystals, flow and cleaning.', pins: [] },
    { n: 'Stress', s: 8, v: 'stress', h: 'Then we tried to break the winner.', p: 'What if we got the crust wrong, or prices change? We kept its settings fixed and reran the year.', pins: [] },
    { n: 'Fix', s: 11, v: 'two', h: 'The fix: three new settings.', p: 'Minerals stick to the seed crystals and wash out, instead of baking onto the tube.', pins: ['seed'], x: sheet }], END = STEPS.length - 1;
  // Checks: the lab run (34.4 mM calcium, 24 min delay, 8 h; gypsum limit taken as 19 mM), EPRI 1021215 table 2-1, EPRI cleaning statement
  const lab = (() => { const ce = 19e-3, c0 = 34.4e-3 - ce, c1 = 1 / (1 / c0 + B.LAB.ks * 456); return (c0 - c1) * B.LAB.litres * 172.17 })(), W = B.simulate({ seed: 25, flow: 1, every: 999 }).rate.findIndex(x => x < .9);
  const bar = (n, v, w, col, t) => `<div class="b"><span>${n}</span><div><i data-w="${w}" style="width:0;background:${col}"></i>${t}</div></div>`;
  const CHECK = [['Crust grown on a heated lab tube in 8 hours', 'Lab', 1.61, '1.61 g', lab, lab.toFixed(2) + ' g', 'The growth rate comes from this test. Amjad, 2017'], ['Power to boil a cubic metre, clean tubes', 'Real plants', 22.5, '21 to 24 kWh', S1.kwhPerM3, S1.kwhPerM3.toFixed(1) + ' kWh', 'EPRI operating experience. Not used to build the model'], ['Time between cleans with enough seed', 'Real plants', 365, 'about a year', W, W + ' days', 'We set one number to match this. EPRI']]
    .map(([t, n, a, at, b, bt, f]) => { const m = Math.max(a, b); return `<div class="c"><b>${t}</b>${bar(n, a, a / m, '#f4efe4', at)}${bar('Our model', b, b / m, '#6fdadd', bt)}<small>${f}</small></div>` }).join('');
  const ST = [['As expected', {}], ['Crust grows twice as fast', { stick: .14 }], ['Crust grows half as fast', { stick: .035 }], ['Hauling costs half as much', { haul: .05 }]].map(([n, q]) => [n, B.simulate(B.TODAY, q).cost.total, B.simulate({ seed: 40, flow: 1.3, every: 180 }, q).cost.total]), SM = Math.max(...ST.flatMap(x => [x[1], x[2]]));
  const STRESS = ST.map(([n, a, b]) => `<div class="c"><b>${n}</b>${bar('Today', a, a / SM, '#ff7d52', usd(a))}${bar('New plan', b, b / SM, '#6fdadd', usd(b))}</div>`).join('') + '<div class="c"><small>Yearly bill. The new plan is cheaper in all four.</small></div>';
  // Search: the same 2,142 runs, done once a few at a time, then replayed
  const ORDER = B.designs(); for (let i = ORDER.length - 1, s = 11; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1);[ORDER[i], ORDER[j]] = [ORDER[j], ORDER[i]] } const COST = [];
  const work = n => { for (let e = Math.min(ORDER.length, COST.length + n); COST.length < e;) COST.push(B.simulate(ORDER[COST.length]).cost.total) };
  let sg = '';
  function search(n) {
    work(Math.max(0, n - COST.length)); const c = $('sdots'), W = c.clientWidth, H = c.clientHeight, k = Math.min(devicePixelRatio, 2), key = [n, W, H].join(); if (key === sg) return; sg = key; c.width = W * k; c.height = H * k; const x = c.getContext('2d'); x.scale(k, k); const l = 62, r = 18, t = 74, b = 54, hi = 2.75e6, X = e => l + (e - 8) / 350 * (W - l - r), Y = v => t + (1 - v / hi) * (H - t - b), f = W < 500 ? 14 : 16;
    x.font = `${f}px Barlow, sans-serif`; x.strokeStyle = '#2a5054'; x.fillStyle = '#b4cbca'; for (const v of [0, 1, 2]) { x.beginPath(); x.moveTo(l, Y(v * 1e6)); x.lineTo(W - r, Y(v * 1e6)); x.stroke(); x.textAlign = 'right'; x.fillText('$' + v + 'M', l - 9, Y(v * 1e6) + 5) } x.textAlign = 'center'; for (const e of [20, 100, 180, 260, 340]) x.fillText(e, X(e), H - b + 21); x.fillText('Days between cleans', (l + W - r) / 2, H - 9);
    let m = 0; for (let i = 0; i < n; i++) { const d = ORDER[i], u = Math.log(d.seed / 2) / Math.log(20); if (COST[i] < COST[m]) m = i; x.fillStyle = `rgba(${95 + 30 * u | 0},${140 + 95 * u | 0},${145 + 85 * u | 0},${.4 + .45 * u})`; x.beginPath(); x.arc(X(d.every) + (d.flow - 1) * 12 * W / 700, Y(Math.min(hi, COST[i])), W < 500 ? 2 : 2.8, 0, 7); x.fill() }
    const mark = (e, v, col, name, dy) => { const px = X(e), py = Y(v); x.fillStyle = col; x.strokeStyle = '#0e3438'; x.lineWidth = 4; x.beginPath(); x.arc(px, py, 10, 0, 7); x.stroke(); x.fill(); x.lineWidth = 5; x.textAlign = 'left'; x.font = `600 ${f + 2}px Barlow, sans-serif`; x.strokeText(name, px + 15, py + dy); x.fillText(name, px + 15, py + dy); x.lineWidth = 1 };
    mark(120, S0.cost.total, '#ff7d52', 'Today ' + usd(S0.cost.total), 6); if (n) mark(ORDER[m].every, COST[m], '#ffffff', 'Cheapest ' + usd(COST[m]), 30); x.textAlign = 'left'; x.fillStyle = '#f4efe4'; x.font = `700 ${W < 500 ? 21 : 28}px "Barlow Semi Condensed", sans-serif`; x.fillText(`${n0(n)} of ${n0(ORDER.length)} years simulated`, 20, 42);
  }
  let step = 0, el = 0; const PINS = ['water', 'clean', 'brine', 'steam', 'flow', 'crust', 'seed'];
  $('steps').innerHTML = STEPS.map(s => `<button><i><b></b></i>${s.n}</button>`).join(''); const bars = [...$('steps').querySelectorAll('b')];
  function show(i, t = 0) { step = i; el = t; const s = STEPS[i]; $('h').textContent = s.h; $('p').textContent = s.p; $('fleet').innerHTML = s.x || ''; $('next').textContent = i === END ? 'Try it yourself' : 'Next'; if (s.v === 'check' || s.v === 'stress') $('board').innerHTML = s.v === 'check' ? CHECK : STRESS; [...$('steps').children].forEach((b, k) => b.setAttribute('aria-current', k === i)) }
  const setPlay = v => { playing = v; $('play').textContent = v ? 'Pause' : 'Play' };
  $('play').onclick = () => { if (!playing && step === END && el >= STEPS[END].s) show(0); setPlay(!playing) }; $('next').onclick = () => step === END ? $('try').scrollIntoView({ behavior: still ? 'auto' : 'smooth' }) : show(step + 1, still ? STEPS[step + 1].s * .8 : 0); [...$('steps').children].forEach((b, i) => b.onclick = () => show(i, still ? STEPS[i].s * .8 : 0));
  const cl = v => Math.max(0, Math.min(1, v));
  function frame(sc, t) {
    const s = STEPS[step], u = cl(el / s.s), v = s.v, day = Math.round(v === 'one' ? 2 + 117 * cl((el - 1) / 5) : v === 'model' ? 2 + 117 * cl((el - 1) / 7) : v === 'two' ? 119 * cl((el - .6) / 6) : 119), A = at(S0, day), Z = at(S1, day), flat = ['check', 'search', 'stress'].includes(v);
    $('board').classList.toggle('on', v === 'check' || v === 'stress'); $('sdots').classList.toggle('on', v === 'search'); if (v === 'check' || v === 'stress') [...$('board').querySelectorAll('.b i')].forEach((e, i) => { const g = cl((el - .4 - (i >> 1) * .9) / .8); e.style.width = `calc((100% - ${innerWidth < 820 ? 96 : 124}px) * ${e.dataset.w * (1 - (1 - g) ** 3)})` }); if (v === 'search') search(Math.round(ORDER.length * cl((el - .4) / 5))); else if (COST.length < ORDER.length && !still) work(3);
    bars.forEach((b, i) => b.style.width = (i < step ? 100 : i === step ? u * 100 : 0) + '%'); $('fade').style.opacity = still ? 0 : step === 0 ? cl((el - 5.3) / .7) : step === 1 ? 1 - cl(el / .6) : 0;
    if (flat) { for (const k of PINS) $('p-' + k).classList.remove('on'); for (const k of ['ca', 'cb', 'dayo', 'cuts']) $(k).classList.remove('on'); return }
    const q = sc?.draw(s.v, A, Z, 40, still ? 0 : t, step === 0 && !still ? cl((el - 4) / 2) : 0); if (!q) return;
    const box = $('gl').clientWidth; for (const k of PINS) { const e = $('p-' + k), c = q[k], on = s.pins.includes(k) && c && !(step === 0 && el > 4 && !still) && !(k === 'crust' && day < 45); e.classList.toggle('on', !!on); if (c) { const hw = e.offsetWidth / 2 + 8; e.style.left = Math.max(hw, Math.min(box - hw, c[0])) + 'px'; e.style.top = c[1] + 'px' } }
    const two = s.v === 'two'; for (const [id, r, c] of [['ca', A, q.la], ['cb', Z, q.lb]]) { const e = $(id); e.classList.toggle('on', two); if (two) { e.style.left = c[0] + 'px'; const m = e.lastElementChild; m.textContent = `boils ${Math.round(r.rate * 100)}% of the water`; m.className = r.rate < .9 ? 'bad' : '' } }
    $('cuts').classList.toggle('on', v === 'model'); if (v === 'model') { const wide = box > 500; let o = ''; q.cuts.forEach(([a, b], i) => { o += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0] + 14}" y2="${b[1]}" stroke="#ffc04d" stroke-width="2"/>`; if (i < 10) { const y = (b[1] + q.cuts[i + 1][1][1]) / 2, x = b[0] + 22, mm = A.th[i] * 1e3, heat = 100 / (1 + A.th[i] / B.PLANT.kScale * S0.U0) * S0.gap[day] / S0.gap[0]; o += `<text x="${x}" y="${y - 3}">Slice ${i + 1}: ${mm.toFixed(2)} mm crust</text><text class="s" x="${x}" y="${y + 18}">${Math.round(heat)}% of ${wide ? 'its normal' : 'normal'} heat</text>` } }); $('cuts').innerHTML = o }
    $('dayo').classList.toggle('on', step > 0); $('dayo').classList.toggle('l', v === 'model'); $('dayo').textContent = `Day ${day + 1} since cleaning`; 
  }
  const start = s => {
    if (s?.mine) { mine = s.mine; Object.assign(plant, s.plant) } sliders(); all(); show(s?.step | 0, still ? 5 : 0); if (still) setPlay(false); let sc = null; try { sc = window.makeScene($('gl'), still) } catch (e) { $('p-water').textContent = 'The 3D view needs WebGL'; $('p-water').className = 'pin on'; $('p-water').style.cssText = 'left:50%;top:50%' }
    let prev = 0; const loop = ms => { const dt = Math.min(.05, (ms - prev) / 1e3); prev = ms; if (playing) { el += dt; if (el >= STEPS[step].s) step < END ? show(step + 1) : setPlay(false) } frame(sc, ms / 1e3); requestAnimationFrame(loop) }; requestAnimationFrame(loop); window.demo = { show, ready: !!sc };
    const ro = new ResizeObserver(plot); ro.observe($('dots').parentElement); document.fonts?.ready.then(plot);
  };
  start();
}
