process.env.FILES = 'utils.js,blocks.js,blocks_ext.js,recipes.js,content_ext.js,world.js,biomes.js,worldgen.js,structures.js,terrain_ext.js,structures_ext.js,redstone.js,render.js,entities.js,mobmodels.js,mobs.js,player.js,ui.js,save.js,net.js,audio.js,redstone_ext.js,life_ext.js,main.js,net_ext.js,fx_ext.js';
const X = require('./harness.cjs'); const ev = globalThis.__ev || (s => X.__ev(s));
const E = s => require('vm').runInContext(s, X.__ctx || undefined);
let ok = 0, bad = 0; const T = (n, f) => { try { const r = f(); console.log('PASS', n, r === undefined ? '' : JSON.stringify(r)); ok++; } catch (e) { console.log('FAIL', n, e.stack.split('\n').slice(0, 4).join(' | ')); bad++; } };
const w = new X.World(2024, 0, { genV: 2, noSave: true });
T('dims 1,2 gen', () => { for (const d of [1, 2]) { const q = new X.World(2024, d, { genV: 2, noSave: true }); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) q.genChunk({ cx: i, cz: j, data: null }); } });
for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) w.genChunk({ cx: i, cz: j, data: null });
T('infinite water', () => { const ID = X.ID, y = 120; w.set(2, y, 2, 0); for (const [a, b] of [[2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3]]) { w.set(a, y - 1, b, ID.stone); } w.set(2, y, 2, X.WATER, 0); w.set(4, y, 2, X.WATER, 0); w.set(3, y, 2, X.WATER, 1); w.fluidTick(3, y, 2, X.WATER); return w.getMeta(3, y, 2); });
T('fluid edge sched', () => { w.sched(0, 60, 0, .1); return w.ticks.size > 0; });
const R = require('vm');
T('observer pulse', () => { const ID = X.ID, y = 110; w.rs = new X.Redstone(w); for (let x = 0; x < 6; x++) for (let yy = y - 1; yy <= y + 1; yy++) w.set(x, yy, 6, 0, 0, false); w.set(1, y, 6, ID.observer, 0, false); w.rs.comps.set('1,' + y + ',6', [1, y, 6]); w.set(2, y, 6, ID.stone, 0, true); const m = w.getMeta(1, y, 6); const em = w.rs.emit(1, y, 6, 0, y, 6); for (let i = 0; i < 4; i++) w.rs.step(0, 0); return { pulse: !!(m & 8), emitBack: em, after: w.getMeta(1, y, 6) & 8 }; });
T('mob ai ticks', () => { const { G, Mob } = X; G.world = w; G.diff = 2; G.dayF = 1; G.dayTime = 3000; G.rain = 0; G.player = { x: 0, y: 70, z: 0, mode: 'survival', hurt() { }, dir: () => [0, 0, 1], heldId: () => 0, eye: () => [0, 71.6, 0] }; const grp = { add() { }, remove() { } }; G.rend = { emit() { }, under: false, gFx: grp, gSolid: grp, gMob: grp, gMobs: grp, gTrans: grp }; G.sfx = () => { }; G.toast = () => { }; G.spawnItem = () => { }; G.mobs = []; const out = {};
  for (const t of ['zombie', 'villager', 'cow', 'cod', 'skeleton', 'wolf', 'sheep', 'creeper', 'spider']) { const m = new Mob(t, 10 + Math.random(), 70, 10); G.mobs.push(m); }
  G.world.surfaceY = () => 70; for (let f = 0; f < 120; f++) { G.dayTime = 3000 + f * 150; for (const m of G.mobs) m.update(.05); } for (const m of G.mobs) out[m.type] = [Math.round(m.x), Math.round(m.z), m.prof || ''].join(','); return out; });
T('villager trades by profession', () => { return Object.keys(X.PROF_TRADES).length; });
console.log(ok, 'pass', bad, 'fail'); process.exit(0);
