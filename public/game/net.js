'use strict';
/* =====================================================================
   MULTIPLAYER — peer-to-peer WebRTC data channels with copy/paste signalling (no server).
   Host is authoritative for the world: guests request chunks (saved edits) from the host,
   then all block edits, player positions, chat and time are synchronised live.
   ===================================================================== */
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++)u[i] = b.charCodeAt(i); return u; };
class Net {
  constructor() { this.peers = []; this.isHost = false; this.isGuest = false; this.name = 'Steve'; this.id = Math.random().toString(36).slice(2, 8); this.req = new Map(); this.rid = 1; this.cfg = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] }; this.onMsg = null; this.onJoin = null; this.onLeave = null; this.posT = 0; this.pending = null; }
  get active() { return this.peers.some(p => p.dc && p.dc.readyState === 'open'); }
  waitIce(pc) { return new Promise(res => { if (pc.iceGatheringState === 'complete') return res(); const f = () => { if (pc.iceGatheringState === 'complete') { pc.removeEventListener('icegatheringstatechange', f); res(); } }; pc.addEventListener('icegatheringstatechange', f); setTimeout(res, 5000); }); }
  async createInvite() {
    const pc = new RTCPeerConnection(this.cfg), dc = pc.createDataChannel('g'), peer = { pc, dc, id: null, name: '?' }; this.setup(peer); this.peers.push(peer); this.pending = peer; this.isHost = true;
    await pc.setLocalDescription(await pc.createOffer()); await this.waitIce(pc); return btoa(JSON.stringify(pc.localDescription));
  }
  async acceptAnswer(code) { if (!this.pending) throw new Error('Generate an invite first'); await this.pending.pc.setRemoteDescription(JSON.parse(atob(code.trim()))); }
  async join(code) {
    const pc = new RTCPeerConnection(this.cfg), peer = { pc, dc: null, id: null, name: 'host' }; pc.ondatachannel = e => { peer.dc = e.channel; this.setup(peer); }; this.peers = [peer]; this.isGuest = true;
    await pc.setRemoteDescription(JSON.parse(atob(code.trim()))); await pc.setLocalDescription(await pc.createAnswer()); await this.waitIce(pc); return btoa(JSON.stringify(pc.localDescription));
  }
  setup(peer) {
    const dc = peer.dc; dc.onopen = () => { if (this.isGuest) this.sendTo(peer, { t: 'hello', id: this.id, name: this.name }); };
    dc.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (this.onMsg) this.onMsg(peer, m); };
    dc.onclose = () => { if (this.onLeave) this.onLeave(peer); this.peers = this.peers.filter(p => p !== peer); };
  }
  sendTo(peer, obj) { if (peer.dc && peer.dc.readyState === 'open') peer.dc.send(JSON.stringify(obj)); }
  send(obj, except) { const s = JSON.stringify(obj); for (const p of this.peers) if (p !== except && p.dc && p.dc.readyState === 'open') p.dc.send(s); }
  requestChunk(dim, cx, cz) {
    return new Promise(res => { const rid = this.rid++; this.req.set(rid, res); this.send({ t: 'creq', rid, d: dim, cx, cz }); setTimeout(() => { if (this.req.has(rid)) { this.req.delete(rid); res(null); } }, 6000); });
  }
  encodeChunk(d) { if (!d) return null; return { b: b64(new Uint8Array(d.blocks.buffer, d.blocks.byteOffset, d.blocks.byteLength)), m: b64(d.meta), t: d.tiles }; }
  decodeChunk(o) { if (!o) return null; const bb = unb64(o.b); return { blocks: new Uint16Array(bb.buffer, 0, bb.length / 2), meta: unb64(o.m), tiles: o.t || [] }; }
  close() { for (const p of this.peers) { try { p.dc && p.dc.close(); p.pc.close(); } catch (e) { } } this.peers = []; this.isHost = this.isGuest = false; this.pending = null; }
}
