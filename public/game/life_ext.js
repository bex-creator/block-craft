'use strict';
/* =====================================================================
   LIFE EXTENSION (loaded after audio.js, before main.js)
   - mob update LOD scheduling (far mobs tick at 10 Hz), obstacle side-stepping, door opening
   - hostile AI: last-seen search, difficulty scaling, group alerts, separation, burners seek shade
   - wildlife: herds, resting at night, drinking, predator/prey, fish schooling, biome-based population
   - villagers: professions from workstations, work/gather/sleep routine, farming, threat response, breeding
   - farming: biome/light/moisture crop growth, composter, extra workstation uses, food side effects
   - world: fluid + gravity re-activation across chunk borders
   ===================================================================== */
Object.assign(AMBIENT, { shattered_spires: [[.8, .75, .6], .3, .1], volcanic_highlands: [[1, .45, .15], .9, .2], glowfen: [[.4, 1, .8], .1, .16], amethyst_steppe: [[.85, .6, 1], .3, .08] });
const LF = { dx: [1, -1, 0, 0], dz: [0, 0, 1, -1] };
const isDoorId = id => { const b = BLOCKS[id]; return !!b && b.shape === 'door' && !b.ironDoor; };
function setDoor(W, x, y, z, open) {
  const m = W.getMeta(x, y, z), low = (m & 8) ? y - 1 : y, lm = W.getMeta(x, low, z), nm = open ? (lm | 4) : (lm & ~4); if (nm === lm) return false;
  W.setMeta(x, low, z, nm, false); W.setMeta(x, low + 1, z, (W.getMeta(x, low + 1, z) & ~4) | (nm & 4), false); if (G.sfx) G.sfx('door'); if (G.netBlock) { G.netBlock(x, low, z, W.get(x, low, z), nm); G.netBlock(x, low + 1, z, W.get(x, low + 1, z), W.getMeta(x, low + 1, z)); } return true;
}
function openDoorAhead(self) {
  const W = G.world, sp = Math.hypot(self.dvx, self.dvz) || 1, ux = self.dvx / sp, uz = self.dvz / sp;
  for (const k of [.6, 1.1]) { const x = Math.floor(self.x + ux * k), z = Math.floor(self.z + uz * k), y = Math.floor(self.y + .1); for (const yy of [y, y + 1]) if (isDoorId(W.get(x, yy, z))) { const m = W.getMeta(x, yy, z), low = (m & 8) ? yy - 1 : yy; if (!(W.getMeta(x, low, z) & 4)) { setDoor(W, x, low, z, true); setTimeout(() => { if (!G.world || G.world !== W) return; const near = G.mobs.some(o => !o.dead && Math.hypot(o.x - (x + .5), o.z - (z + .5)) < 1.6); if (!near) setDoor(W, x, low, z, false); }, 2200); return true; } } }
  return false;
}
/* ---------- LOD scheduling + obstacle avoidance + group alert ---------- */
{
  const _upd = Mob.prototype.update;
  Mob.prototype.update = function (dt) {
    const P = G.player;
    if (P && this.C.kind !== 'boss' && this.type !== 'dragon') {
      const d = Math.hypot(this.x - P.x, this.z - P.z);
      if (d > 40) { this._lod = (this._lod || 0) + dt; const step = d > 70 ? .2 : .1; if (this._lod < step) { this.dvx = this.dvz = 0; return; } let n = Math.min(2, Math.round(this._lod / .1)); const sub = Math.min(.1, this._lod / n); this._lod = 0; for (let i = 0; i < n; i++) _upd.call(this, sub); return; }
    }
    _upd.call(this, dt);
  };
  const _goTo = Mob.prototype.goTo;
  Mob.prototype.goTo = function (tx, tz, sp, dt, safe) {
    if (this.stuck > .4) { this.sideT = (this.sideT || 0) + dt; if (this.sideT > .9) { this.sideT = 0; this.side = -(this.side || 1); this.stuck = 0; } const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz) || 1, s = this.side || 1; tx = this.x + dx / d * 2 - dz / d * 3 * s; tz = this.z + dz / d * 2 + dx / d * 3 * s; } else if (this.stuck <= 0) this.sideT = 0;
    const r = _goTo.call(this, tx, tz, sp, dt, safe);
    if ((this.cx || this.cz) && (this.C.kind === 'hostile' ? G.diff >= 2 && this.type !== 'creeper' && this.C.ai !== 'spider' : this.type === 'villager')) { this.doorT = (this.doorT || 0) - dt; if (this.doorT <= 0) { this.doorT = .35; openDoorAhead(this); } }
    return r;
  };
  const _hurt = Mob.prototype.hurt;
  Mob.prototype.hurt = function (dmg, fx, fz, src, kb) {
    const r = _hurt.call(this, dmg, fx, fz, src, kb);
    if (!this.dead && this.C.kind === 'hostile' && src) for (const o of G.mobs) { if (o === this || o.dead || o.C.kind !== 'hostile' || o.type !== this.type) continue; if (Math.hypot(o.x - this.x, o.z - this.z) < 16) { o.aggro = Math.max(o.aggro, 8); o.lastSeen = { x: G.player.x, z: G.player.z, t: G.dayTime + G.frames }; o.lastSeenAt = performance.now(); } }
    if (this.type === 'villager') for (const o of G.mobs) if (o.type === 'villager' && !o.dead && Math.hypot(o.x - this.x, o.z - this.z) < 20) o.alarm = 8;
    if (this.C.kind === 'passive' && this.C.ai === 'animal') for (const o of G.mobs) if (o !== this && !o.dead && o.type === this.type && Math.hypot(o.x - this.x, o.z - this.z) < 10) o.fleeT = Math.max(o.fleeT || 0, 3);
    return r;
  };
}
/* ---------- hostile + wildlife behaviour layer ---------- */
const PREY = { wolf: ['sheep', 'rabbit'], fox: ['chicken', 'rabbit'], ocelot: ['chicken', 'rabbit'], polar_bear: ['salmon', 'cod'] };
const DRINKABLE = new Set([ID.grass, ID.dirt, ID.sand, ID.mud, ID.podzol, ID.red_sand, ID.snowy_grass, ID.moss_block, ID.coarse_dirt, ID.mycelium]);
function animalLife(self, dt, P, W, C, d) {
  const dim = W.dim, t = performance.now();
  // predator / prey
  if (PREY[self.type] && !self.tamed && !self.baby && G.diff > 0) {
    self.huntT = (self.huntT || 0) - dt;
    if (self.huntT <= 0) { self.huntT = .6 + Math.random() * .4; self.prey = null; let bd = 11; for (const o of G.mobs) { if (o.dead || !PREY[self.type].includes(o.type)) continue; const dd = Math.hypot(o.x - self.x, o.z - self.z); if (dd < bd && Math.abs(o.y - self.y) < 3) { bd = dd; self.prey = o; } } if (self.prey) self.prey.fleeT = Math.max(self.prey.fleeT || 0, 2.5); }
    if (self.prey && !self.prey.dead && !(self.type === 'wolf' && self.aggro > 0)) { const p = self.prey, dd = Math.hypot(p.x - self.x, p.z - self.z); self.goTo(p.x, p.z, C.sp * 1.15, dt, false); if (dd < 1.3 && self.attackCd <= 0) { p.hurt(3, self.x, self.z, null, 4); self.attackCd = 1; } return true; }
  }
  if (C.ai !== 'animal' || self.tamed || self.fleeT > 0 || self.love > 0) return false;
  // rest at night (a stable minority stay awake so the world is never frozen)
  if (dim === 0 && G.dayF < .22 && !self.baby && (self.id % 5) && !(self.eatT > 0)) { self.dvx = self.dvz = 0; self.resting = true; return true; } self.resting = false;
  // herd cohesion
  self.herdT = (self.herdT || 0) - dt;
  if (self.herdT <= 0) { self.herdT = 1.5 + Math.random(); let sx = 0, sz = 0, n = 0; for (const o of G.mobs) if (o !== self && !o.dead && o.type === self.type && Math.abs(o.x - self.x) < 22 && Math.abs(o.z - self.z) < 22) { sx += o.x; sz += o.z; n++; } if (n) { const cx = sx / n, cz = sz / n, dd = Math.hypot(cx - self.x, cz - self.z); if (dd > 9 && Math.random() < .55) { self.gather = { x: cx, z: cz }; self.gatherT = 3; } } }
  if (self.gatherT > 0 && self.gather) { self.gatherT -= dt; if (Math.hypot(self.gather.x - self.x, self.gather.z - self.z) > 3) { self.goTo(self.gather.x, self.gather.z, C.sp * .7, dt, true); return true; } self.gatherT = 0; }
  // drinking
  self.thirst = (self.thirst === undefined ? 30 + Math.random() * 60 : self.thirst) - dt;
  if (self.thirst <= 0 && !self.baby) {
    if (!self.drinkAt) { let found = null; for (let k = 0; k < 14 && !found; k++) { const a = Math.random() * 6.28, r = 3 + Math.random() * 8, x = Math.floor(self.x + Math.cos(a) * r), z = Math.floor(self.z + Math.sin(a) * r), y = Math.floor(self.y); for (let yy = y + 1; yy >= y - 2; yy--) if (W.get(x, yy, z) === WATER && W.get(x, yy + 1, z) === 0) { for (let q = 0; q < 4; q++) { const nx = x + LF.dx[q], nz = z + LF.dz[q]; if (SOL[W.get(nx, yy, nz)] === 0 && SOL[W.get(nx, yy - 1, nz)] && W.get(nx, yy, nz) === 0) { found = { x: nx + .5, z: nz + .5, wx: x + .5, wz: z + .5 }; break; } } break; } } if (found) self.drinkAt = found; else self.thirst = 20 + Math.random() * 20; }
    if (self.drinkAt) { const q = self.drinkAt, dd = Math.hypot(q.x - self.x, q.z - self.z); if (dd > 1.1) { self.goTo(q.x, q.z, C.sp * .8, dt, true); self.drinkTimeout = (self.drinkTimeout || 0) + dt; if (self.drinkTimeout > 14) { self.drinkAt = null; self.drinkTimeout = 0; self.thirst = 30; } } else { self.dvx = self.dvz = 0; self.turnTo(Math.atan2(q.wx - self.x, q.wz - self.z), dt); self.drinkT = (self.drinkT || 0) + dt; if (self.drinkT > 2.5) { self.drinkT = 0; self.drinkAt = null; self.thirst = 50 + Math.random() * 60; self.hp = Math.min(self.maxHp, self.hp + 1); } else if (Math.random() < dt * 6) G.rend.emit(q.wx, self.y + .2, q.wz, [.6, .8, 1], 1, 1, .05, .4); } return true; }
  }
  return false;
}
function hostileLife(self, dt, P, W, C, d) {
  // returns true when it fully handled this tick
  const inCreative = P.mode === 'creative', now = performance.now(), isMelee = C.ai === 'melee';
  // burners (zombie/skeleton) look for shade in daylight instead of standing in the sun
  if (C.burn && W.dim === 0 && G.dayF > .6 && G.rain < .3 && !self.inWater && self.aggro <= 0 && d > 6) {
    const bx = Math.floor(self.x), by = Math.floor(self.y + 1), bz = Math.floor(self.z);
    if ((W.light(bx, by, bz) >> 4) === 15) {
      self.shadeT = (self.shadeT || 0) - dt;
      if (self.shadeT <= 0 || !self.shade) { self.shadeT = 3; self.shade = null; for (let k = 0; k < 10; k++) { const a = Math.random() * 6.28, r = 4 + Math.random() * 9, x = Math.floor(self.x + Math.cos(a) * r), z = Math.floor(self.z + Math.sin(a) * r); if (!W.isLoaded(x, z)) continue; const y = Math.floor(self.y); for (let yy = y + 2; yy >= y - 3; yy--) if (SOL[W.get(x, yy - 1, z)] && !W.get(x, yy, z) && (W.light(x, yy + 1, z) >> 4) < 14) { self.shade = { x: x + .5, z: z + .5 }; break; } if (self.shade) break; } }
      if (self.shade) { self.goTo(self.shade.x, self.shade.z, C.sp * .9, dt, true); return true; }
    } else self.shade = null;
  }
  if (!isMelee) return false;
  // difficulty scaling (temporary, restored after the base AI runs)
  // last-seen search
  self.seeT = (self.seeT || 0) - dt; if (self.seeT <= 0) { self.seeT = .25 + Math.random() * .1; self.vis = d < C.sight && !inCreative && (d < 14 || self.canSee(P)); }
  if (self.vis) { self.lastSeenAt = now; self.lastSeen = { x: P.x, z: P.z }; self.searchT = 0; return false; }
  if (self.lastSeen && now - (self.lastSeenAt || 0) < (G.diff >= 3 ? 16000 : 9000) && !inCreative && self.aggro <= 0) {
    const ls = self.lastSeen, dd = Math.hypot(ls.x - self.x, ls.z - self.z);
    if (dd > 1.6 && self.searchT < 1) { self.goTo(ls.x, ls.z, C.sp * .85, dt, false); return true; }
    self.searchT = (self.searchT || 0) + dt; if (!self.srch || self.searchT > 1.5) { self.srch = { x: ls.x + rand(-5, 5), z: ls.z + rand(-5, 5) }; self.searchT = 1.01; } self.goTo(self.srch.x, self.srch.z, C.sp * .55, dt, true); if (Math.hypot(self.srch.x - self.x, self.srch.z - self.z) < 1.4) self.srch = null; return true;
  }
  self.lastSeen = null; return false;
}
{
  const _ai = Mob.prototype.ai;
  Mob.prototype.ai = function (dt, P, W, C, d, dy) {
    if (C.kind === 'passive' || C.ai === 'wolf' || C.ai === 'cat') { if (C.ai !== 'villager' && !C.swim && animalLife(this, dt, P, W, C, d)) return; }
    let k = 1, ks = 1; const hostile = C.kind === 'hostile', sp0 = C.sp, sg0 = C.sight;
    if (hostile && C.ai === 'melee') { if (hostileLife(this, dt, P, W, C, d)) return; k = [0, .88, 1, 1.12][G.diff]; ks = [0, .75, 1, 1.25][G.diff]; C.sp = sp0 * k; C.sight = sg0 * ks; }
    try { _ai.call(this, dt, P, W, C, d, dy); } finally { C.sp = sp0; C.sight = sg0; }
    // separation: hostile packs spread out instead of stacking on one block
    if (hostile && (this.dvx || this.dvz)) { this.sepT = (this.sepT || 0) - dt; if (this.sepT <= 0) { this.sepT = .2; let sx = 0, sz = 0; for (const o of G.mobs) { if (o === this || o.dead || o.C.kind !== 'hostile') continue; const ex = this.x - o.x, ez = this.z - o.z, dd = Math.hypot(ex, ez); if (dd < 1.1 && dd > .01) { sx += ex / dd; sz += ez / dd; } } this.sepX = sx; this.sepZ = sz; } if (this.sepX || this.sepZ) { this.dvx += this.sepX * 1.1; this.dvz += this.sepZ * 1.1; } }
  };
}
/* fish school: gentle cohesion + alignment toward neighbours of the same species */
{
  const base = AIX.swim; const FISH = new Set(['cod', 'salmon', 'tropical_fish']);
  AIX.swim = function (dt, P, W, C, d) {
    const r = base.call(this, dt, P, W, C, d); if (!FISH.has(this.type)) return r;
    this.schT = (this.schT || 0) - dt; if (this.schT <= 0) { this.schT = .7; let sx = 0, sy = 0, sz = 0, n = 0; for (const o of G.mobs) { if (o === this || o.dead || o.type !== this.type) continue; const ex = o.x - this.x, ey = o.y - this.y, ez = o.z - this.z; if (ex * ex + ez * ez + ey * ey < 100) { sx += ex; sy += ey; sz += ez; n++; } } this.school = n ? [sx / n, sy / n, sz / n, n] : null; }
    if (this.school && this.school[3] > 0) { const s = this.school, l = Math.hypot(s[0], s[2]); if (l > 2.5) { this.dvx = (this.dvx || 0) * .6 + s[0] / l * C.sp * .5; this.dvz = (this.dvz || 0) * .6 + s[2] / l * C.sp * .5; } if (this.dvy !== undefined) this.dvy = (this.dvy || 0) * .7 + clamp(s[1] * .3, -.6, .6); }
    return r;
  };
}
/* ---------- villagers ---------- */
const CROPIDS = new Set([ID.wheat_crop, ID.carrots, ID.potatoes, ID.beetroots]);
const WORKBLOCKS = {}; for (const p in PROF_BLOCK) if (p !== 'mason') WORKBLOCKS[ID[PROF_BLOCK[p]]] = p;
function initVillager(m) {
  const W = G.world; m.prof = m.baby ? 'child' : 'nitwit'; m.homeX = m.homeX === undefined ? m.x : m.homeX; m.homeZ = m.homeZ === undefined ? m.z : m.homeZ;
  if (m.baby) return; const bx = Math.floor(m.x), by = Math.floor(m.y), bz = Math.floor(m.z), cands = [], beds = []; let bedCnt = 0;
  for (let dz = -16; dz <= 16; dz++)for (let dx = -16; dx <= 16; dx++) { for (let dy = -2; dy <= 6; dy++) { const id = W.get(bx + dx, by + dy, bz + dz); if (!id) continue; if (WORKBLOCKS[id]) cands.push([dx * dx + dz * dz + dy * dy, bx + dx, by + dy, bz + dz, WORKBLOCKS[id]]); else if (id === ID.bed) { beds.push([dx * dx + dz * dz, bx + dx, by + dy, bz + dz]); bedCnt++; } } }
  cands.sort((a, b) => a[0] - b[0]); beds.sort((a, b) => a[0] - b[0]);
  for (const c of cands) { if (G.mobs.some(o => o !== m && o.work && o.work.x === c[1] && o.work.y === c[2] && o.work.z === c[3])) continue; m.prof = c[4]; m.work = { x: c[1], y: c[2], z: c[3] }; break; }
  if (!m.work && Math.random() < .5) m.prof = 'nitwit'; if (beds.length) m.bed = { x: beds[0][1], y: beds[0][2], z: beds[0][3] }; m.bedCount = bedCnt;
  let camp = null, cd = 1e9; for (const c of cands.length ? [] : []) { void c; }
  for (let dz = -20; dz <= 20 && !camp; dz += 1)for (let dx = -20; dx <= 20; dx++) { if (W.get(bx + dx, by - 1, bz + dz) === ID.campfire || W.get(bx + dx, by, bz + dz) === ID.campfire) { const dd = dx * dx + dz * dz; if (dd < cd) { cd = dd; camp = { x: bx + dx + .5, z: bz + dz + .5 }; } } }
  m.gatherPt = camp || { x: m.homeX, z: m.homeZ };
  const col = PROF_COLOR[m.prof]; if (col !== undefined) for (const mt of m.mats) { if (mt.userData && mt.userData.base && mt.userData.base.getHex() === 0x6a4a2e) { mt.userData.base.setHex(col); mt.color.setHex(col); } }
}
{
  AIX.villager = function (dt, P, W, C, d) {
    if (!this.prof) initVillager(this); const t = G.dayTime, sp = C.sp;
    this.scanT = (this.scanT || 0) - dt; if (this.scanT <= 0) { this.scanT = .5 + Math.random() * .3; let th = null, td = 11; for (const o of G.mobs) { if (o.dead || o === this || o.C.kind !== 'hostile') continue; const dd = Math.hypot(o.x - this.x, o.z - this.z); if (dd < td && Math.abs(o.y - this.y) < 5) { td = dd; th = o; } } this.threat = th; this.threatD = td; if (th) { this.alarm = Math.max(this.alarm || 0, 6); for (const o of G.mobs) if (o.type === 'villager' && o !== this && !o.dead && Math.hypot(o.x - this.x, o.z - this.z) < 14) o.alarm = Math.max(o.alarm || 0, 5); } }
    if (this.alarm > 0) this.alarm -= dt;
    if (this.alarm > 0 || (G.thunder && G.rain > .6)) { // run for home (and away from the threat)
      const th = this.threat; let tx = this.homeX, tz = this.homeZ; if (th && !th.dead && this.threatD < 9) { const ex = this.x - th.x, ez = this.z - th.z, l = Math.hypot(ex, ez) || 1; tx = this.x + ex / l * 8 + (this.homeX - this.x) * .25; tz = this.z + ez / l * 8 + (this.homeZ - this.z) * .25; }
      if (Math.hypot(tx - this.x, tz - this.z) > 1.5) this.goTo(tx, tz, sp * 1.9, dt, !th); else { this.dvx = this.dvz = 0; } this.sleeping = false; return;
    }
    const night = W.dim === 0 && (t >= 12600 || t < 300), work = t >= 1200 && t < 9500, social = t >= 9500 && t < 12600; this.sleeping = false;
    if (night && this.bed) { const b = this.bed, dd = Math.hypot(b.x + .5 - this.x, b.z + .5 - this.z); if (dd > 1.1) this.goTo(b.x + .5, b.z + .5, sp, dt, true); else { this.dvx = this.dvz = 0; this.sleeping = true; } return; }
    if (night) { this.wander(dt, sp * .4); return; }
    if (work && this.work) {
      const w = this.work, dd = Math.hypot(w.x + .5 - this.x, w.z + .5 - this.z);
      if (dd > 1.9) { this.goTo(w.x + .5, w.z + .5, sp, dt, true); return; }
      this.dvx = this.dvz = 0; this.turnTo(Math.atan2(w.x + .5 - this.x, w.z + .5 - this.z), dt); this.workT = (this.workT || 0) + dt;
      if (this.workT > 4) { this.workT = 0; G.rend.emit(w.x + .5, w.y + 1.1, w.z + .5, PROF_COLOR[this.prof] ? [(PROF_COLOR[this.prof] >> 16 & 255) / 255, (PROF_COLOR[this.prof] >> 8 & 255) / 255, (PROF_COLOR[this.prof] & 255) / 255] : [1, 1, 1], 5, 1.2, .06, .6); if (this.prof === 'farmer') this.tend(W); }
      if (this.prof === 'farmer' && this.cropGo) { const c = this.cropGo; if (Math.hypot(c.x + .5 - this.x, c.z + .5 - this.z) > 1.4) { this.goTo(c.x + .5, c.z + .5, sp, dt, true); } }
      return;
    }
    if (social) { const g = this.gatherPt || { x: this.homeX, z: this.homeZ }, dd = Math.hypot(g.x - this.x, g.z - this.z); if (dd > 4.5) { this.goTo(g.x, g.z, sp, dt, true); return; } let near = null, nd = 5; for (const o of G.mobs) if (o !== this && !o.dead && o.type === 'villager') { const q = Math.hypot(o.x - this.x, o.z - this.z); if (q < nd && q > 1) { nd = q; near = o; } } if (near) { this.dvx = this.dvz = 0; this.turnTo(Math.atan2(near.x - this.x, near.z - this.z), dt); return; } this.wander(dt, sp * .5); return; }
    // morning / idle
    this.wander(dt, sp * .7);
    this.breedT = (this.breedT === undefined ? 60 + Math.random() * 120 : this.breedT) - dt;
    if (this.breedT <= 0 && !G.guest && !this.baby) { this.breedT = 240 + Math.random() * 120; let pop = 0, mate = null; for (const o of G.mobs) if (o.type === 'villager' && !o.dead && Math.hypot(o.x - this.x, o.z - this.z) < 30) { pop++; if (o !== this && !o.baby && Math.hypot(o.x - this.x, o.z - this.z) < 8) mate = o; } if (mate && pop < Math.min(14, (this.bedCount || 0) + 1)) { const b = G.spawnMob('villager', this.x + .4, this.y, this.z + .4); if (b) { b.baby = true; b.growT = 0; b.prof = null; G.rend.emit(this.x, this.y + 1.6, this.z, [.4, 1, .4], 8, 2, .1, 1, -3); } } }
  };
  Mob.prototype.tend = function (W) { // farmer: harvest ripe crops near the workstation and replant
    const w = this.work; if (!w) return; this.cropGo = null;
    for (let dz = -5; dz <= 5; dz++)for (let dx = -5; dx <= 5; dx++)for (let dy = -2; dy <= 2; dy++) { const x = w.x + dx, y = w.y + dy, z = w.z + dz, id = W.get(x, y, z); if (!CROPIDS.has(id)) continue; if (W.getMeta(x, y, z) >= 7) { if (Math.hypot(x + .5 - this.x, z + .5 - this.z) < 2.6) { W.set(x, y, z, id, 0); const it = id === ID.wheat_crop ? ID.wheat : id === ID.carrots ? ID.carrot : id === ID.potatoes ? ID.potato : ID.beetroot; if (it != null) G.spawnItem(x + .5, y + .5, z + .5, mkStack(it, 1 + (Math.random() * 2 | 0))); G.sfx('pop'); return; } else { this.cropGo = { x, z }; return; } } }
  };
  if (typeof UI !== 'undefined') {
    const _rt = UI.prototype.renderTrade;
    UI.prototype.renderTrade = function (root) {
      const m = this.ctx.mob; if (m && m.type === 'villager') { if (!m.prof) initVillager(m); if (!m.trades) { const pool = (PROF_TRADES[m.prof] || PROF_TRADES.nitwit).slice(), r = rng32(m.id * 7919 + 13); m.trades = []; const n = Math.min(pool.length, 5); while (m.trades.length < n) m.trades.push(pool.splice(Math.floor(r() * pool.length), 1)[0]); } }
      _rt.call(this, root); if (m && m.prof && this.title) this.title.textContent = pretty(m.prof) + ' — Villager Trading';
    };
  }
}
/* ---------- ecology: biome-aware population groups ---------- */
{
  const _st = spawnTick;
  spawnTick = function (dt) {
    _st(dt);
    const W = G.world, P = G.player; if (!P || P.dead || G.guest || W.dim !== 0) return;
    G.ecoT = (G.ecoT || 0) - dt; if (G.ecoT > 0) return; G.ecoT = 3.5;
    let passive = 0, fish = 0; for (const m of G.mobs) { if (m.dead) continue; if (Math.hypot(m.x - P.x, m.z - P.z) < 70) { if (m.C.swim) fish++; else if (m.C.kind === 'passive') passive++; } }
    const a = Math.random() * 6.28, r = 26 + Math.random() * 22, x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r); if (!W.isLoaded(x, z)) return;
    const bi = W.biomeAt(x, z), b = BI[bi]; if (!b) return; const sy = W.surfaceY(x, z);
    if (W.get(x, sy - 1, z) === WATER) { if (fish < 14 && /ocean|river|lake/.test(b.key)) { const list = b.mobs.filter(m => MOBDEF[m[0]] && MOBDEF[m[0]].swim && m[1] > 0), type = pickW(list); if (type && W.get(x, sy - 4, z) === WATER) { const n = ['cod', 'salmon', 'tropical_fish'].includes(type) ? 3 + (Math.random() * 4 | 0) : 1; for (let i = 0; i < n; i++) spawnMob(type, x + rand(-2, 2), Math.max(8, sy - 2 - Math.random() * 6), z + rand(-2, 2)); } } return; }
    if (passive >= 18 || G.dayF < .3 || !DRINKABLE.has(W.get(x, sy - 1, z)) || W.get(x, sy, z)) return;
    const list = b.mobs.filter(m => MOBDEF[m[0]] && !MOBDEF[m[0]].swim && !MOBDEF[m[0]].fly && MOBDEF[m[0]].kind !== 'hostile' && m[1] > 0 && !['bat', 'bee', 'parrot', 'allay'].includes(m[0])), type = pickW(list); if (!type) return;
    const n = PREY[type] || ['wolf', 'fox', 'polar_bear', 'ocelot', 'panda', 'camel'].includes(type) ? 1 + (Math.random() * 2 | 0) : 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) { const px = x + rand(-3, 3), pz = z + rand(-3, 3); if (!W.isLoaded(Math.floor(px), Math.floor(pz))) continue; const y = W.surfaceY(Math.floor(px), Math.floor(pz)); if (SOL[W.get(Math.floor(px), y - 1, Math.floor(pz))] && !W.get(Math.floor(px), y, Math.floor(pz))) spawnMob(type, px, y, pz); }
  };
}
/* ---------- farming, workstations, food, world robustness ---------- */
{
  const FITNESS = (id, b) => { const t = b.t === undefined ? .6 : b.t, wet = b.h === undefined ? .5 : b.h; if (b.snow) return id === ID.potatoes ? .45 : id === ID.carrots ? .35 : id === ID.beetroots ? .3 : .12; if (b.dry || t > 1.2) return id === ID.wheat_crop ? .45 : id === ID.carrots ? .5 : .3; let f = 1; if (id === ID.wheat_crop) f = t > .45 ? 1 : .55; else if (id === ID.beetroots) f = t < .9 && t > .1 ? 1 : .6; else if (id === ID.potatoes) f = t < .9 ? 1 : .65; else if (id === ID.carrots) f = 1; return f * (wet < .15 ? .6 : 1); };
  const _rt = World.prototype.randTick;
  World.prototype.randTick = function (x, y, z) {
    const id = this.get(x, y, z);
    if (CROPIDS.has(id) && this.genV >= 1) { const l = this.light(x, y, z), eff = Math.max(l & 15, Math.round((l >> 4) * (this.dim === 0 ? (.15 + .85 * (window.G ? G.dayF : 1)) : .6))); if (eff < 9) return; const m = this.getMeta(x, y - 1, z); if (this.get(x, y - 1, z) === ID.farmland && m < 1 && Math.random() < .6) return; if (Math.random() > FITNESS(id, BI[this.biomeAt(x, z)] || BI[2])) return; }
    return _rt.call(this, x, y, z);
  };
  const COMPOST = new Set(['wheat_seeds', 'beetroot_seeds', 'wheat', 'carrot', 'potato', 'beetroot', 'melon_slice', 'sweet_berries', 'apple', 'tall_grass', 'fern', 'dandelion', 'poppy', 'bread', 'sapling_oak', 'sapling_birch', 'sapling_spruce', 'leaves_oak', 'leaves_birch', 'leaves_spruce', 'leaves_jungle', 'leaves_acacia', 'leaves_dark_oak', 'brown_mushroom', 'red_mushroom', 'pumpkin', 'melon', 'cactus', 'sugar_cane', 'rotten_flesh', 'vine'].map(n => ID[n]).filter(v => v != null));
  const _ub = Player.prototype.useBlock;
  Player.prototype.useBlock = function (hit, b, id, held, it) {
    const W = G.world, x = hit.x, y = hit.y, z = hit.z;
    if (b.use === 'composter') {
      const lv = W.getMeta(x, y, z);
      if (lv >= 7) { W.setMeta(x, y, z, 0, false); G.spawnItem(x + .5, y + 1.1, z + .5, mkStack(ID.bone_meal, 1 + (Math.random() < .35 ? 1 : 0))); G.sfx('pop'); G.toast('Composter emptied: bone meal!'); return true; }
      if (held && COMPOST.has(held.id)) { this.consume(1); if (Math.random() < .55) { W.setMeta(x, y, z, lv + 1, false); G.rend.emit(x + .5, y + 1.05, z + .5, [.4, .7, .2], 6, 1.5, .07, .6); G.sfx('pop'); G.toast('Composter ' + (lv + 1) + '/7' + (lv + 1 >= 7 ? ' — ready!' : '')); } else G.toast('Composter ' + lv + '/7'); return true; }
      G.toast('Composter ' + lv + '/7 — add seeds, crops, leaves or flowers'); return true;
    }
    if (b.use === 'lectern') { G.ui.openScreen('enchant'); return true; }
    return _ub.call(this, hit, b, id, held, it);
  };
  const _fe = Player.prototype.finishEat;
  Player.prototype.finishEat = function (held, it) {
    const r = _fe.call(this, held, it);
    if (it && it.food) { if (it.food.bowl) { const l = this.give(mkStack(ID.bowl, 1)); if (l) G.spawnItem(this.x, this.y + 1, this.z, l); } if (it.food.salve) { this.fx.regen = { t: 10, amp: 1 }; this.sat = Math.min(20, this.sat + 4); G.toast('Glow salve: regeneration'); } if (it.name === 'vegetable_stew') this.fx.regen = { t: 4, amp: 1 }; }
    return r;
  };
  /* fluids / falling blocks resume across chunk borders once the neighbour chunk is ready */
  const _gc = World.prototype.genChunk;
  World.prototype.genChunk = function (e) {
    _gc.call(this, e); const c = this.chunk(e.cx, e.cz); if (!c) return; const x0 = c.cx * 16, z0 = c.cz * 16, top = Math.min(WH - 1, c.top + 1); let n = 0;
    const live = id => { const bl = BLOCKS[id]; return !!bl && (bl.liquid || bl.gravity); };
    for (let s = 0; s < 4 && n < 160; s++) for (let k = 0; k < 16; k++) {
      const ax = s < 2 ? x0 + (s ? 15 : 0) : x0 + k, az = s < 2 ? z0 + k : z0 + (s === 2 ? 0 : 15), bx = ax + (s < 2 ? (s ? 1 : -1) : 0), bz = az + (s < 2 ? 0 : (s === 2 ? -1 : 1));
      if (!this.isLoaded(bx, bz)) continue;
      for (let y = 1; y <= top; y++) { const a = this.get(ax, y, az), b = this.get(bx, y, bz); if (live(a) && (b === 0 || this.canReplace(b))) { this.sched(ax, y, az, .6); n++; } else if (live(b) && (a === 0 || this.canReplace(a))) { this.sched(bx, y, bz, .6); n++; } }
    }
  };
}
