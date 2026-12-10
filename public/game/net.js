'use strict';
/* =====================================================================
   MULTIPLAYER TRANSPORT — peer-to-peer WebRTC with automatic signaling (room codes).
   - Host:  startHosting() -> short room code. Guests:  joinRoom(code) -> everything else is automatic.
   - Signaling (offers / answers / trickle-ICE) goes through the game server's /api/mp mailbox
     (long-poll). Only connection setup uses the server: gameplay data flows peer-to-peer.
   - Two negotiated data channels per peer:  rel  = reliable + ordered (world edits, chat, chunk transfer),
                                             fast = unordered, maxRetransmits 0 (positions: stale packets are dropped).
   - STUN + TURN relay fallback (/api/mp/ice), ICE trickle, connect timeouts, auto-reconnect for guests,
     duplicate-peer protection, full cleanup of abandoned connections.
   - The old copy/paste invite workflow is still available (createInvite / acceptAnswer / join).
   ===================================================================== */
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++)u[i] = b.charCodeAt(i); return u; };
const NET_BASE = (() => { try { return String(window.VOXEL_SIGNAL || localStorage.getItem('voxelSignal') || '').replace(/\/$/, ''); } catch (e) { return ''; } })();
const fmtCode = c => (c || '').replace(/^(.{3})(.{3})$/, '$1-$2');
const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const netSleep = ms => new Promise(r => setTimeout(r, ms));
const GUEST_RETRY = [500, 1500, 3000, 5000, 8000, 12000, 15000, 15000];

class Net {
  constructor() {
    this.peers = []; this.isHost = false; this.isGuest = false; this.name = 'Steve';
    this.id = (() => { try { let v = sessionStorage.getItem('vx_pid'); if (!v || !/^[a-z0-9]{3,24}$/.test(v)) { v = (Math.random().toString(36) + '00000000').slice(2, 10); sessionStorage.setItem('vx_pid', v); } return v; } catch (e) { return (Math.random().toString(36) + '00000000').slice(2, 10); } })();
    this.req = new Map(); this.rid = 1;
    this.cfg = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }] };
    this.onMsg = null; this.onJoin = null; this.onLeave = null; this.onBinary = null; this.onState = null; this.onChannelOpen = null;
    this.posT = 0; this.pending = null;
    this.state = 'idle'; this.stateMsg = ''; this.room = null; this.role = null; this.relay = false; this.rtt = 0;
    this.stats = { tx: 0, rx: 0, txMsgs: 0, rxMsgs: 0 };
    this.sigRun = 0; this._ctl = null; this._sigQ = Promise.resolve(); this.attempt = 0; this.closing = false; this._iceAt = 0; this.rejoining = false; this.lastError = null;
  }
  get active() { return this.peers.some(p => p.dc && p.dc.readyState === 'open'); }
  get openPeers() { return this.peers.filter(p => p.dc && p.dc.readyState === 'open'); }
  setState(s, msg, extra) { if (this.state === s && this.stateMsg === (msg || '')) return; this.state = s; this.stateMsg = msg || ''; if (this.onState) try { this.onState(s, this.stateMsg, extra || {}); } catch (e) { console.error(e); } }

  /* ---------- server API ---------- */
  async api(method, path, body, signal) {
    const r = await fetch(NET_BASE + path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, signal, cache: 'no-store' });
    let j = null; try { j = await r.json(); } catch (e) { }
    if (!r.ok) { const err = new Error((j && j.error) || ('http ' + r.status)); err.status = r.status; err.data = j; throw err; }
    return j;
  }
  async loadIce() {
    if (this._iceAt && Date.now() - this._iceAt < 600000) return; this._iceAt = Date.now();
    try { const j = await this.api('GET', '/api/mp/ice'); if (j && j.iceServers && j.iceServers.length) this.cfg = { iceServers: j.iceServers, iceCandidatePoolSize: 2 }; } catch (e) { /* STUN-only default */ }
  }
  sig(peerOrNull, kind, payload) {
    const room = this.room; if (!room) return Promise.resolve();
    const body = this.isHost ? { code: room.code, from: 'host', to: peerOrNull.sigId, kind, payload: JSON.stringify(payload), token: room.token } : { code: room.code, from: this.id, to: 'host', kind, payload: JSON.stringify(payload) };
    return this._sigQ = this._sigQ.then(() => this.api('POST', '/api/mp/signal', body)).catch(e => { if (e && (e.status === 404 || e.status === 410)) this.roomGone(); });
  }

  /* ---------- hosting ---------- */
  async startHosting(worldName) {
    if (this.isGuest) throw new Error('You are a guest in someone else\'s world');
    if (this.isHost && this.room && this.state !== 'failed') return this.room;
    this.closing = false; this.role = 'host'; this.isHost = true; this.setState('creating', 'Opening your world to friends…');
    try {
      await this.loadIce(); let saved = null; try { saved = JSON.parse(sessionStorage.getItem('vx_room') || 'null'); } catch (e) { }
      const r = await this.api('POST', '/api/mp/rooms', { hostName: this.name, worldName: worldName || 'World', code: saved && saved.code, token: saved && saved.token });
      this.room = { code: r.code, token: r.token }; try { sessionStorage.setItem('vx_room', JSON.stringify(this.room)); } catch (e) { }
    } catch (e) {
      this.isHost = false; this.role = null; this.setState('failed', 'Could not reach the matchmaking server. Check your internet connection and try again.', { canRetry: true, retry: () => this.startHosting(worldName) }); throw e;
    }
    this.setState('hosting', 'Room open — waiting for friends to join', { code: this.room.code });
    const run = ++this.sigRun; this.poll(run); return this.room;
  }
  hostAccept(gid, name, n) {
    const old = this.peers.find(p => p.sigId === gid); if (old) this.dropPeer(old, 'replaced', true); // refresh / reconnect: never keep duplicates
    if (this.openPeers.length >= 7) { this.sig({ sigId: gid }, 'bye', { reason: 'full' }); return; }
    const peer = this.makePeer(gid), pc = peer.pc; peer.name = name || 'Player'; peer.n = n; this.peers.push(peer);
    peer.timer = setTimeout(() => { if (!peer.open) this.dropPeer(peer, 'timeout'); }, 30000);
    pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => this.sig(peer, 'offer', { n, sdp: pc.localDescription })).catch(e => { console.warn('offer failed', e); this.dropPeer(peer, 'offer-failed'); });
  }

  /* ---------- joining ---------- */
  async joinRoom(code) {
    code = cleanCode(code); this.closing = false; this.lastError = null;
    if (code.length < 6) { this.fail('bad-code', 'That room code looks too short. Codes have 6 letters/numbers, like K7Q-D4M.'); return false; }
    this.teardown(); this.role = 'guest'; this.isGuest = true; this.room = { code }; this.rejoining = false;
    this.setState('searching', 'Looking for room ' + fmtCode(code) + '…');
    let info; try { info = await this.api('GET', '/api/mp/rooms?code=' + code); } catch (e) {
      if (e.status === 404) return this.fail('not-found', 'No world found with code ' + fmtCode(code) + '. Check the code with your friend.');
      return this.fail('server', 'Could not reach the matchmaking server. Check your internet connection.');
    }
    if (info.closed || !info.online) return this.fail('offline', (info.hostName || 'The host') + ' is not online right now. Ask them to open the world, then retry.');
    this.hostInfo = info; await this.loadIce();
    try { await this.connectGuest(); return true; } catch (e) { if (this.state !== 'failed') this.fail('timeout', e.message); return false; }
  }
  fail(kind, msg) {
    this.lastError = kind; const code = this.room && this.room.code, wasGuest = this.role === 'guest'; // (role is reset below for pre-game failures)
    this.teardown(true); if (!(typeof G !== 'undefined' && G.running && G.guest)) { this.isGuest = false; this.role = null; } this.setState('failed', msg, { canRetry: true, kind, retry: wasGuest && code ? () => this.joinRoom(code) : null }); return false;
  }
  /* one connection attempt as guest; resolves when the data channel is open */
  connectGuest() {
    return new Promise((resolve, reject) => {
      const run = ++this.sigRun, n = ++this.attempt; this.closing = false;
      for (const p of this.peers.slice()) this.dropPeer(p, 'superseded', true);
      this.setState(this.rejoining ? 'reconnecting' : 'connecting', this.rejoining ? this.stateMsg : 'Found ' + ((this.hostInfo && this.hostInfo.hostName) || 'host') + '\'s world — connecting…');
      const peer = this.makePeer('host'); peer.n = n; this.peers = [peer]; this.guestPeer = peer; peer.settle = { resolve, reject };
      peer.timer = setTimeout(() => { if (!peer.open) { this.dropPeer(peer, 'timeout', true); reject(new Error('The connection timed out. The host may be behind a strict firewall — try again, or ask them to restart hosting.')); } }, 28000);
      this.poll(run); this.sig(null, 'join', { n, name: this.name });
    });
  }
  async guestLost(why) {
    if (this.closing || this.role !== 'guest' || this.rejoining) return; this.rejoining = true; const code = this.room && this.room.code; let closed = false;
    for (let i = 0; i < GUEST_RETRY.length && !this.closing; i++) {
      this.setState('reconnecting', 'Connection lost — reconnecting… (' + (i + 1) + '/' + GUEST_RETRY.length + ')');
      await netSleep(GUEST_RETRY[i]); if (this.closing || this.role !== 'guest') break;
      try {
        const info = await this.api('GET', '/api/mp/rooms?code=' + code); if (info.closed) { closed = true; break; } this.hostInfo = info;
        if (!info.online) continue; await this.connectGuest(); this.rejoining = false; return;
      } catch (e) { if (e.status === 404) { closed = true; break; } }
    }
    this.rejoining = false; if (!this.closing && closed) { this.fail('closed', 'The host closed this world. You can return to the title screen.'); if (this.onLost) this.onLost(); } else if (!this.closing) { this.fail('lost', 'Lost the connection to the host and could not get it back. Press Retry, or return to the title screen.'); if (this.onLost) this.onLost(); }
  }
  roomGone() { if (this.isGuest && !this.rejoining && this.state !== 'connected') this.fail('not-found', 'That room no longer exists.'); else if (this.isHost) this.setState('failed', 'The room expired. Re-open it from the Multiplayer menu.', { canRetry: true, retry: () => { this.room = null; this.isHost = false; try { sessionStorage.removeItem('vx_room'); } catch (e) { } return this.startHosting(this.hostWorldName); } }); }

  /* ---------- signaling loop ---------- */
  async poll(run) {
    let backoff = 0;
    while (run === this.sigRun && this.room) {
      try {
        const ctl = this._ctl = new AbortController(), host = this.isHost;
        const j = await this.api('GET', '/api/mp/signal?code=' + this.room.code + '&id=' + (host ? 'host&token=' + this.room.token : this.id) + '&wait=' + (host ? 15000 : 7000), null, ctl.signal);
        backoff = 0; this.sigOk = true;
        for (const m of j.msgs) { try { this.onSignal(m); } catch (e) { console.warn('signal', e); } }
        if (j.closed) { this.roomGone(); return; }
        if (!host && this.guestPeer && this.guestPeer.open) return; // connected: no more polling needed
      } catch (e) {
        if (run !== this.sigRun || e.name === 'AbortError') return;
        if (e.status === 404 || e.status === 410) { this.roomGone(); return; }
        this.sigOk = false; backoff = Math.min(5000, (backoff || 400) * 2); await netSleep(backoff);
      }
    }
  }
  onSignal(m) {
    let p; try { p = JSON.parse(m.payload || '{}'); } catch (e) { return; }
    if (this.isHost) {
      if (m.kind === 'join') return this.hostAccept(m.from, String(p.name || 'Player').slice(0, 16), p.n);
      const peer = this.peers.find(q => q.sigId === m.from); if (!peer || (p.n !== undefined && peer.n !== p.n)) return;
      if (m.kind === 'answer') return this.applyRemote(peer, p.sdp);
      if (m.kind === 'ice') return this.addIce(peer, p.c);
      if (m.kind === 'bye') return this.dropPeer(peer, 'bye');
    } else {
      const peer = this.guestPeer; if (!peer || peer.dead) return;
      if (m.kind === 'bye') { if (p.reason === 'full') return this.fail('full', 'That world is full.'); return; }
      if (p.n !== undefined && p.n !== peer.n) return; // stale message from an older attempt
      if (m.kind === 'offer') { const pc = peer.pc; this.applyRemote(peer, p.sdp).then(() => pc.createAnswer()).then(a => pc.setLocalDescription(a)).then(() => this.sig(null, 'answer', { n: peer.n, sdp: pc.localDescription })).catch(e => { console.warn('answer failed', e); this.dropPeer(peer, 'answer-failed'); }); }
      else if (m.kind === 'ice') this.addIce(peer, p.c);
    }
  }
  async applyRemote(peer, sdp) {
    await peer.pc.setRemoteDescription(sdp); peer.remoteSet = true; const q = peer.pendIce; peer.pendIce = [];
    for (const c of q) { try { await peer.pc.addIceCandidate(c); } catch (e) { /* a failed candidate is not fatal */ } }
  }
  addIce(peer, c) { if (!c) return; if (!peer.remoteSet) { peer.pendIce.push(c); return; } peer.pc.addIceCandidate(c).catch(() => { }); }

  /* ---------- peers ---------- */
  makePeer(sigId) {
    const pc = new RTCPeerConnection(this.cfg);
    const peer = { pc, dc: null, fc: null, id: sigId === 'host' ? null : sigId, sigId, name: '?', seen: performance.now(), born: performance.now(), rtt: 0, open: false, dead: false, pendIce: [], remoteSet: false, bulk: [], asm: new Map(), lastSeq: {}, tx: 0, rx: 0, n: 0 };
    peer.dc = pc.createDataChannel('rel', { negotiated: true, id: 0, ordered: true });
    peer.fc = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    peer.dc.binaryType = peer.fc.binaryType = 'arraybuffer';
    this.setup(peer);
    pc.onicecandidate = e => { if (e.candidate && !peer.dead) this.sig(peer, 'ice', { n: peer.n, c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.oniceconnectionstatechange = () => this.onIce(peer);
    return peer;
  }
  onIce(peer) {
    if (peer.dead) return; const s = peer.pc.iceConnectionState;
    if (s === 'connected' || s === 'completed') { if (peer.disc) { clearTimeout(peer.disc); peer.disc = null; if (this.isGuest && this.state === 'reconnecting' && !this.rejoining) this.setState('connected', 'Connected'); } if (!peer.routed) { peer.routed = true; this.detectRoute(peer); } }
    else if (s === 'disconnected') { if (!peer.disc) { if (this.isGuest && peer.open && !this.rejoining) this.setState('reconnecting', 'Connection unstable — trying to recover…'); peer.disc = setTimeout(() => this.dropPeer(peer, 'ice-lost'), 7000); } }
    else if (s === 'failed') this.dropPeer(peer, 'ice-failed');
  }
  async detectRoute(peer) {
    try {
      const st = await peer.pc.getStats(); let sel = null; st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) sel = st.get(r.selectedCandidatePairId); });
      if (!sel) st.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') sel = r; });
      if (sel) { const rc = st.get(sel.remoteCandidateId), lc = st.get(sel.localCandidateId); peer.relay = !!((rc && rc.candidateType === 'relay') || (lc && lc.candidateType === 'relay')); this.relay = this.peers.some(p => p.relay); }
    } catch (e) { }
  }
  setup(peer) {
    const dc = peer.dc;
    dc.onopen = () => {
      if (peer.dead) return; peer.open = true; peer.seen = performance.now(); if (peer.timer) { clearTimeout(peer.timer); peer.timer = null; }
      if (this.isGuest) { this.sendTo(peer, { t: 'hello', id: this.id, name: this.name, v: 2, rejoin: !!this.rejoining }); this.setState('connected', 'Connected to ' + ((this.hostInfo && this.hostInfo.hostName) || 'host')); if (peer.settle) { peer.settle.resolve(); peer.settle = null; } }
      else this.setState('hosting', this.openPeers.length + ' friend' + (this.openPeers.length === 1 ? '' : 's') + ' connected', { code: this.room && this.room.code });
      if (this.onChannelOpen) this.onChannelOpen(peer);
    };
    dc.onmessage = e => this.recv(peer, e.data);
    dc.onclose = () => this.dropPeer(peer, 'closed');
    dc.onerror = () => { };
    dc.bufferedAmountLowThreshold = 262144; dc.onbufferedamountlow = () => this.pumpBulk(peer);
    if (peer.fc) { peer.fc.onmessage = e => this.recv(peer, e.data); peer.fc.onerror = () => { }; }
  }
  recv(peer, data) {
    const n = typeof data === 'string' ? data.length : data.byteLength; this.stats.rx += n; this.stats.rxMsgs++; peer.rx += n; peer.seen = performance.now();
    if (typeof data === 'string') { let m; try { m = JSON.parse(data); } catch (x) { return; } if (this.onMsg) { try { this.onMsg(peer, m); } catch (e) { console.error('net msg', m && m.t, e); } } }
    else if (this.onBinary) { try { this.onBinary(peer, new Uint8Array(data)); } catch (e) { console.error('net bin', e); } }
  }
  /* idempotent: safe to call from every close/failure path (prevents duplicate leave events and leaked connections) */
  dropPeer(peer, why, silent) {
    if (peer.dead) return; peer.dead = true; const wasOpen = peer.open;
    for (const k of ['timer', 'disc']) if (peer[k]) { clearTimeout(peer[k]); peer[k] = null; }
    for (const ch of [peer.dc, peer.fc]) if (ch) { ch.onopen = ch.onmessage = ch.onclose = ch.onerror = ch.onbufferedamountlow = null; try { ch.close(); } catch (e) { } }
    if (peer.pc) { peer.pc.onicecandidate = peer.pc.oniceconnectionstatechange = null; try { peer.pc.close(); } catch (e) { } }
    peer.bulk.length = 0; peer.asm.clear(); this.peers = this.peers.filter(p => p !== peer);
    if (peer.settle) { peer.settle.reject(new Error('Connection closed (' + why + ')')); peer.settle = null; }
    if (this.isGuest && this.guestPeer === peer) this.guestPeer = null;
    if (wasOpen && !silent && this.onLeave) { try { this.onLeave(peer, why); } catch (e) { console.error(e); } }
    if (this.isHost) { if (wasOpen) this.setState('hosting', this.openPeers.length ? this.openPeers.length + ' friend' + (this.openPeers.length === 1 ? '' : 's') + ' connected' : 'Room open — waiting for friends to join', { code: this.room && this.room.code }); }
    else if (this.isGuest && wasOpen && !silent && !this.closing) this.guestLost(why);
  }
  teardown(keepState) {
    this.closing = true; this.sigRun++; if (this._ctl) { try { this._ctl.abort(); } catch (e) { } this._ctl = null; }
    for (const p of this.peers.slice()) { try { if (p.open) this.sendTo(p, { t: 'leave' }); } catch (e) { } this.dropPeer(p, 'closed', true); }
    this.peers = []; this.guestPeer = null; this.pending = null; this.req.clear();
  }

  /* ---------- sending ---------- */
  _out(ch, s, peer) { try { ch.send(s); } catch (e) { return false; } const n = typeof s === 'string' ? s.length : s.byteLength; this.stats.tx += n; this.stats.txMsgs++; if (peer) peer.tx += n; return true; }
  sendTo(peer, obj) { if (peer.dc && peer.dc.readyState === 'open') this._out(peer.dc, JSON.stringify(obj), peer); }
  send(obj, except) { const s = JSON.stringify(obj); for (const p of this.peers) if (p !== except && p.dc && p.dc.readyState === 'open') this._out(p.dc, s, p); }
  /* unreliable / unordered lane for high-frequency state (positions). Falls back to the reliable lane. Drops when congested. */
  sendFast(obj, except) {
    const s = JSON.stringify(obj);
    for (const p of this.peers) {
      if (p === except) continue; const f = p.fc && p.fc.readyState === 'open' ? p.fc : null;
      if (f) { if (f.bufferedAmount < 65536) this._out(f, s, p); } else if (p.dc && p.dc.readyState === 'open') this._out(p.dc, s, p);
    }
  }
  sendBulk(peer, rid, u8) {
    const FR = 15000, total = Math.max(1, Math.ceil(u8.length / FR));
    for (let i = 0; i < total; i++) { const part = u8.subarray(i * FR, (i + 1) * FR), b = new Uint8Array(9 + part.length), dv = new DataView(b.buffer); dv.setUint8(0, 1); dv.setUint32(1, rid); dv.setUint16(5, i); dv.setUint16(7, total); b.set(part, 9); peer.bulk.push(b); }
    this.pumpBulk(peer);
  }
  pumpBulk(peer) { const dc = peer.dc; while (peer.bulk.length && dc && dc.readyState === 'open' && dc.bufferedAmount < 524288) this._out(dc, peer.bulk.shift(), peer); }
  requestChunk(dim, cx, cz, have) {
    return new Promise(res => {
      const rid = this.rid++, to = setTimeout(() => { if (this.req.delete(rid)) res(null); }, 9000);
      this.req.set(rid, d => { clearTimeout(to); res(d); });
      const hp = this.guestPeer || this.peers[0]; if (!hp || !hp.dc || hp.dc.readyState !== 'open') { clearTimeout(to); this.req.delete(rid); return res(null); }
      this.sendTo(hp, { t: 'creq', rid, d: dim, cx, cz, have });
    });
  }
  /* legacy JSON chunk codec (kept for compatibility); binary codec lives in net_ext.js */
  encodeChunk(d) { if (!d) return null; return { b: b64(new Uint8Array(d.blocks.buffer, d.blocks.byteOffset, d.blocks.byteLength)), m: b64(d.meta), t: d.tiles }; }
  decodeChunk(o) { if (!o) return null; if (o.blocks instanceof Uint16Array) return o; const bb = unb64(o.b); return { blocks: new Uint16Array(bb.buffer, 0, bb.length / 2), meta: unb64(o.m), tiles: o.t || [] }; }
  close() {
    const wasHost = this.isHost, room = this.room; this.teardown();
    if (wasHost && room) { try { fetch(NET_BASE + '/api/mp/rooms?code=' + room.code + '&token=' + room.token, { method: 'DELETE', keepalive: true }); } catch (e) { } try { sessionStorage.removeItem('vx_room'); } catch (e) { } }
    this.isHost = this.isGuest = false; this.role = null; this.room = null; this.rejoining = false; this.relay = false; this.rtt = 0; this.setState('idle', '');
  }

  /* ---------- legacy copy/paste signaling (no server needed) ---------- */
  waitIce(pc) { return new Promise(res => { if (pc.iceGatheringState === 'complete') return res(); const f = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', f); res(); } }; pc.addEventListener('icegatheringstatechange', f); setTimeout(res, 5000); }); }
  async createInvite() {
    const pc = new RTCPeerConnection(this.cfg), dc = pc.createDataChannel('g'), peer = { pc, dc, fc: null, id: null, name: '?', bulk: [], asm: new Map(), lastSeq: {}, tx: 0, rx: 0, dead: false }; this.setup(peer); this.peers.push(peer); this.pending = peer; this.isHost = true; this.role = 'host';
    await pc.setLocalDescription(await pc.createOffer()); await this.waitIce(pc); return btoa(JSON.stringify(pc.localDescription));
  }
  async acceptAnswer(code) { if (!this.pending) throw new Error('Generate an invite first'); await this.pending.pc.setRemoteDescription(JSON.parse(atob(code.trim()))); }
  async join(code) {
    const pc = new RTCPeerConnection(this.cfg), peer = { pc, dc: null, fc: null, id: null, name: 'host', bulk: [], asm: new Map(), lastSeq: {}, tx: 0, rx: 0, dead: false }; pc.ondatachannel = e => { peer.dc = e.channel; this.setup(peer); }; this.peers = [peer]; this.guestPeer = peer; this.isGuest = true; this.role = 'guest';
    await pc.setRemoteDescription(JSON.parse(atob(code.trim()))); await pc.setLocalDescription(await pc.createAnswer()); await this.waitIce(pc); return btoa(JSON.stringify(pc.localDescription));
  }
}
