'use strict';
/* =====================================================================
   CONTENT EXTENSION (loaded after recipes.js, before world.js)
   - decorative building blocks (polished stones, brick variants, amethyst crystals)
   - workstations (smithing / fletching / cartography tables, lectern, composter) + redstone observer
   - emerald tool tier, new foods + agriculture recipes, profession trades, extra loot tables
   Everything is registered through the same B()/IT()/shaped() helpers the base game uses.
   ===================================================================== */
const NBX = nextB;
const sp2 = (p, c, n, a = .85, b = 1.1) => p.dots(c, n, a, b);
const base = (n, fb) => p => { if (TEXFN[n]) TEXFN[n](p); else p.fill(fb, 8); };
T('polished_andesite', p => { p.fill('#898a89', 5); p.rect(0, 0, 16, 1, '#9a9b9a', 1); p.rect(0, 15, 16, 1, '#76777a', 1); sp2(p, '#7a7b7a', 10); });
T('polished_granite', p => { p.fill('#a06a58', 6); p.rect(0, 0, 16, 1, '#b07a68', 1); p.rect(0, 15, 16, 1, '#8a5a48', 1); sp2(p, '#8a5444', 10); });
T('polished_diorite', p => { p.fill('#c4c4c6', 5); p.rect(0, 0, 16, 1, '#d4d4d6', 1); p.rect(0, 15, 16, 1, '#a8a8aa', 1); sp2(p, '#9a9a9c', 10); });
T('smooth_stone', p => { p.fill('#9a9a9a', 3); p.rect(0, 15, 16, 1, '#858585', 1); });
T('mossy_stone_bricks', p => { base('stone_bricks', '#7a7a7a')(p); for (let i = 0; i < 40; i++) p.px(p.r() * 16, p.r() * 16, '#4c8a34', .7 + p.r() * .5); });
T('cracked_stone_bricks', p => { base('stone_bricks', '#7a7a7a')(p); for (let i = 0; i < 3; i++) { let x = p.r() * 14 | 0, y = p.r() * 14 | 0; for (let k = 0; k < 7; k++) { p.px(x, y, '#444444', 1); x += p.r() < .5 ? 1 : 0; y += p.r() < .7 ? 1 : 0; } } });
T('chiseled_stone_bricks', p => { p.fill('#7b7b7b', 6); p.rect(1, 1, 14, 14, '#5e5e5e', 1); p.rect(2, 2, 12, 12, '#8a8a8a', 1); p.rect(5, 5, 6, 6, '#6e6e6e', 1); });
T('amethyst_block', p => { p.fill('#8a5cc2', 14); sp2(p, '#b48ae8', 26, 1, 1.12); sp2(p, '#6a3fa0', 16, .85, 1); });
T('amethyst_cluster', p => { for (const [x, h] of [[3, 9], [6, 13], [9, 10], [11, 7], [7, 5]]) for (let y = 0; y < h; y++) { p.px(x, 15 - y, y > h - 3 ? '#d8b8ff' : '#a070e0', .9 + p.r() * .2); p.px(x + 1, 15 - y, '#7a48b8', .9 + p.r() * .2); } });
T('smithing_table_top', p => { p.fill('#3a3a42', 8); p.rect(1, 1, 14, 14, '#4a4a54', 1); p.rect(3, 3, 10, 10, '#2a2a30', 1); });
T('smithing_table_side', p => { base('planks_dark_oak', '#4a3520')(p); p.rect(0, 0, 16, 4, '#3a3a42', 1); p.rect(3, 6, 4, 5, '#9a9aa2', 1); p.rect(9, 6, 4, 2, '#7a7a82', 1); });
T('fletching_table_top', p => { base('planks_birch', '#c8b878')(p); p.rect(2, 2, 12, 12, '#e8e0c8', .9); for (let i = 0; i < 6; i++) p.px(3 + i * 2, 4 + (i % 3) * 3, '#b04030', 1); });
T('fletching_table_side', p => { base('planks_birch', '#c8b878')(p); p.rect(0, 0, 16, 3, '#8a6c3c', 1); p.rect(4, 6, 8, 2, '#d8d0b8', 1); p.rect(6, 9, 4, 4, '#a09060', 1); });
T('cartography_table_top', p => { p.fill('#c8a868', 8); p.rect(2, 2, 12, 12, '#e8d8a8', 1); p.rect(4, 5, 8, 1, '#8a6a3a', 1); p.rect(6, 9, 5, 1, '#8a6a3a', 1); });
T('cartography_table_side', p => { base('planks_oak', '#a8864f')(p); p.rect(0, 0, 16, 3, '#6a4a2a', 1); p.rect(3, 6, 10, 6, '#e8d8a8', 1); p.rect(5, 8, 6, 1, '#8a6a3a', 1); });
T('lectern_top', p => { base('planks_oak', '#a8864f')(p); p.rect(2, 2, 12, 12, '#a8864f', 1); p.rect(3, 5, 10, 7, '#e8e0c8', 1); p.rect(8, 5, 1, 7, '#8a6a3a', 1); });
T('lectern_side', p => { base('planks_oak', '#a8864f')(p); p.rect(0, 0, 16, 2, '#6a4a2a', 1); p.rect(5, 4, 6, 12, '#8a6a3a', .9); });
T('composter_top', p => { p.fill('#5a3a1a', 10); p.rect(2, 2, 12, 12, '#3a2810', 1); sp2(p, '#6a8a2a', 12); });
T('composter_side', p => { base('planks_oak', '#a8864f')(p); p.rect(0, 0, 16, 2, '#6a4a2a', 1); p.rect(2, 12, 12, 2, '#6a8a2a', .9); });
T('observer_front', p => { p.fill('#6a6a6a', 6); p.rect(3, 4, 10, 6, '#3a3a3a', 1); p.rect(5, 5, 2, 4, '#e84030', 1); p.rect(9, 5, 2, 4, '#e84030', 1); });
T('observer_side', p => { p.fill('#757575', 6); sp2(p, '#656565', 12); p.rect(0, 0, 16, 2, '#5a5a5a', 1); p.rect(0, 14, 16, 2, '#5a5a5a', 1); });
T('observer_top', p => { p.fill('#707070', 6); p.rect(6, 0, 4, 16, '#555555', 1); });
T('observer_back', p => { p.fill('#707070', 6); p.rect(4, 4, 8, 8, '#4a4a4a', 1); p.rect(7, 7, 2, 2, '#e84030', 1); });
for (const [n, h] of [['polished_andesite', 1.5], ['polished_granite', 1.5], ['polished_diorite', 1.5], ['smooth_stone', 2], ['mossy_stone_bricks', 1.5], ['cracked_stone_bricks', 1.5], ['chiseled_stone_bricks', 1.5]]) NSB(n, h, 'pickaxe', 'stone', { tier: 1 });
for (const n of ['polished_andesite', 'polished_granite', 'polished_diorite', 'mossy_stone_bricks']) { B('stairs_' + n, { shape: 'stairs', t: [n], hard: 2, tool: 'pickaxe', tier: 1 }); B('slab_' + n, { shape: 'slab', t: [n], hard: 2, tool: 'pickaxe', tier: 1, slabOf: n }); }
NSB('amethyst_block', 1.5, 'pickaxe', 'stone', { tier: 1, em: 4 });
NSB('amethyst_cluster', .6, 'pickaxe', 'stone', { cross: true, em: 7, sup: 'solid', tier: 0, drop: 'amethyst_shard' });
NSB('smithing_table', 2.5, 'axe', 'wood', { t: ['smithing_table_top', 'smithing_table_side', 'planks_dark_oak'], use: 'craft' });
NSB('fletching_table', 2.5, 'axe', 'wood', { t: ['fletching_table_top', 'fletching_table_side', 'planks_birch'], use: 'craft' });
NSB('cartography_table', 2.5, 'axe', 'wood', { t: ['cartography_table_top', 'cartography_table_side', 'planks_oak'], use: 'craft' });
NSB('lectern', 2.5, 'axe', 'wood', { t: ['lectern_top', 'lectern_side', 'planks_oak'], use: 'lectern' });
NSB('composter', 1.5, 'axe', 'wood', { t: ['composter_top', 'composter_side', 'planks_oak'], use: 'composter' });
B('observer', { t: ['observer_top', 'observer_side', 'observer_back'], front: 'observer_front', fm: '6', hard: 3, tool: 'pickaxe', tier: 1, rs: 'observer', pbase: 'observer' });
for (let i = NBX; i < nextB; i++) { const b = BLOCKS[i]; OPQ[i] = b.op ? 1 : 0; LBK[i] = b.lb ? 1 : 0; EMT[i] = b.em || 0; SOL[i] = b.solid ? 1 : 0; if (ITEMS[i] && ITEMS[i].name !== 'bedrock' && !ITEM_LIST.includes(ITEMS[i])) ITEM_LIST.push(ITEMS[i]); }
NB = nextB;
/* ---------- items: crystals, emerald tier, foods ---------- */
const ITX0 = nextI;
IT('amethyst_shard', 'gem', '#b48ae8', {});
IT('bowl', 'blob', '#8a6a3a', {}, { g: '#8a6a3a' });
IT('sweet_berries', 'blob', '#c02a3a', { food: { h: 2, s: 1.2 }, place: 'sweet_berry_bush' }, { g: '#c02a3a' });
IT('pumpkin_pie', 'blob', '#d8782a', { food: { h: 8, s: 4.8 } }, { g: '#d8782a' });
IT('mushroom_stew', 'blob', '#a87a5a', { stack: 1, food: { h: 6, s: 7.2, bowl: 1 } }, { g: '#a87a5a' });
IT('vegetable_stew', 'blob', '#d8982a', { stack: 1, food: { h: 10, s: 12, bowl: 1 } }, { g: '#d8982a' });
IT('berry_jam_bread', 'blob', '#a02a4a', { food: { h: 7, s: 7.8 } }, { g: '#a02a4a' });
IT('glow_salve', 'bottle', '#b48ae8', { food: { h: 1, s: 0, salve: 1 }, stack: 16 });
IT('cooked_mushroom', 'blob', '#9a6a3a', { food: { h: 3, s: 3.6 } }, { g: '#9a6a3a' });
const EMT_TIER = { lvl: 3, spd: 7, dur: 420, dmg: 2.4, c: '#2ecc5f' }; TIERS.emerald = EMT_TIER;
for (const t in TOOLBASE) IT('emerald_' + t, t, EMT_TIER.c, { stack: 1, tool: { type: t, lvl: EMT_TIER.lvl, spd: EMT_TIER.spd, dur: EMT_TIER.dur, dmg: TOOLBASE[t] + EMT_TIER.dmg, mat: 'emerald' } }, { h: '#8b5a2b' });
for (let i = ITX0; i < nextI; i++) if (ITEMS[i] && !ITEM_LIST.includes(ITEMS[i])) ITEM_LIST.push(ITEMS[i]);
{ const b = ID.sweet_berry_bush != null ? BLOCKS[ID.sweet_berry_bush] : null; if (b && !b.drop) b.drop = 'sweet_berries'; }
/* ---------- recipes ---------- */
shaped('amethyst_block', 1, ['AA', 'AA'], { A: 'amethyst_shard' });
for (const [o, s] of [['polished_andesite', 'andesite'], ['polished_granite', 'granite'], ['polished_diorite', 'diorite']]) shaped(o, 4, ['SS', 'SS'], { S: s });
for (const n of ['polished_andesite', 'polished_granite', 'polished_diorite', 'mossy_stone_bricks']) { shaped('stairs_' + n, 4, ['X  ', 'XX ', 'XXX'], { X: n }); shaped('slab_' + n, 6, ['XXX'], { X: n }); }
shaped('chiseled_stone_bricks', 1, ['S', 'S'], { S: 'slab_stone_bricks' });
shapeless('mossy_stone_bricks', 1, ['stone_bricks', 'moss_block']); shapeless('mossy_stone_bricks', 1, ['stone_bricks', 'vine']);
shaped('smithing_table', 1, ['II', 'PP', 'PP'], { I: 'iron_ingot', P: '#planks' });
shaped('fletching_table', 1, ['FF', 'PP', 'PP'], { F: 'flint', P: '#planks' });
shaped('cartography_table', 1, ['PP', 'BB', 'BB'], { P: 'paper', B: '#planks' });
shaped('lectern', 1, ['SSS', ' B ', ' S '], { S: 'slab_oak', B: 'bookshelf' });
shaped('composter', 1, ['F F', 'F F', 'FFF'], { F: 'fence_oak' });
shaped('observer', 1, ['CCC', 'RRQ', 'CCC'], { C: '#cobble', R: 'redstone', Q: 'quartz' });
shaped('bowl', 4, ['P P', ' P '], { P: '#planks' });
shapeless('mushroom_stew', 1, ['bowl', 'red_mushroom', 'brown_mushroom']);
shapeless('vegetable_stew', 1, ['bowl', 'carrot', 'potato', 'beetroot']);
if (ID.egg != null) shapeless('pumpkin_pie', 1, ['pumpkin', 'sugar', 'egg']); else shapeless('pumpkin_pie', 1, ['pumpkin', 'sugar', 'wheat']);
shapeless('berry_jam_bread', 1, ['bread', 'sweet_berries', 'sweet_berries', 'sugar']);
shapeless('glow_salve', 2, ['glass_bottle', 'glow_berries', 'amethyst_shard']);
shapeless('stained_glass_purple', 4, ['glass', 'glass', 'glass', 'glass', 'amethyst_shard']);
shapeless('bone_meal', 3, ['bone_block']);
for (const [t, rows] of [['pickaxe', ['EEE', ' S ', ' S ']], ['axe', ['EE ', 'ES ', ' S ']], ['shovel', ['E', 'S', 'S']], ['hoe', ['EE ', ' S ', ' S ']], ['sword', ['E', 'E', 'S']]]) shaped('emerald_' + t, 1, rows, { E: 'emerald', S: 'stick' });
sm('brown_mushroom', 'cooked_mushroom', 'food', .25); sm('red_mushroom', 'cooked_mushroom', 'food', .1); sm('stone', 'smooth_stone', 'misc'); sm('stone_bricks', 'cracked_stone_bricks', 'misc'); sm('amethyst_block', 'amethyst_shard', 'misc', .1);
fu('bowl', 5); fu('lectern', 15); fu('composter', 15); fu('fletching_table', 15); fu('cartography_table', 15); fu('smithing_table', 15);
/* ---------- profession trades (villagers pick a list from their workstation) ---------- */
const PROF_TRADES = {
  farmer: [{ give: ['wheat', 20], get: ['emerald', 1] }, { give: ['carrot', 22], get: ['emerald', 1] }, { give: ['sweet_berries', 24], get: ['emerald', 1] }, { give: ['emerald', 1], get: ['bread', 6] }, { give: ['emerald', 1], get: ['pumpkin_pie', 3] }, { give: ['emerald', 2], get: ['vegetable_stew', 2] }, { give: ['emerald', 1], get: ['wheat_seeds', 12] }, { give: ['emerald', 4], get: ['golden_carrot', 3] }],
  librarian: [{ give: ['paper', 24], get: ['emerald', 1] }, { give: ['book', 4], get: ['emerald', 1] }, { give: ['emerald', 4], get: ['bookshelf', 1] }, { give: ['emerald', 2], get: ['paper', 8] }, { give: ['emerald', 5], get: ['lectern', 1] }, { give: ['emerald', 9], get: ['enchanting_table', 1] }, { give: ['emerald', 1], get: ['glass_bottle', 3] }],
  toolsmith: [{ give: ['coal', 15], get: ['emerald', 1] }, { give: ['iron_ingot', 4], get: ['emerald', 1] }, { give: ['emerald', 3], get: ['iron_pickaxe', 1] }, { give: ['emerald', 3], get: ['iron_axe', 1] }, { give: ['emerald', 2], get: ['iron_shovel', 1] }, { give: ['emerald', 13], get: ['diamond_pickaxe', 1] }, { give: ['emerald', 5], get: ['emerald_pickaxe', 1] }],
  armorer: [{ give: ['coal', 15], get: ['emerald', 1] }, { give: ['iron_ingot', 4], get: ['emerald', 1] }, { give: ['emerald', 5], get: ['iron_chestplate', 1] }, { give: ['emerald', 3], get: ['iron_helmet', 1] }, { give: ['emerald', 4], get: ['iron_leggings', 1] }, { give: ['emerald', 2], get: ['iron_boots', 1] }, { give: ['emerald', 14], get: ['diamond_chestplate', 1] }],
  butcher: [{ give: ['beef', 14], get: ['emerald', 1] }, { give: ['porkchop', 7], get: ['emerald', 1] }, { give: ['chicken', 14], get: ['emerald', 1] }, { give: ['emerald', 1], get: ['cooked_beef', 5] }, { give: ['emerald', 1], get: ['cooked_porkchop', 5] }, { give: ['emerald', 1], get: ['cooked_chicken', 5] }, { give: ['emerald', 2], get: ['mushroom_stew', 2] }],
  fletcher: [{ give: ['stick', 32], get: ['emerald', 1] }, { give: ['string', 20], get: ['emerald', 1] }, { give: ['feather', 24], get: ['emerald', 1] }, { give: ['emerald', 1], get: ['arrow', 16] }, { give: ['emerald', 2], get: ['bow', 1] }, { give: ['emerald', 3], get: ['fishing_rod', 1] }],
  cartographer: [{ give: ['paper', 24], get: ['emerald', 1] }, { give: ['emerald', 2], get: ['torch', 24] }, { give: ['emerald', 4], get: ['lantern', 2] }, { give: ['emerald', 6], get: ['ender_pearl', 1] }, { give: ['emerald', 3], get: ['glow_salve', 1] }, { give: ['emerald', 2], get: ['stained_glass_light_blue', 4] }],
  cleric: [{ give: ['rotten_flesh', 32], get: ['emerald', 1] }, { give: ['gold_ingot', 3], get: ['emerald', 1] }, { give: ['emerald', 1], get: ['redstone', 4] }, { give: ['emerald', 1], get: ['lapis_lazuli', 2] }, { give: ['emerald', 5], get: ['potion_healing', 1] }, { give: ['emerald', 6], get: ['ender_pearl', 1] }],
  mason: [{ give: ['clay_ball', 10], get: ['emerald', 1] }, { give: ['stone', 20], get: ['emerald', 1] }, { give: ['emerald', 1], get: ['stone_bricks', 10] }, { give: ['emerald', 1], get: ['polished_andesite', 4] }, { give: ['emerald', 1], get: ['bricks', 5] }, { give: ['emerald', 2], get: ['chiseled_stone_bricks', 4] }, { give: ['emerald', 3], get: ['amethyst_block', 1] }],
  nitwit: [{ give: ['emerald', 1], get: ['bread', 2] }],
};
const PROF_BLOCK = { farmer: 'composter', librarian: 'lectern', toolsmith: 'smithing_table', armorer: 'blast_furnace', butcher: 'smoker', fletcher: 'fletching_table', cartographer: 'cartography_table', cleric: 'brewing_stand', mason: 'stone_bricks' };
const PROF_COLOR = { farmer: 0x7bbf3a, librarian: 0xe8e0c8, toolsmith: 0x6a6a72, armorer: 0xb8b8b8, butcher: 0xd8c0b0, fletcher: 0xc8b878, cartographer: 0xd8c898, cleric: 0x9a60c8, mason: 0x8a8a8a, nitwit: 0x4a7a4a };
Object.assign(LOOT, {
  castle: [['iron_ingot', 2, 6, 4], ['gold_ingot', 1, 4, 3], ['bread', 2, 5, 3], ['iron_sword', 1, 1, .6], ['iron_chestplate', 1, 1, .4], ['diamond', 1, 2, .7], ['emerald', 1, 3, 1], ['arrow', 6, 16, 3], ['bow', 1, 1, .4], ['amethyst_shard', 2, 6, 1.5], ['book', 1, 2, 1]],
  bunker: [['coal', 3, 8, 3], ['iron_ingot', 2, 5, 3], ['redstone', 3, 8, 3], ['gunpowder', 2, 6, 3], ['cooked_beef', 3, 6, 3], ['iron_pickaxe', 1, 1, .5], ['diamond', 1, 2, .6], ['observer', 1, 2, .6], ['torch', 6, 14, 3]],
  monument: [['gold_ingot', 3, 8, 3], ['emerald', 2, 5, 2], ['diamond', 1, 3, 1.2], ['amethyst_shard', 3, 8, 2], ['sea_lantern', 1, 3, 1], ['prismarine', 4, 10, 2], ['golden_apple', 1, 2, .6], ['emerald_pickaxe', 1, 1, .3]],
  watchtower: [['arrow', 4, 12, 4], ['bread', 1, 3, 3], ['iron_ingot', 1, 3, 2], ['string', 2, 5, 3], ['feather', 2, 6, 3], ['bow', 1, 1, .4], ['torch', 3, 8, 3], ['coal', 2, 5, 2]],
  ruins: [['clay_ball', 2, 6, 3], ['gold_ingot', 1, 3, 2], ['emerald', 1, 2, 1], ['coal', 1, 4, 3], ['stick', 2, 6, 3], ['bone', 1, 3, 2], ['book', 1, 1, .8], ['diamond', 1, 1, .3]],
  treasure: [['diamond', 2, 5, 2], ['emerald', 3, 8, 3], ['gold_ingot', 4, 10, 4], ['amethyst_shard', 4, 10, 3], ['golden_apple', 1, 2, 1], ['ender_pearl', 1, 3, 1], ['netherite_scrap', 1, 1, .3], ['emerald_sword', 1, 1, .3], ['iron_ingot', 4, 9, 3]],
  farm: [['wheat_seeds', 3, 8, 4], ['carrot', 2, 6, 3], ['potato', 2, 6, 3], ['sweet_berries', 3, 8, 3], ['bread', 1, 4, 3], ['pumpkin_pie', 1, 2, 1], ['bone_meal', 2, 6, 3]],
});
for (const k of ['castle', 'bunker', 'monument', 'watchtower', 'ruins', 'treasure', 'farm']) LOOT[k] = LOOT[k].filter(e => ID[e[0]] != null);
