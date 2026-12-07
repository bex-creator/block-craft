'use strict';
/* =====================================================================
   REDSTONE ENGINE — tick based (10 Hz). Sources, dust, torches, repeaters,
   comparators, pistons (moving blocks), lamps, doors, TNT, dispensers.
   ===================================================================== */
const RSB = new Uint8Array(2048); for (let i = 1; i < NB; i++) if (BLOCKS[i].rs) RSB[i] = 1;
class Redstone {
  constructor(w) { this.w = w; this.comps = new Map(); this.acc = 0; this.lv = new Map(); this.rep = new Map(); this.btn = new Map(); this.tickN = 0; this.pistonCool = new Map(); }
  scan(c) {
    const B = c.blocks, x0 = c.cx * 16, z0 = c.cz * 16, top = Math.min(WH - 1, c.top + 1);
    for (let y = 0; y <= top; y++)for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) if (RSB[B[(y << 8) | (z << 4) | x]]) this.comps.set((x0 + x) + ',' + y + ',' + (z0 + z), [x0 + x, y, z0 + z]);
  }
  unscan(c) { const x0 = c.cx * 16, z0 = c.cz * 16; for (const [k, p] of this.comps) if (p[0] >= x0 && p[0] < x0 + 16 && p[2] >= z0 && p[2] < z0 + 16) this.comps.delete(k); }
  onChange(x, y, z, old, id) { const k = x + ',' + y + ',' + z; if (RSB[id]) this.comps.set(k, [x, y, z]); else this.comps.delete(k); }
  press(x, y, z, ticks) { this.btn.set(x + ',' + y + ',' + z, this.tickN + ticks); }
  emit(x, y, z, tx, ty, tz) {
    const w = this.w, id = w.get(x, y, z); if (!id) return 0; const b = BLOCKS[id]; if (!b.rs) return 0; const m = w.getMeta(x, y, z);
    switch (b.rs) {
      case 'lever': case 'button': return m & 8 ? 15 : 0;
      case 'plate': return m & 1 ? 15 : 0; case 'source': return 15;
      case 'rtorch': { if (id !== ID.redstone_torch) return 0; const f = TORCHDIR[m & 7]; if (x + DIRS[f][0] === tx && y + DIRS[f][1] === ty && z + DIRS[f][2] === tz) return 0; return 15; }
      case 'repeater': case 'comparator': { if (!(m & 16)) return 0; const f = HD[m & 3]; return (x + DIRS[f][0] === tx && y + DIRS[f][1] === ty && z + DIRS[f][2] === tz) ? 15 : 0; }
    }
    return 0;
  }
  powered(x, y, z, skip = -1) {
    for (let d = 0; d < 6; d++) {
      if (d === skip) continue; const nx = x + DIRS[d][0], ny = y + DIRS[d][1], nz = z + DIRS[d][2];
      if (this.emit(nx, ny, nz, x, y, z) > 0) return true; if ((this.lv.get(nx + ',' + ny + ',' + nz) || 0) > 0) return true;
    }
    return false;
  }
  tick(dt, px, pz) { this.acc += dt; if (this.acc > .5) this.acc = .5; if (this.acc < .1) return; this.acc -= .1; this.step(px, pz); }
  dustNeighbors(x, y, z) {
    const w = this.w, out = [], D = ID.redstone_dust;
    for (let k = 0; k < 4; k++) {
      const dx = k === 0 ? 1 : k === 1 ? -1 : 0, dz = k === 2 ? 1 : k === 3 ? -1 : 0;
      if (w.get(x + dx, y, z + dz) === D) out.push([x + dx, y, z + dz]);
      if (!OPQ[w.get(x, y + 1, z)] && w.get(x + dx, y + 1, z + dz) === D) out.push([x + dx, y + 1, z + dz]);
      if (!OPQ[w.get(x + dx, y, z + dz)] && w.get(x + dx, y - 1, z + dz) === D) out.push([x + dx, y - 1, z + dz]);
    }
    return out;
  }
  step(px, pz) {
    const w = this.w; this.tickN++; const list = [];
    for (const p of this.comps.values()) if ((p[0] - px) ** 2 + (p[2] - pz) ** 2 < 3600 && w.isLoaded(p[0], p[2])) list.push(p);
    if (!list.length) return;
    const dust = [];
    for (const p of list) {
      const [x, y, z] = p, id = w.get(x, y, z), b = BLOCKS[id]; if (!b) continue; const m = w.getMeta(x, y, z);
      if (b.rs === 'button' && (m & 8) && this.tickN >= (this.btn.get(x + ',' + y + ',' + z) || 0)) w.setMeta(x, y, z, m & ~8, true);
      else if (b.rs === 'plate') { const on = G.entityOnPlate ? G.entityOnPlate(x, y, z, b.name === 'wood_pressure_plate') : false; if (!!(m & 1) !== on) { w.setMeta(x, y, z, on ? m | 1 : m & ~1, true); if (G.sfx) G.sfx('click'); } }
      else if (b.rs === 'dust') dust.push(p);
    }
    const lv = this.lv = new Map(), q = [];
    for (const p of dust) { let l = 0; for (let d = 0; d < 6; d++)l = Math.max(l, this.emit(p[0] + DIRS[d][0], p[1] + DIRS[d][1], p[2] + DIRS[d][2], p[0], p[1], p[2])); if (l > 0) { lv.set(p[0] + ',' + p[1] + ',' + p[2], l); q.push(p); } }
    for (let h = 0; h < q.length; h++) {
      const p = q[h], l = lv.get(p[0] + ',' + p[1] + ',' + p[2]); if (l <= 1) continue;
      for (const n of this.dustNeighbors(p[0], p[1], p[2])) { const k = n[0] + ',' + n[1] + ',' + n[2]; if ((lv.get(k) || 0) < l - 1) { lv.set(k, l - 1); q.push(n); } }
    }
    for (const p of dust) { const l = lv.get(p[0] + ',' + p[1] + ',' + p[2]) || 0; if (w.getMeta(p[0], p[1], p[2]) !== l) w.setMeta(p[0], p[1], p[2], l, false); }
    for (const p of list) {
      const [x, y, z] = p, id = w.get(x, y, z), b = BLOCKS[id]; if (!b || !b.rs) continue; const m = w.getMeta(x, y, z);
      switch (b.rs) {
        case 'rtorch': { const f = TORCHDIR[m & 7], sp = w.get(x + DIRS[f][0], y + DIRS[f][1], z + DIRS[f][2]); const pw = this.powered(x + DIRS[f][0], y + DIRS[f][1], z + DIRS[f][2], OPP[f]); const lit = !pw; if (lit !== (id === ID.redstone_torch)) w.set(x, y, z, lit ? ID.redstone_torch : ID.redstone_torch_off, m, true, true); break; }
        case 'lamp': { const pw = this.powered(x, y, z); if (pw !== (id === ID.redstone_lamp_on)) w.set(x, y, z, pw ? ID.redstone_lamp_on : ID.redstone_lamp, 0, false, true); break; }
        case 'repeater': {
          const f = HD[m & 3], bx = x - DIRS[f][0], bz = z - DIRS[f][2], inp = this.emit(bx, y, bz, x, y, z) > 0 || (this.lv.get(bx + ',' + y + ',' + bz) || 0) > 0 || (BLOCKS[w.get(bx, y, bz)] && BLOCKS[w.get(bx, y, bz)].op && this.powered(bx, y, bz, f));
          const k = x + ',' + y + ',' + z, on = !!(m & 16);
          if (this.rep.has(k)) { const r = this.rep.get(k); r.t--; if (r.t <= 0) { this.rep.delete(k); const nm = inp ? m | 16 : m & ~16; if (nm !== m) w.setMeta(x, y, z, nm, true); } }
          else if (inp !== on) this.rep.set(k, { t: ((m >> 2) & 3) + 1 });
          break;
        }
        case 'comparator': {
          const f = HD[m & 3], bx = x - DIRS[f][0], bz = z - DIRS[f][2], t = w.tile(bx, y, bz); let on;
          if (t && t.items) on = t.items.some(s => s); else on = this.emit(bx, y, bz, x, y, z) > 0 || (this.lv.get(bx + ',' + y + ',' + bz) || 0) > 0;
          if (on !== !!(m & 16)) w.setMeta(x, y, z, on ? m | 16 : m & ~16, true); break;
        }
        case 'piston': {
          const f = m & 7, ext = !!(m & 8), pw = this.powered(x, y, z, f); if (pw && !ext && !(this.pistonCool.get(x + ',' + y + ',' + z) > this.tickN)) { if (this.extend(x, y, z, f, b.sticky, m)) this.pistonCool.set(x + ',' + y + ',' + z, this.tickN + 3); }
          else if (!pw && ext && !(this.pistonCool.get(x + ',' + y + ',' + z) > this.tickN)) { this.retract(x, y, z, f, b.sticky, m); this.pistonCool.set(x + ',' + y + ',' + z, this.tickN + 3); } break;
        }
        case 'dispenser': case 'dropper': { const pw = this.powered(x, y, z); if (pw && !(m & 8)) { w.setMeta(x, y, z, m | 8, false); w.fireDispenser(x, y, z); } else if (!pw && (m & 8)) w.setMeta(x, y, z, m & ~8, false); break; }
        case undefined: break;
      }
      if (b.name === 'tnt') { if (this.powered(x, y, z)) { w.set(x, y, z, 0); if (w.onTNT) w.onTNT(x, y, z); } }
      if (b.ironDoor && !(m & 8)) {
        const pw = this.powered(x, y, z) || this.powered(x, y + 1, z), open = !!(m & 4);
        if (pw !== open) { w.setMeta(x, y, z, pw ? m | 4 : m & ~4, false); const um = w.getMeta(x, y + 1, z); w.setMeta(x, y + 1, z, pw ? um | 4 : um & ~4, false); if (G.sfx) G.sfx('door'); }
      }
    }
  }
  pushable(x, y, z) {
    const w = this.w, id = w.get(x, y, z), b = BLOCKS[id]; if (!b || b.hard < 0 || b.liquid || w.tile(x, y, z) || b.rs === 'head' || b.shape === 'door' || b.shape === 'portal') return false;
    if (b.rs === 'piston' && (w.getMeta(x, y, z) & 8)) return false; return true;
  }
  extend(x, y, z, f, sticky, m) {
    const w = this.w, d = DIRS[f]; let n = 0;
    for (; n < 13; n++) { const id = w.get(x + d[0] * (n + 1), y + d[1] * (n + 1), z + d[2] * (n + 1)); if (id === 0 || w.canReplace(id)) break; if (!this.pushable(x + d[0] * (n + 1), y + d[1] * (n + 1), z + d[2] * (n + 1))) return false; }
    if (n >= 13) return false;
    for (let i = n; i >= 1; i--) { const sx = x + d[0] * i, sy = y + d[1] * i, sz = z + d[2] * i, id = w.get(sx, sy, sz), mm = w.getMeta(sx, sy, sz); w.set(sx + d[0], sy + d[1], sz + d[2], id, mm); w.set(sx, sy, sz, 0, 0); }
    w.set(x + d[0], y + d[1], z + d[2], ID.piston_head, f | (sticky ? 8 : 0)); w.setMeta(x, y, z, m | 8, false); if (G.sfx) G.sfx('piston'); return true;
  }
  retract(x, y, z, f, sticky, m) {
    const w = this.w, d = DIRS[f], hx = x + d[0], hy = y + d[1], hz = z + d[2];
    if (w.get(hx, hy, hz) === ID.piston_head) w.set(hx, hy, hz, 0, 0);
    if (sticky && this.pushable(hx + d[0], hy + d[1], hz + d[2]) && w.get(hx + d[0], hy + d[1], hz + d[2]) !== 0) { const id = w.get(hx + d[0], hy + d[1], hz + d[2]), mm = w.getMeta(hx + d[0], hy + d[1], hz + d[2]); w.set(hx + d[0], hy + d[1], hz + d[2], 0, 0); w.set(hx, hy, hz, id, mm); }
    w.setMeta(x, y, z, m & ~8, false); if (G.sfx) G.sfx('piston');
  }
}
