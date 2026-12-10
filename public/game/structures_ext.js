'use strict';
/* =====================================================================
   STRUCTURES EXTENSION (loaded after terrain_ext.js)
   - multi-chunk VILLAGES (genV>=2): plaza + well, crossing roads, bridges over water, 9 building designs,
     farms, watchtowers, lamp posts, biome architecture styles, small/medium/large sizes.
     The layout is a pure function of (seed, village cell) and every chunk draws only its own slice.
   - exploration structures: abandoned castles, ruined fortresses, watchtowers, hidden temples,
     underground bunkers, abandoned settlements, ancient monuments, mountain ruins, sunken ruins,
     and rare-biome sites (forge ruin, crystal shrine, glowfen sanctum). All carry loot/secrets.
   ===================================================================== */
const VSIZE = 11 * 16;
const stylePal = style => {
  const S = {
    plains: { log: 'log_oak', pl: 'planks_oak', slab: 'slab_oak', fence: 'fence_oak', door: 'door_oak', base: 'cobblestone', roof: 'slab_cobblestone', path: 'dirt_path', crop: ['wheat_crop', 'carrots', 'potatoes'] },
    desert: { log: 'sandstone', pl: 'sandstone', slab: 'slab_sandstone', fence: 'fence_acacia', door: 'door_acacia', base: 'sandstone', roof: 'slab_sandstone', path: 'sandstone', crop: ['wheat_crop', 'sugar_cane', 'carrots'] },
    savanna: { log: 'log_acacia', pl: 'planks_acacia', slab: 'slab_acacia', fence: 'fence_acacia', door: 'door_acacia', base: 'terracotta_orange', roof: 'slab_acacia', path: 'dirt_path', crop: ['carrots', 'wheat_crop', 'beetroots'] },
    snow: { log: 'log_spruce', pl: 'planks_spruce', slab: 'slab_spruce', fence: 'fence_spruce', door: 'door_spruce', base: 'stone_bricks', roof: 'slab_spruce', path: 'dirt_path', crop: ['potatoes', 'beetroots', 'carrots'] },
  }[style] || null;
  const o = {}; for (const k in S) o[k] = Array.isArray(S[k]) ? S[k].map(n => ID[n]) : ID[S[k]]; o.style = style; return o;
};
const VSTYLE = { plains: 'plains', sunflower_plains: 'plains', meadow: 'plains', forest: 'plains', flower_forest: 'plains', birch_forest: 'plains', amethyst_steppe: 'plains', desert: 'desert', savanna: 'savanna', savanna_plateau: 'savanna', snowy_plains: 'snow', taiga: 'snow', snowy_taiga: 'snow', ice_spikes: 'snow' };
const rectHit = (a, b, m = 0) => a.x < b.x + b.sx + m && b.x < a.x + a.sx + m && a.z < b.z + b.sz + m && b.z < a.z + a.sz + m;
Object.assign(World.prototype, {
  villageLayout(ax, az) { const cache = this._vl || (this._vl = new Map()), k = ax + ',' + az; if (cache.has(k)) return cache.get(k); let v = null; try { v = this.makeVillage(ax, az); } catch (e) { console.error('village', e); } if (cache.size > 200) cache.clear(); cache.set(k, v); return v; },
  makeVillage(ax, az) {
    const seed = this.seed; if (hash3(ax, 901, az, seed) > .5) return null;
    const px = ax * VSIZE + 44 + Math.floor(hash3(ax, 902, az, seed) * (VSIZE - 88)), pz = az * VSIZE + 44 + Math.floor(hash3(ax, 903, az, seed) * (VSIZE - 88)), col = this.column(px, pz);
    const style = VSTYLE[BI[col.bi].key]; if (!style || col.h < SEA + 2 || col.rf > .1) return null;
    const sr = hash3(ax, 904, az, seed), size = sr < .4 ? 'small' : sr < .8 ? 'medium' : 'large', R = { small: 26, medium: 36, large: 48 }[size];
    let mn = 1e9, mx = -1e9, wet = 0; for (let dx = -R * .7; dx <= R * .7; dx += 8)for (let dz = -R * .7; dz <= R * .7; dz += 8) { const h = this.column(px + Math.round(dx), pz + Math.round(dz)).h; mn = Math.min(mn, h); mx = Math.max(mx, h); if (h < SEA + 1) wet++; }
    if (mx - mn > 10 || wet > 6) return null;
    const rng = rng32(hash3(ax, 905, az, seed)), y0 = Math.floor(col.h), P = stylePal(style), v = { px, pz, y0, R, size, style, P, roads: [], builds: [], farms: [], towers: [], lamps: [], bb: { x: px - R - 6, z: pz - R - 6, sx: 2 * R + 12, sz: 2 * R + 12 } };
    v.roads.push({ x: px - R, z: pz - 2, sx: 2 * R + 1, sz: 5 }, { x: px - 2, z: pz - R, sx: 5, sz: 2 * R + 1 });
    const plaza = { x: px - 8, z: pz - 8, sx: 17, sz: 17 }; v.plaza = plaza;
    const special = { small: ['library'], medium: ['library', 'smithy', 'butcher', 'farmhouse'], large: ['library', 'smithy', 'butcher', 'church', 'fletcher', 'farmhouse', 'library'] }[size], queue = special.slice();
    const flatOK = (x, z, sx, sz) => { let a = 1e9, b = -1e9; for (const [qx, qz] of [[x, z], [x + sx - 1, z], [x, z + sz - 1], [x + sx - 1, z + sz - 1], [x + (sx >> 1), z + (sz >> 1)]]) { const h = this.column(qx, qz).h; a = Math.min(a, h); b = Math.max(b, h); if (h < SEA + 1) return -1; } return b - a <= 4 ? Math.floor((a + b) / 2) : -1; };
    const tryAdd = (type, x, z, sx, sz, rot, w, d) => { const r = { x, z, sx, sz }; if (rectHit(r, plaza, 0) || Math.hypot(x + sx / 2 - px, z + sz / 2 - pz) > R) return false; for (const b of v.builds) if (rectHit(r, b, 2)) return false; const y = flatOK(x, z, sx, sz); if (y < 0 || Math.abs(y - y0) > 6) return false; v.builds.push({ type, x, z, sx, sz, rot, w, d, y }); return true; };
    for (const axis of [0, 1]) for (const side of [-1, 1]) for (const dir of [-1, 1]) for (let t = 11; t < R - 6; t += 8 + (rng() * 3 | 0)) {
      const type = queue.length ? queue.shift() : (rng() < .12 ? 'fletcher' : 'house'), w = 5 + (rng() * 3 | 0), d = 5 + (rng() * 2 | 0); let ok;
      if (axis === 0) { const x = px + dir * t - (w >> 1), z = side < 0 ? pz - 3 - d : pz + 3; ok = tryAdd(type, x, z, w, d, side < 0 ? 1 : 0, w, d); } else { const z = pz + dir * t - (w >> 1), x = side < 0 ? px - 3 - d : px + 3; ok = tryAdd(type, x, z, d, w, side < 0 ? 3 : 2, w, d); }
      if (!ok && type !== 'house') queue.unshift(type);
    }
    const nf = { small: 1, medium: 2, large: 4 }[size];
    for (let k = 0, tries = 0; k < nf && tries < 40; tries++) { const sx = (rng() < .5 ? -1 : 1), sz = (rng() < .5 ? -1 : 1), x = px + sx * (12 + (rng() * (R - 24) | 0)) - 4, z = pz + sz * (12 + (rng() * 14 | 0)) - 3, f = { x: x, z: z, sx: 9, sz: 7 }; if (rectHit(f, plaza, 1) || Math.hypot(x + 4 - px, z + 3 - pz) > R + 4) continue; let bad = false; for (const b of v.builds) if (rectHit(f, b, 2)) bad = true; for (const o of v.farms) if (rectHit(f, o, 2)) bad = true; for (const r of v.roads) if (rectHit(f, r, 0)) bad = true; if (bad) continue; const y = flatOK(x, z, 9, 7); if (y < 0 || Math.abs(y - y0) > 5) continue; v.farms.push({ x, z, sx: 9, sz: 7, y, crop: P.crop[k % P.crop.length] }); k++; }
    const nt = { small: 0, medium: 1, large: 2 }[size];
    for (let k = 0, tries = 0; k < nt && tries < 20; tries++) { const sx = rng() < .5 ? -1 : 1, sz = rng() < .5 ? -1 : 1, x = px + sx * (R - 8) - 2, z = pz + sz * (R - 14) - 2, r = { x, z, sx: 5, sz: 5 }; let bad = false; for (const b of v.builds.concat(v.farms)) if (rectHit(r, b, 2)) bad = true; if (bad) continue; const y = flatOK(x, z, 5, 5); if (y < 0) continue; v.towers.push({ x, z, y }); k++; }
    for (let t = -R + 4; t <= R - 4; t += 9) { if (Math.abs(t) > 9) { v.lamps.push([px + t, pz - 3], [px + t, pz + 3], [px - 3, pz + t], [px + 3, pz + t]); } }
    v.lamps = v.lamps.filter(([x, z]) => !v.builds.some(b => x >= b.x - 1 && x < b.x + b.sx + 1 && z >= b.z - 1 && z < b.z + b.sz + 1) && !v.farms.some(b => rectHit({ x, z, sx: 1, sz: 1 }, b, 1)));
    return v;
  },
  /* draw the slice of every nearby village that intersects this chunk; returns true if something was drawn */
  villageChunk(c, X) {
    const { putL, rnd, I } = X, x0 = c.cx * 16, z0 = c.cz * 16, B = c.blocks; let drew = false;
    const vs = []; for (let ax = Math.floor((x0 - 70) / VSIZE); ax <= Math.floor((x0 + 86) / VSIZE); ax++)for (let az = Math.floor((z0 - 70) / VSIZE); az <= Math.floor((z0 + 86) / VSIZE); az++) { const v = this.villageLayout(ax, az); if (v && rectHit({ x: x0, z: z0, sx: 16, sz: 16 }, v.bb)) vs.push(v); }
    if (!vs.length) return false;
    const gp = (wx, y, wz, id, m = 0) => putL(wx - x0, y, wz - z0, id, m), inC = (wx, wz) => wx >= x0 && wx < x0 + 16 && wz >= z0 && wz < z0 + 16, inRect = (r, wx, wz) => wx >= r.x && wx < r.x + r.sx && wz >= r.z && wz < r.z + r.sz;
    const topY = (wx, wz) => c.hm[(wz - z0) * 16 + wx - x0];
    const loot = (wx, y, wz, kind, n, m = 0) => { if (!inC(wx, wz)) return; gp(wx, y, wz, ID.chest, m); const t = c.tiles.get(I(wx - x0, y, wz - z0)); if (t) t.items = genLoot(rnd, kind, n); };
    const prep = (wx, wz, y, clearH, fnd) => { if (!inC(wx, wz)) return; const lx = wx - x0, lz = wz - z0; for (let yy = y - 1; yy >= y - 10 && yy > 2; yy--) { const i = I(lx, yy, lz); if (OPQ[B[i]]) break; putL(lx, yy, lz, fnd); } for (let yy = y; yy <= y + clearH; yy++) if (B[I(lx, yy, lz)] !== 0) putL(lx, yy, lz, 0); };
    for (const v of vs) {
      const P = v.P; drew = true;
      /* roads + bridges + plaza */
      for (let lz = 0; lz < 16; lz++)for (let lx = 0; lx < 16; lx++) {
        const wx = x0 + lx, wz = z0 + lz; let road = false; for (const r of v.roads) if (inRect(r, wx, wz) && Math.hypot(wx - v.px, wz - v.pz) <= v.R) road = true;
        const plaza = inRect(v.plaza, wx, wz) && Math.hypot(wx - v.px, wz - v.pz) <= 8.5; if (!road && !plaza) continue;
        let h = c.hm[lz * 16 + lx]; if (h >= WH - 12) continue;
        if (h < SEA) { // bridge: deck on the water surface + rails
          const y = SEA + 1; gp(wx, y, wz, P.pl); for (let q = 1; q <= 3; q++) gp(wx, y + q, wz, 0);
          const edge = v.roads.some(r => (r.sz === 5 && (wz === r.z || wz === r.z + 4) && inRect(r, wx, wz)) || (r.sx === 5 && (wx === r.x || wx === r.x + 4) && inRect(r, wx, wz)));
          if (edge) { gp(wx, y + 1, wz, P.fence); if (((wx + wz) & 3) === 0) gp(wx, y + 2, wz, ID.lantern); }
          if (((wx + wz) & 3) === 0) for (let q = y - 1; q > h && q > 2; q--) { gp(wx, q, wz, P.log); } continue;
        }
        const top = B[I(lx, h, lz)]; if (top === WATER || top === LAVA) continue;
        const rr = rnd(); gp(wx, h, wz, plaza ? (rr < .5 ? ID.stone_bricks : rr < .8 ? ID.cobblestone : ID.mossy_cobblestone) : (rr < .1 ? ID.gravel : rr < .16 ? ID.coarse_dirt : P.path));
        for (let q = 1; q <= 3; q++) if (B[I(lx, h + q, lz)] !== 0) gp(wx, h + q, wz, 0);
      }
      /* well + gathering area */
      for (let dx = -2; dx <= 2; dx++)for (let dz = -2; dz <= 2; dz++) { const wx = v.px + dx, wz = v.pz + dz; if (!inC(wx, wz)) continue; const h = topY(wx, wz), y = h + 1; if (Math.max(Math.abs(dx), Math.abs(dz)) === 2) { gp(wx, y, wz, ID.cobblestone); if (Math.abs(dx) === 2 && Math.abs(dz) === 2) { for (let q = 1; q <= 3; q++) gp(wx, y + q, wz, P.fence); } } else if (Math.max(Math.abs(dx), Math.abs(dz)) === 1) { gp(wx, y - 1, wz, ID.cobblestone); gp(wx, y, wz, WATER, 0); gp(wx, y - 2, wz, WATER, 0); } else { gp(wx, y - 1, wz, ID.cobblestone); gp(wx, y, wz, WATER, 0); gp(wx, y - 2, wz, WATER, 0); } if (Math.abs(dx) === 2 && Math.abs(dz) === 2) gp(wx, y + 4, wz, ID.lantern); }
      for (let dx = -2; dx <= 2; dx++)for (let dz = -2; dz <= 2; dz++) { const wx = v.px + dx, wz = v.pz + dz; if (inC(wx, wz)) gp(wx, topY(wx, wz) + 5, wz, P.slab); }
      for (const [dx, dz, id] of [[5, 0, ID.campfire], [-5, 0, ID.barrel], [0, 5, ID.hay_block], [0, -5, ID.crafting_table], [5, 5, P.slab], [-5, -5, P.slab], [5, -5, P.slab], [-5, 5, P.slab], [4, 4, ID.lantern]]) { const wx = v.px + dx, wz = v.pz + dz; if (inC(wx, wz)) { const y = topY(wx, wz) + 1; if (id === ID.lantern) gp(wx, y + 1, wz, ID.fence_oak), gp(wx, y + 2, wz, ID.lantern); else gp(wx, y, wz, id); } }
      for (const [wx, wz] of v.lamps) if (inC(wx, wz)) { const h = topY(wx, wz); if (h < SEA) continue; gp(wx, h + 1, wz, P.fence); gp(wx, h + 2, wz, P.fence); gp(wx, h + 3, wz, ID.lantern); }
      /* buildings */
      for (const b of v.builds) {
        if (!rectHit({ x: x0, z: z0, sx: 16, sz: 16 }, b)) continue;
        for (let wz = b.z - 1; wz <= b.z + b.sz; wz++)for (let wx = b.x - 1; wx <= b.x + b.sx; wx++) prep(wx, wz, b.y, 9, P.base);
        const rot = b.rot, w = b.w, d = b.d, y = b.y;
        const pt = (u, vv) => rot === 0 ? [b.x + u, b.z + vv] : rot === 1 ? [b.x + u, b.z + d - 1 - vv] : rot === 2 ? [b.x + vv, b.z + u] : [b.x + d - 1 - vv, b.z + u];
        const put = (u, yy, vv, id, m = 0) => { const [wx, wz] = pt(u, vv); gp(wx, yy, wz, id, m); };
        const chest = (u, yy, vv, kind, n, m = 0) => { const [wx, wz] = pt(u, vv); loot(wx, yy, wz, kind, n, m); };
        const tall = b.type === 'church' ? 6 : 3, wide = b.type === 'church' ? 3 : 0;
        for (let vv = 0; vv < d; vv++)for (let u = 0; u < w; u++) {
          const edge = u === 0 || u === w - 1 || vv === 0 || vv === d - 1, corner = (u === 0 || u === w - 1) && (vv === 0 || vv === d - 1);
          put(u, y, vv, P.pl); for (let q = 1; q <= tall; q++) { let id = 0; if (edge) id = corner ? P.log : (q === 2 && !(vv === 0 && u === (w >> 1)) && ((u + vv) % 2 === 1) ? ID.glass_pane : (q <= 1 && (u + vv) % 3 === 0 ? P.base : P.pl)); put(u, y + q, vv, id); }
          put(u, y + tall + 1, vv, edge ? P.log : P.pl); if (u > 0 && u < w - 1 && vv > 0 && vv < d - 1) put(u, y + tall + 2, vv, P.slab); else put(u, y + tall + 1, vv, P.pl);
          if (u > 1 && u < w - 2 && vv > 1 && vv < d - 2) put(u, y + tall + 3, vv, P.slab);
        }
        const du = w >> 1; put(du, y + 1, 0, 0); put(du, y + 2, 0, 0); if (rot < 2) { const dm = rot === 0 ? 1 : 0; put(du, y + 1, 0, P.door, dm); put(du, y + 2, 0, P.door, dm | 8); } put(du - 1, y + 3, -1, ID.lantern); const [fx, fz] = pt(du, -1); gp(fx, y, fz, P.path === ID.sandstone ? ID.sandstone : ID.dirt_path);
        put(1, y + 3, 1, ID.lantern); const cu = Math.floor(w / 2); const [cx_, cz_] = pt(cu, Math.floor(d / 2));
        switch (b.type) {
          case 'library': for (let u = 1; u < w - 1; u++) { put(u, y + 1, d - 2, ID.bookshelf); put(u, y + 2, d - 2, ID.bookshelf); } put(1, y + 1, 2, ID.lectern, 0); put(w - 2, y + 1, 2, ID.crafting_table); chest(w - 2, y + 1, 3, 'ruins', 5, 0); break;
          case 'smithy': put(1, y + 1, d - 2, ID.furnace, 0); put(2, y + 1, d - 2, ID.blast_furnace, 0); put(3, y + 1, d - 2, ID.smithing_table); put(w - 2, y + 1, d - 2, ID.anvil, 0); put(w - 2, y + 1, 2, ID.barrel); chest(1, y + 1, 2, 'village', 6, 0); if (w > 5) put(w - 2, y + 1, d - 3, ID.lantern); break;
          case 'butcher': put(1, y + 1, d - 2, ID.smoker, 0); put(2, y + 1, d - 2, ID.barrel); put(3, y + 1, d - 2, ID.hay_block); put(w - 2, y + 1, d - 2, ID.crafting_table); chest(1, y + 1, 2, 'village', 5, 0); break;
          case 'farmhouse': put(1, y + 1, d - 2, ID.composter); put(2, y + 1, d - 2, ID.barrel); put(w - 2, y + 1, d - 2, ID.hay_block); chest(1, y + 1, 2, 'farm', 6, 0); put(w - 2, y + 1, 2, ID.bed, 0); break;
          case 'fletcher': put(1, y + 1, d - 2, ID.fletching_table); put(2, y + 1, d - 2, ID.barrel); chest(w - 2, y + 1, d - 2, 'watchtower', 5, 0); put(w - 2, y + 1, 2, ID.bed, 0); break;
          case 'church': for (let u = 1; u < w - 1; u++) put(u, y + 1, d - 2, u === cu ? ID.brewing_stand : ID.bookshelf); put(1, y + 1, 1, ID.cartography_table); chest(w - 2, y + 1, 2, 'village', 6, 0); for (let q = 1; q <= 3; q++) { put(1, y + q + 1, 2, P.fence); } put(1, y + 5, 2, ID.lantern); break;
          default: put(1, y + 1, d - 2, ID.bed, 0); put(2, y + 1, d - 2, ID.bed, 0); put(w - 2, y + 1, d - 2, ID.crafting_table); chest(w - 2, y + 1, 2, 'village', 4, 0); if (rnd() < .5) put(cu, y + 1, d - 3, ID.carpet_red);
        }
        if (inC(cx_, cz_) && b.type !== 'church') { c.spawns.push({ type: 'villager', x: cx_ + .5, y: y + 1, z: cz_ + .5 }); }
        else if (inC(cx_, cz_)) { c.spawns.push({ type: 'villager', x: cx_ + .5, y: y + 1, z: cz_ + .5 }, { type: 'villager', x: cx_ + 1.5, y: y + 1, z: cz_ + .5 }); }
      }
      /* farms */
      for (const f of v.farms) {
        if (!rectHit({ x: x0, z: z0, sx: 16, sz: 16 }, f)) continue;
        for (let wz = f.z - 1; wz <= f.z + f.sz; wz++)for (let wx = f.x - 1; wx <= f.x + f.sx; wx++) prep(wx, wz, f.y, 4, ID.dirt);
        const cane = f.crop === ID.sugar_cane;
        for (let dz = -1; dz <= f.sz; dz++)for (let dx = -1; dx <= f.sx; dx++) {
          const wx = f.x + dx, wz = f.z + dz, edge = dx < 0 || dz < 0 || dx >= f.sx || dz >= f.sz; if (!inC(wx, wz)) continue;
          if (edge) { gp(wx, f.y, wz, ID.dirt); if ((dx === -1 || dx === f.sx) && (dz === -1 || dz === f.sz)) { gp(wx, f.y + 1, wz, P.fence); gp(wx, f.y + 2, wz, ID.torch, 0); } else if ((dx + dz) % 3 !== 0) gp(wx, f.y + 1, wz, P.fence); continue; }
          if (dz === 3) { gp(wx, f.y, wz, WATER, 0); continue; }
          if (cane) { gp(wx, f.y, wz, ID.sand); if (dz === 2 || dz === 4) { const hh = 1 + (rnd() * 3 | 0); for (let q = 1; q <= hh; q++) gp(wx, f.y + q, wz, ID.sugar_cane); } continue; }
          gp(wx, f.y, wz, ID.farmland, 1); gp(wx, f.y + 1, wz, f.crop, 4 + (rnd() * 4 | 0));
        }
        const sx = f.x + 4, sz = f.z - 1; if (inC(sx, sz)) { gp(sx, f.y + 1, sz, P.fence); gp(sx, f.y + 2, sz, ID.hay_block); gp(sx, f.y + 3, sz, ID.pumpkin); }
      }
      /* watchtowers (defence + lookout) */
      for (const t of v.towers) {
        if (!rectHit({ x: x0, z: z0, sx: 16, sz: 16 }, { x: t.x, z: t.z, sx: 5, sz: 5 })) continue;
        for (let wz = t.z - 1; wz <= t.z + 5; wz++)for (let wx = t.x - 1; wx <= t.x + 5; wx++) prep(wx, wz, t.y, 18, ID.cobblestone);
        for (let dz = 0; dz < 5; dz++)for (let dx = 0; dx < 5; dx++) { const wx = t.x + dx, wz = t.z + dz, edge = dx === 0 || dx === 4 || dz === 0 || dz === 4, corner = (dx === 0 || dx === 4) && (dz === 0 || dz === 4); gp(wx, t.y, wz, ID.cobblestone); for (let q = 1; q <= 12; q++) gp(wx, t.y + q, wz, edge ? (corner ? P.log : (q % 4 === 3 && (dx + dz) % 2 ? ID.glass_pane : ID.stone_bricks)) : 0); gp(wx, t.y + 6, wz, edge ? P.log : P.pl); gp(wx, t.y + 13, wz, P.pl); if (edge && !corner) gp(wx, t.y + 14, wz, P.fence); if (corner) { gp(wx, t.y + 14, wz, P.fence); gp(wx, t.y + 15, wz, ID.lantern); } }
        for (let q = 1; q <= 12; q++) gp(t.x + 1, t.y + q, t.z + 1, ID.ladder, 4); gp(t.x + 1, t.y + 6, t.z + 1, 0); gp(t.x + 2, t.y + 1, t.z, 0); gp(t.x + 2, t.y + 2, t.z, 0); gp(t.x + 2, t.y + 13, t.z + 2, 0, 0); gp(t.x + 1, t.y + 13, t.z + 1, 0);
        loot(t.x + 3, t.y + 14, t.z + 3, 'watchtower', 5, 0); if (inC(t.x + 2, t.z + 2)) c.spawns.push({ type: 'iron_golem', x: t.x + 2.5, y: t.y + 1, z: t.z - 1.5 });
      }
    }
    return drew;
  },
});
/* ------------------------------------------------------------------ exploration structures */
const _structuresBase = World.prototype.structures;
World.prototype.structures = function (c, X) {
  if (this.genV >= 2) { if (this.villageChunk(c, X)) return true; }
  const r = _structuresBase.call(this, c, X); if (r || this.genV < 2) return r;
  return this.exploreStructures(c, X);
};
Object.assign(World.prototype, {
  exploreStructures(c, X) {
    const { RH, RB, rnd, putL, fill, I, ck, ch, flat } = X, seed = this.seed, cx = c.cx, cz = c.cz, x0 = cx * 16, z0 = cz * 16, bio = BI[RB[X.ctr]], B = c.blocks;
    const loot = (x, y, z, kind, n, m = 0) => { putL(x, y, z, ID.chest, m); const t = c.tiles.get(I(x, y, z)); if (t) t.items = genLoot(rnd, kind, n); };
    const sp = (type, x, y, z) => c.spawns.push({ type, x: x0 + x + .5, y, z: z0 + z + .5 });
    const dry = ch > SEA + 1 && !bio.cave && !bio.key.includes('ocean'), land = dry && flat < 6, h0 = ch, key = bio.key;
    const MS = () => rnd() < .35 ? ID.mossy_stone_bricks : rnd() < .2 ? ID.cracked_stone_bricks : ID.stone_bricks;
    const pad = (xa, za, xb, zb, y, top, hh) => { for (let z = za; z <= zb; z++)for (let x = xa; x <= xb; x++) { for (let q = y + 1; q <= y + hh; q++) putL(x, q, z, 0); putL(x, y, z, top); for (let q = y - 5; q < y; q++) if (!OPQ[B[I(x, q, z)]]) putL(x, q, z, ID.cobblestone); } };
    const cobweb = n => { for (let k = 0; k < n; k++) { const x = 2 + (rnd() * 12 | 0), z = 2 + (rnd() * 12 | 0), y = h0 + 2 + (rnd() * 4 | 0); if (B[I(x, y, z)] === 0) putL(x, y, z, ID.cobweb); } };
    /* abandoned castle / ruined fortress */
    if (land && cand(cx, cz, 14, 111, seed) && hash3(cx, 112, cz, seed) < .6 && !key.includes('peaks')) {
      const ruin = rnd() < .5, y = h0;
      pad(0, 0, 15, 15, y, ID.stone_bricks, 20);
      const wall = (xa, za, xb, zb, ya, yb) => { for (let q = ya; q <= yb; q++)for (let x = xa; x <= xb; x++)for (let z = za; z <= zb; z++) if ((x === xa || x === xb || z === za || z === zb) && !(ruin && q > ya + 1 && rnd() < .22 + (q - ya) * .05)) putL(x, q, z, MS()); };
      wall(1, 1, 14, 14, y + 1, y + 6); for (let x = 1; x <= 14; x += 2) { putL(x, y + 7, 1, MS()); putL(x, y + 7, 14, MS()); putL(1, y + 7, x, MS()); putL(14, y + 7, x, MS()); }
      for (const [tx, tz] of [[0, 0], [13, 0], [0, 13], [13, 13]]) { for (let q = 1; q <= 10; q++)for (let dx = 0; dx < 3; dx++)for (let dz = 0; dz < 3; dz++) if ((dx !== 1 || dz !== 1) && !(ruin && q > 6 && rnd() < .4)) putL(tx + dx, y + q, tz + dz, q === 6 && dx === 1 ? ID.glass_pane : MS()); else if (dx === 1 && dz === 1) putL(tx + dx, y + q, tz + dz, 0); if (!ruin || rnd() < .5) { for (let dx = 0; dx < 3; dx++)for (let dz = 0; dz < 3; dz++) putL(tx + dx, y + 11, tz + dz, ID.stone_bricks); } putL(tx + 1, y + 5, tz + 1, ID.torch, 0); }
      fill(7, y + 1, 1, 8, y + 4, 1, 0); fill(7, y + 1, 14, 8, y + 4, 14, 0); for (const xx of [6, 9]) for (let q = 1; q <= 5; q++) { putL(xx, y + q, 1, ID.cobblestone_wall || ID.cobblestone); }
      fill(5, y + 1, 5, 10, y + 7, 10, 0); for (let q = 1; q <= 7; q++)for (let k = 5; k <= 10; k++) for (const [ex, ez] of [[k, 5], [k, 10], [5, k], [10, k]]) if (!(ruin && q > 4 && rnd() < .3) && !(q <= 2 && k >= 7 && k <= 8 && (ez === 5))) putL(ex, y + q, ez, MS());
      fill(5, y + 8, 5, 10, y + 8, 10, ID.stone_bricks); fill(6, y + 9, 6, 9, y + 9, 9, ID.slab_stone_bricks);
      putL(6, y + 1, 9, ID.torch, 0); putL(9, y + 1, 9, ID.torch, 0); loot(6, y + 1, 7, 'castle', 7, 0); loot(9, y + 1, 7, 'castle', 6, 2); if (rnd() < .6) loot(8, y + 1, 9, 'treasure', 5, 1); putL(7, y + 1, 7, ID.bookshelf); putL(8, y + 1, 7, ID.bookshelf);
      putL(3, y + 1, 7, ID.well_dummy || ID.cobblestone); putL(12, y + 1, 12, ID.barrel); putL(3, y + 1, 12, ID.anvil, 0);
      const mod = x => x; cobweb(10); for (const [x, z] of [[3, 3], [12, 3], [3, 12], [12, 12]]) if (rnd() < .5) { putL(mod(x), y + 1, z, ID.spawner); const t = c.tiles.get(I(x, y + 1, z)); if (t) t.mob = ['skeleton', 'zombie', 'spider'][rnd() * 3 | 0]; }
      for (let k = 0; k < 3; k++) sp(ruin ? 'skeleton' : 'zombie', 4 + k * 4, y + 1, 12);
      return true;
    }
    /* abandoned watchtower */
    if (land && cand(cx, cz, 7, 121, seed) && hash3(cx, 122, cz, seed) < .5) {
      const y = h0; pad(5, 5, 10, 10, y, ID.cobblestone, 22);
      for (let q = 1; q <= 14; q++)for (let dx = 0; dx < 4; dx++)for (let dz = 0; dz < 4; dz++) { const edge = dx === 0 || dx === 3 || dz === 0 || dz === 3; if (edge && !(q > 8 && rnd() < (q - 8) * .09)) putL(6 + dx, y + q, 6 + dz, (q % 5 === 3 && dx % 3 && dz % 3 === 0) ? ID.glass_pane : MS()); else if (!edge) putL(6 + dx, y + q, 6 + dz, 0); }
      for (let q = 1; q <= 13; q++) putL(7, y + q, 7, ID.ladder, 4); putL(7, y + 1, 6, 0); putL(7, y + 2, 6, 0); fill(6, y + 15, 6, 9, y + 15, 9, ID.planks_oak); putL(8, y + 14, 8, ID.chest); putL(8, y + 14, 8, ID.chest, 2); loot(8, y + 14, 8, 'watchtower', 6, 2); cobweb(5); sp('skeleton', 7, y + 14, 8); return true;
    }
    /* hidden temple (buried chamber with an arrow trap, surface marker is a lone idol) */
    if (land && h0 > 40 && cand(cx, cz, 9, 131, seed) && hash3(cx, 132, cz, seed) < .5) {
      const dy = h0 - 14; fill(3, dy, 3, 12, dy + 5, 12, ID.chiseled_stone_bricks); fill(4, dy + 1, 4, 11, dy + 4, 11, 0); for (const [x, z] of [[5, 5], [10, 5], [5, 10], [10, 10]]) fill(x, dy + 1, z, x, dy + 4, z, ID.stone_bricks);
      for (let k = 0; k < 20; k++) putL(4 + (rnd() * 8 | 0), dy, 4 + (rnd() * 8 | 0), ID.mossy_stone_bricks);
      fill(8, dy + 1, 3, 8, dy + 2, 3, 0); putL(8, dy + 1, 2, 0); fill(8, dy + 1, 4, 8, dy + 1, 5, 0);
      const shaft = (x, z) => { for (let q = dy + 1; q <= h0; q++) { putL(x, q, z, 0); putL(x + 1, q, z, ID.stone_bricks); putL(x - 1, q, z, ID.stone_bricks); putL(x, q, z + 1, ID.stone_bricks); putL(x, q, z - 1, ID.stone_bricks); } for (let q = dy + 1; q <= h0; q++) putL(x, q, z, ID.ladder, 0); };
      shaft(8, 8); putL(8, dy + 1, 7, 0);
      putL(6, dy + 1, 4, ID.wood_pressure_plate); putL(3, dy + 2, 5, ID.dispenser, 0); const dt = c.tiles.get(I(3, dy + 2, 5)); if (dt && Array.isArray(dt.items)) dt.items[0] = mkStack(ID.arrow, 24);
      loot(11, dy + 1, 11, 'treasure', 8, 2); loot(4, dy + 1, 11, 'castle', 6, 0); putL(7, dy + 1, 11, ID.amethyst_block); putL(8, dy + 1, 11, ID.amethyst_cluster); sp('skeleton', 8, dy + 1, 6);
      putL(8, h0 + 1, 8, ID.mossy_stone_bricks); putL(8, h0 + 2, 8, ID.chiseled_stone_bricks); putL(8, h0 + 3, 8, ID.mossy_stone_bricks); return true;
    }
    /* underground bunker */
    if (dry && h0 > 36 && cand(cx, cz, 9, 141, seed) && hash3(cx, 142, cz, seed) < .5) {
      const dy = 16 + (hash3(cx, 143, cz, seed) * 12 | 0); fill(1, dy, 1, 14, dy + 5, 14, ID.stone_bricks); fill(2, dy + 1, 2, 13, dy + 4, 13, 0);
      for (const xx of [6, 9]) { fill(xx, dy + 1, 2, xx, dy + 4, 13, ID.stone_bricks); fill(xx, dy + 1, 7, xx, dy + 2, 8, 0); }
      fill(3, dy + 4, 3, 12, dy + 4, 12, ID.redstone_lamp_on); fill(2, dy + 4, 2, 13, dy + 4, 2, ID.stone_bricks);
      for (let x = 2; x <= 13; x++)for (let z = 2; z <= 13; z++) if ((x + z) % 4 === 0 && B[I(x, dy + 4, z)] !== 0) putL(x, dy + 4, z, ID.redstone_lamp_on);
      fill(2, dy, 2, 13, dy, 13, ID.polished_andesite); loot(3, dy + 1, 3, 'bunker', 7, 0); loot(12, dy + 1, 3, 'bunker', 6, 2); loot(3, dy + 1, 12, 'bunker', 6, 0); putL(7, dy + 1, 12, ID.blast_furnace, 0); putL(8, dy + 1, 12, ID.anvil, 0); putL(11, dy + 1, 7, ID.iron_bars); putL(11, dy + 2, 7, ID.iron_bars); putL(12, dy + 1, 12, ID.observer, 0);
      for (let q = dy + 1; q <= h0; q++) { putL(7, q, 7, 0); putL(8, q, 7, ID.cobblestone_wall || ID.cobblestone); putL(7, q, 6, ID.stone_bricks); putL(6, q, 7, ID.stone_bricks); putL(7, q, 8, ID.stone_bricks); putL(7, q, 7, ID.ladder, 0); putL(8, q, 7, ID.stone_bricks); }
      putL(7, h0 + 1, 7, 0); for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) putL(7 + dx + 0, h0 + 1, 7 + dz, ID.cobblestone_wall || ID.cobblestone); sp('zombie', 4, dy + 1, 8); sp('skeleton', 11, dy + 1, 10); sp('creeper', 7, dy + 1, 4); return true;
    }
    /* abandoned settlement: roofless huts, dead fields, cobwebs */
    if (land && !key.includes('desert') && cand(cx, cz, 6, 151, seed) && hash3(cx, 152, cz, seed) < .4) {
      const y = h0, snowy = bio.snow, lg = snowy ? ID.log_spruce : ID.log_oak, pl = snowy ? ID.planks_spruce : ID.planks_oak;
      for (const [hx, hz] of [[1, 1], [9, 2], [3, 9], [10, 10]]) { if (rnd() < .2) continue; const w = 4 + (rnd() * 2 | 0), d = 4 + (rnd() * 2 | 0); for (let dx = 0; dx < w; dx++)for (let dz = 0; dz < d; dz++) { putL(hx + dx, y, hz + dz, rnd() < .4 ? ID.coarse_dirt : ID.cobblestone); for (let q = 1; q <= 3; q++) putL(hx + dx, y + q, hz + dz, 0); const e = dx === 0 || dz === 0 || dx === w - 1 || dz === d - 1, cor = (dx === 0 || dx === w - 1) && (dz === 0 || dz === d - 1); if (e) for (let q = 1; q <= 3; q++) { if (rnd() < .3 + q * .12) continue; putL(hx + dx, y + q, hz + dz, cor ? lg : (rnd() < .3 ? ID.mossy_cobblestone : pl)); } } if (rnd() < .5) putL(hx + 1, y + 1, hz + 1, ID.cobweb); }
      loot(2, y + 1, 2, 'ruins', 5, 0); for (let k = 0; k < 8; k++) { const x = 1 + (rnd() * 14 | 0), z = 1 + (rnd() * 14 | 0); if (B[I(x, y + 1, z)] === 0) putL(x, y + 1, z, ID.dead_bush); } for (let x = 6; x < 9; x++) for (let z = 6; z < 9; z++) { putL(x, y, z, ID.farmland, 0); if (rnd() < .5) putL(x, y + 1, z, ID.dead_bush); } sp(rnd() < .5 ? 'zombie' : 'skeleton', 8, y + 1, 8); sp('zombie_villager', 5, y + 1, 5); return true;
    }
    /* ancient monument: stepped obelisk with a sealed crypt */
    if (land && !key.includes('desert') && cand(cx, cz, 12, 161, seed) && hash3(cx, 162, cz, seed) < .5) {
      const y = h0; pad(0, 0, 15, 15, y, ID.polished_andesite, 24);
      for (let t = 0; t < 4; t++) { const a = 1 + t * 2, b = 14 - t * 2; for (let x = a; x <= b; x++)for (let z = a; z <= b; z++) { putL(x, y + 1 + t, z, t === 3 ? ID.chiseled_stone_bricks : ((x + z) % 5 === 0 ? ID.mossy_stone_bricks : ID.stone_bricks)); } }
      for (let q = 5; q <= 12; q++) putL(7, y + q, 7, q === 12 ? ID.gold_block : ID.chiseled_stone_bricks), putL(8, y + q, 8, q === 12 ? ID.amethyst_block : ID.polished_diorite); putL(7, y + 13, 7, ID.amethyst_cluster);
      fill(5, y - 4, 5, 10, y - 1, 10, ID.stone_bricks); fill(6, y - 3, 6, 9, y - 2, 9, 0); loot(7, y - 3, 7, 'monument', 9, 2); loot(8, y - 3, 8, 'treasure', 7, 0); fill(7, y - 1, 5, 8, y + 1, 5, ID.cracked_stone_bricks); fill(7, y - 3, 5, 8, y - 2, 5, ID.cracked_stone_bricks); putL(5, y - 2, 7, ID.torch, 0); sp('skeleton', 6, y - 3, 8); sp('skeleton', 9, y - 3, 6); return true;
    }
    /* mountain ruins: broken arches around a hidden cache */
    if (dry && /peaks|windswept|slopes|grove|stony|spires|volcanic|jagged/.test(key) && cand(cx, cz, 6, 171, seed) && hash3(cx, 172, cz, seed) < .55 && flat < 12) {
      const y = h0; for (const [ax, az] of [[3, 3], [11, 3], [3, 11], [11, 11], [7, 7]]) { const hh = 3 + (rnd() * 5 | 0); for (let q = 1; q <= hh; q++) putL(ax, y + q, az, MS()); if (rnd() < .5) { for (let k = 0; k < 4; k++) putL(ax + k, y + hh + 1, az, MS()); } }
      for (let k = 0; k < 30; k++) putL(2 + (rnd() * 12 | 0), y, 2 + (rnd() * 12 | 0), rnd() < .5 ? ID.mossy_stone_bricks : ID.cracked_stone_bricks); fill(7, y - 3, 8, 8, y - 1, 9, 0); fill(6, y - 4, 7, 9, y - 4, 10, ID.stone_bricks); loot(7, y - 3, 8, 'ruins', 7, 0); loot(8, y - 3, 9, 'treasure', 4, 2); putL(7, y, 8, ID.cracked_stone_bricks); putL(8, y, 8, ID.cracked_stone_bricks); putL(7, y, 9, ID.cracked_stone_bricks); putL(8, y, 9, ID.cracked_stone_bricks); putL(7, y - 1, 8, 0); putL(8, y - 1, 8, 0); sp('skeleton', 8, y + 1, 12); return true;
    }
    /* rare biome sites */
    if (dry && key === 'volcanic_highlands' && cand(cx, cz, 5, 181, seed) && hash3(cx, 182, cz, seed) < .6) {
      const y = h0; for (let x = 3; x <= 12; x++)for (let z = 3; z <= 12; z++) { const d = Math.hypot(x - 7.5, z - 7.5); if (d < 6) { for (let q = 1; q <= 5; q++) putL(x, y + q, z, 0); putL(x, y, z, d > 4.2 ? ID.obsidian : d > 3 ? ID.blackstone : ID.magma); if (d > 3.5 && d < 4.4 && rnd() < .6) putL(x, y + 1, z, ID.obsidian); if (d < 2.5) putL(x, y - 1, z, LAVA); } }
      for (let q = 1; q <= 4; q++) { putL(7, y + q, 7, ID.obsidian); putL(8, y + q, 8, ID.obsidian); } loot(7, y + 5, 7, 'nether', 7, 0); loot(8, y + 5, 8, 'treasure', 5, 0); sp('magma_cube', 4, y + 1, 4); sp('magma_cube', 11, y + 1, 11); return true;
    }
    if (dry && key === 'amethyst_steppe' && cand(cx, cz, 5, 191, seed) && hash3(cx, 192, cz, seed) < .6) {
      const y = h0; for (let x = 2; x <= 13; x++)for (let z = 2; z <= 13; z++) { const d = Math.hypot(x - 7.5, z - 7.5); if (d < 5.6 && d > 4.4) { putL(x, y, z, ID.calcite); if (rnd() < .6) for (let q = 1; q <= 2 + (rnd() * 3 | 0); q++) putL(x, y + q, z, ID.calcite); } else if (d <= 4.4) putL(x, y, z, ID.polished_diorite); }
      for (let q = 1; q <= 6; q++) { putL(7, y + q, 7, ID.amethyst_block); putL(8, y + q, 8, q < 4 ? ID.amethyst_block : 0); } putL(7, y + 7, 7, ID.amethyst_cluster); putL(8, y + 1, 7, ID.amethyst_cluster); loot(8, y + 1, 8, 'treasure', 6, 0); sp('llama', 5, y + 1, 5); return true;
    }
    if (dry && key === 'glowfen' && cand(cx, cz, 5, 201, seed) && hash3(cx, 202, cz, seed) < .6) {
      const fy = SEA + 3; for (const [x, z] of [[4, 4], [10, 4], [4, 10], [10, 10]]) for (let q = fy - 1; q > 2 && !OPQ[B[I(x, q, z)]]; q--) putL(x, q, z, ID.log_mangrove);
      fill(3, fy, 3, 11, fy, 11, ID.planks_mangrove); for (let q = 1; q <= 3; q++)for (let x = 3; x <= 11; x++)for (let z = 3; z <= 11; z++) if (x === 3 || x === 11 || z === 3 || z === 11) putL(x, fy + q, z, (q === 2 && (x + z) % 2 === 0) ? ID.glass_pane : ID.log_mangrove); else putL(x, fy + q, z, 0);
      fill(3, fy + 4, 3, 11, fy + 4, 11, ID.planks_mangrove); fill(4, fy + 5, 4, 10, fy + 5, 10, ID.slab_mangrove); putL(7, fy + 1, 3, 0); putL(7, fy + 2, 3, 0); putL(7, fy, 2, ID.planks_mangrove);
      putL(5, fy + 1, 9, ID.brewing_stand); putL(6, fy + 1, 9, ID.barrel); putL(9, fy + 1, 9, ID.shroomlight); putL(5, fy + 1, 5, ID.red_mushroom); putL(9, fy + 1, 5, ID.brown_mushroom); loot(9, fy + 1, 6, 'treasure', 5, 2); sp('witch', 7, fy + 1, 7); sp('slime', 5, fy + 1, 7); return true;
    }
    /* sunken ruins on the ocean floor */
    if (key.includes('ocean') && ch < SEA - 6 && ch > 8 && cand(cx, cz, 6, 211, seed) && hash3(cx, 212, cz, seed) < .55) {
      const y = ch; for (let k = 0; k < 4; k++) { const ax = 2 + (rnd() * 11 | 0), az = 2 + (rnd() * 11 | 0), hh = 2 + (rnd() * 5 | 0), len = 2 + (rnd() * 4 | 0), alongX = rnd() < .5; for (let q = 1; q <= hh; q++)for (let l = 0; l < len; l++) { const px = alongX ? ax + l : ax, pz = alongX ? az : az + l; if (px < 15 && pz < 15 && !(q > 1 && rnd() < .25)) putL(px, y + q, pz, rnd() < .35 ? ID.mossy_stone_bricks : ID.stone_bricks); } }
      for (let q = 1; q <= 5; q++) putL(8, y + q, 8, q === 5 ? ID.chiseled_stone_bricks : ID.stone_bricks); loot(9, y + 1, 9, rnd() < .4 ? 'monument' : 'ruins', 6, 0); putL(7, y + 1, 7, ID.sea_lantern); if (rnd() < .5) loot(4, y + 1, 11, 'treasure', 4, 2); sp(rnd() < .4 ? 'drowned' : 'guardian', 8, y + 3, 8); return true;
    }
    return false;
  },
});
