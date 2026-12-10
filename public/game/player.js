'use strict';
/* =====================================================================
   PLAYER: movement, survival stats, inventory ops, mining, placing, interaction
   ===================================================================== */
const ENCH_NAMES = { eff: 'Efficiency', sharp: 'Sharpness', unb: 'Unbreaking', prot: 'Protection' };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
class Player {
  constructor(mode) {
    this.mode = mode || 'survival'; this.x = 0; this.y = 80; this.z = 0; this.vx = this.vy = this.vz = 0; this.w = .6; this.h = 1.8; this.yaw = 0; this.pitch = 0; this.onGround = false;
    this.inv = new Array(36).fill(null); this.armor = new Array(4).fill(null); this.off = null; this.craft2 = new Array(4).fill(null); this.sel = 0;
    this.hp = 20; this.maxHp = 20; this.food = 20; this.sat = 5; this.exh = 0; this.air = 300; this.xpP = 0; this.level = 0; this.dead = false; this.fire = 0;
    this.fx = {}; this.flying = false; this.sneak = false; this.sprint = false; this.inWater = false; this.headWater = false; this.inLava = false; this.fall = 0; this.peak = 0; this.wasGround = false;
    this.mine = null; this.atkCd = 0; this.placeCd = 0; this.regenT = 0; this.starveT = 0; this.invuln = 0; this.eat = 0; this.bow = 0; this.spawn = null; this.portalT = 0; this.lastSpace = 0; this.hit = null; this.entHit = null; this.rod = null;
    this.stats = { mined: 0, kills: 0, deaths: 0, walked: 0 }; this.walkAcc = 0; this.hungerFx = 0; this.stepT = 0; this.cx = this.cz = false; this.lastClick = false; this.swim = 0;
  }
  eye() { return [this.x, this.y + (this.sneak ? 1.47 : 1.62), this.z]; }
  dir() { const cp = Math.cos(this.pitch); return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp]; }
  held() { return this.inv[this.sel]; } heldId() { const h = this.inv[this.sel]; return h ? h.id : 0; }
  lookFace() { return HFACE(-Math.sin(this.yaw), -Math.cos(this.yaw)); }
  /* ----- inventory helpers ----- */
  canTake(st) { for (const s of this.inv) { if (!s) return true; if (s.id === st.id && !s.e && !st.e && s.n < maxStack(s.id)) return true; } return false; }
  give(st) {
    st = { id: st.id, n: st.n, d: st.d || 0, e: st.e || null };
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 36 && st.n > 0; i++) {
      const s = this.inv[i];
      if (pass === 0) { if (s && s.id === st.id && !s.e && !st.e) { const m = Math.min(st.n, maxStack(s.id) - s.n); s.n += m; st.n -= m; } }
      else if (!s) { const m = Math.min(st.n, maxStack(st.id)); this.inv[i] = { id: st.id, n: m, d: st.d, e: st.e }; st.n -= m; }
    }
    if (G.ui) G.ui.refreshHud(); return st.n > 0 ? st : null;
  }
  consume(n = 1) { if (this.mode === 'creative') return; const s = this.inv[this.sel]; if (!s) return; s.n -= n; if (s.n <= 0) this.inv[this.sel] = null; G.ui.refreshHud(); }
  damageHeld(n = 1) { if (this.mode === 'creative') return; const s = this.inv[this.sel]; if (!s) return; this.dmgStack(s, n, () => { this.inv[this.sel] = null; G.sfx('break'); }); G.ui.refreshHud(); }
  dmgStack(s, n, onBreak) { const mx = maxDur(s); if (!mx) return; const unb = s.e && s.e.unb || 0; for (let i = 0; i < n; i++) { if (unb && Math.random() < unb / (unb + 1)) continue; s.d++; } if (s.d >= mx) onBreak(); }
  dropHeld(all) { const s = this.inv[this.sel]; if (!s) return; const n = all ? s.n : 1, d = this.dir(), e = this.eye(); G.spawnItem(e[0] + d[0] * .4, e[1] - .3, e[2] + d[2] * .4, { id: s.id, n, d: s.d, e: s.e }, d[0] * 5, d[1] * 5 + 2, d[2] * 5); s.n -= n; if (s.n <= 0) this.inv[this.sel] = null; G.ui.refreshHud(); }
  swapOff() { const t = this.off; this.off = this.inv[this.sel]; this.inv[this.sel] = t; G.ui.refreshHud(); }
  armorPoints() { let a = 0, t = 0, pr = 0; for (const s of this.armor) if (s) { const A = ITEMS[s.id].armor; a += A.def; t += A.tough; pr += s.e && s.e.prot || 0; } return [a, t, pr]; }
  xpNeed() { return this.level < 16 ? 2 * this.level + 7 : this.level < 31 ? 5 * this.level - 38 : 9 * this.level - 158; }
  addXp(n) { this.xpP += n; while (this.xpP >= this.xpNeed()) { this.xpP -= this.xpNeed(); this.level++; G.sfx('level'); } G.ui.refreshHud(); }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); G.ui.refreshHud(); }
  addExh(n) { if (this.mode === 'creative') return; this.exh += n; }
  hurt(dmg, fx, fz, src, kb = 6) {
    if (this.dead || this.mode === 'creative' || this.invuln > 0 || dmg <= 0) return; if (G.diff === 0 && src && src.C && src.C.kind === 'hostile') return;
    const [ap, tg, pr] = this.armorPoints(); const red = Math.min(20, Math.max(ap / 5, ap - dmg / (2 + tg / 4))) / 25; let d = dmg * (1 - red) * (1 - Math.min(.8, pr * .04)); if (this.fx.fireres && src === 'fire') d = 0;
    if (G.diff === 1 && src === 'hunger') d = d; this.hp -= d; this.invuln = .5; if (fx !== undefined && kb > 0) { const dx = this.x - fx, dz = this.z - fz, l = Math.hypot(dx, dz) || 1; this.vx += dx / l * kb; this.vz += dz / l * kb; this.vy = Math.max(this.vy, 4.5); }
    for (const s of this.armor) if (s) this.dmgStack(s, Math.max(1, Math.floor(dmg / 4)), () => { this.armor[this.armor.indexOf(s)] = null; G.sfx('break'); });
    G.ui.flashDamage(); G.sfx('hurt'); this.addExh(.1); if (this.hp <= 0) { this.hp = 0; this.die(src); } G.ui.refreshHud();
  }
  die(src) {
    if (this.dead) return; this.dead = true; this.stats.deaths++; this.mine = null; this.eat = 0;
    if (this.mode === 'survival') { for (let i = 0; i < 36; i++) if (this.inv[i]) { G.spawnItem(this.x, this.y + .8, this.z, this.inv[i]); this.inv[i] = null; } for (let i = 0; i < 4; i++) if (this.armor[i]) { G.spawnItem(this.x, this.y + .8, this.z, this.armor[i]); this.armor[i] = null; } if (this.off) { G.spawnItem(this.x, this.y + .8, this.z, this.off); this.off = null; } for (let i = 0; i < Math.min(30, this.level * 4); i++)G.rend.emit(this.x, this.y + 1, this.z, [.4, 1, .2], 1, 3, .1, 1, -2); }
    const msg = src === 'fall' ? 'fell from a high place' : src === 'lava' ? 'tried to swim in lava' : src === 'fire' ? 'burned to death' : src === 'drown' ? 'drowned' : src === 'hunger' ? 'starved to death' : src === 'void' ? 'fell out of the world' : src === 'explosion' ? 'blew up' : src && src.type ? 'was slain by ' + pretty(src.type) : 'died';
    G.onPlayerDeath(msg, this.level);
  }
  respawn() {
    const sp = this.spawn || G.worldSpawn; this.dead = false; this.hp = 20; this.food = 20; this.sat = 5; this.air = 300; this.fire = 0; this.fx = {}; this.vx = this.vy = this.vz = 0; this.fall = 0; this.peak = sp.y; this.invuln = 2; this.xpP = 0; this.level = Math.floor(this.level * 0);
    if (G.world.dim !== 0) G.travel(0, sp); else { this.x = sp.x; this.y = sp.y; this.z = sp.z; } G.ui.refreshHud();
  }
  /* ----- update ----- */
  update(dt) {
    if (this.dead) return; const W = G.world, inp = G.input, K = CFG.keys, creative = this.mode === 'creative'; this.invuln = Math.max(0, this.invuln - dt); this.atkCd = Math.max(0, this.atkCd - dt); this.placeCd = Math.max(0, this.placeCd - dt);
    const ui = G.ui.open;
    const f = ui ? 0 : (inp.down(K.forward) ? 1 : 0) - (inp.down(K.back) ? 1 : 0), s = ui ? 0 : (inp.down(K.right) ? 1 : 0) - (inp.down(K.left) ? 1 : 0), jump = !ui && inp.down(K.jump);
    this.sneak = !ui && inp.down(K.sneak) && !this.flying; this.sprint = !ui && (inp.down(K.sprint) || this.sprint && f > 0) && f > 0 && !this.sneak && (this.food > 6 || creative) && !this.eat; if (f <= 0) this.sprint = false;
    const bx = Math.floor(this.x), bz = Math.floor(this.z), fy = Math.floor(this.y + .3), hy = Math.floor(this.y + 1.6);
    const fb = W.get(bx, fy, bz), hb = W.get(bx, hy, bz), lb = W.get(bx, Math.floor(this.y + .9), bz);
    this.inWater = isWet(fb) || isWet(lb); this.headWater = isWet(hb); this.inLava = fb === LAVA || lb === LAVA || hb === LAVA; const ladder = (BLOCKS[fb] && BLOCKS[fb].climb) || (BLOCKS[lb] && BLOCKS[lb].climb);
    let sp = this.flying ? (this.sprint ? 22 : 11) : this.sneak ? 1.5 : this.sprint ? 5.9 : 4.3; if (this.fx.speed) sp *= 1 + .25 * this.fx.speed.amp; if (this.inWater && !this.flying) sp *= .6; if (this.inLava) sp *= .4; if (this.eat > 0) sp *= .6;
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw); let wx = fx * f + rx * s, wz = fz * f + rz * s; const wl = Math.hypot(wx, wz); if (wl > 0) { wx = wx / wl * sp; wz = wz / wl * sp; }
    const k = this.flying ? 8 : this.onGround ? 14 : (this.inWater ? 6 : 2.8); this.vx += (wx - this.vx) * Math.min(1, dt * k); this.vz += (wz - this.vz) * Math.min(1, dt * k);
    if (this.flying) { const vy = (jump ? 1 : 0) - (inp.down(K.sneak) ? 1 : 0); this.vy += (vy * (this.sprint ? 14 : 9) - this.vy) * Math.min(1, dt * 8); }
    else if (ladder) { this.vy = jump || (f > 0 && (this.cx || this.cz)) ? 3.2 : (inp.down(K.sneak) ? 0 : -2); this.peak = this.y; }
    else if (this.inWater || this.inLava) { this.vy -= (this.inLava ? 10 : 7) * dt; this.vy = Math.max(this.vy, -3); if (jump) this.vy = Math.min(this.vy + 28 * dt, this.inLava ? 2 : 3.8); if (this.cx || this.cz) { if (jump || f > 0) this.vy = Math.max(this.vy, 4.5); } this.peak = this.y; }
    else { this.vy -= 28 * dt; this.vy = Math.max(this.vy, -60); if (jump && this.onGround) { this.vy = 8.7; this.addExh(this.sprint ? .2 : .05); G.sfx('jump'); } }
    if (creative && !ui) { if (jump && !this.lastJump) { const now = performance.now(); if (now - this.lastSpace < 300) { this.flying = !this.flying; this.vy = 0; } this.lastSpace = now; } }
    this.lastJump = jump; if (!creative) this.flying = false; if (this.flying && this.onGround && !jump) { }
    const ox = this.x, oy = this.y, oz = this.z, wasG = this.onGround; physMove(W, this, this.vx * dt, this.vy * dt, this.vz * dt, this.sneak || this.flying ? .6 : .6);
    if (this.sneak && wasG && !this.onGround && this.vy <= 0 && !this.inWater) { this.x = ox; this.z = oz; this.y = oy; this.vx = this.vz = 0; this.vy = 0; this.onGround = true; }
    if (this.flying && this.onGround) this.flying = false;
    if (this.y < -30) { if (creative) { this.y = 80; this.vy = 0; } else this.hurt(4 * dt * 5, undefined, undefined, 'void'); if (this.y < -64 && !creative) { this.hp = 0; this.die('void'); return; } }
    // fall damage
    if (this.onGround) { if (!wasG && !this.inWater && !creative) { const fd = this.peak - this.y; if (fd > 3.2) { const dm = Math.floor(fd - 3); if (dm > 0) { if (!this.fx.feather) this.hurt(dm, undefined, undefined, 'fall'); G.sfx('land'); } } else if (fd > 1.2) G.sfx('land'); } this.peak = this.y; }
    else if (this.y > this.peak) this.peak = this.y; if (this.inWater || this.flying) this.peak = this.y;
    // walking stats
    const mv = Math.hypot(this.x - ox, this.z - oz); if (this.onGround && mv > 0) { this.stepT += mv; if (this.stepT > (this.sprint ? 2.2 : 1.7)) { this.stepT = 0; G.stepSound(this); } this.addExh(mv * (this.sprint ? .1 : this.inWater ? .01 : 0)); this.stats.walked += mv; }
    this.moving = wl > 0 && (this.onGround || this.flying);
    // environment
    if (this.inLava && !creative) { this.lavaT = (this.lavaT || 0) + dt; this.fire = 8; if (this.lavaT > .5) { this.lavaT = 0; this.hurt(4, undefined, undefined, this.fx.fireres ? 'fire' : 'lava'); } }
    if (this.fire > 0) { this.fire -= dt; if (this.inWater) this.fire = 0; this.fireT = (this.fireT || 0) + dt; if (this.fireT > 1) { this.fireT = 0; if (!creative && !this.fx.fireres) this.hurt(1, undefined, undefined, 'fire'); } }
    if (BLOCKS[fb] && BLOCKS[fb].name === 'fire' && !this.fx.fireres) this.fire = Math.max(this.fire, 4);
    if (this.headWater) { if (!creative) { this.air -= dt * 20; if (this.air <= -20) { this.air = 0; this.hurt(2, undefined, undefined, 'drown'); } } } else this.air = Math.min(300, this.air + dt * 100);
    const cb = W.get(bx, Math.floor(this.y + .5), bz); if (!creative) { for (const [dx, dz] of [[.4, 0], [-.4, 0], [0, .4], [0, -.4]]) { if (W.get(Math.floor(this.x + dx), Math.floor(this.y + .5), Math.floor(this.z + dz)) === ID.cactus) { this.cactT = (this.cactT || 0) + dt; if (this.cactT > .5) { this.cactT = 0; this.hurt(1, this.x - dx, this.z - dz, null); } } } }
    if (!creative && SOL[hb] && BLOCKS[hb].op && OPQ[W.get(bx, Math.floor(this.y + 1.5), bz)]) { this.suffT = (this.suffT || 0) + dt; if (this.suffT > .5) { this.suffT = 0; this.hurt(1, undefined, undefined, null); } }
    // portals
    if (fb === ID.nether_portal || lb === ID.nether_portal) { this.portalT += dt; G.ui.portalFx(Math.min(1, this.portalT / (creative ? .3 : 3))); if (this.portalT > (creative ? .3 : 3)) { this.portalT = 0; G.travel(W.dim === 1 ? 0 : 1); } }
    else if (fb === ID.end_portal || W.get(bx, Math.floor(this.y - .3), bz) === ID.end_portal) { this.portalT += dt; if (this.portalT > .6) { this.portalT = 0; G.travel(W.dim === 2 ? 0 : 2); } } else { this.portalT = 0; G.ui.portalFx(0); }
    // effects
    for (const kf in this.fx) { const e = this.fx[kf]; e.t -= dt; if (kf === 'regen') { e.a = (e.a || 0) + dt; if (e.a > 2.5 / e.amp) { e.a = 0; this.heal(1); } } if (kf === 'poison') { e.a = (e.a || 0) + dt; if (e.a > 1.25) { e.a = 0; if (this.hp > 1) this.hurt(1, undefined, undefined, null, 0); } } if (e.t <= 0) delete this.fx[kf]; }
    CFG.nightVision = !!this.fx.nightvision;
    // hunger
    if (!creative) {
      if (G.diff === 0) { this.food = 20; this.regenT += dt; if (this.regenT > 1.5 && this.hp < this.maxHp) { this.regenT = 0; this.hp = Math.min(this.maxHp, this.hp + 1); } }
      else {
        if (this.exh >= 4) { this.exh -= 4; if (this.sat > 0) this.sat = Math.max(0, this.sat - 1); else this.food = Math.max(0, this.food - 1); G.ui.refreshHud(); }
        if (this.food >= 18 && this.hp < this.maxHp) { this.regenT += dt; if (this.regenT >= (this.food >= 20 && this.sat > 0 ? .5 : 4)) { this.regenT = 0; this.hp = Math.min(this.maxHp, this.hp + 1); this.addExh(.6); G.ui.refreshHud(); } }
        else if (this.food <= 0) { this.starveT += dt; if (this.starveT >= 4) { this.starveT = 0; const lim = G.diff === 1 ? 10 : G.diff === 2 ? 1 : 0; if (this.hp > lim) this.hurt(1, undefined, undefined, 'hunger'); } } else this.regenT = 0;
      }
      if (this.fx.hunger) this.addExh(dt * .1);
    }
    this.updateInteract(dt);
    if (this.rod) { this.rod.t -= dt; if (this.rod.t <= 0 && !this.rod.bite) { this.rod.bite = true; this.rod.bt = 1.2; G.toast('Something bit! Right-click!'); G.sfx('splash'); } if (this.rod.bite) { this.rod.bt -= dt; if (this.rod.bt <= 0) { this.rod = null; G.toast('It got away...'); } } }
  }
  /* ----- targeting ----- */
  updateTarget() {
    const W = G.world, e = this.eye(), d = this.dir(), reach = this.mode === 'creative' ? 6 : 5;
    this.hit = W.raycast(e[0], e[1], e[2], d[0], d[1], d[2], reach, false); const eh = rayEntities(G.mobs, e[0], e[1], e[2], d[0], d[1], d[2], 3.8);
    this.entHit = eh && (!this.hit || eh.t < this.hit.t) ? eh.e : null; if (this.entHit) this.hit = null; this.hitPos = this.hit ? [e[0] + d[0] * this.hit.t, e[1] + d[1] * this.hit.t, e[2] + d[2] * this.hit.t] : null;
  }
  breakTime(b) {
    const it = ITEMS[this.heldId()], tool = it && it.tool, types = b.tool ? b.tool.split('_') : []; let speed = 1, canH = b.tier === 0;
    if (tool && b.tool) { const match = types.includes(tool.type) || (types.includes('any') && tool.type === 'shears'); if (match) { speed = tool.spd; if (tool.lvl >= b.tier) canH = true; } }
    if (b.tier > 0 && !(tool && types.includes(tool.type) && tool.lvl >= b.tier)) canH = false;
    const h = this.held(); if (h && h.e && h.e.eff && speed > 1) speed += h.e.eff * h.e.eff + 1; if (this.fx.haste) speed *= 1.3; if (this.inWater && !this.headWater) speed *= .6; if (!this.onGround && !this.flying) speed /= 5;
    this.canHarvest = canH; return Math.max(.04, b.hard * (canH ? 1.5 : 5) / speed);
  }
  updateInteract(dt) {
    const inp = G.input, W = G.world, creative = this.mode === 'creative'; this.updateTarget();
    const lmb = inp.mouse[0] && !G.ui.open && G.pointerLocked, rmb = inp.mouse[2] && !G.ui.open && G.pointerLocked;
    G.rend.setSelection(this.hit, W);
    if (lmb) {
      if (this.entHit) { this.mine = null; G.rend.setCrack(-1); if (this.atkCd <= 0) this.attack(this.entHit); }
      else if (this.hit) {
        const h = this.hit, id = W.get(h.x, h.y, h.z), b = BLOCKS[id];
        if (!this.mine || this.mine.x !== h.x || this.mine.y !== h.y || this.mine.z !== h.z || this.mine.id !== id) { this.mine = { x: h.x, y: h.y, z: h.z, id, p: 0, snd: 0 }; if (!this.lastClick) G.rend.swing = 1; }
        const m = this.mine; if (b.hard < 0 && !creative || b.liquid) { G.rend.setCrack(-1); }
        else {
          const t = creative ? (this.breakTime(b), .28) : this.breakTime(b); m.p += dt / t; m.snd -= dt; if (m.snd <= 0) { m.snd = .22; G.rend.swing = Math.max(G.rend.swing, .9); G.sfx('dig', b.snd); G.rend.emitBlock(h.x, h.y + .2, h.z, id, 2); }
          G.rend.setCrack(m.p > .02 ? Math.floor(m.p * 10) : -1); this.addExh(.0005);
          if (m.p >= 1) { this.breakBlock(h.x, h.y, h.z); this.mine = null; G.rend.setCrack(-1); if (creative) this.placeCd = .25; }
        }
      } else { this.mine = null; G.rend.setCrack(-1); if (!this.lastClick) { G.rend.swing = 1; } }
    } else { this.mine = null; G.rend.setCrack(-1); }
    this.lastClick = lmb;
    // right click
    const held = this.held(), it = held && ITEMS[held.id];
    if (rmb) {
      if (it && it.tool && it.tool.type === 'bow') { this.bow = Math.min(1.2, this.bow + dt); }
      else if ((it && (it.food && (this.food < 20 || it.name === 'golden_apple' || creative && false) || it.potion !== undefined && it.name !== 'water_bottle' && it.potion)) || (it && it.name === 'water_bottle')) {
        if (it.food && this.food >= 20 && !(it.food.bad)) { if (!this.rmbEdge) this.useDefault(held, it); }
        else { this.eat += dt; if (Math.floor(this.eat * 8) % 3 === 0 && it.food) { G.rend.emit(this.x - Math.sin(this.yaw) * .5, this.y + 1.3, this.z - Math.cos(this.yaw) * .5, [.7, .5, .3], 1, 1.5, .06, .4); } G.rend.swing = Math.max(G.rend.swing, .3); if (this.eat > (it.potion ? 1.4 : 1.6)) { this.eat = 0; this.finishEat(held, it); } }
      }
      else { this.eat = 0; if (this.placeCd <= 0 && (!this.rmbEdge || creative || (it && it.block && !BLOCKS[it.block].use))) { if (!this.rmbEdge || this.placeCd <= 0) { const did = this.rightClick(); if (did) { this.placeCd = .22; G.rend.swing = 1; } } } }
      this.rmbEdge = true;
    } else {
      if (this.bow > .25 && it && it.tool && it.tool.type === 'bow') this.shootBow(held);
      this.bow = 0; this.eat = 0; this.rmbEdge = false;
    }
  }
  useDefault(held, it) { }
  finishEat(held, it) {
    if (it.food) { this.food = Math.min(20, this.food + it.food.h); this.sat = Math.min(this.food, this.sat + it.food.s); if (it.food.bad && Math.random() < .8) this.fx.hunger = { t: 15, amp: 1 }; if (it.name === 'golden_apple') { this.fx.regen = { t: 6, amp: 2 }; this.heal(4); } G.sfx('eat'); }
    else if (it.potion !== undefined) { if (it.potion) for (const k in it.potion) { const [dur, amp] = it.potion[k]; if (k === 'heal') this.heal(amp); else this.fx[k] = { t: dur, amp }; } G.sfx('drink'); this.inv[this.sel] = mkStack(ID.glass_bottle); G.ui.refreshHud(); G.toast('Potion consumed'); return; }
    this.consume(1); G.ui.refreshHud();
  }
  shootBow(held) {
    const ai = this.inv.findIndex(s => s && s.id === ID.arrow); const creative = this.mode === 'creative'; if (ai < 0 && !creative) { this.bow = 0; return; } const pw = Math.min(1, this.bow / 1), e = this.eye(), d = this.dir();
    G.shootArrow(e[0], e[1] - .1, e[2], d[0] * (10 + pw * 28) + this.vx * .2, d[1] * (10 + pw * 28), d[2] * (10 + pw * 28) + this.vz * .2, 2 + pw * 5, 'player');
    if (!creative) { this.inv[ai].n--; if (this.inv[ai].n <= 0) this.inv[ai] = null; this.damageHeld(1); } G.sfx('bow'); G.rend.swing = 1; this.bow = 0; G.ui.refreshHud();
  }
  attack(m) {
    const h = this.held(), it = h && ITEMS[h.id], tool = it && it.tool; let dmg = tool ? tool.dmg : 1; if (h && h.e && h.e.sharp) dmg += h.e.sharp * .8 + .5; if (this.fx.strength) dmg += 3 * this.fx.strength.amp;
    const crit = !this.onGround && this.vy < 0 && !this.inWater; if (crit) dmg *= 1.5; this.atkCd = .5; G.rend.swing = 1; const d = this.dir();
    if (m.type === 'dragon') { dmg = Math.max(1, dmg); }
    m.hurt(dmg, this.x - d[0] * 1, this.z - d[2] * 1, 'player', crit ? 7 : 5); if (crit) G.rend.emit(m.x, m.y + m.h * .6, m.z, [1, 1, .6], 8, 3, .1, .5);
    if (m.dead) this.stats.kills++; if (this.mode !== 'creative') { if (tool && (tool.type === 'sword')) this.damageHeld(1); else if (tool) this.damageHeld(2); this.addExh(.1); }
    if (m.type === 'wolf' || m.type === 'pigman') for (const o of G.mobs) if (o.type === m.type && Math.hypot(o.x - m.x, o.z - m.z) < 16) o.aggro = 20;
    G.net && G.net.sendHit && 0;
  }
  /* ----- block breaking ----- */
  breakBlock(x, y, z) {
    const W = G.world, id = W.get(x, y, z), b = BLOCKS[id], m = W.getMeta(x, y, z), creative = this.mode === 'creative'; if (!b || (b.hard < 0 && !creative && id !== ID.end_portal)) return;
    const types = b.tool ? b.tool.split('_') : [], h = this.held(), it = h && ITEMS[h.id];
    if (!creative && this.canHarvest !== false) { const drops = dropsOf(b, (b.shape === 'door' ? m & ~8 : m), Math.random); for (const [n, c] of drops) { if (ID[n] === undefined) continue; G.spawnItem(x + .5, y + .5, z + .5, mkStack(ID[n], c)); } if (b.name.startsWith('redstone_ore') || b.name.endsWith('_ore')) this.addXp(b.name === 'coal_ore' ? 1 : b.name === 'diamond_ore' || b.name === 'emerald_ore' ? 4 : 2); }
    if (!creative && it && it.tool && b.hard > 0) this.damageHeld(it.tool.type === 'sword' ? 2 : 1);
    if (b.shape === 'door') { const oy = (m & 8) ? y - 1 : y + 1; if (W.get(x, oy, z) === id) W.set(x, oy, z, 0, 0, false); }
    G.rend.emitBlock(x, y, z, id, 14); G.sfx('break', b.snd); this.addExh(.005); this.stats.mined++;
    if (b.shape === 'door' || b.shape === 'door') { }
    const rep = WLOG[id] ? WATER : 0; W.set(x, y, z, rep, 0); G.netBlock && G.netBlock(x, y, z, rep, 0);
    if (b.shape === 'door') G.netBlock && G.netBlock(x, (m & 8) ? y - 1 : y + 1, z, 0, 0);
  }
  /* ----- right click ----- */
  rightClick() {
    const W = G.world, hit = this.hit, held = this.held(), it = held && ITEMS[held.id];
    if (this.entHit) { return this.entHit.interact(this, held); }
    if (it && it.name === 'fishing_rod') { this.useRod(held); return true; }
    if (!hit) { if (it) return this.useItemAir(held, it); return false; }
    const id = W.get(hit.x, hit.y, hit.z), b = BLOCKS[id];
    if (!(this.sneak && held && (it.block || it.place)) && b.use && this.useBlock(hit, b, id, held, it)) return true;
    if (b.shape === 'door' && !b.ironDoor) { this.toggleDoor(hit.x, hit.y, hit.z); return true; }
    if (b.shape === 'trapdoor' && !this.sneak) { const m = W.getMeta(hit.x, hit.y, hit.z); W.setMeta(hit.x, hit.y, hit.z, m ^ 4, true); G.sfx('door'); G.netBlock && G.netBlock(hit.x, hit.y, hit.z, id, m ^ 4); return true; }
    if (id === ID.end_portal_frame && held && held.id === ID.eye_of_ender && !W.getMeta(hit.x, hit.y, hit.z)) { W.setMeta(hit.x, hit.y, hit.z, 1, true); this.consume(1); G.sfx('click'); G.checkEndPortal(hit.x, hit.y, hit.z); return true; }
    if (!it) return false;
    if (it.tool) { if (this.useTool(hit, it, held, id)) return true; }
    if (it.name === 'flint_and_steel') { return this.useFlint(hit, id, held); }
    if (it.name === 'bone_meal') return this.useBoneMeal(hit, id);
    if (it.name === 'bucket' || it.name === 'water_bucket' || it.name === 'lava_bucket') return this.useBucket(it);
    if (it.name === 'glass_bottle') { const lh = W.raycast(...this.eye(), ...this.dir(), 5, true); if (lh && W.get(lh.x, lh.y, lh.z) === WATER) { this.consume(1); const l = this.give(mkStack(ID.water_bottle)); if (l) G.spawnItem(this.x, this.y + 1, this.z, l); G.sfx('splash'); return true; } }
    if (it.block || it.place) return this.placeBlock(hit, held, it);
    return this.useItemAir(held, it);
  }
  useItemAir(held, it) {
    const W = G.world;
    if (it.name === 'ender_pearl') { const e = this.eye(), d = this.dir(); G.shootProj('pearl', e[0], e[1], e[2], d[0] * 24, d[1] * 24, d[2] * 24, 'player', 0); this.consume(1); G.sfx('bow'); return true; }
    if (it.name === 'eye_of_ender') { if (W.dim !== 0) { G.toast('The eye does nothing here...'); return true; } const s = W.sh, tx = s.cx * 16 + 8, tz = s.cz * 16 + 8, dist = Math.round(Math.hypot(tx - this.x, tz - this.z)); const a = Math.atan2(tz - this.z, tx - this.x); G.toast(`The Eye of Ender drifts ${Math.round(((a * 180 / Math.PI) + 360) % 360)}° — about ${dist} blocks away. Dig down there!`); for (let i = 0; i < 30; i++) G.rend.emit(this.x + Math.cos(a) * i * .6, this.y + 2 + i * .12, this.z + Math.sin(a) * i * .6, [.4, 1, .7], 1, 0, .12, 1.5, 0); if (Math.random() < .2) this.consume(1); G.stronghold = { x: tx, z: tz }; return true; }
    if (it.name === 'bucket' || it.name === 'water_bucket' || it.name === 'lava_bucket') return this.useBucket(it);
    if (it.name === 'glass_bottle') { const lh = W.raycast(...this.eye(), ...this.dir(), 5, true); if (lh && W.get(lh.x, lh.y, lh.z) === WATER) { this.consume(1); const l = this.give(mkStack(ID.water_bottle)); if (l) G.spawnItem(this.x, this.y + 1, this.z, l); G.sfx('splash'); return true; } }
    return false;
  }
  useBucket(it) {
    const W = G.world, e = this.eye(), d = this.dir(), lh = W.raycast(e[0], e[1], e[2], d[0], d[1], d[2], 5, true); if (!lh) return false; const id = W.get(lh.x, lh.y, lh.z), creative = this.mode === 'creative';
    if (it.name === 'bucket') { if ((id === WATER || id === LAVA) && W.getMeta(lh.x, lh.y, lh.z) === 0) { W.set(lh.x, lh.y, lh.z, 0, 0); G.netBlock && G.netBlock(lh.x, lh.y, lh.z, 0, 0); if (!creative) this.inv[this.sel] = mkStack(id === WATER ? ID.water_bucket : ID.lava_bucket); G.sfx('splash'); G.ui.refreshHud(); return true; } return false; }
    let px = lh.x, py = lh.y, pz = lh.z; if (!W.canReplace(id) || (id === WATER || id === LAVA) && false) { px += DIRS[lh.f][0]; py += DIRS[lh.f][1]; pz += DIRS[lh.f][2]; } if (!W.canReplace(W.get(px, py, pz))) return false;
    const fl = it.name === 'water_bucket' ? WATER : LAVA; if (fl === WATER && W.dim === 1) { G.sfx('fizz'); if (!creative) this.inv[this.sel] = mkStack(ID.bucket); G.ui.refreshHud(); return true; }
    W.set(px, py, pz, fl, 0); W.sched(px, py, pz, .1); G.netBlock && G.netBlock(px, py, pz, fl, 0); if (!creative) this.inv[this.sel] = mkStack(ID.bucket); G.sfx('splash'); G.ui.refreshHud(); return true;
  }
  useRod(held) {
    const W = G.world; if (this.rod) { if (this.rod.bite) { const fish = Math.random() < .75 ? 'cod' : (Math.random() < .5 ? 'string' : 'leather'); G.spawnItem(this.x - Math.sin(this.yaw) * 1.5, this.y + 1, this.z - Math.cos(this.yaw) * 1.5, mkStack(ID[fish], 1), -Math.sin(this.yaw) * 2, 5, -Math.cos(this.yaw) * 2); this.addXp(2); this.damageHeld(1); G.toast('You caught a ' + pretty(fish) + '!'); } this.rod = null; return; }
    const lh = W.raycast(...this.eye(), ...this.dir(), 8, true); if (lh && W.get(lh.x, lh.y, lh.z) === WATER) { this.rod = { t: 3 + Math.random() * 7, bite: false }; G.toast('You cast the line...'); G.sfx('bow'); } else G.toast('Aim at water to fish');
  }
  useTool(hit, it, held, id) {
    const W = G.world, t = it.tool.type;
    if (t === 'hoe' && (id === ID.grass || id === ID.dirt || id === ID.dirt_path) && !BLOCKS[W.get(hit.x, hit.y + 1, hit.z)].op && hit.f !== 3) { W.set(hit.x, hit.y, hit.z, ID.farmland, 0); this.damageHeld(1); G.sfx('dig', 'grass'); G.netBlock && G.netBlock(hit.x, hit.y, hit.z, ID.farmland, 0); return true; }
    if (t === 'shovel' && id === ID.grass && W.get(hit.x, hit.y + 1, hit.z) === 0) { W.set(hit.x, hit.y, hit.z, ID.dirt_path, 0); this.damageHeld(1); G.sfx('dig', 'grass'); G.netBlock && G.netBlock(hit.x, hit.y, hit.z, ID.dirt_path, 0); return true; }
    if (t === 'lighter') return this.useFlint(hit, id, held);
    return false;
  }
  useFlint(hit, id, held) {
    const W = G.world; if (id === ID.tnt) { W.set(hit.x, hit.y, hit.z, 0); G.primeTNT(hit.x, hit.y, hit.z); this.damageHeld(1); return true; }
    const px = hit.x + DIRS[hit.f][0], py = hit.y + DIRS[hit.f][1], pz = hit.z + DIRS[hit.f][2];
    if (id === ID.obsidian && G.tryPortal(px, py, pz)) { this.damageHeld(1); G.sfx('ignite'); return true; }
    if (W.get(px, py, pz) === 0 && (OPQ[W.get(px, py - 1, pz)] || BLOCKS[W.get(hit.x, hit.y, hit.z)].flam)) { W.set(px, py, pz, ID.fire, 0); G.netBlock && G.netBlock(px, py, pz, ID.fire, 0); this.damageHeld(1); G.sfx('ignite'); return true; } return false;
  }
  useBoneMeal(hit, id) {
    const W = G.world, b = BLOCKS[id]; let used = false;
    if (b.crop && W.getMeta(hit.x, hit.y, hit.z) < 7) { W.setMeta(hit.x, hit.y, hit.z, Math.min(7, W.getMeta(hit.x, hit.y, hit.z) + 2 + (Math.random() * 3 | 0))); used = true; }
    else if (b.name.startsWith('sapling_')) { if (Math.random() < .5) W.growTree(hit.x, hit.y, hit.z, b.name.slice(8)); used = true; }
    else if (id === ID.grass) { for (let i = 0; i < 12; i++) { const x = hit.x + randi(-2, 2), z = hit.z + randi(-2, 2); if (W.get(x, hit.y, z) === ID.grass && W.get(x, hit.y + 1, z) === 0) W.set(x, hit.y + 1, z, Math.random() < .1 ? ID.dandelion : ID.tall_grass); } used = true; }
    if (used) { this.consume(1); G.rend.emit(hit.x + .5, hit.y + 1, hit.z + .5, [.3, 1, .3], 10, 2, .1, 1, -2); G.sfx('pop'); } return used;
  }
  toggleDoor(x, y, z) {
    const W = G.world, id = W.get(x, y, z), m = W.getMeta(x, y, z), low = (m & 8) ? y - 1 : y, lm = W.getMeta(x, low, z), nm = lm ^ 4; W.setMeta(x, low, z, nm, false); W.setMeta(x, low + 1, z, (W.getMeta(x, low + 1, z) & ~4) | (nm & 4), false); G.sfx('door'); G.netBlock && G.netBlock(x, low, z, id, nm); G.netBlock && G.netBlock(x, low + 1, z, id, (W.getMeta(x, low + 1, z)));
  }
  useBlock(hit, b, id, held, it) {
    const W = G.world, x = hit.x, y = hit.y, z = hit.z;
    switch (b.use) {
      case 'craft': G.ui.openScreen('craft'); return true;
      case 'furnace': G.ui.openScreen('furnace', { x, y, z }); return true;
      case 'chest': { if (BLOCKS[W.get(x, y + 1, z)] && BLOCKS[W.get(x, y + 1, z)].op && !(W.get(x, y + 1, z) === ID.chest)) { G.toast('The chest is blocked!'); return true; } let other = null; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (W.get(x + dx, y, z + dz) === ID.chest) { other = { x: x + dx, y, z: z + dz }; break; } G.ui.openScreen('chest', { x, y, z, other }); G.sfx('chest'); return true; }
      case 'hopper': G.ui.openScreen('hopper', { x, y, z }); return true;
      case 'dispenser': G.ui.openScreen('dispenser', { x, y, z }); return true;
      case 'anvil': G.ui.openScreen('anvil'); return true; case 'enchant': G.ui.openScreen('enchant'); return true; case 'brew': G.ui.openScreen('brew', { x, y, z }); return true;
      case 'bed': { this.spawn = { x: x + .5, y: y + 1, z: z + .5 }; const t = G.dayTime; if (W.dim !== 0) { G.explode(x + .5, y + .5, z + .5, 4, true); W.set(x, y, z, 0); return true; } if (t > 12500 || t < 200) { G.sleep(); } else G.toast('Spawn point set — you can only sleep at night'); return true; }
      case 'sign': { const t = W.tile(x, y, z); const v = window.prompt('Edit sign text:', t ? t.text : ''); if (v !== null && t) { t.text = v.slice(0, 60); G.world.chunk(x >> 4, z >> 4).mod = true; } return true; }
      case 'lever': { const m = W.getMeta(x, y, z) ^ 8; W.setMeta(x, y, z, m, true); G.sfx('click'); G.netBlock && G.netBlock(x, y, z, id, m); return true; }
      case 'button': { const m = W.getMeta(x, y, z); if (!(m & 8)) { W.setMeta(x, y, z, m | 8, true); W.rs.press(x, y, z, b.name === 'stone_button' ? 10 : 15); G.sfx('click'); G.netBlock && G.netBlock(x, y, z, id, m | 8); } return true; }
      case 'repeater': { const m = W.getMeta(x, y, z), d = (((m >> 2) & 3) + 1) & 3; W.setMeta(x, y, z, (m & ~12) | (d << 2), false); G.sfx('click'); G.toast('Repeater delay: ' + (d + 1) + ' tick(s)'); return true; }
      case 'comparator': return true;
      case 'tnt': if (held && (held.id === ID.flint_and_steel)) return false; return false;
    }
    return false;
  }
  placeBlock(hit, held, it) {
    const W = G.world; let bid = it.block || (it.place ? ID[it.place] : 0); if (!bid) return false; const b = BLOCKS[bid], tid = W.get(hit.x, hit.y, hit.z), tb = BLOCKS[tid];
    let px = hit.x, py = hit.y, pz = hit.z; const fy = this.hitPos ? this.hitPos[1] - hit.y : .5;
    if (tb.slabOf !== undefined && bid === tid && ((hit.f === 2 && !(W.getMeta(hit.x, hit.y, hit.z) & 1)) || (hit.f === 3 && (W.getMeta(hit.x, hit.y, hit.z) & 1)))) { W.set(hit.x, hit.y, hit.z, ID[b.slabOf], 0); this.consume(1); G.sfx('place', b.snd); G.netBlock && G.netBlock(hit.x, hit.y, hit.z, ID[b.slabOf], 0); return true; }
    if (!(W.canReplace(tid) && tb.shape !== 'cross' || tb.shape === 'cross' && W.canReplace(tid) || tid === ID.snow)) { px += DIRS[hit.f][0]; py += DIRS[hit.f][1]; pz += DIRS[hit.f][2]; }
    if (py < 1 || py >= WH - 1) return false; const cur = W.get(px, py, pz); if (!W.canReplace(cur)) return false; if (cur === WATER || cur === LAVA) { }
    const lf = this.lookFace(), f = hit.f; let meta = 0;
    switch (b.shape) {
      case 'stairs': meta = (lf === 0 ? 0 : lf === 1 ? 1 : lf === 4 ? 2 : 3) | ((f === 3 || (f < 2 || f > 3) && fy > .5) ? 4 : 0); break;
      case 'slab': meta = (f === 3 || (f !== 2 && fy > .5)) ? 1 : 0; break;
      case 'trapdoor': meta = (lf === 4 ? 0 : lf === 5 ? 1 : lf === 0 ? 2 : 3) | ((f === 3 || (f < 2 || f > 3) && fy > .5) ? 8 : 0); break;
      case 'door': meta = lf === 4 ? 1 : lf === 5 ? 0 : lf === 0 ? 3 : 2; if (!W.canReplace(W.get(px, py + 1, pz)) || py + 2 >= WH) return false; break;
      case 'torch': meta = TORCHDIR.indexOf(OPP[f]); if (f === 3) return false; break;
      case 'lever': case 'button': meta = OPP[f]; break;
      case 'ladder': if (f === 2 || f === 3) return false; meta = OPP[f]; break;
      case 'repeater': meta = HD.indexOf(lf); break;
      case 'hopper': meta = (f === 2 || f === 3) ? 0 : 1 + HD.indexOf(OPP[f]); break;
      case 'chest': meta = HD.indexOf(OPP[lf]); break;
    }
    if (b.fm === 'h') meta = HD.indexOf(OPP[lf]); else if (b.fm === '6') meta = (this.pitch > 1.0 ? 3 : this.pitch < -1.0 ? 2 : OPP[lf]);
    if (b.axis) meta = f < 2 ? 1 : f < 4 ? 0 : 2;
    if (b.sup && !W.supported(px, py, pz, b, meta)) return false;
    if (b.solid) { const hw = this.w / 2; const bs = shapeBoxes(b, meta, () => null, true); for (const q of (b.shape ? bs : FULLBOX)) { if (px + q[3] > this.x - hw && px + q[0] < this.x + hw && py + q[4] > this.y && py + q[1] < this.y + this.h && pz + q[5] > this.z - hw && pz + q[2] < this.z + hw) return false; } }
    for (const m of G.mobs) { if (!b.solid) break; if (!m.dead && Math.abs(m.x - (px + .5)) < m.w / 2 + .5 && Math.abs(m.z - (pz + .5)) < m.w / 2 + .5 && m.y < py + 1 && m.y + m.h > py) return false; }
    W.set(px, py, pz, bid, meta, b.shape !== 'door'); if (b.shape === 'door') { W.set(px, py + 1, pz, bid, meta | 8, false); W.notify(px, py, pz, 0, bid); G.netBlock && G.netBlock(px, py + 1, pz, bid, meta | 8); }
    if (b.tile === 'spawner') { }
    if (b.name === 'sign') { const t = W.tile(px, py, pz); const v = window.prompt('Sign text:', ''); if (t && v) t.text = v.slice(0, 60); }
    this.consume(1); G.sfx('place', b.snd); G.netBlock && G.netBlock(px, py, pz, bid, meta); this.stats.placed = (this.stats.placed || 0) + 1; return true;
  }
  /* ----- save/load ----- */
  serialize() { const cl = s => s ? { id: s.id, n: s.n, d: s.d, e: s.e } : null; return { x: this.x, y: this.y, z: this.z, yaw: this.yaw, pitch: this.pitch, hp: this.hp, food: this.food, sat: this.sat, xpP: this.xpP, level: this.level, inv: this.inv.map(cl), armor: this.armor.map(cl), off: cl(this.off), sel: this.sel, spawn: this.spawn, mode: this.mode, stats: this.stats, fx: this.fx, air: this.air }; }
  load(d) { if (!d) return; Object.assign(this, { x: d.x, y: d.y, z: d.z, yaw: d.yaw, pitch: d.pitch, hp: d.hp, food: d.food, sat: d.sat, xpP: d.xpP, level: d.level, sel: d.sel || 0, spawn: d.spawn || null, stats: d.stats || this.stats, fx: d.fx || {}, air: d.air || 300 }); this.mode = d.mode || this.mode; this.inv = d.inv.map(s => s ? { id: s.id, n: s.n, d: s.d || 0, e: s.e || null } : null); this.armor = d.armor.map(s => s ? { id: s.id, n: s.n, d: s.d || 0, e: s.e || null } : null); this.off = d.off; this.peak = this.y; }
}
