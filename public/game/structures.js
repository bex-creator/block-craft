'use strict';
/* =====================================================================
   STRUCTURES: spacing-grid placement (one candidate chunk per cell, deterministic from the seed),
   biome-dependent materials, terrain integration (flatten + foundations) and loot.
   Every builder stays inside its own chunk so there are never seams or half-generated buildings.
   ===================================================================== */
const cand = (cx, cz, S, salt, seed) => { const ax = Math.floor(cx / S), az = Math.floor(cz / S); return cx === ax * S + Math.floor(hash3(ax, salt, az, seed) * S) && cz === az * S + Math.floor(hash3(ax, salt + 1, az, seed + 1) * S); };
Object.assign(World.prototype, {
  structures(c, X) {
    const { RH, RB, rnd, putL, fill, I, ck, ch, flat, caveCols } = X, seed = this.seed, cx = c.cx, cz = c.cz, ctr = X.ctr, bio = BI[RB[ctr]];
    const loot = (x, y, z, kind, n, m = 0) => { putL(x, y, z, ID.chest, m); const t = c.tiles.get(I(x, y, z)); if (t) t.items = genLoot(rnd, kind, n); };
    const x0 = cx * 16, z0 = cz * 16, dry = ch > SEA + 1, land = dry && flat < 7 && !bio.cave;
    const pad = (xa, za, xb, zb, h0, top, sub, hh) => { for (let z = za; z <= zb; z++)for (let x = xa; x <= xb; x++) { for (let y = h0 + 1; y <= h0 + hh; y++)putL(x, y, z, 0); putL(x, h0, z, top); for (let y = h0 - 4; y < h0; y++)putL(x, y, z, sub); } };
    const sp = (type, x, y, z) => c.spawns.push({ type, x: x0 + x + .5, y, z: z0 + z + .5 });
    const snowy = bio.snow, desert = ck === 'desert' || ck.includes('badlands'), jungle = ck.includes('jungle'), h0 = ch;
    /* ---- abandoned camp (palette depends on the biome) ---- */
    if (land && cand(cx, cz, 4, 31, seed) && hash3(cx, 32, cz, seed) < .55 && !bio.key.includes('peaks') && ck !== 'mushroom_fields') {
      const pal = desert ? { w: ID.wool_orange, w2: ID.wool_red, log: ID.log_acacia, fn: ID.fence_acacia, base: ID.sand } : snowy ? { w: ID.wool_white, w2: ID.wool_light_blue, log: ID.log_spruce, fn: ID.fence_spruce, base: ID.snow_block } : jungle ? { w: ID.wool_lime, w2: ID.wool_green, log: ID.log_jungle, fn: ID.fence_jungle, base: ID.grass } : ck === 'taiga' || ck.includes('spruce') || ck.includes('pine') ? { w: ID.wool_gray, w2: ID.wool_light_gray, log: ID.log_spruce, fn: ID.fence_spruce, base: ID.podzol } : { w: ID.wool_red, w2: ID.wool_white, log: ID.log_oak, fn: ID.fence_oak, base: ID.grass };
      const y = h0 + 1; for (let z = 2; z <= 13; z++)for (let x = 2; x <= 13; x++) { for (let q = y; q <= y + 4; q++)putL(x, q, z, 0); if (rnd() < .6) putL(x, h0, z, ID.coarse_dirt); }
      for (let x = 3; x <= 7; x++) { putL(x, y, 4, x % 2 ? pal.w : pal.w2); putL(x, y, 8, x % 2 ? pal.w : pal.w2); putL(x, y + 1, 5, pal.w); putL(x, y + 1, 7, pal.w); putL(x, y + 2, 6, x % 2 ? pal.w : pal.w2); putL(x, y, 5, pal.w); putL(x, y, 7, pal.w); putL(x, y + 1, 6, 0); putL(x, y, 6, 0); putL(x, y - 1, 6, ID.carpet_red || ID.coarse_dirt); }
      putL(3, y, 6, 0); putL(3, y + 1, 6, 0); putL(7, y, 6, pal.w); putL(7, y + 1, 6, pal.w); putL(4, y, 6, ID.torch, 0); if (rnd() < .5) putL(6, y + 1, 6, ID.cobweb);
      putL(10, y, 6, ID.campfire); for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) putL(10 + dx, y, 6 + dz, pal.log, dx ? 1 : 2);
      putL(9, y, 10, ID.barrel); putL(11, y, 10, ID.hay_block); putL(5, y, 10, ID.crafting_table); loot(7, y, 10, 'camp', 6, 2);
      putL(12, y, 3, pal.fn); putL(12, y + 1, 3, pal.fn); putL(12, y + 2, 3, ID.lantern); if (rnd() < .6) loot(3, y, 11, 'camp', 4, 1);
      for (let k = 0; k < 5; k++) { const rx = 2 + (rnd() * 12 | 0), rz = 2 + (rnd() * 12 | 0); if (B0(c, I, rx, y, rz) === 0) putL(rx, y, rz, rnd() < .5 ? ID.cobweb : ID.poppy); }
      if (rnd() < .4) sp(snowy ? 'wolf' : 'cat', 9, y + 1, 8); return true;
    }
    /* ---- jungle temple ---- */
    if (land && jungle && cand(cx, cz, 6, 41, seed) && hash3(cx, 42, cz, seed) < .6) {
      pad(2, 2, 13, 13, h0, ID.mossy_cobblestone, ID.cobblestone, 14);
      const wall = (xa, za, xb, zb, ya, yb) => { for (let y = ya; y <= yb; y++)for (let x = xa; x <= xb; x++)for (let z = za; z <= zb; z++) if (x === xa || x === xb || z === za || z === zb) putL(x, y, z, rnd() < .4 ? ID.mossy_cobblestone : ID.cobblestone); };
      wall(2, 2, 13, 13, h0 + 1, h0 + 5); fill(3, h0 + 6, 3, 12, h0 + 6, 12, ID.cobblestone); wall(4, 4, 11, 11, h0 + 7, h0 + 10); fill(5, h0 + 11, 5, 10, h0 + 11, 10, ID.mossy_cobblestone);
      fill(3, h0 + 1, 3, 12, h0 + 5, 12, 0); fill(5, h0 + 7, 5, 10, h0 + 10, 10, 0); fill(7, h0 + 1, 2, 8, h0 + 2, 2, 0);
      for (const [x, z] of [[3, 3], [12, 3], [3, 12], [12, 12]]) fill(x, h0 + 1, z, x, h0 + 5, z, ID.cobblestone_wall || ID.cobblestone);
      loot(7, h0 + 1, 12, 'temple', 6, 2); loot(8, h0 + 1, 12, 'temple', 5, 2); putL(4, h0 + 2, 7, ID.dispenser, 0); putL(11, h0 + 2, 7, ID.dispenser, 1); loot(7, h0 + 7, 7, 'temple', 5, 0);
      sp('zombie', 7, h0 + 2, 7); return true;
    }
    /* ---- witch hut ---- */
    if (ck === 'swamp' && cand(cx, cz, 5, 51, seed) && hash3(cx, 52, cz, seed) < .6) {
      const fy = SEA + 2; for (const [x, z] of [[4, 4], [10, 4], [4, 10], [10, 10]]) for (let y = fy - 1; y > 2 && !OPQ[B0(c, I, x, y, z)]; y--) putL(x, y, z, ID.log_oak);
      fill(4, fy, 4, 10, fy, 10, ID.planks_spruce); for (let y = fy + 1; y <= fy + 3; y++)for (let x = 4; x <= 10; x++)for (let z = 4; z <= 10; z++) { const e = x === 4 || x === 10 || z === 4 || z === 10; putL(x, y, z, e ? ((y === fy + 2 && (x + z) % 2 === 0 && !((x === 4 || x === 10) && (z === 4 || z === 10))) ? ID.glass_pane : ID.log_spruce) : 0); }
      fill(4, fy + 4, 4, 10, fy + 4, 10, ID.planks_spruce); fill(5, fy + 5, 5, 9, fy + 5, 9, ID.slab_spruce); putL(7, fy + 1, 4, 0); putL(7, fy + 2, 4, 0); putL(7, fy + 1, 3, ID.planks_spruce); putL(7, fy, 3, ID.planks_spruce);
      putL(6, fy + 1, 9, ID.crafting_table); putL(9, fy + 1, 9, ID.furnace, 0); putL(8, fy + 1, 9, ID.barrel); putL(5, fy + 1, 5, ID.red_mushroom); loot(9, fy + 1, 5, 'camp', 4, 2);
      sp('witch', 7, fy + 1, 7); sp('cat', 6, fy + 1, 6); return true;
    }
    /* ---- igloo ---- */
    if (land && (ck === 'snowy_plains' || ck === 'snowy_taiga' || ck === 'ice_spikes') && cand(cx, cz, 5, 61, seed) && hash3(cx, 62, cz, seed) < .55) {
      const R = 4, y = h0; for (let dx = -R; dx <= R; dx++)for (let dz = -R; dz <= R; dz++)for (let dy = 0; dy <= R; dy++) { const d = Math.hypot(dx, dz, dy * 1.05), X2 = 8 + dx, Z2 = 8 + dz; if (d <= R + .4 && d > R - 1.1) putL(X2, y + 1 + dy, Z2, ID.snow_block); else if (d <= R - 1.1) putL(X2, y + 1 + dy, Z2, 0); }
      fill(4, y, 4, 12, y, 12, ID.snow_block); for (let dz = -1; dz <= 1; dz++) { putL(8 + R, y + 1, 8 + dz, 0); putL(8 + R, y + 2, 8 + dz, 0); } fill(6, y + 1, 6, 10, y + 1, 10, 0); fill(6, y, 6, 10, y, 10, ID.carpet_white);
      putL(6, y + 1, 7, ID.crafting_table); putL(6, y + 1, 9, ID.furnace, 1); putL(9, y + 1, 6, ID.torch, 0); loot(9, y + 1, 10, 'camp', 4, 1); return true;
    }
    /* ---- pillager outpost ---- */
    if (land && ['plains', 'desert', 'savanna', 'taiga', 'snowy_plains', 'meadow'].includes(ck) && cand(cx, cz, 8, 71, seed) && hash3(cx, 72, cz, seed) < .5) {
      pad(3, 3, 12, 12, h0, ID.cobblestone, ID.cobblestone, 24); fill(4, h0 + 1, 4, 11, h0 + 1, 11, 0);
      const T = (xa, za, xb, zb, ya, yb) => { for (let y = ya; y <= yb; y++)for (let x = xa; x <= xb; x++)for (let z = za; z <= zb; z++) if (x === xa || x === xb || z === za || z === zb) putL(x, y, z, (x === xa || x === xb) && (z === za || z === zb) ? ID.log_dark_oak : ID.planks_dark_oak); };
      T(6, 6, 10, 10, h0 + 1, h0 + 9); fill(5, h0 + 10, 5, 11, h0 + 10, 11, ID.planks_dark_oak); fill(5, h0 + 11, 5, 11, h0 + 11, 5, ID.fence_dark_oak); fill(5, h0 + 11, 11, 11, h0 + 11, 11, ID.fence_dark_oak); fill(5, h0 + 11, 5, 5, h0 + 11, 11, ID.fence_dark_oak); fill(11, h0 + 11, 5, 11, h0 + 11, 11, ID.fence_dark_oak);
      fill(7, h0 + 1, 7, 9, h0 + 9, 9, 0); for (let y = h0 + 1; y <= h0 + 10; y++) putL(9, y, 8, ID.ladder, 0); putL(6, h0 + 1, 8, 0); putL(6, h0 + 2, 8, 0); fill(7, h0 + 10, 8, 9, h0 + 10, 8, 0); putL(9, h0 + 10, 8, 0);
      loot(7, h0 + 1, 7, 'outpost', 6, 0); putL(8, h0 + 11, 8, ID.torch, 0); for (let i = 0; i < 3; i++) sp('pillager', 4 + i * 4, h0 + 2, 3); sp('pillager', 8, h0 + 11, 8); return true;
    }
    /* ---- woodland mansion (compact) ---- */
    if (land && (ck === 'dark_forest' || ck === 'pale_garden') && cand(cx, cz, 10, 81, seed) && hash3(cx, 82, cz, seed) < .65) {
      pad(0, 0, 15, 15, h0, ID.cobblestone, ID.cobblestone, 20);
      for (let f = 0; f < 3; f++) { const y = h0 + 1 + f * 5; for (let yy = y; yy <= y + 3; yy++)for (let x = 1; x <= 14; x++)for (let z = 1; z <= 14; z++) { const e = x === 1 || x === 14 || z === 1 || z === 14, cor = (x === 1 || x === 14) && (z === 1 || z === 14); putL(x, yy, z, e ? (cor ? ID.log_dark_oak : (yy === y + 1 && (x + z) % 3 === 0 ? ID.glass_pane : ID.planks_dark_oak)) : ((x === 7 || x === 8) && (z % 5 === 0) && f < 2 ? ID.planks_dark_oak : 0)); }
        fill(1, y + 4, 1, 14, y + 4, 14, f === 2 ? ID.slab_dark_oak : ID.planks_spruce); if (f < 2) fill(7, y + 4, 7, 8, y + 4, 8, 0); loot(3 + f * 4, y, 12, 'mansion', 5, 2); putL(12, y, 3, ID.bookshelf); putL(12, y + 1, 3, ID.bookshelf); }
      fill(7, h0 + 1, 1, 8, h0 + 3, 1, 0); for (let i = 0; i < 3; i++) sp('vindicator', 4 + i * 3, h0 + 2, 6); sp('evoker', 8, h0 + 7, 8); if (rnd() < .5) sp('vex', 8, h0 + 12, 8); return true;
    }
    /* ---- ruined portal ---- */
    if (dry && !bio.cave && cand(cx, cz, 5, 91, seed) && hash3(cx, 92, cz, seed) < .5 && flat < 10) {
      const y = h0, ax = rnd() < .5; for (let k = -2; k <= 3; k++)for (let dx = -3; dx <= 3; dx++)for (let dz = -3; dz <= 3; dz++) if (rnd() < .5 && Math.hypot(dx, dz) < 3.6) putL(8 + dx, y, 8 + dz, rnd() < .5 ? ID.netherrack : ID.magma); 
      const put = (a, b2, id) => ax ? putL(6 + a, y + 1 + b2, 8, id) : putL(8, y + 1 + b2, 6 + a, id); for (let b2 = 0; b2 <= 4; b2++) for (let a = 0; a <= 3; a++) { if ((a === 0 || a === 3 || b2 === 0 || b2 === 4) && !(a % 3 === 0 && b2 % 4 === 0) && rnd() < .78) put(a, b2, rnd() < .12 ? ID.gold_block : ID.obsidian); }
      loot(8 + (ax ? 0 : 3), y + 1, 8 + (ax ? 3 : 0), 'portal', 5, 2); return true;
    }
    /* ---- trail ruins / buried treasure ---- */
    if (dry && land && cand(cx, cz, 6, 101, seed) && hash3(cx, 102, cz, seed) < .4 && !snowy && ck !== 'beach') {
      fill(4, h0 - 1, 4, 11, h0 - 1, 11, ID.gravel); for (let k = 0; k < 6; k++) { const x = 4 + (rnd() * 8 | 0), z = 4 + (rnd() * 8 | 0), hh = 1 + (rnd() * 4 | 0); for (let y = 0; y < hh; y++)putL(x, h0 + y, z, y % 2 ? ID.terracotta_brown : ID.bricks); }
      loot(7, h0 - 3, 7, 'ruins', 5, 0); fill(6, h0 - 2, 6, 8, h0 - 2, 8, ID.gravel); return true;
    }
    if (ck === 'beach' && cand(cx, cz, 3, 111, seed) && hash3(cx, 112, cz, seed) < .4) { const x = 4 + (rnd() * 8 | 0), z = 4 + (rnd() * 8 | 0), y = RH[(z + 4) * 24 + x + 4] - 3; loot(x, y, z, 'treasure', 6, 0); return true; }
    /* ---- ocean: shipwreck / monument / ruins ---- */
    if (bio.key.includes('ocean') && ch < SEA - 3) {
      const wat = id => id; const fl = ch + 1, boat = rnd() < .5 ? ID.planks_spruce : ID.planks_dark_oak;
      if (bio.key.startsWith('deep') && cand(cx, cz, 12, 121, seed) && hash3(cx, 122, cz, seed) < .7 && ch < SEA - 14) {
        const y = ch; fill(1, y, 1, 14, y, 14, ID.prismarine_bricks); fill(1, y + 1, 1, 14, y + 11, 14, ID.prismarine);
        fill(3, y + 1, 3, 12, y + 10, 12, WATER); for (let k = 2; k <= 13; k += 3) { fill(k, y + 1, 1, k, y + 3, 1, WATER); }
        fill(5, y + 1, 5, 10, y + 4, 10, ID.dark_prismarine); fill(6, y + 2, 6, 9, y + 3, 9, WATER); fill(7, y + 2, 7, 8, y + 3, 8, ID.gold_block);
        for (let x = 1; x <= 14; x += 3)for (const z of [1, 14]) putL(x, y + 6, z, ID.sea_lantern); for (let z = 1; z <= 14; z += 3)for (const x of [1, 14]) putL(x, y + 6, z, ID.sea_lantern);
        fill(1, y + 12, 1, 14, y + 12, 14, ID.prismarine_bricks); fill(6, y + 13, 6, 9, y + 15, 9, ID.prismarine_bricks); putL(7, y + 16, 7, ID.sea_lantern); fill(7, y + 1, 1, 8, y + 3, 1, WATER);
        for (let i = 0; i < 3; i++) sp('guardian', 4 + i * 3, y + 5, 8); sp('elder_guardian', 8, y + 7, 8); for (let k = 0; k < 4; k++) { const x = 4 + (rnd() * 8 | 0); loot(x, y + 1, 12, 'treasure', 3, 0); if (k > 0) break; } return true;
      }
      if (cand(cx, cz, 5, 131, seed) && hash3(cx, 132, cz, seed) < .55 && ch > SEA - 28) {
        const y = fl, L = 11; for (let i = 0; i < L; i++) { const w = i < 2 || i > 8 ? 1 : 2, hgt = i === 0 || i === L - 1 ? 3 : 2; for (let dz = -w; dz <= w; dz++) { putL(3 + i, y, 8 + dz, boat); for (let h2 = 1; h2 <= hgt; h2++) { const edge = Math.abs(dz) === w; if (edge) { if (rnd() < .86) putL(3 + i, y + h2, 8 + dz, rnd() < .5 ? boat : ID.log_oak); } else putL(3 + i, y + h2, 8 + dz, WATER); } } }
        for (let h2 = 1; h2 <= 7; h2++) putL(8, y + h2, 8, ID.log_oak); for (let k = 0; k < 8; k++) putL(3 + (rnd() * 11 | 0), y + 1 + (rnd() * 2 | 0), 8 + (rnd() * 5 | 0) - 2, WATER); loot(10, y + 1, 8, 'ship', 7, 2); loot(5, y + 1, 8, 'ship', 5, 2); return true;
      }
      if ((bio.key === 'warm_ocean' || bio.key === 'cold_ocean' || bio.key === 'lukewarm_ocean') && cand(cx, cz, 4, 141, seed) && hash3(cx, 142, cz, seed) < .5) {
        for (let k = 0; k < 7; k++) { const x = 3 + (rnd() * 10 | 0), z = 3 + (rnd() * 10 | 0), y = RH[(z + 4) * 24 + x + 4] + 1, hh = 2 + (rnd() * 4 | 0); for (let q = 0; q < hh; q++)putL(x, y + q, z, rnd() < .5 ? ID.stone_bricks : ID.mossy_cobblestone); } loot(8, ch + 1, 8, 'ruins', 4, 0); return true;
      }
    }
    /* ---- underground: mineshaft network (shared Y per 4x4 region so neighbouring chunks connect) ---- */
    { const ax = Math.floor(cx / 4), az = Math.floor(cz / 4), my = 22 + Math.floor(hash3(ax, 151, az, seed) * 16);
      if (hash3(cx, 152, cz, seed) < .42 && hash3(ax, 153, az, seed) < .6 && RH[ctr] > my + 12) {
        const y = my; fill(0, y, 7, 15, y + 2, 9, 0); fill(7, y, 0, 9, y + 2, 15, 0); fill(0, y - 1, 7, 15, y - 1, 9, ID.planks_oak); fill(7, y - 1, 0, 9, y - 1, 15, ID.planks_oak);
        for (let k = 1; k < 16; k += 4) { for (const z of [7, 9]) { putL(k, y, z, ID.fence_oak); putL(k, y + 1, z, ID.fence_oak); } fill(k, y + 2, 7, k, y + 2, 9, ID.planks_oak); if (rnd() < .5) putL(k, y + 1, 8, ID.cobweb); if (k % 8 === 1) putL(k, y + 1, 7, ID.torch, 0); }
        for (let k = 1; k < 16; k += 4) { for (const x of [7, 9]) { putL(x, y, k, ID.fence_oak); putL(x, y + 1, k, ID.fence_oak); } fill(7, y + 2, k, 9, y + 2, k, ID.planks_oak); }
        if (rnd() < .5) { putL(8, y, 8, ID.spawner); const t = c.tiles.get(I(8, y, 8)); if (t) t.mob = 'spider'; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) putL(8 + dx, y, 8 + dz, ID.cobweb); }
        if (rnd() < .6) loot(4 + (rnd() * 8 | 0), y, 7, 'mine', 5, 0); return false;
      } }
    /* ---- ancient city (deep dark) ---- */
    if ((caveCols[136] & 8) && cand(cx, cz, 5, 161, seed) && hash3(cx, 162, cz, seed) < .85 && RH[ctr] > 44) {
      const y = 10; fill(1, y - 1, 1, 14, y - 1, 14, ID.deepslate_bricks); fill(1, y, 1, 14, y + 10, 14, 0); fill(0, y + 11, 0, 15, y + 11, 15, ID.deepslate_bricks);
      for (let x = 1; x <= 14; x++)for (let z = 1; z <= 14; z++) { if (rnd() < .3) putL(x, y - 1, z, ID.sculk); else if (rnd() < .2) putL(x, y - 1, z, ID.deepslate); }
      for (const [x, z] of [[3, 3], [3, 12], [12, 3], [12, 12], [7, 3], [8, 12], [3, 7], [12, 8]]) { fill(x, y, z, x, y + 9, z, ID.deepslate_bricks); putL(x, y + 10, z, ID.deepslate_bricks); putL(x, y + 5, z + 1, ID.soul_lantern); }
      for (let x = 1; x <= 14; x++)for (const z of [0, 15]) fill(x, y, z, x, y + 10, z, ID.deepslate_bricks); for (let z = 1; z <= 14; z++)for (const x of [0, 15]) fill(x, y, z, x, y + 10, z, ID.deepslate_bricks);
      fill(6, y, 6, 9, y, 9, ID.sculk); putL(7, y + 1, 7, ID.chest, 2); const t = c.tiles.get(I(7, y + 1, 7)); if (t) t.items = genLoot(rnd, 'city', 8); loot(8, y + 1, 8, 'city', 6, 2); loot(12, y, 6, 'city', 5, 2);
      fill(7, y, 0, 8, y + 2, 0, 0); c.spawns.push({ type: 'warden', x: x0 + 8, y: y + 1, z: z0 + 8 }); return true;
    }
    /* ---- trial chamber ---- */
    if (cand(cx, cz, 7, 171, seed) && hash3(cx, 172, cz, seed) < .65 && RH[ctr] > 44 && !(caveCols[136] & 8)) {
      const y = 24 + Math.floor(hash3(cx, 173, cz, seed) * 8); fill(1, y - 1, 1, 14, y + 7, 14, ID.tuff_bricks); fill(2, y, 2, 13, y + 6, 13, 0);
      for (let x = 2; x <= 13; x++)for (let z = 2; z <= 13; z++) if (rnd() < .18) putL(x, y - 1, z, ID.copper_block || ID.tuff);
      for (const [x, z, m] of [[3, 3, 'zombie'], [12, 3, 'skeleton'], [3, 12, 'spider'], [12, 12, 'breeze']]) { putL(x, y, z, ID.spawner); const t = c.tiles.get(I(x, y, z)); if (t) t.mob = m; fill(x, y + 1, z, x, y + 2, z, ID.copper_block || ID.tuff_bricks); }
      for (let k = 4; k <= 11; k += 7) fill(k, y, 8, k, y + 5, 8, ID.tuff_bricks); loot(7, y, 7, 'trial', 6, 2); loot(8, y, 8, 'trial', 6, 2); putL(8, y + 6, 8, ID.lantern); putL(7, y + 6, 6, ID.lantern); fill(7, y, 1, 8, y + 2, 1, 0); return false;
    }
    return false;
  },
  bastion(c, rnd, putL, fill, I, B) {
    const y = 48 + (rnd() * 20 | 0); fill(2, y, 2, 13, y, 13, ID.blackstone); fill(2, y + 1, 2, 13, y + 7, 13, 0);
    for (let yy = y + 1; yy <= y + 6; yy++)for (let k = 2; k <= 13; k++) for (const [a, b] of [[k, 2], [k, 13], [2, k], [13, k]]) putL(a, yy, b, (yy + k) % 5 === 0 ? ID.polished_blackstone_bricks : ID.blackstone);
    fill(2, y + 7, 2, 13, y + 7, 13, ID.polished_blackstone_bricks); fill(7, y + 1, 2, 8, y + 3, 2, 0);
    for (const [x, z] of [[4, 4], [11, 4], [4, 11], [11, 11]]) { putL(x, y + 1, z, ID.gold_block); putL(x, y + 6, z, ID.chain); putL(x, y + 5, z, ID.soul_lantern); }
    putL(8, y + 1, 8, ID.chest, 2); const t = c.tiles.get(I(8, y + 1, 8)); if (t) t.items = genLoot(rnd, 'bastion', 7); putL(6, y + 1, 10, ID.chest, 2); const t2 = c.tiles.get(I(6, y + 1, 10)); if (t2) t2.items = genLoot(rnd, 'bastion', 5);
    c.spawns.push({ type: 'piglin', x: c.cx * 16 + 6, y: y + 1, z: c.cz * 16 + 6 }, { type: 'piglin', x: c.cx * 16 + 10, y: y + 1, z: c.cz * 16 + 9 }, { type: 'hoglin', x: c.cx * 16 + 8, y: y + 1, z: c.cz * 16 + 5 });
  },
  endCity(c, topY, rnd, putL, fill, I) {
    const y = topY + 1; fill(4, y, 4, 11, y, 11, ID.end_stone_bricks); const floors = 3 + (rnd() * 3 | 0);
    for (let f = 0; f < floors; f++) { const yy = y + 1 + f * 5; for (let dy = 0; dy < 4; dy++)for (let x = 5; x <= 10; x++)for (let z = 5; z <= 10; z++) { const e = x === 5 || x === 10 || z === 5 || z === 10; putL(x, yy + dy, z, e ? ((dy === 1 || dy === 2) && (x + z) % 2 === 0 ? ID.glass_pane : ID.purpur_block) : 0); } fill(5, yy + 4, 5, 10, yy + 4, 10, ID.purpur_pillar); putL(7, yy, 7, ID.end_rod); fill(7, yy + 1, 5, 8, yy + 2, 5, 0); }
    const t = y + 1 + floors * 5; fill(6, t, 6, 9, t, 9, ID.purpur_block); putL(7, t + 1, 7, ID.end_rod); loot2(c, I, putL, 7, y + 1, 9, rnd);
    for (let k = 0; k < 6; k++) putL(8 + k, y + 2 + floors * 2, 7, ID.purpur_block); c.spawns.push({ type: 'shulker', x: c.cx * 16 + 8, y: y + 2, z: c.cz * 16 + 8 });
  },
});
function loot2(c, I, putL, x, y, z, rnd) { putL(x, y, z, ID.chest, 2); const t = c.tiles.get(I(x, y, z)); if (t) t.items = genLoot(rnd, 'endcity', 8); }
function B0(c, I, x, y, z) { return (x < 0 || x > 15 || z < 0 || z > 15 || y < 0 || y >= WH) ? 1 : c.blocks[I(x, y, z)]; }
