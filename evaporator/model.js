// Falling-film brine evaporator that slowly scales up. Light physics, solved along the tube, day by day.
// Same file runs in the page and in test.mjs.
(function (root) {
  const R = 8.314, LAM = 2257e3, RHO = 1050, RHO_S = 2320;
  // Scale growth: rate = k (C - Cs)^2 on a heated tube, k = 0.235 /M/min, 0.98 L, 81 cm2 (Amjad 2017, Int. J. Corros. Scale Inhib. 6(3) 276).
  const LAB = { ks: 0.235, litres: 0.98, area: 0.0081, tempC: 60 /* tube skin, assumed: 67 C water inside, cooler solution outside */ };
  const MOL = 172.17; // gypsum g/mol
  const K60 = LAB.ks * LAB.litres / LAB.area * MOL / 1000 / 60 / (MOL * MOL); // m4/(kg s)
  const EA = 62.8e3; // 15 kcal/mol, published for surface-controlled gypsum growth
  const kr = T => K60 * Math.exp(EA / R * (1 / (LAB.tempC + 273.15) - 1 / (T + 273.15)));
  const PLANT = { gpm: 100, recovery: .95, haul: .10, power: .08, cleanCost: 40000, cleanDays: 4,
    dia: .05, len: 12, wall: .0008, kWall: 20, gapMax: 6, Tb: 104, caso4: 1.8, seedSize: 20e-6, stick: .07 /* set so a well-seeded unit needs about one clean a year, as EPRI 1021215 reports */, kScale: 1.3, hSteam: 9000 };
  const N = 10;
  const film = (g, Tb) => { // Chun & Seban, turbulent falling film with evaporation
    const mu = .3e-3, k = .68, nu = mu / RHO, Re = 4 * g / mu, Pr = 1.85;
    const h = .0038 * Math.pow(Re, .4) * Math.pow(Pr, .65) * Math.cbrt(k ** 3 * 9.81 / nu ** 2);
    return { Re, h, thick: .3 * Math.pow(3 * nu * nu / 9.81, 1 / 3) * Math.pow(Re, .53) * .5 };
  };
  function simulate(d, plant) {
    const p = Object.assign({}, PLANT, plant); p.tubes = 7.6 * p.gpm; p.sump = .3 * p.gpm; // a bigger stream gets a proportionally bigger unit
    const A = p.tubes * Math.PI * p.dia * p.len, feed = p.gpm * 3.785e-3 / 60 * RHO; // kg/s
    const duty = feed * p.recovery * LAM, f = film(d.flow, p.Tb), seedArea = 6 / (RHO_S * p.seedSize) * d.seed; // m2 per m3 of brine
    const dz = p.len / N, th = new Float64Array(N), days = 365, rate = new Float32Array(days), gap = new Float32Array(days), scale = [], avgs = new Float32Array(days);
    const R0 = 1 / f.h + p.wall / p.kWall + 1 / p.hSteam; let since = 0, down = 0, cleans = 0, treated = 0, kwh = 0;
    // most of the salt has to come out somewhere: this is how far above its limit the bulk brine sits while seed takes it up
    const load = feed / RHO * p.caso4;
    for (let t = 0; t < days; t++) {
      if (down > 0) { down--; scale.push(Float32Array.from(th)); if (!down) th.fill(0), since = 0; continue; }
      let UA = 0; const U = []; for (let i = 0; i < N; i++) { U[i] = 1 / (R0 + th[i] / p.kScale); UA += U[i] * A / N; }
      const g = Math.min(p.gapMax, duty / UA), Q = UA * g, r = Math.min(1, Q / duty); rate[t] = r; gap[t] = g; treated += r / days;
      const pumpKg = d.flow * Math.PI * p.dia * p.tubes; kwh += 24 * (Q / 1e3 * (g + 5) / 377 / .7 + pumpKg * 9.81 * 22 / .65 / 1e3);
      let C = Math.sqrt(load * r / (kr(p.Tb) * seedArea * p.sump)); // kg/m3 above the limit at the top of the tube
      for (let i = 0; i < N; i++) {
        const q = U[i] * g, Tw = p.Tb + q / f.h; 
        const src = p.caso4 * q / LAM / d.flow, sink = kr(p.Tb) * seedArea * f.thick * RHO / d.flow; // per metre of tube
        for (let s = 0; s < 4; s++) C = Math.max(0, C + dz / 4 * (src - sink * C * C) / (1 + 2 * sink * C * dz / 4));
        const Cw = C + .012 * (Tw - p.Tb); // calcium sulfate dissolves less at the hotter wall
        th[i] += p.stick * kr(Tw) * Cw * Cw / RHO_S * 86400;
      }
      scale.push(Float32Array.from(th)); avgs[t] = th.reduce((a, b) => a + b) / N;
      if (++since >= d.every && t < days - p.cleanDays) { down = p.cleanDays; cleans++; }
    }
    const gal = p.gpm * 1440 * 365, hauled = gal * (1 - treated * p.recovery), untreated = gal * (1 - treated);
    const cost = { haul: hauled * p.haul, power: kwh * p.power, clean: cleans * p.cleanCost }; cost.total = cost.haul + cost.power + cost.clean;
    return { rate, gap, scale, avgs, cleans, treated, hauled, untreated, kwh, cost, U0: 1 / R0, Re: f.Re, area: A, kwhPerM3: kwh / (gal * 3.785e-3 * treated * p.recovery), maxScale: Math.max(...scale.map(s => Math.max(...s))) };
  }
  const TODAY = { seed: 3, flow: .5, every: 120 }, LIMITS = { seed: [2, 40], flow: [.4, 1.6], every: [20, 340] };
  function designs() { const o = []; for (let a = 0; a < 14; a++) for (let b = 0; b < 9; b++) for (let c = 0; c < 17; c++) o.push({ seed: Math.round(2 * Math.pow(20, a / 13) * 2) / 2, flow: +(.4 + b * .15).toFixed(2), every: 20 + c * 20 }); return o; }
  root.Brine = { simulate, designs, kr, K60, LAB, PLANT, TODAY, LIMITS, film };
})(typeof window === 'undefined' ? globalThis : window);
