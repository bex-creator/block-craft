const X = require('./harness.cjs'); const { World, ID, BLOCKS, SEA, WH, BI } = X;
const seed = +process.argv[2] || 12345, genV = +process.argv[3] || 2, R = +process.argv[4] || 8, ox = +process.argv[5] || 0, oz = +process.argv[6] || 0;
const w = new World(seed, 0, { genV, noSave: true });
const cnt = {}, bio = {}; let t0 = Date.now(), n = 0, tiles = 0;
const watch = ['amethyst_block', 'amethyst_cluster', 'calcite', 'water', 'lava', 'shroomlight', 'magma', 'gravel', 'diamond_ore', 'deepslate_diamond_ore', 'iron_ore', 'coal_ore', 'gold_ore', 'emerald_ore', 'chest', 'stalagmite', 'moss_block', 'sculk', 'dead_bush', 'log_acacia', 'basalt'];
for (let cx = ox - R; cx <= ox + R; cx++) for (let cz = oz - R; cz <= oz + R; cz++) {
  w.genChunk({ cx, cz, data: null }); const c = w.chunk(cx, cz); n++; tiles += c.tiles.size;
  for (let i = 0; i < c.blocks.length; i++) { const id = c.blocks[i]; if (id) { const nm = BLOCKS[id].name; if (watch.includes(nm)) cnt[nm] = (cnt[nm] || 0) + 1; } }
  for (let i = 0; i < 256; i++) bio[BI[c.biome[i]].key] = (bio[BI[c.biome[i]].key] || 0) + 1;
}
const dt = Date.now() - t0;
console.log(`seed ${seed} genV ${genV}: ${n} chunks in ${dt}ms (${(dt / n).toFixed(1)} ms/chunk), tiles ${tiles}`);
console.log(JSON.stringify(cnt));
console.log(Object.entries(bio).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => k + ':' + v).join(' '));
