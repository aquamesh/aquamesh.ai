// Two sets: the whole machine, and one tube cut open. Reads thickness and flow from the model; never feeds back into it.
window.makeScene = function (canvas, still) {
  const T = THREE, S = new T.Scene(), cam = new T.PerspectiveCamera(27, 1, .1, 100);
  const G = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  G.outputEncoding = T.sRGBEncoding; G.toneMapping = T.ACESFilmicToneMapping; G.toneMappingExposure = 1; G.shadowMap.enabled = true; G.shadowMap.type = T.PCFSoftShadowMap;
  // studio: soft boxes that only exist as reflections
  const room = new T.Scene(), box = (x, y, z, w, h, d, c, k) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); room.add(m) };
  room.background = new T.Color('#0d2428'); box(-9, 5, 5, .3, 9, 4, '#fff4e6', 3.2); box(9, 4, 3, .3, 8, 2.5, '#cfeef0', 2.2); box(0, 11, 0, 9, .3, 5, '#ffffff', 1.6); box(3, 2, 11, 1.2, 8, .3, '#ffffff', 1.4);
  S.environment = new T.PMREMGenerator(G).fromScene(room, .03).texture;
  const key = new T.DirectionalLight('#fff1de', 1.5); key.position.set(-5, 10, 9); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -3, far: 30 }); key.shadow.bias = -.0006; key.shadow.normalBias = .03; S.add(key);
  const rim = new T.DirectionalLight('#7fe0e6', .8); rim.position.set(6, 6, -8); S.add(rim);
  const M = (c, metalness, roughness, o) => new T.MeshStandardMaterial(Object.assign({ color: new T.Color(c).convertSRGBToLinear(), metalness, roughness }, o));
  const steel = M('#c3cdcf', .85, .32), inner = M('#4d6266', .7, .5, { side: T.DoubleSide }), dark = M('#4a5a5d', .6, .5), paint = M('#f0683f', .2, .45), tubeM = M('#d98a4e', .7, .34), salt = M('#ffffff', 0, .88, { flatShading: true, vertexColors: true }), bare = new T.Color('#d98a4e').convertSRGBToLinear(), white = new T.Color('#fbf6ea').convertSRGBToLinear(), mix = new T.Color(), deck = M('#40565a', .6, .6);
  const world = new T.Group(); S.add(world);
  const floor = new T.Mesh(new T.CircleGeometry(16, 64), new T.ShadowMaterial({ opacity: .38 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; world.add(floor);
  // falling water: streaks that scroll
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const x = cv.getContext('2d'); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) { const X = rnd() * 128, Y = rnd() * 256, h = 20 + rnd() * 90, g = x.createLinearGradient(0, Y, 0, Y + h); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.8, `rgba(255,255,255,${.25 + rnd() * .6})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; for (const o of [0, -256]) { x.save(); x.translate(0, o); x.fillRect(X, Y, 1 + rnd() * 2, h); x.restore() } }
  const L = 5.2, Y0 = 1.75, RT = .085, NZ = 44, NA = 12, P = [];
  for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) { const X = (q + r / 2) * .29, Z = r * .251; if (Math.hypot(X, Z) < 1.08) P.push([X, Z]) }
  const noise = [0, 1, 2].map(() => Array.from({ length: (NZ + 1) * NA }, () => rnd()));
  function vessel(px) {
    const g = new T.Group(); g.position.x = px; world.add(g); const add = (geo, m, X = 0, Y = 0, Z = 0, o = g) => { const e = new T.Mesh(geo, m); e.position.set(X, Y, Z); e.castShadow = e.receiveShadow = true; o.add(e); return e };
    const cut = [Math.PI * .47, Math.PI * 1.06], shell = (r, h, y, m) => add(new T.CylinderGeometry(r, r, h, 56, 1, true, cut[0], cut[1] + .001), m, 0, y);
    shell(1.32, L, Y0 + L / 2, steel).material = steel; shell(1.29, L, Y0 + L / 2, inner); steel.side = T.DoubleSide;
    // cut edges, flanges, bolts
    for (const a of [cut[0], cut[0] + cut[1]]) { const e = add(new T.BoxGeometry(.07, L, .07), paint, Math.sin(a) * 1.305, Y0 + L / 2, Math.cos(a) * 1.305); e.rotation.y = a }
    const bolts = new T.InstancedMesh(new T.CylinderGeometry(.028, .028, .2, 6), dark, 128), m4 = new T.Matrix4(); let b = 0;
    for (const y of [Y0, Y0 + L]) { add(new T.CylinderGeometry(1.5, 1.5, .09, 64), steel, 0, y); for (let i = 0; i < 32; i++) { const a = i / 32 * 6.283; for (const k of [0]) bolts.setMatrixAt(b++, m4.makeTranslation(Math.sin(a) * 1.42, y, Math.cos(a) * 1.42)) } }
    bolts.count = b; g.add(bolts);
    add(new T.SphereGeometry(1.32, 48, 20, 0, 6.2832, 0, 1.5708), steel, 0, Y0 + L + .05).scale.y = .55; // head
    // sump: glass-fronted so the brine shows
    const sg = add(new T.CylinderGeometry(1.32, 1.32, .95, 56, 1, true), M('#a9c4c6', .1, .08, { transparent: true, opacity: .22, side: T.DoubleSide, depthWrite: false }), 0, Y0 - .52); sg.castShadow = false;
    const brine = add(new T.CylinderGeometry(1.27, 1.27, .55, 56), M('#2fa3a8', .1, .15, { transparent: true, opacity: .86 }), 0, Y0 - .7); add(new T.CylinderGeometry(1.42, 1.32, .1, 56), steel, 0, Y0 - 1.02);
    for (let i = 0; i < 4; i++) { const a = .785 + i * 1.5708; add(new T.CylinderGeometry(.07, .07, Y0 - 1.0, 12), dark, Math.sin(a) * 1.15, (Y0 - 1.0) / 2, Math.cos(a) * 1.15); add(new T.CylinderGeometry(.15, .15, .04, 16), dark, Math.sin(a) * 1.15, .02, Math.cos(a) * 1.15) }
    // vapour duct to the compressor, recirculation pump and riser, on the back
    const pipe = (pts, r, m) => add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), false, 'catmullrom', .12), 60, r, 18), m), s = Math.sign(px) || 1;
    pipe([[0, Y0 + L + .5, -.2], [0, Y0 + L + 1.0, -.4], [s * .5, Y0 + L + 1.12, -1.2], [s * 1.6, Y0 + L + .9, -1.7], [s * 1.75, 3.0, -1.7], [s * 1.75, 1.0, -1.7]], .24, steel);
    add(new T.BoxGeometry(1.5, .16, 1.1), dark, s * 1.85, .1, -1.6); const vol = add(new T.CylinderGeometry(.5, .5, .36, 40), paint, s * 1.75, .72, -1.6); vol.rotation.x = 1.5708; const mot = add(new T.CylinderGeometry(.26, .26, .7, 28), dark, s * 1.75, .72, -1.05); mot.rotation.x = 1.5708;
    pipe([[-s * .5, Y0 - 1.05, -.5], [-s * .6, .35, -.8], [-s * 1.5, .35, -1.1], [-s * 1.75, .8, -1.1], [-s * 1.75, 4, -1.1], [-s * 1.75, Y0 + L + .1, -1.1], [-s * 1.2, Y0 + L + .35, -.5]], .1, paint);
    const pm = add(new T.CylinderGeometry(.24, .24, .5, 28), dark, -s * 1.5, .38, -.85); pm.rotation.x = 1.5708; add(new T.BoxGeometry(.7, .1, 1), dark, -s * 1.5, .06, -.95);
    // tubes, film, crust
    const tubes = new T.InstancedMesh(new T.CylinderGeometry(RT, RT, L, 16, 1, true), tubeM, P.length); tubes.castShadow = tubes.receiveShadow = true; g.add(tubes);
    const tex = new T.CanvasTexture(cv); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(1, 3); const fm = new T.MeshBasicMaterial({ map: tex, color: new T.Color('#8fe6ec').convertSRGBToLinear(), transparent: true, opacity: .8, depthWrite: false });
    const film = [0, 1, 2].map(k => { const n = P.filter((_, i) => i % 3 === k).length, geo = new T.CylinderGeometry(1, 1, L, NA, NZ, true), e = new T.InstancedMesh(geo, fm, n); e.renderOrder = 2; g.add(e); return e });
    const crust = [0, 1, 2].map(k => { const e = new T.InstancedMesh(new T.CylinderGeometry(1, 1, L, NA, NZ, true), salt, film[k].count); e.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array((NZ + 1) * (NA + 1) * 3), 3)); e.castShadow = e.receiveShadow = true; g.add(e); return e });
    P.forEach(([X, Z], i) => { m4.makeTranslation(X, Y0 + L / 2, Z); tubes.setMatrixAt(i, m4); film[i % 3].setMatrixAt(i / 3 | 0, m4); crust[i % 3].setMatrixAt(i / 3 | 0, m4) });
    const ND = 260, drops = new T.InstancedMesh(new T.SphereGeometry(.022, 6, 5), new T.MeshStandardMaterial({ color: '#c9ffff', emissive: '#4fc4c8', emissiveIntensity: .5, roughness: .1 }), ND); g.add(drops); drops.frustumCulled = false;
    const D = Array.from({ length: ND }, () => [P[rnd() * P.length | 0], rnd()]), NV = 90, vg = new T.BufferGeometry(); vg.setAttribute('position', new T.BufferAttribute(new Float32Array(NV * 3), 3));
    const sc = document.createElement('canvas'); sc.width = sc.height = 64; const c2 = sc.getContext('2d'), rg = c2.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); c2.fillStyle = rg; c2.fillRect(0, 0, 64, 64);
    const vap = new T.Points(vg, new T.PointsMaterial({ map: new T.CanvasTexture(sc), size: .5, transparent: true, opacity: .16, depthWrite: false })); vap.frustumCulled = false; g.add(vap); const V = Array.from({ length: NV }, () => [rnd() * 6.283, 1.12 + rnd() * .2, rnd()]);
    let last = '';
    return { quiet() { for (const e of [...film, ...crust, drops]) e.visible = false; }, set(th, rate, clean, t) { if (!th) { brine.scale.y = .9 + .06 * Math.sin(t * 1.3); const vp = vg.attributes.position; for (let i = 0; i < NV; i++) { const [a, r, o] = V[i], u = (o + t * .13) % 1; vp.setXYZ(i, Math.sin(a) * r, Y0 + .3 + u * (L - .3), Math.cos(a) * r) } vp.needsUpdate = true; return }
      const key = Array.from(th).map(v => (v * 2e5) | 0).join();
      if (key !== last) { last = key; for (let k = 0; k < 3; k++) for (const [mesh, extra] of [[crust[k], 0], [film[k], .012]]) { const p = mesh.geometry.attributes.position; let max = 0;
        for (let j = 0; j <= NZ; j++) { const f = Math.min(8.999, Math.max(0, j / NZ * 10 - .5)), i0 = f | 0, mm = 1e3 * (th[i0] + (th[i0 + 1] - th[i0]) * (f - i0));
          for (let a = 0; a <= NA; a++) { const n = noise[k][j * NA + a % NA], thick = Math.min(.13, mm * mm * .06 + mm * .02) * (.55 + .9 * n), r = RT + (thick > .002 ? thick : -.004) + extra + (extra && thick <= .002 ? .004 : 0), A = a / NA * 6.2832; p.setXYZ(j * (NA + 1) + a, Math.sin(A) * r, L / 2 - j / NZ * L, Math.cos(A) * r); max = Math.max(max, thick); if (!extra) { const w = Math.min(1, Math.max(0, mm * 2.1 - .75 + n * .9 - .1)); mix.copy(bare).lerp(white, w); mesh.geometry.attributes.color.setXYZ(j * (NA + 1) + a, mix.r, mix.g, mix.b) } } }
        p.needsUpdate = true; if (!extra) mesh.geometry.attributes.color.needsUpdate = true; if (!extra) mesh.visible = max > .002, mesh.geometry.computeVertexNormals() } }
      const run = clean ? 0 : 1; tex.offset.y = (t * .55) % 1; fm.opacity = run * (.12 + .5 * rate); brine.scale.y = .9 + .06 * Math.sin(t * 1.3 + px); 
      const live = run * rate * ND | 0; for (let i = 0; i < ND; i++) { const [p, o] = D[i], u = (o + t * .9) % 1; i < live ? m4.makeTranslation(p[0], Y0 - .05 - u * u * .38, p[1]) : m4.makeScale(0, 0, 0); drops.setMatrixAt(i, m4) } drops.instanceMatrix.needsUpdate = true;
      const vp = vg.attributes.position; for (let i = 0; i < NV; i++) { const [a, r, o] = V[i], u = (o + t * .13) % 1; vp.setXYZ(i, Math.sin(a) * r, i < run * rate * NV ? Y0 + .3 + u * (L - .3) : -50, Math.cos(a) * r) } vp.needsUpdate = true;
    }, g };
  }
  const mach = vessel(0); mach.quiet();
  // one tube, cut open lengthwise
  const TL = 9, RI = .92, RO = 1.04, C0 = Math.PI * .40, C1 = Math.PI * 1.20, ROWS = 130, COLS = 46, close = new T.Group(); S.add(close);
  const cop = M('#c06a34', .35, .42, { side: T.DoubleSide, envMapIntensity: .7 }), cutM = new T.MeshBasicMaterial({ color: new T.Color('#e8743c').convertSRGBToLinear() }), saltM = M('#ffffff', 0, .95, { flatShading: true, side: T.DoubleSide, vertexColors: true, envMapIntensity: .55 }), pipeC = new T.Color('#c06a34').convertSRGBToLinear(), saltC = new T.Color('#f3ead8').convertSRGBToLinear(), cutC = new T.Color('#c9b596').convertSRGBToLinear();
  const lump = Array.from({ length: 40 }, () => [rnd() * 6.28, rnd() * 6.28, 2 + rnd() * 16, 1 + (rnd() * 7 | 0)]), rough = Array.from({ length: (ROWS + 1) * (COLS + 1) }, (_, i) => { const y = (i / (COLS + 1) | 0) / ROWS * TL, a = (i % (COLS + 1)) / COLS * C1; let v = 0; for (const [p, q, f, g] of lump) v += Math.sin(y * f * .55 + p) * Math.sin(a * g + q); return Math.max(.25, 1 + v * .085 + (rnd() - .5) * .34) });
  const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d'), g = q.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c) })();
  function tube() {
    const g = new T.Group(); close.add(g); const add = (geo, m) => { const e = new T.Mesh(geo, m); g.add(e); return e };
    add(new T.CylinderGeometry(RO, RO, TL, 72, 1, true, C0, C1), cop); add(new T.CylinderGeometry(RI, RI, TL, 72, 1, true, C0, C1), cop);
    for (const a of [C0, C0 + C1]) { const e = add(new T.BoxGeometry(.015, TL, RO - RI), cutM); e.position.set(Math.sin(a) * (RO + RI) / 2, 0, Math.cos(a) * (RO + RI) / 2); e.rotation.y = a }
    // crust: a sheet on the inside wall plus the two faces where the saw went through it
    const W = COLS + 3, geo = new T.BufferGeometry(), pos = new T.BufferAttribute(new Float32Array((ROWS + 1) * W * 3), 3), uv = new T.BufferAttribute(new Float32Array((ROWS + 1) * W * 2), 2), ix = []; for (let j = 0; j < ROWS; j++) for (let i = 0; i < W - 1; i++) { const a = j * W + i, b = a + W; ix.push(a, b, a + 1, b, b + 1, a + 1) } geo.setIndex(ix); geo.setAttribute('position', pos); geo.setAttribute('uv', uv);
    const col = new T.BufferAttribute(new Float32Array((ROWS + 1) * W * 3), 3); geo.setAttribute('color', col); const FB = 5, fgeo = new T.BufferGeometry(), fpos = new T.BufferAttribute(new Float32Array((ROWS + 1) * FB * 2 * 3), 3), fcol = new T.BufferAttribute(new Float32Array((ROWS + 1) * FB * 2 * 3), 3), fx = []; for (let e = 0; e < 2; e++) for (let j = 0; j < ROWS; j++) for (let b = 0; b < FB - 1; b++) { const a = (e * (ROWS + 1) + j) * FB + b, c = a + FB; fx.push(a, c, a + 1, c, c + 1, a + 1) }
    const bands = ['#cbb592', '#e6d6b8', '#f4e9d2', '#fffaf0', '#ffffff'].map(c => new T.Color(c).convertSRGBToLinear()); fgeo.setIndex(fx); fgeo.setAttribute('position', fpos); fgeo.setAttribute('color', fcol); const face = new T.Mesh(fgeo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false })); face.renderOrder = 3; g.add(face);
    const crust = add(geo, saltM), wgeo = new T.BufferGeometry(), wpos = new T.BufferAttribute(new Float32Array((ROWS + 1) * W * 3), 3); wgeo.setIndex(ix); wgeo.setAttribute('position', wpos); wgeo.setAttribute('uv', uv);
    const tex = new T.CanvasTexture(cv); tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(2.2, 2.4); const wm = new T.MeshBasicMaterial({ map: tex, color: new T.Color('#bff4ff').convertSRGBToLinear(), transparent: true, opacity: .8, depthWrite: false, side: T.DoubleSide }), water = new T.Mesh(wgeo, wm); water.renderOrder = 2; g.add(water);
    const sheet = new T.Mesh(wgeo, new T.MeshStandardMaterial({ color: new T.Color('#1685b8').convertSRGBToLinear(), transparent: true, opacity: .74, roughness: .35, metalness: 0, envMapIntensity: .6, depthWrite: false, side: T.DoubleSide })); sheet.renderOrder = 1; g.add(sheet);
    const NM = 420, bits = new T.InstancedMesh(new T.IcosahedronGeometry(.03, 0), new T.MeshStandardMaterial({ color: '#ffffff', roughness: .6, emissive: '#ffffff', emissiveIntensity: .25 }), NM), NS = 150, seeds = new T.InstancedMesh(new T.IcosahedronGeometry(.052, 0), new T.MeshStandardMaterial({ color: '#ffffff', roughness: .5, flatShading: true }), NS); for (const e of [bits, seeds]) { e.frustumCulled = false; g.add(e) }
    const BM = Array.from({ length: NM }, () => [C0 + .08 + rnd() * (C1 - .16), rnd(), rnd(), rnd()]), SD = Array.from({ length: NS }, () => [C0 + .08 + rnd() * (C1 - .16), rnd(), rnd()]), gold = new T.Color('#ffb733').convertSRGBToLinear(), cc = new T.Color(), m4 = new T.Matrix4(), sc = new T.Vector3(), ps = new T.Vector3(), qt = new T.Quaternion(), eu = new T.Euler();
    // steam outside
    const NP = 60, pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(new Float32Array(NP * 3), 3)); const puffs = new T.Points(pg, new T.PointsMaterial({ map: puffTex, color: new T.Color('#ff9b62').convertSRGBToLinear(), size: 1.5, transparent: true, opacity: .34, depthWrite: false })); puffs.frustumCulled = false; g.add(puffs); const PU = Array.from({ length: NP }, () => [rnd() < .5 ? -1 : 1, rnd(), rnd(), rnd()]);
    let last = '', thick = () => 0;
    return { g, set({ th, rate, clean }, seed, t) {
      const k = Array.from(th).map(v => (v * 1e6) | 0).join(); thick = f => { const z = Math.min(8.999, Math.max(0, f * 10 - .5)), i = z | 0; return Math.min(.58, 1e3 * (th[i] + (th[i + 1] - th[i]) * (z - i)) * .42) };
      if (k !== last) { last = k; for (let j = 0; j <= ROWS; j++) { const f = j / ROWS, y = TL / 2 - f * TL, d = thick(f); for (let i = 0; i < W; i++) { const edge = i === 0 || i === W - 1, c = Math.min(COLS, Math.max(0, i - 1)), a = C0 + c / COLS * C1, h = edge ? 0 : Math.min(.8, d * rough[j * (COLS + 1) + c]), n = j * W + i; pos.setXYZ(n, Math.sin(a) * (RI - .004 - h), y, Math.cos(a) * (RI - .004 - h)); const w = RI - .03 - h; wpos.setXYZ(n, Math.sin(a) * w, y, Math.cos(a) * w); uv.setXY(n, c / COLS, 1 - f); mix.copy(pipeC).lerp(edge || i === 1 || i === W - 2 ? cutC : saltC, Math.max(0, Math.min(1, h * 9 - .75))); col.setXYZ(n, mix.r, mix.g, mix.b) }  for (let e = 0; e < 2; e++) { const a = C0 + e * C1, h = Math.min(.8, d * rough[j * (COLS + 1) + e * COLS]); for (let b = 0; b < FB; b++) { const n = (e * (ROWS + 1) + j) * FB + b, R = RI - h * b / (FB - 1); fpos.setXYZ(n, Math.sin(a) * R, y, Math.cos(a) * R + .012); fcol.setXYZ(n, bands[b].r, bands[b].g, bands[b].b) } } } fpos.needsUpdate = fcol.needsUpdate = true; face.visible = th[9] > 2e-5; col.needsUpdate = pos.needsUpdate = wpos.needsUpdate = uv.needsUpdate = true; geo.computeVertexNormals(); wgeo.computeVertexNormals(); crust.visible = th[9] > 2e-5 }
      const run = clean ? 0 : 1; tex.offset.y = (t * .42) % 1; wm.opacity = run * .6; sheet.visible = !!run;
      // minerals ride the water; without seed they drift out and stay on the wall, with seed they end up on a grain
      const keep = seed > 15 ? .3 : 1; for (let i = 0; i < NM; i++) { const [a, o, v, s] = BM[i], u = (o + t * (.13 + .05 * v)) % 1, d = thick(u), stuck = keep === 1 && s < .5 && u > .3 + s, R = RI - .06 - d * .95; if (!run || i > NM * keep) m4.makeScale(0, 0, 0); else { const uu = stuck ? .3 + s : u; ps.set(Math.sin(a) * R, TL / 2 - uu * TL, Math.cos(a) * R); m4.makeScale(1, 1, 1).setPosition(ps) } bits.setMatrixAt(i, m4) } bits.instanceMatrix.needsUpdate = true;
      const ns = run * Math.min(NS, seed / 40 * NS) | 0; for (let i = 0; i < NS; i++) { const [a, o, v] = SD[i], u = (o + t * (.13 + .05 * v)) % 1, R = RI - .1 - thick(u) * .95; if (i >= ns) m4.makeScale(0, 0, 0); else { ps.set(Math.sin(a) * R, TL / 2 - u * TL, Math.cos(a) * R); const z = .75 + .95 * u; m4.compose(ps, qt.setFromEuler(eu.set(t * 2 + i, t + i, 0)), sc.set(z, z, z)); seeds.setColorAt(i, cc.copy(gold).lerp(new T.Color('#fff'), Math.max(0, u - .25) * .75)) } seeds.setMatrixAt(i, m4) } seeds.instanceMatrix.needsUpdate = true; if (seeds.instanceColor) seeds.instanceColor.needsUpdate = true;
      const pp = pg.attributes.position; for (let i = 0; i < NP; i++) { const [sd, o, v, w] = PU[i], u = (o + t * .05) % 1; pp.setXYZ(i, sd * (1.25 + w * .5 + .12 * Math.sin(t + i)), (v - .5) * TL + (u - .5) * 1.5, -.3 + w * .5) } pp.needsUpdate = true;
    } };
  }
  const L1 = tube(), R1 = tube(); let W = 0, H = 0, mode = '', fresh = true; const v3 = new T.Vector3(), FOV = Math.tan(13.5 * Math.PI / 180);
  const pin = (g, x, y, z) => { v3.set(x, y, z); g.localToWorld(v3).project(cam); return [(v3.x + 1) / 2 * W, (1 - v3.y) / 2 * H] };
  return { draw(view, a, b, seedB, t, zoom) {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (w !== W || h !== H) { W = w; H = h; G.setPixelRatio(Math.min(devicePixelRatio, 2)); G.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix() }
    const m = view === 'machine', two = view === 'two', mod = view === 'model'; world.visible = m; close.visible = !m; R1.g.visible = two; key.position.set(m ? -5 : -8, m ? 10 : 5, m ? 9 : 5.5); G.toneMappingExposure = m ? 1 : .92;
    if (m) { mach.set(null, 1, 0, t); const e = zoom * zoom * (3 - 2 * zoom), wide = Math.max(4.75 / FOV, 3.6 / (FOV * cam.aspect)) + 1.5, dist = wide + (5.5 - wide) * e, y = -.28 + .3 * e; cam.position.set(Math.sin(y) * dist, 4.25 + dist * .09 * (1 - e) + e * .3, Math.cos(y) * dist); cam.lookAt(0, 4.25 + e * .3, 0); G.render(S, cam); return { water: pin(world, -1.3, 6.6, 0), clean: pin(world, .9, 8.0, -1), brine: pin(world, 1.25, 1.2, .5) } }
    const half = 2.35 * cam.aspect, sp = two ? Math.min(2.1, half * .5) : 0, k = two ? Math.min(1, half * .5 / 1.32) : Math.min(1, half / (mod ? 2.7 : 1.75)); L1.g.position.x = mod ? -Math.max(0, half - 1.2) * .55 : -sp; R1.g.position.x = sp; for (const q of [L1, R1]) q.g.scale.set(k, 1, k);
    L1.set(a, two ? 3 : 0, t); if (two) R1.set(b, seedB, t); const yw = still ? 0 : .1 * Math.sin(t * .4), dist = 2.35 / FOV + 1; cam.position.set((mod ? 0 : Math.sin(yw)) * dist, 1.1, Math.cos(yw) * dist); cam.lookAt(0, 0, 0); G.render(S, cam);
    const cuts = []; if (mod) for (let i = 0; i <= 10; i++) { const y = TL / 2 - i / 10 * TL; cuts.push([pin(L1.g, -1.04, y, 0), pin(L1.g, 1.04, y, 0)]) }
    return { cuts, steam: pin(L1.g, -1.75, 1.5, 0), flow: pin(L1.g, 0, .75, 0), crust: pin(L1.g, -1.5, -.9, 0), la: pin(L1.g, 0, 0, 0), lb: pin(R1.g, 0, 0, 0), seed: pin(R1.g, .1, .1, -.7) };
  } };
};
