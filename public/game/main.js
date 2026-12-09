'use strict';
/* =====================================================================
   MAIN: settings, audio, menus, game lifecycle, dimensions, loop, commands, multiplayer glue
   ===================================================================== */
const DEFKEYS = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', sneak: 'ShiftLeft', sprint: 'ControlLeft', inventory: 'KeyE', drop: 'KeyQ', offhand: 'KeyF', chat: 'KeyT', debug: 'F3' };
const KEYLABEL = { forward: 'Move Forward', back: 'Move Back', left: 'Strafe Left', right: 'Strafe Right', jump: 'Jump / Fly Up', sneak: 'Sneak / Fly Down', sprint: 'Sprint', inventory: 'Inventory', drop: 'Drop Item', offhand: 'Swap Offhand', chat: 'Chat', debug: 'Debug (F3)' };
let CFG = { rd: 8, gfx: 'high', up: 'off', sharp: 50, fov: 70, sens: 50, vol: 80, mus: 60, clouds: true, particles: true, bob: true, invert: false, nightVision: false, keys: Object.assign({}, DEFKEYS) };
try { const s = JSON.parse(localStorage.getItem('voxelands.cfg') || '{}'); CFG = Object.assign(CFG, s); CFG.keys = Object.assign({}, DEFKEYS, s.keys || {}); } catch (e) { }
if (!['off', 'quality', 'balanced', 'performance', 'ultra'].includes(CFG.up)) CFG.up = 'off'; CFG.sharp = clamp(+CFG.sharp || 0, 0, 100);
const saveCfg = () => { try { localStorage.setItem('voxelands.cfg', JSON.stringify(CFG)); } catch (e) { } };
const G = { input: { keys: new Set(), mouse: [false, false, false], down(c) { return this.keys.has(c); } }, mobs: [], items: [], projs: [], tnts: [], remote: new Map(), diff: 2, dayF: 1, rain: 0, dayTime: 1000, running: false, paused: false, pointerLocked: false, net: new Net(), fps: 60, frames: 0, fpsT: 0 };
window.G = G;
const snd = new Sound(); G.sfx = (n, s) => snd.play(n, s);
const audioState = () => {
  const W = G.world, P = G.player; if (!G.running || !W || !P) return { running: false, paused: false };
  const sky = W.light(Math.floor(P.x), Math.floor(P.y + 1), Math.floor(P.z)) >> 4;
  return { running: true, paused: !!G.paused, dim: W.dim, dayF: G.dayF, rain: G.rain, under: !!G.rend.under, outdoors: sky >= 11, y: P.y };
};
['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, () => snd.init(), { passive: true })); // browsers only allow audio after a gesture
/* ---------- main-menu panorama: a real generated world rendered by the game renderer ---------- */
const Pano = {
  W: null, t: 0, active: false, faded: false, px: 0, pz: 0, py: 70,
  pick(W) { // choose a scenic spot (water + relief, lush biome) using only the terrain noise functions
    let best = null, bs = -1e9; const rnd = rng32(777);
    for (let gx = -12; gx <= 12; gx++) for (let gz = -12; gz <= 12; gz++) {
      const x = gx * 28, z = gz * 28, h0 = W.colH(x, z); if (h0 < SEA + 3 || h0 > SEA + 28) continue;
      const bio = W.biomeOf(x, z, h0); if (!BI[bio] || BI[bio].snow || BI[bio].dry || BI[bio].cave || h0 <= SEA + 3) continue;
      let wet = 0, hmin = 1e9, hmax = -1e9; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283, r = 22 + (k % 3) * 14, h = W.colH(x + Math.cos(a) * r, z + Math.sin(a) * r); if (h < SEA) wet++; hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); }
      const sc = Math.min(wet / 16, .4) * 70 + Math.min(hmax - hmin, 26) + (BI[bio].trees ? 12 : 0) + rnd() * 3; if (sc > bs) { bs = sc; best = [x, z, h0]; }
    }
    return best || [0, 0, SEA + 10];
  },
  start() {
    const R = G.rend; const W = this.W = new World(90210, 0, { fetch: async () => null, noSave: true });
    W.onMesh = (c, g) => { c.meshed = true; R.setChunk(c, g); }; W.onUnload = c => R.removeChunk(c);
    const [x, z, h] = this.pick(W); this.px = x + .5; this.pz = z + .5; this.py = Math.max(h, SEA) + 19; this.t = Math.random() * 40; this.active = true; this.faded = false;
    R.handOn = false; R.gl.style.transition = 'none'; R.gl.style.opacity = 0;
  },
  stop() {
    if (!this.active) { const R0 = G.rend; if (R0) { R0.gl.style.transition = 'none'; R0.gl.style.opacity = 1; R0.handOn = true; } return; }
    const R = G.rend, W = this.W; W.disposed = true; for (const c of [...W.chunks.values()]) R.removeChunk(c); W.chunks.clear(); this.W = null; this.active = false;
    R.gl.style.transition = 'none'; R.gl.style.opacity = 1; R.handOn = true; R.setWetState(0, 0); R.fogN = CFG.rd * 16 * .45; R.fogF = CFG.rd * 16 * .93;
  },
  frame(dt) {
    const R = G.rend; if (!R) return; if (!this.active) this.start(); const W = this.W, PR = Math.min(CFG.rd, 7); this.t += dt;
    R.fogN = PR * 16 * .45; R.fogF = PR * 16 * .93; W.update(this.px, this.pz, PR, 12);
    if (!this.faded) { let n = 0; for (const c of W.chunks.values()) if (c.meshed) n++; if (n > 55) { this.faded = true; R.gl.style.transition = 'opacity 2.2s ease'; R.gl.style.opacity = 1; } }
    const cam = R.cam, yaw = this.t * .035 + .6, bob = Math.sin(this.t * .21);
    cam.position.set(this.px, this.py + bob * 1.2, this.pz); cam.rotation.order = 'YXZ'; cam.rotation.set(-.13 + Math.sin(this.t * .13) * .035, yaw, Math.sin(this.t * .09) * .008);
    cam.fov = 64; cam.updateProjectionMatrix(); R.under = false;
    const dayT = 2200 + Math.sin(this.t * .02) * 900; R.updateSky(dayT, 0, false, 0, false, false, dt); G.dayF = R.dayF;
    R.render(dt, { rain: 0, snowy: false, moving: false, handLight: 1, dmg: 0, world: null });
  },
};
function fadeFromBlack() { const e = $('fade'); e.style.transition = 'none'; e.style.opacity = 1; void e.offsetWidth; e.style.transition = 'opacity 1.1s ease'; e.style.opacity = 0; }
G.stepSound = P => { const b = BLOCKS[G.world.get(Math.floor(P.x), Math.floor(P.y - .2), Math.floor(P.z))]; G.sfx('step', b ? b.snd : 'stone'); };
G.toast = t => G.ui.toast(t);
/* ---------- helpers ---------- */
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
function showLoading(text, p) { $('scr-loading').classList.remove('hidden'); $('load-text').textContent = text; $('load-bar').style.width = (p * 100) + '%'; const tips = ['Tip: Hold the mouse to mine. Different blocks need different tools.', 'Tip: Throw Eyes of Ender to find the stronghold.', 'Tip: Torches keep monsters from spawning.', 'Tip: Water + lava makes obsidian.', 'Tip: Press F3 for debug info.', 'Tip: Sleep in a bed at night to skip it.']; $('load-tip').textContent = tips[Math.floor(Math.random() * tips.length)]; }
function hideLoading() { $('scr-loading').classList.add('hidden'); }
function hideMenus() { document.querySelectorAll('.screen').forEach(s => { if (s.id !== 'scr-container') s.classList.add('hidden'); }); }
function showMenu(id) { hideMenus(); $(id).classList.remove('hidden'); }
/* ---------- world creation ---------- */
function fetchChunk(dim, cx, cz) {
  if (G.guest) return G.net.requestChunk(dim, cx, cz).then(o => G.net.decodeChunk(o));
  return DB.getChunk(G.meta.id, dim, cx, cz);
}
/* Biome Size: slider step 1..5 -> noise stretch factor. Worlds created before genV 3 keep the classic scale (1) so saved chunks never seam. */
const BIOME_SCALES = [.6, 1, 1.75, 2.6, 3.6], BIOME_LABELS = ['Tiny', 'Small', 'Large', 'Huge', 'Giant'];
const biomeScaleOf = m => (m.genV || 1) >= 3 ? BIOME_SCALES[clamp((m.biomeSize || 3) - 1, 0, 4)] : 1;
function makeWorld(dim) {
  const W = new World(G.meta.seed, dim, { fetch: (cx, cz) => fetchChunk(dim, cx, cz), noSave: G.guest, genV: G.meta.genV || 1, biomeScale: biomeScaleOf(G.meta) }); W.rs = new Redstone(W);
  W.onMesh = (c, g) => { c.meshed = true; G.rend.setChunk(c, g); }; W.onUnload = c => G.rend.removeChunk(c);
  W.onSave = c => { DB.putChunk(G.meta.id, dim, c.cx, c.cz, W.serialize(c)); c.mod = false; };
  W.onGen = (c, fresh) => { if (fresh && !G.guest) for (const s of c.spawns) spawnMob(s.type, s.x, s.y, s.z); c.spawns = []; };
  W.onDrop = (x, y, z, d) => { for (const [n, c] of d) if (ID[n] != null) spawnItem(x + .5, y + .5, z + .5, mkStack(ID[n], c)); };
  W.onSpill = (x, y, z, t) => { if (t.items) for (const s of t.items) if (s) spawnItem(x + .5, y + .5, z + .5, s); };
  W.onDispense = (x, y, z, st, d, isDisp) => { if (isDisp && st.id === ID.arrow) G.shootArrow(x, y, z, d[0] * 20, d[1] * 20 + 2, d[2] * 20, 4, null); else if (isDisp && st.id === ID.tnt) primeTNT(Math.floor(x), Math.floor(y), Math.floor(z)); else spawnItem(x, y, z, st, d[0] * 3, d[1] * 3 + 1, d[2] * 3); G.sfx('click'); };
  W.onTNT = (x, y, z) => primeTNT(x, y, z); W.onFizz = () => G.sfx('fizz'); W.onSmelt = xp => { if (G.player && Math.random() < xp * 2) G.player.addXp(1); };
  W.onSpawner = (x, y, z, t, dt) => { const P = G.player; if (Math.hypot(P.x - x, P.z - z) > 16 || Math.abs(P.y - y) > 10 || G.guest) return; t.t += dt; if (t.t > 4) { t.t = 0; if (G.diff === 0) return; let n = 0; for (const m of G.mobs) if (Math.hypot(m.x - x, m.z - z) < 8) n++; if (n < 5) { const sx = x + .5 + rand(-3, 3), sz = z + .5 + rand(-3, 3); if (!G.world.get(Math.floor(sx), Math.floor(y), Math.floor(sz)) && !G.world.get(Math.floor(sx), Math.floor(y) + 1, Math.floor(sz))) { spawnMob(t.mob, sx, y, sz); G.rend.emit(sx, y + 1, sz, [.6, .3, 1], 8, 2, .1, .6, -2); } } } };
  return W;
}
G.spawnItem = (x, y, z, st, vx, vy, vz) => { if (!st || st.n <= 0) return; const e = new ItemEntity(x, y, z, cloneS(st), vx, vy, vz); G.items.push(e); if (G.items.length > 260) { const o = G.items.shift(); o.remove(); } };
function spawnItem(...a) { G.spawnItem(...a); }
function spawnMob(type, x, y, z) { if (G.mobs.length > 130 || !MOBDEF[type]) return null; const m = new Mob(type, x, y, z); G.mobs.push(m); return m; }
G.spawnMob = spawnMob;
G.shootArrow = (x, y, z, vx, vy, vz, dmg, owner) => { const p = new Proj('arrow', x, y, z, vx, vy, vz, owner, dmg); G.projs.push(p); G.sfx('bow'); };
G.shootFireball = (x, y, z, vx, vy, vz, owner, big) => { G.projs.push(new Proj('fire', x, y, z, vx, vy, vz, owner, 3, big)); G.sfx('fuse'); };
G.shootProj = (type, x, y, z, vx, vy, vz, owner, dmg) => { G.projs.push(new Proj(type, x, y, z, vx, vy, vz, owner, dmg)); };
function primeTNT(x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(.98, .98, .98), new THREE.MeshBasicMaterial({ color: 0xcc2222 })); mesh.position.set(x + .5, y + .5, z + .5); G.rend.gFx.add(mesh); G.tnts.push({ x: x + .5, y: y + .5, z: z + .5, vy: 3, t: 3.5, mesh }); G.sfx('fuse');
}
G.primeTNT = primeTNT;
G.explode = (x, y, z, r, breakBlocks = true, src, fire) => {
  const W = G.world, P = G.player; G.sfx('explode'); G.rend.emit(x, y, z, [.9, .85, .8], 40, 8, .3, 1.2, 2); G.rend.emit(x, y, z, [1, .6, .1], 24, 6, .25, .8, -1);
  if (breakBlocks) { const R = Math.ceil(r); for (let dx = -R; dx <= R; dx++)for (let dy = -R; dy <= R; dy++)for (let dz = -R; dz <= R; dz++) { const d = Math.hypot(dx, dy, dz); if (d > r * (.75 + Math.random() * .3)) continue; const bx = Math.floor(x) + dx, by = Math.floor(y) + dy, bz = Math.floor(z) + dz, id = W.get(bx, by, bz); if (!id) continue; const b = BLOCKS[id]; if (b.hard < 0 || b.hard > 20 || b.liquid) continue; if (id === ID.tnt) { W.set(bx, by, bz, 0); primeTNT(bx, by, bz); G.tnts[G.tnts.length - 1].t = .4 + Math.random() * .6; continue; } if (Math.random() < .3) { const dr = dropsOf(b, W.getMeta(bx, by, bz), Math.random); for (const [n, c] of dr) if (ID[n] != null) spawnItem(bx + .5, by + .5, bz + .5, mkStack(ID[n], c)); } W.set(bx, by, bz, fire && Math.random() < .3 ? ID.fire : 0, 0); } }
  else if (fire) { for (let i = 0; i < 6; i++) { const bx = Math.floor(x) + randi(-1, 1), by = Math.floor(y) + randi(-1, 1), bz = Math.floor(z) + randi(-1, 1); if (W.get(bx, by, bz) === 0 && OPQ[W.get(bx, by - 1, bz)]) W.set(bx, by, bz, ID.fire, 0); } }
  const dmgAt = (ex, ey, ez) => { const d = Math.hypot(ex - x, ey - y, ez - z); return d < r * 2 ? (1 - d / (r * 2)) * r * 8 : 0; };
  const pd = dmgAt(P.x, P.y + 1, P.z); if (pd > 0 && !P.dead) P.hurt(pd, x, z, 'explosion', 9);
  for (const m of G.mobs) { if (m === src || m.dead) continue; const d = dmgAt(m.x, m.y + m.h / 2, m.z); if (d > 0) m.hurt(d, x, z, null, 9); }
};
G.entityOnPlate = (x, y, z, wood) => { const P = G.player; const inB = (e, hw) => Math.abs(e.x - (x + .5)) < .45 + hw && Math.abs(e.z - (z + .5)) < .45 + hw && e.y < y + .5 && e.y + (e.h || .3) > y; if (inB(P, .3)) return true; for (const m of G.mobs) if (!m.dead && inB(m, m.w / 2)) return true; if (wood) for (const it of G.items) if (!it.dead && inB(it, 0)) return true; return false; };
G.sleep = () => { G.dayTime = 0; G.rainTarget = 0; G.rain = 0; G.toast('You slept through the night'); G.player.heal(0); };
G.checkEndPortal = (x, y, z) => {
  const W = G.world, E = ID.end_portal_frame;
  for (let cx = x - 4; cx <= x + 4; cx++)for (let cz = z - 4; cz <= z + 4; cz++) {
    let ok = true; for (let k = -1; k <= 1 && ok; k++)for (const [dx, dz] of [[k, -2], [k, 2], [-2, k], [2, k]]) { if (W.get(cx + dx, y, cz + dz) !== E || !W.getMeta(cx + dx, y, cz + dz)) { ok = false; break; } }
    if (ok) { for (let dx = -1; dx <= 1; dx++)for (let dz = -1; dz <= 1; dz++)W.set(cx + dx, y, cz + dz, ID.end_portal, 0, false); G.toast('The End Portal opens!'); G.sfx('explode'); return; }
  }
};
G.tryPortal = (x, y, z) => {
  const W = G.world;
  for (const a of [0, 1]) {
    const dx = a === 0 ? 1 : 0, dz = a === 0 ? 0 : 1, O = ID.obsidian; let by = y; while (by > 1 && W.get(x, by - 1, z) === 0) by--; if (W.get(x, by - 1, z) !== O) continue;
    let lx = x, lz = z; while (W.get(lx - dx, by, lz - dz) === 0 && W.get(lx - dx, by - 1, lz - dz) === O) { lx -= dx; lz -= dz; } if (W.get(lx - dx, by, lz - dz) !== O) continue;
    let w = 0; while (w < 22 && W.get(lx + dx * w, by, lz + dz * w) === 0 && W.get(lx + dx * w, by - 1, lz + dz * w) === O) w++; if (w < 2 || W.get(lx + dx * w, by, lz + dz * w) !== O) continue;
    let h = 0, bad = false; while (h < 22) { let free = true; for (let i = 0; i < w; i++) if (W.get(lx + dx * i, by + h, lz + dz * i) !== 0) free = false; if (!free) break; if (W.get(lx - dx, by + h, lz - dz) !== O || W.get(lx + dx * w, by + h, lz + dz * w) !== O) { bad = true; break; } h++; }
    if (bad || h < 3) continue; let top = true; for (let i = 0; i < w; i++) if (W.get(lx + dx * i, by + h, lz + dz * i) !== O) top = false; if (!top) continue;
    for (let i = 0; i < w; i++)for (let j = 0; j < h; j++)W.set(lx + dx * i, by + j, lz + dz * i, ID.nether_portal, a === 0 ? 0 : 1, false); return true;
  } return false;
};
G.onDragonDead = m => {
  G.meta.dragonDead = true; G.ui.boss(null); const W = G.world; for (let dx = -1; dx <= 1; dx++)for (let dz = -1; dz <= 1; dz++) W.set(dx, 64, dz, ID.end_portal, 0, false); W.set(0, 65, 0, ID.fire, 0);
  G.player.addXp(400); G.toast('The Ender Dragon has been defeated!'); ['★ You have defeated the Ender Dragon! ★', 'The exit portal has opened at the centre of the island.', 'Congratulations — you beat VOXELANDS!'].forEach(t => G.ui.chat(t)); G.sfx('level'); G.rend.emit(m.x, m.y, m.z, [.8, .4, 1], 60, 10, .4, 2, 0);
};
G.onPlayerDeath = (msg, lvl) => { $('death-msg').textContent = 'You ' + msg; $('death-score').textContent = 'Score: ' + (lvl * 10 + Math.floor(G.player.stats.mined / 5)); G.ui.closeScreen(true); $('scr-death').classList.remove('hidden'); G.releasePointer(); };
G.releasePointer = () => { if (document.pointerLockElement) { G.suppressPause = true; document.exitPointerLock(); } };
G.requestPointer = () => { if (G.running && !G.paused) { const c = $('gl'); try { const p = c.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { } } };
G.netBlock = (x, y, z, b, m) => { if (G.net.active) G.net.send({ t: 'blk', d: G.world.dim, x, y, z, b, m }); };
/* ---------- starting / loading ---------- */
async function preload(radius, label) {
  const W = G.world, P = G.player, t0 = performance.now(); const need = []; for (let dx = -radius; dx <= radius; dx++)for (let dz = -radius; dz <= radius; dz++) need.push([dx, dz]);
  while (performance.now() - t0 < 40000) {
    W.update(P.x, P.z, radius + 1, 40); const pcx = Math.floor(P.x / 16), pcz = Math.floor(P.z / 16); let done = 0; for (const [dx, dz] of need) { const c = W.chunk(pcx + dx, pcz + dz); if (c && c.ready && c.meshed && !c.dirty) done++; }
    showLoading(label, done / need.length); if (done >= need.length) break; await nextFrame();
  }
}
function findSpawn(W) {
  const good = id => { const n = BLOCKS[id] && BLOCKS[id].name; return n === 'grass' || n === 'sand' || n === 'dirt' || n === 'snow_block' || n === 'red_sand' || n === 'stone'; };
  for (let r = 0; r <= 80; r += 4)for (let a = 0; a < (r ? 14 : 1); a++) { const ang = a / 14 * 6.283, x = Math.floor(G.player.x + Math.cos(ang) * r), z = Math.floor(G.player.z + Math.sin(ang) * r), y = W.surfaceY(x, z); if (y > SEA + 1 && good(W.get(x, y - 1, z)) && !W.get(x, y, z) && !W.get(x, y + 1, z)) return { x: x + .5, y, z: z + .5 }; }
  for (let dx = -2; dx <= 2; dx++)for (let dz = -2; dz <= 2; dz++) { W.set(dx, SEA + 1, dz, ID.sand, 0, false); for (let y = SEA + 2; y < SEA + 6; y++)W.set(dx, y, dz, 0, 0, false); } return { x: .5, y: SEA + 2, z: .5 };
}
async function startWorld(meta, opts = {}) {
  if (G.starting) return; G.starting = true;
  try { await startWorldInner(meta, opts); }
  catch (e) { console.error('startWorld failed', e); hideLoading(); G.running = false; $('hud').classList.add('hidden'); showMenu('scr-main'); }
  finally {
    G.starting = false; const R = G.rend;
    if (G.running && R) { R.gl.style.transition = 'none'; R.gl.style.opacity = 1; R.handOn = true; R.cam.rotation.order = 'YXZ'; } // guarantee a visible canvas once the world is live
  }
}
async function startWorldInner(meta, opts = {}) {
  Pano.stop(); G.input.keys.clear(); G.input.mouse[0] = G.input.mouse[1] = G.input.mouse[2] = false; hideMenus(); $('hud').classList.add('hidden'); showLoading('Loading world...', 0); await nextFrame();
  G.meta = meta; G.guest = !!opts.guest; G.diff = meta.diff; G.dayTime = meta.time !== undefined ? meta.time : 1000; G.rain = 0; G.rainTarget = 0; G.rainT = 200 + Math.random() * 300; G.thunder = false; G.mobs = []; G.items = []; G.projs = []; G.tnts = []; G.lightT = 10;
  const P = G.player = new Player(meta.mode); G.ui = G.ui || new UI(); G.ui.held = null; G.ui.open = null; G.ui.chatOpen = false; $('chat-log').innerHTML = '';
  if (G.world) { G.world.disposed = true; }
  G.world = makeWorld(meta.dim || 0); G.rend.dimMode = meta.dim || 0;
  if (meta.player) { P.load(meta.player); P.mode = meta.mode; } else { const g0 = (!opts.spawn && (meta.dim || 0) === 0) ? pickLandSpawn(G.world) : { x: 0, z: 0 }; P.x = g0.x + .5; P.z = g0.z + .5; P.y = 90; }
  await preload(meta.player ? 3 : 4, 'Generating terrain...');
  if (!meta.player) {
    const sp = opts.spawn || findSpawn(G.world); P.x = sp.x; P.y = sp.y; P.z = sp.z; G.worldSpawn = sp; P.peak = P.y; P.yaw = Math.PI * 1.25;
    if (meta.bonus && !G.guest) { const bx = Math.floor(sp.x) + 2, bz = Math.floor(sp.z), by = G.world.surfaceY(bx, bz); G.world.set(bx, by, bz, ID.chest, 0); const t = G.world.tile(bx, by, bz); if (t) t.items = genLoot(Math.random, 'bonus', 0); }
    if (P.mode === 'survival') { P.give(mkStack(ID.torch, 0 + 1)); P.inv[0] = null; }
  } else { G.worldSpawn = meta.worldSpawn || { x: P.x, y: P.y, z: P.z }; if (G.world.get(Math.floor(P.x), Math.floor(P.y), Math.floor(P.z)) && SOL[G.world.get(Math.floor(P.x), Math.floor(P.y), Math.floor(P.z))]) P.y = G.world.surfaceY(Math.floor(P.x), Math.floor(P.z)); }
  if (meta.mobs && !G.guest) for (const s of meta.mobs) { const m = spawnMob(s.t, s.x, s.y, s.z); if (m) { m.hp = s.hp; m.tamed = !!s.tamed; m.baby = !!s.baby; } }
  if (meta.dim === 2 && !meta.dragonDead) spawnDragon();
  G.ui.refreshHud(); G.ui.renderHud(); $('hud').classList.remove('hidden'); hideLoading(); fadeFromBlack(); G.running = true; G.paused = false; G.lastSave = performance.now(); G.hitPause = false; snd.init(); G.requestPointer(); updateClickHint();
  if (G.openHostOnStart) { G.openHostOnStart = false; showPause(); showMenu('scr-host'); $('scr-host').classList.remove('hidden'); }
  if (!G.guest) saveGame();
}
function spawnDragon() { if (G.mobs.some(m => m.type === 'dragon')) return; const d = spawnMob('dragon', 0, 100, 0); if (d) { G.toast('The Ender Dragon awakens...'); G.ui.boss(1); } }
async function travel(dim, pos) {
  if (G.traveling || !G.running) return; G.traveling = true; G.paused = true; const P = G.player, old = G.world; showLoading(dim === 1 ? 'Entering the Underworld...' : dim === 2 ? 'Entering the End...' : 'Returning to the Overworld...', 0); await nextFrame();
  G.ui.closeScreen(true); G.ui.portalFx(0); let nx, nz;
  if (pos) { nx = pos.x; nz = pos.z; } else if (dim === 1) { nx = P.x / 8; nz = P.z / 8; } else if (old.dim === 1) { nx = P.x * 8; nz = P.z * 8; } else { nx = .5; nz = 24.5; }
  for (const m of G.mobs) m.group.parent && m.group.parent.remove(m.group); G.mobs = []; for (const i of G.items) i.remove(); G.items = []; for (const p of G.projs) p.remove(); G.projs = []; G.ui.boss(null);
  old.disposed = true; for (const c of [...old.chunks.values()]) old.unloadChunk(c);
  G.world = makeWorld(dim); G.rend.dimMode = dim; G.meta.dim = dim; P.x = nx; P.z = nz; P.y = dim === 2 ? 70 : 80; P.vx = P.vy = P.vz = 0;
  await preload(3, 'Building terrain...');
  const W = G.world;
  if (dim === 2) { P.x = .5; P.y = 65.5; P.z = 24.5; for (let dx = -1; dx <= 1; dx++)for (let dz = -1; dz <= 1; dz++)W.set(Math.floor(P.x) + dx, 64, Math.floor(P.z) + dz, ID.obsidian, 0, false); if (!G.meta.dragonDead) spawnDragon(); }
  else if (pos && pos.y !== undefined) { P.x = pos.x; P.y = pos.y; P.z = pos.z; if (!G.world.isLoaded(Math.floor(P.x), Math.floor(P.z))) P.y = 100; }
  else arrivePortal(W, P, dim);
  P.peak = P.y; P.portalT = 0; P.invuln = 3; hideLoading(); fadeFromBlack(); G.paused = false; G.traveling = false; G.requestPointer(); saveGame();
}
G.travel = travel;
function arrivePortal(W, P, dim) {
  const cx = Math.floor(P.x), cz = Math.floor(P.z); let found = null;
  for (let dx = -10; dx <= 10 && !found; dx++)for (let dz = -10; dz <= 10 && !found; dz++)for (let y = 2; y < 125; y++)if (W.get(cx + dx, y, cz + dz) === ID.nether_portal) { found = [cx + dx, y, cz + dz]; break; }
  if (found) { let by = found[1]; while (W.get(found[0], by - 1, found[2]) === ID.nether_portal) by--; P.x = found[0] + .5; P.y = by; P.z = found[2] + 2.5; if (W.get(found[0], by, found[2] + 2)) P.z = found[2] - 1.5; return; }
  let y = -1; if (dim === 1) { for (let yy = 100; yy > 34; yy--) if (SOL[W.get(cx, yy - 1, cz)] && !W.get(cx, yy, cz) && !W.get(cx, yy + 1, cz) && !W.get(cx, yy + 2, cz)) { y = yy; break; } if (y < 0) y = 64; } else y = Math.max(W.surfaceY(cx, cz), SEA + 1);
  for (let x = cx - 2; x <= cx + 3; x++)for (let z = cz - 2; z <= cz + 3; z++) { W.set(x, y - 1, z, ID.obsidian, 0, false); for (let yy = y; yy <= y + 4; yy++)W.set(x, yy, z, 0, 0, false); }
  for (let x = cx - 1; x <= cx + 2; x++) { W.set(x, y - 1, cz, ID.obsidian, 0, false); W.set(x, y + 3, cz, ID.obsidian, 0, false); }
  for (let yy = y; yy <= y + 2; yy++) { W.set(cx - 1, yy, cz, ID.obsidian, 0, false); W.set(cx + 2, yy, cz, ID.obsidian, 0, false); W.set(cx, yy, cz, ID.nether_portal, 0, false); W.set(cx + 1, yy, cz, ID.nether_portal, 0, false); }
  P.x = cx + .5; P.y = y; P.z = cz + 2.5;
}
/* ---------- save ---------- */
async function saveGame(ui) {
  if (G.guest || !G.meta || !G.player) return; const m = G.meta, P = G.player; m.last = Date.now(); m.player = P.serialize(); m.time = G.dayTime; m.dim = G.world.dim; m.worldSpawn = G.worldSpawn;
  m.mobs = G.mobs.filter(x => !x.dead && x.C.kind !== 'hostile' && x.type !== 'dragon' && Math.hypot(x.x - P.x, x.z - P.z) < 90).slice(0, 40).map(x => ({ t: x.type, x: x.x, y: x.y, z: x.z, hp: x.hp, tamed: x.tamed, baby: x.baby }));
  const mods = [...G.world.chunks.values()].filter(c => c.mod); let i = 0; for (const c of mods) { await DB.putChunk(m.id, G.world.dim, c.cx, c.cz, G.world.serialize(c)); c.mod = false; if (ui) $('save-bar').style.width = (++i / mods.length * 100) + '%'; }
  await DB.saveWorld(m); G.lastSave = performance.now();
}
/* ---------- menus ---------- */
async function refreshWorldList() {
  const list = $('world-list'); list.innerHTML = ''; const ws = (await DB.listWorlds()).sort((a, b) => b.last - a.last);
  if (!ws.length) list.innerHTML = '<div style="padding:20px;opacity:.7;text-align:center">No worlds yet. Create one!</div>';
  for (const w of ws) {
    const r = document.createElement('div'); r.className = 'worldrow'; r.innerHTML = `<div class="grow"><div class="nm">${w.name.replace(/</g, '&lt;')}</div><div class="sub">${pretty(w.mode)} · ${['Peaceful', 'Easy', 'Normal', 'Hard'][w.diff]} · seed ${w.seed} · ${['Overworld', 'Underworld', 'The End'][w.dim || 0]} · ${fmtTime(w.last)}</div></div>`;
    const p = document.createElement('button'); p.className = 'mcbtn sm'; p.textContent = 'Play'; p.onclick = async () => { const fresh = await DB.getWorld(w.id); startWorld(fresh || w); }; const d = document.createElement('button'); d.className = 'mcbtn sm'; d.textContent = 'Delete'; d.onclick = async () => { if (confirm('Delete world "' + w.name + '" forever?')) { await DB.deleteWorld(w.id); refreshWorldList(); } };
    r.appendChild(p); r.appendChild(d); list.appendChild(r);
  }
}
function showPause() { if (!G.running) return; G.paused = true; G.releasePointer(); $('scr-pause').classList.remove('hidden'); updateClickHint(); }
function resume() { hideMenus(); $('scr-container').classList.toggle('hidden', !G.ui.open); G.paused = false; G.requestPointer(); updateClickHint(); }
async function quitToTitle() {
  G.releasePointer(); showMenu('scr-save'); $('save-bar').style.width = '0%'; await saveGame(true); G.net.close(); G.running = false; G.paused = false; $('hud').classList.add('hidden'); G.ui.closeScreen(true);
  if (G.world) { G.world.disposed = true; for (const c of [...G.world.chunks.values()]) G.rend.removeChunk(c); G.world.chunks.clear(); }
  for (const m of G.mobs) m.group.parent && m.group.parent.remove(m.group); G.mobs = []; for (const i of G.items) i.remove(); G.items = []; for (const r of G.remote.values()) r.remove(); G.remote.clear(); G.guest = false; showMenu('scr-main');
}
function updateClickHint() { $('click-to-play').classList.toggle('hidden', !(G.running && !G.paused && !G.pointerLocked && !G.ui.open && !(G.player && G.player.dead) && !G.chatOpen)); }
function applyCfg(full = true) {
  if (full) G.rend.applyPreset(CFG.gfx); G.rend.setUpscale(CFG.up, CFG.sharp / 100); const rd = CFG.rd; G.rend.fogN = rd * 16 * .45; G.rend.fogF = rd * 16 * .93; snd.setVol(); saveCfg();
  $('st-gfx').value = CFG.gfx; for (const [k, v] of [['rd', ''], ['fov', '°'], ['sens', ''], ['vol', '%'], ['mus', '%']]) { $('st-' + k).value = CFG[k]; $('st-' + k + '-v').textContent = CFG[k] + v; }
  { const cap = G.rend.upCaps; for (const o of $('st-up').options) o.disabled = !cap.ok && o.value !== 'off'; $('st-up').value = CFG.up; $('st-sharp').value = CFG.sharp; $('st-sharp-v').textContent = CFG.sharp + '%'; $('st-sharp').disabled = CFG.up === 'off'; $('st-up-info').textContent = G.rend.upInfo(); }
  $('st-clouds').checked = CFG.clouds; $('st-particles').checked = CFG.particles; $('st-bob').checked = CFG.bob; $('st-invert').checked = CFG.invert; G.rend.skyU.uClouds.value = (PRESETS[CFG.gfx].clouds && CFG.clouds) ? 1 : 0;
}
function buildKeybinds() {
  const box = $('keybinds'); box.innerHTML = '';
  for (const k in KEYLABEL) { const d = document.createElement('div'); d.className = 'kb'; const b = document.createElement('button'); b.textContent = CFG.keys[k].replace('Key', '').replace('Digit', ''); d.innerHTML = `<span>${KEYLABEL[k]}</span>`; d.appendChild(b); b.onclick = () => { b.textContent = '> press key <'; b.classList.add('listen'); const h = e => { e.preventDefault(); e.stopPropagation(); if (e.code !== 'Escape') CFG.keys[k] = e.code; window.removeEventListener('keydown', h, true); b.classList.remove('listen'); b.textContent = CFG.keys[k].replace('Key', '').replace('Digit', ''); saveCfg(); }; window.addEventListener('keydown', h, true); }; box.appendChild(d); }
}
let settingsReturn = 'scr-main';
function initMenus() {
  document.body.addEventListener('click', async e => {
    const t = e.target.closest('[data-act]'); if (!t) return; snd.init(); const a = t.dataset.act;
    switch (a) {
      case 'singleplayer': showMenu('scr-worlds'); refreshWorldList(); break; case 'multiplayer': showMenu('scr-multi'); break; case 'about': showMenu('scr-about'); break;
      case 'settings': settingsReturn = 'scr-main'; applyCfg(); buildKeybinds(); showMenu('scr-settings'); break;
      case 'pause-settings': settingsReturn = 'scr-pause'; applyCfg(); buildKeybinds(); showMenu('scr-settings'); $('scr-settings').style.background = 'rgba(0,0,0,.8)'; break;
      case 'settings-back': $('scr-settings').style.background = ''; if (settingsReturn === 'scr-pause') { hideMenus(); $('scr-pause').classList.remove('hidden'); } else showMenu('scr-main'); break;
      case 'settings-reset': CFG.keys = Object.assign({}, DEFKEYS); saveCfg(); buildKeybinds(); break;
      case 'back-main': showMenu('scr-main'); break; case 'back-worlds': showMenu('scr-worlds'); break; case 'create-world': showMenu('scr-create'); break;
      case 'create-go': {
        const seed = strSeed($('cw-seed').value), meta = { id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: $('cw-name').value.trim() || 'New World', seed, mode: $('cw-mode').value, diff: +$('cw-diff').value, bonus: $('cw-bonus').checked, created: Date.now(), last: Date.now(), time: 1000, dim: 0, genV: 3, biomeSize: +$('cw-biome').value || 3 };
        await DB.saveWorld(meta); startWorld(meta); break;
      }
      case 'resume': resume(); break; case 'save-now': { G.toast('Saving...'); await saveGame(); G.toast('World saved'); break; } case 'quit': $('scr-death').classList.add('hidden'); quitToTitle(); break;
      case 'respawn': $('scr-death').classList.add('hidden'); G.player.respawn(); G.requestPointer(); G.ui.refreshHud(); break;
      case 'pause-mp': hideMenus(); $('scr-host').classList.remove('hidden'); if (G.guest) $('mp-host-status').textContent = 'You are a guest in someone else\'s world.'; break;
      case 'host-back': hideMenus(); $('scr-pause').classList.remove('hidden'); break;
      case 'mp-host-world': G.openHostOnStart = true; G.net.name = $('mp-name').value || 'Steve'; showMenu('scr-worlds'); refreshWorldList(); break;
      case 'mp-gen': { if (G.guest) return; G.net.name = $('mp-name').value || 'Steve'; $('mp-host-status').textContent = 'Generating invite (gathering network candidates)...'; try { $('mp-offer').value = await G.net.createInvite(); $('mp-host-status').textContent = 'Send the invite code to your friend, then paste their answer below.'; } catch (err) { $('mp-host-status').textContent = 'Error: ' + err.message; } break; }
      case 'mp-accept': { try { await G.net.acceptAnswer($('mp-answer-in').value); $('mp-host-status').textContent = 'Connecting... (the friend will appear when the channel opens)'; } catch (err) { $('mp-host-status').textContent = 'Error: ' + err.message; } break; }
      case 'mp-join': { G.net.name = $('mp-name').value || 'Steve'; $('mp-join-status').textContent = 'Creating answer...'; try { $('mp-join-out').value = await G.net.join($('mp-join-in').value); $('mp-join-status').textContent = 'Send this answer code to the host. Waiting for the host to connect...'; } catch (err) { $('mp-join-status').textContent = 'Error: ' + err.message; } break; }
    }
  });
  const bind = (id, key, num) => $(id).addEventListener('input', e => { CFG[key] = num ? +e.target.value : e.target.checked; if (key === 'rd') { G.rend.fogN = CFG.rd * 16 * .45; G.rend.fogF = CFG.rd * 16 * .93; } applyCfg(key === 'clouds'); if (key === 'vol') snd.setVol(); });
  bind('st-sharp', 'sharp', 1); $('st-up').addEventListener('change', e => { CFG.up = e.target.value; applyCfg(false); });
  bind('st-rd', 'rd', 1); bind('st-fov', 'fov', 1); bind('st-sens', 'sens', 1); bind('st-vol', 'vol', 1); bind('st-mus', 'mus', 1); bind('st-clouds', 'clouds'); bind('st-particles', 'particles'); bind('st-bob', 'bob'); bind('st-invert', 'invert');
  $('st-gfx').addEventListener('change', e => { CFG.gfx = e.target.value; CFG.rd = PRESETS[CFG.gfx].rd; applyCfg(); });
  $('splash').textContent = ['Also try Ultra Real!', 'Now with shaders!', 'Infinite worlds!', 'Beat the dragon!', 'WebRTC multiplayer!', 'Redstone ready!'][Math.floor(Math.random() * 6)];
}
/* ---------- input ---------- */
function initInput() {
  const canvas = $('gl');
  window.addEventListener('keydown', e => {
    if (!G.running) return; const K = CFG.keys; if (e.target.tagName === 'INPUT' && e.target.id !== 'chat-input') return;
    if (e.target.id === 'chat-input') { if (e.code === 'Enter') { const t = e.target.value.trim(); if (t) sendChat(t); closeChat(); } else if (e.code === 'Escape') closeChat(); e.stopPropagation(); return; }
    if (e.code === 'F3' || e.code === K.debug) { e.preventDefault(); $('debug').classList.toggle('hidden'); return; }
    if (G.player.dead || G.paused) return;
    if (e.code === 'Escape') { if (G.ui.open) { G.ui.closeScreen(); e.preventDefault(); } return; }
    G.input.keys.add(e.code);
    if (e.code === K.forward && !e.repeat) { const n = performance.now(); if (n - (G.lastFwd || 0) < 300 && !G.ui.open) G.player.sprint = true; G.lastFwd = n; }
    if (e.code === K.inventory) { if (G.ui.open) G.ui.closeScreen(); else G.ui.openScreen('inv'); e.preventDefault(); return; }
    if (G.ui.open) return;
    if (e.code === K.chat || e.code === 'Slash') { e.preventDefault(); openChat(e.code === 'Slash' ? '/' : ''); return; }
    if (e.code === K.drop) G.player.dropHeld(e.ctrlKey); if (e.code === K.offhand) G.player.swapOff();
    if (/^Digit[1-9]$/.test(e.code)) { G.player.sel = +e.code.slice(5) - 1; G.ui.refreshHud(); }
    if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', e => { G.input.keys.delete(e.code); });
  window.addEventListener('blur', () => { G.input.keys.clear(); G.input.mouse = [false, false, false]; });
  canvas.addEventListener('mousedown', e => { snd.init(); if (!G.running || G.paused) return; if (!G.pointerLocked) { G.requestPointer(); return; } G.input.mouse[e.button] = true; e.preventDefault(); });
  window.addEventListener('mouseup', e => { G.input.mouse[e.button] = false; });
  window.addEventListener('contextmenu', e => { if (G.running) e.preventDefault(); });
  window.addEventListener('mousemove', e => { if (!G.pointerLocked || !G.player || G.player.dead || G.paused) return; const s = CFG.sens / 50 * .0022; G.player.yaw -= e.movementX * s; G.player.pitch = clamp(G.player.pitch - e.movementY * s * (CFG.invert ? -1 : 1), -1.55, 1.55); });
  window.addEventListener('wheel', e => { if (!G.running || G.paused || G.ui.open || !G.player) return; const d = Math.sign(e.deltaY); G.player.sel = (G.player.sel + d + 9) % 9; G.ui.refreshHud(); }, { passive: true });
  document.addEventListener('pointerlockchange', () => {
    G.pointerLocked = document.pointerLockElement === canvas;
    if (!G.pointerLocked) { G.input.mouse = [false, false, false]; if (G.suppressPause) G.suppressPause = false; else if (G.running && !G.paused && !G.ui.open && !G.chatOpen && G.player && !G.player.dead && !G.traveling) showPause(); }
    updateClickHint();
  });
  window.addEventListener('resize', () => G.rend && G.rend.resize()); window.addEventListener('beforeunload', () => { if (G.running && !G.guest) saveGame(); });
}
function openChat(pre) { G.chatOpen = true; const i = $('chat-input'); i.classList.remove('hidden'); i.value = pre || ''; G.releasePointer(); G.input.keys.clear(); setTimeout(() => i.focus(), 10); updateClickHint(); }
function closeChat() { G.chatOpen = false; const i = $('chat-input'); i.classList.add('hidden'); i.blur(); i.value = ''; G.requestPointer(); updateClickHint(); }
function sendChat(t) {
  if (t[0] === '/') { runCommand(t); return; } G.ui.chat('<' + G.net.name + '> ' + t); if (G.net.active) G.net.send({ t: 'chat', name: G.net.name, text: t });
}
function runCommand(txt) {
  const [cmd, ...a] = txt.slice(1).split(' '), P = G.player, say = t => G.ui.chat(t);
  switch (cmd) {
    case 'help': say('/time <day|night|noon|midnight|n>  /weather <clear|rain|thunder>  /gamemode <survival|creative>'); say('/tp x y z  /give <item> [n]  /seed  /kill  /difficulty <0-3>  /spawn <mob>  /dim <0|1|2>  /heal'); break;
    case 'time': { const v = a[0]; G.dayTime = v === 'day' ? 1000 : v === 'noon' ? 6000 : v === 'night' ? 13000 : v === 'midnight' ? 18000 : (+v || 0) % 24000; say('Time set'); break; }
    case 'weather': G.rainTarget = a[0] === 'rain' || a[0] === 'thunder' ? 1 : 0; G.thunder = a[0] === 'thunder'; G.rainT = 300; say('Weather: ' + (a[0] || 'clear')); break;
    case 'gamemode': { const m = a[0] && a[0][0] === 'c' ? 'creative' : 'survival'; P.mode = m; G.meta.mode = m; P.flying = false; G.ui.refreshHud(); say('Game mode: ' + m); break; }
    case 'tp': { const f = (s, c) => s === undefined ? c : (s[0] === '~' ? c + (+s.slice(1) || 0) : +s); P.x = f(a[0], P.x); P.y = f(a[1], P.y); P.z = f(a[2], P.z); P.vy = 0; P.peak = P.y; say('Teleported'); break; }
    case 'give': { let id = ID[a[0]]; if (id === undefined) { const q = (a[0] || '').toLowerCase(); const it = ITEM_LIST.find(i => i.label.toLowerCase().replace(/ /g, '_').includes(q)); if (it) id = it.id; } if (id === undefined) { say('Unknown item'); break; } const l = P.give(mkStack(id, Math.min(+a[1] || 1, 64 * 5))); say('Gave ' + ITEMS[id].label); break; }
    case 'seed': say('Seed: ' + G.meta.seed); break; case 'kill': P.hurt(1000, undefined, undefined, null); P.hp = 0; P.die(null); break; case 'heal': P.hp = 20; P.food = 20; G.ui.refreshHud(); break;
    case 'difficulty': G.diff = clamp(+a[0] || 0, 0, 3); G.meta.diff = G.diff; say('Difficulty ' + G.diff); break;
    case 'spawn': { const m = spawnMob(a[0], P.x + 3, P.y + 1, P.z); say(m ? 'Spawned ' + a[0] : 'Unknown mob (' + Object.keys(MOBDEF).join(', ') + ')'); break; }
    case 'dim': travel(clamp(+a[0] || 0, 0, 2), +a[0] === 0 ? G.worldSpawn : undefined); break;
    default: say('Unknown command. /help');
  }
}
/* ---------- multiplayer glue ---------- */
G.net.onMsg = (peer, m) => {
  const net = G.net;
  switch (m.t) {
    case 'hello': peer.id = m.id; peer.name = m.name; net.sendTo(peer, { t: 'welcome', genV: G.meta.genV || 1, bsz: G.meta.biomeSize || 3, seed: G.meta.seed, mode: G.meta.mode, diff: G.diff, time: G.dayTime, hostName: net.name, spawn: G.worldSpawn, px: G.player.x, py: G.player.y, pz: G.player.z }); G.ui.chat(m.name + ' joined the game'); net.send({ t: 'chat', name: '*', text: m.name + ' joined the game' }, peer); break;
    case 'welcome': G.net.hostName = m.hostName; startWorld({ id: 'guest', name: 'Multiplayer', genV: m.genV || 1, biomeSize: m.bsz || 3, seed: m.seed, mode: m.mode, diff: m.diff, time: m.time, dim: 0 }, { guest: true, spawn: { x: m.px, y: m.py + 1, z: m.pz } }).then(() => { G.ui.chat('Connected to ' + m.hostName + '\'s world'); }); break;
    case 'pos': { let r = G.remote.get(m.id); if (!r) { r = new RemotePlayer(m.id, m.name); G.remote.set(m.id, r); } r.tx = m.x; r.ty = m.y; r.tz = m.z; r.tyaw = m.yaw; r.dim = m.dim; if (r.x === 0 && r.z === 0) { r.x = m.x; r.y = m.y; r.z = m.z; } if (net.isHost) net.send(m, peer); break; }
    case 'blk': { if (m.d === G.world.dim && G.world.isLoaded(m.x, m.z)) { G.world.set(m.x, m.y, m.z, m.b, m.m, true); } if (net.isHost) net.send(m, peer); break; }
    case 'chat': G.ui.chat(m.name === '*' ? m.text : '<' + m.name + '> ' + m.text); if (net.isHost) net.send(m, peer); break;
    case 'time': G.dayTime = m.time; G.rainTarget = m.rain; break;
    case 'creq': { const w = G.world; let data = null; if (w.dim === m.d) { const c = w.chunk(m.cx, m.cz); if (c && c.ready && c.mod) data = w.serialize(c); } if (data) net.sendTo(peer, { t: 'cres', rid: m.rid, c: net.encodeChunk(data) }); else DB.getChunk(G.meta.id, m.d, m.cx, m.cz).then(d => net.sendTo(peer, { t: 'cres', rid: m.rid, c: net.encodeChunk(d) })); break; }
    case 'cres': { const f = net.req.get(m.rid); if (f) { net.req.delete(m.rid); f(m.c); } break; }
  }
};
G.net.onLeave = peer => { if (peer.id) { const r = G.remote.get(peer.id); if (r) { r.remove(); G.remote.delete(peer.id); } G.ui && G.ui.chat((peer.name || 'A player') + ' left the game'); } if (G.guest) { G.ui && G.ui.chat('Disconnected from host'); } };
/* ---------- main update ---------- */
function weatherUpdate(dt) {
  if (G.world.dim !== 0) { G.rain = 0; return; }
  G.rainT -= dt; if (G.rainT <= 0 && !G.guest) { if (G.rainTarget > 0) { G.rainTarget = 0; G.thunder = false; G.rainT = 400 + Math.random() * 600; } else { G.rainTarget = 1; G.thunder = Math.random() < .35; G.rainT = 120 + Math.random() * 240; } }
  G.rain += (G.rainTarget - G.rain) * Math.min(1, dt * .25);
  if (G.thunder && G.rain > .6) { G.lightT -= dt; if (G.lightT <= 0) { G.lightT = 8 + Math.random() * 20; const P = G.player, lx = P.x + rand(-45, 45), lz = P.z + rand(-45, 45); G.rend.lightning(lx, lz); G.sfx('thunder'); if (Math.hypot(lx - P.x, lz - P.z) < 4 && P.mode === 'survival') { P.hurt(6, lx, lz, null); P.fire = 4; } const y = G.world.surfaceY(Math.floor(lx), Math.floor(lz)); if (G.world.get(Math.floor(lx), y, Math.floor(lz)) === 0 && Math.random() < .5) G.world.set(Math.floor(lx), y, Math.floor(lz), ID.fire, 0); } }
}
function spawnTickOld(dt) {
  G.spawnT = (G.spawnT || 0) - dt; if (G.spawnT > 0 || G.guest) return; G.spawnT = 1.5; const W = G.world, P = G.player; if (!P || P.dead) return; let hostile = 0, passive = 0;
  for (const m of G.mobs) { if (m.dead) continue; if (Math.hypot(m.x - P.x, m.z - P.z) < 80) { if (m.C.kind === 'hostile') hostile++; else if (m.C.kind === 'passive') passive++; } }
  const dim = W.dim; if (dim === 2) { if (hostile < 6 && G.diff > 0) { for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, r = 16 + Math.random() * 20, x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r); if (!W.isLoaded(x, z)) continue; const y = W.surfaceY(x, z); if (y > 50 && SOL[W.get(x, y - 1, z)] && !W.get(x, y, z)) { spawnMob('enderman', x + .5, y, z + .5); break; } } } return; }
  if (G.diff > 0 && hostile < 6 + G.diff * 4) {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * 6.28, r = 18 + Math.random() * 22, x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r); if (!W.isLoaded(x, z)) continue;
      let y = dim === 0 && Math.random() < .5 ? W.surfaceY(x, z) : Math.floor(P.y) + randi(-10, 6); let ok = false;
      for (let k = 0; k < 14; k++) { if (SOL[W.get(x, y - 1, z)] && !W.get(x, y, z) && !W.get(x, y + 1, z)) { ok = true; break; } y--; if (y < 3) break; }
      if (!ok || W.get(x, y - 1, z) === ID.leaves_oak) continue; const l = W.light(x, y, z), sky = l >> 4, bl = l & 15; const eff = dim === 0 ? Math.max(bl, Math.round(sky * (.1 + .9 * G.dayF * (1 - G.rain * .5)))) : 0; if (eff > 7) continue;
      let type; const r2 = Math.random(); if (dim === 1) { type = r2 < .6 ? 'pigman' : (r2 < .85 && y > 40 ? 'wraith' : 'skeleton'); if (type === 'wraith') y += 1; } else type = r2 < .38 ? 'zombie' : r2 < .66 ? 'skeleton' : r2 < .84 ? 'creeper' : r2 < .96 ? 'spider' : 'enderman';
      spawnMob(type, x + .5, y, z + .5); break;
    }
  }
  if (dim === 0 && passive < 12 && G.dayF > .5) { const a = Math.random() * 6.28, r = 24 + Math.random() * 20, x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r); if (W.isLoaded(x, z)) { const y = W.surfaceY(x, z); if (W.get(x, y - 1, z) === ID.grass && !W.get(x, y, z) && Math.random() < .3) spawnMob(['pig', 'cow', 'sheep', 'chicken'][Math.random() * 4 | 0], x + .5, y, z + .5); } }
}
let lastT = performance.now();
function frame(t) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (t - lastT) / 1000); lastT = t; G.frames++; G.fpsT += dt; if (G.fpsT > .5) { G.fps = Math.round(G.frames / G.fpsT); G.frames = 0; G.fpsT = 0; }
  snd.update(dt, audioState());
  if (!G.running || !G.world) { if (!G.starting) Pano.frame(dt); return; } /* never restart the menu panorama while a world is loading (it hid the canvas -> black screen on rejoin) */ const P = G.player, W = G.world, R = G.rend; R.handOn = true;
  if (!G.paused) {
    G.dayTime = (G.dayTime + dt * 20) % 24000; if (W.dim === 0) { /* day cycle */ }
    weatherUpdate(dt); P.update(dt); W.update(P.x, P.z, G.rdEff || CFG.rd, G.ui.open ? 5 : (G.updBudget || 7)); W.tickBlocks(dt); W.randomTicks(P.x, P.z, 14); W.tickTiles(dt); W.rs.tick(dt, P.x, P.z);
    for (let i = G.mobs.length - 1; i >= 0; i--) { const m = G.mobs[i]; if (m.dead) { G.mobs.splice(i, 1); continue; } if (Math.abs(m.x - P.x) > 100 || Math.abs(m.z - P.z) > 100) { if (m.type !== 'dragon') { m.group.parent && m.group.parent.remove(m.group); G.mobs.splice(i, 1); continue; } } m.update(dt); }
    for (let i = G.items.length - 1; i >= 0; i--) { const it = G.items[i]; it.update(dt); if (it.dead) G.items.splice(i, 1); }
    for (let i = G.projs.length - 1; i >= 0; i--) { const p = G.projs[i]; p.update(dt); if (p.dead) G.projs.splice(i, 1); }
    for (let i = G.tnts.length - 1; i >= 0; i--) { const tn = G.tnts[i]; tn.t -= dt; tn.vy -= 20 * dt; tn.y += tn.vy * dt; if (SOL[W.get(Math.floor(tn.x), Math.floor(tn.y - .5), Math.floor(tn.z))]) { tn.y = Math.floor(tn.y - .5) + 1.5; tn.vy = 0; } tn.mesh.position.set(tn.x, tn.y, tn.z); tn.mesh.material.color.setHex(Math.floor(tn.t * 6) % 2 ? 0xffffff : 0xcc2222); const s = 1 + Math.max(0, .8 - tn.t) * .2; tn.mesh.scale.set(s, s, s); if (tn.t <= 0) { G.rend.gFx.remove(tn.mesh); G.tnts.splice(i, 1); G.explode(tn.x, tn.y, tn.z, 4); } }
    for (const r of G.remote.values()) r.update(dt); spawnTick(dt); R.updateParticles(dt);
    if (G.net.active) { G.net.posT += dt; if (G.net.posT > .1) { G.net.posT = 0; G.net.send({ t: 'pos', id: G.net.id, name: G.net.name, x: P.x, y: P.y, z: P.z, yaw: P.yaw, dim: W.dim }); } G.timeT = (G.timeT || 0) + dt; if (G.net.isHost && G.timeT > 5) { G.timeT = 0; G.net.send({ t: 'time', time: G.dayTime, rain: G.rainTarget }); } }
    if (!G.guest && performance.now() - G.lastSave > 45000) saveGame();
  }
  // camera
  const cam = R.cam; const eye = P.eye(); cam.position.set(eye[0], eye[1], eye[2]); cam.rotation.order = 'YXZ'; cam.rotation.set(P.pitch, P.yaw, 0);
  const fovT = CFG.fov * (P.sprint ? 1.12 : 1) * (P.bow > .1 ? 1 - Math.min(.2, P.bow * .2) : 1); cam.fov += (fovT - cam.fov) * Math.min(1, dt * 8); cam.updateProjectionMatrix();
  const eb = W.get(Math.floor(eye[0]), Math.floor(eye[1]), Math.floor(eye[2])); const under = isWet(eb), lava = eb === LAVA; R.under = under;
  R.updateSky(G.dayTime, G.rain, G.thunder, W.dim, under, lava, G.paused ? 0 : dt); G.dayF = R.dayF; biomeHud(W, P, R, dt);
  const bi = W.biomeAt(Math.floor(P.x), Math.floor(P.z)); const lightHere = W.light(Math.floor(P.x), Math.floor(P.y + 1), Math.floor(P.z)); const hl = clamp(Math.max((lightHere >> 4) / 15 * (.2 + .8 * (W.dim === 0 ? G.dayF : .8)), (lightHere & 15) / 15) + .15, .2, 1);
  R.render(dt, { rain: (BI[bi] && BI[bi].dry) ? 0 : G.rain, thunder: G.thunder, world: W, px: P.x, pz: P.z, sprint: P.sprint, vy: P.vy, onGround: P.onGround, inWater: P.inWater, yaw: P.yaw, pitch: P.pitch, eating: P.eat > 0, bow: P.bow || 0, snowy: !!(BI[bi] && BI[bi].snow), moving: P.moving, handLight: hl, dmg: P.hp < 6 && P.mode === 'survival' ? (1 - P.hp / 6) * (.6 + .4 * Math.sin(performance.now() / 250)) : 0 });
  G.ui.tick(dt);
  if (!$('debug').classList.contains('hidden')) $('debug').textContent = `VOXELANDS  ${G.fps} fps  [${CFG.gfx}]\nXYZ ${P.x.toFixed(1)} ${P.y.toFixed(1)} ${P.z.toFixed(1)}  chunk ${Math.floor(P.x / 16)},${Math.floor(P.z / 16)}\nBiome ${BNAME[bi]}  light ${lightHere >> 4}/${lightHere & 15}  dim ${['Overworld', 'Underworld', 'End'][W.dim]}\nTime ${Math.floor(G.dayTime)}  rain ${G.rain.toFixed(2)}  seed ${G.meta.seed}\nChunks ${W.chunks.size} (q ${W.genQueue.length})  mobs ${G.mobs.length} items ${G.items.length}\nTarget ${P.hit ? BLOCKS[W.get(P.hit.x, P.hit.y, P.hit.z)].name + ' @' + P.hit.x + ',' + P.hit.y + ',' + P.hit.z : '-'}\nMP: ${G.net.active ? (G.net.isHost ? 'host' : 'guest') + ' ' + G.remote.size + ' remote' : 'off'}`;
  if (P.hit && BLOCKS[W.get(P.hit.x, P.hit.y, P.hit.z)].tile === 'sign') { const t = W.tile(P.hit.x, P.hit.y, P.hit.z); const e = $('signtip'); if (t && t.text) { e.textContent = t.text; e.classList.remove('hidden'); } else e.classList.add('hidden'); } else $('signtip').classList.add('hidden');
}
/* ---------- boot ---------- */
window.addEventListener('error', e => { console.error(e.error || e.message); const t = $('toast'); if (t && G.running) { t.textContent = 'Error: ' + e.message; t.style.opacity = 1; } });
const bootGame = async () => {
  showLoading('Initialising...', .1);
  try {
    await DB.open(); G.rend = new Renderer($('gl')); G.ui = new UI(); applyCfg(); initMenus(); initInput(); showLoading('Ready', 1);
    setTimeout(() => { hideLoading(); showMenu('scr-main'); }, 200); requestAnimationFrame(frame);
  } catch (e) { console.error(e); $('load-text').textContent = 'Failed to start: ' + e.message + ' (WebGL 2 required)'; }
};
if (document.readyState === 'complete') bootGame(); else window.addEventListener('load', bootGame);
