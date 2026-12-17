/* AquaMesh homepage hero: the live plant, shot like film.
   The product's own twin renderer, dark, with bloom on the live flows, depth fog,
   a low slow camera close to the equipment, and one priced finding at a time.
   Everything shown is the modelled example refinery. */
const BASE = new URL('./twin/', import.meta.url);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const narrow = matchMedia('(max-width: 900px)');
const $ = (s, r = document) => r.querySelector(s);

const SHORT = {
  CTWA: 'Cooling tower drains 2x the water it needs',
  ARO: 'Condensate not returned to the boilers',
  PE1: 'Grade changes flush product to the sewer',
  AER: 'Blowers run flat out at low demand',
  BFWP: 'Feed pump wearing out early',
  E4112: 'Cooler fouling, no alarm yet',
};
const ORDER = ['ARO', 'CTWA', 'PE1', 'AER', 'BFWP', 'E4112'];
const money = (v) => (v >= 1e6 ? '$' + (v / 1e6).toFixed(2).replace(/0$/, '') + 'M' : '$' + Math.round(v / 1e3) + 'K');
const ease = (k) => 1 - Math.pow(1 - k, 4);

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

async function boot() {
  const slot = $('#plant-hero');
  if (!slot || !webglOK()) return;
  const [mod, site] = await Promise.all([
    import(new URL('twin.min.js', BASE).href),
    fetch(new URL('plant.json', BASE)).then((r) => r.json()),
  ]);
  const { createTwin, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = mod;

  const host = document.createElement('div');
  host.className = 'plant-host';
  slot.appendChild(host);
  const twin = createTwin(host, site, {
    theme: 'dark', labels: false, flags: true, pick: false, controls: true, grid: false,
    shadows: !touch, autoplay: !reduce, speed: 2.5,
    pixelRatio: Math.min(devicePixelRatio || 1, touch ? 1.5 : 2),
  });
  const { THREE, scene, camera, renderer, controls } = twin;
  const BG = 0x03060d;
  scene.background = new THREE.Color(BG);
  scene.traverse((m) => { if (m.isMesh && m.geometry?.type === 'PlaneGeometry' && m.geometry.parameters?.width >= 5000) m.material.color.set(0x060b16); });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  // bloom on the glowing pipes and flow packets (desktop); phones keep the plain render
  if (!touch) {
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.35, 0.62));
    composer.addPass(new OutputPass());
    const raw = renderer.render.bind(renderer);
    let inside = false;
    renderer.render = (s, c) => { if (inside) return raw(s, c); inside = true; try { composer.render(); } finally { inside = false; } };
    const size = () => { const r = host.getBoundingClientRect(); if (r.width && r.height) composer.setSize(r.width, r.height); };
    new ResizeObserver(size).observe(host); size();
  }

  // the camera: low, close and slow; the plant sits right of the headline on desktop
  controls.enableZoom = false; controls.enablePan = false; controls.enableRotate = !touch;
  controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.28;
  function offset() {
    const r = host.getBoundingClientRect(); if (!r.width) return;
    if (narrow.matches) camera.setViewOffset(r.width, r.height, 0, -r.height * 0.2, r.width, r.height);
    else camera.setViewOffset(r.width, r.height, -r.width * 0.2, 0, r.width, r.height);
    camera.updateProjectionMatrix();
  }
  function frameShot() {
    twin.fit();
    const t = controls.target.clone();
    const dist = camera.position.distanceTo(t) * (narrow.matches ? 0.56 : 0.7);
    const polar = 1.0, az = 0.75;
    camera.position.set(t.x + dist * Math.sin(polar) * Math.sin(az), t.y + dist * Math.cos(polar), t.z + dist * Math.sin(polar) * Math.cos(az));
    controls.minPolarAngle = controls.maxPolarAngle = polar;
    controls.update();
    scene.fog.color.set(BG); scene.fog.near = dist * 0.55; scene.fog.far = dist * 1.9;
    offset();
  }
  new ResizeObserver(offset).observe(host);
  requestAnimationFrame(frameShot);
  narrow.addEventListener?.('change', frameShot);

  // one priced finding at a time, with a leader line down to its unit
  const byPrefix = new Map(twin.findings.map((f) => [f.prefix, f]));
  const box = new THREE.Box3(), tops = new Map();
  const anchor = (id) => {
    if (!tops.has(id)) { const u = twin.unit(id); box.setFromObject(twin.object(id)); tops.set(id, new THREE.Vector3(u.pos.x, box.max.y + 1, u.pos.z)); }
    return tops.get(id);
  };
  const layer = document.createElement('div');
  layer.className = 'pins';
  host.appendChild(layer);
  const pins = ORDER.map((p) => byPrefix.get(p)).filter((f) => f && f.unit).map((f) => {
    const el = document.createElement('div');
    el.className = 'pin';
    el.innerHTML = `<div class="pin-in"><span class="pin-k">Agent found</span><b>${money(f.usd)}<small> a year</small></b><span class="pin-t">${SHORT[f.prefix] || ''}</span></div>`;
    layer.appendChild(el);
    return { f, el, on: false };
  });
  twin.flags.forEach((fl) => { fl.ring.material.color.set(0xff7a45); });
  const v = new THREE.Vector3();
  twin.on('frame', () => {
    const r = host.getBoundingClientRect();
    for (const p of pins) {
      if (!p.on) continue;
      v.copy(anchor(p.f.unit)).project(camera);
      p.el.style.transform = `translate(${((v.x * 0.5 + 0.5) * r.width).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * r.height).toFixed(1)}px)`;
      p.el.classList.toggle('back', v.z > 1 || v.x < -0.95 || v.x > 0.95);
    }
  });

  const counter = $('#plant-found'), count = $('#plant-count');
  let total = 0, i = 0;
  function tally(to) {
    const from = total, s = performance.now(); total = to;
    if (reduce || !counter) { if (counter) counter.textContent = money(to); return; }
    (function step() { const k = Math.min((performance.now() - s) / 1100, 1); counter.textContent = money(from + (to - from) * ease(k)); if (k < 1) requestAnimationFrame(step); })();
  }
  // a card is only shown where it is readable: clear of the headline, below the nav
  function clear(p) {
    v.copy(anchor(p.f.unit)).project(camera);
    const x = v.x * 0.5 + 0.5, y = -v.y * 0.5 + 0.5;
    return v.z < 1 && y > 0.26 && y < 0.92 && (narrow.matches ? y > 0.6 && y < 0.86 && x > 0.3 && x < 0.7 : x > 0.44 && x < 0.88);
  }
  function next() {
    let n = i % pins.length;
    for (let k = 0; k < pins.length && !clear(pins[n]); k++) n = (n + 1) % pins.length;
    pins.forEach((p, j) => { p.on = j === n; p.el.classList.toggle('on', p.on); });
    if (i < pins.length) { tally(pins.slice(0, i + 1).reduce((s, p) => s + p.f.usd, 0)); if (count) count.textContent = String(i + 1); }
    i++;
  }
  if (reduce) { i = pins.length - 1; next(); }
  else { setTimeout(next, 1400); setInterval(next, 3400); }

  // only draw while the hero is on screen (a zero-size host skips the render)
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((e) => { host.style.display = e.isIntersecting ? '' : 'none'; })).observe(slot);
  setTimeout(() => document.documentElement.classList.add('plant-live'), 300);
}

const go = () => boot().catch((e) => console.warn('plant3d', e));
if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 900 }); else setTimeout(go, 250);
