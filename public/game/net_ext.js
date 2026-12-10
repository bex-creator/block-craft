'use strict';
/* =====================================================================
   MULTIPLAYER PROTOCOL (loaded after main.js)
   - Position sync on the unreliable lane: 20 Hz, delta-gated, sequence-numbered, snapshot-interpolated on receive
   - World edits: client-side prediction, batched, host-ordered (global edit counter `hs`) and echoed to every
     peer so concurrent edits converge on the host's order; per-chunk revisions avoid re-sending unchanged chunks
   - Chunk sync: host serves only chunks that differ from seed terrain, deflate-compressed, fragmented over the
     reliable lane with back-pressure; guests buffer edits that arrive while a chunk is still loading
   - Heartbeat + RTT, dead-peer detection, resync after reconnect, host-authoritative mob replication (delta)
   ===================================================================== */
{
  const net = G.net, base = net.onMsg, now = () => performance.now();
  net.chunkHs = new Map(); net.snap = new Map(); net.pendEdits = new Map(); net.hs = 0; net.eq = []; net.et = null; net.cs = 0; net.session = Math.random().toString(36).slice(2, 8);
  const ck = (d, cx, cz) => d + '|' + cx + ',' + cz, SNAP_MAX = 48;

  /* ---------- binary chunk codec (compressed) ---------- */
  const zip = async (u8, mode) => { const S = mode ? CompressionStream : DecompressionStream; const s = new S('deflate-raw'), w = s.writable.getWriter(); w.write(u8); w.close(); return new Uint8Array(await new Response(s.readable).arrayBuffer()); };
  const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
  net.packChunk = async d => {
    const tj = new TextEncoder().encode(JSON.stringify(d.tiles || [])), bl = new Uint8Array(d.blocks.buffer, d.blocks.byteOffset, d.blocks.byteLength);
    const raw = new Uint8Array(4 + tj.length + bl.length + d.meta.length); new DataView(raw.buffer).setUint32(0, tj.length); raw.set(tj, 4); raw.set(bl, 4 + tj.length); raw.set(d.meta, 4 + tj.length + bl.length);
    let body = raw, flag = 0; if (canZip) { try { body = await zip(raw, true); flag = 1; } catch (e) { body = raw; } }
    const out = new Uint8Array(body.length + 1); out[0] = flag; out.set(body, 1); return out;
  };
  net.unpackChunk = async u8 => {
    let raw = u8.subarray(1); if (u8[0] === 1) raw = await zip(raw, false);
    const tl = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(0), tiles = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + tl)));
    const n = CH * CH * WH, o = 4 + tl, blocks = new Uint16Array(raw.slice(o, o + n * 2).buffer), meta = raw.slice(o + n * 2, o + n * 3);
    return { blocks, meta, tiles };
  };

  /* ---------- guest: chunk fetching with revisions, snapshots & retries ---------- */
  net.fetchChunk = async function (dim, cx, cz) {
    const key = ck(dim, cx, cz);
    for (let attempt = 0; attempt < 3; attempt++) {
      const snap = this.snap.get(key), r = await this.requestChunk(dim, cx, cz, snap ? snap.hs : undefined);
      if (r === null) { if (!this.active) { await new Promise(res => setTimeout(res, 600)); if (!this.active) break; } continue; }
      if (r.same && snap) { this.snap.delete(key); this.chunkHs.set(key, snap.hs); return snap.data; }
      this.snap.delete(key); this.chunkHs.set(key, r.hs | 0);
      if (r.none || !r.bin) return null;
      try { return await this.unpackChunk(r.bin); } catch (e) { console.warn('bad chunk payload', e); }
    }
    return null;
  };
  /* guest: remember what we know about a chunk when it unloads so re-entering it costs one tiny message */
  const _unl = World.prototype.unloadChunk;
  World.prototype.unloadChunk = function (c) {
    if (G.guest && this.noSave) {
      const key = ck(this.dim, c.cx, c.cz);
      if (net.chunkHs.has(key) && c.ready) { net.snap.delete(key); net.snap.set(key, { hs: net.chunkHs.get(key), data: { blocks: c.blocks, meta: c.meta, tiles: Array.from(c.tiles.entries()) } }); if (net.snap.size > SNAP_MAX) net.snap.delete(net.snap.keys().next().value); }
      net.chunkHs.delete(key);
    }
    return _unl.call(this, c);
  };
  const _gen = World.prototype.genChunk;
  World.prototype.genChunk = function (e) {
    _gen.call(this, e);
    if (G.guest && this.noSave) { const key = ck(this.dim, e.cx, e.cz), q = net.pendEdits.get(key); if (q) { net.pendEdits.delete(key); for (const ed of q) applyEdit(this.dim, ed); } }
  };
  World.prototype.replaceChunk = function (c, d) {
    c.blocks.set(d.blocks); c.meta.set(d.meta); c.tiles.clear(); for (const [k, v] of (d.tiles || [])) c.tiles.set(k, v);
    c.top = 0; for (let i = c.blocks.length - 1; i >= 0; i--) if (c.blocks[i]) { c.top = i >> 8; break; }
    c.lightDirty = true; c.dirty = true; c.mseq = (c.mseq | 0) + 1;
    for (let dx = -1; dx <= 1; dx++)for (let dz = -1; dz <= 1; dz++) { const n = this.chunks.get((c.cx + dx) + ',' + (c.cz + dz)); if (n && n.ready) n.dirty = true; }
  };
  net.resync = async function () {
    const W = G.world; if (!W || !G.guest) return; let n = 0;
    for (const c of [...W.chunks.values()]) {
      if (!c.ready || !this.active) continue; const key = ck(W.dim, c.cx, c.cz), have = this.chunkHs.get(key);
      const r = await this.requestChunk(W.dim, c.cx, c.cz, have); if (!r) continue; this.chunkHs.set(key, r.hs | 0);
      if (r.same) continue; if (r.none) { if (c.em) { /* host has no edits here: drop our copy and regenerate from the seed */ this.chunkHs.delete(key); W.unloadChunk(c); } continue; }
      try { W.replaceChunk(c, await this.unpackChunk(r.bin)); n++; } catch (e) { }
    }
    if (n) G.ui && G.ui.chat('World re-synchronised (' + n + ' chunks updated)');
  };

  /* ---------- host: serve chunks (queued, compressed, back-pressured) ---------- */
  async function serveChunk(peer, m) {
    const W = G.world, key = ck(m.d, m.cx, m.cz), hs = net.chunkHs.get(key) | 0;
    if (!W || W.dim !== m.d) { net.sendTo(peer, { t: 'cres', rid: m.rid, none: true, hs }); return; }
    if (m.have !== undefined && m.have !== null && m.have === hs) { net.sendTo(peer, { t: 'cres', rid: m.rid, same: true, hs }); return; }
    let data = null; const c = W.chunk(m.cx, m.cz);
    if (c && c.ready && (c.em || c.mod)) data = W.serialize(c); else { try { data = await DB.getChunk(G.meta.id, m.d, m.cx, m.cz); } catch (e) { } }
    if (!data) { net.sendTo(peer, { t: 'cres', rid: m.rid, none: true, hs }); return; }
    const bin = await net.packChunk(data); if (peer.dead) return;
    net.sendTo(peer, { t: 'cres', rid: m.rid, hs, frames: Math.max(1, Math.ceil(bin.length / 15000)) }); net.sendBulk(peer, m.rid, bin);
  }
  function queueServe(peer, m) {
    peer.cq = peer.cq || []; peer.cqBusy = peer.cqBusy || 0; peer.cq.push(m);
    const run = () => { while (peer.cqBusy < 2 && peer.cq.length && !peer.dead) { const x = peer.cq.shift(); peer.cqBusy++; serveChunk(peer, x).catch(e => console.warn('serve', e)).finally(() => { peer.cqBusy--; run(); }); } };
    run();
  }
  net.onBinary = (peer, u8) => {
    if (u8[0] !== 1 || u8.length < 9) return; const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), rid = dv.getUint32(1), i = dv.getUint16(5), total = dv.getUint16(7);
    const a = peer.asm.get(rid); if (!a) return; a.parts[i] = u8.subarray(9); if (++a.got < total) return;
    peer.asm.delete(rid); let len = 0; for (const p of a.parts) len += p.length; const out = new Uint8Array(len); let o = 0; for (const p of a.parts) { out.set(p, o); o += p.length; }
    const f = net.req.get(rid); if (f) { net.req.delete(rid); f({ bin: out, hs: a.hs }); }
  };

  /* ---------- world edits: predicted locally, ordered by the host, echoed to all ---------- */
  function applyEdit(dim, e) { // e = [x,y,z,b,m,hs]
    const W = G.world; if (!W || W.dim !== dim) return;
    if (W.isLoaded(e[0], e[2])) { W.set(e[0], e[1], e[2], e[3], e[4], true); if (e[5]) { const key = ck(dim, e[0] >> 4, e[2] >> 4); if ((net.chunkHs.get(key) | 0) < e[5] || net.chunkHs.has(key)) net.chunkHs.set(key, Math.max(net.chunkHs.get(key) | 0, e[5])); } }
    else if (G.guest) { const key = ck(dim, e[0] >> 4, e[2] >> 4), cx = e[0] >> 4, cz = e[2] >> 4; if (W.pending.has(cx + ',' + cz)) { let q = net.pendEdits.get(key); if (!q) net.pendEdits.set(key, q = []); if (q.length < 4000) q.push(e); } }
  }
  function flushEdits() {
    net.et = null; const q = net.eq; net.eq = []; if (!q.length || !net.active) return; let i = 0;
    while (i < q.length) {
      const d = q[i][0], l = []; while (i < q.length && q[i][0] === d && l.length < 300) { const e = q[i++]; l.push([e[1], e[2], e[3], e[4], e[5]]); }
      if (net.isHost) { const out = l.map(e => { const hs = ++net.hs; net.chunkHs.set(ck(d, e[0] >> 4, e[2] >> 4), hs); return [e[0], e[1], e[2], e[3], e[4], hs]; }); net.send({ t: 'blks', d, l: out }); }
      else net.send({ t: 'blks', d, l, cs: ++net.cs });
    }
  }
  G.netBlock = (x, y, z, b, m) => { if (!net.active) return; net.eq.push([G.world.dim, x, y, z, b, m]); if (!net.et) net.et = setTimeout(flushEdits, 30); };

  /* ---------- remote players: snapshot interpolation ---------- */
  RemotePlayer.prototype.update = function (dt) {
    const s = this.snaps, t = now() - 110; let x = this.x, y = this.y, z = this.z, yaw = this.yaw;
    if (s && s.length) {
      while (s.length > 2 && s[1].t <= t) s.shift();
      const a = s[0], b = s[1];
      if (b && t >= a.t) { const k = Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)); x = a.x + (b.x - a.x) * k; y = a.y + (b.y - a.y) * k; z = a.z + (b.z - a.z) * k; yaw = a.yaw + angDiff(a.yaw, b.yaw) * k; }
      else if (b) { x = a.x; y = a.y; z = a.z; yaw = a.yaw; }
      else { const k = Math.min(1, dt * 12); x += (a.x - x) * k; y += (a.y - y) * k; z += (a.z - z) * k; yaw += angDiff(yaw, a.yaw) * k; } // single/last snapshot: ease, never overshoot
      if (Math.hypot(x - this.x, z - this.z) > 24) { this.x = x; this.y = y; this.z = z; }
    }
    const sp = Math.hypot(x - this.x, z - this.z) / Math.max(dt, .001); this.x = x; this.y = y; this.z = z; this.yaw = yaw;
    this.phase += sp * dt * 2.5; const a = Math.sin(this.phase) * Math.min(1, sp / 3) * .8;
    this.parts.legL.rotation.x = a; this.parts.legR.rotation.x = -a; this.parts.armL.rotation.x = -a; this.parts.armR.rotation.x = a;
    this.group.position.set(this.x, this.y, this.z); this.group.rotation.y = this.yaw; this.group.visible = this.dim === G.world.dim;
  };
  function remote(id, name) { let r = G.remote.get(id); if (!r) { r = new RemotePlayer(id, name || 'Player'); r.snaps = []; r.ls = -1; r.ss = ''; r.first = true; G.remote.set(id, r); } return r; }

  /* ---------- message handling ---------- */
  net.onMsg = (peer, m) => {
    switch (m.t) {
      case 'ping': net.sendTo(peer, { t: 'pong', n: m.n, ts: m.ts }); return;
      case 'pong': { if (m.ts) { const r = now() - m.ts; peer.rtt = peer.rtt ? peer.rtt * .7 + r * .3 : r; let s = 0, c = 0; for (const p of net.peers) if (p.rtt) { s += p.rtt; c++; } net.rtt = c ? s / c : 0; } return; }
      case 'leave': net.dropPeer(peer, 'left'); return;
      case 'pos': {
        const id = m.id || peer.id; if (!id || id === net.id) return; const r = remote(id, m.n);
        if (m.ss !== r.ss) { r.ss = m.ss; r.ls = -1; } if (m.s <= r.ls) return; r.ls = m.s; // stale / reordered packets never overwrite newer ones
        if (m.n && m.n !== r.name) { r.name = m.n; }
        r.dim = m.dim; r.snaps.push({ t: now(), x: m.x, y: m.y, z: m.z, yaw: m.yaw }); if (r.snaps.length > 10) r.snaps.shift();
        if (r.first) { r.first = false; r.x = m.x; r.y = m.y; r.z = m.z; r.yaw = m.yaw; }
        if (net.isHost) net.sendFast(m, peer); return;
      }
      case 'pst': { const id = m.id || peer.id, r = remote(id, m.n); r.state = { held: m.h, hp: m.hp, hunger: m.hu, sel: m.sel, mode: m.mode }; if (net.isHost) net.send(m, peer); return; }
      case 'blks': {
        if (net.isHost) { // host: validate, apply, assign order, echo to EVERYONE (including the sender => reconciliation)
          const d = m.d, out = []; for (const e of m.l) { if (!Array.isArray(e) || e.length < 5) continue; if (G.world && G.world.dim === d && G.world.isLoaded(e[0], e[2])) G.world.set(e[0], e[1], e[2], e[3], e[4], true); const hs = ++net.hs; net.chunkHs.set(ck(d, e[0] >> 4, e[2] >> 4), hs); out.push([e[0], e[1], e[2], e[3], e[4], hs]); }
          if (out.length) net.send({ t: 'blks', d, l: out });
        } else for (const e of m.l) applyEdit(m.d, e);
        return;
      }
      case 'creq': if (net.isHost) queueServe(peer, m); return;
      case 'cres': {
        if (m.frames) { peer.asm.set(m.rid, { parts: [], got: 0, hs: m.hs }); return; }
        const f = net.req.get(m.rid); if (f) { net.req.delete(m.rid); f({ same: !!m.same, none: !!m.none, hs: m.hs }); } return;
      }
      case 'welcome': if (G.running && G.guest && G.world) { G.dayTime = m.time; G.ui.chat('Reconnected to ' + m.hostName + '\'s world'); if (G.toast) G.toast('Reconnected'); net.resync(); return; } break;
      case 'hello': if (net.isHost) { const old = net.peers.find(p => p !== peer && p.id === m.id); if (old) net.dropPeer(old, 'replaced', true); } break;
      case 'mobs': if (G.guest) applyMobs(m); return;
      case 'mobhit': if (net.isHost) { const o = G.mobs.find(q => q.id === m.id && !q.dead); if (o) o.hurt(m.dmg, m.fx, m.fz, 'player', m.kb); } return;
      case 'blk': if (net.isHost && m.d === (G.world && G.world.dim)) { const hs = ++net.hs; net.chunkHs.set(ck(m.d, m.x >> 4, m.z >> 4), hs); } break;
    }
    return base(peer, m);
  };
  const _leave = net.onLeave;
  net.onLeave = peer => {
    if (peer.id && G.remote.has(peer.id)) { const r = G.remote.get(peer.id); r.remove(); G.remote.delete(peer.id); }
    if (G.guest) { G.ui && G.ui.chat('Connection to the host was lost…'); for (const m of G.mobs) if (m.net) { m.dead = true; m.group.parent && m.group.parent.remove(m.group); } ghosts.clear(); }
    else if (_leave) _leave(peer);
  };

  /* ---------- per-frame network tick (called from the main loop) ---------- */
  let seq = 0, lastX = 1e9, lastY = 0, lastZ = 0, lastYaw = 0, lastSend = 0, lastName = 0, lastPst = '', timeT = 0;
  G.netTick = dt => {
    if (!net.active) return; const P = G.player, W = G.world, t = now();
    if (t - lastSend >= 50) {
      const mv = Math.abs(P.x - lastX) + Math.abs(P.y - lastY) + Math.abs(P.z - lastZ) > .02 || Math.abs(P.yaw - lastYaw) > .01;
      if (mv || t - lastSend > 1000) {
        lastSend = t; lastX = P.x; lastY = P.y; lastZ = P.z; lastYaw = P.yaw; const o = { t: 'pos', id: net.id, s: ++seq, ss: net.session, x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), yaw: +P.yaw.toFixed(2), dim: W.dim };
        if (t - lastName > 2000) { o.n = net.name; lastName = t; } net.sendFast(o);
      }
    }
    const held = P.inv && P.inv[P.sel], ps = (held ? held.id : 0) + '|' + Math.round(P.hp) + '|' + Math.round(P.hunger || 0) + '|' + P.sel;
    if (ps !== lastPst && t - (net._pstT || 0) > 400) { lastPst = ps; net._pstT = t; net.send({ t: 'pst', id: net.id, n: net.name, h: held ? held.id : 0, hp: Math.round(P.hp), hu: Math.round(P.hunger || 0), sel: P.sel, mode: P.mode }); }
    if (net.isHost) { timeT += dt; if (timeT > 5) { timeT = 0; net.send({ t: 'time', time: G.dayTime, rain: G.rainTarget }); } }
  };

  /* ---------- heartbeat: RTT + dead-peer detection ---------- */
  let pn = 0;
  setInterval(() => {
    const t = now(); pn++;
    for (const p of net.peers.slice()) {
      if (!p.dc || p.dc.readyState !== 'open' || p.dead) continue; if (!p.seen) p.seen = t;
      if (t - p.seen > 15000) { net.dropPeer(p, 'timeout'); continue; }
      net.sendTo(p, { t: 'ping', n: pn, ts: t });
    }
  }, 2000);
  window.addEventListener('pagehide', () => { if (net.isHost || net.isGuest) net.close(); });

  /* ---------- mob replication (delta) ---------- */
  const ghosts = new Map(), sentMobs = new Map(); let tick = 0;
  setInterval(() => {
    if (!net.isHost || !net.active || !G.world || !G.running || G.paused) return; tick++;
    const pts = [[G.player.x, G.player.z]]; for (const r of G.remote.values()) pts.push([r.x, r.z]); const l = [], full = tick % 12 === 0, seen = new Set();
    for (const m of G.mobs) {
      if (m.dead || l.length >= 90) continue; let near = false; for (const p of pts) if (Math.abs(m.x - p[0]) < 64 && Math.abs(m.z - p[1]) < 64) { near = true; break; } if (!near) continue; seen.add(m.id);
      const e = [m.id, m.type, +m.x.toFixed(2), +m.y.toFixed(2), +m.z.toFixed(2), +m.yaw.toFixed(2), Math.round(m.hp), m.baby ? 1 : 0], sig = e.slice(2).join(','), prev = sentMobs.get(m.id);
      if (full || prev !== sig) { sentMobs.set(m.id, sig); l.push(e); }
    }
    for (const id of sentMobs.keys()) if (!seen.has(id)) sentMobs.delete(id);
    if (l.length || full) net.send({ t: 'mobs', d: G.world.dim, l, full });
  }, 200);
  function applyMobs(m) {
    if (!G.world || m.d !== G.world.dim) return; const t = now();
    for (const e of m.l) {
      let g = ghosts.get(e[0]);
      if (!g || g.dead) { g = spawnMob(e[1], e[2], e[3], e[4]); if (!g) continue; g.net = true; g.nid = e[0]; g.ai = function (dt) { const dx = this.tx - this.x, dz = this.tz - this.z, d = Math.hypot(dx, dz); if (d > 8 || Math.abs(this.ty - this.y) > 4) { this.x = this.tx; this.y = this.ty; this.z = this.tz; this.vy = 0; return; } if (d > .25) { const sp = Math.min(7, d * 3); this.dvx = dx / d * sp; this.dvz = dz / d * sp; this.turnTo(Math.atan2(dx, dz), dt); } else this.turnTo(this.tyaw, dt); }; ghosts.set(e[0], g); }
      g.tx = e[2]; g.ty = e[3]; g.tz = e[4]; g.tyaw = e[5]; g.hp = e[6]; g.baby = !!e[7]; g.seenAt = t;
    }
    if (m.full) { const ids = new Set(m.l.map(e => e[0])); for (const [id, g] of ghosts) if (!ids.has(id) && t - (g.seenAt || 0) > 1500) { g.dead = true; g.group && g.group.parent && g.group.parent.remove(g.group); ghosts.delete(id); } }
  }
  const _hurt = Mob.prototype.hurt;
  Mob.prototype.hurt = function (dmg, fx, fz, src, kb) {
    if (this.net && G.guest) { net.send({ t: 'mobhit', id: this.nid, dmg, fx, fz, kb }); this.hurtT = .35; if (G.sfx) G.sfx('hit'); return false; }
    return _hurt.call(this, dmg, fx, fz, src, kb);
  };
  const _upd = Mob.prototype.update;
  Mob.prototype.update = function (dt) { if (G.guest && !this.net) { this.dead = true; this.group && this.group.parent && this.group.parent.remove(this.group); return; } return _upd.call(this, dt); };
}
