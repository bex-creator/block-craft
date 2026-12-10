'use strict';
/* =====================================================================
   BIOME REGISTRY: ~75 biomes (overworld, ocean, underground, nether, end) with climate, surface
   blocks, trees, vegetation, spawn tables, colours (grass / foliage / water palette texture) and
   atmosphere. The palette texture (TINT_TEX) is sampled by the terrain + water shaders.
   ===================================================================== */
const BI = [], BIOME = {}, BNAME = [], BT = [];
const TINT_DATA = new Uint8Array(128 * 4);
const TINT_TEX = new THREE.DataTexture(TINT_DATA, 128, 1, THREE.RGBAFormat);
TINT_TEX.magFilter = TINT_TEX.minFilter = THREE.NearestFilter; TINT_TEX.generateMipmaps = false; TINT_TEX.needsUpdate = true;
const _pal = new Map(); let _pn = 1; TINT_DATA.set([128, 128, 128, 255], 0);
function palIdx(rgb) { // rgb: multiplier array 0..2
  const k = rgb.map(v => Math.round(Math.max(0, Math.min(2, v)) * 127.5)).join(','); if (_pal.has(k)) return _pal.get(k); if (_pn >= 127) return 1;
  const i = _pn++; const q = k.split(',').map(Number); TINT_DATA[i * 4] = q[0]; TINT_DATA[i * 4 + 1] = q[1]; TINT_DATA[i * 4 + 2] = q[2]; TINT_DATA[i * 4 + 3] = 255; _pal.set(k, i); TINT_TEX.needsUpdate = true; return i;
}
const hexm = (h, k) => hx(h).map(v => v / 255 * k);
const WATERS = { def: [1, 1, 1], warm: [.95, 1.55, 1.2], lukewarm: [.9, 1.25, 1.15], cold: [.8, .85, 1.25], frozen: [.78, .7, 1.3], swamp: [1.25, 1.2, .62], mangrove: [.95, 1.25, .75], river: [.95, 1.05, 1.1], sulfur: [2, 1.9, .3], cherry: [1.1, 1.0, 1.3], meadow: [.9, 1.1, 1.3] };
function def(key, name, o) {
  const id = BI.length, b = Object.assign({ id, key, name, t: .5, h: .5, g: '#91bd59', f: '#77ab2f', w: 'def', top: 'grass', sub: 'dirt', trees: null, td: 0, veg: [], snow: false, dry: false, mobs: [], night: [], fog: null, fogA: 0, fogD: 1 }, o);
  BI.push(b); BIOME[key] = id; BNAME.push(name);
  BT[id] = { g: palIdx(hexm(b.g, 1.22)), f: palIdx(hexm(b.f, 1.15)), w: palIdx(Array.isArray(b.w) ? b.w : WATERS[b.w] || WATERS.def) }; return id;
}
const FARM = [['pig', 4], ['cow', 4], ['sheep', 4], ['chicken', 3]];
const FLW = [['dandelion', .6], ['poppy', .5], ['azure_bluet', .2], ['oxeye_daisy', .3], ['cornflower', .15], ['tulip_red', .1], ['tulip_orange', .1], ['tulip_pink', .1], ['tulip_white', .1], ['allium', .1]];
const TG = ['tall_grass', 0];
/* --- ocean family first so ids 0,1,2 stay ocean/beach/plains --- */
def('ocean', 'Ocean', { t: .5, w: 'def', top: 'sand', sub: 'sand', mobs: [['cod', 5], ['salmon', 2], ['squid', 3], ['dolphin', 1]] });
def('beach', 'Beach', { top: 'sand', sub: 'sand', g: '#91bd59', mobs: [['turtle', 2]], veg: [['sugar_cane', .004]] });
def('plains', 'Plains', { t: .8, h: .4, trees: [['oak', 1]], td: .003, veg: [['tall_grass', .26], ['dandelion', .012], ['poppy', .01], ['azure_bluet', .006], ['oxeye_daisy', .008], ['cornflower', .004], ['tulip_red', .003], ['tulip_pink', .003]], mobs: [...FARM, ['horse', 2], ['donkey', 1]], night: [['zombie', 3]] });
def('sunflower_plains', 'Sunflower Plains', { t: .8, h: .4, trees: [['oak', 1]], td: .002, veg: [['tall_grass', .22], ['sunflower', .09], ['dandelion', .01], ['oxeye_daisy', .01]], mobs: [...FARM, ['horse', 2]] });
def('forest', 'Forest', { t: .7, h: .8, g: '#79c05a', f: '#59ae30', trees: [['oak', 8], ['birch', 2], ['big_oak', 1.5]], td: .052, veg: [['tall_grass', .1], ['fern', .01], ['poppy', .01], ['dandelion', .006], ['brown_mushroom', .004], ['red_mushroom', .003]], mobs: [...FARM, ['wolf', 3], ['rabbit', 1], ['fox', 1]] });
def('flower_forest', 'Flower Forest', { t: .7, h: .8, g: '#79c05a', f: '#59ae30', trees: [['oak', 5], ['birch', 3]], td: .028, veg: [['tall_grass', .06], ...FLW.map(a => [a[0], a[1] * .09])], mobs: [['rabbit', 4], ['sheep', 3], ['cow', 3], ['pig', 3], ['bee', 3]] });
def('birch_forest', 'Birch Forest', { t: .6, h: .6, g: '#88bb67', f: '#6ba941', trees: [['birch', 8], ['tall_birch', 2]], td: .06, veg: [['tall_grass', .1], ['dandelion', .006], ['azure_bluet', .005]], mobs: FARM });
def('old_growth_birch_forest', 'Old Growth Birch Forest', { t: .6, h: .6, g: '#88bb67', f: '#6ba941', trees: [['tall_birch', 8], ['birch', 2]], td: .06, veg: [['tall_grass', .14], ['fern', .01]], mobs: FARM });
def('dark_forest', 'Dark Forest', { t: .7, h: .8, g: '#507a32', f: '#3c6a20', trees: [['dark_oak', 9], ['huge_brown_mushroom', .4], ['huge_red_mushroom', .4], ['oak', 1]], td: .1, veg: [['tall_grass', .04], ['red_mushroom', .006], ['brown_mushroom', .006]], mobs: [...FARM], night: [['zombie', 3], ['witch', .6], ['vindicator', .3], ['evoker', .1]], fog: [.3, .38, .28], fogA: .25, fogD: .75 });
def('pale_garden', 'Pale Garden', { t: .7, h: .8, g: '#b0b8a4', f: '#9aa890', w: [.9, .9, 1], top: 'grass', trees: [['pale_oak', 9]], td: .07, veg: [['moss_carpet', .3], ['tall_grass', .02]], mobs: [['creaking', 3]], night: [['creaking', 4]], fog: [.62, .64, .62], fogA: .5, fogD: .55 });
def('dappled_forest', 'Dappled Forest', { t: .55, h: .7, g: '#9bb04a', f: '#c89a28', trees: [['poplar', 9], ['birch', 1]], td: .075, veg: [['leaf_litter', .16], ['red_shrub', .04], ['shelf_mushroom', .01], ['fern', .03], ['tall_grass', .06], ['fallen_poplar', .006]], mobs: [...FARM, ['fox', 3], ['rabbit', 2]], fog: [.85, .7, .45], fogA: .12 });
def('cherry_grove', 'Cherry Grove', { t: .5, h: .8, g: '#b6db61', f: '#b6db61', w: 'cherry', trees: [['cherry', 1]], td: .028, veg: [['pink_petals', .1], ['tall_grass', .16], ['dandelion', .01], ['allium', .004]], mobs: [['pig', 1], ['rabbit', 2], ['sheep', 2], ['bee', 2]], fog: [.95, .78, .86], fogA: .12 });
def('jungle', 'Jungle', { t: 1, h: .9, g: '#59c93c', f: '#30bb0b', trees: [['jungle', 5], ['mega_jungle', 2], ['oak', .4]], td: .14, veg: [['tall_grass', .3], ['fern', .08], ['melon', .003], ['bamboo', .006]], mobs: [['parrot', 5], ['ocelot', 2], ['panda', 1], ['chicken', 2]], night: [['zombie', 2]], fog: [.35, .6, .4], fogA: .12, fogD: .9 });
def('sparse_jungle', 'Sparse Jungle', { t: .95, h: .8, g: '#64c73f', f: '#3eb80f', trees: [['jungle', 5], ['oak', 1]], td: .05, veg: [['tall_grass', .35], ['fern', .05]], mobs: [['parrot', 3], ['ocelot', 1], ['chicken', 2], ['pig', 2], ['wolf', 1]] });
def('bamboo_jungle', 'Bamboo Jungle', { t: .95, h: .9, g: '#59c93c', f: '#30bb0b', trees: [['jungle', 2], ['bamboo_clump', 8]], td: .1, veg: [['tall_grass', .2], ['bamboo', .12], ['fern', .05]], mobs: [['panda', 3], ['parrot', 3], ['ocelot', 1], ['chicken', 2]], fog: [.35, .6, .4], fogA: .12 });
def('taiga', 'Taiga', { t: .25, h: .8, g: '#86b783', f: '#68a464', trees: [['spruce', 6], ['pine', 3]], td: .05, veg: [['fern', .12], ['tall_grass', .06], ['sweet_berry_bush', .006], ['red_mushroom', .002]], mobs: [['wolf', 4], ['fox', 3], ['rabbit', 2], ['sheep', 3], ['pig', 2], ['chicken', 2]], night: [['zombie', 2], ['stray', .1]] });
def('snowy_taiga', 'Snowy Taiga', { t: -.5, h: .4, g: '#80b497', f: '#60a17b', w: 'cold', top: 'snowy_grass', snow: true, trees: [['spruce', 6], ['pine', 3]], td: .045, veg: [['fern', .04]], mobs: [['wolf', 4], ['fox', 3], ['rabbit', 3]], night: [['stray', 2], ['zombie', 2]], fog: [.78, .86, .95], fogA: .2 });
def('old_growth_pine_taiga', 'Old Growth Pine Taiga', { t: .3, h: .8, g: '#86b783', f: '#68a464', top: 'podzol', trees: [['mega_pine', 6], ['spruce', 2]], td: .035, veg: [['fern', .15], ['brown_mushroom', .01], ['red_mushroom', .005], ['sweet_berry_bush', .004], ['mossy_rock', .003]], mobs: [['wolf', 4], ['fox', 2], ['rabbit', 2], ['pig', 2]], night: [['zombie', 2]], fog: [.5, .6, .5], fogA: .12 });
def('old_growth_spruce_taiga', 'Old Growth Spruce Taiga', { t: .25, h: .8, g: '#86b783', f: '#68a464', top: 'podzol', trees: [['mega_spruce', 6], ['spruce', 2]], td: .035, veg: [['fern', .15], ['brown_mushroom', .01], ['mossy_rock', .003]], mobs: [['wolf', 4], ['fox', 2], ['rabbit', 2]], night: [['zombie', 2]], fog: [.5, .6, .5], fogA: .12 });
def('swamp', 'Swamp', { t: .8, h: .9, g: '#6a7039', f: '#6a7039', w: 'swamp', trees: [['swamp_oak', 1]], td: .03, veg: [['tall_grass', .12], ['blue_orchid', .01], ['red_mushroom', .006], ['brown_mushroom', .006], ['lily', .02]], mobs: [['frog', 4], ['cow', 2], ['sheep', 2], ['pig', 2], ['chicken', 2]], night: [['zombie', 2], ['slime', 3], ['witch', .5]], fog: [.38, .45, .3], fogA: .35, fogD: .6 });
def('mangrove_swamp', 'Mangrove Swamp', { t: .85, h: .95, g: '#8db127', f: '#8db127', w: 'mangrove', top: 'mud', sub: 'mud', trees: [['mangrove', 1]], td: .09, veg: [['tall_grass', .02]], mobs: [['frog', 5], ['bee', 1], ['pig', 1]], night: [['zombie', 2], ['slime', 2], ['witch', .4]], fog: [.38, .5, .35], fogA: .3, fogD: .65 });
def('desert', 'Desert', { t: 1.4, h: -.7, g: '#bfb755', f: '#aea42a', top: 'sand', sub: 'sand', dry: true, veg: [['dead_bush', .012], ['cactus', .01], ['sugar_cane', .0015]], mobs: [['rabbit', 3], ['camel', 2], ['armadillo', 3]], night: [['husk', 5], ['zombie', 1], ['skeleton', 2]], fog: [.95, .85, .6], fogA: .1 });
def('savanna', 'Savanna', { t: 1.2, h: -.4, g: '#bfb755', f: '#aea42a', dry: true, trees: [['acacia', 1]], td: .012, veg: [['tall_grass', .3]], mobs: [['horse', 3], ['donkey', 1], ['llama', 1], ['armadillo', 2], ['cow', 2], ['sheep', 2], ['pig', 2], ['chicken', 2]], fog: [.95, .85, .65], fogA: .08 });
def('savanna_plateau', 'Savanna Plateau', { t: 1.1, h: -.3, g: '#bfb755', f: '#aea42a', dry: true, trees: [['acacia', 1]], td: .015, veg: [['tall_grass', .25]], mobs: [['horse', 3], ['donkey', 1], ['llama', 3], ['armadillo', 2]] });
def('windswept_savanna', 'Windswept Savanna', { t: 1.1, h: -.4, g: '#bfb755', f: '#aea42a', dry: true, trees: [['acacia', 1]], td: .012, veg: [['tall_grass', .2]], mobs: [['horse', 2], ['llama', 3], ['armadillo', 2]] });
def('badlands', 'Badlands', { t: 1.6, h: -.8, g: '#90814d', f: '#9e814d', top: 'red_sand', sub: 'terracotta', dry: true, veg: [['dead_bush', .02], ['cactus', .004]], mobs: [['armadillo', 2]], night: [['skeleton', 2], ['zombie', 2]], fog: [.95, .7, .5], fogA: .12 });
def('wooded_badlands', 'Wooded Badlands', { t: 1.5, h: -.6, g: '#90814d', f: '#9e814d', top: 'grass', sub: 'dirt', dry: true, trees: [['oak', 1]], td: .018, veg: [['dead_bush', .01], ['tall_grass', .06]], mobs: [['armadillo', 2]], fog: [.95, .7, .5], fogA: .1 });
def('eroded_badlands', 'Eroded Badlands', { t: 1.6, h: -.8, g: '#90814d', f: '#9e814d', top: 'red_sand', sub: 'terracotta', dry: true, veg: [['dead_bush', .02]], mobs: [['armadillo', 2]], fog: [.95, .7, .5], fogA: .12 });
def('meadow', 'Meadow', { t: .5, h: .8, g: '#83bb6d', f: '#63a948', w: 'meadow', trees: [['oak', 1], ['birch', 1]], td: .002, veg: [['tall_grass', .3], ['dandelion', .02], ['cornflower', .02], ['allium', .01], ['azure_bluet', .02], ['oxeye_daisy', .02]], mobs: [['donkey', 2], ['rabbit', 2], ['sheep', 2], ['bee', 2]] });
def('grove', 'Grove', { t: -.2, h: .8, g: '#80b497', f: '#60a17b', w: 'cold', top: 'snowy_grass', snow: true, trees: [['spruce', 1]], td: .02, veg: [['fern', .02]], mobs: [['wolf', 2], ['fox', 2], ['rabbit', 2], ['goat', 1]], fog: [.8, .88, .95], fogA: .15 });
def('snowy_plains', 'Snowy Plains', { t: -.5, h: .3, g: '#80b497', f: '#60a17b', w: 'cold', top: 'snowy_grass', snow: true, trees: [['spruce', 1]], td: .002, veg: [], mobs: [['rabbit', 4], ['polar_bear', 1], ['fox', 1]], night: [['stray', 3], ['zombie', 1]], fog: [.82, .9, .97], fogA: .15 });
def('ice_spikes', 'Ice Spikes', { t: -.5, h: .5, g: '#80b497', f: '#60a17b', w: 'frozen', top: 'snowy_grass', snow: true, veg: [['ice_spike', .004]], mobs: [['polar_bear', 2], ['rabbit', 1]], night: [['stray', 4]], fog: [.78, .88, 1], fogA: .22 });
def('snowy_slopes', 'Snowy Slopes', { t: -.3, h: .4, g: '#80b497', f: '#60a17b', w: 'cold', top: 'snow_block', sub: 'snow_block', snow: true, mobs: [['goat', 4], ['rabbit', 2]], night: [['stray', 2]], fog: [.85, .9, .97], fogA: .2 });
def('jagged_peaks', 'Jagged Peaks', { t: -.5, h: .3, g: '#80b497', f: '#60a17b', w: 'frozen', top: 'snow_block', sub: 'stone', snow: true, mobs: [['goat', 5]], night: [['stray', 2]], fog: [.85, .9, .98], fogA: .25 });
def('frozen_peaks', 'Frozen Peaks', { t: -.7, h: .3, g: '#80b497', f: '#60a17b', w: 'frozen', top: 'snow_block', sub: 'packed_ice', snow: true, mobs: [['goat', 5]], night: [['stray', 2]], fog: [.85, .9, 1], fogA: .25 });
def('stony_peaks', 'Stony Peaks', { t: .9, h: .3, g: '#9ab05a', f: '#8aa83a', top: 'stone', sub: 'stone', mobs: [['goat', 3]], night: [['skeleton', 2]] });
def('windswept_hills', 'Windswept Hills', { t: .2, h: .3, g: '#8ab689', f: '#6da36b', top: 'grass', trees: [['spruce', 1]], td: .004, veg: [['tall_grass', .05]], mobs: [['llama', 2], ['sheep', 2], ['goat', 1]], night: [['zombie', 2]] });
def('windswept_forest', 'Windswept Forest', { t: .2, h: .5, g: '#8ab689', f: '#6da36b', top: 'grass', trees: [['spruce', 3], ['oak', 1]], td: .045, veg: [['fern', .03]], mobs: [['llama', 2], ['sheep', 2], ['wolf', 1]] });
def('windswept_gravelly_hills', 'Windswept Gravelly Hills', { t: .2, h: .3, g: '#8ab689', f: '#6da36b', top: 'gravel', sub: 'gravel', mobs: [['llama', 2], ['sheep', 2]] });
def('mushroom_fields', 'Mushroom Fields', { t: .9, h: 1, g: '#55c93f', f: '#2bbb0f', top: 'mycelium', sub: 'dirt', trees: [['huge_red_mushroom', 1], ['huge_brown_mushroom', 1]], td: .012, veg: [['red_mushroom', .01], ['brown_mushroom', .01]], mobs: [['mooshroom', 1]], fog: [.7, .55, .8], fogA: .15 });
def('stony_shore', 'Stony Shore', { t: .2, h: .3, top: 'stone', sub: 'stone', mobs: [['turtle', 1]] });
def('snowy_beach', 'Snowy Beach', { t: .05, h: .3, g: '#83b593', f: '#64a278', w: 'cold', top: 'sand', sub: 'sand', snow: true, mobs: [['turtle', 1]] });
/* oceans & rivers */
def('warm_ocean', 'Warm Ocean', { t: .9, w: 'warm', top: 'sand', sub: 'sand', mobs: [['tropical_fish', 6], ['pufferfish', 3], ['squid', 2], ['dolphin', 2]], coral: true });
def('lukewarm_ocean', 'Lukewarm Ocean', { t: .6, w: 'lukewarm', top: 'sand', sub: 'sand', mobs: [['tropical_fish', 4], ['cod', 4], ['pufferfish', 2], ['squid', 2], ['dolphin', 2]] });
def('deep_lukewarm_ocean', 'Deep Lukewarm Ocean', { t: .6, w: 'lukewarm', top: 'gravel', sub: 'gravel', mobs: [['cod', 4], ['squid', 4], ['dolphin', 2], ['salmon', 1]] });
def('cold_ocean', 'Cold Ocean', { t: .1, w: 'cold', top: 'gravel', sub: 'gravel', mobs: [['salmon', 4], ['cod', 4], ['squid', 2]] });
def('deep_cold_ocean', 'Deep Cold Ocean', { t: .1, w: 'cold', top: 'gravel', sub: 'gravel', mobs: [['salmon', 4], ['cod', 4], ['squid', 4]] });
def('frozen_ocean', 'Frozen Ocean', { t: -.4, w: 'frozen', top: 'gravel', sub: 'gravel', snow: true, mobs: [['salmon', 4], ['squid', 2], ['polar_bear', 1]] });
def('deep_frozen_ocean', 'Deep Frozen Ocean', { t: -.4, w: 'frozen', top: 'gravel', sub: 'gravel', snow: true, mobs: [['salmon', 4], ['squid', 2], ['polar_bear', 1]] });
def('deep_ocean', 'Deep Ocean', { t: .5, top: 'gravel', sub: 'gravel', mobs: [['cod', 5], ['squid', 5], ['dolphin', 2], ['glow_squid', 0]] });
def('river', 'River', { t: .5, w: 'river', top: 'sand', sub: 'sand', mobs: [['salmon', 4], ['cod', 3], ['squid', 1]] });
def('frozen_river', 'Frozen River', { t: -.4, w: 'frozen', top: 'sand', sub: 'sand', snow: true, mobs: [['salmon', 4]] });
/* underground (shown on HUD while in them; never chosen as a surface biome) */
def('lush_caves', 'Lush Caves', { g: '#6fc040', f: '#4fb028', mobs: [['axolotl', 6], ['glow_squid', 1]], cave: true });
def('dripstone_caves', 'Dripstone Caves', { mobs: [], cave: true });
def('deep_dark', 'Deep Dark', { mobs: [], night: [['warden', .05]], cave: true });
def('sulfur_caves', 'Sulfur Caves', { w: 'sulfur', mobs: [], night: [['sulfur_cube', 6]], cave: true });
/* nether */
def('nether_wastes', 'Nether Wastes', { dim: 1, g: '#bf7b5a', f: '#bf7b5a', fog: [.22, .045, .03], fogA: 1, mobs: [], night: [['zombified_piglin', 5], ['ghast', 1], ['magma_cube', 3], ['piglin', 1], ['wither_skeleton', 0]] });
def('crimson_forest', 'Crimson Forest', { dim: 1, fog: [.3, .04, .08], fogA: 1, night: [['piglin', 5], ['hoglin', 4], ['zombified_piglin', 1]] });
def('warped_forest', 'Warped Forest', { dim: 1, fog: [.05, .18, .2], fogA: 1, night: [['enderman', 4], ['strider', 0]] });
def('soul_sand_valley', 'Soul Sand Valley', { dim: 1, fog: [.08, .13, .17], fogA: 1, night: [['skeleton', 4], ['ghast', 1], ['wither_skeleton', 1]] });
def('basalt_deltas', 'Basalt Deltas', { dim: 1, fog: [.35, .3, .33], fogA: 1, night: [['magma_cube', 5], ['ghast', 1]] });
/* end */
def('the_end', 'The End', { dim: 2, night: [['enderman', 3]] });
def('end_highlands', 'End Highlands', { dim: 2, night: [['enderman', 3]] });
def('end_midlands', 'End Midlands', { dim: 2, night: [['enderman', 3]] });
def('end_barrens', 'End Barrens', { dim: 2, night: [['enderman', 3]] });
def('small_end_islands', 'Small End Islands', { dim: 2, night: [['enderman', 2]] });
BI.forEach(b => { b.id = BIOME[b.key]; });

/* ground plants may stand on every block in GROUND_SET (extends the engine's hard-coded 'ground' rule) */
{
  const base = World.prototype.supported;
  World.prototype.supported = function (x, y, z, b, m) {
    if (b.sup === 'ground') { if (GROUND_SET.has(this.get(x, y - 1, z))) return true; }
    else if (b.sup === 'sea') { const bb = BLOCKS[this.get(x, y - 1, z)]; return !!bb && (bb.op || this.get(x, y - 1, z) === b.id) }
    else if (b.sup === 'solid_any') { const bb = BLOCKS[this.get(x, y - 1, z)], ab = BLOCKS[this.get(x, y + 1, z)]; return (!!bb && bb.op) || (!!ab && ab.op) || this.get(x, y - 1, z) === b.id || this.get(x, y + 1, z) === b.id; }
    return base.call(this, x, y, z, b, m);
  };
}
/* biome atmosphere: smooth fog tint / distance per biome (applied after Renderer.updateSky) */
const ATM = { a: 0, d: 1, c: [.7, .8, .9] };
function biomeAtmos(R, bi, dt) {
  const b = BI[bi] || BI[2], k = Math.min(1, dt * .6), f = b.fog || ATM.c, want = b.fog ? b.fogA : 0;
  ATM.a += (want - ATM.a) * k; ATM.d += (b.fogD - ATM.d) * k; for (let i = 0; i < 3; i++) ATM.c[i] += (f[i] - ATM.c[i]) * k;
  if (R.dimMode !== 0 || R.under) return; const U = R.U, a = ATM.a * (.35 + .65 * R.dayF);
  const fc = U.uFogColor.value; fc.x += (ATM.c[0] * (.3 + .7 * R.dayF) - fc.x) * a; fc.y += (ATM.c[1] * (.3 + .7 * R.dayF) - fc.y) * a; fc.z += (ATM.c[2] * (.3 + .7 * R.dayF) - fc.z) * a;
  U.uFogFar.value *= ATM.d; U.uFogNear.value *= ATM.d;
  const sh = R.skyU.uSkyHor.value, sc = U.uSkyHor.value; if (sh && sc) { }
}
/* ---------- extra loot tables ---------- */
Object.assign(LOOT, {
  camp: [['bread', 1, 3, 4], ['apple', 1, 2, 3], ['coal', 1, 4, 4], ['torch', 2, 6, 4], ['string', 1, 3, 3], ['stick', 2, 6, 3], ['wheat_seeds', 2, 5, 3], ['iron_ingot', 1, 2, 1.5], ['arrow', 2, 6, 2], ['cooked_beef', 1, 2, 2], ['bone', 1, 3, 2]],
  ship: [['bread', 1, 3, 3], ['coal', 2, 5, 3], ['iron_ingot', 1, 3, 3], ['gold_ingot', 1, 2, 2], ['emerald', 1, 2, 2], ['diamond', 1, 1, .5], ['planks_oak', 3, 8, 3], ['rotten_flesh', 2, 5, 2]],
  ruins: [['gold_ingot', 1, 3, 3], ['iron_ingot', 1, 3, 3], ['emerald', 1, 2, 2], ['diamond', 1, 1, .6], ['apple', 1, 3, 2], ['book', 1, 2, 2], ['coal', 2, 5, 3]],
  mine: [['iron_ingot', 1, 3, 4], ['coal', 2, 6, 4], ['bread', 1, 3, 3], ['gold_ingot', 1, 2, 2], ['redstone', 2, 6, 3], ['lapis_lazuli', 2, 6, 2], ['diamond', 1, 2, .8], ['torch', 3, 8, 3], ['melon_seeds', 1, 2, 1]],
  city: [['diamond', 1, 3, 2], ['emerald', 1, 3, 2], ['gold_ingot', 2, 5, 3], ['iron_ingot', 2, 5, 3], ['book', 1, 3, 3], ['golden_apple', 1, 1, 1], ['experience_bottle', 1, 3, 1], ['redstone', 3, 8, 3]],
  trial: [['emerald', 1, 3, 3], ['iron_ingot', 2, 4, 3], ['diamond', 1, 2, 1], ['arrow', 4, 10, 3], ['bread', 2, 4, 3], ['golden_apple', 1, 1, .7], ['gold_ingot', 1, 3, 3]],
  portal: [['gold_ingot', 1, 4, 4], ['iron_ingot', 1, 3, 3], ['flint_and_steel', 1, 1, 1], ['obsidian', 1, 2, 2], ['gold_nugget', 4, 12, 3], ['golden_apple', 1, 1, .4]],
  outpost: [['arrow', 3, 8, 4], ['wheat', 2, 5, 3], ['carrot', 2, 5, 3], ['iron_ingot', 1, 3, 2], ['crossbow', 1, 1, .5], ['emerald', 1, 2, 1], ['dark_oak_log', 1, 3, 2]],
  mansion: [['diamond', 1, 2, 1.5], ['emerald', 1, 3, 2], ['gold_ingot', 2, 4, 3], ['iron_ingot', 2, 4, 3], ['bread', 2, 4, 3], ['book', 1, 3, 3], ['golden_apple', 1, 1, 1]],
  treasure: [['diamond', 1, 3, 2], ['emerald', 2, 5, 3], ['gold_ingot', 3, 7, 4], ['iron_ingot', 3, 8, 4], ['cooked_cod', 2, 4, 3], ['heart_of_the_sea', 1, 1, 0]],
  bastion: [['gold_ingot', 2, 6, 4], ['gold_block', 1, 1, 1], ['iron_ingot', 1, 3, 2], ['golden_apple', 1, 1, 1], ['netherite_scrap', 1, 1, .2], ['diamond', 1, 2, .5]],
  endcity: [['diamond', 1, 3, 3], ['emerald', 2, 5, 3], ['gold_ingot', 2, 6, 3], ['iron_ingot', 4, 8, 4], ['ender_pearl', 1, 2, 1], ['diamond_helmet', 1, 1, .3], ['diamond_sword', 1, 1, .3]],
});
/* ---------- extra recipes ---------- */
shaped('glass_pane', 16, ['GGG', 'GGG'], { G: 'glass' }); shaped('iron_bars', 16, ['III', 'III'], { I: 'iron_ingot' }); shaped('chain', 1, ['I', 'I', 'I'], { I: 'iron_ingot' });
shaped('barrel', 1, ['PSP', 'P P', 'PSP'], { P: '#planks', S: 'slab_oak' }); shaped('campfire', 1, [' S ', 'SCS', 'LLL'], { S: 'stick', C: 'coal', L: '#log' });
shaped('soul_lantern', 1, ['III', 'ITI', 'III'], { I: 'iron_ingot', T: 'coal' }); shaped('moss_carpet', 3, ['MM'], { M: 'moss_block' });
shapeless('tuff_bricks', 4, ['tuff', 'tuff', 'tuff', 'tuff']); shapeless('deepslate_bricks', 4, ['deepslate', 'deepslate', 'deepslate', 'deepslate']);
shapeless('sulfur_bricks', 4, ['sulfur_block', 'sulfur_block', 'sulfur_block', 'sulfur_block']); shapeless('cinnabar_bricks', 4, ['cinnabar', 'cinnabar', 'cinnabar', 'cinnabar']);
shapeless('crimson_planks', 4, ['crimson_stem']); shapeless('warped_planks', 4, ['warped_stem']);
