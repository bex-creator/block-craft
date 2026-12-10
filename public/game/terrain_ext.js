'use strict';
/* =====================================================================
   TERRAIN EXTENSION — world generation v2 (loaded after structures.js)
   Everything is a pure function of (seed, world x/y/z) so chunk borders always line up.
   Gated by World.genV: worlds created before this update keep generation v1 so saved chunks never seam.
   - 4 rare biomes (Shattered Spires, Volcanic Highlands, Glowfen, Amethyst Steppe) with own terrain/flora/fauna
   - canyons, giant caverns with lakes, underground rivers + branching tunnels, sinkholes + hidden shafts
   - waterfalls, deep ocean trenches, undersea caves, sunken treasure
   - ore veins by depth, large mineral deposits, amethyst geodes
   - forest density variation (clearings / dense groves), fallen + dead trees, bushes, boulders, flower meadows
   - fluid behaviour: infinite water sources
   ===================================================================== */
/* ---------------- new biomes ---------------- */
def('shattered_spires', 'Shattered Spires', { t: .9, h: .1, g: '#b0a070', f: '#9a9050', top: 'stone', sub: 'andesite', veg: [['dead_bush', .008]], mobs: [['goat', 4]], night: [['skeleton', 3], ['creeper', 2], ['spider', 1.5]], fog: [.78, .72, .62], fogA: .16, fogD: .9, dry: true });
def('volcanic_highlands', 'Volcanic Highlands', { t: 1.5, h: 0, g: '#6a6a50', f: '#5a5a40', top: 'basalt', sub: 'blackstone', veg: [], mobs: [['goat', 1]], night: [['skeleton', 3], ['magma_cube', 3], ['creeper', 2]], fog: [.55, .3, .2], fogA: .3, fogD: .75, dry: true });
def('glowfen', 'Glowfen', { t: .8, h: 1, g: '#3f8a5a', f: '#2a9a6a', w: [.6, 1.3, 1.2], top: 'mud', sub: 'mud', trees: [['mangrove', 2], ['huge_brown_mushroom', 2.5], ['huge_red_mushroom', 1.2], ['swamp_oak', 2]], td: .05, veg: [['tall_grass', .2], ['fern', .05], ['brown_mushroom', .03], ['blue_orchid', .03], ['red_mushroom', .012]], mobs: [['frog', 5], ['bee', 1], ['rabbit', 1]], night: [['slime', 3], ['witch', 1], ['zombie', 2]], fog: [.28, .55, .5], fogA: .32, fogD: .8 });
def('amethyst_steppe', 'Amethyst Steppe', { t: .6, h: .3, g: '#a4c05a', f: '#8ab040', top: 'grass', sub: 'dirt', trees: [['oak', 1]], td: .0012, veg: [['tall_grass', .32], ['allium', .012], ['lily_of_the_valley', .015], ['cornflower', .02], ['azure_bluet', .02]], mobs: [...FARM, ['horse', 3], ['llama', 3], ['rabbit', 2]], night: [['zombie', 2], ['spider', 1]], fog: [.82, .76, .92], fogA: .1, fogD: 1 });
/* biome ambient particle colours are registered in life_ext.js (AMBIENT lives in mobs.js, loaded later) */
const RB_ = { sp: BIOME.shattered_spires, vo: BIOME.volcanic_highlands, gf: BIOME.glowfen, as: BIOME.amethyst_steppe };
const RB_ARID = new Set(['desert', 'badlands', 'eroded_badlands', 'wooded_badlands', 'savanna', 'savanna_plateau', 'windswept_savanna', 'windswept_hills', 'windswept_gravelly_hills'].map(k => BIOME[k]));
const RB_WET = new Set(['swamp', 'mangrove_swamp', 'jungle', 'sparse_jungle', 'forest', 'dark_forest', 'birch_forest', 'flower_forest', 'taiga'].map(k => BIOME[k]));
const RB_OPEN = new Set(['plains', 'sunflower_plains', 'meadow', 'flower_forest', 'snowy_plains'].map(k => BIOME[k]));
const OCEAN_IDS = new Set(BI.filter(b => b.key.includes('ocean')).map(b => b.id));
const STONEISH = new Set(['stone', 'deepslate', 'tuff', 'andesite', 'granite', 'diorite'].map(n => ID[n]));
const WOODMAP = { big_oak: 'oak', swamp_oak: 'oak', tall_birch: 'birch', pine: 'spruce', mega_spruce: 'spruce', mega_pine: 'spruce', mega_jungle: 'jungle', bamboo_clump: 'jungle' };
const woodOf = t => { const w = WOODMAP[t] || t; return ID['log_' + w] ? w : 'oak'; };
const LEAFLOG = new Set(); for (const b of BLOCKS) if (b && /^(leaves_|log_)/.test(b.name)) LEAFLOG.add(b.id);
const nzSeed = (s, i) => new Noise(s + 9100 + i * 197);

Object.assign(World.prototype, {
  g2() { return this._g2 || (this._g2 = { A: nzSeed(this.seed, 1), B: nzSeed(this.seed, 2), C: nzSeed(this.seed, 3), D: nzSeed(this.seed, 4), K: nzSeed(this.seed, 5), L: nzSeed(this.seed, 6), M: nzSeed(this.seed, 7), N: nzSeed(this.seed, 8), R: nzSeed(this.seed, 9), R2: nzSeed(this.seed, 10), T: nzSeed(this.seed, 11), V: nzSeed(this.seed, 12), Q: nzSeed(this.seed, 13), N2: nzSeed(this.seed, 14) }); },
  /* forest density multiplier: clearings (<0.3), normal, dense groves (>1.6) — smooth, deterministic */
  forestMod(wx, wz) { const g = this.g2(); return clamp(1 + 1.7 * g.Q.fbm2(wx / 70 + 5, wz / 70, 2) + .8 * g.Q.n2(wx / 10 - 3, wz / 10 + 8), .04, 3.2); },
  /* rare biome overlay on top of the base climate generator */
  rareColumn(x, z, r) {
    const g = this.g2(), m = g.A.fbm2(x / 820 + 13, z / 820 - 7, 2) * 1.9; if (m < .5) return r;
    if (r.h < SEA + 1 || r.rf > .15) return r; const key = r.bi, f = sst(.5, .7, m);
    let type = 0;
    if (RB_ARID.has(key)) type = g.B.n2(x / 500 + 2, z / 500) > 0 ? 1 : 2; else if (RB_WET.has(key)) type = 3; else if (RB_OPEN.has(key)) type = 4; else return r;
    if (type === 4 && key === BIOME.meadow && r.h > SEA + 20) return r;
    let h = r.h;
    if (type === 1) { const s = Math.max(0, g.C.n2(x / 12 + 5, z / 12) * 1.7 - .15); h = r.h + f * (5 + Math.pow(s, 1.7) * 82); }
    else if (type === 2) { const v = g.C.fbm2(x / 90 + 40, z / 90, 3) * 1.8, pk = Math.max(0, v + .1); h = r.h + f * (8 + 52 * Math.pow(pk, 1.3)); if (pk > .72) h -= f * (pk - .72) * 90; }
    else if (type === 3) { const bump = g.D.n2(x / 9, z / 9) * 1.4 + g.D.n2(x / 27, z / 27) * 1.2; h = lerp(r.h, SEA + .6 + bump, f); if (g.D.n2(x / 18 + 7, z / 18) > .38 && f > .5) h = SEA - 1.6 + bump * .3; }
    else { h = lerp(r.h, SEA + 4 + g.D.fbm2(x / 40, z / 40, 2) * 3.5, f * .65); }
    h = clamp(h, 4, 116);
    if (f < .55) return { h, bi: r.bi, rf: r.rf, mount: r.mount };
    return { h, bi: [0, RB_.sp, RB_.vo, RB_.gf, RB_.as][type], rf: r.rf, mount: r.mount };
  },
  /* cached pure column heights for features that look beyond the chunk (waterfalls, deposits) */
  fcol(x, z) { return this.column(x, z); },
});
{
  const _column = World.prototype.column;
  /* chunk-granular memo of column(): neighbouring chunks re-read a 4-block padded border, so this removes ~55% of the terrain noise work */
  World.prototype.column = function (x, z) {
    const cc = this._cc || (this._cc = new Map()), k = ((x >> 4) & 0xffff) * 65536 + ((z >> 4) & 0xffff) + (((x >> 20) & 0xff) * 0x100000000 + ((z >> 20) & 0xff) * 0x10000000000);
    let blk = cc.get(k); if (!blk) { if (cc.size >= 360) { const f = cc.keys().next().value; cc.delete(f); } blk = new Array(256); cc.set(k, blk); }
    const i = ((z & 15) << 4) | (x & 15); let r = blk[i];
    if (!r) { r = _column.call(this, x, z); if (this.genV >= 2 && this.dim === 0) r = this.rareColumn(x, z, r); blk[i] = r; }
    return r;
  };
}
/* ---------------- fluids: two adjacent sources make a new source (infinite water) ---------------- */
{
  const _ft = World.prototype.fluidTick;
  World.prototype.fluidTick = function (x, y, z, id) {
    if (id === WATER && this.genV >= 2) {
      const m = this.getMeta(x, y, z);
      if (m !== 0 && m < 8) {
        let n = 0; for (let d = 0; d < 4; d++) { const dd = DIRS[d < 2 ? d : d + 2]; if (this.get(x + dd[0], y, z + dd[2]) === WATER && this.getMeta(x + dd[0], y, z + dd[2]) === 0) n++; }
        if (n >= 2) { const b = this.get(x, y - 1, z); if (OPQ[b] || (b === WATER && this.getMeta(x, y - 1, z) === 0)) { this.set(x, y, z, WATER, 0); return; } }
      }
    }
    return _ft.call(this, x, y, z, id);
  };
}
/* ---------------- the post-pass ---------------- */
{
  const _genOver = World.prototype.genOver;
  World.prototype.genOver = function (c) { _genOver.call(this, c); if (this.genV >= 2) { try { this.upgradeOver(c); } catch (e) { console.error('upgradeOver', e); } } };
}
const ORE_BANDS = [ // [ymin, ymax, [ore, weight]...]
  [52, 100, ['coal_ore', 7], ['copper_ore', 3]], [26, 51, ['iron_ore', 55], ['copper_ore', 20], ['coal_ore', 18], ['lapis_ore', 7]],
  [10, 25, ['iron_ore', 30], ['redstone_ore', 28], ['gold_ore', 22], ['lapis_ore', 14], ['diamond_ore', 3]], [3, 9, ['redstone_ore', 40], ['diamond_ore', 10], ['gold_ore', 20], ['lapis_ore', 18]],
];
const DEPOSITS = [['coal_ore', 40, 90, 6, 1], ['iron_ore', 18, 52, 5, 1], ['copper_ore', 20, 58, 5, 1], ['gold_ore', 6, 28, 4, .8], ['lapis_ore', 8, 28, 4, .8], ['redstone_ore', 6, 16, 4, .8], ['diamond_ore', 5, 13, 2.7, .35], ['emerald_ore', 50, 95, 3.2, .6]];
Object.assign(World.prototype, {
  upgradeOver(c) {
    const g = this.g2(), x0 = c.cx * 16, z0 = c.cz * 16, B = c.blocks, M = c.meta, seed = this.seed, I = (x, y, z) => (y << 8) | (z << 4) | x;
    const rnd = rng32(hash3(c.cx, 21, c.cz, seed + 4441)), hasStruct = c.tiles.size > 0, WATERB = WATER, AIR = 0, bio = i => BI[c.biome[i]];
    const putL = (lx, y, lz, id, m = 0) => { if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= WH - 1) return; const i = I(lx, y, lz); B[i] = id; M[i] = m; if (y >= c.top) c.top = y + 1; const bl = BLOCKS[id]; if (bl && bl.tile) c.tiles.set(i, makeTile(bl.tile)); };
    const solid = i => OPQ[B[i]] === 1;
    const carved = []; // flat indices of freshly carved air (for cave dressing)
    const mark = (i, id) => { B[i] = id; if (id === 0) carved.push(i); };
    /* ---- 1. canyons (ridged noise, V/U shaped, creeks on the floor) ---- */
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const col = z * 16 + x, h = c.hm[col], b = bio(col); if (hasStruct || h < SEA + 5 || OCEAN_IDS.has(b.id) || b.key.includes('river')) continue;
      const wx = x0 + x, wz = z0 + z, cm = g.L.fbm2(wx / 900 + 3, wz / 900 - 8, 2) * 1.8; if (cm < .12) continue;
      const w = .03 + .028 * sst(.12, .6, cm), a = Math.abs(g.K.fbm2(wx / 330 + 4, wz / 330 - 11, 2) * 1.7); if (a >= w) continue;
      const t = a / w, maxD = 16 + 26 * sst(.12, .7, cm), D = Math.min(maxD * Math.pow(1 - t * t, .75), h - (SEA - 3)); if (D < 3) continue;
      const fy = Math.floor(h - D), badl = b.key.includes('badlands') || b.key === 'desert';
      for (let y = fy + 1; y <= Math.min(WH - 2, h + 16); y++) { const i = I(x, y, z); if (y > h + 1 && !LEAFLOG.has(B[i])) continue; B[i] = fy < SEA - 1 && y < SEA ? WATERB : AIR; }
      B[I(x, fy, z)] = fy < SEA ? (g.D.n2(wx / 5, wz / 5) > 0 ? ID.gravel : ID.sand) : badl ? ID.red_sand : (g.D.n2(wx / 6, wz / 6) > .2 ? ID.gravel : ID.stone);
      if (fy < SEA + 3 && t > .55 && rnd() < .12) B[I(x, fy + 1, z)] = ID.seagrass != null && fy < SEA - 1 ? ID.seagrass : AIR;
      c.hm[col] = fy;
    }
    /* ---- 2. underground: caverns, rivers, branching tunnels, sinkholes, shafts ---- */
    if (!hasStruct) {
      for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
        const col = z * 16 + x, h = c.hm[col], wx = x0 + x, wz = z0 + z; if (h < 24) continue;
        // giant caverns with floor lakes
        const rm = g.M.n2(wx / 170 + 9, wz / 170 - 4);
        if (rm > -.08) {
          const lake = 17 + Math.floor((g.M.n2(wx / 210 + 9, wz / 210) * .5 + .5) * 10), top = Math.min(h - 9, 54);
          for (let y = 9; y <= top; y++) {
            const i = I(x, y, z), cur = B[i]; if (cur === 0 || cur === WATER || cur === LAVA || cur === ID.bedrock) continue;
            const v = g.N.n3(wx / 60, y / 17, wz / 60), prof = 1 - Math.abs(y - 31) / 27;
            if (v * .8 + prof * .34 + (rm + .08) * .28 > .78) { if (y <= lake) { B[i] = WATERB; } else mark(i, AIR); }
          }
        }
        // underground rivers (two ridge networks => branching + junctions)
        for (let k = 0; k < 2; k++) {
          const N = k ? g.R2 : g.R, a = Math.abs(N.fbm2(wx / (k ? 150 : 200) + 8 + k * 30, wz / (k ? 150 : 200) - 3, 2) * 1.7), ww = k ? .026 : .032; if (a >= ww) continue;
          const t = a / ww, yb = 12 + Math.floor((N.n2(wx / 260 + 5, wz / 260) * .5 + .5) * 15), hh = 3 + Math.floor((1 - t) * 3);
          if (yb + hh + 4 > h) continue;
          for (let y = yb; y <= yb + hh; y++) { const i = I(x, y, z), cur = B[i]; if (cur === ID.bedrock) continue; if (y <= yb + 1 && t < .78 && k === 0) B[i] = WATERB; else mark(i, AIR); }
          const fl = I(x, yb - 1, z); if (OPQ[B[fl]] && k === 0 && t < .8) B[fl] = g.D.n2(wx / 4, wz / 4) > 0 ? ID.clay : ID.gravel;
        }
      }
      // sinkholes + hidden shafts (cell based: one candidate per 40x40 cell)
      const CELL = 40;
      for (let ax = Math.floor((x0 - 10) / CELL); ax <= Math.floor((x0 + 25) / CELL); ax++)for (let az = Math.floor((z0 - 10) / CELL); az <= Math.floor((z0 + 25) / CELL); az++) {
        if (hash3(ax, 501, az, seed) >= .3) continue;
        const px = ax * CELL + 10 + Math.floor(hash3(ax, 502, az, seed) * (CELL - 20)), pz = az * CELL + 10 + Math.floor(hash3(ax, 503, az, seed) * (CELL - 20));
        const sink = hash3(ax, 504, az, seed) < .55, r0 = sink ? 3 + hash3(ax, 505, az, seed) * 4 : 1.3, bot = 17 + Math.floor(hash3(ax, 506, az, seed) * 9);
        const hc = this.fcol(px, pz), sh = Math.floor(hc.h); if (sh < SEA + 4 || sh - bot < 8 || OCEAN_IDS.has(hc.bi) || hc.rf > .1) continue;
        for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
          const wx = x0 + x, wz = z0 + z, d = Math.hypot(wx - px, wz - pz); if (d > r0 + 3) continue;
          const col = z * 16 + x, h = Math.floor(c.hm[col]);
          for (let y = bot; y <= h; y++) {
            const tt = (y - bot) / Math.max(1, h - bot), rad = sink ? r0 * (.5 + .5 * Math.pow(tt, .7)) + g.D.n3(wx / 5, y / 5, wz / 5) * .9 : r0; if (d > rad) continue;
            if (!sink && y >= h) continue; const i = I(x, y, z); if (B[i] === ID.bedrock) continue; if (y <= bot + 1 && sink) B[i] = WATERB; else mark(i, AIR);
          }
          if (sink && d > r0 - .5 && d < r0 + 2.4 && B[I(x, h, z)] === ID.grass && rnd() < .55) B[I(x, h, z)] = ID.moss_block;
          if (!sink && d < 1.6 && h < WH - 3) { B[I(x, h, z)] = bio(col).tid || ID.grass; if (B[I(x, h + 1, z)] === 0 && rnd() < .5) B[I(x, h + 1, z)] = ID.leaf_litter; }
        }
      }
    }
    /* ---- 3. dress freshly carved caves according to cave biome / depth ---- */
    if (carved.length) {
      for (const i of carved) {
        if (B[i] !== 0) continue; const y = i >> 8, lx = i & 15, lz = (i >> 4) & 15; if (y < 8 || y >= WH - 2) continue;
        const wx = x0 + lx, wz = z0 + lz, below = B[i - 256], above = B[i + 256], fl = OPQ[below] === 1, ce = OPQ[above] === 1; if (!fl && !ce) continue;
        const r = rnd(), cb = this.caveBiomeAt(wx, y, wz);
        if (cb === BIOME.lush_caves) { if (fl) { B[i - 256] = ID.moss_block; if (r < .2) B[i] = ID.tall_grass; else if (r < .27) B[i] = ID.moss_carpet; else if (r < .3) B[i] = rnd() < .5 ? ID.azalea : ID.flowering_azalea; } else if (ce) { if (r < .3) B[i + 256] = ID.moss_block; if (r < .1) B[i] = ID.glow_berries; } }
        else if (cb === BIOME.dripstone_caves) { if (fl) { B[i - 256] = ID.dripstone_block; if (r < .14) B[i] = ID.stalagmite; } else if (r < .18) { B[i + 256] = ID.dripstone_block; B[i] = ID.stalactite; } }
        else if (cb === BIOME.sulfur_caves) { if (fl) { B[i - 256] = r < .08 ? ID.potent_sulfur : r < .3 ? ID.cinnabar : ID.sulfur_block; if (r > .9) B[i] = ID.sulfur_spike; } else if (r < .2) B[i + 256] = ID.sulfur_block; }
        else if (cb === BIOME.deep_dark) { if (fl && r < .7) B[i - 256] = ID.sculk; else if (ce && r < .1) B[i + 256] = ID.sculk; }
        else if (y < 16) { if (fl && r < .05) B[i - 256] = ID.magma; else if (fl && r < .07) B[i] = ID.stalagmite; }
        else { if (fl) { if (r < .05) B[i - 256] = ID.tuff; else if (r < .08) B[i - 256] = ID.gravel; else if (r < .1) B[i - 256] = ID.calcite; else if (r < .125) B[i] = ID.stalagmite; else if (r < .13) B[i] = rnd() < .5 ? ID.brown_mushroom : ID.red_mushroom; } else if (ce) { if (r < .09) { B[i] = ID.stalactite; } else if (r < .095) B[i] = ID.amethyst_cluster; } }
      }
      // crystal formations inside the big chambers
      if (carved.length > 80 && rnd() < .5) { const s = carved[rnd() * carved.length | 0], sy = s >> 8, sx = s & 15, sz = (s >> 4) & 15; if (B[s - 256] && OPQ[B[s - 256]]) for (let k = 0; k < 7; k++) { const dx = (rnd() * 5 | 0) - 2, dz = (rnd() * 5 | 0) - 2, yy = sy - 1; const lx = sx + dx, lz = sz + dz; if (lx < 0 || lx > 15 || lz < 0 || lz > 15) continue; const q = I(lx, yy, lz); if (OPQ[B[q]]) { B[q] = ID.amethyst_block; if (B[q + 256] === 0) B[q + 256] = ID.amethyst_cluster; if (c.top <= yy + 1) c.top = yy + 2; } } }
    }
    /* ---- 4. ore veins by depth (noise-ridged, rare) ---- */
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const wx = x0 + x, wz = z0 + z, hh = Math.min(c.hm[z * 16 + x] - 4, 100);
      for (let y = 3; y <= hh; y++) {
        const i = I(x, y, z); if (!STONEISH.has(B[i])) continue;
        if (Math.abs(g.V.n3(wx / 19, y / 15, wz / 19)) > .0085) continue; if (hash3(wx, y, wz, seed + 31) > .5) continue;
        let band = null; for (const bd of ORE_BANDS) if (y >= bd[0] && y <= bd[1]) { band = bd; break; } if (!band) continue;
        let tot = 0; for (let k = 2; k < band.length; k++) tot += band[k][1]; let q = hash3(wx, y, wz, seed + 32) * tot, ore = band[2][0];
        for (let k = 2; k < band.length; k++) { q -= band[k][1]; if (q <= 0) { ore = band[k][0]; break; } }
        B[i] = (y < 14 && ID['deepslate_' + ore]) || ID[ore] || B[i];
      }
    }
    /* ---- 5. large mineral deposits + amethyst geodes (cell based, spans chunks) ---- */
    const dep = (cell, salt, fn) => { for (let ax = Math.floor((x0 - 8) / cell); ax <= Math.floor((x0 + 23) / cell); ax++)for (let az = Math.floor((z0 - 8) / cell); az <= Math.floor((z0 + 23) / cell); az++) fn(ax, az); };
    dep(56, 0, (ax, az) => {
      if (hash3(ax, 601, az, seed) >= .5) return; const t = DEPOSITS[Math.floor(hash3(ax, 602, az, seed) * DEPOSITS.length)]; if (hash3(ax, 603, az, seed) > t[4]) return;
      const px = ax * 56 + 8 + Math.floor(hash3(ax, 604, az, seed) * 40), pz = az * 56 + 8 + Math.floor(hash3(ax, 605, az, seed) * 40), py = t[1] + Math.floor(hash3(ax, 606, az, seed) * (t[2] - t[1]));
      const hc = this.fcol(px, pz); if (hc.h - py < 6 || OCEAN_IDS.has(hc.bi) && py > 30) return; if (t[0] === 'emerald_ore' && hc.h < SEA + 18) return;
      const r0 = t[3] * (.85 + hash3(ax, 607, az, seed) * .5), id = (py < 14 && ID['deepslate_' + t[0]]) || ID[t[0]];
      for (let dz = -7; dz <= 7; dz++)for (let dx = -7; dx <= 7; dx++) { const wx = px + dx, wz = pz + dz, lx = wx - x0, lz = wz - z0; if (lx < 0 || lx > 15 || lz < 0 || lz > 15) continue; for (let dy = -7; dy <= 7; dy++) { const y = py + dy; if (y < 2 || y >= WH - 2) continue; const d = Math.hypot(dx, dy * 1.25, dz) + g.D.n3(wx / 3.5, y / 3.5, wz / 3.5) * 1.2; if (d > r0) continue; const i = I(lx, y, lz); if (!STONEISH.has(B[i])) continue; B[i] = hash3(wx, y, wz, seed + 33) < (d < r0 * .55 ? .9 : .55) ? id : B[i]; } }
    });
    dep(64, 1, (ax, az) => {
      if (hash3(ax, 701, az, seed) >= .5) return; const px = ax * 64 + 10 + Math.floor(hash3(ax, 702, az, seed) * 44), pz = az * 64 + 10 + Math.floor(hash3(ax, 703, az, seed) * 44), py = 14 + Math.floor(hash3(ax, 704, az, seed) * 26), R = 4.4 + hash3(ax, 705, az, seed) * 1.8;
      const hc = this.fcol(px, pz); if (hc.h - py < R + 6) return;
      for (let dz = -7; dz <= 7; dz++)for (let dx = -7; dx <= 7; dx++) { const lx = px + dx - x0, lz = pz + dz - z0; if (lx < 0 || lx > 15 || lz < 0 || lz > 15) continue; for (let dy = -7; dy <= 7; dy++) { const y = py + dy, d = Math.hypot(dx, dy, dz); if (d > R || y < 3 || y >= WH - 2) continue; const i = I(lx, y, lz); if (B[i] === ID.bedrock) continue; B[i] = d > R - 1 ? ID.calcite : d > R - 2.1 ? ID.amethyst_block : 0; }
        for (let dy = -7; dy <= 7; dy++) { const y = py + dy, d = Math.hypot(dx, dy, dz); if (d > R - 2.1 || y < 3 || y >= WH - 2) continue; const i = I(lx, y, lz); if (B[i] === 0 && hash3(px + dx, y, pz + dz, seed + 34) < .22) { for (const o of [-256, 256, -1, 1, -16, 16]) { if (B[i + o] === ID.amethyst_block) { B[i] = ID.amethyst_cluster; break; } } } } }
    });
    /* ---- 6. waterfalls (cliff edges in highlands) ---- */
    dep(34, 2, (ax, az) => {
      if (hash3(ax, 801, az, seed) >= .42) return; const px = ax * 34 + 6 + Math.floor(hash3(ax, 802, az, seed) * 22), pz = az * 34 + 6 + Math.floor(hash3(ax, 803, az, seed) * 22);
      const key = ax + ',' + az, cache = this._wf || (this._wf = new Map()); let wf = cache.get(key);
      if (wf === undefined) {
        wf = null; const h0 = Math.floor(this.fcol(px, pz).h);
        if (h0 >= SEA + 12 && h0 <= 98) {
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]; let best = null;
          for (const [dx, dz] of dirs) { for (let k = 1; k <= 12; k++) { const hk = Math.floor(this.fcol(px + dx * k, pz + dz * k).h); if (h0 - hk >= 6 && k > 1) { if (!best || h0 - hk > best.drop) best = { dx, dz, k, drop: h0 - hk, hf: hk }; break; } } }
          if (best) { const L = [px + best.dx * (best.k - 1), pz + best.dz * (best.k - 1)], hl = Math.floor(this.fcol(L[0], L[1]).h), bk = this.fcol(px, pz).bi; if (hl - best.hf >= 5 && !OCEAN_IDS.has(bk)) wf = { px, pz, dx: best.dx, dz: best.dz, L, hl, F: [px + best.dx * best.k, pz + best.dz * best.k], hf: best.hf }; }
        }
        if (cache.size > 800) cache.clear(); cache.set(key, wf);
      }
      if (!wf) return; const setW = (wx, y, wz, m) => { const lx = wx - x0, lz = wz - z0; if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 2 || y >= WH - 2) return; const i = I(lx, y, lz); if (B[i] === ID.bedrock) return; B[i] = WATERB; M[i] = m; if (y >= c.top) c.top = y + 1; };
      // spring channel from the source back towards the cliff lip
      for (let k = 0; k <= wf.L.length * 0 + (Math.abs(wf.L[0] - wf.px) + Math.abs(wf.L[1] - wf.pz)); k++) { const wx = wf.px + wf.dx * k, wz = wf.pz + wf.dz * k; setW(wx, wf.hl, wz, 0); setW(wx - wf.dz, wf.hl, wz - wf.dx, 0); }
      setW(wf.F[0], wf.hl, wf.F[1], 1); for (let y = wf.hl - 1; y > wf.hf; y--) { const lx = wf.F[0] - x0, lz = wf.F[1] - z0; if (lx >= 0 && lx < 16 && lz >= 0 && lz < 16 && OPQ[B[I(lx, y, lz)]]) break; setW(wf.F[0], y, wf.F[1], 8); }
      for (let dx = -2; dx <= 2; dx++)for (let dz = -2; dz <= 2; dz++) { if (Math.abs(dx) + Math.abs(dz) > 3) continue; const lx = wf.F[0] + dx - x0, lz = wf.F[1] + dz - z0; if (lx < 0 || lx > 15 || lz < 0 || lz > 15) continue; const yy = Math.floor(this.fcol(wf.F[0] + dx, wf.F[1] + dz).h); if (Math.abs(yy - wf.hf) <= 1 && yy > 2 && hash3(wf.F[0] + dx, 3, wf.F[1] + dz, seed) < .75) { setW(wf.F[0] + dx, yy, wf.F[1] + dz, 0); if (Math.abs(dx) + Math.abs(dz) >= 2 && B[I(lx, yy - 1, lz)] !== WATER) B[I(lx, yy - 1, lz)] = ID.gravel; } }
    });
    /* ---- 7. oceans: trenches, magma vents, undersea caves, sunken treasure ---- */
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const col = z * 16 + x, h = c.hm[col]; if (h >= SEA - 8 || !OCEAN_IDS.has(c.biome[col])) continue; const wx = x0 + x, wz = z0 + z;
      const a = Math.abs(g.T.fbm2(wx / 260 + 3, wz / 260 - 5, 2) * 1.7);
      if (h < SEA - 14 && a < .05) { const t = a / .05, D = Math.round(15 * (1 - t * t)); if (D >= 2) { for (let y = h - D + 1; y <= h; y++) { const i = I(x, y, z); if (B[i] !== ID.bedrock) B[i] = WATERB; } const f = I(x, h - D, z); B[f] = rnd() < .03 ? ID.magma : (rnd() < .5 ? ID.gravel : ID.deepslate); c.hm[col] = h - D; if (D > 11 && !hasStruct && hash3(wx >> 3, 91, wz >> 3, seed) < .012 && x > 1 && x < 14 && z > 1 && z < 14 && wx % 8 === 3 && wz % 8 === 3) { putL(x, h - D + 1, z, ID.chest, 0); const t2 = c.tiles.get(I(x, h - D + 1, z)); if (t2) t2.items = genLoot(rnd, 'treasure', 7); putL(x + 1, h - D + 1, z, ID.prismarine); } } }
      if (h > 14 && !hasStruct) { const ww = g.N2.fbm2(wx / 90, wz / 90, 2); if (ww > -.05) for (let y = Math.max(5, h - 16); y <= h - 3; y++) { const i = I(x, y, z); if (!STONEISH.has(B[i]) && B[i] !== ID.sand && B[i] !== ID.gravel) continue; if (Math.abs(g.N.n3(wx / 25 + 40, y / 13, wz / 25)) < .055 && Math.abs(g.N2.n3(wx / 25, y / 13, wz / 25 - 30)) < .055) B[i] = WATERB; } }
    }
    /* ---- 8. biome features: volcanic lava pools, banded spires, glowfen lights, steppe crystals ---- */
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const col = z * 16 + x, bi = c.biome[col], h = c.hm[col]; if (bi !== RB_.sp && bi !== RB_.vo && bi !== RB_.gf) continue; const wx = x0 + x, wz = z0 + z;
      if (bi === RB_.vo && h > SEA + 3) { const n = g.D.n2(wx / 15 + 4, wz / 15), r = rnd(); if (n > .5 && !hasStruct) { B[I(x, h, z)] = LAVA; B[I(x, h - 1, z)] = LAVA; } else if (n > .4) B[I(x, h, z)] = ID.magma; else if (r < .015) B[I(x, h, z)] = ID.magma; else if (r < .03) { B[I(x, h, z)] = ID.obsidian; } else if (h + 1 < WH - 1 && r < .05 && B[I(x, h + 1, z)] === 0) { B[I(x, h + 1, z)] = ID.basalt; if (c.top <= h + 1) c.top = h + 2; } }
      else if (bi === RB_.sp) { const band = [ID.granite, ID.andesite, ID.tuff, ID.diorite, ID.stone, ID.terracotta]; for (let y = Math.max(SEA, h - 40); y <= h; y++) { const i = I(x, y, z); if (B[i] === ID.stone || B[i] === ID.andesite) B[i] = band[((y >> 1) + (g.D.n2(wx / 25, wz / 25) * 3 | 0) + 12) % 6]; } if (h > SEA + 14 && rnd() < .01 && B[I(x, h + 1, z)] === 0) B[I(x, h + 1, z)] = ID.dead_bush; }
      else if (bi === RB_.gf && h >= SEA - 1) { const r = rnd(); if (r < .014) { B[I(x, h, z)] = ID.shroomlight; } else if (r < .02 && B[I(x, h + 1, z)] === 0) { B[I(x, h + 1, z)] = ID.glow_berries; if (c.top <= h + 1) c.top = h + 2; } }
    }
    const lc = (lx, lz) => { const col = lz * 16 + lx; return [c.hm[col], bio(col)]; };
    if (!hasStruct) {
      /* amethyst steppe crystal outcrops + rock formations everywhere */
      const [, b0] = lc(8, 8);
      if (b0.id === RB_.as && rnd() < .35) { const ox = 3 + (rnd() * 10 | 0), oz = 3 + (rnd() * 10 | 0), [oh] = lc(ox, oz); if (oh > SEA) for (let k = 0; k < 9; k++) { const dx = (rnd() * 5 | 0) - 2, dz = (rnd() * 5 | 0) - 2, lx = ox + dx, lz = oz + dz; if (lx < 0 || lx > 15 || lz < 0 || lz > 15) continue; const hh = c.hm[lz * 16 + lx], tall = 2 + (rnd() * 4 | 0) - Math.abs(dx) - Math.abs(dz); putL(lx, hh, lz, ID.calcite); for (let q = 1; q <= tall; q++) putL(lx, hh + q, lz, ID.amethyst_block); if (tall > 0) putL(lx, hh + tall + 1, lz, ID.amethyst_cluster); } }
      const rocky = /windswept|peaks|taiga|slopes|badlands|grove/.test(b0.key), brk = b0.id === RB_.sp ? .3 : rocky ? .22 : .06;
      if (rnd() < brk) { const ox = 3 + (rnd() * 10 | 0), oz = 3 + (rnd() * 10 | 0), [oh, ob] = lc(ox, oz); if (oh > SEA + 1 && !OCEAN_IDS.has(ob.id)) { const r = 1.6 + rnd() * 1.8, mats = ob.key.includes('badlands') ? [ID.terracotta_orange, ID.terracotta, ID.terracotta_red] : ob.snow ? [ID.stone, ID.packed_ice, ID.andesite] : [ID.stone, ID.andesite, ID.mossy_cobblestone, ID.cobblestone]; for (let dx = -3; dx <= 3; dx++)for (let dz = -3; dz <= 3; dz++)for (let dy = -1; dy <= 3; dy++) { const d = Math.hypot(dx, dz, dy * 1.3) + (rnd() - .5) * .7; if (d > r) continue; putL(ox + dx, oh + 1 + dy, oz + dz, mats[rnd() * mats.length | 0]); } } }
      /* vegetation: fallen logs, dead trees, bushes, mushroom clumps, clearing flowers */
      const tries = 2 + (rnd() * 3 | 0);
      for (let k = 0; k < tries; k++) {
        const lx = 2 + (rnd() * 12 | 0), lz = 2 + (rnd() * 12 | 0), [h, b] = lc(lx, lz); if (h <= SEA || h >= WH - 24 || OCEAN_IDS.has(b.id) || B[I(lx, h + 1, lz)] !== 0) continue;
        const top = B[I(lx, h, lz)]; if (!GROUND_SET.has(top) || top === ID.gravel || top === ID.sand && !b.key.includes('beach')) { if (!(top === ID.sand || top === ID.red_sand)) continue; }
        const forest = b.trees && b.td > .02, kind = b.key, sandy = top === ID.sand || top === ID.red_sand, wd = forest ? woodOf(b.trees[0][0]) : 'oak', wx = x0 + lx, wz = z0 + lz, fm = this.forestMod(wx, wz), r = rnd();
        if (sandy || kind.includes('savanna') || kind === 'desert' || kind.includes('badlands')) { if (r < .22) { const th = 3 + (rnd() * 4 | 0), lg = ID.log_acacia; for (let y = 1; y <= th; y++) putL(lx, h + y, lz, lg); const a = rnd() * 4 | 0, dx = [1, -1, 0, 0][a], dz = [0, 0, 1, -1][a]; putL(lx + dx, h + th - 1, lz + dz, lg, dx ? 1 : 2); putL(lx + dx * 2, h + th, lz + dz * 2, lg, dx ? 1 : 2); if (rnd() < .6) putL(lx - dx, h + th - 2, lz - dz, lg, dx ? 1 : 2); } else if (r < .5) { for (let q = 0; q < 5; q++) { const dx = (rnd() * 5 | 0) - 2, dz = (rnd() * 5 | 0) - 2; if (lx + dx > 0 && lx + dx < 15 && lz + dz > 0 && lz + dz < 15 && (sandy || B[I(lx + dx, c.hm[(lz + dz) * 16 + lx + dx], lz + dz)] !== ID.water) && B[I(lx + dx, c.hm[(lz + dz) * 16 + lx + dx] + 1, lz + dz)] === 0) putL(lx + dx, c.hm[(lz + dz) * 16 + lx + dx] + 1, lz + dz, ID.dead_bush); } } continue; }
        if (forest || kind === 'swamp' || kind === 'mangrove_swamp' || kind === 'glowfen' || kind.includes('jungle')) {
          const log = ID['log_' + wd];
          if (r < .3) { const ax = rnd() < .5, len = 3 + (rnd() * 3 | 0); let ok = true; for (let q = 0; q < len; q++) { const x = ax ? lx + q : lx, z = ax ? lz : lz + q; if (x > 14 || z > 14 || c.hm[z * 16 + x] !== h || B[I(x, h + 1, z)] !== 0) { ok = false; break; } } if (ok) { for (let q = 0; q < len; q++) { const x = ax ? lx + q : lx, z = ax ? lz : lz + q; putL(x, h + 1, z, log, ax ? 1 : 2); if (rnd() < .22) putL(x, h + 2, z, rnd() < .5 ? ID.red_mushroom : ID.brown_mushroom); else if (rnd() < .25) putL(x, h + 2, z, ID.moss_carpet); } } }
          else if (r < .55) { const lv = ID['leaves_' + wd] || ID.leaves_oak; putL(lx, h + 1, lz, log); for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [1, 1, 0], [0, 0, 0]]) { if (dy === 0 && dx === 0 && dz === 0) continue; const x = lx + dx, z = lz + dz; if (x < 0 || x > 15 || z < 0 || z > 15 || B[I(x, h + 1 + dy, z)] !== 0 || c.hm[z * 16 + x] > h + 1) continue; putL(x, h + 1 + dy, z, lv); } }
          else if (r < .7 && (kind.includes('dark') || kind.includes('taiga') || kind.includes('swamp') || kind === 'glowfen' || fm > 1.4)) { for (let q = 0; q < 6; q++) { const dx = (rnd() * 5 | 0) - 2, dz = (rnd() * 5 | 0) - 2, x = lx + dx, z = lz + dz; if (x < 0 || x > 15 || z < 0 || z > 15) continue; const hh = c.hm[z * 16 + x]; if (GROUND_SET.has(B[I(x, hh, z)]) && B[I(x, hh + 1, z)] === 0) putL(x, hh + 1, z, rnd() < .5 ? ID.red_mushroom : ID.brown_mushroom); } }
          else if (r < .88 && fm < .45) { const fl = [ID.dandelion, ID.poppy, ID.azure_bluet, ID.oxeye_daisy, ID.cornflower, ID.allium][rnd() * 6 | 0]; for (let q = 0; q < 9; q++) { const dx = (rnd() * 7 | 0) - 3, dz = (rnd() * 7 | 0) - 3, x = lx + dx, z = lz + dz; if (x < 0 || x > 15 || z < 0 || z > 15) continue; const hh = c.hm[z * 16 + x]; if ((B[I(x, hh, z)] === ID.grass) && B[I(x, hh + 1, z)] === 0) putL(x, hh + 1, z, rnd() < .75 ? fl : ID.tall_grass); } }
          else if (r < .95 && (kind === 'swamp' || kind === 'mangrove_swamp' || kind === 'glowfen')) { for (let q = 0; q < 4; q++) { const dx = (rnd() * 3 | 0) - 1, dz = (rnd() * 3 | 0) - 1, x = lx + dx, z = lz + dz; const hh = c.hm[z * 16 + x]; if (x > 0 && x < 15 && z > 0 && z < 15 && hh >= SEA && hh <= SEA + 1) { const hgt = 1 + (rnd() * 3 | 0); for (let y = 1; y <= hgt; y++) putL(x, hh + y, z, ID.sugar_cane); } } }
        }
      }
    }
    c.mod = false;
  },
});
