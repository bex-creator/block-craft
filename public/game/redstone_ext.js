'use strict';
/* =====================================================================
   REDSTONE EXTENSION (loaded after redstone.js + content_ext.js)
   - OBSERVER: emits a 2-tick pulse from its back when the block it faces changes
   - quiet-circuit throttling: when nothing changed for 6 ticks and no timers are pending the
     (expensive) component scan runs every 3rd tick instead of every tick
   - stuck pulse bits from older saves are cleared when a chunk is scanned
   ===================================================================== */
{
  const R = Redstone.prototype, _emit = R.emit, _onChange = R.onChange, _step = R.step, _scan = R.scan;
  RSB[ID.observer] = 1;
  R.onChange = function (x, y, z, old, id) {
    _onChange.call(this, x, y, z, old, id); this.q = 0; if (old === id) return;
    const w = this.w; if (!this.obs) this.obs = new Map();
    for (let d = 0; d < 6; d++) {
      const ox = x + DIRS[d][0], oy = y + DIRS[d][1], oz = z + DIRS[d][2]; if (w.get(ox, oy, oz) !== ID.observer) continue;
      const m = w.getMeta(ox, oy, oz); if ((m & 7) !== OPP[d] || (m & 8)) continue; this.obs.set(ox + ',' + oy + ',' + oz, [ox, oy, oz, this.tickN + 2]); w.setMeta(ox, oy, oz, m | 8, false);
    }
  };
  R.emit = function (x, y, z, tx, ty, tz) {
    const w = this.w; if (w.get(x, y, z) === ID.observer) { const m = w.getMeta(x, y, z); if (!(m & 8)) return 0; const f = m & 7; return (x - DIRS[f][0] === tx && y - DIRS[f][1] === ty && z - DIRS[f][2] === tz) ? 15 : 0; }
    return _emit.call(this, x, y, z, tx, ty, tz);
  };
  R.scan = function (c) {
    _scan.call(this, c); const x0 = c.cx * 16, z0 = c.cz * 16;
    for (const p of this.comps.values()) if (p[0] >= x0 && p[0] < x0 + 16 && p[2] >= z0 && p[2] < z0 + 16 && this.w.get(p[0], p[1], p[2]) === ID.observer) { const m = this.w.getMeta(p[0], p[1], p[2]); if (m & 8) this.w.setMeta(p[0], p[1], p[2], m & ~8, false); }
  };
  R.step = function (px, pz) {
    this.q = (this.q || 0) + 1; const obs = this.obs;
    if (obs && obs.size) { for (const [k, o] of obs) if (this.tickN >= o[3]) { obs.delete(k); const m = this.w.getMeta(o[0], o[1], o[2]); if (this.w.get(o[0], o[1], o[2]) === ID.observer && (m & 8)) this.w.setMeta(o[0], o[1], o[2], m & ~8, false); } }
    let busy = this.q < 6 || this.rep.size > 0 || (obs && obs.size > 0);
    if (!busy && this.btn.size) for (const v of this.btn.values()) if (v > this.tickN) { busy = true; break; }
    if (!busy && this.q % 3) { this.tickN++; return; }
    return _step.call(this, px, pz);
  };
}
