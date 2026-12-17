/* AquaMesh homepage: the live 3D plant.
   One twin (the product's own renderer) is created once and its host moves between
   the hero slot and the pinned "Find it. Prove it. Run it." slot, so a phone never
   runs two WebGL scenes. Everything shown is the modelled example refinery. */
const BASE = new URL('./twin/', import.meta.url);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
const narrow = matchMedia('(max-width: 900px)');
const $ = (s, r = document) => r.querySelector(s);

const SHORT = {
  ARO: 'Condensate not returned',
  PE1: 'Grade changes flush product',
  BFWP: 'Feed pump wearing out',
  CTWA: 'Tower drains 2x the water it needs',
  AER: 'Blowers ignore demand',
  CTWD: 'Pumps throttled against each other',
  E4112: 'Cooler fouling, no alarm yet',
  CTWC: 'Inhibitor dosed for a bad week',
  CTWB: 'Control probe drifting',
};
const ORDER = ['ARO', 'PE1', 'BFWP', 'CTWA', 'AER', 'CTWD', 'E4112', 'CTWC', 'CTWB'];
const money = (v) => (v >= 1e6 ? '$' + (v / 1e6).toFixed(v >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M' : '$' + Math.round(v / 1e3) + 'K');
const ease = (k) => 1 - Math.pow(1 - k, 4);

function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

async function boot() {
  const heroSlot = $('#plant-hero'), storySlot = $('#plant-story');
  if (!heroSlot || !webglOK()) return;
  const [{ createTwin }, site] = await Promise.all([
    import(new URL('twin.min.js', BASE).href),
    fetch(new URL('plant.json', BASE)).then((r) => r.json()),
  ]);

  const host = document.createElement('div');
  host.className = 'plant-host';
  const pinLayer = document.createElement('div');
  pinLayer.className = 'pins';
  heroSlot.appendChild(host);

  const twin = createTwin(host, site, {
    theme: { background: 0xf7f9ff, ground: 0xfbfcff, grid: [0xeef2fa, 0xf5f7fc] },
    labels: false, flags: true, pick: false, controls: true, shadows: !touch,
    autoplay: !reduce, speed: 3, pixelRatio: Math.min(devicePixelRatio || 1, touch ? 1.5 : 2),
  });
  host.appendChild(pinLayer);
  const LOSS = 0xf0643c, FIXED = 0x1f9d63;
  twin.flags.forEach((f) => f.ring.material.color.set(LOSS));
  const { THREE, camera, controls } = twin;
  controls.enableZoom = false; controls.enablePan = false; controls.enableRotate = !touch;
  controls.autoRotate = !reduce; controls.autoRotateSpeed = 0.45;
  controls.minPolarAngle = 0.55; controls.maxPolarAngle = 1.2;

  // frame the plant a little tighter than the library's fit, and remember it
  const home = { pos: null, target: null };
  function setHome() {
    twin.fit();
    camera.position.lerp(controls.target, narrow.matches ? 0.42 : 0.22);
    controls.update();
    home.pos = camera.position.clone(); home.target = controls.target.clone();
  }
  requestAnimationFrame(setHome);

  // findings, keyed by prefix, with the unit's world position for its pin
  const byPrefix = new Map(twin.findings.map((f) => [f.prefix, f]));
  const top = new Map();
  const box = new THREE.Box3();
  function anchor(unitId) {
    if (!top.has(unitId)) {
      const u = twin.unit(unitId), o = twin.object(unitId);
      box.setFromObject(o);
      top.set(unitId, new THREE.Vector3(u.pos.x, box.max.y + 1.5, u.pos.z));
    }
    return top.get(unitId);
  }
  const pins = ORDER.map((p) => byPrefix.get(p)).filter((f) => f && f.unit).map((f) => {
    const el = document.createElement('div');
    el.className = 'pin';
    el.innerHTML = `<div class="pin-in"><b>${money(f.usd)}<small> a year</small></b><span>${SHORT[f.prefix] || ''}</span></div>`;
    pinLayer.appendChild(el);
    return { f, el, on: false };
  });

  // project pins every frame (cheap: a handful of elements)
  const v = new THREE.Vector3();
  twin.on('frame', () => {
    const r = host.getBoundingClientRect();
    for (const p of pins) {
      if (!p.on) continue;
      v.copy(anchor(p.f.unit)).project(camera);
      let x = (v.x * 0.5 + 0.5) * r.width; const y = (-v.y * 0.5 + 0.5) * r.height;
      const edge = Math.min(110, r.width / 2); x = Math.max(edge, Math.min(r.width - edge, x));
      p.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      p.el.classList.toggle('back', v.z > 1);
    }
    tween?.();
  });
  const show = (p, on) => { p.on = on; p.el.classList.toggle('on', on); };

  // camera tween (used by the story)
  let tween = null;
  function moveTo(pos, target, ms = 1200) {
    const p0 = camera.position.clone(), t0 = controls.target.clone(), s = performance.now();
    tween = () => {
      const k = Math.min((performance.now() - s) / ms, 1), e = ease(k);
      camera.position.lerpVectors(p0, pos, e); controls.target.lerpVectors(t0, target, e);
      if (k >= 1) tween = null;
    };
  }
  function focusUnit(id, dist = 0.42) {
    const a = anchor(id).clone(); a.y = Math.max(4, a.y - 4);
    const dir = home.pos.clone().sub(home.target).multiplyScalar(dist);
    moveTo(a.clone().add(dir), a);
  }

  // hero: counter and a rolling set of pins
  const counter = $('#plant-found'), count = $('#plant-count');
  let found = 0, shown = 0, heroTimer = 0;
  function animateCounter(to) {
    if (!counter) return;
    const from = found, s = performance.now(); found = to;
    const step = () => {
      const k = Math.min((performance.now() - s) / 900, 1);
      counter.textContent = money(from + (to - from) * ease(k));
      if (k < 1) requestAnimationFrame(step);
    };
    reduce ? (counter.textContent = money(to)) : step();
  }
  function heroTick() {
    // show the newest three revealed pins; once all are found, keep cycling through them
    const i = shown % pins.length, win = (narrow.matches ? [i] : [i, i - 1, i - 2]).filter((j) => shown >= pins.length ? true : j >= 0).map((j) => (j + pins.length) % pins.length);
    pins.forEach((p, j) => show(p, win.includes(j)));
    if (shown < pins.length) {
      animateCounter(pins.slice(0, shown + 1).reduce((s, p) => s + p.f.usd, 0));
      if (count) count.textContent = String(shown + 1);
    }
    shown++;
  }
  function startHero() {
    stopHero();
    controls.autoRotate = !reduce;
    if (home.pos) moveTo(home.pos, home.target, 900);
    twin.select(null, null, { fly: false });
    if (reduce) { shown = pins.length - 1; heroTick(); return; }
    heroTick(); heroTimer = setInterval(heroTick, 2600);
  }
  function stopHero() { clearInterval(heroTimer); heroTimer = 0; }

  // story: three steps drive the same scene
  const steps = [...document.querySelectorAll('[data-step]')];
  const cards = $('#story-cards');
  let mode = 'hero', step = -1;
  const ARO = byPrefix.get('ARO')?.unit;
  function setStep(n) {
    if (n === step) return; step = n;
    steps.forEach((s, i) => s.classList.toggle('active', i === n));
    cards?.setAttribute('data-show', String(n));
    controls.autoRotate = false;
    if (n === 0) {
      moveTo(home.pos, home.target);
      pins.forEach((p, i) => show(p, i < (narrow.matches ? 2 : 5)));
      twin.select(null, null, { fly: false });
      twin.flags.forEach((f) => f.ring.material.color.set(LOSS));
    } else if (n === 1 && ARO) {
      pins.forEach((p) => show(p, p.f.prefix === 'ARO'));
      twin.select(ARO, null, { fly: false });
      focusUnit(ARO);
    } else if (n === 2 && ARO) {
      pins.forEach((p) => show(p, false));
      twin.select(ARO, null, { fly: false });
      focusUnit(ARO, 0.55);
      setTimeout(() => { if (step === 2) twin.flags.get(ARO)?.ring.material.color.set(FIXED); }, reduce ? 0 : 1500);
    }
  }

  function place(where) {
    if (where === mode) return;
    mode = where;
    (where === 'story' ? storySlot : heroSlot).appendChild(host);
    requestAnimationFrame(() => twin.resize());
    if (where === 'hero') { step = -1; twin.flags.forEach((f) => f.ring.material.color.set(LOSS)); startHero(); }
    else { stopHero(); setStep(Math.max(0, activeStep())); }
  }
  function activeStep() {
    const mid = innerHeight * 0.55; let best = 0;
    steps.forEach((s, i) => { if (s.getBoundingClientRect().top < mid) best = i; });
    return best;
  }

  // the twin stops drawing when neither slot is on screen (a zero-size host skips render)
  const story = $('#how');
  let heroSeen = true, storySeen = false;
  const sleep = () => { host.style.display = heroSeen || storySeen ? '' : 'none'; };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => es.forEach((e) => { heroSeen = e.isIntersecting; sleep(); })).observe(heroSlot);
    if (storySlot && story) {
      new IntersectionObserver((es) => es.forEach((e) => { storySeen = e.isIntersecting; place(storySeen ? 'story' : 'hero'); sleep(); }), { rootMargin: '-35% 0px -35% 0px' }).observe(story);
      addEventListener('scroll', () => { if (mode === 'story') setStep(activeStep()); }, { passive: true });
    }
  }

  // fade the canvas in over the poster once the first frames are drawn
  setTimeout(() => document.documentElement.classList.add('plant-live'), 250);
  startHero();
}

const go = () => boot().catch((e) => console.warn('plant3d', e));
if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 1200 }); else setTimeout(go, 300);
