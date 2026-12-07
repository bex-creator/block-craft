'use strict';
/* =====================================================================
   MOB ROSTER + REUSABLE AI LIBRARY
   Registers ~85 mobs into MOBDEF (models come from mobmodels.js) and extends Mob with extra behaviours:
   swimming, flying, hopping/bouncing blobs (slime / magma cube / sulfur cube with block absorption),
   grazing, egg laying, ranged casters, golems, creaking freeze, warden sonic boom, Wither boss ...
   Also: biome-driven spawning, biome toasts + ambient particles + atmosphere.
   ===================================================================== */
const VARIANTS = {
  wolf: [[1, 1, 1], [.55, .55, .6], [.85, .62, .45], [.72, .7, .68], [.8, .5, .35], [1, .96, .92]],
  cat: [[1, 1, 1], [.32, .32, .36], [.7, .7, .74], [1, .85, .65]],
  horse: [[1, 1, 1], [.5, .45, .45], [1.2, .95, .75], [.8, .62, .5]],
  sheep: [[1, 1, 1], [1, 1, 1], [1, 1, 1], [.65, .65, .68], [.72, .55, .42], [.35, .35, .38], [1, .7, .8]],
};
function modelOf(type) {
  return () => {
    const m = MM[type](), v = VARIANTS[type];
    if (v) { const t = v[Math.random() * v.length | 0]; if (type === 'sheep') { for (const k in m.parts) if (/^wool/.test(k)) { const pv = m.parts[k]; pv.children.forEach(ch => { if (ch.material) { ch.material = ch.material.clone(); ch.material.userData.base = new THREE.Color(t[0], t[1], t[2]); ch.material.color.copy(ch.material.userData.base); m.mats.push(ch.material); } }); } } else for (const mt of m.mats) { if (mt.userData.glow) continue; mt.userData.base = new THREE.Color(t[0], t[1], t[2]); mt.color.copy(mt.userData.base); } }
    return m;
  };
}
const DEF = (type, o) => {
  const d = Object.assign({ hp: 10, w: .6, h: 1, sp: 1.5, kind: 'passive', ai: 'animal', drops: [], xp: 0, burn: 0 }, o);
  d.drops = (d.drops || []).filter(x => ID[x[0]] != null); d.model = modelOf(type); d.mobName = pretty(type); MOBDEF[type] = d; return d;
};
const KP = 'passive', KN = 'neutral', KH = 'hostile';
const ZED = (n, ex) => Object.assign({ hp: 20, w: .6, h: 1.8, sp: 2.6, kind: KH, ai: 'melee', dmg: 3, sight: 30, burn: 1, xp: 5, armsFwd: 1, drops: [['rotten_flesh', 0, 2]] }, ex || {});
/* ---- passive ---- */
DEF('cow', { hp: 10, w: .9, h: 1.4, sp: 1.2, food: ['wheat'], graze: 1, drops: [['beef', 1, 3], ['leather', 0, 2]] });
DEF('mooshroom', { hp: 10, w: .9, h: 1.4, sp: 1.2, food: ['wheat'], graze: 0, drops: [['beef', 1, 3], ['leather', 0, 2], ['red_mushroom', 0, 1]] });
DEF('sheep', { hp: 8, w: .9, h: 1.3, sp: 1.2, food: ['wheat'], graze: 1, drops: [['mutton', 1, 2], ['wool_white', 1, 1]] });
DEF('pig', { hp: 10, w: .8, h: .9, sp: 1.3, food: ['carrot', 'potato', 'beetroot'], drops: [['porkchop', 1, 3]] });
DEF('chicken', { hp: 4, w: .4, h: .7, sp: 1.2, food: ['wheat_seeds', 'beetroot_seeds'], lay: 1, drops: [['chicken', 1, 1], ['feather', 0, 2]] });
DEF('horse', { hp: 22, w: 1.3, h: 1.7, sp: 2.2, food: ['wheat', 'carrot'], graze: 1, drops: [['leather', 0, 2]] });
DEF('donkey', { hp: 20, w: 1.2, h: 1.5, sp: 1.9, food: ['wheat', 'carrot'], graze: 1, drops: [['leather', 0, 2]] });
DEF('mule', { hp: 22, w: 1.2, h: 1.6, sp: 2, food: ['wheat', 'carrot'], graze: 1, drops: [['leather', 0, 2]] });
DEF('rabbit', { hp: 3, w: .4, h: .5, sp: 1, ai: 'hop', hop: 1, hopV: 6.2, hopS: 3.2, hopCd: .7, flee: 1, drops: [['leather', 0, 1]] });
DEF('turtle', { hp: 30, w: 1.2, h: .45, sp: .7, food: ['seagrass'], drops: [] });
DEF('fox', { hp: 10, w: .6, h: .7, sp: 3, food: ['sweet_berries'], wag: 1, drops: [] });
DEF('cat', { hp: 10, w: .5, h: .6, sp: 3.2, ai: 'cat', food: ['cod', 'cooked_cod'], wag: 1, drops: [] });
DEF('ocelot', { hp: 10, w: .6, h: .7, sp: 3.4, food: ['cod'], flee: 1, wag: 1, drops: [] });
DEF('camel', { hp: 32, w: 1.6, h: 2.4, sp: 1.6, food: ['cactus'], graze: 1, drops: [] });
DEF('sniffer', { hp: 14, w: 1.9, h: 1.7, sp: .9, food: [], digs: 1, drops: [] });
DEF('armadillo', { hp: 12, w: .7, h: .6, sp: 1.1, food: ['spider_eye'], flee: 1, drops: [] });
DEF('frog', { hp: 10, w: .55, h: .5, sp: 1, ai: 'hop', hop: 1, hopV: 6.5, hopS: 3.6, hopCd: 1.4, swimmer: 1, drops: [] });
DEF('axolotl', { hp: 14, w: .6, h: .4, sp: 1.2, ai: 'swim', swim: 1, fly: 1, drops: [] });
DEF('bat', { hp: 6, w: .5, h: .6, sp: 3, ai: 'flutter', fly: 1, flap: 24, alwaysFlap: 1, drops: [] });
DEF('bee', { hp: 10, w: .6, h: .6, sp: 2.6, kind: KN, ai: 'flutter', fly: 1, flap: 40, alwaysFlap: 1, dmg: 2, sting: 1, drops: [] });
DEF('panda', { hp: 20, w: 1.3, h: 1.25, sp: 1.2, kind: KP, food: ['bamboo'], drops: [] });
DEF('parrot', { hp: 6, w: .5, h: .9, sp: 2.5, ai: 'flutter', fly: 1, flap: 26, drops: [] });
DEF('allay', { hp: 20, w: .5, h: .7, sp: 3, ai: 'allay', fly: 1, flap: 30, alwaysFlap: 1, drops: [] });
DEF('squid', { hp: 10, w: .8, h: 0.9, sp: 1.2, ai: 'swim', swim: 1, fly: 1, drops: [['dye_black', 1, 3]] });
DEF('glow_squid', { hp: 10, w: .8, h: .9, sp: 1.2, ai: 'swim', swim: 1, fly: 1, drops: [['dye_cyan', 1, 3]] });
DEF('cod', { hp: 3, w: .5, h: .3, sp: 1.8, ai: 'swim', swim: 1, fly: 1, flee: 1, drops: [['cod', 1, 1], ['bone_meal', 0, 1]] });
DEF('salmon', { hp: 3, w: .6, h: .4, sp: 2, ai: 'swim', swim: 1, fly: 1, flee: 1, drops: [['salmon', 1, 1], ['bone_meal', 0, 1]] });
DEF('tropical_fish', { hp: 3, w: .4, h: .4, sp: 1.9, ai: 'swim', swim: 1, fly: 1, flee: 1, drops: [['bone_meal', 0, 1]] });
DEF('pufferfish', { hp: 3, w: .5, h: .5, sp: 1.2, ai: 'swim', swim: 1, fly: 1, flee: 1, drops: [['bone_meal', 0, 1]] });
DEF('villager', { hp: 20, w: .6, h: 1.8, sp: 1.2, ai: 'villager', arms: 'folded' });
/* ---- neutral ---- */
DEF('wolf', { hp: 8, w: .6, h: .85, sp: 3.6, kind: KN, ai: 'wolf', dmg: 4, food: ['bone'], wag: 1, drops: [] });
DEF('enderman', { hp: 40, w: .6, h: 2.8, sp: 3.4, kind: KN, ai: 'ender', dmg: 6, sight: 40, xp: 5, drops: [['ender_pearl', 0, 1, .6]], armsFwd: 0 });
DEF('spider', { hp: 16, w: 1.2, h: .9, sp: 3.6, kind: KH, ai: 'spider', dmg: 2, sight: 20, xp: 5, climb: 1, drops: [['string', 0, 2], ['spider_eye', 0, 1, .4]] });
DEF('cave_spider', { hp: 12, w: .7, h: .5, sp: 4, kind: KH, ai: 'spider', dmg: 2, sight: 20, xp: 5, climb: 1, drops: [['string', 0, 2], ['spider_eye', 0, 1, .4]] });
DEF('goat', { hp: 10, w: .9, h: 1.3, sp: 2.2, kind: KN, ai: 'melee', dmg: 3, food: ['wheat'], drops: [] });
DEF('polar_bear', { hp: 30, w: 1.4, h: 1.4, sp: 2.4, kind: KN, ai: 'melee', dmg: 6, drops: [['cod', 0, 2], ['salmon', 0, 2]] });
DEF('dolphin', { hp: 10, w: .9, h: .6, sp: 3.4, kind: KN, ai: 'swim', swim: 1, fly: 1, dmg: 3, follow: 1, drops: [['cod', 0, 1]] });
DEF('llama', { hp: 22, w: .9, h: 1.9, sp: 1.8, kind: KN, ai: 'animal', food: ['wheat', 'hay_block'], graze: 1, drops: [['leather', 0, 2]] });
DEF('trader_llama', { hp: 22, w: .9, h: 1.9, sp: 1.8, kind: KN, ai: 'animal', food: ['wheat', 'hay_block'], graze: 1, drops: [['leather', 0, 2]] });
DEF('piglin', { hp: 16, w: .6, h: 1.8, sp: 2.8, kind: KN, ai: 'piglin', dmg: 5, sight: 20, fireImmune: 1, xp: 5, drops: [['gold_ingot', 0, 1, .4]], armsFwd: 1 });
DEF('zombified_piglin', { hp: 20, w: .6, h: 1.8, sp: 2.9, kind: KN, ai: 'melee', dmg: 5, sight: 26, fireImmune: 1, xp: 5, drops: [['gold_ingot', 0, 1, .4], ['rotten_flesh', 0, 1]], armsFwd: 1 });
MOBDEF.pigman = Object.assign({}, MOBDEF.zombified_piglin);
DEF('iron_golem', { hp: 100, w: 1.4, h: 2.7, sp: 1.8, kind: KN, ai: 'golem', dmg: 14, sight: 16, xp: 0, drops: [['iron_ingot', 3, 5]] });
DEF('snow_golem', { hp: 4, w: .7, h: 1.9, sp: 1.8, kind: KN, ai: 'snowgolem', sight: 14, drops: [] });
/* ---- hostile ---- */
DEF('zombie', ZED('zombie')); DEF('husk', ZED('husk', { hp: 20, burn: 0 })); DEF('drowned', ZED('drowned', { burn: 0, swimmer: 1 })); DEF('zombie_villager', ZED('zombie_villager'));
DEF('skeleton', { hp: 20, w: .6, h: 1.85, sp: 2.4, kind: KH, ai: 'archer', dmg: 3, sight: 22, burn: 1, xp: 5, armsFwd: 1, drops: [['bone', 0, 2], ['arrow', 0, 2]] });
DEF('stray', { hp: 20, w: .6, h: 1.85, sp: 2.4, kind: KH, ai: 'archer', dmg: 3, sight: 24, burn: 0, xp: 5, armsFwd: 1, drops: [['bone', 0, 2], ['arrow', 0, 2]] });
DEF('bogged', { hp: 16, w: .6, h: 1.85, sp: 2.3, kind: KH, ai: 'archer', dmg: 3, sight: 22, burn: 1, xp: 5, armsFwd: 1, drops: [['bone', 0, 2], ['arrow', 0, 2]] });
DEF('wither_skeleton', { hp: 30, w: .7, h: 2.4, sp: 2.7, kind: KH, ai: 'melee', dmg: 7, sight: 26, fireImmune: 1, xp: 10, armsFwd: 1, drops: [['coal', 0, 2], ['bone', 0, 2]] });
DEF('creeper', { hp: 20, w: .6, h: 1.7, sp: 2.6, kind: KH, ai: 'creeper', dmg: 0, sight: 20, xp: 5, drops: [['gunpowder', 0, 2]] });
DEF('witch', { hp: 26, w: .6, h: 1.8, sp: 2.2, kind: KH, ai: 'archer', dmg: 3, sight: 22, xp: 10, drops: [['glass_bottle', 0, 2], ['redstone', 0, 2], ['stick', 0, 2], ['sugar', 0, 2]] });
DEF('pillager', { hp: 24, w: .6, h: 1.8, sp: 2.4, kind: KH, ai: 'archer', dmg: 4, sight: 26, burn: 0, xp: 5, armsFwd: 1, drops: [['arrow', 0, 2], ['emerald', 0, 1, .2]] });
DEF('vindicator', { hp: 24, w: .6, h: 1.8, sp: 3, kind: KH, ai: 'melee', dmg: 7, sight: 26, burn: 0, xp: 5, armsFwd: 1, drops: [['emerald', 0, 1, .3]] });
DEF('evoker', { hp: 24, w: .6, h: 1.8, sp: 2.2, kind: KH, ai: 'evoker', dmg: 4, sight: 24, burn: 0, xp: 10, armsFwd: 0, drops: [['emerald', 0, 1, .5]] });
DEF('vex', { hp: 14, w: .4, h: .8, sp: 4, kind: KH, ai: 'vex', dmg: 4, sight: 40, fly: 1, flap: 30, alwaysFlap: 1, burn: 0, xp: 3, drops: [] });
DEF('ravager', { hp: 100, w: 1.9, h: 2.2, sp: 2.8, kind: KH, ai: 'melee', dmg: 12, sight: 30, burn: 0, xp: 20, armsFwd: 0, drops: [['leather', 0, 2]] });
DEF('slime', { hp: 16, w: 1.0, h: 1.0, sp: 2, kind: KH, ai: 'hop', hop: 1, blob: 1, hopV: 7, hopS: 3.2, hopCd: 1.1, dmg: 3, sight: 18, burn: 0, xp: 4, splits: 1, drops: [['clay_ball', 0, 1]] });
DEF('magma_cube', { hp: 20, w: 1.0, h: 1.0, sp: 2, kind: KH, ai: 'hop', hop: 1, blob: 1, hopV: 8, hopS: 3.4, hopCd: 1.2, dmg: 4, sight: 18, fireImmune: 1, burn: 0, xp: 4, splits: 1, drops: [['blaze_powder', 0, 1, .3]] });
DEF('sulfur_cube', { hp: 18, w: 1.0, h: 1.0, sp: 2, kind: KH, ai: 'hop', hop: 1, blob: 1, hopV: 7.5, hopS: 3, hopCd: 1.2, dmg: 3, sight: 16, burn: 0, xp: 5, absorb: 1, splits: 0, drops: [['gunpowder', 0, 2]] });
DEF('phantom', { hp: 20, w: .9, h: .5, sp: 4.2, kind: KH, ai: 'phantom', dmg: 4, sight: 48, fly: 1, flap: 14, alwaysFlap: 1, burn: 1, xp: 5, drops: [['feather', 0, 1]] });
DEF('guardian', { hp: 30, w: .85, h: .85, sp: 2.4, kind: KH, ai: 'guardian', swim: 1, fly: 1, dmg: 5, sight: 16, xp: 10, drops: [['bone_meal', 0, 2]] });
DEF('elder_guardian', { hp: 80, w: 1.9, h: 1.9, sp: 2, kind: KH, ai: 'guardian', swim: 1, fly: 1, dmg: 8, sight: 20, xp: 30, drops: [['bone_meal', 1, 3]] });
DEF('blaze', { hp: 20, w: .7, h: 1.6, sp: 3, kind: KH, ai: 'wraith', dmg: 3, sight: 30, xp: 10, fly: 1, fireImmune: 1, drops: [['blaze_rod', 0, 1, .5]] });
MOBDEF.wraith = Object.assign({}, MOBDEF.blaze); MM.wraith = MM.blaze;
DEF('ghast', { hp: 10, w: 3.8, h: 3.8, sp: 1.5, kind: KH, ai: 'ghast', dmg: 6, sight: 60, fly: 1, fireImmune: 1, xp: 5, noLegs: 1, drops: [['gunpowder', 0, 2]] });
DEF('hoglin', { hp: 40, w: 1.4, h: 1.4, sp: 2.8, kind: KH, ai: 'melee', dmg: 6, sight: 20, burn: 0, xp: 5, drops: [['porkchop', 2, 4], ['leather', 0, 1]] });
DEF('zoglin', { hp: 40, w: 1.4, h: 1.4, sp: 3, kind: KH, ai: 'melee', dmg: 7, sight: 22, burn: 0, fireImmune: 1, xp: 5, drops: [['rotten_flesh', 1, 3]] });
DEF('warden', { hp: 220, w: 1.2, h: 3.4, sp: 3, kind: KH, ai: 'warden', dmg: 16, sight: 40, burn: 0, fireImmune: 1, xp: 5, noLook: 0, drops: [] });
DEF('breeze', { hp: 30, w: .7, h: 1.7, sp: 3, kind: KH, ai: 'breeze', dmg: 2, sight: 24, burn: 0, fly: 1, xp: 10, drops: [] });
DEF('creaking', { hp: 60, w: .8, h: 2.1, sp: 3.4, kind: KH, ai: 'creaking', dmg: 5, sight: 32, burn: 0, xp: 5, drops: [] });
DEF('silverfish', { hp: 8, w: .4, h: .3, sp: 2.8, kind: KH, ai: 'melee', dmg: 1, sight: 14, burn: 0, xp: 5, armsFwd: 0, drops: [] });
DEF('endermite', { hp: 8, w: .4, h: .3, sp: 2.8, kind: KH, ai: 'melee', dmg: 2, sight: 14, burn: 0, xp: 3, armsFwd: 0, drops: [] });
DEF('shulker', { hp: 30, w: 1, h: 1, sp: 0, kind: KH, ai: 'shulker', dmg: 3, sight: 20, burn: 0, xp: 5, drops: [] });
DEF('wither', { hp: 300, w: 1.6, h: 3.4, sp: 5, kind: 'boss', ai: 'wither', dmg: 8, sight: 60, fly: 1, fireImmune: 1, xp: 200, noLegs: 1, drops: [['coal', 3, 6]] });
for (const t of ['pillager', 'vindicator']) MOBDEF[t].raider = 1;
/* ---------- Mob extensions ---------- */
const _update = Mob.prototype.update, _die = Mob.prototype.die, _ai = Mob.prototype.ai;
const diffMul = () => [0, .5, 1, 1.5][G.diff];
const wetAt = (W, x, y, z) => W.get(Math.floor(x), Math.floor(y), Math.floor(z)) === WATER;
Mob.prototype.ai = function (dt, P, W, C, d, dy) {
  if (this.size === undefined) this.initSize(C);
  const f = AIX[C.ai]; if (f) { if (f.call(this, dt, P, W, C, d, dy) !== 'pass') return; }
  if (C.graze && this.pre(dt, P, C)) return;
  _ai.call(this, dt, P, W, C, d, dy);
  if (C.climb && (this.dvx || this.dvz) && (this.cx || this.cz)) this.vy = Math.max(this.vy, 3.6); // spiders climb walls
  if (C.swimmer && this.inWater) { this.vy = Math.max(this.vy, 1.2); }
  if (C.lay) { this.eggT = (this.eggT === undefined ? 200 + Math.random() * 300 : this.eggT) - dt; if (this.eggT <= 0 && !this.baby) { this.eggT = 300 + Math.random() * 300; if (ID.egg != null) G.spawnItem(this.x, this.y + .3, this.z, mkStack(ID.egg, 1)); G.rend.emit(this.x, this.y + .4, this.z, [1, 1, .9], 4, 1, .06, .5); } }
};
Mob.prototype.initSize = function (C) {
  this.size = 1; this.sizeS = 1;
  if (C.blob) { const r = Math.random(); this.size = C.absorb ? (r < .35 ? 2 : 1) : (r < .3 ? 3 : r < .65 ? 2 : 1); this.setSize(this.size); }
  if (C.absorb) this.absorbed = null;
};
Mob.prototype.setSize = function (n) { const C = this.C; this.size = n; this.sizeS = C.absorb ? (n === 2 ? 1.6 : 1) : [0, .5, 1, 1.8][n]; this.w = C.w * this.sizeS; this.h = C.h * this.sizeS; this.maxHp = this.hp = Math.max(2, C.hp * [0, .25, .6, 1][C.absorb ? (n === 2 ? 3 : 1) : n]); this.dmgS = [0, .4, .75, 1][C.absorb ? (n === 2 ? 3 : 1) : n]; };
Mob.prototype.pre = function (dt, P, C) { // grazing
  if (this.eatT > 0) { this.eatT -= dt; this.dvx = this.dvz = 0; if (this.eatT <= 0) { const W = G.world, x = Math.floor(this.x), y = Math.floor(this.y), z = Math.floor(this.z); if (W.get(x, y - 1, z) === ID.grass) { W.set(x, y - 1, z, ID.dirt); G.rend.emit(this.x, this.y + .2, this.z, [.4, .7, .2], 6, 1.5, .08, .6); if (this.type === 'sheep') this.sheared = false; if (this.baby) this.growT += 30; this.hp = Math.min(this.maxHp, this.hp + 1); } } return true; }
  this.eatCd = (this.eatCd === undefined ? 10 + Math.random() * 20 : this.eatCd) - dt;
  if (this.eatCd <= 0 && this.fleeT <= 0 && this.love <= 0) { this.eatCd = 20 + Math.random() * 30; const W = G.world; if (W.get(Math.floor(this.x), Math.floor(this.y) - 1, Math.floor(this.z)) === ID.grass && Math.random() < .6) { this.eatT = 1.8; } }
  return false;
};
Mob.prototype.update = function (dt) { if (this.size === undefined) this.initSize(this.C); _update.call(this, dt); };
Mob.prototype.die = function (src) {
  const was = this.dead; _die.call(this, src); if (was) return;
  const C = this.C;
  if (C.splits && this.size > 1 && !C.absorb) { for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) { const m = G.spawnMob(this.type, this.x + rand(-.6, .6), this.y + .3, this.z + rand(-.6, .6)); if (m) { m.initSize(m.C); m.setSize(this.size - 1); m.aggro = 10; } } }
  if (this.absorbed === 'tnt') G.explode(this.x, this.y + .5, this.z, 2.4, true, this);
  if (this.absorbed && ID[this.absorbed] != null) G.spawnItem(this.x, this.y + .5, this.z, mkStack(ID[this.absorbed], 1));
};
const hostileFoes = (self, r) => { let best = null, bd = r; for (const o of G.mobs) { if (o === self || o.dead || o.C.kind !== 'hostile') continue; const dd = Math.hypot(o.x - self.x, o.z - self.z); if (dd < bd && Math.abs(o.y - self.y) < 5) { bd = dd; best = o; } } return best; };
const AIX = {
  swim(dt, P, W, C, d) {
    const inW = wetAt(W, this.x, this.y + .2, this.z); this.dvy = 0;
    if (!inW) { this.dvx = this.dvz = 0; this.dvy = -2.5; if (this.onGround && Math.random() < .06) { this.vy = 3.5; this.vx = rand(-1.5, 1.5); } return; }
    this.wanderT -= dt; let t = this.swT;
    if (this.wanderT <= 0 || !t) { this.wanderT = 2 + Math.random() * 4; const a = Math.random() * 6.28; t = this.swT = { x: this.x + Math.cos(a) * 6, y: this.y + (Math.random() - .5) * 5, z: this.z + Math.sin(a) * 6 }; }
    if (C.follow && d < 14 && d > 2.5 && wetAt(W, P.x, P.y, P.z)) t = { x: P.x, y: P.y + .3, z: P.z }; // dolphins follow swimmers
    if (this.fleeT > 0) t = { x: this.x + (this.x - P.x) * 3, y: this.y, z: this.z + (this.z - P.z) * 3 };
    if (C.kind === 'neutral' && this.aggro > 0 && wetAt(W, P.x, P.y, P.z)) { t = { x: P.x, y: P.y, z: P.z }; if (d < 1.8 && this.attackCd <= 0) { P.hurt(C.dmg * diffMul(), this.x, this.z, this); this.attackCd = 1; } }
    if (C.flee && d < 5) { t = { x: this.x + (this.x - P.x) * 3, y: this.y, z: this.z + (this.z - P.z) * 3 }; }
    const dx = t.x - this.x, dz = t.z - this.z, dist = Math.hypot(dx, dz, t.y - this.y) || 1, sp = C.sp * (this.fleeT > 0 || (C.flee && d < 5) ? 1.8 : 1);
    if (!wetAt(W, this.x + dx / dist * 1.1, this.y, this.z + dz / dist * 1.1)) { this.wanderT = 0; this.swT = null; this.dvx = this.dvz = 0; return; }
    this.dvx = dx / dist * sp; this.dvz = dz / dist * sp; this.dvy = clamp((t.y - this.y) * 1.2, -1.4, 1.4); this.turnTo(Math.atan2(dx, dz), dt, 6);
    if (!wetAt(W, this.x, this.y + .75, this.z)) this.dvy = Math.min(this.dvy, -.6); if (!wetAt(W, this.x, this.y - .4, this.z)) this.dvy = Math.max(this.dvy, .4);
  },
  guardian(dt, P, W, C, d, dy) {
    if (!wetAt(W, this.x, this.y + .2, this.z)) return AIX.swim.call(this, dt, P, W, C, d);
    if (d < C.sight && P.mode !== 'creative' && this.canSee(P)) {
      this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt, 8); const want = d > 6 ? 1 : d < 3.5 ? -1 : 0; this.dvx = (P.x - this.x) / d * C.sp * want; this.dvz = (P.z - this.z) / d * C.sp * want; this.dvy = clamp((P.y + 1 - this.y) * .8, -1.2, 1.2);
      this.beam = (this.beam || 0) + dt; if (this.beam > 2.2) { this.beam = 0; P.hurt(C.dmg * diffMul(), this.x, this.z, this); G.rend.emit(P.x, P.y + 1, P.z, [.5, 1, .9], 8, 2, .1, .5); }
    } else AIX.swim.call(this, dt, P, W, C, d);
  },
  flutter(dt, P, W, C, d) {
    this.wanderT -= dt; const sy = W.surfaceY(Math.floor(this.x), Math.floor(this.z));
    if (this.wanderT <= 0) { this.wanderT = 1.5 + Math.random() * 3; const a = Math.random() * 6.28, r = 3 + Math.random() * 6; this.tx = this.x + Math.cos(a) * r; this.tz = this.z + Math.sin(a) * r; this.ty = (C.sting ? sy + 1.5 : this.type === 'bat' ? this.y + (Math.random() - .5) * 4 : sy + 2 + Math.random() * 4); if (this.type === 'bat' && Math.random() < .5) this.ty = Math.min(this.ty, W.dim === 0 ? this.y + 2 : this.y); }
    if (C.kind === 'neutral' && this.aggro > 0 && P.mode !== 'creative') { this.tx = P.x; this.tz = P.z; this.ty = P.y + 1.2; if (d < 1.2 && this.attackCd <= 0) { P.hurt(C.dmg * diffMul(), this.x, this.z, this); this.attackCd = 1.2; if (C.sting) this.aggro = 0; } }
    const dx = this.tx - this.x, dz = this.tz - this.z, dyy = (this.ty || this.y) - this.y, dist = Math.hypot(dx, dz) || 1; this.turnTo(Math.atan2(dx, dz), dt, 5);
    this.dvx = dx / dist * C.sp * .7; this.dvz = dz / dist * C.sp * .7; this.dvy = clamp(dyy, -1.5, 1.5) * 1.2 + Math.sin(this.age * 5) * .2; if (this.y < sy + .6) this.dvy = 1.5;
    if (this.type === 'bat' && this.age % 60 > 55) this.dvy = -1;
  },
  allay(dt, P, W, C, d) {
    if (this.hold) { // deliver the carried item to the player
      this.goFly(P.x, P.y + 1.4, P.z, C.sp, dt); if (d < 2) { G.spawnItem(this.x, this.y, this.z, this.hold, 0, 2, 0); this.hold = null; this.hands(false); G.rend.emit(this.x, this.y + .5, this.z, [.4, .9, 1], 8, 1, .1, .8); }
      return;
    }
    let tgt = null, bd = 9; for (const it of G.items) { if (it.dead || it.delay > 0) continue; const dd = Math.hypot(it.x - this.x, it.z - this.z, it.y - this.y); if (dd < bd && d < 30) { bd = dd; tgt = it; } }
    if (tgt) { this.goFly(tgt.x, tgt.y + .3, tgt.z, C.sp, dt); if (bd < 1.1) { this.hold = tgt.stack; tgt.remove(); G.items = G.items.filter(i => i !== tgt); this.hands(true); } }
    else if (d > 4) this.goFly(P.x, P.y + 1.8, P.z, C.sp, dt); else { this.dvx = this.dvz = 0; this.dvy = Math.sin(this.age * 2) * .5; this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt, 4); }
  },
  phantom(dt, P, W, C, d, dy) {
    const night = W.dim === 0 && G.dayF < .45; if (!night || P.mode === 'creative' || P.dead) { this.dvy = 2; this.dvx = this.dvz = 0; if (G.dayF > .6) { this.fire = 3; } return; }
    this.swoop = (this.swoop || 0) - dt; if (!this.diveP) this.diveP = 0;
    if (this.swoop <= 0) { this.swoop = 6 + Math.random() * 3; this.diving = 3; }
    if (this.diving > 0) { this.diving -= dt; this.goFly(P.x, P.y + 1, P.z, C.sp * 1.1, dt); if (d < 1.7 && Math.abs(dy) < 1.8 && this.attackCd <= 0) { P.hurt(C.dmg * diffMul(), this.x, this.z, this); this.attackCd = 1; this.diving = 0; } }
    else { const a = this.age * .5 + this.id; this.goFly(P.x + Math.cos(a) * 14, P.y + 12, P.z + Math.sin(a) * 14, C.sp * .7, dt); }
  },
  vex(dt, P, W, C, d, dy) {
    if (P.mode !== 'creative' && d < C.sight) { this.goFly(P.x, P.y + 1.2, P.z, C.sp, dt); if (d < 1.4 && Math.abs(dy) < 2 && this.attackCd <= 0) { P.hurt(C.dmg * diffMul(), this.x, this.z, this); this.attackCd = .9; } } else { this.dvx = this.dvz = 0; this.dvy = Math.sin(this.age * 3) * .5; }
    this.life = (this.life === undefined ? 30 : this.life) - dt; if (this.life <= 0) this.hurt(4, this.x, this.z, null, 0);
  },
  breeze(dt, P, W, C, d, dy) {
    if (d < C.sight && P.mode !== 'creative' && this.canSee(P)) {
      this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt, 6); const a = this.age * .8 + this.id, want = d > 9 ? 1 : d < 5 ? -1 : 0;
      this.dvx = (P.x - this.x) / d * C.sp * want + Math.cos(a) * 1.5; this.dvz = (P.z - this.z) / d * C.sp * want + Math.sin(a) * 1.5; this.dvy = clamp(P.y + 2.2 - this.y, -2, 2) + Math.sin(this.age * 2) * .8;
      this.shootCd -= dt; if (this.shootCd <= 0) { this.shootCd = 3; this.attackCd = .8; if (d < 16) { P.hurt(C.dmg * diffMul(), this.x, this.z, this); P.vy = 7; P.vx += (P.x - this.x) / d * 9; P.vz += (P.z - this.z) / d * 9; G.rend.emit(P.x, P.y + 1, P.z, [.8, .95, 1], 14, 3, .12, .7); } }
    } else { this.dvx = this.dvz = 0; this.dvy = Math.sin(this.age) * .6; }
  },
  ghast(dt, P, W, C, d, dy) {
    this.wanderT -= dt; if (this.wanderT <= 0) { this.wanderT = 3 + Math.random() * 4; this.gx = this.x + rand(-12, 12); this.gz = this.z + rand(-12, 12); this.gy = clamp(this.y + rand(-6, 6), 35, 110); }
    if (this.gx !== undefined) { const dx = this.gx - this.x, dz = this.gz - this.z, dd = Math.hypot(dx, dz) || 1; this.dvx = dx / dd * C.sp * .6; this.dvz = dz / dd * C.sp * .6; this.dvy = clamp(this.gy - this.y, -1.5, 1.5); }
    if (d < C.sight && P.mode !== 'creative' && this.canSee(P)) { this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt, 4); this.shootCd -= dt; if (this.shootCd <= 0) { this.shootCd = 3.6; const ox = this.x, oy = this.y + 1.2, oz = this.z, dd = Math.hypot(P.x - ox, P.y + 1 - oy, P.z - oz); this.attackCd = .8; G.shootFireball(ox, oy, oz, (P.x - ox) / dd * 9, (P.y + 1 - oy) / dd * 9, (P.z - oz) / dd * 9, this); } }
  },
  hop(dt, P, W, C, d, dy) {
    if (this.absorbed === undefined && C.absorb) this.absorbed = null; this.hopT = (this.hopT || 0) - dt; const hostile = C.kind === 'hostile'; const dm = this.dmgS || 1;
    if (C.absorb && !this.dead) for (const it of G.items) { if (it.dead || Math.hypot(it.x - this.x, it.z - this.z) > 1.7 * this.sizeS || Math.abs(it.y - this.y) > 2) continue; const its = ITEMS[it.stack.id]; if (!its || !its.block || this.absorbed) continue; this.absorb(its.block); it.stack.n--; if (it.stack.n <= 0) { it.remove(); G.items = G.items.filter(i => i !== it); } break; }
    if (C.swimmer && this.inWater) { this.vy = Math.max(this.vy, 2); }
    let tx = null, tz = null;
    if (hostile && d < C.sight && P.mode !== 'creative' && !P.dead) { tx = P.x; tz = P.z; } else if (C.flee && d < 6) { tx = this.x + (this.x - P.x); tz = this.z + (this.z - P.z); } else if (this.fleeT > 0) { tx = this.x + (this.x - P.x); tz = this.z + (this.z - P.z); }
    else if (C.kind === 'neutral' && this.aggro > 0) { tx = P.x; tz = P.z; }
    if (this.slide && this.onGround) { this.dvx = this.vx * .985; this.dvz = this.vz * .985; }
    if (this.onGround && this.hopT <= 0) {
      if (tx === null) { if (Math.random() < .45) { const a = Math.random() * 6.28; tx = this.x + Math.cos(a) * 4; tz = this.z + Math.sin(a) * 4; this.hopT = (C.hopCd || 1) * (1 + Math.random() * 1.5); } else { this.hopT = .5 + Math.random(); return; } } else this.hopT = (C.hopCd || 1) * (.8 + Math.random() * .4);
      const dx = tx - this.x, dz = tz - this.z, dd = Math.hypot(dx, dz) || 1, hv = (this.hopV || C.hopV || 6) * (this.type === 'slime' || this.type === 'magma_cube' ? .85 + this.size * .12 : 1), hs = (this.hopS || C.hopS || 3) * (this.heavy ? .6 : 1);
      this.yaw = Math.atan2(dx, dz); this.vy = hv; this.vx = dx / dd * hs * (this.slide ? 1.6 : 1); this.vz = dz / dd * hs * (this.slide ? 1.6 : 1); this.onGround = false; if (hostile && this.size > 1) G.sfx('hurt', .3);
    }
    if (hostile && d < (this.w * .5 + .55) && Math.abs(dy) < this.h + .8 && this.attackCd <= 0 && P.mode !== 'creative') { P.hurt(C.dmg * dm * diffMul() * (this.heavy ? 1.6 : 1), this.x, this.z, this); this.attackCd = 1; }
  },
  evoker(dt, P, W, C, d) {
    if (d < C.sight && P.mode !== 'creative' && this.canSee(P)) {
      this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt, 6); if (d < 7) this.goTo(this.x - (P.x - this.x), this.z - (P.z - this.z), C.sp, dt, true); else if (d > 12) this.goTo(P.x, P.z, C.sp, dt, false);
      this.shootCd -= dt; if (this.shootCd <= 0) { this.shootCd = 7; this.attackCd = 1.2; let vexes = 0; for (const o of G.mobs) if (o.type === 'vex' && !o.dead) vexes++; if (vexes < 6 && Math.random() < .6) { for (let i = 0; i < 3; i++) { const v = G.spawnMob('vex', this.x + rand(-1.5, 1.5), this.y + 1.2, this.z + rand(-1.5, 1.5)); if (v) v.aggro = 30; } G.toast && G.toast('The Evoker summons vexes!'); } else { for (let k = -2; k <= 2; k++) { const fx = P.x + k * .9, fz = P.z + (k % 2) * .9; G.rend.emit(fx, P.y + .3, fz, [.6, .3, .9], 10, 2, .12, .8); } if (d < 14) P.hurt(5 * diffMul(), this.x, this.z, this); } }
    } else this.wander(dt, C.sp * .4);
  },
  golem(dt, P, W, C, d) {
    const foe = hostileFoes(this, C.sight);
    if (this.aggro > 0 && P.mode !== 'creative') { this.goTo(P.x, P.z, C.sp * 1.4, dt, false); if (d < 2.4 && this.attackCd <= 0) { P.hurt(C.dmg * .6 * diffMul(), this.x, this.z, this); P.vy = 6; this.attackCd = 1.4; } return; }
    if (foe) { const dd = Math.hypot(foe.x - this.x, foe.z - this.z); this.goTo(foe.x, foe.z, C.sp * 1.5, dt, false); if (dd < 2.6 && this.attackCd <= 0) { foe.hurt(8 + Math.random() * 6, this.x, this.z, this, 9); foe.vy = 9; this.attackCd = 1.2; } return; }
    this.wander(dt, C.sp * .5);
  },
  snowgolem(dt, P, W, C, d) {
    const foe = hostileFoes(this, C.sight); this.shootCd -= dt;
    if (foe) { this.turnTo(Math.atan2(foe.x - this.x, foe.z - this.z), dt, 8); if (this.shootCd <= 0) { this.shootCd = 1.1; foe.hurt(1.5, this.x, this.z, this, 2); G.rend.emit(foe.x, foe.y + 1, foe.z, [1, 1, 1], 6, 2, .1, .5); } } else this.wander(dt, C.sp * .6);
    if (this.age % 1 < dt && W.get(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z)) === 0 && W.get(Math.floor(this.x), Math.floor(this.y) - 1, Math.floor(this.z)) !== 0 && OPQ[W.get(Math.floor(this.x), Math.floor(this.y) - 1, Math.floor(this.z))]) W.set(Math.floor(this.x), Math.floor(this.y), Math.floor(this.z), ID.snow, 0);
  },
  piglin(dt, P, W, C, d) {
    let gold = false; for (const s of P.armor) if (s && /gold/.test(ITEMS[s.id].name)) gold = true;
    if (!gold && d < 12 && P.mode !== 'creative' && this.aggro <= 0 && this.canSee(P)) this.aggro = 4;
    return 'pass';
  },
  warden(dt, P, W, C, d, dy) {
    this.boomCd = (this.boomCd === undefined ? 6 : this.boomCd) - dt;
    if (this.boomCd <= 0 && d > 6 && d < 22 && P.mode !== 'creative' && this.canSee(P)) { this.boomCd = 8; this.attackCd = 1; this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), 1, 20); P.hurt(10 * diffMul(), this.x, this.z, this); for (let i = 0; i < 12; i++) G.rend.emit(this.x + (P.x - this.x) * i / 12, this.y + 2 + (P.y - this.y) * i / 12, this.z + (P.z - this.z) * i / 12, [.2, .9, .85], 3, 1, .15, .5); G.sfx('explode', .5); }
    return 'pass';
  },
  creaking(dt, P, W, C, d, dy) {
    const dir = P.dir(), ex = this.x - P.x, ey = this.y + 1 - (P.y + 1.6), ez = this.z - P.z, dd = Math.hypot(ex, ey, ez) || 1, dot = (ex * dir[0] + ey * dir[1] + ez * dir[2]) / dd, watched = dot > .86 && this.canSee(P);
    this.frozen = watched; if (watched || d > C.sight || P.mode === 'creative') { this.dvx = this.dvz = 0; return; }
    this.goTo(P.x, P.z, C.sp, dt, false); if (d < 1.6 && Math.abs(dy) < 2 && this.attackCd <= 0) { P.hurt(C.dmg * diffMul(), this.x, this.z, this); this.attackCd = 1; }
  },
  shulker(dt, P, W, C, d) { this.dvx = this.dvz = 0; this.shootCd -= dt; this.aggro = d < C.sight ? 1 : 0; if (d < C.sight && this.shootCd <= 0 && P.mode !== 'creative' && this.canSee(P)) { this.shootCd = 3; const ox = this.x, oy = this.y + .8, oz = this.z, dd = Math.hypot(P.x - ox, P.y + 1 - oy, P.z - oz); this.attackCd = .8; G.shootArrow(ox, oy, oz, (P.x - ox) / dd * 10, (P.y + 1 - oy) / dd * 10, (P.z - oz) / dd * 10, C.dmg * diffMul(), this); } },
  wither(dt, P, W, C, d, dy) {
    G.ui.boss(this.hp / this.maxHp); const nm = $('boss-name'); if (nm) nm.textContent = 'Wither';
    if (d < C.sight && P.mode !== 'creative') {
      const a = this.age * .5; this.goFly(P.x + Math.cos(a) * 11, P.y + 7, P.z + Math.sin(a) * 11, C.sp, dt); this.turnTo(Math.atan2(P.x - this.x, P.z - this.z), dt, 4);
      this.shootCd -= dt; if (this.shootCd <= 0) { this.shootCd = this.hp < this.maxHp * .5 ? 1.4 : 2.4; for (let i = -1; i <= 1; i++) { const ox = this.x + i * 1.2, oy = this.y + 2.6, oz = this.z, dd = Math.hypot(P.x - ox, P.y + 1 - oy, P.z - oz); G.shootFireball(ox, oy, oz, (P.x - ox) / dd * 13, (P.y + 1 - oy) / dd * 13, (P.z - oz) / dd * 13, this); } }
      if (this.hp < this.maxHp * .5) { this.hp = Math.min(this.maxHp, this.hp + dt * .5); }
    } else { this.dvx = this.dvz = 0; this.dvy = Math.sin(this.age) * .3; }
  },
};
Mob.prototype.goFly = function (tx, ty, tz, sp, dt) { const dx = tx - this.x, dz = tz - this.z, dyy = ty - this.y, dd = Math.hypot(dx, dyy, dz) || 1; this.dvx = dx / dd * sp; this.dvz = dz / dd * sp; this.dvy = dyy / dd * sp; if (Math.hypot(dx, dz) > .3) this.turnTo(Math.atan2(dx, dz), dt, 6); };
Mob.prototype.hands = function (on) { const R = this.roles; if (R && R.armA) { /* arms hold the item up */ } this.holding = on; };
Mob.prototype.absorb = function (bid) {
  const b = BLOCKS[bid]; this.absorbed = b.name; const ti = b.tx[2] !== undefined ? b.tx[2] : b.tx[0], cv = document.createElement('canvas'); cv.width = cv.height = 16; const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  g.drawImage(ATLAS_CV, (ti % AC) * 16, Math.floor(ti / AC) * 16, 16, 16, 0, 0, 16, 16); const tex = new THREE.CanvasTexture(cv); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  const core = this.parts.body; if (core) core.children.forEach(ch => { if (ch.material) { ch.material = new THREE.MeshLambertMaterial({ map: tex }); ch.material.userData.base = new THREE.Color(1, 1, 1); this.mats.push(ch.material); } });
  const n = b.name; this.slide = /ice/.test(n); this.heavy = !this.slide && (b.hard >= 1.5 && /pickaxe/.test(b.tool || '') || /iron|gold|diamond|netherite|obsidian|anvil/.test(n)); const bouncy = /wool|hay|slime|sponge|leaves/.test(n);
  this.hopV = bouncy ? 11 : this.heavy ? 4.5 : this.slide ? 6 : 7.5; this.hopS = bouncy ? 3.6 : this.heavy ? 1.8 : 3; this.hp = Math.min(this.maxHp * 1.5, this.hp + (this.heavy ? 14 : 4)); this.maxHp = Math.max(this.maxHp, this.hp);
  if (b.em) { for (const m of this.mats) if (m.map === tex) m.userData.glow = true; }
  G.rend.emit(this.x, this.y + .6, this.z, [.9, .9, .3], 12, 2, .1, .8); if (G.toast) G.toast('The Sulfur Cube absorbed ' + (b.label || n) + (this.slide ? ' — it slides!' : this.heavy ? ' — it is heavy!' : bouncy ? ' — it bounces!' : '') );
};
/* animation + scaling hooks inside Mob.update */
{
  let src = Mob.prototype.update.toString; // update() is patched textually in entities.js (see animMC hook)
}
/* ---------------- biome-driven spawning ---------------- */
const GENERIC_NIGHT = [['zombie', 4], ['skeleton', 3], ['creeper', 2.5], ['spider', 2], ['enderman', .4], ['witch', .15]];
const pickW = list => { let t = 0; for (const m of list) t += m[1]; if (t <= 0) return null; let q = Math.random() * t; for (const m of list) { q -= m[1]; if (q <= 0) return m[0]; } return list[0][0]; };
function spawnTick(dt) {
  const W = G.world, P = G.player; if (!P || P.dead) return; if (W.dim === 2) return spawnTickOld(dt);
  G.spawnT = (G.spawnT || 0) - dt; if (G.spawnT > 0 || G.guest) return; G.spawnT = 1.4;
  let hostile = 0, passive = 0, aquatic = 0; for (const m of G.mobs) { if (m.dead) continue; if (Math.hypot(m.x - P.x, m.z - P.z) < 80) { if (m.C.kind === 'hostile') hostile++; else if (m.C.swim) aquatic++; else passive++; } }
  const dim = W.dim, rr = () => 18 + Math.random() * 24;
  if (G.diff > 0 && hostile < 6 + G.diff * 4) for (let i = 0; i < 6; i++) {
    const a = Math.random() * 6.28, r = rr(), x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r); if (!W.isLoaded(x, z)) continue;
    const underground = dim === 0 && Math.random() < .5, sy = W.surfaceY(x, z); let y = dim === 0 && !underground ? sy : Math.floor(P.y) + randi(-10, 6), ok = false;
    for (let k = 0; k < 14; k++) { const bb = W.get(x, y - 1, z); if ((SOL[bb] || bb === WATER) && !W.get(x, y, z) || (bb === WATER && W.get(x, y, z) === WATER)) { ok = true; break; } y--; if (y < 3) break; }
    if (!ok) continue; const l = W.light(x, y, z), sky = l >> 4, bl = l & 15, eff = dim === 0 ? Math.max(bl, Math.round(sky * (.1 + .9 * G.dayF * (1 - G.rain * .5)))) : 0; if (eff > 7) continue;
    const bi = W.biomeAt(x, z), b = BI[bi] || BI[2], inWater = W.get(x, y, z) === WATER; let type = null;
    if (dim === 1) type = pickW(b.night.length ? b.night.concat([['zombified_piglin', 1]]) : [['zombified_piglin', 3], ['skeleton', 1]]);
    else if (inWater) type = pickW([['drowned', 4]].concat(b.mobs.filter(m => ['guardian'].includes(m[0])))); 
    else if (underground && y < sy - 4) { const cb = W.caveBiomeAt(x, y, z); const cbio = cb >= 0 ? BI[cb] : null; type = pickW((cbio && cbio.night.length ? cbio.night.concat([['zombie', 2], ['skeleton', 2], ['spider', 1.5], ['creeper', 1.5]]) : GENERIC_NIGHT.concat([['cave_spider', 1], ['silverfish', .8], ['bogged', .0]]))); if (cbio && cbio.key === 'sulfur_caves' && Math.random() < .6) type = 'sulfur_cube'; }
    else { type = pickW((b.night.length ? b.night.map(m => [m[0], m[1] * 1.4]) : []).concat(GENERIC_NIGHT.map(m => [m[0], m[1] * (b.dry || b.snow ? .7 : 1)]))); if (b.snow && type === 'skeleton' && Math.random() < .5) type = 'stray'; if (b.key.includes('swamp') && type === 'skeleton' && Math.random() < .5) type = 'bogged'; if (type === 'zombie' && Math.random() < .06) type = 'zombie_villager'; if (G.dayF < .4 && Math.random() < .07) type = 'phantom'; }
    if (!type || !MOBDEF[type]) continue; if (MOBDEF[type].fly && type === 'phantom') y += 14;
    spawnMob(type, x + .5, y, z + .5); break;
  }
  if (dim === 0 && G.dayF > .35 && passive < 14 && Math.random() < .5) {
    const a = Math.random() * 6.28, r = 24 + Math.random() * 20, x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r);
    if (W.isLoaded(x, z)) { const y = W.surfaceY(x, z), bi = W.biomeAt(x, z), b = BI[bi]; if (b && b.mobs.length) { const type = pickW(b.mobs.filter(m => !MOBDEF[m[0]] || !MOBDEF[m[0]].swim)); const gb = W.get(x, y - 1, z); if (type && MOBDEF[type] && !W.get(x, y, z) && GROUND_SET.has(gb) && Math.random() < .35 && !b.cave) spawnMob(type, x + .5, y, z + .5); } }
  }
  if (dim === 0 && aquatic < 8 && Math.random() < .4) { // water life near the player
    const a = Math.random() * 6.28, r = 10 + Math.random() * 24, x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r);
    if (W.isLoaded(x, z)) { const y = W.surfaceY(x, z) - 1; if (W.get(x, y, z) === WATER && W.get(x, y - 3, z) === WATER) { const b = BI[W.biomeAt(x, z)], list = b ? b.mobs.filter(m => MOBDEF[m[0]] && MOBDEF[m[0]].swim && m[1] > 0) : []; const type = pickW(list); if (type) spawnMob(type, x + .5, y - 1 - Math.random() * 3, z + .5); } }
    const cb = W.caveBiomeAt(Math.floor(P.x), Math.floor(P.y), Math.floor(P.z)); if (cb === BIOME.lush_caves && Math.random() < .3) { const x2 = Math.floor(P.x + rand(-14, 14)), z2 = Math.floor(P.z + rand(-14, 14)), y2 = Math.floor(P.y + rand(-4, 4)); if (W.get(x2, y2, z2) === WATER) spawnMob(Math.random() < .5 ? 'axolotl' : 'glow_squid', x2 + .5, y2, z2 + .5); }
  }
  if (dim === 0 && G.dayF < .45 && Math.random() < .2) { /* bats in dark caves */ const x = Math.floor(P.x + rand(-12, 12)), z = Math.floor(P.z + rand(-12, 12)), y = Math.floor(P.y + rand(-3, 4)); if (P.y < W.surfaceY(Math.floor(P.x), Math.floor(P.z)) - 6 && !W.get(x, y, z) && !W.get(x, y + 1, z) && W.isLoaded(x, z) && G.mobs.filter(m => m.type === 'bat').length < 6) spawnMob('bat', x + .5, y, z + .5); }
}
/* ---------------- biome HUD: toast, ambient particles, atmosphere ---------------- */
const AMBIENT = { cherry_grove: [[1, .72, .86], 1.1, .22], dappled_forest: [[.9, .5, .15], 1.0, .2], mushroom_fields: [[.7, .4, .9], -.2, .1], pale_garden: [[.85, .88, .85], -.1, .2], dark_forest: [[.5, .6, .4], .1, .05], soul_sand_valley: [[.6, .8, .9], -.3, .14], basalt_deltas: [[.5, .5, .55], .5, .2], crimson_forest: [[.9, .2, .25], -.2, .12], warped_forest: [[.2, .8, .75], -.2, .12], nether_wastes: [[1, .5, .2], -.4, .06], sulfur_caves: [[.95, .9, .2], -.15, .14], lush_caves: [[.5, 1, .4], -.1, .08], swamp: [[.5, .6, .3], -.1, .06], mangrove_swamp: [[.5, .7, .3], -.1, .06], deep_dark: [[.15, .6, .65], -.1, .06], small_end_islands: [[.8, .5, 1], -.15, .1], end_highlands: [[.8, .5, 1], -.15, .1], jungle: [[.5, .9, .3], .5, .05] };
function biomeHud(W, P, R, dt) {
  const x = Math.floor(P.x), z = Math.floor(P.z), bi = W.biomeAt(x, z); let show = bi, cave = -1;
  if (W.dim === 0) { const sy = W.surfaceY(x, z); if (P.y < sy - 4) { cave = W.caveBiomeAt(x, Math.floor(P.y), z); if (cave >= 0) show = cave; } }
  G.biomeShow = show; G.biomeT = (G.biomeT || 0) - dt;
  if (show !== G.lastBi && G.biomeT <= 0 && BI[show]) { G.lastBi = show; G.biomeT = 5; if (G.toast) G.toast(BI[show].name); }
  if (cave < 0) biomeAtmos(R, bi, dt);
  G.ambT = (G.ambT || 0) - dt; const am = AMBIENT[BI[show] && BI[show].key];
  if (am && G.ambT <= 0 && !G.paused) { G.ambT = .12; for (let i = 0; i < 2; i++) G.rend.emit(P.x + rand(-9, 9), P.y + rand(-2, 7), P.z + rand(-9, 9), am[0], 1, .25, am[2], 3.2, am[1]); }
}
