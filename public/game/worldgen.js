'use strict';
/* =====================================================================
   WORLD GENERATION v2 (overrides World.prototype terrain methods; fully deterministic from the seed)
   - multi-noise climate: continentalness / erosion / weirdness (peaks & valleys) / temperature / humidity
   - winding rivers + streams, lake basins, island chains, plateaus & mesa terraces, mountain ranges
   - 70+ biomes from BI[], blended through low-frequency noise (no square borders)
   - cheese caverns, spaghetti + branching tunnels, ravines, aquifers, lava, 4 underground biomes
   - biome trees (17 kinds), vegetation, coral reefs, kelp, ice spikes, nether + end biomes
   ===================================================================== */
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function spl(c, pts) { if (c <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (c <= pts[i][0]) { const a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1]) * (c - a[0]) / (b[0] - a[0]); } return pts[pts.length - 1][1]; }
const cliffF = (v, s) => { const f = Math.floor(v / s), fr = v / s - f; return (f + sst(.6, .92, fr)) * s; };
const BK = k => BIOME[k];
const CONT_PTS = [[-1, SEA - 38], [-.62, SEA - 30], [-.42, SEA - 19], [-.2, SEA - 8], [-.08, SEA - 2.2], [.02, SEA + 1.4], [.18, SEA + 4], [.5, SEA + 8.5], [1, SEA + 13]];
const STRATA_N = ['terracotta', 'terracotta_orange', 'terracotta', 'terracotta_yellow', 'terracotta', 'terracotta_white', 'terracotta_brown', 'terracotta', 'terracotta_red', 'terracotta_light_gray', 'terracotta_orange', 'terracotta'];
let STRATA = null;
Object.assign(World.prototype, {
  gi() {
    if (this.G) return this.G; const s = this.seed + 777, N = i => new Noise(s + i * 131);
    return this.G = { C: N(1), E: N(2), W: N(3), T: N(4), H: N(5), wp: N(6), wq: N(7), D: N(8), R: N(9), L: N(10), I: N(11), M: N(12), P: N(13), F: N(14), S: N(15), U: N(16), X: N(17), Y: N(18), Q: N(19), Z: N(20) };
  },
  /* terrain height + biome of one column; pure function of (seed, x, z) */
  column(x, z) {
    const g = this.gi(), wx = x + g.wp.fbm2(x / 170, z / 170, 2) * 38, wz = z + g.wq.fbm2(x / 170 + 50, z / 170 - 50, 2) * 38;
    const C = clamp(g.C.fbm2(wx / 820, wz / 820, 4) * 1.5, -1, 1), E = clamp(g.E.fbm2(wx / 560, wz / 560, 3) * 1.7, -1, 1), Wd = clamp(g.W.fbm2(wx / 380, wz / 380, 3) * 1.8, -1, 1);
    /* BIOME SIZE (genV>=3): the climate + variant noises that pick biomes are stretched by this.bScale and use fewer octaves (smoother borders).
       genV<3 worlds keep the exact original numbers so saved chunks never seam. */
    const v3 = this.genV >= 3, bs = v3 ? (this.bScale || 1.75) : 1, bo = v3 ? 2 : 3;
    const T = clamp(g.T.fbm2(x / (720 * bs), z / (720 * bs), bo) * 1.8, -1, 1), H = clamp(g.H.fbm2(x / (560 * bs) + 90, z / (560 * bs) - 40, bo) * 1.8, -1, 1);
    const Wb = v3 ? clamp(g.W.fbm2(wx / (380 * bs) + 33, wz / (380 * bs) - 21, 2) * 1.8, -1, 1) : Wd;
    let h = spl(C, CONT_PTS); const hCont = h; // continental base height (no islands / hills): decides deep vs shallow ocean in genV>=3
    const inl = sst(-.06, .25, C), mount = inl * sst(.32, -.4, E), pv = clamp(1 - Math.abs(3 * Math.abs(Wd) - 2), -1, 1), pk = pv * .5 + .5;
    const ridge = clamp(1 - Math.abs(g.F.fbm2(wx / 150, wz / 150, 3) * 1.7), 0, 1);
    h += mount * (40 * Math.pow(pk, 1.25) + 46 * Math.pow(ridge, 2.0) * pk);
    const altB = h - SEA; // large-scale altitude (before small hills / rivers / lakes) -> used by genV>=3 for altitude-based biome bands
    const rolling = g.D.fbm2(wx / 64, wz / 64, 4) * 2.0;
    h += inl * (2.5 + 6 * sst(.3, -.3, E)) * rolling + inl * g.D.n2(x / 17 + 9, z / 17) * 1.2 + g.D.n2(x / 8, z / 8 + 3) * .5;
    // plateaus (savanna / mesa style stepped cliffs)
    const pl = g.P.fbm2(wx / 300, wz / 300, 3) * 1.8, pf = sst(.3, .55, pl) * inl * (1 - mount);
    if (pf > 0) h = lerp(h, cliffF(h + 7, 6), pf * .65) + pf * 6;
    const mesa = sst(.3, .55, T) * sst(.05, -.25, H) * inl; if (mesa > 0) h = lerp(h, cliffF(h, 5) + 2, mesa * .8);
    // rivers (winding, widen into valleys) and small streams
    const Rn = Math.abs(g.R.fbm2(wx / 300 + 11, wz / 300 + 3, 3) * 1.55), rfade = sst(-.14, .0, C) * (1 - .75 * sst(.4, .95, mount));
    let rf = 0; if (rfade > 0 && Rn < .08) { const t = Rn / .08, s = 1 - (1 - sst(0, 1, t)) * rfade; rf = (1 - t) * rfade; h = Math.min(h, lerp(SEA - 3.4, h, s)); }
    const Sn = Math.abs(g.Z.fbm2(wx / 170 + 5, wz / 170 - 9, 2) * 1.6); if (Sn < .03 && C > .0 && h > SEA - 1) { const t = Sn / .03; h = Math.min(h, lerp(SEA - 1.6, h, sst(0, 1, t))); rf = Math.max(rf, (1 - t) * .8); }
    // lakes / ponds
    const Ln = g.L.fbm2(wx / 120, wz / 120, 3) * 1.8, basin = sst(.5, .72, Ln) * sst(.0, .2, C) * (1 - mount); if (basin > 0) h = lerp(h, SEA - 3.5 - basin * 2, basin);
    // island chains + mushroom islands in the ocean
    let mush = 0;
    if (C < -.15) {
      const isc = v3 ? Math.sqrt(bs) : 1, In = g.I.fbm2(wx / (75 * isc), wz / (75 * isc), 3) * 1.8; if (In > .3) h = Math.max(h, lerp(h, SEA + 1.5 + (In - .3) * 28, sst(.3, .5, In)));
      const Mn = g.M.fbm2(wx / 260, wz / 260, 2) * 1.8; if (C < -.3 && Mn > .55) { mush = sst(.55, .75, Mn); h = lerp(h, SEA + 3 + g.D.n2(x / 20, z / 20) * 3, mush); }
    }
    const g2 = g.S.fbm2(wx / (500 * bs) + 200, wz / (500 * bs), 2) * 1.8, dap = g.Q.fbm2(wx / (140 * bs), wz / (140 * bs), 2) * 1.8, cher = g.Q.fbm2(wx / (200 * bs) + 70, wz / (200 * bs) - 30, 2) * 1.8;
    h = clamp(h, 4, 116); const alt = h - SEA, aB = v3 ? altB : alt; let bi;
    const water = h < SEA - .4;
    if (mush > .45 && h > SEA - 4) bi = BK('mushroom_fields');
    else if (water) {
      if (rf > .35 && C > -.2) bi = T < -.4 ? BK('frozen_river') : BK('river');
      else { const deep = (v3 ? hCont : h) < SEA - 17; bi = T < -.42 ? (deep ? BK('deep_frozen_ocean') : BK('frozen_ocean')) : T < -.12 ? (deep ? BK('deep_cold_ocean') : BK('cold_ocean')) : T < .27 ? (deep ? BK('deep_ocean') : BK('ocean')) : T < .52 ? (deep ? BK('deep_lukewarm_ocean') : BK('lukewarm_ocean')) : (deep ? BK('deep_lukewarm_ocean') : BK('warm_ocean')); }
    } else if (alt <= 2.4 && C < .03 && rf < .2) bi = E < -.35 && mount > .1 ? BK('stony_shore') : T < -.4 ? BK('snowy_beach') : BK('beach');
    else if (aB >= 50) bi = T < -.15 ? (Wb > 0 ? BK('jagged_peaks') : BK('frozen_peaks')) : T < .2 ? BK('jagged_peaks') : BK('stony_peaks');
    else if (aB >= 32) bi = T < -.25 ? BK('snowy_slopes') : T < .1 ? (H > 0 ? BK('grove') : BK('snowy_slopes')) : (T > -.1 && T < .6 && E > -.1 && aB < 48 && H > -.1) ? BK('meadow') : (Wb > .4 ? BK('windswept_gravelly_hills') : H > .2 ? BK('windswept_forest') : BK('windswept_hills'));
    else if (aB >= 18 && aB < 32 && T > -.1 && T < .6 && H > -.1 && E > -.25) bi = BK('meadow');
    else if (aB >= 15 && E < -.2) bi = Wb > .4 ? BK('windswept_gravelly_hills') : H > .2 ? BK('windswept_forest') : BK('windswept_hills');
    else if (aB >= 12 && aB < 40 && cher > .45 && T > -.1 && T < .35 && H > .1) bi = BK('cherry_grove');
    else if (aB < 7 && H > .28 && T > -.1 && E > -.1 && rf < .3) { bi = (T > .5 && H > .45) ? BK('mangrove_swamp') : BK('swamp'); h = SEA + .6 + g.D.n2(x / 9, z / 9) * 1.9 + g.D.n2(x / 31, z / 31) * 1.1; }
    else {
      const ti = T < -.45 ? 0 : T < -.15 ? 1 : T < .2 ? 2 : T < .55 ? 3 : 4, hi = H < -.35 ? 0 : H < -.1 ? 1 : H < .1 ? 2 : H < .35 ? 3 : 4;
      const TB = [['snowy_plains', 'snowy_plains', 'snowy_plains', 'snowy_taiga', 'taiga'], ['plains', 'plains', 'forest', 'taiga', 'old_growth_spruce_taiga'], ['flower_forest', 'plains', 'forest', 'birch_forest', 'dark_forest'], ['savanna', 'savanna', 'forest', 'jungle', 'jungle'], ['desert', 'desert', 'desert', 'desert', 'desert']];
      let k = TB[ti][hi];
      switch (k) {
        case 'snowy_plains': if (Wb > .5 && hi <= 2) k = 'ice_spikes'; break;
        case 'plains': if (Wb > .4 && T > -.3) k = 'sunflower_plains'; break;
        case 'flower_forest': if (hi === 1 && Wb < .1) k = 'plains'; break;
        case 'forest': if (dap > .32 && T < .6) k = 'dappled_forest'; break;
        case 'birch_forest': if (Wb > .35) k = 'old_growth_birch_forest'; else if (dap > .5) k = 'dappled_forest'; break;
        case 'dark_forest': if (Wb < -.2) k = 'pale_garden'; break;
        case 'taiga': if (Wb > .3) k = 'old_growth_pine_taiga'; break;
        case 'old_growth_spruce_taiga': if (Wb < -.3) k = 'old_growth_pine_taiga'; break;
        case 'jungle': if (Wb > .35) k = 'bamboo_jungle'; else if (Wb < -.3) k = 'sparse_jungle'; break;
        case 'savanna': if (pf > .35) k = 'savanna_plateau'; else if (E < -.25) k = 'windswept_savanna'; break;
        case 'desert': if (g2 > .0 && H < -.05) k = E < -.2 ? 'eroded_badlands' : (H > -.3 ? 'wooded_badlands' : 'badlands'); break;
      }
      if (T > .5 && H < 0 && mesa > .35 && g2 > -.1) k = E < -.2 ? 'eroded_badlands' : 'badlands';
      bi = BK(k);
      if (k === 'desert') h += g.D.n2(x / 19, z / 19) * 1.6;
    }
    return { h, bi, rf, mount };
  },
  colH(x, z) { return this.column(x, z).h; },
  biomeOf(x, z) { return this.column(x, z).bi; },
  climate(x, z) { const g = this.gi(), v3 = this.genV >= 3, bs = v3 ? (this.bScale || 1.75) : 1, bo = v3 ? 2 : 3; return [clamp(g.T.fbm2(x / (720 * bs), z / (720 * bs), bo) * 1.8, -1, 1), clamp(g.H.fbm2(x / (560 * bs) + 90, z / (560 * bs) - 40, bo) * 1.8, -1, 1)]; },
  /* underground biome masks: 1 lush, 2 dripstone, 4 sulfur, 8 deep dark */
  caveMasks(wx, wz) {
    const g = this.gi(); let m = 0;
    if (g.S.fbm2(wx / 140 + 300, wz / 140, 2) * 1.8 > .34) m |= 1; if (g.U.fbm2(wx / 150 - 200, wz / 150, 2) * 1.8 > .38) m |= 2;
    if (g.X.fbm2(wx / 160 + 700, wz / 160 - 300, 2) * 1.8 > .40) m |= 4; if (g.Y.fbm2(wx / 180 - 500, wz / 180 + 900, 2) * 1.8 > .42) m |= 8; return m;
  },
  caveBiomeAt(wx, y, wz) { if (this.dim !== 0) return -1; const m = this.caveMasks(wx, wz); return (m & 8) && y <= 26 ? BK('deep_dark') : (m & 4) && y >= 8 && y <= 56 ? BK('sulfur_caves') : (m & 1) && y >= 16 && y <= 64 ? BK('lush_caves') : (m & 2) && y >= 16 && y <= 66 ? BK('dripstone_caves') : -1; },
  netherBiome(wx, wz) { const g = this.gi(), a = g.T.n2(wx / 80 + 30, wz / 80) * 1.6, b = g.H.n2(wx / 70, wz / 70 - 20) * 1.6; return a > .32 ? BK('crimson_forest') : a < -.32 ? BK('warped_forest') : b > .3 ? BK('soul_sand_valley') : b < -.34 ? BK('basalt_deltas') : BK('nether_wastes'); },
  endInfo(wx, wz) {
    const nz = this.nz, d = Math.hypot(wx, wz); if (d < 50) return [BK('the_end'), 64];
    if (d > 95) { const n = nz.b.fbm2(wx / 60, wz / 60, 2); if (n > .2) { const t = Math.floor((n - .2) * 40) + 1; return [t > 6 ? BK("end_highlands") : t > 3 ? BK("end_midlands") : BK('end_barrens'), 56 + Math.floor(nz.c.n2(wx / 80, wz / 80) * 14)]; } return [BK('end_barrens'), 0]; }
    return [BK('small_end_islands'), 0];
  },
  fillBiomes(c) {
    if (this.dim === 1) { for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++)c.biome[z * 16 + x] = this.netherBiome(c.cx * 16 + x, c.cz * 16 + z); return; }
    if (this.dim === 2) { for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++)c.biome[z * 16 + x] = this.endInfo(c.cx * 16 + x, c.cz * 16 + z)[0]; return; }
    const sw = BT[BK('sulfur_caves')].w;
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) { const wx = c.cx * 16 + x, wz = c.cz * 16 + z, col = this.column(wx, wz); c.biome[z * 16 + x] = col.bi; c.wt[z * 16 + x] = (col.h >= SEA && (this.caveMasks(wx, wz) & 4)) ? sw : 0; }
  },
  /* ------------------------------ trees ------------------------------ */
  placeTree(type, wx, wy, wz, put) {
    const r = rng32(hash3(wx, 1, wz, this.seed)), ri = (a, b) => a + (r() * (b - a + 1) | 0);
    const W = { big_oak: 'oak', swamp_oak: 'oak', tall_birch: 'birch', pine: 'spruce', mega_spruce: 'spruce', mega_pine: 'spruce', mega_jungle: 'jungle', bamboo_clump: 'jungle' }[type] || type;
    const G = ID['log_' + W], LV = ID['leaves_' + W];
    const lg = (x, y, z, id) => put(x, y, z, id || G, true), lf = (x, y, z, id) => put(x, y, z, id || LV, false);
    const disc = (cy, rad, trim, id, ox = 0, oz = 0) => { for (let dx = -rad; dx <= rad; dx++)for (let dz = -rad; dz <= rad; dz++) { if (trim && Math.abs(dx) === rad && Math.abs(dz) === rad && r() < .55) continue; if (Math.hypot(dx, dz) > rad + .55) continue; lf(wx + ox + dx, cy, wz + oz + dz, id); } };
    const col = (x, y0, y1, z, id) => { for (let y = y0; y <= y1; y++)lg(x, y, z, id); };
    const trunk2 = (hgt) => { for (let y = 0; y < hgt; y++) { lg(wx, wy + y, wz); lg(wx + 1, wy + y, wz); lg(wx, wy + y, wz + 1); lg(wx + 1, wy + y, wz + 1); } };
    const branch = (x, y, z, dx, dz, len, rad) => { for (let i = 1; i <= len; i++) { x += dx; z += dz; if (i % 2 === 0) y++; lg(x, y, z); } disc(y, rad, true, undefined, x - wx, z - wz); disc(y + 1, Math.max(1, rad - 1), false, undefined, x - wx, z - wz); };
    let th;
    switch (type) {
      case 'oak': case 'swamp_oak': { th = (type === 'oak' ? 4 : 5) + (r() * 3 | 0); col(wx, wy, wy + th - 1, wz); const rr = type === 'swamp_oak' ? 3 : 2; disc(wy + th - 3, rr, true); disc(wy + th - 2, rr, true); disc(wy + th - 1, 1, false); disc(wy + th, 1, false); break; }
      case 'big_oak': th = ri(7, 10); col(wx, wy, wy + th - 1, wz); disc(wy + th - 2, 3, true); disc(wy + th - 1, 3, true); disc(wy + th, 2, false); disc(wy + th + 1, 1, false);
        for (let k = 0; k < 3; k++) { const a = r() * 6.28 + k * 2.1; branch(wx, wy + th - 4 - k, wz, Math.round(Math.cos(a)), Math.round(Math.sin(a)), 3, 2); } break;
      case 'birch': th = ri(5, 7); col(wx, wy, wy + th - 1, wz); disc(wy + th - 3, 2, true); disc(wy + th - 2, 2, true); disc(wy + th - 1, 1, false); disc(wy + th, 1, false); break;
      case 'tall_birch': th = ri(9, 13); col(wx, wy, wy + th - 1, wz); for (let k = 5; k >= 2; k--) disc(wy + th - k, 2, true); disc(wy + th - 1, 1, false); disc(wy + th, 1, false); break;
      case 'spruce': th = ri(6, 9); col(wx, wy, wy + th - 1, wz); for (let ly = 2; ly <= th + 1; ly++) { const t = th + 1 - ly, rad = t === 0 ? 0 : (t % 2 === 1 ? 1 : 2) + (t >= 5 ? 1 : 0); disc(wy + ly, rad, false); } break;
      case 'pine': th = ri(9, 14); col(wx, wy, wy + th - 1, wz); for (let ly = 3; ly <= th + 1; ly++) { const t = th + 1 - ly, rad = t === 0 ? 0 : Math.min(2, 1 + (t % 3 === 0 ? 1 : 0)); disc(wy + ly, rad, false); } break;
      case 'mega_spruce': case 'mega_pine': { th = ri(15, 23); trunk2(th); const maxR = type === 'mega_spruce' ? 5 : 3; for (let ly = 4; ly <= th + 1; ly++) { const t = th + 1 - ly, rad = t === 0 ? 0 : Math.min(maxR, 1 + ((t + 1) >> 1) % maxR + (t % 4 === 0 ? 1 : 0)); for (let dx = -rad; dx <= rad + 1; dx++)for (let dz = -rad; dz <= rad + 1; dz++) { if (Math.hypot(dx - .5, dz - .5) > rad + .6) continue; lf(wx + dx, wy + ly, wz + dz); } } break; }
      case 'jungle': th = ri(8, 13); col(wx, wy, wy + th - 1, wz); disc(wy + th - 2, 3, true); disc(wy + th - 1, 3, true); disc(wy + th, 2, false); disc(wy + th + 1, 1, false); disc(wy + th - 5, 2, true);
        for (const [dx, dz, f] of [[1, 0, 1], [-1, 0, 0], [0, 1, 5], [0, -1, 4]]) if (r() < .6) { const y0 = wy + 2 + (r() * (th - 3) | 0), len = ri(2, 5); for (let q = 0; q < len; q++) put(wx + dx, y0 - q, wz + dz, ID.vine, 'vine' + f); } break;
      case 'mega_jungle': th = ri(17, 26); trunk2(th); for (const [oy, rad] of [[th - 3, 5], [th - 1, 4], [th + 1, 3], [th - 8, 3]]) for (let dx = -rad; dx <= rad + 1; dx++)for (let dz = -rad; dz <= rad + 1; dz++) { if (Math.hypot(dx - .5, dz - .5) > rad + .4 || r() < .12) continue; lf(wx + dx, wy + oy, wz + dz); } break;
      case 'acacia': { th = ri(3, 5); col(wx, wy, wy + th - 1, wz); let x = wx, z = wz, y = wy + th; const a = (r() * 4 | 0), dx = [1, -1, 0, 0][a], dz = [0, 0, 1, -1][a], n = ri(2, 4); for (let i = 0; i < n; i++) { x += dx; z += dz; lg(x, y, z); if (i % 2 === 0) { y++; lg(x, y, z); } } disc(y + 1, 3, true, undefined, x - wx, z - wz); disc(y, 2, false, undefined, x - wx, z - wz);
        if (r() < .6) { const a2 = (a + 2) % 4, dx2 = [1, -1, 0, 0][a2], dz2 = [0, 0, 1, -1][a2]; let x2 = wx, z2 = wz, y2 = wy + th - 1; for (let i = 0; i < 2; i++) { x2 += dx2; z2 += dz2; lg(x2, y2, z2); y2++; } lg(x2, y2, z2); disc(y2 + 1, 2, true, undefined, x2 - wx, z2 - wz); } break; }
      case 'dark_oak': case 'pale_oak': { th = ri(6, 8); trunk2(th); for (const [oy, rad] of [[th - 2, 4], [th - 1, 4], [th, 3], [th + 1, 2]]) for (let dx = -rad; dx <= rad + 1; dx++)for (let dz = -rad; dz <= rad + 1; dz++) { const dd = Math.hypot(dx - .5, dz - .5); if (dd > rad + .5 || (dd > rad - .5 && r() < .35)) continue; lf(wx + dx, wy + oy, wz + dz); } if (type === 'pale_oak') for (let k = 0; k < 8; k++) { const dx = ri(-3, 4), dz = ri(-3, 4); lf(wx + dx, wy + th - 3, wz + dz, ID.moss_carpet); } break; }
      case 'cherry': th = ri(4, 6); col(wx, wy, wy + th - 1, wz); disc(wy + th - 1, 3, true); disc(wy + th, 3, true); disc(wy + th + 1, 2, false); disc(wy + th + 2, 1, false);
        for (let k = 0; k < 3; k++) { const a = r() * 6.28 + k * 2.1; branch(wx, wy + th - 3 - (k >> 1), wz, Math.round(Math.cos(a)), Math.round(Math.sin(a)), 3, 2); } break;
      case 'mangrove': { th = ri(5, 8); col(wx, wy, wy + th - 1, wz); for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28 + r(), dx = Math.cos(a), dz = Math.sin(a); for (let i = 0; i < 4; i++) lg(wx + Math.round(dx * (i * .8 + 1)), wy + 1 - i, wz + Math.round(dz * (i * .8 + 1))); } disc(wy + th - 2, 3, true); disc(wy + th - 1, 3, true); disc(wy + th, 2, false); disc(wy + th + 1, 1, false); break; }
      case 'poplar': { th = ri(8, 13); col(wx, wy, wy + th - 1, wz); const cols = [ID.leaves_poplar, ID.leaves_poplar_orange, ID.leaves_poplar_red]; for (let ly = Math.floor(th * .35); ly <= th + 1; ly++) { const t = (ly - th * .35) / (th * .65 + 1), rad = t > .9 ? 0 : t > .75 ? 1 : (t < .15 ? 1 : 2); const id = cols[Math.min(2, Math.floor(r() * 1.4 + (1 - t) * 1.6))] || ID.leaves_poplar; disc(wy + ly, rad, rad > 1, id); } break; }
      case 'bamboo_clump': for (let k = 0; k < 4; k++) { const dx = ri(-1, 1), dz = ri(-1, 1), hh = ri(6, 13); for (let y = 0; y < hh; y++)put(wx + dx, wy + y, wz + dz, ID.bamboo, false); } break;
      case 'huge_red_mushroom': case 'huge_brown_mushroom': { th = ri(5, 8); for (let y = 0; y < th; y++)put(wx, wy + y, wz, ID.mushroom_stem, true); const red = type === 'huge_red_mushroom', cap = red ? ID.red_mushroom_block : ID.brown_mushroom_block;
        if (red) { for (let dx = -2; dx <= 2; dx++)for (let dz = -2; dz <= 2; dz++) { if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue; if (Math.abs(dx) === 2 || Math.abs(dz) === 2) put(wx + dx, wy + th - 1, wz + dz, cap, false); if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) put(wx + dx, wy + th, wz + dz, cap, false); } }
        else for (let dx = -3; dx <= 3; dx++)for (let dz = -3; dz <= 3; dz++) { if (Math.abs(dx) === 3 && Math.abs(dz) === 3) continue; put(wx + dx, wy + th, wz + dz, cap, false); } break; }
      default: th = 4 + (r() * 3 | 0); col(wx, wy, wy + th - 1, wz); disc(wy + th - 3, 2, true); disc(wy + th - 2, 2, true); disc(wy + th - 1, 1, false); disc(wy + th, 1, false);
    }
  },
  /* ------------------------------ overworld chunk ------------------------------ */
  genOver(c) {
    const g = this.gi(), nz = this.nz, x0 = c.cx * 16, z0 = c.cz * 16, B = c.blocks, M = c.meta, rnd = rng32(hash3(c.cx, 7, c.cz, this.seed));
    if (!STRATA) STRATA = STRATA_N.map(n => ID[n]);
    const RH = new Int16Array(576), RB = new Uint8Array(576), RR = new Float32Array(576);
    for (let rz = 0; rz < 24; rz++)for (let rx = 0; rx < 24; rx++) { const col = this.column(x0 + rx - 4, z0 + rz - 4); RH[rz * 24 + rx] = Math.floor(col.h); RB[rz * 24 + rx] = col.bi; RR[rz * 24 + rx] = col.rf; }
    const I = (x, y, z) => (y << 8) | (z << 4) | x; let top = 0;
    const STONE = ID.stone, DEEP = ID.deepslate, TUFF = ID.tuff, sw = BT[BK('sulfur_caves')].w;
    for (const b of BI) if (b.tid === undefined) { b.tid = ID[b.top] || ID.dirt; b.sid = ID[b.sub] || ID.dirt; }
    const caveCols = new Uint8Array(256);
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const wx = x0 + x, wz = z0 + z, ri = (z + 4) * 24 + x + 4, h = RH[ri], bi = RB[ri], b = BI[bi]; c.biome[z * 16 + x] = bi;
      const slope = Math.max(Math.abs(RH[ri + 1] - h), Math.abs(RH[ri - 1] - h), Math.abs(RH[ri + 24] - h), Math.abs(RH[ri - 24] - h)), alt = h - SEA, depthW = SEA - h;
      let topB = b.tid, subB = b.sid, subD = 3; const key = b.key, gn = g.S.n2(wx / 13, wz / 13), gn2 = g.U.n2(wx / 20 + 4, wz / 20);
      const cm = this.caveMasks(wx, wz); caveCols[z * 16 + x] = cm; if ((cm & 4) && h >= SEA) c.wt[z * 16 + x] = sw;
      if (depthW > 0) { // under water: sea / river / lake beds
        if (key.includes('river')) { topB = gn > .3 ? ID.gravel : gn < -.4 ? ID.clay : ID.sand; subB = topB === ID.clay ? ID.clay : ID.sand; }
        else if (key === 'mangrove_swamp') { topB = subB = gn > .2 ? ID.mud : ID.clay; }
        else if (key === 'swamp') { topB = subB = gn > .3 ? ID.clay : ID.dirt; }
        else if (key.includes('ocean')) { if (depthW > 18 && gn2 > .55) { topB = subB = STONE; } else if (gn > .45) topB = subB = ID.gravel; else if (gn < -.5 && depthW < 12) topB = subB = ID.clay; else if (key.includes('warm')) topB = subB = ID.sand; else if (key === 'ocean' && depthW < 5) topB = subB = ID.sand; }
        else if (key === 'mushroom_fields') { topB = ID.mycelium; }
        else { topB = gn > .4 ? ID.clay : depthW <= 3 ? ID.sand : ID.dirt; subB = ID.dirt; }
      } else {
        switch (key) {
          case 'badlands': case 'eroded_badlands': topB = slope >= 2 ? STRATA[h % 12] : (g.S.n2(wx / 25, wz / 25) > .4 ? ID.terracotta_orange : ID.red_sand); subB = STRATA[(h - 1 + 12) % 12]; subD = 22; break;
          case 'windswept_hills': case 'windswept_forest': case 'windswept_savanna': if (alt > 24 || gn > .5) { topB = subB = STONE; } else if (gn < -.55) topB = subB = ID.gravel; break;
          case 'stony_peaks': topB = gn > .3 ? ID.calcite : (gn < -.4 ? ID.gravel : STONE); subB = STONE; break;
          case 'jagged_peaks': case 'frozen_peaks': case 'snowy_slopes': if (slope >= 3 || (key === 'jagged_peaks' && alt > 74 && gn > .35)) { topB = subB = STONE; } break;
          case 'meadow': case 'grove': if (slope >= 4) topB = subB = STONE; break;
          case 'desert': subD = 5; break;
          case 'old_growth_pine_taiga': case 'old_growth_spruce_taiga': if (gn > .5) topB = ID.coarse_dirt; break;
        }
        if (key === 'dark_forest' && gn2 > .6) topB = ID.podzol;
        if (slope >= 4 && alt > 6 && topB === ID.grass) { topB = subB = STONE; } else if (slope >= 5 && alt > 6 && topB !== STONE && key !== 'badlands' && key !== 'eroded_badlands') { topB = subB = STONE; }
      }
      const ent = nz.e.n2(wx / 70, wz / 70) > .3, mouth = nz.q.n2(wx / 115, wz / 115) > .46;
      const rav = nz.w.n2(wx / 400, wz / 400) > .2 ? Math.abs(nz.v.n2(wx / 150, wz / 150)) : 1;
      const aq = g.L.n2(wx / 45 + 17, wz / 45) > .08, dd = (cm & 8) > 0;
      const maxY = Math.max(h, SEA), cold = b.snow && b.t < -.3;
      for (let y = 0; y <= maxY; y++) {
        const i = I(x, y, z); let id;
        if (y === 0 || (y <= 2 && rnd() < .5)) id = ID.bedrock;
        else if (y > h) id = (y === SEA && cold) ? ID.ice : WATER;
        else {
          const d = h - y; let carve = false;
          if (y > 4 && y < h) {
            const near = d < 5;
            if ((!near || ent || mouth) && !(h < SEA && d < 7)) {
              const a = nz.a.n3(wx / 32, y / 20, wz / 32);
              if (a * a < .014 && a * a + nz.b.n3((wx + 137) / 32, (y + 53) / 20, (wz - 91) / 32) ** 2 < .014) carve = true; /* exact short-circuit: 2nd noise only when the 1st can pass */
              else if (d > 11 && nz.k.n3((wx - 211) / 74, (y + 37) / 43, (wz + 119) / 74) > .48) carve = true;
              else if (d > 8 && y < 66 && g.U.n3(wx / 52, y / 26, wz / 52) > .56) carve = true;
              else { const s1 = g.X.n3(wx / 15, y / 9, wz / 15); if (s1 * s1 < .0045 && s1 * s1 + g.Y.n3(wx / 15 + 99, y / 9, wz / 15) ** 2 < .0045) carve = true; else if (dd && y >= 7 && y <= 25 && g.Z.n3(wx / 30, y / 12, wz / 30) > .14) carve = true; }
            }
            if (!carve && y >= 14 && h > SEA + 2 && rav < .016 * clamp((y - 12) / 50, .2, 1)) carve = true;
          }
          if (carve) id = y <= 9 ? LAVA : (y <= 27 && aq && !dd ? WATER : 0);
          else {
            id = d === 0 ? topB : d <= subD ? subB : (y < 12 + (hash3(wx, y, wz, 3) * 4 | 0) ? DEEP : (y < 44 && g.U.n3(wx / 14, y / 9, wz / 14) > .6 ? TUFF : STONE));
            if (key === 'desert' && d > 3 && d <= 7) id = ID.sandstone;
            else if (key === 'beach' && d > 3 && d <= 5) id = ID.sandstone;
            else if ((key === 'badlands' || key === 'eroded_badlands') && d > 0 && d <= 22 && id === subB) id = STRATA[y % 12];
          }
        }
        B[i] = id;
      }
      c.hm[z * 16 + x] = h; top = Math.max(top, maxY + 1);
    }
    // ---- underground biome dressing ----
    const solidAt = i => OPQ[B[i]] === 1;
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const cm = caveCols[z * 16 + x]; if (!cm) continue; const wx = x0 + x, wz = z0 + z, h = RH[(z + 4) * 24 + x + 4];
      const pool = (cm & 4) && g.S.n2(wx / 9, wz / 9) > .38;
      for (let y = 6; y < Math.min(h - 3, 70); y++) {
        const i = I(x, y, z); if (B[i] !== 0) continue; const cb = this.caveBiomeAt(wx, y, wz); if (cb < 0) continue;
        const fl = solidAt(i - 256), ce = solidAt(i + 256), r = rnd();
        if (cb === BK('lush_caves')) {
          if (fl) { B[i - 256] = ID.moss_block; if (r < .22) B[i] = ID.tall_grass; else if (r < .3) B[i] = ID.moss_carpet; else if (r < .325) B[i] = rnd() < .4 ? ID.flowering_azalea : ID.azalea; else if (r < .34) B[i] = ID.fern; }
          else if (ce) { if (r < .35) B[i + 256] = ID.moss_block; if (r < .09) B[i] = ID.glow_berries; }
        } else if (cb === BK('dripstone_caves')) {
          if (fl) { if (g.U.n2(wx / 11, wz / 11) > -.1) B[i - 256] = ID.dripstone_block; if (r < .1) B[i] = ID.stalagmite; }
          else if (ce) { if (g.U.n2(wx / 11, wz / 11) > -.1) B[i + 256] = ID.dripstone_block; if (r < .12) B[i] = ID.stalactite; }
        } else if (cb === BK('sulfur_caves')) {
          if (fl) {
            if (pool && y < 50) { B[i - 256] = WATER; if (solidAt(i - 512)) B[i - 512] = ID.sulfur_block; }
            else { const q = g.S.n2(wx / 10 + 40, wz / 10); B[i - 256] = q > .5 ? ID.cinnabar : (r < .08 ? ID.potent_sulfur : ID.sulfur_block); if (r > .88) B[i] = ID.sulfur_spike; }
          } else if (ce) { B[i + 256] = r < .15 ? ID.cinnabar : ID.sulfur_block; if (r > .93) B[i] = ID.sulfur_spike; }
        } else if (cb === BK('deep_dark')) {
          if (fl && r < .75) B[i - 256] = ID.sculk; else if (ce && r < .12) B[i + 256] = ID.sculk;
        }
      }
    }
    c.top = top;
    const putL = (lx, y, lz, id, m = 0) => { if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= WH - 1) return; const i = I(lx, y, lz); B[i] = id; M[i] = m; if (y >= c.top) c.top = y + 1; const bl = BLOCKS[id]; if (bl && bl.tile) c.tiles.set(i, makeTile(bl.tile)); };
    const fill = (xa, ya, za, xb, yb, zb, id, m = 0) => { for (let y = ya; y <= yb; y++)for (let z = za; z <= zb; z++)for (let x = xa; x <= xb; x++)putL(x, y, z, id, m); };
    // ---- surface decoration ----
    const VEGSPECIAL = new Set(['mossy_rock', 'ice_spike', 'fallen_poplar', 'cactus', 'sugar_cane', 'lily', 'bamboo', 'melon', 'sweet_berry_bush']);
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const ri = (z + 4) * 24 + x + 4, h = RH[ri], bi = RB[ri], b = BI[bi], wx = x0 + x, wz = z0 + z; if (h >= WH - 20) continue;
      const topId = B[I(x, h, z)], above = B[I(x, h + 1, z)];
      if (h >= SEA && above === 0) {
        const slope = Math.max(Math.abs(RH[ri + 1] - h), Math.abs(RH[ri - 1] - h), Math.abs(RH[ri + 24] - h), Math.abs(RH[ri - 24] - h));
        let put = 0, pick = null;
        if (GROUND_SET.has(topId) && topId !== ID.gravel && topId !== ID.snow_block) { const rr = rnd(); let acc = 0; for (const [n, p] of b.veg) { acc += p; if (rr < acc) { pick = n; break; } } }
        if (pick) {
          if (!VEGSPECIAL.has(pick)) { if (ID[pick] && slope < 3) put = ID[pick]; }
          else if (pick === 'cactus') { if (topId === ID.sand || topId === ID.red_sand) { const ch = 1 + (rnd() * 3 | 0); for (let k = 1; k <= ch; k++)B[I(x, h + k, z)] = ID.cactus; top = Math.max(top, h + ch + 1); } }
          else if (pick === 'sugar_cane') { let wet = false; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (RH[ri + dz * 24 + dx] < SEA) wet = true; if (wet && h <= SEA + 1) { const ch = 1 + (rnd() * 3 | 0); for (let k = 1; k <= ch; k++)B[I(x, h + k, z)] = ID.sugar_cane; top = Math.max(top, h + ch + 1); } }
          else if (pick === 'melon') put = ID.melon; else if (pick === 'sweet_berry_bush') put = ID.sweet_berry_bush;
          else if (pick === 'bamboo') { const ch = 4 + (rnd() * 7 | 0); for (let k = 1; k <= ch; k++)B[I(x, h + k, z)] = ID.bamboo; top = Math.max(top, h + ch + 1); }
          else if (pick === 'mossy_rock') { for (let dx = -1; dx <= 1; dx++)for (let dz = -1; dz <= 1; dz++)for (let dy = 0; dy <= 1; dy++) { const lx = x + dx, lz = z + dz; if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || Math.abs(dx) + Math.abs(dz) + dy > 2) continue; putL(lx, h + 1 + dy, lz, rnd() < .6 ? ID.mossy_cobblestone : ID.cobblestone); } }
          else if (pick === 'ice_spike') { const hh = 6 + (rnd() * 14 | 0), rad = 2; for (let y = 0; y < hh; y++) { const rr2 = Math.max(0, Math.round(rad * (1 - y / hh))); for (let dx = -rr2; dx <= rr2; dx++)for (let dz = -rr2; dz <= rr2; dz++) if (Math.abs(dx) + Math.abs(dz) <= rr2) putL(x + dx, h + 1 + y, z + dz, ID.packed_ice); } }
          else if (pick === 'fallen_poplar') { const ax = rnd() < .5, len = 3 + (rnd() * 3 | 0); for (let k = 0; k < len; k++) { const lx = ax ? x + k : x, lz = ax ? z : z + k; if (lx < 16 && lz < 16 && RH[(lz + 4) * 24 + lx + 4] === h) { putL(lx, h + 1, lz, ID.log_poplar, ax ? 1 : 2); if (rnd() < .3) putL(lx, h + 2, lz, ID.shelf_mushroom); } } }
        }
        if (put) { B[I(x, h + 1, z)] = put; top = Math.max(top, h + 2); }
        else if (b.snow && slope < 3 && topId !== ID.snow_block && topId !== ID.packed_ice && (topId === ID.snowy_grass || topId === ID.grass || topId === ID.dirt || topId === STONE || topId === ID.gravel || topId === ID.coarse_dirt) && !pick) { B[I(x, h + 1, z)] = ID.snow; top = Math.max(top, h + 2); }
      }
      // water-bed life
      if (h < SEA - 1) {
        const depth = SEA - h, r = rnd(), key = b.key, fl = B[I(x, h, z)];
        if (fl === ID.sand || fl === ID.gravel || fl === ID.clay || fl === ID.mud || fl === ID.dirt || fl === STONE) {
          if (b.coral && depth <= 9 && g.S.n2(wx / 22 + 80, wz / 22) > .22) { const cc = (Math.floor(wx / 7) * 3 + Math.floor(wz / 7) * 5) & 3, k = CORALS[cc][0]; if (r < .7) { B[I(x, h, z)] = ID[k + '_coral_block']; if (rnd() < .6) B[I(x, h + 1, z)] = ID[k + '_coral']; if (r < .12) { const hh = 1 + (rnd() * 3 | 0); for (let q = 1; q <= hh; q++)B[I(x, h + q, z)] = ID[k + '_coral_block']; if (h + hh + 1 < SEA) B[I(x, h + hh + 1, z)] = ID[k + '_coral']; } } else if (r < .85) B[I(x, h + 1, z)] = ID.seagrass; }
          else if ((key === 'ocean' || key === 'cold_ocean' || key === 'lukewarm_ocean' || key === 'deep_ocean' || key === 'deep_cold_ocean' || key === 'deep_lukewarm_ocean') && depth >= 3 && r < .045 && fl !== STONE) { const kh = Math.min(depth - 1, 4 + (rnd() * 9 | 0)); for (let q = 1; q <= kh; q++)B[I(x, h + q, z)] = ID.kelp; }
          else if (r < .14 && depth <= 12 && fl !== ID.gravel && !key.includes('frozen')) B[I(x, h + 1, z)] = ID.seagrass;
        }
        if ((key === 'frozen_ocean' || key === 'deep_frozen_ocean') && g.S.n2(wx / 30 + 9, wz / 30) > .56) { const ih = Math.floor((g.S.n2(wx / 30 + 9, wz / 30) - .5) * 70); for (let q = 0; q <= ih; q++)B[I(x, SEA + q, z)] = q > ih - 3 || q < 2 ? ID.packed_ice : ID.blue_ice; top = Math.max(top, SEA + ih + 1); }
      }
    }
    // ---- trees (padded region so canopies cross chunk borders) ----
    for (let rz = 1; rz < 23; rz++)for (let rx = 1; rx < 23; rx++) {
      const ri = rz * 24 + rx, bi = RB[ri], b = BI[bi]; if (!b.td) continue; const h = RH[ri];
      const wet = (bi === BK('mangrove_swamp')); if (wet ? h < SEA - 2 : h <= SEA) continue;
      const wx = x0 + rx - 4, wz = z0 + rz - 4; if (hash3(wx, 0, wz, this.seed + 77) >= b.td * (this.genV >= 2 ? this.forestMod(wx, wz) : 1)) continue;
      if (Math.max(Math.abs(RH[ri + 1] - h), Math.abs(RH[ri - 1] - h), Math.abs(RH[ri + 24] - h), Math.abs(RH[ri - 24] - h)) >= 3) continue;
      let tot = 0; for (const t of b.trees) tot += t[1]; let q = hash3(wx, 9, wz, this.seed + 5) * tot, type = b.trees[0][0]; for (const t of b.trees) { q -= t[1]; if (q <= 0) { type = t[0]; break; } }
      this.placeTree(type, wx, h + 1, wz, (X, Y, Z, id, isLog) => {
        const lx = X - x0, lz = Z - z0; if (lx < 0 || lz < 0 || lx > 15 || lz > 15 || Y < 1 || Y >= WH - 1) return; const i = I(lx, Y, lz), cur = B[i];
        if (typeof isLog === 'string') { if (cur === 0) { B[i] = id; M[i] = +isLog.slice(4); if (Y >= c.top) c.top = Y + 1; } return; }
        if (cur === 0 || BLOCKS[cur].shape === 'cross' || BLOCKS[cur].shape === 'snow' || (isLog && (BLOCKS[cur].cut || (cur === WATER && wet)))) { B[i] = id; M[i] = 0; if (Y >= c.top) c.top = Y + 1; }
      });
    }
    // ---- ores ----
    const ORES = [['coal_ore', 20, 5, 100, 8], ['iron_ore', 14, 5, 64, 6], ['copper_ore', 10, 10, 72, 7], ['gold_ore', 4, 5, 32, 5], ['redstone_ore', 6, 5, 16, 5], ['lapis_ore', 2, 5, 32, 4], ['diamond_ore', 3, 4, 16, 4], ['gravel', 6, 10, 80, 12], ['dirt', 6, 10, 90, 12], ['granite', 5, 10, 80, 10], ['diorite', 5, 10, 80, 10], ['andesite', 5, 10, 80, 10], ['tuff', 4, 4, 40, 10]];
    const cbi = RB[12 * 24 + 12], cbb = BI[cbi];
    if (cbb.key.includes('badlands')) ORES.push(['gold_ore', 10, 32, 79, 6]); if (cbb.key.includes('windswept') || cbb.key.includes('peaks') || cbb.key === 'snowy_slopes') ORES.push(['iron_ore', 12, 30, 100, 8], ['coal_ore', 10, 30, 110, 8]); if (caveCols[136] & 2) ORES.push(['copper_ore', 14, 20, 60, 9]);
    for (const [n, tries, ymin, ymax, size] of ORES) {
      const oid = ID[n], did = ID['deepslate_' + n]; for (let t = 0; t < tries; t++) {
        let px = rnd() * 16 | 0, pz = rnd() * 16 | 0, py = ymin + (rnd() * (ymax - ymin) | 0);
        for (let s = 0; s < size; s++) { if (px >= 0 && px < 16 && pz >= 0 && pz < 16 && py > 2 && py < WH) { const i = I(px, py, pz); if (B[i] === STONE || B[i] === TUFF) B[i] = oid; else if (B[i] === DEEP) B[i] = did || oid; } px += (rnd() * 3 | 0) - 1; py += (rnd() * 3 | 0) - 1; pz += (rnd() * 3 | 0) - 1; }
      }
    }
    if (cbb.key.includes('peaks') || cbb.key.includes('windswept') || cbb.key === 'grove' || cbb.key === 'meadow' || cbb.key === 'snowy_slopes') for (let t = 0; t < 5; t++) { const px = rnd() * 16 | 0, pz = rnd() * 16 | 0, py = 40 + (rnd() * 70 | 0); if (py < RH[(pz + 4) * 24 + px + 4] - 2 && B[I(px, py, pz)] === STONE) B[I(px, py, pz)] = ID.emerald_ore; }
    // ---- structures ----
    const cx = c.cx, cz = c.cz, ctr = (12 * 24 + 12), cb = RB[ctr], ch = RH[ctr], ck = BI[cb].key;
    let structured = false;
    const flat = (() => { let mn = 1e9, mx = -1e9; for (let k = 4; k < 20; k += 3) for (let j = 4; j < 20; j += 3) { const v = RH[(j + 4) * 24 + k + 4]; mn = Math.min(mn, v); mx = Math.max(mx, v); } return mx - mn; })();
    if (this.genV < 2 && hash3(cx, 3, cz, this.seed + 11) < .022 && ['plains', 'sunflower_plains', 'desert', 'savanna', 'meadow', 'taiga', 'snowy_plains'].includes(ck) && ch > SEA + 1 && flat < 6) { structured = true; this.genVillage(c, RH, RB, rnd, putL, fill, ck === 'desert'); }
    else if (hash3(cx, 6, cz, this.seed + 19) < .05 && ck === 'desert' && ch > SEA + 1) { structured = true; this.genTemple(c, ch, rnd, putL, fill); }
    if (hash3(cx, 4, cz, this.seed + 13) < .05) {
      const dy = 14 + (hash3(cx, 4, cz, this.seed + 14) * 26 | 0), lx = 3 + (rnd() * 5 | 0), lz = 3 + (rnd() * 5 | 0);
      if (RH[ctr] > dy + 8) {
        fill(lx, dy, lz, lx + 6, dy + 4, lz + 6, 0); fill(lx - 1, dy - 1, lz - 1, lx + 7, dy - 1, lz + 7, ID.cobblestone);
        for (let k = 0; k < 40; k++) { const ex = lx - 1 + (rnd() * 9 | 0), ez = lz - 1 + (rnd() * 9 | 0); putL(ex, dy - 1, ez, ID.mossy_cobblestone); }
        for (let y = dy; y <= dy + 4; y++)for (let k = -1; k <= 7; k++) { for (const [ex, ez] of [[lx - 1, lz + k], [lx + 7, lz + k], [lx + k, lz - 1], [lx + k, lz + 7]]) putL(ex, y, ez, rnd() < .35 ? ID.mossy_cobblestone : ID.cobblestone); }
        fill(lx - 1, dy + 5, lz - 1, lx + 7, dy + 5, lz + 7, ID.cobblestone);
        putL(lx + 3, dy, lz + 3, ID.spawner); const sp = c.tiles.get(I(lx + 3, dy, lz + 3)); if (sp) sp.mob = ['zombie', 'skeleton', 'spider'][rnd() * 3 | 0];
        putL(lx, dy, lz, ID.chest, 0); const tc = c.tiles.get(I(lx, dy, lz)); if (tc) tc.items = genLoot(rnd, 'dungeon', 6);
        putL(lx + 6, dy, lz + 6, ID.chest, 2); const tc2 = c.tiles.get(I(lx + 6, dy, lz + 6)); if (tc2) tc2.items = genLoot(rnd, 'dungeon', 5);
        structured = true;
      }
    }
    if (cx === this.sh.cx && cz === this.sh.cz) this.genStronghold(c, ch, rnd, putL, fill);
    if (this.structures) { const st = this.structures(c, { RH, RB, RR, rnd, putL, fill, I, ctr, ck, ch, flat, structured, caveCols }); structured = structured || st; }
    // ---- animals (biome spawn tables) ----
    const WATERMOB = ['cod', 'salmon', 'squid', 'dolphin', 'tropical_fish', 'pufferfish', 'glow_squid', 'axolotl', 'turtle'];
    if (!structured && BI[cb].mobs.length && ch > SEA && !BI[cb].cave && rnd() < .26) {
      const list = BI[cb].mobs.filter(m => !WATERMOB.includes(m[0]) && m[1] > 0); let tot = 0; for (const m of list) tot += m[1];
      if (tot > 0) { let q = rnd() * tot, k = list[0][0]; for (const m of list) { q -= m[1]; if (q <= 0) { k = m[0]; break; } } const n = 2 + (rnd() * 3 | 0);
        for (let i = 0; i < n; i++) { const lx = 2 + rnd() * 12, lz = 2 + rnd() * 12; c.spawns.push({ type: k, x: x0 + lx, y: RH[(((lz | 0) + 4) * 24) + (lx | 0) + 4] + 2, z: z0 + lz }); } }
    }
    if (!structured && cb === BK('plains') && rnd() < .015) c.spawns.push({ type: 'cat', x: x0 + 8, y: ch + 2, z: z0 + 8 });
    if (BI[cb].key.includes('ocean') && ch < SEA - 3 && rnd() < .3) { const list = BI[cb].mobs.filter(m => m[1] > 0); if (list.length) { const k = list[rnd() * list.length | 0][0], n = 2 + (rnd() * 4 | 0); for (let i = 0; i < n; i++)c.spawns.push({ type: k, x: x0 + 2 + rnd() * 12, y: Math.max(ch + 2, SEA - 6 - rnd() * 4), z: z0 + 2 + rnd() * 12 }); } }
  },
  /* ------------------------------ nether ------------------------------ */
  genNether(c) {
    const g = this.gi(), nz = this.nz, x0 = c.cx * 16, z0 = c.cz * 16, B = c.blocks, M = c.meta, rnd = rng32(hash3(c.cx, 8, c.cz, this.seed + 99)), I = (x, y, z) => (y << 8) | (z << 4) | x;
    const cols = new Uint8Array(256);
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const wx = x0 + x, wz = z0 + z, nb = this.netherBiome(wx, wz); c.biome[z * 16 + x] = nb; cols[z * 16 + x] = nb; const col = nz.b.n2(wx / 8, wz / 8);
      for (let y = 0; y < WH; y++) {
        let id = 0;
        if (y <= 2 || y >= 125) id = (y <= 1 || y >= 126 || rnd() < .6) ? ID.bedrock : ID.netherrack;
        else {
          const fl = Math.max(0, (36 - y) / 36), ce = Math.max(0, (y - 92) / 32);
          const v = nz.a.fbm3(wx / 36, y / 20, wz / 36, 3) * 1.1 + (fl + ce) * 1.3 - .3;
          if (v > 0) { id = ID.netherrack; if (y > 28 && y < 36 && col > .25) id = ID.soul_sand; else if (col < -.45 && y < 40) id = ID.gravel; else { const r = rnd(); if (r < .012) id = ID.nether_quartz_ore; else if (r < .02) id = ID.nether_gold_ore; else if (r < .0215 && y > 6 && y < 24) id = ID.ancient_debris; else if (y > 29 && y < 34 && r < .08) id = ID.magma; } }
          else if (y <= 31) id = LAVA;
        }
        B[I(x, y, z)] = id;
      }
    }
    const NW = BK('nether_wastes'), BW = BK('basalt_deltas'), SV = BK('soul_sand_valley'), CF = BK('crimson_forest'), WF = BK('warped_forest'), treeQueue = [];
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const nb = cols[z * 16 + x], wx = x0 + x, wz = z0 + z; if (nb === NW) continue;
      for (let y = 4; y < 123; y++) {
        const i = I(x, y, z), cur = B[i]; if (cur === 0 || cur === LAVA) continue;
        if (B[i + 256] === 0) {
          const r = rnd();
          if (nb === CF || nb === WF) { if (cur === ID.netherrack) { B[i] = nb === CF ? ID.crimson_nylium : ID.warped_nylium; if (r < .12) B[i + 256] = nb === CF ? ID.crimson_roots : ID.warped_roots; else if (r < .17) B[i + 256] = nb === CF ? ID.crimson_fungus : ID.warped_fungus; else if (r > .985 && y < 110 && y > 30 && x > 3 && x < 12 && z > 3 && z < 12) treeQueue.push([x, y + 1, z, nb]); } }
          else if (nb === SV) { if (cur === ID.netherrack || cur === ID.soul_sand) { B[i] = g.S.n2(wx / 6, wz / 6) > .0 ? ID.soul_sand : ID.soul_soil; if (r < .006) { for (let k = 1; k <= 3; k++)B[i + 256 * k] = ID.bone_block; } } }
          else if (nb === BW) { if (cur === ID.netherrack || cur === ID.soul_sand || cur === ID.gravel) { const q = g.S.n2(wx / 7, wz / 7); B[i] = q > .15 ? ID.basalt : q < -.3 ? ID.blackstone : ID.magma; if (q > .3 && r < .22) { const hh = 2 + (rnd() * 6 | 0); for (let k = 1; k <= hh; k++)B[i + 256 * k] = ID.basalt; } } }
        } else if (B[i - 256] === 0 && (nb === CF || nb === WF) && cur === ID.netherrack && rnd() < .06) {
          B[i] = nb === CF ? ID.nether_wart_block : ID.warped_wart_block; if (rnd() < .2) B[i] = ID.shroomlight;
        }
      }
    }
    for (const [tx, ty, tz, nb] of treeQueue) { // huge fungi
      const crim = nb === CF, stem = crim ? ID.crimson_stem : ID.warped_stem, cap = crim ? ID.nether_wart_block : ID.warped_wart_block, hh = 5 + (rnd() * 6 | 0);
      for (let y = 0; y < hh; y++) if (B[I(tx, ty + y, tz)] === 0) B[I(tx, ty + y, tz)] = stem;
      for (let dy = -1; dy <= 1; dy++)for (let dx = -3; dx <= 3; dx++)for (let dz = -3; dz <= 3; dz++) { const xx = tx + dx, zz = tz + dz; if (xx < 0 || xx > 15 || zz < 0 || zz > 15) continue; const yy = ty + hh + dy; if (Math.hypot(dx, dz, dy * 1.4) > 3.2 || B[I(xx, yy, zz)] !== 0) continue; B[I(xx, yy, zz)] = (dy === 1 && rnd() < .15) ? ID.shroomlight : cap; }
    }
    for (let x = 0; x < 16; x++)for (let z = 0; z < 16; z++) { for (let y = 33; y < 60; y++) if (B[I(x, y, z)] === ID.soul_sand && B[I(x, y + 1, z)] === 0 && rnd() < .06 && cols[z * 16 + x] !== SV) { B[I(x, y + 1, z)] = ID.nether_wart_crop; M[I(x, y + 1, z)] = 7; } }
    for (let t = 0; t < 6; t++) {
      const px = 2 + (rnd() * 12 | 0), pz = 2 + (rnd() * 12 | 0); let y = 120; while (y > 60 && !(B[I(px, y, pz)] === 0 && B[I(px, y + 1, pz)] !== 0 && B[I(px, y + 1, pz)] !== LAVA)) y--;
      if (y <= 60) continue; for (let dx = -2; dx <= 2; dx++)for (let dz = -2; dz <= 2; dz++)for (let dy = 0; dy >= -3; dy--) { if (Math.hypot(dx, dz, dy * .8) < 2.4 && rnd() < .8) { const xx = px + dx, zz = pz + dz; if (xx >= 0 && xx < 16 && zz >= 0 && zz < 16 && B[I(xx, y + dy, zz)] === 0) B[I(xx, y + dy, zz)] = ID.glowstone; } }
    }
    let top = 0; for (let i = B.length - 1; i >= 0; i--) if (B[i]) { top = i >> 8; break; } c.top = top;
    const putL = (lx, y, lz, id, m = 0) => { if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= WH - 1) return; const i = I(lx, y, lz); B[i] = id; M[i] = m; const bl = BLOCKS[id]; if (bl && bl.tile) c.tiles.set(i, makeTile(bl.tile)); };
    const fill = (xa, ya, za, xb, yb, zb, id, m = 0) => { for (let y = ya; y <= yb; y++)for (let z = za; z <= zb; z++)for (let x = xa; x <= xb; x++)putL(x, y, z, id, m); };
    if (hash3(c.cx, 15, c.cz, this.seed + 3) < .07) {
      const y = 62; fill(5, y + 1, 0, 10, y + 6, 15, 0); fill(5, y, 0, 10, y, 15, ID.nether_bricks); for (let z = 0; z < 16; z++) { putL(5, y + 1, z, ID.fence_dark_oak); putL(10, y + 1, z, ID.fence_dark_oak); }
      fill(4, y - 4, 4, 11, y + 5, 11, ID.nether_bricks); fill(5, y + 1, 5, 10, y + 4, 10, 0); fill(6, y - 3, 6, 9, y - 1, 9, ID.nether_bricks);
      putL(7, y + 1, 7, ID.spawner); const sp = c.tiles.get(I(7, y + 1, 7)); if (sp) sp.mob = 'wraith'; putL(9, y + 1, 9, ID.chest, 2); const tc = c.tiles.get(I(9, y + 1, 9)); if (tc) tc.items = genLoot(rnd, 'nether', 6);
      fill(7, y + 1, 4, 8, y + 2, 4, 0); fill(7, y + 1, 11, 8, y + 2, 11, 0);
    } else if (hash3(c.cx, 16, c.cz, this.seed + 5) < .05 && this.bastion) this.bastion(c, rnd, putL, fill, I, B);
    if (rnd() < .45) { const nb = cols[136], list = BI[nb].night.filter(m => m[1] > 0 && !['ghast', 'magma_cube'].includes(m[0])); if (list.length) { const k = list[rnd() * list.length | 0][0]; for (let i = 0; i < 2 + (rnd() * 2 | 0); i++) { const lx = 3 + (rnd() * 10 | 0), lz = 3 + (rnd() * 10 | 0); let y = 120; while (y > 34 && !(B[I(lx, y, lz)] === 0 && B[I(lx, y - 1, lz)] !== 0 && B[I(lx, y - 1, lz)] !== LAVA)) y--; if (y > 34) c.spawns.push({ type: k, x: x0 + lx + .5, y: y, z: z0 + lz + .5 }); } } }
  },
  /* ------------------------------ the end ------------------------------ */
  genEnd(c) {
    const nz = this.nz, x0 = c.cx * 16, z0 = c.cz * 16, B = c.blocks, M = c.meta, I = (x, y, z) => (y << 8) | (z << 4) | x; let top = 0; const rnd = rng32(hash3(c.cx, 21, c.cz, this.seed + 8));
    const pillars = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; pillars.push([Math.round(Math.cos(a) * 36), Math.round(Math.sin(a) * 36), 76 + ((i * 7) % 4) * 9]); }
    const surf = [];
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const wx = x0 + x, wz = z0 + z, d = Math.hypot(wx, wz), info = this.endInfo(wx, wz); c.biome[z * 16 + x] = info[0];
      if (d < 50) { const th = Math.floor((50 - d) * .5 + nz.a.n2(wx / 9, wz / 9) * 2); for (let y = 64 - th; y <= 64; y++)if (y > 1) { B[I(x, y, z)] = ID.end_stone; top = Math.max(top, y + 1); } }
      else if (d > 95) { const n = nz.b.fbm2(wx / 60, wz / 60, 2); if (n > .2) { const cy = info[1], t = Math.floor((n - .2) * 40) + 1; for (let y = cy - t; y <= cy; y++)if (y > 1) { B[I(x, y, z)] = ID.end_stone; top = Math.max(top, y + 1); } surf.push([x, cy, z, info[0]]); } }
      else { const n = nz.c.n2(wx / 26 + 7, wz / 26); if (n > .52) { const t = Math.floor((n - .52) * 24) + 1; for (let y = 60 - t; y <= 60; y++)B[I(x, y, z)] = ID.end_stone; top = Math.max(top, 61); } }
      for (const [px, pz, ph] of pillars) if (Math.hypot(wx - px, wz - pz) <= 2.7) { for (let y = 60; y <= ph; y++)B[I(x, y, z)] = ID.obsidian; B[I(x, ph + 1, z)] = ID.bedrock; if (Math.abs(wx - px) === 0 && Math.abs(wz - pz) === 0) B[I(x, ph + 2, z)] = ID.fire; top = Math.max(top, ph + 3); }
    }
    c.top = Math.max(top, 70);
    for (const [x, y, z, bi] of surf) { if (bi === BK('end_barrens') || x < 1 || x > 14 || z < 1 || z > 14 || rnd() > .012) continue; const hh = 2 + (rnd() * 5 | 0); for (let k = 1; k <= hh; k++)B[I(x, y + k, z)] = ID.chorus_plant; B[I(x, y + hh + 1, z)] = ID.chorus_flower; c.top = Math.max(c.top, y + hh + 2); }
    const putL = (lx, y, lz, id, m = 0) => { if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= WH - 1) return; const i = I(lx, y, lz); B[i] = id; M[i] = m; if (y >= c.top) c.top = y + 1; const bl = BLOCKS[id]; if (bl && bl.tile) c.tiles.set(i, makeTile(bl.tile)); };
    const fill = (xa, ya, za, xb, yb, zb, id, m = 0) => { for (let y = ya; y <= yb; y++)for (let z = za; z <= zb; z++)for (let x = xa; x <= xb; x++)putL(x, y, z, id, m); };
    if (this.endCity && surf.length > 40 && hash3(c.cx, 22, c.cz, this.seed + 6) < .14) { const s = surf.filter(q => q[3] === BK('end_highlands') && q[0] > 3 && q[0] < 12 && q[2] > 3 && q[2] < 12); if (s.length) this.endCity(c, s[0][1], rnd, putL, fill, I); }
  },
});
/* choose a pleasant, flat, dry-land spawn (searches outwards in a spiral over the analytic height field) */
function pickLandSpawn(W) {
  const flatOK = (x, z, h) => { for (const [dx, dz] of [[6, 0], [-6, 0], [0, 6], [0, -6], [4, 4], [-4, -4]]) { const c = W.column(x + dx, z + dz); if (c.h < SEA + 1.5 || Math.abs(c.h - h) > 3) return false; } return true; };
  let best = null, bs = -1e9;
  for (let r = 0; r <= 2400; r += 24) {
    for (let a = 0; a < (r ? 16 : 1); a++) {
      const ang = a / 16 * 6.283 + r * .13, x = Math.floor(Math.cos(ang) * r), z = Math.floor(Math.sin(ang) * r), c = W.column(x, z), b = BI[c.bi];
      if (c.h < SEA + 3 || c.h > SEA + 22 || b.cave || b.key.includes('river') || b.key === 'beach' || b.key === 'mushroom_fields' || b.snow || !flatOK(x, z, c.h)) continue;
      const s = -r * .02 + (b.trees ? 6 : 0) + (b.dry ? -4 : 0); if (s > bs) { bs = s; best = { x, z }; } if (r > 0 && best && r > 160) return best;
    }
    if (best && r >= 160) return best;
  }
  return best || { x: 0, z: 0 };
}
