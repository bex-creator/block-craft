'use strict';
/* =====================================================================
   EXTENDED CONTENT: Minecraft-style pixel textures (voronoi cobble, speckled stone, bark...),
   biome blocks, plants, corals, sulfur/sculk/fungi families and extra block shapes.
   Loaded after blocks.js; re-runs the block-table finalisation for everything it adds.
   ===================================================================== */
const NB0 = nextB;
ID.wheat_crop = BLOCKS.find(b => b && b.name === 'wheat').id; // ID.wheat is overwritten by the wheat *item*
/* ---------- helpers ---------- */
function vor(p, n, base, tone, edge, edgeK = .72) {
  const sx = [], sy = [], st = []; for (let i = 0; i < n; i++) { sx.push(p.r() * 16); sy.push(p.r() * 16); st.push(1 + (p.r() - .5) * tone); }
  const id = new Int8Array(256), q = hx(base);
  for (let y = 0; y < 16; y++)for (let x = 0; x < 16; x++) { let b = 1e9, bi = 0; for (let i = 0; i < n; i++) for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) { const d = (x - sx[i] - ox) ** 2 + (y - sy[i] - oy) ** 2; if (d < b) { b = d; bi = i; } } id[y * 16 + x] = bi; }
  for (let y = 0; y < 16; y++)for (let x = 0; x < 16; x++) { const i = id[y * 16 + x], e = id[y * 16 + ((x + 1) & 15)] !== i || id[((y + 1) & 15) * 16 + x] !== i; p.px(x, y, q, (e && edge ? edgeK : st[i]) * (.94 + p.r() * .12)); }
}
const speck = (p, c, n, k0 = .82, k1 = 1.18) => p.dots(c, n, k0, k1);
const MCT = (n, base, amp, post) => T(n, p => { p.fill(base, amp); if (post) post(p); });
function blob(p, c, cx, cy, w, h, k = 1) { for (let j = 0; j < h; j++)for (let i = 0; i < w; i++) if (p.r() < .88) p.px(cx + i, cy + j, c, k * (.88 + p.r() * .24)); }
/* ---------- improved classic textures ---------- */
MCT('stone', '#7f7f7f', 6, p => { speck(p, '#6e6e6e', 26, .9, 1); speck(p, '#8d8d8d', 16, 1, 1.1); });
MCT('dirt', '#866043', 12, p => { speck(p, '#6a4a30', 18, .85, 1); speck(p, '#9a7352', 14, 1, 1.1); });
T('cobblestone', p => vor(p, 9, '#7b7b7b', .5, true, .62));
T('mossy_cobblestone', p => { vor(p, 9, '#7b7b7b', .5, true, .62); for (let i = 0; i < 46; i++) p.px(p.r() * 16, p.r() * 16, '#4c8a34', .75 + p.r() * .5); });
T('grass_top', p => { p.fill('#bdbdbd', 16); speck(p, '#d4d4d4', 20, 1, 1.1); speck(p, '#a0a0a0', 18, .9, 1); });
T('grass_side', p => { p.fill('#866043', 12); speck(p, '#6a4a30', 14, .85, 1); for (let x = 0; x < 16; x++) { const d = 2 + (p.r() * 3 | 0); for (let y = 0; y < d; y++) p.px(x, y, '#b9c9a8', .92 + p.r() * .16); if (p.r() < .5) p.px(x, d, '#b9c9a8', .85); } });
MCT('sand', '#dbd3a0', 7, p => { speck(p, '#c9c08a', 24, .9, 1); speck(p, '#e8e1b6', 14, 1, 1.05); });
MCT('red_sand', '#bf6a25', 8, p => { speck(p, '#a85a1c', 24, .9, 1); speck(p, '#d07a35', 14, 1, 1.06); });
MCT('gravel', '#847f7e', 16, p => { for (let i = 0; i < 20; i++) blob(p, '#6a6666', p.r() * 14 | 0, p.r() * 14 | 0, 2, 2, .9); for (let i = 0; i < 12; i++) blob(p, '#a09b99', p.r() * 14 | 0, p.r() * 14 | 0, 2, 1, 1.05); });
T('planks_oak', p => { p.fill('#a8864f', 6); for (let b = 0; b < 4; b++) { const y0 = b * 4; for (let x = 0; x < 16; x++) p.px(x, y0 + 3, '#8a6c3c', .8); const sx = (b * 7 + 3) % 16; for (let y = y0; y < y0 + 3; y++) p.px(sx, y, '#8a6c3c', .85); p.px((sx + 8) % 16, y0 + 1, '#6b4d2c', 1); } });
const barkLog = (n, c) => T(n, p => { for (let x = 0; x < 16; x++) { const k = [.8, .95, .7, 1.05, .85, .9, .75, 1][((x * 5) ^ (x >> 1)) & 7]; for (let y = 0; y < 16; y++) p.px(x, y, c, k * (.86 + p.r() * .28) * (p.r() < .08 ? .7 : 1)); } });
for (const w of WOODS) barkLog('log_' + w, LOGC[w]);
T('log_birch', p => { p.fill('#e6e4da', 6); for (let i = 0; i < 9; i++) { const x = p.r() * 14 | 0, y = p.r() * 15 | 0; p.rect(x, y, 2 + (p.r() * 3 | 0), 1, '#2a2a2a', 1); } speck(p, '#cfcdc3', 16, .9, 1); });
T('leaves_oak', p => { for (let i = 0; i < 256; i++) { if (p.r() < .13) continue; p.px(i & 15, i >> 4, '#9a9a9a', [.62, .78, .9, 1.04, 1.18][p.r() * 5 | 0]); } });
MCT('sandstone', '#dbd1a0', 5, p => { for (let x = 0; x < 16; x++) { p.px(x, 3, '#c7bc88'); p.px(x, 12, '#c7bc88'); } speck(p, '#cfc592', 12, .95, 1.05); });
T('sandstone_top', p => { p.fill('#dbd1a0', 5); speck(p, '#cfc592', 14, .95, 1.05); });
MCT('snow_block', '#f6fbfb', 3, p => speck(p, '#dfeaee', 10, .95, 1));
T('water', p => { p.fill('#2a5fd8', 8); });
/* ---------- terrain / biome blocks ---------- */
const NSB = (name, hard, tool, snd, o) => B(name, Object.assign({ hard, tool: tool || null, tier: 0, snd: snd || 'stone' }, o || {}));
T('podzol_top', p => { p.fill('#6b4a22', 10); speck(p, '#4e3416', 22, .8, 1); speck(p, '#8a6234', 14, 1, 1.1); });
T('podzol_side', p => { TEXFN.dirt(p); for (let x = 0; x < 16; x++) { const d = 2 + (p.r() * 2 | 0); for (let y = 0; y < d; y++) p.px(x, y, '#6b4a22', .8 + p.r() * .35); } });
T('mycelium_top', p => { p.fill('#7a6a80', 8); speck(p, '#9a8aa0', 22, 1, 1.12); speck(p, '#5e5064', 14, .85, 1); });
T('mycelium_side', p => { TEXFN.dirt(p); for (let x = 0; x < 16; x++) { const d = 2 + (p.r() * 2 | 0); for (let y = 0; y < d; y++) p.px(x, y, '#7a6a80', .85 + p.r() * .3); } });
MCT('coarse_dirt', '#77573a', 12, p => { for (let i = 0; i < 14; i++) blob(p, '#8c8c8c', p.r() * 14 | 0, p.r() * 14 | 0, 2, 2, .75); });
MCT('mud', '#3c3a40', 5, p => speck(p, '#4a4850', 14, 1, 1.1));
MCT('moss_block', '#5a7a2a', 14, p => { speck(p, '#6e9234', 28, 1, 1.15); speck(p, '#47621f', 20, .8, 1); });
T('tuff', p => { vor(p, 6, '#6b6c62', .35, false); speck(p, '#55564e', 18, .85, 1); });
T('calcite', p => { p.fill('#e0e0dc', 6); speck(p, '#c8c8c4', 14, .92, 1); });
T('dripstone_block', p => { p.fill('#866b5a', 8); for (let x = 0; x < 16; x += 3) for (let y = 0; y < 16; y++) p.px(x + (y % 5 === 0 ? 1 : 0), y, '#6e5646', 1); speck(p, '#9c8272', 12, 1, 1.1); });
T('basalt_top', p => { p.fill('#4a4a50', 6); speck(p, '#38383d', 16, .9, 1); });
T('basalt_side', p => { p.fill('#4c4c52', 6); for (let x = 0; x < 16; x += 2) for (let y = 0; y < 16; y++) p.px(x, y, '#3a3a40', .9 + p.r() * .2); });
T('blue_ice', p => { p.fill('#5a9af0', 10); speck(p, '#8cc0ff', 24, 1, 1.12); });
const TERRA = [['orange', '#a1532a'], ['yellow', '#ba8524'], ['red', '#8f3d2e'], ['brown', '#4d3323'], ['white', '#d1b2a1'], ['light_gray', '#876a61']];
for (const [n, c] of TERRA) { MCT('terracotta_' + n, c, 4, p => speck(p, c, 10, .94, 1.04)); NSB('terracotta_' + n, 1.25, 'pickaxe', 'stone', { tier: 1 }); }
NSB('podzol', .5, 'shovel', 'grass', { t: ['podzol_top', 'podzol_side', 'dirt'], drop: 'podzol' });
NSB('mycelium', .6, 'shovel', 'grass', { t: ['mycelium_top', 'mycelium_side', 'dirt'], drop: 'dirt' });
NSB('coarse_dirt', .5, 'shovel', 'grass'); NSB('mud', .5, 'shovel', 'grass'); NSB('moss_block', .1, 'shovel', 'grass', { tint: null });
NSB('tuff', 1.5, 'pickaxe', 'stone', { tier: 1 }); NSB('calcite', .75, 'pickaxe', 'stone', { tier: 1 }); NSB('dripstone_block', 1.5, 'pickaxe', 'stone', { tier: 1 });
NSB('basalt', 1.25, 'pickaxe', 'stone', { tier: 1, t: ['basalt_top', 'basalt_side', 'basalt_top'] });
NSB('blue_ice', 2.8, 'pickaxe', 'glass', { drop: null });
/* deepslate ore variants */
for (const o of ['coal', 'iron', 'copper', 'gold', 'redstone', 'lapis', 'diamond', 'emerald']) {
  const base = BLOCKS[ID[o + '_ore']]; const col = { coal: '#222', iron: '#d8b090', copper: '#d0763f', gold: '#f8d83a', redstone: '#e02a1a', lapis: '#2a46c0', diamond: '#5ee8e0', emerald: '#2ed06a' }[o];
  oreT('deepslate_' + o + '_ore', col, o === 'diamond' ? 5 : 7, '#4d4d52'); B('deepslate_' + o + '_ore', { hard: 4.5, tool: 'pickaxe', tier: base.tier, drop: base.drop === undefined ? o + '_ore' : base.drop });
}
brick('deepslate_bricks', '#44444a', '#2c2c30'); brick('tuff_bricks', '#6e6f66', '#4a4b44'); brick('prismarine_bricks', '#5fa898', '#3f7e70'); brick('polished_blackstone_bricks', '#2e2a31', '#1a171c');
brick('cinnabar_bricks', '#a8321e', '#7a2212'); brick('sulfur_bricks', '#c9b52a', '#9c8a14');
for (const n of ['deepslate_bricks', 'tuff_bricks', 'prismarine_bricks', 'polished_blackstone_bricks', 'cinnabar_bricks', 'sulfur_bricks']) NSB(n, 2, 'pickaxe', 'stone', { tier: 1 });
MCT('prismarine', '#63a897', 8, p => speck(p, '#4d8c7e', 20, .9, 1)); NSB('prismarine', 1.5, 'pickaxe', 'stone', { tier: 1 });
MCT('dark_prismarine', '#335d4e', 6); NSB('dark_prismarine', 1.5, 'pickaxe', 'stone', { tier: 1 });
T('sea_lantern', p => { p.fill('#c8e8dc', 8); p.rect(0, 0, 16, 1, '#8fb8aa'); p.rect(0, 15, 16, 1, '#8fb8aa'); p.rect(0, 0, 1, 16, '#8fb8aa'); p.rect(15, 0, 1, 16, '#8fb8aa'); p.rect(4, 4, 8, 8, '#e8fff4'); }); NSB('sea_lantern', .3, null, 'glass', { em: 15, drop: null });
/* sulfur caves + cinnabar */
T('sulfur_block', p => { p.fill('#d4c030', 12); speck(p, '#efe060', 30, 1, 1.12); speck(p, '#a8941a', 24, .8, 1); for (let i = 0; i < 5; i++) blob(p, '#f6ee80', p.r() * 13 | 0, p.r() * 13 | 0, 3, 2, 1); });
T('potent_sulfur', p => { p.fill('#e8d820', 10); speck(p, '#fff6a0', 36, 1, 1.15); for (let i = 0; i < 6; i++) blob(p, '#fffbc0', p.r() * 13 | 0, p.r() * 13 | 0, 2, 2, 1.05); speck(p, '#b8a010', 14, .8, 1); });
T('cinnabar', p => { p.fill('#b0301c', 10); speck(p, '#d84a2a', 28, 1, 1.12); speck(p, '#7e2010', 20, .8, 1); });
NSB('sulfur_block', 1.2, 'pickaxe', 'stone', { tier: 1 }); NSB('potent_sulfur', 1.2, 'pickaxe', 'stone', { tier: 1, em: 9 }); NSB('cinnabar', 1.5, 'pickaxe', 'stone', { tier: 1 });
T('sculk', p => { p.fill('#0d1f2a', 6); speck(p, '#16465a', 20, 1, 1.3); for (let i = 0; i < 6; i++) { const x = p.r() * 14 | 0, y = p.r() * 14 | 0; p.rect(x, y, 2, 2, '#2fd2d9', 1); } }); NSB('sculk', .6, 'hoe', 'grass', { em: 2 });
/* nether / fungus family */
T('netherrack_side', p => TEXFN.netherrack ? TEXFN.netherrack(p) : p.fill('#6b2d2d', 14));
const nyl = (n, top, side) => { T(n + '_top', p => { p.fill(top, 12); speck(p, shade(top, 1.25), 18, 1, 1); speck(p, shade(top, .7), 16, 1, 1); }); T(n + '_side', p => { p.fill('#6b2d2d', 14); for (let x = 0; x < 16; x++) { const d = 2 + (p.r() * 3 | 0); for (let y = 0; y < d; y++) p.px(x, y, top, .85 + p.r() * .3); } }); NSB(n, .4, 'pickaxe', 'stone', { tier: 1, t: [n + '_top', n + '_side', 'netherrack'], drop: 'netherrack' }); };
nyl('crimson_nylium', '#8a1f3a'); nyl('warped_nylium', '#177d78');
const stemT = (n, bark, rim) => { barkLog(n + '_side', bark); T(n + '_top', p => { p.fill(rim, 8); p.rect(2, 2, 12, 12, shade(rim, .8)); p.rect(5, 5, 6, 6, shade(rim, 1.1)); }); NSB(n, 2, 'axe', 'wood', { axis: true, t: [n + '_top', n + '_side', n + '_top'], flam: 0 }); };
stemT('crimson_stem', '#6e2a45', '#8a3a55'); stemT('warped_stem', '#2a5c62', '#3a7c78');
MCT('crimson_planks', '#6b344b', 5, p => { for (let y = 3; y < 16; y += 4) for (let x = 0; x < 16; x++) p.px(x, y, '#4e2335', 1); }); NSB('crimson_planks', 2, 'axe', 'wood');
MCT('warped_planks', '#2b6a6a', 5, p => { for (let y = 3; y < 16; y += 4) for (let x = 0; x < 16; x++) p.px(x, y, '#1e4e4e', 1); }); NSB('warped_planks', 2, 'axe', 'wood');
MCT('nether_wart_block', '#8a1018', 14, p => speck(p, '#b02028', 24, 1, 1.1)); NSB('nether_wart_block', 1, 'hoe', 'grass');
MCT('warped_wart_block', '#14766e', 14, p => speck(p, '#2ab0a0', 24, 1, 1.1)); NSB('warped_wart_block', 1, 'hoe', 'grass');
T('shroomlight', p => { p.fill('#f0902a', 12); for (let i = 0; i < 7; i++) blob(p, '#ffd078', p.r() * 13 | 0, p.r() * 13 | 0, 3, 3, 1); speck(p, '#c8601a', 14, .9, 1); }); NSB('shroomlight', 1, 'hoe', 'grass', { em: 15 });
MCT('soul_soil', '#4a3a30', 8, p => speck(p, '#33271f', 18, 1, 1)); NSB('soul_soil', .5, 'shovel', 'sand');
MCT('purpur_pillar_side', '#a77aa7', 5, p => { for (let x = 0; x < 16; x += 4) for (let y = 0; y < 16; y++) p.px(x, y, '#8d5f8d'); }); T('purpur_pillar_top', p => { p.fill('#a77aa7', 6); p.rect(2, 2, 12, 12, '#9468a0'); }); NSB('purpur_pillar', 1.5, 'pickaxe', 'stone', { tier: 1, axis: true, t: ['purpur_pillar_top', 'purpur_pillar_side', 'purpur_pillar_top'] });
T('bone_block_side', p => { p.fill('#e4e0d0', 6); for (let y = 3; y < 16; y += 8) p.rect(0, y, 16, 2, '#c8c4b0'); }); T('bone_block_top', p => { p.fill('#d8d4c0', 6); p.rect(3, 3, 10, 10, '#e8e4d4'); }); NSB('bone_block', 2, 'pickaxe', 'stone', { tier: 1, axis: true, t: ['bone_block_top', 'bone_block_side', 'bone_block_top'] });
/* corals */
const CORALS = [['tube', '#2f58d8'], ['brain', '#e068b8'], ['bubble', '#a024c0'], ['fire', '#d02a2a'], ['horn', '#e8c82a']];
for (const [n, c] of CORALS) {
  T(n + '_coral_block', p => { p.fill(c, 12); for (let i = 0; i < 30; i++) p.px(p.r() * 16, p.r() * 16, shade(c, .7), 1); speck(p, shade(c, 1.25), 20, 1, 1); }); NSB(n + '_coral_block', 1.5, 'pickaxe', 'stone', { tier: 1 });
  T(n + '_coral', p => { for (let s = 0; s < 3; s++) { const x0 = 3 + s * 4; for (let y = 15; y > 4 + s * 2; y--) { p.px(x0, y, c, .8 + p.r() * .4); if (y > 7) p.px(x0 + 1, y, c, .75 + p.r() * .3); } } for (let i = 0; i < 14; i++) p.px(2 + p.r() * 11, 3 + p.r() * 6, shade(c, 1.2), 1); });
  NSB(n + '_coral', 0, null, 'grass', { cross: true, sup: 'sea' });
}
MCT('dead_coral_block', '#7c7872', 8, p => speck(p, '#5e5a54', 18, 1, 1)); NSB('dead_coral_block', 1.5, 'pickaxe', 'stone', { tier: 1 });
plantT('seagrass', p => { for (const x of [3, 7, 11]) { const h = 6 + (p.r() * 7 | 0); for (let y = 15; y > 15 - h; y--) { p.px(x + (y % 4 === 0 ? 1 : 0), y, '#2a8a3a', .8 + p.r() * .4); p.px(x + 1, y, '#35a047', .8); } } });
plantT('kelp', p => { for (let y = 0; y < 16; y++) { p.px(7 + (y % 6 < 3 ? 0 : 1), y, '#4a8a2a', .85 + p.r() * .3); p.px(8 + (y % 6 < 3 ? 0 : 1), y, '#5aa23a', .9); if (y % 5 === 2) { p.px(5, y, '#4a8a2a'); p.px(10, y - 1, '#5aa23a'); } } });
NSB('seagrass', 0, null, 'grass', { cross: true, sway: true, sup: 'sea' }); NSB('kelp', 0, null, 'grass', { cross: true, sway: true, sup: 'sea' });
/* plants & ground cover */
plantT('fern', p => { for (let k = 0; k < 5; k++) { const a = (k - 2) * .45; for (let t = 0; t < 9; t++) { const x = 8 + Math.sin(a) * t * 1.1, y = 15 - t * 1.3; p.px(x, y, '#c0c0c0', .75 + p.r() * .4); if (t > 2) { p.px(x - 1, y + 1, '#c0c0c0', .7); p.px(x + 1, y + 1, '#c0c0c0', .7); } } } });
NSB('fern', 0, null, 'grass', { cross: true, tint: 'plant', sway: true, sup: 'ground', tool: 'shears_any', drop: null });
const FL2 = [['allium', '#b070e0', '#8040b0'], ['azure_bluet', '#e8e8f0', '#e8d040'], ['cornflower', '#4a6ae0', '#2a3a9a'], ['lily_of_the_valley', '#f4f4f4', '#d8e8d0'], ['oxeye_daisy', '#f8f8f8', '#f0c020'], ['tulip_red', '#d02a24', '#8a1410'], ['tulip_orange', '#e87a1a', '#b05a10'], ['tulip_pink', '#f0a0c0', '#c870a0'], ['tulip_white', '#f0f0e8', '#d0d0c0']];
for (const [n, c, c2] of FL2) { plantT(n, p => { stem(p, 7, '#3a7a2a', 15, 7); p.rect(5, 3, 5, 5, c); p.rect(6, 4, 3, 3, c2); if (n.startsWith('allium')) p.rect(4, 2, 7, 3, c); }); NSB(n, 0, null, 'grass', { cross: true, sway: true, sup: 'ground', drop: n }); }
plantT('sunflower', p => { stem(p, 7, '#3a8a2a', 15, 4); p.rect(4, 1, 8, 6, '#f2c418'); p.rect(6, 3, 4, 3, '#5a3a14'); p.px(5, 7, '#3a8a2a'); p.px(10, 7, '#3a8a2a'); }); NSB('sunflower', 0, null, 'grass', { cross: true, sway: true, sup: 'ground' });
plantT('pink_petals', p => { for (let i = 0; i < 14; i++) { p.px(2 + p.r() * 11, 10 + p.r() * 5, '#f4a8cc', .85 + p.r() * .25); } p.rect(4, 12, 2, 2, '#e880b0'); p.rect(10, 11, 2, 2, '#e880b0'); }); NSB('pink_petals', 0, null, 'grass', { cross: true, sup: 'ground' });
plantT('bamboo', p => { for (const x of [6, 9]) for (let y = 0; y < 16; y++) { p.px(x, y, y % 5 === 0 ? '#4a7a1a' : '#7aae2a', .85 + p.r() * .3); p.px(x + 1, y, '#5e9020'); } for (let i = 0; i < 4; i++) { p.px(10 + i, 3 + i, '#6cb02a'); p.px(5 - i, 6 + i, '#6cb02a'); } }); NSB('bamboo', 1, 'axe', 'wood', { cross: true, sway: true, sup: 'ground' });
plantT('sweet_berry_bush', p => { for (let i = 0; i < 90; i++) { const x = 2 + p.r() * 12, y = 5 + p.r() * 10; if (Math.abs(x - 8) < 7 - (15 - y) * .15) p.px(x, y, '#3a7a2a', .7 + p.r() * .5); } for (let i = 0; i < 6; i++) p.px(3 + p.r() * 10, 7 + p.r() * 7, '#d02a40', 1); }); NSB('sweet_berry_bush', 0, null, 'grass', { cross: true, sway: true, sup: 'ground', drop: null });
plantT('azalea', p => { stem(p, 7, '#6b4d2c', 15, 9); for (let i = 0; i < 100; i++) { const x = 2 + p.r() * 12, y = 2 + p.r() * 8; if (Math.hypot(x - 8, y - 6) < 5.2) p.px(x, y, '#5a8a3a', .75 + p.r() * .45); } }); NSB('azalea', 0, null, 'grass', { cross: true, sup: 'ground' });
plantT('flowering_azalea', p => { TEXFN.azalea(p); for (let i = 0; i < 12; i++) p.px(3 + p.r() * 10, 2 + p.r() * 8, '#e870b8', 1); }); NSB('flowering_azalea', 0, null, 'grass', { cross: true, sup: 'ground' });
plantT('shelf_mushroom', p => { p.rect(7, 8, 2, 7, '#8a6a4a'); p.rect(2, 4, 12, 3, '#c8782a', .95); p.rect(3, 7, 10, 1, '#9a5a1a'); p.rect(4, 10, 8, 2, '#d89a4a'); for (let i = 0; i < 8; i++) p.px(3 + p.r() * 10, 4 + p.r() * 2, '#f0b060', 1); }); NSB('shelf_mushroom', 0, null, 'grass', { cross: true, sup: 'ground' });
plantT('red_shrub', p => { for (let i = 0; i < 95; i++) { const x = 2 + p.r() * 12, y = 4 + p.r() * 11; if (Math.abs(x - 8) < (y - 2) * .5) p.px(x, y, ['#b02a20', '#c8442a', '#d8782a'][p.r() * 3 | 0], .75 + p.r() * .4); } p.rect(7, 11, 2, 5, '#5a3a22'); }); NSB('red_shrub', 0, null, 'grass', { cross: true, sway: true, sup: 'ground', drop: 'stick' });
plantT('glow_berries', p => { for (let y = 0; y < 12; y++) p.px(8, y, '#4a7a2a', .9); for (let i = 0; i < 5; i++) { const y = 3 + i * 2; p.rect(i % 2 ? 6 : 9, y, 2, 2, '#f0b020'); p.px(i % 2 ? 7 : 9, y, '#ffe070'); } }); NSB('glow_berries', 0, null, 'grass', { cross: true, em: 12, nc: true, drop: 'glow_berries' });
plantT('stalagmite', p => { for (let y = 15; y > 1; y--) { const w = Math.max(1, Math.round((15 - y) * -.2 + 5)); for (let x = 8 - w; x < 8 + w; x++) if (x >= 0) p.px(x, y, '#866b5a', .75 + p.r() * .5); } for (let y = 14; y > 3; y -= 3) p.rect(7, y, 2, 1, '#6e5646'); });
plantT('stalactite', p => { for (let y = 0; y < 14; y++) { const w = Math.max(1, Math.round(y * -.2 + 5)); for (let x = 8 - w; x < 8 + w; x++) p.px(x, y, '#866b5a', .75 + p.r() * .5); } for (let y = 1; y < 12; y += 3) p.rect(7, y, 2, 1, '#6e5646'); });
NSB('stalagmite', 1, 'pickaxe', 'stone', { cross: true, tier: 0, sup: 'solid_any' }); NSB('stalactite', 1, 'pickaxe', 'stone', { cross: true, tier: 0, sup: 'solid_any' });
plantT('sulfur_spike', p => { for (let y = 15; y > 0; y--) { const w = Math.max(1, Math.round((15 - y) * -.22 + 5.5)); for (let x = 8 - w; x < 8 + w; x++) p.px(x, y, ['#d8c42a', '#efe060', '#b09a1a'][(x + y) % 3], .85 + p.r() * .3); } }); NSB('sulfur_spike', 1, 'pickaxe', 'stone', { cross: true, tier: 0, sup: 'solid_any', em: 4 });
plantT('cobweb', p => { for (let i = 0; i < 16; i++) { p.px(i, i, '#e8e8e8'); p.px(15 - i, i, '#e8e8e8'); p.px(i, 8, '#dcdcdc'); p.px(8, i, '#dcdcdc'); } for (const r of [3, 6]) for (let a = 0; a < 40; a++) p.px(8 + Math.cos(a / 40 * 6.28) * r, 8 + Math.sin(a / 40 * 6.28) * r, '#d4d4d4'); }); NSB('cobweb', 4, 'sword', 'cloth', { cross: true, nc: true, drop: 'string' });
plantT('crimson_roots', p => { for (let k = 0; k < 6; k++) { const x0 = 2 + k * 2; for (let y = 15; y > 6 + (k % 3) * 2; y--) p.px(x0 + (y % 4 === 0 ? 1 : 0), y, '#c83a5a', .7 + p.r() * .4); } }); NSB('crimson_roots', 0, null, 'grass', { cross: true, sway: true, sup: 'ground' });
plantT('warped_roots', p => { for (let k = 0; k < 6; k++) { const x0 = 2 + k * 2; for (let y = 15; y > 6 + (k % 3) * 2; y--) p.px(x0 + (y % 4 === 0 ? 1 : 0), y, '#20b8a8', .7 + p.r() * .4); } }); NSB('warped_roots', 0, null, 'grass', { cross: true, sway: true, sup: 'ground' });
plantT('crimson_fungus', p => { p.rect(7, 9, 2, 6, '#c8a090'); p.rect(3, 4, 10, 5, '#b02a46'); p.rect(4, 3, 8, 1, '#d84a60'); p.px(5, 6, '#f0a070'); p.px(10, 7, '#f0a070'); }); NSB('crimson_fungus', 0, null, 'grass', { cross: true, sup: 'ground' });
plantT('warped_fungus', p => { p.rect(7, 9, 2, 6, '#b0c0b0'); p.rect(3, 4, 10, 5, '#1a8a8a'); p.rect(4, 3, 8, 1, '#30c0b0'); p.px(5, 6, '#e05040'); p.px(10, 7, '#e05040'); }); NSB('warped_fungus', 0, null, 'grass', { cross: true, sup: 'ground' });
plantT('chorus_plant', p => { p.rect(5, 0, 6, 16, '#7a5a8a'); p.rect(6, 1, 4, 14, '#9a7aaa'); p.rect(7, 2, 2, 12, '#b898c8'); }); NSB('chorus_plant', .4, 'axe', 'wood', { cross: true, drop: 'chorus_plant' });
plantT('chorus_flower', p => { p.rect(3, 3, 10, 10, '#c8a8d0'); p.rect(5, 5, 6, 6, '#e8d0f0'); p.rect(2, 7, 12, 2, '#a888b0'); }); NSB('chorus_flower', .4, 'axe', 'wood', { cross: true });
plantT('end_rod', p => { p.rect(7, 0, 2, 16, '#f4f4ec'); p.rect(7, 0, 2, 2, '#ffe8c0'); p.rect(6, 14, 4, 2, '#c8c0b0'); }); NSB('end_rod', 0, null, 'glass', { cross: true, em: 14 });
/* shapes: vine / moss carpet / leaf litter / panes / chains / campfire / barrel */
T('vine', p => { for (let i = 0; i < 70; i++) { const x = p.r() * 16, y = p.r() * 16; if ((x < 3 || x > 12 || y < 2 || p.r() < .15)) p.px(x, y, '#9a9a9a', .6 + p.r() * .5); } for (let y = 0; y < 16; y++) p.px(2 + (y % 4 < 2 ? 0 : 1), y, '#8a8a8a', .7); });
B('vine', Object.assign({}, { shape: 'ladder', t: ['vine'], hard: .2, tool: 'shears_any', snd: 'grass', sup: 'attach', cut: true, tint: 'plant', sway: true, drop: null, climb: true, lb: false }));
MCT('moss_carpet', '#5a7a2a', 14, p => speck(p, '#6e9234', 24, 1, 1.12)); NSB('moss_carpet', .1, null, 'grass', { shape: 'carpet', sup: 'solid', drop: 'moss_carpet' });
T('leaf_litter', p => { p.fill('#7a4a22', 14); for (let i = 0; i < 40; i++) p.px(p.r() * 16, p.r() * 16, ['#a8541a', '#c88a24', '#8a3a18', '#d8a030'][p.r() * 4 | 0], .85 + p.r() * .3); }); NSB('leaf_litter', .1, null, 'grass', { shape: 'carpet', sup: 'solid' });
T('glass_pane', p => { for (let i = 0; i < 16; i++) { p.px(7, i, '#cde', 1, 220); p.px(8, i, '#dff', 1, 220); } p.px(7, 3, '#fff'); p.px(8, 4, '#fff'); }); 
T('iron_bars', p => { for (let i = 0; i < 16; i++) { p.px(7, i, '#8a8d90'); p.px(8, i, '#b4b8bb'); p.px(i, 7, '#8a8d90'); p.px(i, 8, '#b4b8bb'); } });
T('chain', p => { for (let y = 0; y < 16; y++) { const k = y % 4 < 2; p.px(k ? 7 : 8, y, '#4a5258', .9); p.px(k ? 8 : 7, y, '#7a8690'); } });
SHAPES.pane = (m, nb) => { const r = [[.4375, 0, .4375, .5625, 1, .5625]]; const conn = q => { const o = nb(q[0], 0, q[1]); return o && (o.shape === 'pane' || (o.solid && o.op)); };
  if (conn([1, 0])) r.push([.5625, 0, .4375, 1, 1, .5625]); if (conn([-1, 0])) r.push([0, 0, .4375, .4375, 1, .5625]); if (conn([0, 1])) r.push([.4375, 0, .5625, .5625, 1, 1]); if (conn([0, -1])) r.push([.4375, 0, 0, .5625, 1, .4375]); return r; };
SHAPES.chain = () => [[.4375, 0, .4375, .5625, 1, .5625]];
SHAPES.campfire = () => [[0, 0, 0, 1, .4375, 1]];
B('glass_pane', { shape: 'pane', t: ['glass_pane'], cut: true, lb: false, hard: .3, snd: 'glass', drop: null }); B('iron_bars', { shape: 'pane', t: ['iron_bars'], cut: true, lb: false, hard: 5, tool: 'pickaxe', tier: 1, snd: 'stone' });
B('chain', { shape: 'chain', t: ['chain'], cut: true, lb: false, hard: 5, tool: 'pickaxe', tier: 1, snd: 'stone' });
T('campfire', p => { p.fill('#4a3a2a', 8); for (let x = 0; x < 16; x += 4) p.rect(x, 0, 3, 16, '#6e5030', .9); for (let i = 0; i < 6; i++) p.px(3 + p.r() * 10, p.r() * 16, '#2a2018', 1); }); T('campfire_top', p => { p.fill('#2a2018', 10); for (let i = 0; i < 20; i++) p.px(p.r() * 16, p.r() * 16, ['#e8541a', '#f8a42a', '#a02a0a'][p.r() * 3 | 0], 1); p.rect(2, 7, 12, 2, '#6e5030'); });
B('campfire', { shape: 'campfire', t: ['campfire_top', 'campfire', 'campfire'], hard: 2, tool: 'axe', snd: 'wood', em: 15, cut: true, lb: false });
T('barrel_top', p => { TEXFN.planks_oak(p); p.rect(2, 2, 12, 12, '#6b4d2c', .9); p.rect(3, 3, 10, 10, '#8a6a3c', .9); p.rect(5, 5, 6, 6, '#3b2a17'); }); T('barrel_side', p => { TEXFN.planks_oak(p); p.rect(0, 3, 16, 2, '#6a6a6a'); p.rect(0, 11, 16, 2, '#6a6a6a'); }); T('barrel_bottom', p => { TEXFN.planks_oak(p); });
B('barrel', { t: ['barrel_top', 'barrel_side', 'barrel_bottom'], hard: 2.5, tool: 'axe', snd: 'wood', tile: 'chest', use: 'chest' });
T('soul_lantern', p => { p.rect(5, 3, 6, 10, '#4a4a4a'); p.rect(6, 5, 4, 6, '#5ee8e8'); p.rect(6, 1, 4, 2, '#4a4a4a'); }); B('soul_lantern', { shape: 'lantern', t: ['soul_lantern'], hard: 3.5, tool: 'pickaxe', snd: 'stone', em: 10, sup: 'solid_or_top', cut: true });
T('tent_wool', p => { p.fill('#b8442a', 6); for (let x = 0; x < 16; x += 4) p.rect(x, 0, 2, 16, '#d8c8a8', 1); });
T('mushroom_stem', p => { p.fill('#e4dccc', 6); for (let x = 2; x < 16; x += 5) p.rect(x, 0, 1, 16, '#c8bea8'); });
T('red_mushroom_block', p => { p.fill('#c42a22', 8); for (let i = 0; i < 6; i++) blob(p, '#f4f0e8', p.r() * 13 | 0, p.r() * 13 | 0, 3, 3, 1); });
T('brown_mushroom_block', p => { p.fill('#8a6440', 8); for (let i = 0; i < 4; i++) blob(p, '#b08a5c', p.r() * 13 | 0, p.r() * 13 | 0, 3, 3, 1); });
NSB('mushroom_stem', .2, 'axe', 'wood', { drop: null }); NSB('red_mushroom_block', .2, 'axe', 'wood', { drop: 'red_mushroom' }); NSB('brown_mushroom_block', .2, 'axe', 'wood', { drop: 'brown_mushroom' });
RETEX.apply(); // apply imported texture pack after extended textures
/* ---------- finalise tables for everything added here ---------- */
for (let i = NB0; i < nextB; i++) { const b = BLOCKS[i]; OPQ[i] = b.op ? 1 : 0; LBK[i] = b.lb ? 1 : 0; EMT[i] = b.em || 0; SOL[i] = b.solid ? 1 : 0; if (ITEMS[i] && ITEMS[i].name !== 'bedrock') ITEM_LIST.push(ITEMS[i]); }
NB = nextB;
/* WATERLOGGED plants: kelp, seagrass and corals (sup:'sea') live inside a water voxel. WLOG[id]=1 makes the mesher, physics and camera treat the voxel as water + plant. */
const WLOG = new Uint8Array(2048); for (let i = 1; i < nextB; i++) { const b = BLOCKS[i]; if (b && b.sup === 'sea') WLOG[i] = 1; }
const isWet = id => id === WATER || WLOG[id] === 1;
for (const k of ['grass', 'podzol', 'mycelium', 'moss_block']) { }
const GROUND_SET = new Set(['grass', 'dirt', 'podzol', 'mycelium', 'coarse_dirt', 'moss_block', 'mud', 'sand', 'red_sand', 'snowy_grass', 'dirt_path', 'farmland', 'crimson_nylium', 'warped_nylium', 'netherrack', 'soul_soil', 'soul_sand', 'terracotta', 'terracotta_orange', 'terracotta_yellow', 'terracotta_red', 'terracotta_brown', 'terracotta_white', 'terracotta_light_gray', 'gravel', 'snow_block', 'sandstone', 'end_stone'].map(n => ID[n]));
