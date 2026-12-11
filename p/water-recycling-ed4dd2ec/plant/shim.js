/* Stands in for the platform: answers the dashboard's requests from the saved plant, keeps clicks, moves with the clock. */
(() => {
  // Own storage, in memory: hosted inside the real app, the demo must not touch its saved workspace, theme or sign-in.
  for (const k of ['localStorage', 'sessionStorage']) { const m = new Map(); Object.defineProperty(window, k, { configurable: true, value: { getItem: (x) => (m.has(String(x)) ? m.get(String(x)) : null), setItem: (x, v) => { m.set(String(x), String(v)); }, removeItem: (x) => { m.delete(String(x)); }, clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } } }); }
  const D = window.__PLANT, SID = D['/v1/sites'].sites[0].id, t0 = Date.now(), iso = (ms) => new Date(ms).toISOString();
  const real = (s) => s.startsWith('@@') ? s : iso(Date.now() - parseFloat(s.slice(1)) * 864e5);
  const live = (o) => typeof o === 'string' ? (/^@-?[\d.]+$/.test(o) ? real(o) : o.replace(/@@(\d+)@@/g, (_, d) => iso(Date.now() - d * 864e5).slice(0, 10))) : Array.isArray(o) ? o.map(live) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, live(v)])) : o;
  for (const [k, v] of [['token', 'demo'], ['role', 'operator'], ['platformAdmin', '0'], ['email', 'ops@sandstone.example']]) sessionStorage.setItem('aq.live.' + k, v);
  localStorage.removeItem('aq.live.api');
  const S = '/v1/sites/SITE/', recs = D[S + 'recommendations'].recommendations, cmds = D[S + 'commands'].commands;
  const state = (k) => /_xs|_xc/.test(k);
  function value(key, ms) { const a = D.__live[key], d = new Date(ms), q = (d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60) / 15, day = Math.floor((ms - d.getTimezoneOffset() * 6e4) / 864e5) % 4, i = day * 96 + q, n = a.length, lo = Math.floor(i) % n, hi = (lo + 1) % n, f = i - Math.floor(i); return state(key) ? a[lo] : a[lo] + (a[hi] - a[lo]) * f; }
  function readings(q) { const keys = q.get('keys')?.split(',') || Object.keys(D.__live), one = !!q.get('keys'), min = +q.get('minutes') || 180, st = one ? 3 : 30, out = [], now = Date.now() - 3000; for (let m = min; m >= 0; m -= st) for (const k of keys) if (D.__live[k]) out.push({ key: k, ts: iso(now - m * 6e4), value: +value(k, now - m * 6e4).toFixed(3), quality: 'good' }); return { readings: out }; }
  function predictions() { const out = [], now = Date.now(); for (let b = 0; b < 8; b++) for (const [k, p] of Object.entries(D.__preds)) { const ms = now - b * 18e5, d = new Date(ms), n = p.p.length, per = n / 4, day = Math.floor((ms - d.getTimezoneOffset() * 6e4) / 864e5) % 4, i = Math.floor(day * per + (d.getHours() + d.getMinutes() / 60) / 24 * per) % n, v = p.p[i]; out.push({ model_key: k, kind: k === 'anomaly' ? 'anomaly' : 'forecast', ts: iso(ms), horizon_min: p.q ? 30 : null, value: v, lower: p.q ? v - p.q : null, upper: p.q ? v + p.q : null, detail: p.q ? {} : { drivers: [v > 1 ? 'above alarm level' : 'normal'] } }); } return { predictions: out }; }
  const isOpen = (r) => ['open', 'acknowledged'].includes(r.status);
  const summary = () => { const o = recs.filter((r) => r.status === 'open' || r.status === 'acknowledged' || r.status === 'accepted'), n = (s) => o.filter((r) => r.severity === s).length; return { open: o.length, critical: n('critical'), warning: n('warning'), info: n('info'), openAnnualValue: o.reduce((s, r) => s + (r.usd_annual || 0), 0), accepted: recs.filter((r) => r.status === 'accepted').length, resolved: recs.filter((r) => r.status === 'resolved').length }; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function answer(method, path, q, body) {
    const p = path.replace(SID, 'SITE'); let m;
    if (method === 'GET') {
      if (p === S + 'readings') return readings(q);
      if (p === S + 'predictions') return predictions();
      if (p === S + 'recommendations/summary') return summary();
      if (p === S + 'recommendations') { const s = q.get('status') || 'all'; return live({ recommendations: recs.filter((r) => s === 'all' || s.split(',').includes(r.status)) }); }
      if (D[p]) return live(D[p]);
    }
    if ((m = p.match(/^\/v1\/recommendations\/([^/]+)\/(\w+)/))) { const r = recs.find((x) => x.id === m[1]); r.status = { acknowledge: 'acknowledged', accept: 'accepted', dismiss: 'dismissed', resolve: 'resolved' }[m[2]]; if (body?.note) r.outcome_note = body.note; return live(r); }
    if ((m = p.match(/^\/v1\/commands\/([^/]+)\/(approve|reject)/))) {
      const c = cmds.find((x) => x.id === m[1]); if (m[2] === 'reject') { c.status = 'rejected'; c.interlock_note = 'Rejected by the operator'; return c; }
      c.status = 'approved'; if (window.__aq) window.__aq.approved = { ...window.__aq.approved, ['air']: true }; c.interlock_note = 'Approved by you. Waiting for the plant gateway'; setTimeout(() => { c.status = 'applied'; c.interlock_note = 'Gateway re-checked the plant’s own limits and wrote the setpoint'; }, 5000);
      const r = recs.find((x) => x.signal_keys.includes(c.signal_key) && x.status === 'open'); if (r) r.status = 'accepted'; return c;
    }
    if (p === S + 'chat') { await wait(1100); const t = body.messages.at(-1).content.toLowerCase(), a = D.__answers.find((x) => new RegExp(x.re).test(t)); return { reply: a ? a.reply : 'This saved demo answers the suggested questions. Try one about **priorities**, **cost**, **compliance**, **savings** or **shift handover**.', grounding: a ? { recommendations: recs.filter(isOpen).length, signals: Object.keys(D.__live).length } : undefined }; }
    if (/recommendations\/scan$|\/optimize$/.test(p)) { await wait(900); return { started: true }; }
    if (/reports\/generate$/.test(p)) { await wait(700); return { ok: true }; }
    if (p === S + 'chats') return { id: 'demo' };
    return null;
  }
  const F = window.fetch.bind(window);
  window.fetch = async (u, o = {}) => { const url = new URL(String(u?.url || u), 'https://plant.demo'); if (url.host !== 'plant.demo') return F(u, o); const r = await answer(o.method || 'GET', url.pathname, url.searchParams, o.body ? JSON.parse(o.body) : null); if (r === null) console.warn('demo: no reply for', o.method || 'GET', url.pathname); return new Response(JSON.stringify(r ?? { error: 'Switched off in this demo.' }), { status: r ? 200 : 400, headers: { 'content-type': 'application/json' } }); };
  window.WebSocket = function () { this.close = () => {}; };
  const label = { models: 'ML models', signals: 'Live signals', knowledge: 'Plant knowledge' };
  // The twin is the page; the dashboard opens over it from its own Live button.
  const shut = () => document.querySelector('.live-panel .up-close')?.click();
  const tab = (t, n = 0) => { if (!document.querySelector('.live-panel')) document.querySelector('.live-chip')?.click(); const want = label[t] || t[0].toUpperCase() + t.slice(1), b = [...document.querySelectorAll('.live-tab')].find((x) => x.textContent === want); if (b) { b.click(); document.querySelector('.live-body')?.scrollTo(0, 0); } else if (n < 40) setTimeout(() => tab(t, n + 1), 100); };
  addEventListener('message', (e) => { if (e.data?.tab || e.data?.twin) window.__startTwin?.(); if (e.data?.twin) shut(); if (e.data?.tab) tab(e.data.tab); });
  addEventListener('keydown', (e) => { if (['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', 'n', 'N'].includes(e.key) && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) parent.postMessage({ key: e.key }, '*'); });
  document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b?.textContent === 'Sign out') { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
})();
