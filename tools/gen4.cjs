const X = require('./harness.cjs'); const { World } = X;
for (const seed of [12345, 777, 4242]) {
  const w = new World(seed, 0, { genV: 2, noSave: true }); const out = [];
  for (let ax = -10; ax <= 10; ax++) for (let az = -10; az <= 10; az++) { const v = w.villageLayout(ax, az); if (v) out.push({ v, ax, az }); }
  console.log(seed, out.length, 'villages;', out.slice(0, 3).map(o => `${o.v.size}/${o.v.style} @${o.v.px},${o.v.pz} b${o.v.builds.length} f${o.v.farms.length} t${o.v.towers.length}`).join(' | '));
  if (out[0]) { const v = out[0].v; let ok = 0, sp = 0, tiles = 0, t0 = Date.now(); for (let cx = (v.px >> 4) - 4; cx <= (v.px >> 4) + 4; cx++) for (let cz = (v.pz >> 4) - 4; cz <= (v.pz >> 4) + 4; cz++) { w.genChunk({ cx, cz, data: null }); const c = w.chunk(cx, cz); tiles += c.tiles.size; sp += c.spawns.filter(s => s.type === 'villager').length; ok++; } console.log('  drew', ok, 'chunks, villagers', sp, 'tiles', tiles, (Date.now() - t0) + 'ms'); }
}
// structure census over a broad region
const w = new World(777, 0, { genV: 2, noSave: true }); let cnt = { castle: 0 }; const names = {};
for (let cx = -10; cx < 10; cx++) for (let cz = -10; cz < 10; cz++) { w.genChunk({ cx, cz, data: null }); const c = w.chunk(cx, cz); for (const [k, t] of c.tiles) { const nm = t.mob ? 'spawner:' + t.mob : 'chest'; names[nm] = (names[nm] || 0) + 1; } }
console.log(JSON.stringify(names));
