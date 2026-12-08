'use strict';
/* =====================================================================
   MULTIPLAYER RELIABILITY (loaded after main.js; keeps the copy/paste invite workflow, no server)
   - block edit batching (fewer, larger data-channel messages) + host relay
   - heartbeat ping/pong with dead-peer detection, clean leave handling for guests
   - chunk requests retry 3x before falling back, world generation version shared in 'welcome'
   - host-authoritative mob replication (ghost mobs on guests) + guest -> host hit messages
   ===================================================================== */
{
  const net = G.net, _send = Net.prototype.send, _req = Net.prototype.requestChunk;
  net._bq = []; net._bt = null;
  Net.prototype.send = function (obj, except) {
    if (obj && obj.t === 'blk' && !except) {
      this._bq.push([obj.d, obj.x, obj.y, obj.z, obj.b, obj.m]);
      if (!this._bt) this._bt = setTimeout(() => { this._bt = null; const q = this._bq; this._bq = []; let i = 0; while (i < q.length) { const d = q[i][0], l = []; while (i < q.length && q[i][0] === d && l.length < 400) { const e = q[i++]; l.push([e[1], e[2], e[3], e[4], e[5]]); } _send.call(this, { t: 'blks', d, l }); } }, 35);
      return;
    }
    return _send.call(this, obj, except);
  };
  Net.prototype.requestChunk = function (dim, cx, cz) {
    const attempt = n => _req.call(this, dim, cx, cz).then(r => (r || n >= 2 || !this.active) ? r : attempt(n + 1));
    return attempt(0);
  };
  const base = net.onMsg;
  net.onMsg = (peer, m) => {
    peer.seen = performance.now();
    switch (m.t) {
      case 'ping': net.sendTo(peer, { t: 'pong', n: m.n }); return;
      case 'pong': return;
      case 'blks': { if (G.world && m.d === G.world.dim) for (const e of m.l) if (G.world.isLoaded(e[0], e[2])) G.world.set(e[0], e[1], e[2], e[3], e[4], true); if (net.isHost) net.send({ t: 'blks', d: m.d, l: m.l }, peer); return; }
      case 'mobs': if (G.guest) applyMobs(m); return;
      case 'mobhit': if (net.isHost) { const o = G.mobs.find(q => q.id === m.id && !q.dead); if (o) o.hurt(m.dmg, m.fx, m.fz, 'player', m.kb); } return;
    }
    return base(peer, m);
  };
  const _leave = net.onLeave;
  net.onLeave = peer => {
    _leave(peer);
    if (G.guest) { G.ui && G.ui.chat('Host connection lost — Save & Quit, then rejoin with a fresh invite code.'); if (G.toast) G.toast('Disconnected from host'); for (const m of G.mobs) if (m.net) { m.dead = true; m.group.parent && m.group.parent.remove(m.group); } }
    else for (const [id, r] of [...G.remote]) if (id === peer.id) { r.remove(); G.remote.delete(id); }
  };
  /* heartbeat: ping every 2s, drop peers that were silent for 15s */
  let pn = 0;
  setInterval(() => {
    const now = performance.now(); pn++;
    for (const p of net.peers.slice()) { if (!p.dc || p.dc.readyState !== 'open') continue; if (!p.seen) p.seen = now; if (now - p.seen > 15000) { try { p.dc.close(); } catch (e) { } continue; } net.sendTo(p, { t: 'ping', n: pn }); }
  }, 2000);
  /* ---- mob replication ---- */
  const ghosts = new Map();
  setInterval(() => {
    if (!net.isHost || !net.active || !G.world || !G.running || G.paused) return;
    const pts = [[G.player.x, G.player.z]]; for (const r of G.remote.values()) pts.push([r.x, r.z]); const l = [];
    for (const m of G.mobs) { if (m.dead || l.length >= 70) continue; let near = false; for (const p of pts) if (Math.abs(m.x - p[0]) < 64 && Math.abs(m.z - p[1]) < 64) { near = true; break; } if (near) l.push([m.id, m.type, +m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2), +m.yaw.toFixed(2), Math.round(m.hp), m.baby ? 1 : 0]); }
    net.send({ t: 'mobs', d: G.world.dim, l });
  }, 200);
  function applyMobs(m) {
    if (!G.world || m.d !== G.world.dim) return; const now = performance.now(), seen = new Set();
    for (const e of m.l) {
      seen.add(e[0]); let g = ghosts.get(e[0]);
      if (!g || g.dead) { g = spawnMob(e[1], e[2], e[3], e[4]); if (!g) continue; g.net = true; g.nid = e[0]; g.ai = function (dt) { const dx = this.tx - this.x, dz = this.tz - this.z, d = Math.hypot(dx, dz); if (d > 8 || Math.abs(this.ty - this.y) > 4) { this.x = this.tx; this.y = this.ty; this.z = this.tz; this.vy = 0; return; } if (d > .25) { const sp = Math.min(7, d * 3); this.dvx = dx / d * sp; this.dvz = dz / d * sp; this.turnTo(Math.atan2(dx, dz), dt); } else this.turnTo(this.tyaw, dt); }; ghosts.set(e[0], g); }
      g.tx = e[2]; g.ty = e[3]; g.tz = e[4]; g.tyaw = e[5]; g.hp = e[6]; g.baby = !!e[7]; g.seenAt = now;
    }
    for (const [id, g] of ghosts) if (!seen.has(id) && now - (g.seenAt || 0) > 1200) { g.dead = true; g.group && g.group.parent && g.group.parent.remove(g.group); ghosts.delete(id); }
  }
  const _hurt = Mob.prototype.hurt;
  Mob.prototype.hurt = function (dmg, fx, fz, src, kb) {
    if (this.net && G.guest) { net.send({ t: 'mobhit', id: this.nid, dmg, fx, fz, kb }); this.hurtT = .35; if (G.sfx) G.sfx('hit'); return false; }
    return _hurt.call(this, dmg, fx, fz, src, kb);
  };
  /* guests never simulate natural AI for mobs they do not own */
  const _upd = Mob.prototype.update;
  Mob.prototype.update = function (dt) { if (G.guest && !this.net) { this.dead = true; this.group && this.group.parent && this.group.parent.remove(this.group); return; } return _upd.call(this, dt); };
}
