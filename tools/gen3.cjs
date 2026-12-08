const X = require('./harness.cjs'); const { World, ID, BLOCKS, SEA, BI } = X;
const seed = +process.argv[2] || 12345, R = +process.argv[3] || 20;
const w = new World(seed, 0, { genV: 2, noSave: true }); const sp = {}; let nv = 0, chests = 0, t0 = Date.now(), n = 0; const bio = {};
const types = {};
for (let cx = -R; cx < R; cx++) for (let cz = -R; cz < R; cz++) {
  w.genChunk({ cx, cz, data: null }); const c = w.chunk(cx, cz); n++;
  for (const s of c.spawns) sp[s.type] = (sp[s.type] || 0) + 1; chests += c.tiles.size;
  for (const v of [w.villageLayout(Math.floor(cx / 11), Math.floor(cz / 11))]) if (v) types[v.px + ',' + v.pz] = v.size + ' ' + v.style + ' b' + v.builds.length + ' f' + v.farms.length + ' t' + v.towers.length;
}
console.log(n, 'chunks', ((Date.now() - t0) / n).toFixed(1), 'ms/chunk; tiles', chests); console.log('spawns', JSON.stringify(sp)); console.log('villages', JSON.stringify(types));
