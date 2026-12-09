'use strict';
/* =====================================================================
   RECIPES, SMELTING, FUEL, BREWING, TRADES, LOOT
   ===================================================================== */
const RECIPES = [], TAGS = {};
function tag(n, list) { TAGS[n] = new Set(list.map(x => ID[x])); }
tag('planks', WOODS.map(w => 'planks_' + w)); tag('log', WOODS.map(w => 'log_' + w));
tag('cobble', ['cobblestone', 'blackstone', 'mossy_cobblestone', 'deepslate']); tag('wool', COLORS.map(c => 'wool_' + c[0])); tag('sand', ['sand', 'red_sand']);
const resKey = k => k === null ? null : (k[0] === '#' ? TAGS[k.slice(1)] : ID[k]);
function shaped(out, n, rows, key) {
  if (ID[out] == null) { console.warn('recipe output missing', out); return; }
  const h = rows.length, w = rows[0].length, cells = [];
  for (const r of rows) for (let i = 0; i < w; i++) { const ch = r[i] || ' '; if (ch === ' ') cells.push(null); else { const v = resKey(key[ch]); if (v == null) { console.warn('bad key', out, ch, key[ch]); return; } cells.push(v); } }
  RECIPES.push({ w, h, cells, out: ID[out], n });
}
function shapeless(out, n, list) {
  if (ID[out] == null) { console.warn('recipe output missing', out); return; }
  const l = list.map(resKey); if (l.some(v => v == null)) { console.warn('bad shapeless', out, list); return; }
  RECIPES.push({ list: l, out: ID[out], n });
}
const km = (k, s) => k instanceof Set ? k.has(s.id) : k === s.id;
function matchRecipe(grid, gw, gh) {
  let minx = 99, miny = 99, maxx = -1, maxy = -1, cnt = 0;
  for (let y = 0; y < gh; y++)for (let x = 0; x < gw; x++) if (grid[y * gw + x]) { cnt++; minx = Math.min(minx, x); maxx = Math.max(maxx, x); miny = Math.min(miny, y); maxy = Math.max(maxy, y); }
  if (!cnt) return null; const bw = maxx - minx + 1, bh = maxy - miny + 1; const cells = grid.filter(Boolean);
  for (const r of RECIPES) {
    if (r.list) {
      if (r.list.length !== cnt) continue; const used = new Set(); let ok = true;
      for (const k of r.list) { let f = -1; for (let i = 0; i < cells.length; i++) { if (!used.has(i) && km(k, cells[i])) { f = i; break; } } if (f < 0) { ok = false; break; } used.add(f); }
      if (ok) return r;
    } else {
      if (r.w !== bw || r.h !== bh) continue;
      for (let mir = 0; mir < 2; mir++) {
        let ok = true;
        for (let y = 0; y < bh && ok; y++)for (let x = 0; x < bw; x++) { const k = r.cells[y * bw + (mir ? bw - 1 - x : x)], s = grid[(miny + y) * gw + minx + x]; if (k === null) { if (s) { ok = false; break; } } else if (!(s && km(k, s))) { ok = false; break; } }
        if (ok) return r;
      }
    }
  }
  return null;
}
/* ---------- recipe definitions ---------- */
for (const w of WOODS) {
  const P = 'planks_' + w;
  shapeless(P, 4, ['log_' + w]); shaped('stairs_' + w, 4, ['P  ', 'PP ', 'PPP'], { P }); shaped('slab_' + w, 6, ['PPP'], { P }); shaped('fence_' + w, 3, ['PSP', 'PSP'], { P, S: 'stick' });
  shaped('door_' + w, 3, ['PP', 'PP', 'PP'], { P }); shaped('trapdoor_' + w, 2, ['PPP', 'PPP'], { P });
}
shaped('stick', 4, ['P', 'P'], { P: '#planks' }); shaped('crafting_table', 1, ['PP', 'PP'], { P: '#planks' }); shaped('chest', 1, ['PPP', 'P P', 'PPP'], { P: '#planks' });
shaped('furnace', 1, ['CCC', 'C C', 'CCC'], { C: '#cobble' }); shaped('blast_furnace', 1, ['III', 'IFI', 'SSS'], { I: 'iron_ingot', F: 'furnace', S: 'stone' });
shaped('smoker', 1, [' L ', 'LFL', ' L '], { L: '#log', F: 'furnace' });
shaped('torch', 4, ['C', 'S'], { C: 'coal', S: 'stick' }); shaped('torch', 4, ['C', 'S'], { C: 'charcoal', S: 'stick' });
shaped('sign', 3, ['PPP', 'PPP', ' S '], { P: '#planks', S: 'stick' }); shaped('ladder', 3, ['S S', 'SSS', 'S S'], { S: 'stick' });
shaped('bed', 1, ['WWW', 'PPP'], { W: '#wool', P: '#planks' });
shaped('bucket', 1, ['I I', ' I '], { I: 'iron_ingot' }); shaped('shears', 1, [' I', 'I '], { I: 'iron_ingot' }); shapeless('flint_and_steel', 1, ['iron_ingot', 'flint']);
shaped('bow', 1, [' ST', 'S T', ' ST'], { S: 'stick', T: 'string' }); shaped('arrow', 4, ['F', 'S', 'E'], { F: 'flint', S: 'stick', E: 'feather' });
shaped('fishing_rod', 1, ['  S', ' ST', 'S T'], { S: 'stick', T: 'string' }); shaped('glass_bottle', 3, ['G G', ' G '], { G: 'glass' });
shaped('bread', 1, ['WWW'], { W: 'wheat' }); shapeless('sugar', 1, ['sugar_cane']); shaped('paper', 3, ['CCC'], { C: 'sugar_cane' }); shapeless('book', 1, ['paper', 'paper', 'paper', 'leather']);
shaped('bookshelf', 1, ['PPP', 'BBB', 'PPP'], { P: '#planks', B: 'book' });
shaped('tnt', 1, ['GSG', 'SGS', 'GSG'], { G: 'gunpowder', S: '#sand' });
shaped('hopper', 1, ['I I', 'ICI', ' I '], { I: 'iron_ingot', C: 'chest' }); shaped('dispenser', 1, ['CCC', 'CBC', 'CRC'], { C: '#cobble', B: 'bow', R: 'redstone' }); shaped('dropper', 1, ['CCC', 'C C', 'CRC'], { C: '#cobble', R: 'redstone' });
shaped('piston', 1, ['PPP', 'CIC', 'CRC'], { P: '#planks', C: '#cobble', I: 'iron_ingot', R: 'redstone' }); shapeless('sticky_piston', 1, ['piston', 'string', 'sugar']);
shaped('repeater', 1, ['TRT', 'SSS'], { T: 'redstone_torch', R: 'redstone', S: 'stone' }); shaped('comparator', 1, [' T ', 'TQT', 'SSS'], { T: 'redstone_torch', Q: 'quartz', S: 'stone' });
shaped('redstone_torch', 1, ['R', 'S'], { R: 'redstone', S: 'stick' }); shaped('lever', 1, ['S', 'C'], { S: 'stick', C: 'cobblestone' });
shapeless('stone_button', 1, ['stone']); shapeless('wood_button', 1, ['#planks']); shaped('stone_pressure_plate', 1, ['SS'], { S: 'stone' }); shaped('wood_pressure_plate', 1, ['PP'], { P: '#planks' });
shaped('redstone_lamp', 1, [' R ', 'RGR', ' R '], { R: 'redstone', G: 'glowstone' }); shapeless('lantern', 1, ['torch', 'iron_ingot']);
shaped('enchanting_table', 1, [' B ', 'DOD', 'OOO'], { B: 'book', D: 'diamond', O: 'obsidian' }); shaped('anvil', 1, ['III', ' i ', 'iii'], { I: 'iron_block', i: 'iron_ingot' });
shaped('brewing_stand', 1, [' B ', 'CCC'], { B: 'blaze_rod', C: '#cobble' }); shaped('glowstone', 1, ['DD', 'DD'], { D: 'glowstone_dust' });
shaped('sandstone', 1, ['SS', 'SS'], { S: 'sand' }); shaped('red_sandstone', 1, ['SS', 'SS'], { S: 'red_sand' }); shaped('quartz_block', 1, ['QQ', 'QQ'], { Q: 'quartz' }); shaped('bricks', 1, ['BB', 'BB'], { B: 'brick' }); shaped('nether_bricks', 1, ['BB', 'BB'], { B: 'nether_brick' });
shaped('stone_bricks', 4, ['SS', 'SS'], { S: 'stone' }); shaped('cobblestone_wall', 6, ['CCC', 'CCC'], { C: 'cobblestone' }); shaped('clay', 1, ['CC', 'CC'], { C: 'clay_ball' }); shaped('hay_block', 1, ['WWW', 'WWW', 'WWW'], { W: 'wheat' });
shaped('purpur_block', 4, ['PP', 'PP'], { P: 'end_stone' }); shaped('end_stone_bricks', 4, ['SS', 'SS'], { S: 'end_stone' });
for (const m of SMATS) { shaped('stairs_' + m, 4, ['M  ', 'MM ', 'MMM'], { M: m }); shaped('slab_' + m, 6, ['MMM'], { M: m }); }
for (const [it, bl] of [['iron_ingot', 'iron_block'], ['gold_ingot', 'gold_block'], ['copper_ingot', 'copper_block'], ['diamond', 'diamond_block'], ['emerald', 'emerald_block'], ['lapis_lazuli', 'lapis_block'], ['redstone', 'redstone_block'], ['coal', 'coal_block'], ['netherite_ingot', 'netherite_block']]) {
  shaped(bl, 1, ['III', 'III', 'III'], { I: it }); shapeless(it, 9, [bl]);
}
shapeless('netherite_ingot', 1, ['netherite_scrap', 'netherite_scrap', 'netherite_scrap', 'netherite_scrap', 'gold_ingot', 'gold_ingot', 'gold_ingot', 'gold_ingot']);
shapeless('eye_of_ender', 1, ['ender_pearl', 'blaze_powder']); shapeless('blaze_powder', 2, ['blaze_rod']); shapeless('bone_meal', 3, ['bone']); shapeless('glowstone_dust', 4, ['glowstone']);
shapeless('golden_apple', 1, ['apple', 'gold_block']); shaped('golden_carrot', 1, ['GGG', 'GCG', 'GGG'], { G: 'gold_ingot', C: 'carrot' });
shaped('door_iron', 3, ['II', 'II', 'II'], { I: 'iron_ingot' }); shaped('melon', 1, ['MMM', 'MMM', 'MMM'], { M: 'melon_slice' }); shapeless('melon_slice', 9, ['melon']);
shaped('wool_white', 1, ['SS', 'SS'], { S: 'string' });
shaped('diorite', 2, ['CQ', 'QC'], { C: 'cobblestone', Q: 'quartz' }); shapeless('granite', 1, ['diorite', 'quartz']); shapeless('andesite', 2, ['diorite', 'cobblestone']);
shaped('mossy_cobblestone', 1, ['CS'], { C: 'cobblestone', S: 'sapling_oak' });
// dyes
const dyeFrom = { white: 'bone_meal', red: 'poppy', yellow: 'dandelion', light_blue: 'blue_orchid', black: 'coal', blue: 'lapis_lazuli', green: 'cactus' };
for (const c in dyeFrom) shapeless('dye_' + c, 1, [dyeFrom[c]]);
const mixes = [['orange', 'red', 'yellow'], ['pink', 'red', 'white'], ['lime', 'green', 'white'], ['gray', 'black', 'white'], ['light_gray', 'gray', 'white'], ['cyan', 'blue', 'green'], ['purple', 'blue', 'red'], ['magenta', 'purple', 'pink'], ['brown', 'red', 'green']];
for (const [o, a, b] of mixes) shapeless('dye_' + o, 2, ['dye_' + a, 'dye_' + b]);
for (const [n] of COLORS) {
  if (n !== 'white') shapeless('wool_' + n, 1, ['wool_white', 'dye_' + n]); shaped('carpet_' + n, 3, ['WW'], { W: 'wool_' + n });
  shaped('concrete_' + n, 8, ['SGS', 'GDG', 'SGS'], { S: '#sand', G: 'gravel', D: 'dye_' + n }); shaped('terracotta_' + n, 8, ['TTT', 'TDT', 'TTT'], { T: 'terracotta', D: 'dye_' + n });
  shaped('stained_glass_' + n, 8, ['GGG', 'GDG', 'GGG'], { G: 'glass', D: 'dye_' + n });
}
// tools & armor
const TKEY = { wood: '#planks', stone: '#cobble', copper: 'copper_ingot', iron: 'iron_ingot', gold: 'gold_ingot', diamond: 'diamond' };
const TPAT = { pickaxe: ['MMM', ' S ', ' S '], axe: ['MM', 'MS', ' S'], shovel: ['M', 'S', 'S'], hoe: ['MM', ' S', ' S'], sword: ['M', 'M', 'S'] };
for (const m in TKEY) for (const t in TPAT) shaped(m + '_' + t, 1, TPAT[t], { M: TKEY[m], S: 'stick' });
for (const t in TPAT) shapeless('netherite_' + t, 1, ['diamond_' + t, 'netherite_ingot']);
const APAT = { helmet: ['MMM', 'M M'], chestplate: ['M M', 'MMM', 'MMM'], leggings: ['MMM', 'M M', 'M M'], boots: ['M M', 'M M'] };
for (const m of ['leather', 'copper', 'iron', 'gold', 'diamond']) for (const t in APAT) shaped(m + '_' + t, 1, APAT[t], { M: m === 'leather' ? 'leather' : m === 'diamond' ? 'diamond' : m + '_ingot' });
for (const t in APAT) shapeless('netherite_' + t, 1, ['diamond_' + t, 'netherite_ingot']);

/* ---------- smelting ---------- */
const SMELT = {};
const sm = (a, b, kind, xp = .1, time = 10) => { if (ID[a] == null || ID[b] == null) { console.warn('smelt', a, b); return; } SMELT[ID[a]] = { out: ID[b], kind, xp, time }; };
for (const [a, b] of [['iron_ore', 'iron_ingot'], ['copper_ore', 'copper_ingot'], ['gold_ore', 'gold_ingot'], ['nether_gold_ore', 'gold_ingot'], ['ancient_debris', 'netherite_scrap'], ['coal_ore', 'coal'], ['diamond_ore', 'diamond'], ['redstone_ore', 'redstone'], ['lapis_ore', 'lapis_lazuli'], ['emerald_ore', 'emerald'], ['nether_quartz_ore', 'quartz']]) sm(a, b, 'ore', .7);
sm('sand', 'glass', 'misc'); sm('red_sand', 'glass', 'misc'); sm('cobblestone', 'stone', 'misc'); sm('clay_ball', 'brick', 'misc'); sm('clay', 'terracotta', 'misc'); sm('netherrack', 'nether_brick', 'misc'); sm('cactus', 'dye_green', 'misc');
for (const w of WOODS) sm('log_' + w, 'charcoal', 'misc', .15);
for (const [a, b] of [['beef', 'cooked_beef'], ['porkchop', 'cooked_porkchop'], ['chicken', 'cooked_chicken'], ['mutton', 'cooked_mutton'], ['cod', 'cooked_cod'], ['potato', 'baked_potato']]) sm(a, b, 'food', .35);
const FUEL = {}; const fu = (n, s) => { if (ID[n] != null) FUEL[ID[n]] = s; };
fu('coal', 80); fu('charcoal', 80); fu('coal_block', 800); fu('stick', 5); fu('blaze_rod', 120); fu('lava_bucket', 1000);
for (const w of WOODS) { fu('planks_' + w, 15); fu('log_' + w, 15); fu('sapling_' + w, 5); fu('slab_' + w, 7); fu('stairs_' + w, 15); fu('fence_' + w, 15); fu('door_' + w, 10); }
fu('crafting_table', 15); fu('chest', 15); fu('bookshelf', 15); fu('wood_pressure_plate', 15);
for (const m in TIERS) if (m === 'wood') for (const t in TOOLBASE) fu(m + '_' + t, 10);
/* ---------- brewing ---------- */
const BREW = {};
const br = (ing, from, to) => { const k = ID[ing]; (BREW[k] = BREW[k] || {})[ID[from]] = ID[to]; };
br('nether_wart', 'water_bottle', 'awkward_potion'); br('sugar', 'awkward_potion', 'potion_swiftness'); br('golden_carrot', 'awkward_potion', 'potion_night_vision');
br('bone_meal', 'awkward_potion', 'potion_healing'); br('ghast_tear', 'awkward_potion', 'potion_regeneration'); br('blaze_powder', 'awkward_potion', 'potion_strength');
br('magma', 'awkward_potion', 'potion_fire_resistance'); br('spider_eye', 'awkward_potion', 'potion_poison'); br('glowstone_dust', 'awkward_potion', 'potion_regeneration');
/* ---------- villager trades ---------- */
const TRADES = [
  { give: ['wheat', 20], get: ['emerald', 1] }, { give: ['carrot', 22], get: ['emerald', 1] }, { give: ['potato', 26], get: ['emerald', 1] }, { give: ['coal', 15], get: ['emerald', 1] },
  { give: ['rotten_flesh', 32], get: ['emerald', 1] }, { give: ['iron_ingot', 4], get: ['emerald', 1] },
  { give: ['emerald', 1], get: ['bread', 6] }, { give: ['emerald', 1], get: ['cooked_beef', 4] }, { give: ['emerald', 1], get: ['arrow', 16] }, { give: ['emerald', 2], get: ['golden_apple', 1] },
  { give: ['emerald', 3], get: ['iron_pickaxe', 1] }, { give: ['emerald', 3], get: ['iron_sword', 1] }, { give: ['emerald', 5], get: ['iron_chestplate', 1] }, { give: ['emerald', 8], get: ['diamond', 1] },
  { give: ['emerald', 4], get: ['bookshelf', 1] }, { give: ['emerald', 2], get: ['glass_bottle', 3] }, { give: ['emerald', 6], get: ['ender_pearl', 1] },
];
/* ---------- loot ---------- */
const LOOT = {
  village: [['bread', 1, 3, 4], ['iron_ingot', 1, 3, 3], ['wheat_seeds', 2, 6, 4], ['apple', 1, 3, 3], ['coal', 1, 4, 3], ['emerald', 1, 2, 1], ['carrot', 1, 4, 3], ['torch', 3, 8, 3]],
  dungeon: [['bone', 1, 4, 4], ['gunpowder', 1, 3, 3], ['string', 1, 4, 3], ['iron_ingot', 1, 3, 3], ['redstone', 2, 6, 3], ['gold_ingot', 1, 2, 2], ['bread', 1, 2, 2], ['diamond', 1, 1, .5], ['iron_sword', 1, 1, .4], ['bucket', 1, 1, .5]],
  temple: [['diamond', 1, 3, 2], ['emerald', 1, 3, 2], ['gold_ingot', 2, 5, 3], ['iron_ingot', 2, 5, 3], ['bone', 2, 6, 3], ['rotten_flesh', 2, 5, 3], ['ender_pearl', 1, 1, .6], ['golden_apple', 1, 1, .5]],
  mine: [['coal', 2, 6, 4], ['iron_ingot', 1, 3, 3], ['redstone', 2, 5, 3], ['lapis_lazuli', 2, 6, 3], ['bread', 1, 3, 2], ['diamond', 1, 1, .3], ['iron_pickaxe', 1, 1, .5], ['torch', 4, 10, 3]],
  nether: [['gold_ingot', 2, 6, 3], ['iron_ingot', 1, 4, 3], ['diamond', 1, 3, 1], ['quartz', 2, 8, 3], ['netherite_scrap', 1, 1, .3], ['obsidian', 2, 6, 2], ['golden_apple', 1, 1, .5], ['nether_wart', 2, 5, 2]],
  stronghold: [['ender_pearl', 1, 2, 2], ['iron_ingot', 1, 4, 3], ['apple', 1, 3, 3], ['bread', 1, 3, 3], ['diamond', 1, 2, 1], ['eye_of_ender', 1, 1, .4], ['redstone', 2, 5, 2]],
  bonus: [['oak_log_dummy', 0, 0, 0]],
};
function genLoot(rnd, kind, n, size = 27) {
  const tab = LOOT[kind], out = new Array(size).fill(null); let tot = 0; for (const e of tab) tot += e[3];
  if (kind === 'bonus') {
    const give = [['log_oak', 12], ['planks_oak', 16], ['apple', 4], ['bread', 6], ['torch', 8], ['wood_pickaxe', 1], ['wood_axe', 1], ['stone_sword', 1], ['coal', 6], ['wheat_seeds', 4], ['crafting_table', 1], ['cooked_beef', 8], ['sapling_oak', 2], ['water_bucket', 1]];
    give.forEach((g, i) => { out[i] = mkStack(ID[g[0]], g[1]); }); return out;
  }
  for (let i = 0; i < n; i++) {
    let r = rnd() * tot, e = tab[0]; for (const t of tab) { r -= t[3]; if (r <= 0) { e = t; break; } }
    if (ID[e[0]] == null) continue; let slot = Math.floor(rnd() * size), tries = 0; while (out[slot] && tries++ < 30) slot = Math.floor(rnd() * size);
    const st = mkStack(ID[e[0]], e[1] + Math.floor(rnd() * (e[2] - e[1] + 1))); out[slot] = st;
  }
  return out;
}
