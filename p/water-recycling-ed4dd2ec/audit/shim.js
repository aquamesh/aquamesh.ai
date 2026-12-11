/* Stands in for the audit server: replays the recorded run of the real app, one reply per click. */
(() => {
  // Own storage, in memory: hosted inside the real app, the demo must not touch its saved workspace, theme or sign-in.
  for (const k of ['localStorage', 'sessionStorage']) { const m = new Map(); Object.defineProperty(window, k, { configurable: true, value: { getItem: (x) => (m.has(String(x)) ? m.get(String(x)) : null), setItem: (x, v) => { m.set(String(x), String(v)); }, removeItem: (x) => { m.delete(String(x)); }, clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } } }); }
  const D = window.__OPS, W = '/api/workspaces/aquamesh', clone = (o) => JSON.parse(JSON.stringify(o)), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const twinStart = Date.parse(D.twin[0].conv.updatedAt), auditStart = Date.parse(D.audit[0].conv.updatedAt), now = Date.now();
  // the audit reads as made a few minutes ago, the twin just now
  const date = (s) => { const t = Date.parse(s); return new Date(t >= twinStart ? now - 60e3 + (t - twinStart) : now - 6 * 60e3 + (t - auditStart)).toISOString(); };
  const dated = (o) => typeof o === 'string' ? (/^2026-12-1[01]T[\d:.]+Z$/.test(o) ? date(o) : o) : Array.isArray(o) ? o.map(dated) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, dated(v)])) : o;
  if (!crypto.randomUUID) crypto.randomUUID = () => 'x'.repeat(8).replace(/x/g, () => (Math.random() * 16 | 0).toString(16)) + '-demo-demo-demo-demodemodemo';
  const A = D.audit, T = D.twin, acid = A[0].cid, tcid = T[0].cid, chats = {}, step = {}, jobs = {}; let nj = 0;
  const saved = (cid) => D.gets[`${W}/chats/${cid}`]; chats[acid] = clone(saved(acid)); chats[tcid] = clone(saved(tcid));
  const FILES = { historian: ['SandstoneValley_WRP_SCADA_export_Apr-May2026.csv', 2400] };
  const full = (conv) => conv.messages.flatMap((m) => m.cards || []).find((c) => c.type === 'data');
  const script = (cid) => (cid === acid ? A : T);
  async function upload(url) {
    const id = new URLSearchParams(url.split('?')[1]).get('item'), conv = chats[acid], src = full(A[4].conv).items.find((i) => i.id === id); if (!src?.files?.length) return null;
    const m = conv.messages.find((x) => (x.cards || []).some((c) => c.type === 'data')), it = full(conv).items.find((i) => i.id === id); Object.assign(it, clone(src)); m.v = (m.v || 0) + 1; return { conv: clone(conv) };
  }
  async function reply(method, path, body) {
    const p = path.split('?')[0]; let m;
    if (method === 'GET') {
      if ((m = p.match(/\/chats\/([^/]+)$/))) return chats[m[1]] ? clone(chats[m[1]]) : null;
      if (D.gets[path] || D.gets[p]) return clone(D.gets[path] || D.gets[p]);
      return null;
    }
    if (p === W + '/flows') {
      const s = body.kind === 'audit' ? A : body.kind === 'twin' ? T : null; if (!s) return null;
      await wait(250); step[s[0].cid] = 0; chats[s[0].cid] = clone(s[0].conv); return clone(s[0]);
    }
    if ((m = p.match(/\/chats\/([^/]+)\/answer$/))) {
      const cid = m[1], s = script(cid), a = body?.value?.action; if (a && a !== 'done') return null;
      const next = s[Math.min((step[cid] = (step[cid] ?? 0) + 1), s.length - 1)]; await wait(350);
      const r = clone(next); if (r.jobId) jobs[r.jobId] = { events: D.sse[r.jobId], speed: cid === acid ? 2 : 1, end: () => { chats[cid] = clone(saved(cid)); } };
      chats[cid] = clone(r.conv); return r;
    }
    if (p === W + '/chat') {
      const q = body.message, hit = D.answers.find((x) => new RegExp(x.re, 'i').test(q)), text = hit ? hit.reply : 'This saved demo answers the suggested questions. The live product answers anything from the audit.', id = 'say' + ++nj;
      const c = (chats[body.cid] ||= { id: body.cid, messages: [], changes: [], title: 'Question' }), parts = text.match(/\S+\s*/g); let t = 500;
      jobs[id] = { speed: 1, events: parts.map((d) => [(t += 22), JSON.stringify({ type: 'text', delta: d })]).concat([[t + 150, JSON.stringify({ type: 'done' })]]), end: () => c.messages.push({ id: id + 'u', role: 'user', text: q }, { id: id + 'a', role: 'assistant', text }) };
      return { jobId: id };
    }
    return null;
  }
  const F = window.fetch.bind(window), api = (u) => { u = String(u?.url || u); const i = u.indexOf('/api/'); return i >= 0 && (i === 0 || u.startsWith('file:') || u.startsWith(location.origin)) ? u.slice(i) : null; };
  window.fetch = async (u, o = {}) => { const p = api(u); if (!p) return F(u, o); let b = null; try { b = JSON.parse(o.body); } catch {} const r = await reply(o.method || 'GET', p, b); if (r === null) console.warn('demo: no reply for', o.method || 'GET', p); return new Response(JSON.stringify(r === null ? { error: 'Switched off in this demo. The saved plant stays as it is.' } : dated(r)), { status: r === null ? 400 : 200, headers: { 'content-type': 'application/json' } }); };
  window.EventSource = function (u) { const id = u.split('/')[3], j = jobs[id] || { events: [[0, '{"type":"done"}']], speed: 1 }; this.readyState = 1; this.close = () => { this.readyState = 2; }; j.events.forEach(([t, d], i) => setTimeout(() => { if (this.readyState === 2) return; if (i === j.events.length - 1) j.end?.(); this.onmessage?.({ data: d }); }, t / j.speed + 20)); };
  window.XMLHttpRequest = function () { this.upload = {}; this.open = (m, u) => { this.u = api(u) || u; }; this.setRequestHeader = () => {}; this.send = async () => { const id = new URLSearchParams(this.u.split('?')[1]).get('item'), ms = FILES[id]?.[1] || 300; for (let i = 1; i <= 20; i++) { await wait(ms / 20); this.upload.onprogress?.({ lengthComputable: true, loaded: i, total: 20 }); } await wait(350); const r = /\/upload\?/.test(this.u) ? await upload(this.u) : null; this.status = r ? 200 : 400; this.responseText = JSON.stringify(r ? dated(r) : { error: 'Switched off in this demo.' }); this.onload?.(); }; };
  // How it works, under the start buttons of the empty start screen
  window.__how = () => { const d = document.createElement('div'); d.className = 'how'; d.innerHTML = '<div class="ey">How it works</div><div class="rw">' +
    [['01', 'Your sensors', 'Already installed, whatever state they are in'], ['02', 'Your SCADA export', 'One file, as it is: gaps and all'], ['03', 'AquaMesh', 'Reads your tag names, works around gaps and dead sensors, prices every loss'], ['04', 'Your team and client', 'Findings, report and a 3D twin']]
      .map(([n, b, t], i) => `${i ? '<div class="ar">→</div>' : ''}<div class="st${i === 2 ? ' am' : ''}"><div class="n">${n}</div><b>${b}</b><span>${t}</span></div>`).join('') +
    '</div><div class="ok"><span><i>✓</i>No model to build</span><span><i>✓</i>No tag list</span><span><i>✓</i>No data cleanup</span></div>'; return d; };
  // Upload buttons add the plant's own file instead of opening a file window.
  const click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return click.call(this); const t = this.closest('.drow')?.textContent || '', id = /historian/i.test(t) ? 'historian' : null; if (!id) return; const dt = new DataTransfer(); dt.items.add(new File(['demo'], FILES[id][0])); this.files = dt.files; this.dispatchEvent(new Event('change')); };
  document.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a) return; const h = a.getAttribute('href') || '', stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (h === '#twin') { stop(); parent.postMessage({ go: 'twin' }, '*'); } else if (h.includes('report.pdf')) { stop(); window.open('../report.pdf', '_blank'); }
    else if (h.startsWith('/api/')) { stop(); const f = (D.gets[`${W}/projects/${D.ids.pid}/files`].files || []).find((x) => h.includes(x.id)); if (f && /\.pdf$/.test(f.name)) window.open('../files/' + f.name, '_blank'); } }, true);
  addEventListener('message', (e) => { if (e.data?.scroll) { const want = e.data.scroll; let n = 0; const go = () => { const el = want === 'note' ? document.querySelector('.note.warn') : [...document.querySelectorAll('h3')].find((x) => x.textContent.trim() === want); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); else if (n++ < 20) setTimeout(go, 150); }; setTimeout(go, 400); } if (e.data?.hash != null) [...document.querySelectorAll('#chat button')].find((b) => b.textContent === '✕' && b.offsetParent)?.click(); if (e.data?.hash != null) { if (location.hash === e.data.hash) return; location.hash = e.data.hash; } if (e.data?.fresh) document.querySelector('#newchat')?.click(); });
  addEventListener('keydown', (e) => { if (['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', 'n', 'N'].includes(e.key) && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) parent.postMessage({ key: e.key }, '*'); });
})();
