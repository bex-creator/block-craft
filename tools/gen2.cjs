const X = require('./harness.cjs'); const { World, ID, BLOCKS, SEA, WH, BI, BIOME } = X;
const w = new World(+process.argv[2] || 777, 0, { genV: 2, noSave: true });
let t0 = Date.now(); for (let i = 0; i < 2000; i++) w.column(i * 7, i * 3); console.log('column ms each', (Date.now() - t0) / 2000);
const rare = ['shattered_spires', 'volcanic_highlands', 'glowfen', 'amethyst_steppe']; const found = {}; let spots = {};
for (let x = -6000; x < 6000; x += 24) for (let z = -6000; z < 6000; z += 24) { const b = w.column(x, z).bi; const k = BI[b].key; if (rare.includes(k)) { found[k] = (found[k] || 0) + 1; spots[k] = spots[k] || [x, z]; } }
console.log('rare biome samples (of 250000):', found, spots);
