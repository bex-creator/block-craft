'use strict';
/* =====================================================================
   ENTITIES: physics, mobs (models + AI), item drops, projectiles, remote players
   ===================================================================== */
function physMove(world, e, dx, dy, dz, stepH) {
  const hw = e.w / 2; e.cx = e.cz = e.cy = false;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / .4)); dx /= n; dy /= n; dz /= n; let ground = false;
  const q = () => world.boxes(e.x - hw, e.y, e.z - hw, e.x + hw, e.y + e.h, e.z + hw);
  for (let s = 0; s < n; s++) {
    if (dy !== 0) { e.y += dy; const bs = q(); if (bs.length) { if (dy < 0) { let m = -1e9; for (const b of bs) if (b[4] > m) m = b[4]; e.y = m + .0005; ground = true; } else { let m = 1e9; for (const b of bs) if (b[1] < m) m = b[1]; e.y = m - e.h - .0005; } e.vy = 0; dy = 0; e.cy = true; } }
    for (let ax = 0; ax < 2; ax++) {
      const d = ax === 0 ? dx : dz; if (d === 0) continue; if (ax === 0) e.x += d; else e.z += d; let bs = q();
      if (bs.length) {
        let ok = false;
        if (stepH > 0 && (ground || e.onGround)) { e.y += stepH; if (!q().length) { ok = true; const bb = world.boxes(e.x - hw, e.y - stepH, e.z - hw, e.x + hw, e.y, e.z + hw); if (bb.length) { let m = -1e9; for (const b of bb) if (b[4] > m) m = b[4]; if (m <= e.y) e.y = m + .0005; } } else e.y -= stepH; }
        if (!ok) {
          if (ax === 0) { if (d > 0) { let m = 1e9; for (const b of bs) if (b[0] < m) m = b[0]; e.x = m - hw - .0005; } else { let m = -1e9; for (const b of bs) if (b[3] > m) m = b[3]; e.x = m + hw + .0005; } e.vx = 0; dx = 0; e.cx = true; }
          else { if (d > 0) { let m = 1e9; for (const b of bs) if (b[2] < m) m = b[2]; e.z = m - hw - .0005; } else { let m = -1e9; for (const b of bs) if (b[5] > m) m = b[5]; e.z = m + hw + .0005; } e.vz = 0; dz = 0; e.cz = true; }
        }
      }
    }
  }
  e.onGround = ground;
}
function rayAABB(ox, oy, oz, dx, dy, dz, b) {
  let tmin = 0, tmax = 1e9; const o = [ox, oy, oz], d = [dx, dy, dz];
  for (let i = 0; i < 3; i++) { if (Math.abs(d[i]) < 1e-9) { if (o[i] < b[i] || o[i] > b[i + 3]) return -1; } else { let t1 = (b[i] - o[i]) / d[i], t2 = (b[i + 3] - o[i]) / d[i]; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return -1; } }
  return tmin;
}
const MOBTEX = (() => { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'), r = rng32(5); for (let y = 0; y < 8; y++)for (let x = 0; x < 8; x++) { const v = 195 + r() * 60 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 1, 1); } const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; return t; })();
function mkBox(mats, w, h, d, col, o = {}) {
  const g = new THREE.BoxGeometry(w, h, d); if (o.top) g.translate(0, -h / 2, 0);
  const m = o.glow ? new THREE.MeshBasicMaterial({ color: col }) : new THREE.MeshLambertMaterial({ color: col, map: MOBTEX }); m.userData.base = new THREE.Color(col); m.userData.glow = !!o.glow; mats.push(m);
  const me = new THREE.Mesh(g, m); if (o.p) me.position.set(o.p[0], o.p[1], o.p[2]); return me;
}
function biped(o) {
  const mats = [], g = new THREE.Group(), s = o.s || 1, P = {}, M = (w, h, d, c, op) => mkBox(mats, w * s, h * s, d * s, c, op);
  const ly = o.ly || .7; const aw = o.aw || .2;
  P.legL = M(.25, ly, .25, o.legs, { top: 1, p: [-.13 * s, ly * s, 0] }); P.legR = M(.25, ly, .25, o.legs, { top: 1, p: [.13 * s, ly * s, 0] });
  const by = ly + .35 * (o.bh || 1); P.body = M(.5, .7 * (o.bh || 1), .25, o.body, { p: [0, by * s, 0] });
  const hy = ly + .7 * (o.bh || 1) + .225; P.head = M(.45, .45, .45, o.head, { p: [0, hy * s, 0] });
  const ay = ly + .7 * (o.bh || 1) - .05; P.armL = M(aw, .7 * (o.bh || 1), aw, o.arms, { top: 1, p: [-.36 * s, ay * s, 0] }); P.armR = M(aw, .7 * (o.bh || 1), aw, o.arms, { top: 1, p: [.36 * s, ay * s, 0] });
  for (const k in P) g.add(P[k]);
  const eye = o.eye || '#111', ex = mkBox(mats, .08 * s, .07 * s, .02 * s, eye, { glow: !!o.glowEye, p: [-.1 * s, (hy + .03) * s, .226 * s] }), ex2 = mkBox(mats, .08 * s, .07 * s, .02 * s, eye, { glow: !!o.glowEye, p: [.1 * s, (hy + .03) * s, .226 * s] }); g.add(ex, ex2);
  if (o.nose) { g.add(mkBox(mats, .1 * s, .18 * s, .12 * s, o.head, { p: [0, (hy - .05) * s, .28 * s] })); }
  if (o.snout) { g.add(mkBox(mats, .22 * s, .14 * s, .1 * s, '#d88a7a', { p: [0, (hy - .06) * s, .26 * s] })); }
  return { group: g, parts: P, mats, kind: 'biped' };
}
function quad(o) {
  const mats = [], g = new THREE.Group(), P = { legs: [] }; const lh = o.lh;
  P.body = mkBox(mats, o.bw, o.bh, o.bl, o.body, { p: [0, lh + o.bh / 2, 0] }); P.head = mkBox(mats, o.hs, o.hs, o.hs * .9, o.head, { p: [0, lh + o.bh * .85, o.bl / 2 + o.hs * .35] }); g.add(P.body, P.head);
  const pos = o.two ? [[-.12, 0], [.12, 0]] : [[-o.bw * .3, o.bl * .35], [o.bw * .3, o.bl * .35], [-o.bw * .3, -o.bl * .35], [o.bw * .3, -o.bl * .35]];
  for (const p of pos) { const l = mkBox(mats, o.lw, lh, o.lw, o.legs || o.body, { top: 1, p: [p[0], lh, p[1]] }); P.legs.push(l); g.add(l); }
  const ez = o.bl / 2 + o.hs * .35 + o.hs * .45; g.add(mkBox(mats, o.hs * .15, o.hs * .15, .02, '#111', { p: [-o.hs * .22, lh + o.bh * .9, ez] }), mkBox(mats, o.hs * .15, o.hs * .15, .02, '#111', { p: [o.hs * .22, lh + o.bh * .9, ez] }));
  if (o.extra) o.extra(g, mats, P, o); return { group: g, parts: P, mats, kind: 'quad' };
}
function spiderModel() {
  const mats = [], g = new THREE.Group(), P = { legs: [] };
  P.body = mkBox(mats, .6, .4, .7, '#2a2323', { p: [0, .5, 0] }); P.head = mkBox(mats, .4, .35, .4, '#3a2f2f', { p: [0, .52, .55] }); g.add(P.body, P.head);
  g.add(mkBox(mats, .09, .09, .02, '#ff2222', { glow: 1, p: [-.1, .56, .76] }), mkBox(mats, .09, .09, .02, '#ff2222', { glow: 1, p: [.1, .56, .76] }));
  for (let i = 0; i < 8; i++) { const side = i < 4 ? -1 : 1, k = i % 4; const l = mkBox(mats, .9, .07, .07, '#1c1717', { p: [0, 0, 0] }); l.geometry.translate(side * .45, 0, 0); const pv = new THREE.Group(); pv.position.set(side * .25, .45, -.25 + k * .22); pv.add(l); pv.userData = { side, k }; pv.rotation.z = side * -.5; pv.rotation.y = side * (.5 - k * .35); P.legs.push(pv); g.add(pv); }
  return { group: g, parts: P, mats, kind: 'spider' };
}
function creeperModel() {
  const mats = [], g = new THREE.Group(), P = { legs: [] };
  P.body = mkBox(mats, .5, .75, .3, '#4cae36', { p: [0, .75, 0] }); P.head = mkBox(mats, .5, .5, .5, '#56b83e', { p: [0, 1.38, 0] }); g.add(P.body, P.head);
  for (const [x, z] of [[-.13, .2], [.13, .2], [-.13, -.2], [.13, -.2]]) { const l = mkBox(mats, .22, .4, .22, '#3f9a2c', { top: 1, p: [x, .4, z] }); P.legs.push(l); g.add(l); }
  g.add(mkBox(mats, .12, .12, .02, '#111', { p: [-.1, 1.45, .26] }), mkBox(mats, .12, .12, .02, '#111', { p: [.1, 1.45, .26] }), mkBox(mats, .14, .2, .02, '#111', { p: [0, 1.28, .26] }));
  return { group: g, parts: P, mats, kind: 'quad' };
}
function wraithModel() {
  const mats = [], g = new THREE.Group(), P = { rods: [] }; P.head = mkBox(mats, .5, .5, .5, '#f0b020', { glow: 1, p: [0, 1.0, 0] }); g.add(P.head); g.add(mkBox(mats, .1, .08, .02, '#400', { p: [-.12, 1.05, .26] }), mkBox(mats, .1, .08, .02, '#400', { p: [.12, 1.05, .26] }));
  const ring = new THREE.Group(); ring.position.y = .9; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = mkBox(mats, .12, .6, .12, i % 2 ? '#ffcc33' : '#ff9a22', { glow: 1, p: [Math.cos(a) * .55, (i % 2) * .25 - .15, Math.sin(a) * .55] }); ring.add(r); } P.ring = ring; g.add(ring); return { group: g, parts: P, mats, kind: 'wraith' };
}
function dragonModel() {
  const mats = [], g = new THREE.Group(), P = { segs: [], wings: [] };
  P.head = new THREE.Group(); P.head.add(mkBox(mats, 1.6, 1.0, 2.2, '#17101c', { p: [0, 0, .6] }), mkBox(mats, .3, .3, .02, '#c06aff', { glow: 1, p: [-.45, .2, 1.72] }), mkBox(mats, .3, .3, .02, '#c06aff', { glow: 1, p: [.45, .2, 1.72] }), mkBox(mats, .4, .5, .4, '#2a1d30', { p: [-.5, .7, .2] }), mkBox(mats, .4, .5, .4, '#2a1d30', { p: [.5, .7, .2] })); g.add(P.head);
  for (let i = 0; i < 9; i++) { const s = new THREE.Group(); const sz = i === 0 ? 2.4 : 1.8 - i * .12; s.add(mkBox(mats, sz, sz * .8, 2.4, i % 2 ? '#1c1424' : '#241a2e', {})); const sp = mkBox(mats, .25, .5, .6, '#3a2a48', { p: [0, sz * .55, 0] }); s.add(sp); P.segs.push(s); g.add(s); }
  for (const side of [-1, 1]) { const w = new THREE.Group(); w.add(mkBox(mats, 5.5, .2, 1.8, '#120c18', { p: [side * 2.75, 0, 0] }), mkBox(mats, 3.5, .15, 1.2, '#1d1426', { p: [side * 6.5, 0, .2] })); w.position.set(side * 1.2, .5, 0); w.userData.side = side; P.wings.push(w); P.segs[0].add(w); }
  return { group: g, parts: P, mats, kind: 'dragon' };
}
const MOBDEF = {
  zombie: { hp: 20, w: .6, h: 1.8, sp: 2.6, kind: 'hostile', ai: 'melee', dmg: 3, sight: 30, burn: 1, xp: 5, drops: [['rotten_flesh', 0, 2]], model: () => biped({ head: '#6f9a55', body: '#2e8bb0', legs: '#3b3b99', arms: '#6f9a55' }), armsFwd: 1 },
  skeleton: { hp: 20, w: .6, h: 1.85, sp: 2.4, kind: 'hostile', ai: 'archer', dmg: 3, sight: 22, burn: 1, xp: 5, drops: [['bone', 0, 2], ['arrow', 0, 2]], model: () => biped({ head: '#dedbd0', body: '#c9c6bb', legs: '#bdbab0', arms: '#c9c6bb', aw: .14 }), armsFwd: 1 },
  creeper: { hp: 20, w: .6, h: 1.7, sp: 2.6, kind: 'hostile', ai: 'creeper', dmg: 0, sight: 20, xp: 5, drops: [['gunpowder', 0, 2]], model: creeperModel },
  spider: { hp: 16, w: 1.2, h: .9, sp: 3.6, kind: 'hostile', ai: 'spider', dmg: 2, sight: 20, xp: 5, drops: [['string', 0, 2], ['spider_eye', 0, 1, .4]], model: spiderModel },
  enderman: { hp: 40, w: .6, h: 2.8, sp: 3.4, kind: 'neutral', ai: 'ender', dmg: 6, sight: 40, xp: 5, drops: [['ender_pearl', 0, 1, .6]], model: () => biped({ head: '#151218', body: '#151218', legs: '#151218', arms: '#151218', s: 1.5, ly: .8, aw: .11, eye: '#d070ff', glowEye: 1 }) },
  pigman: { hp: 20, w: .6, h: 1.8, sp: 2.9, kind: 'neutral', ai: 'melee', dmg: 5, sight: 26, xp: 5, drops: [['gold_ingot', 0, 1, .4], ['rotten_flesh', 0, 1]], model: () => biped({ head: '#e59a8a', body: '#a3603e', legs: '#7a4a30', arms: '#e59a8a', snout: 1 }), armsFwd: 1, fireImmune: 1 },
  wraith: { hp: 20, w: .7, h: 1.6, sp: 3, kind: 'hostile', ai: 'wraith', dmg: 3, sight: 30, xp: 10, drops: [['blaze_rod', 0, 1, .5]], model: wraithModel, fly: 1, fireImmune: 1 },
  pig: { hp: 10, w: .8, h: .9, sp: 1.3, kind: 'passive', ai: 'animal', food: ['carrot', 'potato', 'beetroot'], drops: [['porkchop', 1, 3]], model: () => quad({ body: '#eea0a0', head: '#f0aaaa', legs: '#e08c8c', bw: .6, bh: .5, bl: .9, lh: .3, lw: .2, hs: .45, extra: (g, m) => g.add(mkBox(m, .24, .16, .1, '#d88a7a', { p: [0, .62, .98] })) }) },
  cow: { hp: 10, w: .9, h: 1.4, sp: 1.2, kind: 'passive', ai: 'animal', food: ['wheat'], drops: [['beef', 1, 3], ['leather', 0, 2]], model: () => quad({ body: '#4a3a2a', head: '#4a3a2a', legs: '#3a2c20', bw: .7, bh: .7, bl: 1.1, lh: .55, lw: .22, hs: .5, extra: (g, m) => { g.add(mkBox(m, .3, .5, .3, '#e8e8e8', { p: [.2, 1.0, .1] }), mkBox(m, .3, .4, .5, '#e8e8e8', { p: [-.22, .95, -.3] }), mkBox(m, .08, .2, .08, '#ddd', { p: [-.2, 1.5, .85] }), mkBox(m, .08, .2, .08, '#ddd', { p: [.2, 1.5, .85] })); } }) },
  sheep: { hp: 8, w: .9, h: 1.3, sp: 1.2, kind: 'passive', ai: 'animal', food: ['wheat'], drops: [['mutton', 1, 2], ['wool_white', 1, 1]], model: () => quad({ body: '#ececec', head: '#c8a888', legs: '#c8a888', bw: .75, bh: .7, bl: 1.0, lh: .5, lw: .16, hs: .4 }) },
  chicken: { hp: 4, w: .4, h: .7, sp: 1.2, kind: 'passive', ai: 'animal', food: ['wheat_seeds', 'beetroot_seeds'], drops: [['chicken', 1, 1], ['feather', 0, 2]], model: () => quad({ body: '#f2f2f2', head: '#f4f4f4', legs: '#e8b030', bw: .35, bh: .35, bl: .5, lh: .3, lw: .06, hs: .22, two: 1, extra: (g, m) => g.add(mkBox(m, .08, .06, .1, '#e8a020', { p: [0, .62, .42] }), mkBox(m, .06, .12, .1, '#d02a2a', { p: [0, .75, .3] })) }) },
  wolf: { hp: 8, w: .6, h: .85, sp: 3.6, kind: 'neutral', ai: 'wolf', dmg: 4, food: ['bone'], drops: [], model: () => quad({ body: '#d5d1c8', head: '#ded9cf', legs: '#c5c0b6', bw: .35, bh: .4, bl: .8, lh: .45, lw: .12, hs: .34, extra: (g, m) => g.add(mkBox(m, .1, .35, .1, '#c5c0b6', { p: [0, .85, -.5] }), mkBox(m, .1, .12, .08, '#c5c0b6', { p: [-.1, 1.12, .62] }), mkBox(m, .1, .12, .08, '#c5c0b6', { p: [.1, 1.12, .62] })) }) },
  cat: { hp: 10, w: .5, h: .6, sp: 3.2, kind: 'passive', ai: 'cat', food: ['cod', 'cooked_cod'], drops: [], model: () => quad({ body: '#d89a4a', head: '#dea253', legs: '#c88a3a', bw: .25, bh: .26, bl: .55, lh: .26, lw: .09, hs: .27, extra: (g, m) => g.add(mkBox(m, .07, .07, .5, '#c88a3a', { p: [0, .5, -.5] })) }) },
  villager: { hp: 20, w: .6, h: 1.8, sp: 1.2, kind: 'passive', ai: 'villager', drops: [], model: () => biped({ head: '#d8a888', body: '#7a5230', legs: '#5a3a20', arms: '#7a5230', nose: 1, bh: 1.15, ly: .55 }) },
  dragon: { hp: 200, w: 5, h: 3, sp: 16, kind: 'boss', ai: 'dragon', dmg: 10, xp: 500, drops: [], model: dragonModel, fly: 1, fireImmune: 1 },
};
const LEGAL_HOSTILE = ['zombie', 'skeleton', 'creeper', 'spider', 'enderman', 'pigman', 'wraith'];
function nameTag(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 40; const g = c.getContext('2d'); g.font = 'bold 26px monospace'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, 256, 40); g.fillStyle = '#fff'; g.fillText(text, 128, 29);
  const t = new THREE.CanvasTexture(c); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(1.6, .25, 1); s.renderOrder = 50; return s;
}
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
class Mob {
  constructor(type, x, y, z) {
    const C = this.C = MOBDEF[type]; this.type = type; this.x = x; this.y = y; this.z = z; this.vx = this.vy = this.vz = 0; this.w = C.w; this.h = C.h; this.hp = this.maxHp = C.hp; this.yaw = Math.random() * 6.28; this.onGround = false; this.dead = false; this.age = 0; this.phase = 0;
    this.attackCd = 0; this.hurtT = 0; this.fire = 0; this.aggro = 0; this.wanderT = 0; this.tx = x; this.tz = z; this.love = 0; this.breedCd = 0; this.baby = false; this.growT = 0; this.fuse = -1; this.tamed = false; this.tpCd = 3 + Math.random() * 4; this.shootCd = 2; this.fleeT = 0; this.homeX = x; this.homeZ = z; this.id = Mob.nid++; this.lightT = 0; this.stuck = 0; this.dive = 0; this.diveT = 8; this.deadT = 0; this.angle = Math.random() * 6.28; this.trail = [];
    const m = C.model(); this.group = m.group; this.parts = m.parts; this.mats = m.mats; this.mk = m.kind; this.roles = m.roles || {}; G.rend.gSolid.add(this.group); this.sync();
  }
  sync() { this.group.position.set(this.x, this.y, this.z); this.group.rotation.y = this.yaw; }
  dist(P) { return Math.hypot(this.x - P.x, this.z - P.z); }
  canSee(P) { const dx = P.x - this.x, dy = P.y + 1.5 - (this.y + this.h * .8), dz = P.z - this.z, d = Math.hypot(dx, dy, dz); if (d < 1) return true; return !G.world.raycast(this.x, this.y + this.h * .8, this.z, dx / d, dy / d, dz / d, d, false, true); }
  hurt(dmg, fx, fz, src, kb = 5) {
    if (this.dead || this.hurtT > .25 && this.type !== 'dragon') return; this.hp -= dmg; this.hurtT = .4; const dx = this.x - fx, dz = this.z - fz, d = Math.hypot(dx, dz) || 1;
    if (this.type !== 'dragon') { this.vx = dx / d * kb; this.vz = dz / d * kb; this.vy = Math.max(this.vy, 4.5); this.onGround = false; }
    if (this.C.kind === 'passive') this.fleeT = 5; else if (this.C.kind === 'neutral') this.aggro = 25; if (this.type === 'wolf' && this.tamed) this.aggro = 0;
    G.sfx('hurt'); G.rend.emit(this.x, this.y + this.h * .6, this.z, [.8, .1, .1], 6, 3, .1, .5);
    if (this.hp <= 0) this.die(src);
  }
  die(src) {
    if (this.dead) return; this.dead = true; this.group.parent && this.group.parent.remove(this.group); const C = this.C;
    if (this.type === 'dragon') { G.onDragonDead(this); return; }
    if (G.diff === 0 && C.kind === 'hostile') return;
    if (this.type === 'creeper' && this.fuse >= 0 && this.fuse < 0.01) return;
    if (!this.baby || true) for (const d of C.drops) { if (d[3] !== undefined && Math.random() > d[3]) continue; let n = d[1] + Math.floor(Math.random() * (d[2] - d[1] + 1)); if (this.baby) n = 0; if (this.onFire && (d[0] === 'beef' || d[0] === 'porkchop' || d[0] === 'chicken' || d[0] === 'mutton')) { G.spawnItem(this.x, this.y + .5, this.z, mkStack(ID['cooked_' + d[0]], n)); continue; } if (n > 0) G.spawnItem(this.x, this.y + .5, this.z, mkStack(ID[d[0]], n)); }
    if (src === 'player' && C.xp) G.player.addXp(C.xp); if (this.type === 'creeper' && src && src.type === 'skeleton') G.spawnItem(this.x, this.y + .5, this.z, mkStack(ID.gunpowder, 1));
    G.rend.emit(this.x, this.y + .5, this.z, [.9, .9, .9], 14, 3, .14, .7);
  }
  setLight(l) { for (const m of this.mats) { if (m.userData.glow) continue; m.color.copy(m.userData.base).multiplyScalar(l); } }
  turnTo(a, dt, rate = 8) { const d = angDiff(this.yaw, a); this.yaw += d * Math.min(1, dt * rate); }
  goTo(tx, tz, sp, dt, safe) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz); if (d < .15) { this.dvx = this.dvz = 0; return d; } const ux = dx / d, uz = dz / d; this.turnTo(Math.atan2(ux, uz), dt);
    if (safe) { const ax = this.x + ux * .9, az = this.z + uz * .9, W = G.world; let g = -1; for (let k = 0; k < 4; k++) { const b = W.get(Math.floor(ax), Math.floor(this.y) - k, Math.floor(az)); if (SOL[b] || b === WATER || b === LAVA) { g = b; break; } } if (g < 0 || g === WATER || g === LAVA) { this.dvx = this.dvz = 0; this.wanderT = 0; return d; } }
    this.dvx = ux * sp; this.dvz = uz * sp;
    if ((this.cx || this.cz) && this.onGround) { this.vy = 8.4; this.stuck += dt; } else this.stuck = Math.max(0, this.stuck - dt); return d;
  }
  wander(dt, sp) { this.wanderT -= dt; if (this.wanderT <= 0) { this.wanderT = 2 + Math.random() * 5; if (Math.random() < .35) { this.tx = this.x; this.tz = this.z; } else { const a = Math.random() * 6.28, r = 3 + Math.random() * 6; this.tx = this.x + Math.cos(a) * r; this.tz = this.z + Math.sin(a) * r; } if (this.C.ai === 'villager') { if (Math.hypot(this.tx - this.homeX, this.tz - this.homeZ) > 14) { this.tx = this.homeX; this.tz = this.homeZ; } } } if (Math.hypot(this.tx - this.x, this.tz - this.z) > .4) this.goTo(this.tx, this.tz, sp, dt, true); else { this.dvx = this.dvz = 0; } }
  update(dt) {
    if (this.dead) return; const P = G.player, W = G.world, C = this.C; this.age += dt; this.dvx = this.dvz = 0; if (this.hurtT > 0) this.hurtT -= dt; if (this.attackCd > 0) this.attackCd -= dt; if (this.breedCd > 0) this.breedCd -= dt; if (this.aggro > 0) this.aggro -= dt; if (this.fleeT > 0) this.fleeT -= dt; if (this.love > 0) this.love -= dt;
    if (this.baby) { this.growT += dt; if (this.growT > 120) this.baby = false; }
    const d = this.dist(P), dy = P.y - this.y;
    if (d > 90 && C.kind !== 'boss') { if (C.kind === 'hostile' || Math.random() < .002) { this.dead = true; this.group.parent && this.group.parent.remove(this.group); return; } }
    if (C.kind === 'hostile' && G.diff === 0 && this.type !== 'dragon') { this.die(null); this.dead = true; return; }
    const bx = Math.floor(this.x), by = Math.floor(this.y + .2), bz = Math.floor(this.z), inB = W.get(bx, by, bz); this.inWater = inB === WATER; const inLava = inB === LAVA || W.get(bx, Math.floor(this.y + .9), bz) === LAVA;
    if (inLava && !C.fireImmune) { this.fire = 6; this.lavaT = (this.lavaT || 0) + dt; if (this.lavaT > .5) { this.lavaT = 0; this.hurt(4, this.x, this.z, null, 0); } }
    if (C.burn && G.world.dim === 0 && G.dayF > .6 && G.rain < .3 && !this.inWater && (W.light(bx, Math.floor(this.y + 1), bz) >> 4) === 15) { this.fire = Math.max(this.fire, 3); }
    if (this.fire > 0) { this.fire -= dt; this.onFire = true; this.fireT = (this.fireT || 0) + dt; if (this.fireT > 1) { this.fireT = 0; if (!C.fireImmune) this.hurt(1.5, this.x, this.z, null, 0); } if (this.inWater) this.fire = 0; G.rend.emit(this.x, this.y + this.h, this.z, [1, .5, .1], 1, 1, .1, .4, -2); } else this.onFire = false;
    if (this.type === 'enderman' && this.inWater && !this.dead) { this.hurt(1, this.x, this.z, null, 0); this.teleport(); }
    this.ai(dt, P, W, C, d, dy);
    if (this.dead) return;
    if (C.fly) {
      if (this.type !== 'dragon') { this.vx += (this.dvx - this.vx) * Math.min(1, dt * 4); this.vz += (this.dvz - this.vz) * Math.min(1, dt * 4); this.vy += ((this.dvy || 0) - this.vy) * Math.min(1, dt * 4); physMove(W, this, this.vx * dt, this.vy * dt, this.vz * dt, 0); }
    } else {
      this.vx += (this.dvx - this.vx) * Math.min(1, dt * (this.onGround ? 12 : 3)); this.vz += (this.dvz - this.vz) * Math.min(1, dt * (this.onGround ? 12 : 3));
      if (this.inWater) { this.vy -= 8 * dt; this.vy = Math.max(this.vy, -2.5); if (this.target || this.stuck > .1 || true) this.vy += 18 * dt * (inB === WATER ? 1 : 0); this.vy = Math.min(this.vy, 2.5); } else this.vy -= 28 * dt; this.vy = Math.max(this.vy, -50);
      physMove(W, this, this.vx * dt, this.vy * dt, this.vz * dt, .6);
      if (this.y < -10) { this.dead = true; this.group.parent && this.group.parent.remove(this.group); return; }
    }
    // animation
    const sp = Math.hypot(this.vx, this.vz); this.phase += sp * dt * 3.2; const amp = Math.min(1, sp / 2) * .9, ph = Math.sin(this.phase) * amp, P2 = this.parts;
    if (this.mk === 'biped') { P2.legL.rotation.x = ph; P2.legR.rotation.x = -ph; if (C.armsFwd) { P2.armL.rotation.x = P2.armR.rotation.x = -1.45 + (this.attackCd > .6 ? .5 : 0) + Math.sin(this.age * 2) * .06; } else if (this.type === 'villager') { P2.armL.rotation.x = P2.armR.rotation.x = -.8; } else { P2.armL.rotation.x = -ph; P2.armR.rotation.x = ph; } }
    else if (this.mk === 'quad') { P2.legs.forEach((l, i) => l.rotation.x = (i === 0 || i === 3 ? ph : -ph)); if (this.type === 'chicken') P2.legs.forEach((l, i) => l.rotation.x = i ? -ph : ph); }
    else if (this.mk === 'spider') { P2.legs.forEach((l, i) => { l.rotation.y = l.userData.side * (.5 - l.userData.k * .35) + Math.sin(this.phase * 1.3 + i) * .25 * Math.min(1, sp); }); }
    else if (this.mk === 'mc') animMC(this, dt, sp);
    else if (this.mk === 'wraith') { P2.ring.rotation.y += dt * 3; P2.head.rotation.y = Math.sin(this.age) * .3; }
    const s = (this.baby ? .55 : 1) * (this.sizeS || 1); let sx = s; if (this.fuse >= 0) sx = s * (1 + Math.sin(this.fuse * 30) * .08 + (1.5 - this.fuse) * .12);
    this.group.scale.set(sx, s, sx);
    if (this.type === 'dragon') { this.animDragon(dt); } else { this.sync(); }
    this.lightT -= dt; if (this.lightT <= 0) { this.lightT = .3; const l = W.light(bx, by + 1, bz); const dayF = W.dim === 0 ? G.dayF : .8; this.setLight(clamp(Math.max((l >> 4) / 15 * (.18 + .82 * dayF), (l & 15) / 15) + .12, .15, 1)); }
    const hf = this.hurtT > 0 || this.fuse >= 0 && Math.sin(this.fuse * 40) > 0 ? 1 : 0; if (hf !== this._hf) { this._hf = hf; for (const m of this.mats) if (m.emissive) m.emissive.setRGB(hf * .55, hf * (this.fuse >= 0 ? .55 : 0), hf * (this.fuse >= 0 ? .55 : 0)); }
  }
  teleport(near) {
    const W = G.world, P = G.player; for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, r = near ? 3 + Math.random() * 4 : 6 + Math.random() * 12, x = Math.floor((near ? P.x : this.x) + Math.cos(a) * r), z = Math.floor((near ? P.z : this.z) + Math.sin(a) * r); if (!W.isLoaded(x, z)) continue; let y = Math.floor(W.dim === 1 ? this.y : W.surfaceY(x, z)); if (W.dim === 1) { y = Math.floor(this.y) + Math.floor(Math.random() * 6) - 3; } if (!SOL[W.get(x, y - 1, z)] || W.get(x, y, z) || W.get(x, y + 1, z) || W.get(x, y + 2, z)) continue; G.rend.emit(this.x, this.y + 1, this.z, [.7, .2, 1], 12, 2, .1, .8, 0); this.x = x + .5; this.y = y; this.z = z + .5; this.vx = this.vz = 0; G.sfx('tp'); G.rend.emit(this.x, this.y + 1, this.z, [.7, .2, 1], 12, 2, .1, .8, 0); return; }
  }
  ai(dt, P, W, C, d, dy) {
    const hostile = C.kind === 'hostile', diffM = [0, .5, 1, 1.5][G.diff]; const inCreative = P.mode === 'creative';
    switch (C.ai) {
      case 'melee': case 'spider': case 'wolf': {
        let chase = false;
        if (this.type === 'wolf') { if (this.tamed) { this.ownerAI(dt, P, W, d); return; } chase = this.aggro > 0; }
        else if (hostile) chase = d < C.sight && !inCreative && (this.type !== 'spider' || G.world.dim !== 0 || G.dayF < .5 || this.aggro > 0 || (P.y > 0 && W.light(Math.floor(this.x), Math.floor(this.y + 1), Math.floor(this.z)) >> 4) < 8) && (d < 14 || this.canSee(P));
        else chase = this.aggro > 0 && !inCreative;
        if (chase) {
          this.goTo(P.x, P.z, C.sp * (this.type === 'spider' ? 1 : 1) * (this.hurtT > 0 ? .3 : 1), dt, false);
          if (this.type === 'spider' && d < 4.5 && d > 2 && this.onGround && this.attackCd <= 0 && Math.abs(dy) < 2) { this.vy = 6.5; this.vx = (P.x - this.x) / d * 7; this.vz = (P.z - this.z) / d * 7; this.attackCd = 1.2; }
          if (d < (this.type === 'spider' ? 1.5 : 1.35) && Math.abs(dy) < 1.8 && this.attackCd <= 0) { P.hurt(C.dmg * diffM, this.x, this.z, this); this.attackCd = 1; }
        } else this.wander(dt, C.sp * .4); break;
      }
      case 'archer': {
        if (d < C.sight && !inCreative && this.canSee(P)) {
          this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt); this.shootCd -= dt;
          if (d < 5) this.goTo(this.x - (P.x - this.x), this.z - (P.z - this.z), C.sp, dt, true); else if (d > 11) this.goTo(P.x, P.z, C.sp, dt, false); else { const a = Math.atan2(P.z - this.z, P.x - this.x) + Math.PI / 2; this.goTo(this.x + Math.cos(a) * 3 * (Math.sin(this.age * .5) > 0 ? 1 : -1), this.z + Math.sin(a) * 3 * (Math.sin(this.age * .5) > 0 ? 1 : -1), C.sp * .6, dt, true); }
          if (this.shootCd <= 0 && d < 20) { this.shootCd = 1.6 + Math.random(); const ox = this.x, oy = this.y + 1.5, oz = this.z, tx = P.x, ty = P.y + 1.2, tz = P.z, dd = Math.hypot(tx - ox, ty - oy, tz - oz); G.shootArrow(ox, oy, oz, (tx - ox) / dd * 22 + rand(-1, 1), (ty - oy) / dd * 22 + dd * .22, (tz - oz) / dd * 22 + rand(-1, 1), 3 * diffM, this); }
        } else this.wander(dt, C.sp * .4); break;
      }
      case 'creeper': {
        if (d < C.sight && !inCreative && (d < 12 || this.canSee(P))) {
          if (this.fuse < 0) { this.goTo(P.x, P.z, C.sp, dt, false); if (d < 2.8 && Math.abs(dy) < 2) { this.fuse = 1.5; G.sfx('fuse'); } }
          else { this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt); if (d > 6) this.fuse = -1; else { this.fuse -= dt; if (this.fuse <= 0) { this.dead = true; this.group.parent && this.group.parent.remove(this.group); G.explode(this.x, this.y + .6, this.z, 3.3 * (G.diff === 3 ? 1.1 : 1), true, this); } } }
        } else { this.fuse = -1; this.wander(dt, C.sp * .4); } break;
      }
      case 'ender': {
        this.tpCd -= dt; const ex = P.x - this.x, ez = P.z - this.z, ey = P.y + 1.6 - (this.y + 2.4), dd = Math.hypot(ex, ey, ez);
        if (dd < 48 && !inCreative) { const dir = P.dir(); const dot = (-ex * dir[0] - ey * dir[1] - ez * dir[2]) / dd; if (dot > .985 && this.canSee(P)) { this.aggro = Math.max(this.aggro, 30); } }
        if (this.aggro > 0 && !inCreative) { this.goTo(P.x, P.z, C.sp, dt, false); if (d < 1.6 && Math.abs(dy) < 2.5 && this.attackCd <= 0) { P.hurt(C.dmg * diffM, this.x, this.z, this); this.attackCd = 1.2; } if (this.tpCd <= 0 && d > 8) { this.tpCd = 5 + Math.random() * 4; this.teleport(true); } }
        else { this.wander(dt, C.sp * .3); if (this.tpCd <= 0) { this.tpCd = 8 + Math.random() * 10; if (Math.random() < .4) this.teleport(); } } break;
      }
      case 'wraith': {
        if (d < C.sight && !inCreative && this.canSee(P)) {
          this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt); const want = P.y + 2.5, a = this.age * .6, tx = P.x + Math.cos(a) * 8, tz = P.z + Math.sin(a) * 8, ux = tx - this.x, uz = tz - this.z, ul = Math.hypot(ux, uz) || 1;
          this.dvx = ux / ul * C.sp * .6; this.dvz = uz / ul * C.sp * .6; this.dvy = clamp((want - this.y) * 1.5, -3, 3); this.shootCd -= dt;
          if (this.shootCd <= 0) { this.shootCd = 3; const ox = this.x, oy = this.y + 1, oz = this.z, dd = Math.hypot(P.x - ox, P.y + 1 - oy, P.z - oz); for (let i = 0; i < 3; i++)setTimeout(() => { if (!this.dead) G.shootFireball(ox, oy, oz, (P.x - ox) / dd * 11, (P.y + 1 - oy) / dd * 11, (P.z - oz) / dd * 11, this); }, i * 300); }
        } else { this.dvy = Math.sin(this.age) * .8; this.wander(dt, C.sp * .3); } break;
      }
      case 'animal': case 'cat': {
        if (this.type === 'cat' && this.tamed) { this.ownerAI(dt, P, W, d); return; }
        if (this.fleeT > 0) { this.goTo(this.x + (this.x - P.x), this.z + (this.z - P.z), C.sp * 2.2, dt, false); return; }
        const held = P.heldId(); const foodOK = C.food && C.food.some(n => ID[n] === held);
        if (this.love > 0) { let mate = null, md = 12; for (const o of G.mobs) if (o !== this && o.type === this.type && o.love > 0 && !o.dead) { const dd2 = Math.hypot(o.x - this.x, o.z - this.z); if (dd2 < md) { md = dd2; mate = o; } } if (mate) { this.goTo(mate.x, mate.z, C.sp * 1.4, dt, true); if (md < 1.5 && this.id < mate.id) { this.love = mate.love = 0; this.breedCd = mate.breedCd = 300; const b = G.spawnMob(this.type, (this.x + mate.x) / 2, this.y, (this.z + mate.z) / 2); if (b) { b.baby = true; b.growT = 0; } G.rend.emit(this.x, this.y + 1, this.z, [1, .3, .5], 12, 2, .12, 1, -3); G.player.addXp(3); } return; } }
        if (foodOK && d < 9 && d > 1.8 && !this.baby) { this.goTo(P.x, P.z, C.sp * 1.2, dt, true); return; }
        this.wander(dt, C.sp); break;
      }
      case 'villager': this.wander(dt, C.sp); if (d < 6 && d > 2.5 && Math.random() < .01) this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), 1); break;
      case 'dragon': this.dragonAI(dt, P, W); break;
    }
  }
  ownerAI(dt, P, W, d) {
    const C = this.C; if (d > 22) { this.x = P.x + rand(-2, 2); this.z = P.z + rand(-2, 2); this.y = P.y + 1; this.vy = 0; return; }
    let tgt = null, td = 9; if (this.type === 'wolf') for (const o of G.mobs) if (!o.dead && o.C.kind === 'hostile') { const dd = Math.hypot(o.x - this.x, o.z - this.z); if (dd < td) { td = dd; tgt = o; } }
    if (tgt) { this.goTo(tgt.x, tgt.z, C.sp, dt, false); if (td < 1.4 && this.attackCd <= 0) { tgt.hurt(4, this.x, this.z, null); this.attackCd = 1; } }
    else if (d > 4) this.goTo(P.x, P.z, C.sp * (d > 8 ? 1.2 : .8), dt, true); else this.wander(dt, C.sp * .3);
  }
  interact(P, held) {
    const C = this.C;
    if (C.food && held && C.food.some(n => ID[n] === held.id)) {
      if (this.type === 'wolf' || this.type === 'cat') { if (!this.tamed) { P.consume(1); if (Math.random() < .35) { this.tamed = true; G.rend.emit(this.x, this.y + 1, this.z, [1, .3, .5], 14, 2, .12, 1, -3); G.toast(pretty(this.type) + ' tamed!'); } else G.rend.emit(this.x, this.y + 1, this.z, [.5, .5, .5], 6, 2, .1, .6); return true; } else if (this.hp < this.maxHp) { P.consume(1); this.hp = Math.min(this.maxHp, this.hp + 4); return true; } return false; }
      if (this.breedCd <= 0 && this.love <= 0 && !this.baby) { P.consume(1); this.love = 30; G.rend.emit(this.x, this.y + 1.2, this.z, [1, .3, .5], 10, 2, .12, 1, -3); return true; } if (this.baby) { P.consume(1); this.growT += 20; return true; } return false;
    }
    if (this.type === 'villager') { G.ui.openTrade(this); return true; }
    if (this.type === 'sheep' && held && held.id === ID.shears && !this.sheared) { this.sheared = true; G.spawnItem(this.x, this.y + .8, this.z, mkStack(ID.wool_white, 1 + Math.floor(Math.random() * 3))); P.damageHeld(1); this.mats.forEach(m => { if (m.userData.base.getHex() === 0xececec) { m.userData.base.setHex(0xd0b090); } }); return true; }
    return false;
  }
  /* ----- dragon ----- */
  dragonAI(dt, P, W) {
    this.angle += dt * .35; this.diveT -= dt; this.shootCd -= dt; const R = 46; let tx = Math.cos(this.angle) * R, tz = Math.sin(this.angle) * R, ty = 92 + Math.sin(this.age * .6) * 8;
    if (this.dive > 0) { this.dive -= dt; tx = P.x; tz = P.z; ty = P.y + 1.5; if (Math.hypot(P.x - this.x, P.z - this.z, P.y - this.y) < 5 && this.attackCd <= 0) { P.hurt(10 * [0, .5, 1, 1.5][G.diff], this.x, this.z, this); this.attackCd = 2; P.vy = 8; } }
    else if (this.diveT <= 0 && P.mode !== 'creative') { this.diveT = 14 + Math.random() * 6; this.dive = 6; G.toast('The Ender Dragon dives!'); }
    else if (this.shootCd <= 0 && Math.hypot(P.x - this.x, P.z - this.z) < 60) { this.shootCd = 6; const dd = Math.hypot(P.x - this.x, P.y - this.y, P.z - this.z) || 1; G.shootFireball(this.x, this.y, this.z, (P.x - this.x) / dd * 14, (P.y - this.y) / dd * 14, (P.z - this.z) / dd * 14, this, true); }
    const dx = tx - this.x, dy = ty - this.y, dz = tz - this.z, dl = Math.hypot(dx, dy, dz) || 1, sp = (this.dive > 0 ? 20 : 11); this.vx += (dx / dl * sp - this.vx) * Math.min(1, dt * 1.5); this.vy += (dy / dl * sp - this.vy) * Math.min(1, dt * 1.5); this.vz += (dz / dl * sp - this.vz) * Math.min(1, dt * 1.5);
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt; this.yaw = Math.atan2(this.vx, this.vz); this.trail.unshift([this.x, this.y, this.z, this.yaw]); if (this.trail.length > 90) this.trail.pop();
    if (this.dive <= 0 && this.y > 70 && Math.hypot(this.x, this.z) < 60) { }
  }
  animDragon(dt) {
    this.group.scale.set(1, 1, 1); this.group.position.set(this.x, this.y, this.z); this.group.rotation.set(0, 0, 0); this.parts.head.rotation.y = this.yaw; this.parts.head.position.set(0, 0, 0);
    const segs = this.parts.segs; this.group.rotation.y = 0;
    segs.forEach((s, i) => { const t = this.trail[Math.min(this.trail.length - 1, (i + 1) * 8)] || [this.x, this.y, this.z, this.yaw]; s.position.set(t[0] - this.x, t[1] - this.y, t[2] - this.z); s.rotation.y = t[3]; });
    const fl = Math.sin(this.age * 3); this.parts.wings.forEach(w => { w.rotation.z = w.userData.side * fl * .5; });
    if (this.hp <= 0) return; G.ui.boss(this.hp / this.maxHp);
  }
}
Mob.nid = 1;
function rayEntities(list, ox, oy, oz, dx, dy, dz, max) {
  let best = null, bt = max;
  for (const e of list) { if (e.dead) continue; const hw = e.w / 2 + .05, t = rayAABB(ox, oy, oz, dx, dy, dz, [e.x - hw, e.y, e.z - hw, e.x + hw, e.y + e.h, e.z + hw]); if (t >= 0 && t < bt) { bt = t; best = e; } }
  return best ? { e: best, t: bt } : null;
}
/* ---------- dropped items ---------- */
class ItemEntity {
  constructor(x, y, z, stack, vx, vy, vz) {
    this.x = x; this.y = y; this.z = z; this.vx = vx !== undefined ? vx : rand(-1.5, 1.5); this.vy = vy !== undefined ? vy : rand(3, 5); this.vz = vz !== undefined ? vz : rand(-1.5, 1.5); this.w = .25; this.h = .25; this.stack = stack; this.age = 0; this.delay = .6; this.dead = false; this.onGround = false;
    this.spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(stack.id), transparent: true })); this.spr.scale.set(.42, .42, 1); G.rend.gFx.add(this.spr);
  }
  remove() { this.dead = true; G.rend.gFx.remove(this.spr); this.spr.material.dispose(); }
  update(dt) {
    if (this.dead) return; const W = G.world, P = G.player; this.age += dt; this.delay -= dt;
    this.vy -= 22 * dt; physMove(W, this, this.vx * dt, this.vy * dt, this.vz * dt, 0); if (this.onGround) { this.vx *= .85; this.vz *= .85; }
    const b = W.get(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z)); if (b === WATER) { this.vy += 30 * dt; this.vy = Math.min(this.vy, 1.5); this.vx *= .95; this.vz *= .95; } if (b === LAVA || b === ID.fire) { this.remove(); G.rend.emit(this.x, this.y, this.z, [1, .5, .1], 5); return; }
    if (this.age > 300 || this.y < -20) { this.remove(); return; }
    const dx = P.x - this.x, dy = P.y + .8 - this.y, dz = P.z - this.z, d = Math.hypot(dx, dy, dz);
    if (this.delay <= 0 && !P.dead && d < 2.2 && P.canTake(this.stack)) { if (d < .9) { const left = P.give(this.stack); G.sfx('pop'); if (!left) { this.remove(); return; } else this.stack = left; } else { this.vx += dx / d * 30 * dt; this.vy += dy / d * 30 * dt + 22 * dt; this.vz += dz / d * 30 * dt; } }
    if (!this.dead && this.age > 2 && (Math.floor(this.age * 10) % 10 === 0)) { for (const o of G.items) if (o !== this && !o.dead && o.stack.id === this.stack.id && !this.stack.e && !o.stack.e && Math.abs(o.x - this.x) < 1 && Math.abs(o.z - this.z) < 1 && Math.abs(o.y - this.y) < 1 && this.stack.n + o.stack.n <= maxStack(this.stack.id) && o.age < this.age) { this.stack.n += o.stack.n; o.remove(); break; } }
    this.spr.position.set(this.x, this.y + .25 + Math.sin(this.age * 3) * .06, this.z); const l = W.light(Math.floor(this.x), Math.floor(this.y + .3), Math.floor(this.z)); const f = clamp(Math.max((l >> 4) / 15 * (.2 + .8 * (W.dim === 0 ? G.dayF : .8)), (l & 15) / 15) + .2, .25, 1); this.spr.material.color.setScalar(f);
  }
}
/* ---------- projectiles ---------- */
class Proj {
  constructor(type, x, y, z, vx, vy, vz, owner, dmg, big) {
    this.type = type; this.x = x; this.y = y; this.z = z; this.vx = vx; this.vy = vy; this.vz = vz; this.owner = owner; this.dmg = dmg; this.dead = false; this.life = 0; this.stuck = 0; this.big = big; this.w = .2; this.h = .2;
    const col = type === 'arrow' ? 0xcccccc : type === 'pearl' ? 0x1fa88a : 0xff7a1a;
    this.mesh = new THREE.Mesh(type === 'arrow' ? new THREE.BoxGeometry(.05, .05, .7) : new THREE.SphereGeometry(type === 'fire' && big ? .7 : .22, 8, 6), new THREE.MeshBasicMaterial({ color: col })); G.rend.gFx.add(this.mesh);
  }
  remove() { this.dead = true; G.rend.gFx.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
  update(dt) {
    if (this.dead) return; const W = G.world; this.life += dt;
    if (this.stuck > 0) { this.stuck -= dt; if (this.stuck <= 0) this.remove(); return; }
    if (this.life > 20) { this.remove(); return; }
    const g = this.type === 'fire' ? 0 : 20; this.vy -= g * dt; const n = Math.ceil(Math.hypot(this.vx, this.vy, this.vz) * dt / .4) || 1;
    for (let i = 0; i < n; i++) {
      this.x += this.vx * dt / n; this.y += this.vy * dt / n; this.z += this.vz * dt / n;
      const id = W.get(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z));
      if (id && SOL[id] && !BLOCKS[id].cut || (id && BLOCKS[id].shape === null && SOL[id])) { this.hitBlock(); return; }
      if (id === WATER && this.type !== 'arrow') { }
      const P = G.player;
      if (this.owner !== 'player' && !P.dead && Math.abs(this.x - P.x) < .45 && Math.abs(this.z - P.z) < .45 && this.y > P.y && this.y < P.y + 1.8) { this.hitPlayer(); return; }
      for (const m of G.mobs) { if (m.dead || m === this.owner) continue; if (this.owner !== 'player' && this.owner && this.owner.C && this.owner.C.kind === 'hostile' && m.C.kind === 'hostile') continue; const hw = m.w / 2 + .1; if (Math.abs(this.x - m.x) < hw && Math.abs(this.z - m.z) < hw && this.y > m.y - .1 && this.y < m.y + m.h) { this.hitMob(m); return; } }
    }
    this.mesh.position.set(this.x, this.y, this.z); if (this.type === 'arrow') this.mesh.lookAt(this.x + this.vx, this.y + this.vy, this.z + this.vz);
    if (this.type === 'fire') G.rend.emit(this.x, this.y, this.z, [1, .5, .1], 1, .5, .15, .3, 0);
  }
  hitPlayer() { const P = G.player; if (this.type === 'arrow') { P.hurt(this.dmg, this.x - this.vx, this.z - this.vz, null); this.remove(); } else if (this.type === 'fire') { P.hurt(this.big ? 8 : 4, this.x, this.z, null); P.fire = 5; if (this.big) G.explode(this.x, this.y, this.z, 2, false); this.remove(); } else if (this.type === 'pearl') { } }
  hitMob(m) { if (this.type === 'arrow') { m.hurt(this.dmg, this.x - this.vx, this.z - this.vz, this.owner === 'player' ? 'player' : null, 3); this.remove(); } else if (this.type === 'fire') { m.hurt(4, this.x, this.z, null); if (!m.C.fireImmune) m.fire = 5; this.remove(); } else if (this.type === 'pearl') { m.hurt(0, this.x, this.z, null); this.hitBlock(); } }
  hitBlock() {
    if (this.type === 'arrow') { this.stuck = 5; G.sfx('click'); } else if (this.type === 'fire') { G.explode(this.x, this.y, this.z, this.big ? 3 : 1.2, false, null, true); this.remove(); }
    else if (this.type === 'pearl') { const P = G.player; G.rend.emit(P.x, P.y + 1, P.z, [.7, .2, 1], 14, 2, .1, .8, 0); P.x = this.x - this.vx * .02; P.y = this.y + .1; P.z = this.z - this.vz * .02; P.vy = 0; P.fall = 0; P.hurt(5, P.x, P.z, null, 0); G.sfx('tp'); G.rend.emit(P.x, P.y + 1, P.z, [.7, .2, 1], 14, 2, .1, .8, 0); this.remove(); }
  }
}
/* ---------- remote players (multiplayer) ---------- */
class RemotePlayer {
  constructor(id, name) {
    this.id = id; this.name = name; const m = biped({ head: '#c58c64', body: '#3a9ad9', legs: '#3a3aa8', arms: '#c58c64' }); this.group = m.group; this.parts = m.parts; this.mats = m.mats; this.tag = nameTag(name); this.tag.position.y = 2.25; this.group.add(this.tag);
    this.x = this.tx = 0; this.y = this.ty = 0; this.z = this.tz = 0; this.yaw = this.tyaw = 0; this.phase = 0; this.dim = 0; G.rend.gSolid.add(this.group);
  }
  update(dt) { const k = Math.min(1, dt * 10), sp = Math.hypot(this.tx - this.x, this.tz - this.z) / Math.max(dt, .001); this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k; this.z += (this.tz - this.z) * k; this.yaw += angDiff(this.yaw, this.tyaw) * k; this.phase += sp * dt * 2.5; const a = Math.sin(this.phase) * Math.min(1, sp / 3) * .8; this.parts.legL.rotation.x = a; this.parts.legR.rotation.x = -a; this.parts.armL.rotation.x = -a; this.parts.armR.rotation.x = a; this.group.position.set(this.x, this.y, this.z); this.group.rotation.y = this.yaw; this.group.visible = this.dim === G.world.dim; }
  remove() { G.rend.gSolid.remove(this.group); }
}
