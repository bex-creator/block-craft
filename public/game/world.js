'use strict';
/* =====================================================================
   WORLD: chunks, terrain generation (3 dimensions), lighting, meshing, fluids, ticks
   ===================================================================== */

function makeTile(t) {
  const arr = n => new Array(n).fill(null);
  switch (t) {
    case 'chest': return { type: t, items: arr(27) };
    case 'hopper': return { type: t, items: arr(5), cd: 0 };
    case 'dispenser': case 'dropper': return { type: t, items: arr(9) };
    case 'furnace': case 'blast_furnace': case 'smoker': return { type: t, items: arr(3), burn: 0, burnMax: 0, cook: 0 };
    case 'brewing': return { type: t, items: arr(5), brew: 0 };
    case 'spawner': return { type: t, mob: 'zombie', t: 0 };
    case 'sign': return { type: t, text: '' };
  }
  return { type: t, items: [] };
}
class Chunk {
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz; const n = CH * CH * WH;
    this.blocks = new Uint16Array(n); this.meta = new Uint8Array(n); this.light = new Uint8Array(n);
    this.hm = new Int16Array(256); this.wt = new Uint8Array(256); this.biome = new Uint8Array(256); this.tiles = new Map();
    this.top = 0; this.ready = false; this.dirty = false; this.lightDirty = false; this.urgent = false; this.mod = false; this.meshes = null; this.spawns = [];
  }
}
/* ---------- mesher ---------- */
const FD = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: .78 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: .78 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: .5 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: .9 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: .9 },
];
function uvOf(d, x, y, z) { switch (d) { case 0: return [1 - z, y]; case 1: return [z, y]; case 2: return [x, 1 - z]; case 3: return [x, z]; case 4: return [x, y]; default: return [1 - x, y]; } }
const QP = new Float32Array(12), QU = new Float32Array(8), QL = new Uint8Array(16), AOF = [.42, .62, .82, 1], E3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const TUVC = [];
function tuv(i) { return TUVC[i] || (TUVC[i] = tileUV(i)); }
class Bucket {
  /* growable typed-array vertex buffer (no per-vertex JS array pushes -> far less GC) */
  constructor() { this.cap = 2048; this.p = new Float32Array(this.cap * 3); this.u = new Float32Array(this.cap * 2); this.l = new Uint8Array(this.cap * 4); this.i = new Uint32Array(this.cap * 3 / 2); this.n = 0; this.ni = 0; }
  reset() { this.n = 0; this.ni = 0; }
  grow() {
    const cap = this.cap * 2, p = new Float32Array(cap * 3), u = new Float32Array(cap * 2), l = new Uint8Array(cap * 4), i = new Uint32Array(cap * 3 / 2);
    p.set(this.p); u.set(this.u); l.set(this.l); i.set(this.i); this.p = p; this.u = u; this.l = l; this.i = i; this.cap = cap;
  }
  quad(flip) {
    if (this.n + 4 > this.cap) this.grow();
    const n = this.n, i = this.i; let k = this.ni;
    this.p.set(QP, n * 3); this.u.set(QU, n * 2); this.l.set(QL, n * 4);
    if (flip) { i[k] = n + 1; i[k + 1] = n + 2; i[k + 2] = n + 3; i[k + 3] = n + 1; i[k + 4] = n + 3; i[k + 5] = n; } else { i[k] = n; i[k + 1] = n + 1; i[k + 2] = n + 2; i[k + 3] = n; i[k + 4] = n + 2; i[k + 5] = n + 3; }
    this.ni += 6; this.n += 4;
  }
  /* exact-size copies of the used part (the working buffers are reused for the next chunk) */
  pack() {
    if (!this.n) return null; const n = this.n, p = this.p.slice(0, n * 3);
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let k = 0; k < p.length; k += 3) { const x = p[k], y = p[k + 1], z = p[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return { n, p, u: this.u.slice(0, n * 2), l: this.l.slice(0, n * 4), i: n > 65535 ? this.i.slice(0, this.ni) : new Uint16Array(this.i.subarray(0, this.ni)), bb: [x0, y0, z0, x1, y1, z1] };
  }
  geom() { return Bucket.toGeom(this.pack()); }
  static toGeom(o) {
    if (!o) return null; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(o.p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(o.u, 2));
    g.setAttribute('aLight', new THREE.BufferAttribute(o.l, 4, true)); g.setIndex(new THREE.BufferAttribute(o.i, 1));
    const bb = o.bb, box = new THREE.Box3(new THREE.Vector3(bb[0], bb[1], bb[2]), new THREE.Vector3(bb[3], bb[4], bb[5]));
    g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return g;
  }
}
class Mesher {
  constructor(w) { this.w = w; const n = 18 * 18 * WH; this.pb = new Uint16Array(n); this.pm = new Uint8Array(n); this.pl = new Uint8Array(n); this.sb = new Bucket(); this.tb = new Bucket(); this.wb = new Bucket(); }
  /* copy the chunk + its 8 neighbours' border cells into padded 18x18 arrays; returns the highest row to mesh */
  gather(c, pb, pm, pl) {
    const w = this.w; pb.fill(0); pm.fill(0); pl.fill(0xF0);
    let H = c.top; const nbs = [];
    for (let dz = -1; dz <= 1; dz++)for (let dx = -1; dx <= 1; dx++) { const n = (dx === 0 && dz === 0) ? c : w.chunks.get((c.cx + dx) + ',' + (c.cz + dz)); if (!n || !n.ready) continue; if (n.top > H) H = n.top; nbs.push([n, dx, dz]); }
    H = Math.min(WH - 1, H + 1);
    for (const [n, dx, dz] of nbs) {
      const x0 = dx < 0 ? 15 : 0, x1 = dx === 0 ? 15 : x0, z0 = dz < 0 ? 15 : 0, z1 = dz === 0 ? 15 : z0;
      for (let z = z0; z <= z1; z++)for (let x = x0; x <= x1; x++) {
        const pi = (z + dz * 16 + 1) * 18 + (x + dx * 16 + 1);
        for (let y = 0; y <= H; y++) { const ci = (y << 8) | (z << 4) | x, q = y * 324 + pi; pb[q] = n.blocks[ci]; pm[q] = n.meta[ci]; pl[q] = n.light[ci]; }
      }
    }
    return H;
  }
  build(c) {
    const H = this.gather(c, this.pb, this.pm, this.pl); this.mesh(c, this.pb, this.pm, this.pl, H);
    return { solid: this.sb.geom(), trans: this.tb.geom(), water: this.wb.geom() };
  }
  /* pure function of (padded arrays, biome/wt maps): runs identically on the main thread and inside the mesh worker */
  mesh(c, pb, pm, pl, H) {
    const BED = ID.bedrock; const gb = (x, y, z) => y < 0 ? BED : y >= WH ? 0 : pb[y * 324 + (z + 1) * 18 + x + 1];
    const gl = (x, y, z) => y < 0 ? 0 : y >= WH ? 0xF0 : pl[y * 324 + (z + 1) * 18 + x + 1];
    const solid = this.sb, trans = this.tb, water = this.wb; solid.reset(); trans.reset(); water.reset();
    const pickTex = (b, d, m) => {
      if (b.axis) { const top = (m === 0 && (d >> 1) === 1) || (m === 1 && (d >> 1) === 0) || (m === 2 && (d >> 1) === 2); return top ? b.tx[2] : b.tx[0]; }
      if (b.fm) { const fd = b.fm === 'h' ? HD[m & 3] : (m & 7); if (d === fd && b.frontI !== undefined) return b.frontI; }
      if (b.texFn) { const t = TEXIDX[b.texFn(m, d)]; if (t !== undefined) return t; }
      return b.tx[d];
    };
    const tintOf = (b, d, bi) => { if (!b.tint) return 0; const bt = BT[bi] || BT[2]; if (b.tint === 'grass') return d === 2 ? bt.g : d === 3 ? 0 : bt.g + 128; if (b.tint === 'leaf') return bt.f; return bt.g; };
    for (let y = 0; y <= H; y++)for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const q = y * 324 + (z + 1) * 18 + x + 1, id = pb[q]; if (!id) continue; const b = BLOCKS[id]; if (!b) continue; const m = pm[q]; const bi = c.biome[z * 16 + x];
      if (b.liquid || WLOG[id]) {
        const wl = WLOG[id] === 1, fid = wl ? WATER : id, fb = wl ? BLOCKS[WATER] : b, fm = wl ? 0 : m;
        const isW = fid === WATER, bk = isW ? water : solid, above = gb(x, y + 1, z), hgt = (isW ? isWet(above) : above === id) ? 1 : (fm >= 8 ? 1 : (8 - (fm & 7)) / 9), own = pl[q];
        for (let d = 0; d < 6; d++) {
          const f = FD[d], nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2], nid0 = gb(nx, ny, nz), nid = (isW && WLOG[nid0]) ? fid : nid0;
          if (OPQ[nid]) continue; if (d === 3 && nid) continue;
          // fluid-to-fluid: hide shared faces, but expose the part of a side face that rises above a lower neighbour
          let lo = 0;
          if (nid === fid) {
            if (d === 2 || d === 3) continue;
            const nq = ny * 324 + (nz + 1) * 18 + nx + 1, nm = pm[nq], nh = ((isW ? isWet(gb(nx, ny + 1, nz)) : gb(nx, ny + 1, nz) === id) || nm >= 8) ? 1 : (8 - (nm & 7)) / 9;
            if (nh >= hgt - 1e-4) continue; lo = nh;
          }
          const nl = gl(nx, ny, nz); const sk = Math.max(own >> 4, nl >> 4), bl = isW ? Math.max(own & 15, nl & 15) : 15;
          const ti = fb.tx[d], T0 = tuv(ti);
          for (let k = 0; k < 4; k++) {
            const c0 = f.c[k], py = lo + c0[1] * (hgt - lo); QP[k * 3] = x + c0[0]; QP[k * 3 + 1] = y + py; QP[k * 3 + 2] = z + c0[2];
            const uv = uvOf(d, c0[0], py, c0[2]); QU[k * 2] = isW ? 0 : T0[0] + uv[0] * T0[2]; QU[k * 2 + 1] = isW ? 0 : T0[1] + uv[1] * T0[3];
            QL[k * 4] = sk * 17; QL[k * 4 + 1] = bl * 16; QL[k * 4 + 2] = Math.round(f.s * 255); QL[k * 4 + 3] = isW ? ((((isW ? !isWet(above) : above !== id) && (c0[1] === 1 || lo > 0)) ? 128 : 0) + ((c.wt[z * 16 + x]) || (BT[bi] || BT[2]).w)) : 0; // only true surface vertices wave (prevents cracks in stacked columns)
          }
          bk.quad(false);
        }
        if (!wl) continue;
      }
      const bk = b.trans ? trans : solid;
      if (!b.shape) {
        for (let d = 0; d < 6; d++) {
          const f = FD[d], nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2], nid = gb(nx, ny, nz);
          if (OPQ[nid]) continue; if (nid === id && b.cullSame) continue;
          const T0 = tuv(pickTex(b, d, m)), ax = d >> 1, o1 = (ax + 1) % 3, o2 = (ax + 2) % 3, tn = tintOf(b, d, bi); const aos = [0, 0, 0, 0];
          for (let k = 0; k < 4; k++) {
            const c0 = f.c[k]; QP[k * 3] = x + c0[0]; QP[k * 3 + 1] = y + c0[1]; QP[k * 3 + 2] = z + c0[2];
            const s1 = c0[o1] ? 1 : -1, s2 = c0[o2] ? 1 : -1, e1 = E3[o1], e2 = E3[o2];
            const ax1 = nx + e1[0] * s1, ay1 = ny + e1[1] * s1, az1 = nz + e1[2] * s1, bx = nx + e2[0] * s2, by = ny + e2[1] * s2, bz = nz + e2[2] * s2, cx = ax1 + e2[0] * s2, cy = ay1 + e2[1] * s2, cz = az1 + e2[2] * s2;
            const oa = OPQ[gb(ax1, ay1, az1)], ob = OPQ[gb(bx, by, bz)], oc = OPQ[gb(cx, cy, cz)]; const ao = (oa && ob) ? 0 : 3 - (oa + ob + oc); aos[k] = ao;
            let l = gl(nx, ny, nz), sk = l >> 4, bl = l & 15, cn = 1;
            if (!oa) { l = gl(ax1, ay1, az1); sk += l >> 4; bl += l & 15; cn++; } if (!ob) { l = gl(bx, by, bz); sk += l >> 4; bl += l & 15; cn++; }
            if (!oc && !(oa && ob)) { l = gl(cx, cy, cz); sk += l >> 4; bl += l & 15; cn++; }
            QL[k * 4] = Math.round(sk / cn) * 17; QL[k * 4 + 1] = Math.round(bl / cn) * 16 + (b.sway ? 8 : 0); QL[k * 4 + 2] = Math.round(AOF[ao] * f.s * 255); QL[k * 4 + 3] = tn;
            const uv = uvOf(d, c0[0], c0[1], c0[2]); QU[k * 2] = T0[0] + (uv[0] * .996 + .002) * T0[2]; QU[k * 2 + 1] = T0[1] + (uv[1] * .996 + .002) * T0[3];
          }
          bk.quad(aos[0] + aos[2] < aos[1] + aos[3]);
        }
        continue;
      }
      // shaped blocks: light = max of own + neighbours
      let sk = 0, bl = 0; { const cells = [[0, 0, 0], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]; for (const cc of cells) { const l = gl(x + cc[0], y + cc[1], z + cc[2]); if ((l >> 4) > sk) sk = l >> 4; if ((l & 15) > bl) bl = l & 15; } }
      bl = Math.max(bl, b.em ? 15 : 0);
      const sh = b.shape;
      if (sh === 'cross' || sh === 'crop') {
        const T0 = tuv(b.texFn ? (TEXIDX[b.texFn(m, 4)] ?? b.tx[4]) : b.tx[4]), tn = tintOf(b, 4, bi);
        const planes = sh === 'cross' ? [[.1, .1, .9, .9], [.9, .1, .1, .9]] : [[.25, 0, .25, 1], [.75, 0, .75, 1], [0, .25, 1, .25], [0, .75, 1, .75]];
        for (const pl2 of planes) {
          for (let side = 0; side < 2; side++) {
            const ax = pl2[0], az = pl2[1], bx2 = pl2[2], bz2 = pl2[3];
            const P = [[ax, 0, az, 0, 0], [bx2, 0, bz2, 1, 0], [bx2, 1, bz2, 1, 1], [ax, 1, az, 0, 1]]; if (side) P.reverse();
            for (let k = 0; k < 4; k++) { const v = P[k]; QP[k * 3] = x + v[0]; QP[k * 3 + 1] = y + v[1]; QP[k * 3 + 2] = z + v[2]; QU[k * 2] = T0[0] + v[3] * T0[2] * .996 + .002 * T0[2]; QU[k * 2 + 1] = T0[1] + v[4] * T0[3] * .996 + .002 * T0[3]; QL[k * 4] = sk * 17; QL[k * 4 + 1] = bl * 16 + (b.sway ? 8 : 0); QL[k * 4 + 2] = 235; QL[k * 4 + 3] = tn; }
            bk.quad(false);
          }
        }
        continue;
      }
      const nbf = (dx, dy, dz) => BLOCKS[gb(x + dx, y + dy, z + dz)];
      const boxes = shapeBoxes(b, m, nbf, false); const tn0 = tintOf(b, 4, bi);
      for (const bx of boxes) {
        for (let d = 0; d < 6; d++) {
          const f = FD[d];
          const onB = d === 0 ? bx[3] >= 1 : d === 1 ? bx[0] <= 0 : d === 2 ? bx[4] >= 1 : d === 3 ? bx[1] <= 0 : d === 4 ? bx[5] >= 1 : bx[2] <= 0;
          if (onB) { const nid = gb(x + f.n[0], y + f.n[1], z + f.n[2]); if (OPQ[nid]) continue; if (nid === id && b.cullSame) continue; }
          const T0 = tuv(pickTex(b, d, m));
          for (let k = 0; k < 4; k++) {
            const c0 = f.c[k], px = bx[0] + c0[0] * (bx[3] - bx[0]), py = bx[1] + c0[1] * (bx[4] - bx[1]), pz = bx[2] + c0[2] * (bx[5] - bx[2]);
            QP[k * 3] = x + px; QP[k * 3 + 1] = y + py; QP[k * 3 + 2] = z + pz; const uv = uvOf(d, px, py, pz);
            QU[k * 2] = T0[0] + (uv[0] * .996 + .002) * T0[2]; QU[k * 2 + 1] = T0[1] + (uv[1] * .996 + .002) * T0[3];
            QL[k * 4] = sk * 17; QL[k * 4 + 1] = bl * 16; QL[k * 4 + 2] = Math.round(f.s * 255); QL[k * 4 + 3] = tn0;
          }
          bk.quad(false);
        }
      }
    }
  }
}
const LOOTROT = null;
/* ---------- the world ---------- */
class World {
  constructor(seed, dim, opts = {}) {
    this.seed = seed | 0; this.dim = dim; this.genV = opts.genV || 1; this.bScale = opts.biomeScale || 1.75; this.chunks = new Map(); this.pending = new Set(); this.genQueue = []; this.ticks = new Map(); this.clock = 0;
    this.fetch = opts.fetch || (async () => null); this.mesher = new Mesher(this); this._l = null; this._ring = {}; this.disposed = false; this.noSave = !!opts.noSave;
    const s = this.seed + dim * 1000;
    this.nz = { c: new Noise(s + 1), h: new Noise(s + 2), m: new Noise(s + 3), r: new Noise(s + 4), t: new Noise(s + 5), u: new Noise(s + 6), a: new Noise(s + 7), b: new Noise(s + 8), e: new Noise(s + 9), v: new Noise(s + 10), w: new Noise(s + 11), g: new Noise(s + 12), q: new Noise(s + 13), k: new Noise(s + 14) };
    this.onMesh = null; this.onUnload = null; this.onGen = null; this.onChange = null; this.onSave = null; this.onDrop = null; this.onSpill = null; this.onDispense = null;
    this.rs = null; const rr = rng32(this.seed + 4242); const ang = rr() * Math.PI * 2, dist = 14 + rr() * 6; this.sh = { cx: Math.round(Math.cos(ang) * dist), cz: Math.round(Math.sin(ang) * dist) };
    this.stats = { gen: 0, mesh: 0 };
  }
  /* ----- access ----- */
  _c(x, z) { const cx = x >> 4, cz = z >> 4, l = this._l; if (l && l.cx === cx && l.cz === cz) return l; const c = this.chunks.get(cx + ',' + cz); if (c && c.ready) { this._l = c; return c; } return null; }
  chunk(cx, cz) { return this.chunks.get(cx + ',' + cz); }
  get(x, y, z) { if (y < 0) return ID.bedrock; if (y >= WH) return 0; const c = this._c(x, z); return c ? c.blocks[(y << 8) | ((z & 15) << 4) | (x & 15)] : 0; }
  getMeta(x, y, z) { if (y < 0 || y >= WH) return 0; const c = this._c(x, z); return c ? c.meta[(y << 8) | ((z & 15) << 4) | (x & 15)] : 0; }
  isLoaded(x, z) { return !!this._c(x, z); }
  light(x, y, z) { if (y < 0) return 0; if (y >= WH) return 0xF0; const c = this._c(x, z); return c ? c.light[(y << 8) | ((z & 15) << 4) | (x & 15)] : 0xF0; }
  touch(x, y, z) { const c = this._c(x, z); if (c) c.mod = c.em = true; } // flag a chunk's block-entity data (chest/furnace/...) as needing to be saved
  tile(x, y, z) { const c = this._c(x, z); return c ? c.tiles.get((y << 8) | ((z & 15) << 4) | (x & 15)) : null; }
  biomeAt(x, z) { const c = this._c(x, z); return c ? c.biome[((z & 15) << 4) | (x & 15)] : 2; }
  set(x, y, z, id, meta = 0, notify = true, keep = false) {
    if (y < 0 || y >= WH) return false; const c = this._c(x, z); if (!c) return false; const lx = x & 15, lz = z & 15, i = (y << 8) | (lz << 4) | lx;
    const old = c.blocks[i], om = c.meta[i]; if (old === id && om === meta) return false;
    c.blocks[i] = id; c.meta[i] = meta; c.mod = c.em = true; c.rev = (c.rev | 0) + 1; if (y >= c.top) c.top = Math.min(WH - 1, y + 1);
    if (old !== id && !keep) {
      const t = c.tiles.get(i); if (t) { if (this.onSpill) this.onSpill(x, y, z, t); c.tiles.delete(i); }
      const nb = BLOCKS[id]; if (nb && nb.tile) c.tiles.set(i, makeTile(nb.tile));
    }
    const rel = OPQ[old] !== OPQ[id] || LBK[old] !== LBK[id] || EMT[old] !== EMT[id]; this.dirtyAt(c, lx, y, lz, rel, i, old, id);
    if (notify) this.notify(x, y, z, old, id); if (this.onChange) this.onChange(x, y, z, id, meta, old); return true;
  }
  setMeta(x, y, z, m, notify = false) { const id = this.get(x, y, z); return this.set(x, y, z, id, m, notify, true); }
  dirtyAt(c, lx, y, lz, rel, i, old, id) {
    c.dirty = true; c.urgent = true; if (rel) c.lightDirty = true;
    const Lm = rel ? Math.max(c.light[i] >> 4, c.light[i] & 15, EMT[id], EMT[old]) + 1 : 0;
    const mark = (dx, dz, near) => { const n = this.chunks.get((c.cx + dx) + ',' + (c.cz + dz)); if (n && n.ready) { n.dirty = true; n.urgent = true; if (near && rel) n.lightDirty = true; } };
    if (lx <= 1 || lx < Lm) mark(-1, 0, lx < Lm); if (lx >= 14 || 15 - lx < Lm) mark(1, 0, 15 - lx < Lm); if (lz <= 1 || lz < Lm) mark(0, -1, lz < Lm); if (lz >= 14 || 15 - lz < Lm) mark(0, 1, 15 - lz < Lm);
  }
  canReplace(id) { if (id === 0) return true; const b = BLOCKS[id]; return !!b && (b.liquid || b.shape === 'cross' || b.shape === 'snow' || id === ID.fire); }
  /* ----- neighbours / support / physics blocks ----- */
  notify(x, y, z, old, id) {
    for (let d = 0; d < 6; d++) this.checkBlock(x + DIRS[d][0], y + DIRS[d][1], z + DIRS[d][2]);
    this.checkBlock(x, y, z); if (this.rs) this.rs.onChange(x, y, z, old, id);
  }
  checkBlock(x, y, z) {
    const id = this.get(x, y, z); if (!id) return; const b = BLOCKS[id], m = this.getMeta(x, y, z);
    if (b.sup && !this.supported(x, y, z, b, m)) { this.breakNatural(x, y, z); return; }
    if (b.gravity || b.liquid) this.sched(x, y, z, b.liquid ? (id === WATER ? .25 : (this.dim === 1 ? .5 : 1.2)) : .05);
  }
  supported(x, y, z, b, m) {
    const below = this.get(x, y - 1, z), bb = BLOCKS[below];
    switch (b.sup) {
      case 'ground': return below === ID.grass || below === ID.dirt || below === ID.farmland || below === ID.sand || below === ID.red_sand || below === ID.dirt_path || (!!bb && bb.op && (b.name.includes('mushroom') || b.name === 'dead_bush')) || below === ID.snowy_grass;
      case 'farm': return below === ID.farmland;
      case 'soul': return below === ID.soul_sand;
      case 'cane': return below === ID.sand || below === ID.dirt || below === ID.grass || below === ID.red_sand || below === ID.sugar_cane;
      case 'cactus': return below === ID.sand || below === ID.red_sand || below === ID.cactus;
      case 'solid': return !!bb && (bb.op || bb.shape === 'stairs' || bb.shape === 'slab' || bb.shape === 'fence' || bb.shape === 'chest');
      case 'solid_or_top': { const a = BLOCKS[this.get(x, y + 1, z)]; return (!!bb && (bb.op || bb.shape === 'fence')) || (!!a && a.op); }
      case 'door': if (m & 8) return below === b.id; return !!bb && (bb.op || bb.shape === 'slab' || bb.shape === 'stairs');
      case 'attach': {
        let f = b.name.indexOf('torch') >= 0 ? TORCHDIR[m & 7] : (m & 7); if (f === undefined) f = 3;
        const sb = BLOCKS[this.get(x + DIRS[f][0], y + DIRS[f][1], z + DIRS[f][2])]; return !!sb && (sb.op || (f === 3 && (sb.shape === 'fence' || sb.shape === 'slab')));
      }
    }
    return true;
  }
  breakNatural(x, y, z) { const id = this.get(x, y, z), b = BLOCKS[id], m = this.getMeta(x, y, z); const d = dropsOf(b, m, Math.random); this.set(x, y, z, WLOG[id] ? WATER : 0, 0); if (this.onDrop && d.length) this.onDrop(x, y, z, d); }
  sched(x, y, z, delay) { const k = x + ',' + y + ',' + z; if (!this.ticks.has(k)) this.ticks.set(k, [x, y, z, this.clock + delay]); }
  tickBlocks(dt) {
    this.clock += dt; let n = 0;
    for (const [k, v] of this.ticks) { if (v[3] <= this.clock) { this.ticks.delete(k); this.blockTick(v[0], v[1], v[2]); if (++n > 250) break; } }
  }
  blockTick(x, y, z) {
    const id = this.get(x, y, z), b = BLOCKS[id]; if (!b) return;
    if (b.liquid) this.fluidTick(x, y, z, id); else if (b.gravity) {
      let ny = y; while (ny > 0 && this.canReplace(this.get(x, ny - 1, z))) ny--;
      if (ny !== y) { const m = this.getMeta(x, y, z); this.set(x, y, z, 0); this.set(x, ny, z, id, m); }
    }
  }
  fluidPlace(x, y, z, id, meta) {
    const t = this.get(x, y, z);
    if (this.canReplace(t) && t !== WATER && t !== LAVA) { this.set(x, y, z, id, meta); return; }
    if (t === WATER || t === LAVA) {
      if (t === id) { const tm = this.getMeta(x, y, z); if (tm !== 0 && (meta === 8 || (meta < (tm & 7) && tm < 8))) this.set(x, y, z, id, meta); return; }
      if (id === WATER && t === LAVA) { this.set(x, y, z, this.getMeta(x, y, z) === 0 ? ID.obsidian : ID.cobblestone); if (this.onFizz) this.onFizz(x, y, z); }
      else if (id === LAVA && t === WATER) { this.set(x, y, z, ID.stone); if (this.onFizz) this.onFizz(x, y, z); }
    }
  }
  fluidTick(x, y, z, id) {
    const water = id === WATER, maxL = water ? 7 : (this.dim === 1 ? 7 : 3); let m = this.getMeta(x, y, z), lvl = m >= 8 ? 0 : m;
    if (m !== 0) {
      let ok = false, best = 9; const above = this.get(x, y + 1, z);
      if (above === id) { ok = true; if (m < 8) { this.set(x, y, z, id, 8); m = 8; lvl = 0; } }
      else for (let d = 0; d < 4; d++) { const dd = DIRS[d < 2 ? d : d + 2]; const nx = x + dd[0], nz = z + dd[2]; if (this.get(nx, y, nz) === id) { const nm = this.getMeta(nx, y, nz); const nl = nm >= 8 ? 0 : nm; if (nl < best) best = nl; } }
      if (!ok && best < 9) { const nl = best + 1; if (nl <= maxL) { ok = true; if (nl !== lvl || m >= 8) { this.set(x, y, z, id, nl); lvl = nl; m = nl; } } }
      if (!ok) { this.set(x, y, z, 0, 0); return; }
    }
    const below = this.get(x, y - 1, z);
    if (below === id) return;
    if (this.canReplace(below) || (below === (water ? LAVA : WATER))) { this.fluidPlace(x, y - 1, z, id, 8); return; }
    if (lvl < maxL) {
      for (let d = 0; d < 4; d++) { const dd = DIRS[d < 2 ? d : d + 2]; const nx = x + dd[0], nz = z + dd[2]; const n = this.get(nx, y, nz); if (this.canReplace(n) || n === (water ? LAVA : WATER) || (n === id && this.getMeta(nx, y, nz) > lvl + 1 && this.getMeta(nx, y, nz) < 8)) this.fluidPlace(nx, y, nz, id, lvl + 1); }
    }
  }
  /* ----- random ticks ----- */
  randomTicks(px, pz, n) {
    const R = 3, pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16);
    for (let i = 0; i < n; i++) {
      const c = this.chunks.get((pcx + randi(-R, R)) + ',' + (pcz + randi(-R, R))); if (!c || !c.ready) continue;
      const lx = randi(0, 15), lz = randi(0, 15), h = c.hm[lz * 16 + lx];
      for (let dy = -1; dy <= 2; dy++) { const y = h + dy; if (y < 1 || y >= WH) continue; this.randTick(c.cx * 16 + lx, y, c.cz * 16 + lz); }
    }
  }
  randTick(x, y, z) {
    const id = this.get(x, y, z); if (!id) return; const b = BLOCKS[id];
    if (id === ID.grass) {
      const a = BLOCKS[this.get(x, y + 1, z)]; if (a && a.op) { this.set(x, y, z, ID.dirt); return; }
      const nx = x + randi(-1, 1), nz = z + randi(-1, 1), ny = y + randi(-1, 1); if (this.get(nx, ny, nz) === ID.dirt) { const a2 = BLOCKS[this.get(nx, ny + 1, nz)]; if (!a2 || !a2.op) this.set(nx, ny, nz, ID.grass); }
    } else if (id === ID.farmland) {
      let wet = 0; for (let dx = -4; dx <= 4 && !wet; dx++)for (let dz = -4; dz <= 4 && !wet; dz++)for (let dy = 0; dy <= 1; dy++)if (this.get(x + dx, y + dy, z + dz) === WATER) { wet = 1; break; }
      if (this.getMeta(x, y, z) !== wet) this.setMeta(x, y, z, wet); else if (!wet && !BLOCKS[this.get(x, y + 1, z)].crop && Math.random() < .3) this.set(x, y, z, ID.dirt);
    } else if (b.crop) {
      const m = this.getMeta(x, y, z); if (m < 7) { const fm = this.get(x, y - 1, z) === ID.farmland ? this.getMeta(x, y - 1, z) : (id === ID.nether_wart_crop ? 1 : 0); if (Math.random() < (fm ? .5 : .15)) this.setMeta(x, y, z, m + 1); }
    } else if (id === ID.sugar_cane || id === ID.cactus) {
      if (this.get(x, y + 1, z) === 0 && this.get(x, y - 1, z) !== id && this.get(x, y - 2, z) !== id && Math.random() < .3) this.set(x, y + 1, z, id);
      else if (this.get(x, y + 1, z) === 0 && this.get(x, y - 1, z) === id && this.get(x, y - 2, z) !== id && Math.random() < .2) this.set(x, y + 1, z, id);
    } else if (b.name.startsWith('sapling_')) { if (Math.random() < .2) this.growTree(x, y, z, b.name.slice(8)); }
    else if (id === ID.fire) this.fireTick(x, y, z);
    else if (id === ID.snow && this.dim === 0 && false) { }
  }
  fireTick(x, y, z) {
    const m = this.getMeta(x, y, z); let burn = false;
    for (let d = 0; d < 6; d++) { const nx = x + DIRS[d][0], ny = y + DIRS[d][1], nz = z + DIRS[d][2], nb = BLOCKS[this.get(nx, ny, nz)]; if (nb && nb.flam) { burn = true; if (Math.random() < .3) { this.set(nx, ny, nz, ID.fire, 0); } } }
    const below = this.get(x, y - 1, z), eternal = below === ID.netherrack;
    if (!burn && !eternal && (Math.random() < .5 || !OPQ[below])) { this.set(x, y, z, 0); return; }
    if (!eternal) { if (m >= 15) this.set(x, y, z, 0); else if (Math.random() < .4) this.setMeta(x, y, z, m + 1); }
  }
  growTree(x, y, z, wood) {
    this.set(x, y, z, 0);
    this.placeTree(wood, x, y, z, (X, Y, Z, id, isLog) => { const cur = this.get(X, Y, Z); if (cur === 0 || BLOCKS[cur].shape === 'cross' || (!isLog && BLOCKS[cur].cut)) this.set(X, Y, Z, id, 0, false); });
    for (let dx = -3; dx <= 3; dx++)for (let dz = -3; dz <= 3; dz++)for (let dy = 0; dy <= 12; dy++)this.checkBlock(x + dx, y + dy, z + dz);
  }
  placeTree(type, wx, wy, wz, put) {
    const r = rng32(hash3(wx, 1, wz, this.seed)), L = ID['leaves_' + type], G = ID['log_' + type];
    const blob = (cy, rad, trim) => { for (let dx = -rad; dx <= rad; dx++)for (let dz = -rad; dz <= rad; dz++) { if (trim && Math.abs(dx) === rad && Math.abs(dz) === rad && r() < .5) continue; if (Math.hypot(dx, dz) > rad + .6) continue; put(wx + dx, cy, wz + dz, L, false); } };
    let th;
    if (type === 'oak' || type === 'birch') { th = (type === 'oak' ? 4 : 5) + (r() * 3 | 0); for (let i = 0; i < th; i++)put(wx, wy + i, wz, G, true); blob(wy + th - 3, 2, true); blob(wy + th - 2, 2, true); blob(wy + th - 1, 1, false); blob(wy + th, 1, false); }
    else if (type === 'spruce') { th = 6 + (r() * 4 | 0); for (let i = 0; i < th; i++)put(wx, wy + i, wz, G, true); for (let ly = 2; ly <= th + 1; ly++) { const t = th + 1 - ly; const rad = t === 0 ? 0 : (t % 2 === 1 ? 1 : 2) + (t >= 5 ? 1 : 0); blob(wy + ly, rad, false); } }
    else if (type === 'jungle') { th = 8 + (r() * 6 | 0); for (let i = 0; i < th; i++)put(wx, wy + i, wz, G, true); blob(wy + th - 2, 3, true); blob(wy + th - 1, 3, true); blob(wy + th, 2, false); blob(wy + th + 1, 1, false); blob(wy + th - 5, 2, true); }
    else { th = 5 + (r() * 3 | 0); for (let i = 0; i < th; i++)put(wx, wy + i, wz, G, true); blob(wy + th - 2, 3, true); blob(wy + th - 1, 3, true); blob(wy + th, 2, false); blob(wy + th + 1, 1, false); }
  }
  /* ----- rays & collisions ----- */
  raycast(ox, oy, oz, dx, dy, dz, max, liquids, sight) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz); const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : 1e30, tdy = dy !== 0 ? Math.abs(1 / dy) : 1e30, tdz = dz !== 0 ? Math.abs(1 / dz) : 1e30;
    let tmx = dx !== 0 ? ((dx > 0 ? x + 1 - ox : ox - x) * tdx) : 1e30, tmy = dy !== 0 ? ((dy > 0 ? y + 1 - oy : oy - y) * tdy) : 1e30, tmz = dz !== 0 ? ((dz > 0 ? z + 1 - oz : oz - z) * tdz) : 1e30;
    let t = 0, f = -1;
    for (let i = 0; i < 300; i++) {
      const id = this.get(x, y, z);
      if (id) { const b = BLOCKS[id]; if (sight ? b.op : (!b.liquid || liquids)) { if (t <= max) return { x, y, z, f, t, id }; return null; } }
      if (tmx < tmy && tmx < tmz) { t = tmx; if (t > max) return null; tmx += tdx; x += sx; f = sx > 0 ? 1 : 0; }
      else if (tmy < tmz) { t = tmy; if (t > max) return null; tmy += tdy; y += sy; f = sy > 0 ? 3 : 2; }
      else { t = tmz; if (t > max) return null; tmz += tdz; z += sz; f = sz > 0 ? 5 : 4; }
    }
    return null;
  }
  boxes(x0, y0, z0, x1, y1, z1) {
    const out = [];
    for (let X = Math.floor(x0); X <= Math.floor(x1); X++)for (let Z = Math.floor(z0); Z <= Math.floor(z1); Z++) {
      const c = this._c(X, Z);
      for (let Y = Math.floor(y0); Y <= Math.floor(y1); Y++) {
        if (!c) { out.push([X, Y, Z, X + 1, Y + 1, Z + 1]); continue; } if (Y < 0 || Y >= WH) continue;
        const i = (Y << 8) | ((Z & 15) << 4) | (X & 15), id = c.blocks[i]; if (!id || !SOL[id]) continue; const b = BLOCKS[id];
        const bx = b.shape ? shapeBoxes(b, c.meta[i], (dx, dy, dz) => BLOCKS[this.get(X + dx, Y + dy, Z + dz)], true) : FULLBOX;
        for (const q of bx) { if (X + q[3] > x0 && X + q[0] < x1 && Y + q[4] > y0 && Y + q[1] < y1 && Z + q[5] > z0 && Z + q[2] < z1) out.push([X + q[0], Y + q[1], Z + q[2], X + q[3], Y + q[4], Z + q[5]]); }
      }
    }
    return out;
  }
  surfaceY(x, z) { for (let y = WH - 1; y > 0; y--) { const id = this.get(x, y, z); if (id && (SOL[id] && !BLOCKS[id].cut || id === WATER || id === LAVA)) return y + 1; } return SEA + 1; }
  /* ----- light ----- */
  relight(c) {

    const B = c.blocks, L = c.light, hm = c.hm; L.fill(0);
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) { let y = WH - 1; for (; y >= 0; y--) { const i = (y << 8) | (z << 4) | x; if (LBK[B[i]]) break; L[i] = 0xF0; } hm[z * 16 + x] = y; }
    const qs = [], qb = [];
    const nh = (x, z, dx, dz) => { const X = x + dx, Z = z + dz; if (X >= 0 && X < 16 && Z >= 0 && Z < 16) return hm[Z * 16 + X]; const n = this.chunks.get((c.cx + (X < 0 ? -1 : X > 15 ? 1 : 0)) + ',' + (c.cz + (Z < 0 ? -1 : Z > 15 ? 1 : 0))); return n && n.ready ? n.hm[(Z & 15) * 16 + (X & 15)] : -1; };
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const h = hm[z * 16 + x]; const m = Math.max(nh(x, z, 1, 0), nh(x, z, -1, 0), nh(x, z, 0, 1), nh(x, z, 0, -1));
      for (let y = Math.min(WH - 1, m); y > h; y--)qs.push((y << 8) | (z << 4) | x);
    }
    const top = Math.min(WH - 1, c.top + 1);
    for (let y = 0; y <= top; y++)for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) { const i = (y << 8) | (z << 4) | x, e = EMT[B[i]]; if (e) { L[i] = (L[i] & 0xF0) | e; qb.push(i); } }
    for (let k = 0; k < 4; k++) {
      const dx = k === 0 ? -1 : k === 1 ? 1 : 0, dz = k === 2 ? -1 : k === 3 ? 1 : 0, n = this.chunks.get((c.cx + dx) + ',' + (c.cz + dz)); if (!n || !n.ready) continue;
      for (let y = 0; y <= top; y++)for (let a = 0; a < 16; a++) {
        const mx = dx < 0 ? 0 : dx > 0 ? 15 : a, mz = dz < 0 ? 0 : dz > 0 ? 15 : a, nx = dx < 0 ? 15 : dx > 0 ? 0 : a, nz = dz < 0 ? 15 : dz > 0 ? 0 : a;
        const i = (y << 8) | (mz << 4) | mx, j = (y << 8) | (nz << 4) | nx; if (LBK[B[i]]) continue; const nl = n.light[j];
        const s = (nl >> 4) - 1, bl = (nl & 15) - 1; if (s > (L[i] >> 4)) { L[i] = (L[i] & 15) | (s << 4); qs.push(i); } if (bl > (L[i] & 15)) { L[i] = (L[i] & 0xF0) | bl; qb.push(i); }
      }
    }
    const spread = (q, sh) => {
      const mask = 15 << sh; let h = 0;
      while (h < q.length) {
        const i = q[h++], l = (L[i] >> sh) & 15; if (l <= 1) continue; const x = i & 15, z = (i >> 4) & 15, y = i >> 8;
        for (let d = 0; d < 6; d++) {
          let ni; switch (d) { case 0: if (x > 14) continue; ni = i + 1; break; case 1: if (x < 1) continue; ni = i - 1; break; case 2: if (y > WH - 2) continue; ni = i + 256; break; case 3: if (y < 1) continue; ni = i - 256; break; case 4: if (z > 14) continue; ni = i + 16; break; default: if (z < 1) continue; ni = i - 16; }
          if (LBK[B[ni]]) continue; if (((L[ni] >> sh) & 15) < l - 1) { L[ni] = (L[ni] & ~mask) | ((l - 1) << sh); q.push(ni); }
        }
      }
    };
    spread(qs, 4); spread(qb, 0);
  }
  /* ----- chunk lifecycle ----- */
  ring(r) {
    if (this._ring[r]) return this._ring[r]; const a = [];
    for (let dx = -r; dx <= r; dx++)for (let dz = -r; dz <= r; dz++) if (dx * dx + dz * dz <= r * r + r) a.push([dx, dz, dx * dx + dz * dz]);
    a.sort((p, q) => p[2] - q[2]); return this._ring[r] = a;
  }
  genChunk(e) {
    const c = new Chunk(e.cx, e.cz);
    if (e.data && e.data.blocks) {
      c.blocks.set(e.data.blocks); c.meta.set(e.data.meta); for (const [k, v] of (e.data.tiles || [])) c.tiles.set(k, v);
      c.top = 0; for (let i = c.blocks.length - 1; i >= 0; i--) if (c.blocks[i]) { c.top = i >> 8; break; }
      this.fillBiomes(c);
    } else if (e.gen) { // produced by the generation worker (or the pristine-chunk cache): adopt its typed arrays without copying
      const g = e.gen; c.blocks = g.blocks; c.meta = g.meta; c.hm = g.hm; c.wt = g.wt; c.biome = g.biome; c.top = g.top; c.spawns = g.spawns || []; for (const [k, v] of g.tiles) c.tiles.set(k, v); c.gen = true;
    } else { this.generate(c); c.gen = true; }
    c.ready = true; this.chunks.set(c.cx + ',' + c.cz, c); this._l = null; this.pending.delete(c.cx + ',' + c.cz);
    this.relight(c); c.dirty = true;
    for (let dx = -1; dx <= 1; dx++)for (let dz = -1; dz <= 1; dz++) { const n = this.chunks.get((c.cx + dx) + ',' + (c.cz + dz)); if (n && n !== c && n.ready) { n.dirty = true; } }
    if (this.rs) this.rs.scan(c);
    this.stats.gen++; if (this.onGen) this.onGen(c, !(e.data && e.data.blocks));
  }
  unloadChunk(c) {
    if (c.mod && !this.noSave && this.onSave) this.onSave(c); if (this.rs) this.rs.unscan(c);
    if (this.onUnload) this.onUnload(c); this.chunks.delete(c.cx + ',' + c.cz); this._l = null;
  }
  serialize(c) { return { blocks: c.blocks.slice(), meta: c.meta.slice(), tiles: Array.from(c.tiles.entries()) }; }
  update(px, pz, rd, budget) {
    const t0 = performance.now(), pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16);
    let reqs = 0;
    for (const [dx, dz] of this.ring(rd + 1)) {
      const cx = pcx + dx, cz = pcz + dz, k = cx + ',' + cz; if (this.chunks.has(k) || this.pending.has(k)) continue; this.pending.add(k);
      const p = this.fetch(cx, cz); const push = d => { if (!this.disposed) this.genQueue.push({ cx, cz, data: d }); };
      Promise.resolve(p).then(push, () => push(null)); if (++reqs >= 8) break;
    }
    while (this.genQueue.length && performance.now() - t0 < budget) {
      let bi = 0, bd = 1e9; for (let i = 0; i < this.genQueue.length; i++) { const e = this.genQueue[i], d = (e.cx - pcx) ** 2 + (e.cz - pcz) ** 2; if (d < bd) { bd = d; bi = i; } }
      const e = this.genQueue.splice(bi, 1)[0]; if (bd > (rd + 4) ** 2) { this.pending.delete(e.cx + ',' + e.cz); continue; } this.genChunk(e);
    }
    const cand = [];
    for (const c of this.chunks.values()) {
      if (!c.dirty) continue; const d = (c.cx - pcx) ** 2 + (c.cz - pcz) ** 2; if (d > rd * rd + rd) continue;
      let ok = true; for (let k = 0; k < 4; k++) { const n = this.chunks.get((c.cx + (k === 0 ? -1 : k === 1 ? 1 : 0)) + ',' + (c.cz + (k === 2 ? -1 : k === 3 ? 1 : 0))); if (!n || !n.ready) { ok = false; break; } }
      if (ok) cand.push([c, d - (c.urgent ? 1e6 : 0)]);
    }
    cand.sort((a, b) => a[1] - b[1]); let urgentDone = 0;
    for (const [c] of cand) { if (performance.now() - t0 > budget && !(c.urgent && urgentDone < 4)) break; if (c.urgent) urgentDone++; this.meshChunk(c); }
    let un = 0; for (const c of this.chunks.values()) { const d = (c.cx - pcx) ** 2 + (c.cz - pcz) ** 2; if (d > (rd + 3) ** 2 + 2) { this.unloadChunk(c); if (++un >= 3) break; } }
  }
  meshChunk(c) {
    if (c.lightDirty) { this.relight(c); c.lightDirty = false; }
    const g = this.mesher.build(c); c.dirty = false; c.urgent = false; this.stats.mesh++; if (this.onMesh) this.onMesh(c, g);
  }
  /* ----- block entity ticks ----- */
  tickTiles(dt) {
    for (const c of this.chunks.values()) {
      if (!c.tiles.size) continue;
      for (const [i, t] of c.tiles) {
        const x = c.cx * 16 + (i & 15), z = c.cz * 16 + ((i >> 4) & 15), y = i >> 8;
        if (t.type === 'furnace' || t.type === 'blast_furnace' || t.type === 'smoker') { this.furnaceTick(x, y, z, t, dt); if (t.burn > 0 || t.cook > 0) c.mod = true; }
        else if (t.type === 'hopper') { t.cd -= dt; if (t.cd <= 0) { t.cd = .4; this.hopperTick(x, y, z, t); } }
        else if (t.type === 'brewing') { this.brewTick(t, dt); if (t.brew > 0) c.mod = true; }
        else if (t.type === 'spawner' && this.onSpawner) this.onSpawner(x, y, z, t, dt);
      }
    }
  }
  furnaceTick(x, y, z, t, dt) {
    const kind = t.type === 'furnace' ? null : t.type === 'blast_furnace' ? 'ore' : 'food', mult = t.type === 'furnace' ? 1 : 2;
    const inp = t.items[0], fuel = t.items[1], out = t.items[2], rec = inp && SMELT[inp.id];
    const can = rec && (kind === null || rec.kind === kind) && (!out || (out.id === rec.out && out.n < maxStack(out.id)));
    if (t.burn > 0) t.burn -= dt;
    if (t.burn <= 0 && can && fuel && FUEL[fuel.id]) { t.burn = t.burnMax = FUEL[fuel.id]; if (fuel.id === ID.lava_bucket) t.items[1] = mkStack(ID.bucket); else { fuel.n--; if (fuel.n <= 0) t.items[1] = null; } }
    if (t.burn > 0 && can) { t.cook += dt * mult; if (t.cook >= rec.time) { t.cook = 0; inp.n--; if (inp.n <= 0) t.items[0] = null; if (out) out.n++; else t.items[2] = mkStack(rec.out, 1); if (this.onSmelt) this.onSmelt(rec.xp); } }
    else if (t.cook > 0) t.cook = Math.max(0, t.cook - dt * 2);
    const base = t.type, lit = t.burn > 0, id = this.get(x, y, z), litId = ID[base + '_lit'], baseId = ID[base];
    if (lit && id === baseId) this.set(x, y, z, litId, this.getMeta(x, y, z), false, true); else if (!lit && id === litId) this.set(x, y, z, baseId, this.getMeta(x, y, z), false, true);
  }
  brewTick(t, dt) {
    const ing = t.items[3], fuel = t.items[4]; if (!ing) { t.brew = 0; return; } const rec = BREW[ing.id]; if (!rec) { t.brew = 0; return; }
    let any = false; for (let i = 0; i < 3; i++) if (t.items[i] && rec[t.items[i].id]) any = true; if (!any) { t.brew = 0; return; }
    if (t.brew === 0) { if (!fuel || fuel.id !== ID.blaze_powder) return; fuel.n--; if (fuel.n <= 0) t.items[4] = null; t.brew = .001; }
    t.brew += dt; if (t.brew >= 15) { for (let i = 0; i < 3; i++) if (t.items[i] && rec[t.items[i].id]) t.items[i] = mkStack(rec[t.items[i].id]); ing.n--; if (ing.n <= 0) t.items[3] = null; t.brew = 0; }
  }
  addToTile(t, st, fromSide) {
    if (!t.items) return st; const n = t.items.length;
    if (t.type === 'furnace' || t.type === 'blast_furnace' || t.type === 'smoker') { const slot = SMELT[st.id] ? 0 : (FUEL[st.id] ? 1 : -1); if (slot < 0) return st; return this.mergeInto(t.items, slot, slot + 1, st); }
    if (t.type === 'brewing') return st;
    return this.mergeInto(t.items, 0, n, st);
  }
  mergeInto(items, a, b, st) {
    for (let i = a; i < b && st.n > 0; i++) { const s = items[i]; if (s && s.id === st.id && !st.e && s.n < maxStack(s.id)) { const m = Math.min(st.n, maxStack(s.id) - s.n); s.n += m; st.n -= m; } }
    for (let i = a; i < b && st.n > 0; i++) { if (!items[i]) { items[i] = { id: st.id, n: st.n, d: st.d, e: st.e }; st.n = 0; } }
    return st.n > 0 ? st : null;
  }
  hopperTick(x, y, z, t) {
    const above = this.tile(x, y + 1, z);
    if (above && above.items && above.type !== 'brewing') { const lo = (above.type === 'furnace' || above.type === 'blast_furnace' || above.type === 'smoker') ? 2 : 0, hi = lo === 2 ? 3 : above.items.length; for (let i = lo; i < hi; i++) { const s = above.items[i]; if (s) { const one = { id: s.id, n: 1, d: s.d, e: s.e }; if (!this.mergeInto(t.items, 0, 5, one)) { s.n--; if (s.n <= 0) above.items[i] = null; this.touch(x, y, z); this.touch(x, y + 1, z); } break; } } }
    const m = this.getMeta(x, y, z); const dir = m === 0 ? DIRS[3] : DIRS[HD[(m - 1) & 3]]; const tt = this.tile(x + dir[0], y + dir[1], z + dir[2]);
    if (tt && tt.items) { for (let i = 0; i < 5; i++) { const s = t.items[i]; if (s) { const one = { id: s.id, n: 1, d: s.d, e: s.e }; if (!this.addToTile(tt, one)) { s.n--; if (s.n <= 0) t.items[i] = null; this.touch(x, y, z); this.touch(x + dir[0], y + dir[1], z + dir[2]); } break; } } }
  }
  fireDispenser(x, y, z) {
    const t = this.tile(x, y, z); if (!t) return; const idx = []; t.items.forEach((s, i) => { if (s) idx.push(i); }); if (!idx.length) return;
    const i = idx[Math.floor(Math.random() * idx.length)], s = t.items[i]; const m = this.getMeta(x, y, z) & 7, d = DIRS[m];
    const one = { id: s.id, n: 1, d: s.d, e: s.e }; s.n--; if (s.n <= 0) t.items[i] = null; this.touch(x, y, z);
    if (this.onDispense) this.onDispense(x + .5 + d[0] * .7, y + .5 + d[1] * .7, z + .5 + d[2] * .7, one, d, this.get(x, y, z) === ID.dispenser);
  }
  /* =====================  TERRAIN GENERATION  ===================== */
  generate(c) { if (this.dim === 0) this.genOver(c); else if (this.dim === 1) this.genNether(c); else this.genEnd(c); }
  fillBiomes(c) {
    if (this.dim === 1) { c.biome.fill(9); return; } if (this.dim === 2) { c.biome.fill(10); return; }
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) { const wx = c.cx * 16 + x, wz = c.cz * 16 + z; c.biome[z * 16 + x] = this.biomeOf(wx, wz, this.colH(wx, wz)); }
  }
  colH(x, z) {
    const n = this.nz;
    // Gentle domain warping breaks up repetitive hills while keeping the height field continuous across chunks.
    const wx = x + n.q.n2(x / 220, z / 220) * 26;
    const wz = z + n.k.n2(x / 220 + 37, z / 220 - 23) * 26;
    const cont = n.c.fbm2(x / 520, z / 520, 4) * 1.25;
    let h = SEA + 7 + cont * 31;
    const land = clamp(cont + .5, .15, 1);
    h += n.h.fbm2(wx / 72, wz / 72, 4) * 11 * land;
    const mt = Math.max(0, n.m.fbm2(x / 250, z / 250, 4) * 1.48 - .04);
    const mountainMask = clamp((cont + .12) * 2.4, 0, 1);
    const ridge = 1 - Math.abs(n.k.fbm2(wx / 175, wz / 175, 3));
    h += mt * mt * 112 * mountainMask;
    h += Math.pow(clamp(ridge, 0, 1), 2.7) * mt * 38 * mountainMask;
    h += n.q.fbm2(wx / 22, wz / 22, 2) * 1.15 * clamp(cont + .35, .1, 1);
    const r = Math.abs(n.r.fbm2(x / 320, z / 320, 3));
    if (r < .045 && cont > -.2) { const k = 1 - r / .045; h = lerp(h, SEA - 2.5, k * k * (3 - 2 * k)); }
    return clamp(h, 2, WH - 10);
  }
  climate(x, z) { return [clamp(this.nz.t.fbm2(x / 420, z / 420, 2) * 1.8, -1, 1), clamp(this.nz.u.fbm2(x / 360, z / 360, 2) * 1.8, -1, 1)]; }
  biomeOf(x, z, h) {
    if (h < SEA - 1) return 0; if (h <= SEA + 1.5) return 1; if (h > SEA + 44) return 8;
    const [t, u] = this.climate(x, z);
    if (t > .3 && u < .05) return 4; if (t > .25 && u > .2) return 6; if (t < -.3) return 5; if (u > .35 && h < SEA + 8) return 7; if (u > 0) return 3; return 2;
  }
  genOver(c) {
    const nz = this.nz, x0 = c.cx * 16, z0 = c.cz * 16, B = c.blocks, M = c.meta, rnd = rng32(hash3(c.cx, 7, c.cz, this.seed));
    const RH = new Int16Array(576), RB = new Uint8Array(576);
    for (let rz = 0; rz < 24; rz++)for (let rx = 0; rx < 24; rx++) { const wx = x0 + rx - 4, wz = z0 + rz - 4, h = Math.floor(this.colH(wx, wz)); RH[rz * 24 + rx] = h; RB[rz * 24 + rx] = this.biomeOf(wx, wz, h); }
    const I = (x, y, z) => (y << 8) | (z << 4) | x; let top = 0;
    const STONE = ID.stone, DEEP = ID.deepslate;
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const wx = x0 + x, wz = z0 + z, ri = (z + 4) * 24 + x + 4, h = RH[ri], bi = RB[ri]; c.biome[z * 16 + x] = bi;
      const tt = nz.t.fbm2(wx / 420, wz / 420, 2) * 1.8, cold = bi === 5 || (bi === 0 && tt < -.35);
      let topB = ID.grass, subB = ID.dirt;
      switch (bi) {
        case 0: { const g = nz.g.n2(wx / 14, wz / 14); topB = subB = g > .35 ? ID.gravel : g < -.4 ? ID.clay : ID.sand; break; }
        case 1: case 4: topB = subB = ID.sand; break;
        case 8: topB = h > SEA + 62 ? ID.snow_block : (h > SEA + 28 ? STONE : ID.grass); subB = h > SEA + 28 ? STONE : ID.dirt; break;
        case 7: topB = ID.grass; break;
      }
      if (bi !== 0 && bi !== 1 && h < SEA) { topB = subB = h > SEA - 3 ? ID.sand : ID.dirt; }
      const ent = nz.e.n2(wx / 70, wz / 70) > .3;
      const mouth = nz.q.n2(wx / 115, wz / 115) > .46;
      const rav = nz.w.n2(wx / 400, wz / 400) > .2 ? Math.abs(nz.v.n2(wx / 150, wz / 150)) : 1;
      const maxY = Math.max(h, SEA);
      for (let y = 0; y <= maxY; y++) {
        const i = I(x, y, z); let id;
        if (y === 0 || (y <= 2 && rnd() < .5)) id = ID.bedrock;
        else if (y > h) id = (y === SEA && cold) ? ID.ice : WATER;
        else {
          const d = h - y; let carve = false;
          if (y > 4 && y < h) {
            const near = d < 5;
            if ((!near || ent || mouth) && !(h < SEA && d < 7)) {
              const a = nz.a.n3(wx / 32, y / 20, wz / 32);
              const b = nz.b.n3((wx + 137) / 32, (y + 53) / 20, (wz - 91) / 32);
              const tunnel = a * a + b * b < .014;
              const chamber = d > 11 && nz.k.n3((wx - 211) / 74, (y + 37) / 43, (wz + 119) / 74) > .48;
              if (tunnel || chamber) carve = true;
            }
            if (!carve && y >= 14 && h > SEA + 2 && rav < .016 * clamp((y - 12) / 50, .2, 1)) carve = true;
          }
          if (carve) id = y <= 9 ? LAVA : 0;
          else id = d === 0 ? topB : d <= 3 ? subB : (y < 12 + (hash3(wx, y, wz, 3) * 4 | 0) ? DEEP : STONE);
          if (!carve && bi === 4 && d > 3 && d <= 7) id = ID.sandstone;
        }
        B[i] = id;
      }
      c.hm[z * 16 + x] = h; top = Math.max(top, maxY + 1);
      // decoration
      if (h > SEA && h < WH - 3 && B[I(x, h, z)] === topB && B[I(x, h + 1, z)] === 0) {
        const r = rnd(); let put = 0;
        switch (bi) {
          case 2: put = r < .28 ? ID.tall_grass : r < .30 ? ([ID.dandelion, ID.poppy, ID.blue_orchid][(rnd() * 3) | 0]) : r < .3025 ? ID.pumpkin : 0; break;
          case 3: put = r < .12 ? ID.tall_grass : r < .13 ? ID.poppy : r < .135 ? (rnd() < .5 ? ID.red_mushroom : ID.brown_mushroom) : 0; break;
          case 6: put = r < .35 ? ID.tall_grass : r < .353 ? ID.melon : 0; break;
          case 7: put = r < .1 ? ID.tall_grass : r < .115 ? (rnd() < .5 ? ID.red_mushroom : ID.brown_mushroom) : 0; break;
          case 4: if (r < .012) put = ID.dead_bush; else if (r < .026) { const ch = 1 + (rnd() * 3 | 0); for (let k = 1; k <= ch; k++)B[I(x, h + k, z)] = ID.cactus; top = Math.max(top, h + ch + 1); } break;
          case 5: put = ID.snow; break; case 8: if (h > SEA + 58) put = 0; else if (h > SEA + 40 && topB === STONE) put = 0; else put = r < .05 ? ID.tall_grass : 0; break;
          case 1: if (h <= SEA + 1 && r < .015) { const ch = 1 + (rnd() * 3 | 0); for (let k = 1; k <= ch; k++)B[I(x, h + k, z)] = ID.sugar_cane; top = Math.max(top, h + ch + 1); } break;
        }
        if (put) { B[I(x, h + 1, z)] = put; top = Math.max(top, h + 2); }
      }
    }
    c.top = top;
    const putL = (lx, y, lz, id, m = 0) => { if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= WH - 1) return; const i = I(lx, y, lz); B[i] = id; M[i] = m; if (y >= c.top) c.top = y + 1; const bl = BLOCKS[id]; if (bl && bl.tile) c.tiles.set(i, makeTile(bl.tile)); };
    // trees
    for (let rz = 1; rz < 23; rz++)for (let rx = 1; rx < 23; rx++) {
      const ri = rz * 24 + rx, bi = RB[ri], dens = TREEDENS[bi]; if (!dens) continue; const h = RH[ri]; if (h <= SEA) continue;
      const wx = x0 + rx - 4, wz = z0 + rz - 4, hv = hash3(wx, 0, wz, this.seed + 77); if (hv >= dens) continue;
      const hh = hash3(wx, 9, wz, this.seed + 5); let type = 'oak';
      if (bi === 3) type = hh < .22 ? 'birch' : hh < .3 ? 'dark_oak' : 'oak'; else if (bi === 5 || bi === 8) type = 'spruce'; else if (bi === 6) type = hh < .15 ? 'oak' : 'jungle'; else if (bi === 2) type = hh < .1 ? 'birch' : 'oak';
      this.placeTree(type, wx, h + 1, wz, (X, Y, Z, id, isLog) => { const lx = X - x0, lz = Z - z0; if (lx < 0 || lz < 0 || lx > 15 || lz > 15 || Y < 1 || Y >= WH - 1) return; const i = I(lx, Y, lz), cur = B[i]; if (cur === 0 || BLOCKS[cur].shape === 'cross' || BLOCKS[cur].shape === 'snow' || (isLog && BLOCKS[cur].cut)) { B[i] = id; M[i] = 0; if (Y >= c.top) c.top = Y + 1; } });
    }
    // ores
    const ORES = [['coal_ore', 20, 5, 100, 8], ['iron_ore', 14, 5, 64, 6], ['copper_ore', 10, 10, 72, 6], ['gold_ore', 4, 5, 32, 5], ['redstone_ore', 6, 5, 16, 5], ['lapis_ore', 2, 5, 32, 4], ['diamond_ore', 3, 4, 16, 4], ['gravel', 6, 10, 80, 12], ['dirt', 6, 10, 90, 12], ['granite', 5, 10, 80, 10], ['diorite', 5, 10, 80, 10], ['andesite', 5, 10, 80, 10]];
    for (const [n, tries, ymin, ymax, size] of ORES) {
      const oid = ID[n]; for (let t = 0; t < tries; t++) {
        let px = rnd() * 16 | 0, pz = rnd() * 16 | 0, py = ymin + (rnd() * (ymax - ymin) | 0);
        for (let s = 0; s < size; s++) { if (px >= 0 && px < 16 && pz >= 0 && pz < 16 && py > 2 && py < WH) { const i = I(px, py, pz); if (B[i] === STONE || B[i] === DEEP) B[i] = oid; } px += (rnd() * 3 | 0) - 1; py += (rnd() * 3 | 0) - 1; pz += (rnd() * 3 | 0) - 1; }
      }
    }
    for (let t = 0; t < 4; t++) { const px = rnd() * 16 | 0, pz = rnd() * 16 | 0, py = 50 + (rnd() * 55 | 0); if (RB[(pz + 4) * 24 + px + 4] === 8 && py < RH[(pz + 4) * 24 + px + 4] - 2 && B[I(px, py, pz)] === STONE) B[I(px, py, pz)] = ID.emerald_ore; }
    // structures
    const cx = c.cx, cz = c.cz, ctr = (12 * 24 + 12), cb = RB[ctr], ch = RH[ctr];
    const fill = (xa, ya, za, xb, yb, zb, id, m = 0) => { for (let y = ya; y <= yb; y++)for (let z = za; z <= zb; z++)for (let x = xa; x <= xb; x++)putL(x, y, z, id, m); };
    let structured = false;
    if (hash3(cx, 3, cz, this.seed + 11) < .02 && (cb === 2 || cb === 4) && ch > SEA + 1) { structured = true; this.genVillage(c, RH, RB, rnd, putL, fill, cb === 4); }
    else if (hash3(cx, 6, cz, this.seed + 19) < .05 && cb === 4 && ch > SEA + 1) { structured = true; this.genTemple(c, ch, rnd, putL, fill); }
    if (hash3(cx, 4, cz, this.seed + 13) < .05) {
      const dy = 14 + (hash3(cx, 4, cz, this.seed + 14) * 26 | 0), lx = 3 + (rnd() * 5 | 0), lz = 3 + (rnd() * 5 | 0);
      if (RH[ctr] > dy + 8) {
        fill(lx, dy, lz, lx + 6, dy + 4, lz + 6, 0); fill(lx - 1, dy - 1, lz - 1, lx + 7, dy - 1, lz + 7, ID.cobblestone);
        for (let k = 0; k < 40; k++) { const ex = lx - 1 + (rnd() * 9 | 0), ez = lz - 1 + (rnd() * 9 | 0); putL(ex, dy - 1, ez, ID.mossy_cobblestone); }
        for (let y = dy; y <= dy + 4; y++)for (let k = -1; k <= 7; k++) { for (const [ex, ez] of [[lx - 1, lz + k], [lx + 7, lz + k], [lx + k, lz - 1], [lx + k, lz + 7]]) putL(ex, y, ez, rnd() < .35 ? ID.mossy_cobblestone : ID.cobblestone); }
        fill(lx - 1, dy + 5, lz - 1, lx + 7, dy + 5, lz + 7, ID.cobblestone);
        putL(lx + 3, dy, lz + 3, ID.spawner); const sp = c.tiles.get(I(lx + 3, dy, lz + 3)); if (sp) sp.mob = ['zombie', 'skeleton', 'spider'][rnd() * 3 | 0];
        putL(lx, dy, lz, ID.chest, 0); const tc = c.tiles.get(I(lx, dy, lz)); if (tc) tc.items = genLoot(rnd, 'dungeon', 6);
        putL(lx + 6, dy, lz + 6, ID.chest, 2); const tc2 = c.tiles.get(I(lx + 6, dy, lz + 6)); if (tc2) tc2.items = genLoot(rnd, 'dungeon', 5);
        structured = true;
      }
    }
    if (hash3(cx, 5, cz, this.seed + 17) < .05) {
      const dy = 18 + (hash3(cx, 5, cz, this.seed + 18) * 22 | 0), lz = 5 + (rnd() * 6 | 0);
      if (RH[ctr] > dy + 8) {
        fill(0, dy, lz - 1, 15, dy + 2, lz + 1, 0);
        for (let x = 0; x < 16; x += 4) { fill(x, dy, lz - 1, x, dy + 1, lz - 1, ID.fence_oak); fill(x, dy, lz + 1, x, dy + 1, lz + 1, ID.fence_oak); fill(x, dy + 2, lz - 1, x, dy + 2, lz + 1, ID.planks_oak); if (x % 8 === 0) putL(x + 1, dy + 1, lz - 1, ID.torch, 0); }
        const cxp = 3 + (rnd() * 10 | 0); putL(cxp, dy, lz, ID.chest, 1); const tc = c.tiles.get(I(cxp, dy, lz)); if (tc) tc.items = genLoot(rnd, 'mine', 5);
        for (let x = 0; x < 16; x++) putL(x, dy - 1, lz, ID.planks_oak);
      }
    }
    if (cx === this.sh.cx && cz === this.sh.cz) this.genStronghold(c, ch, rnd, putL, fill);
    // animals
    if (!structured && (cb === 2 || cb === 3 || cb === 5 || cb === 6) && rnd() < .22) {
      const kinds = cb === 5 ? ['sheep', 'cow', 'wolf'] : cb === 3 ? ['pig', 'cow', 'sheep', 'chicken', 'wolf'] : ['pig', 'cow', 'sheep', 'chicken']; const k = kinds[rnd() * kinds.length | 0], n = 2 + (rnd() * 3 | 0);
      for (let i = 0; i < n; i++) { const lx = 2 + rnd() * 12, lz = 2 + rnd() * 12; c.spawns.push({ type: k, x: x0 + lx, y: RH[(((lz | 0) + 4) * 24) + (lx | 0) + 4] + 2, z: z0 + lz }); }
    }
    if (!structured && cb === 2 && rnd() < .015) { c.spawns.push({ type: 'cat', x: x0 + 8, y: ch + 2, z: z0 + 8 }); }
  }
  genVillage(c, RH, RB, rnd, putL, fill, desert) {
    const h0 = RH[12 * 24 + 12], x0 = c.cx * 16, z0 = c.cz * 16;
    const gb = desert ? ID.sand : ID.grass, wall = desert ? ID.sandstone : ID.cobblestone, pl = desert ? ID.planks_acacia : ID.planks_oak, lg = desert ? ID.sandstone : ID.log_oak;
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) { for (let y = h0 + 1; y <= h0 + 12; y++)putL(x, y, z, 0); putL(x, h0, z, gb); for (let y = h0 - 3; y < h0; y++)putL(x, y, z, desert ? ID.sandstone : ID.dirt); }
    for (let x = 0; x < 16; x++) { putL(x, h0, 7, ID.dirt_path); putL(x, h0, 8, ID.dirt_path); } for (let z = 0; z < 16; z++) putL(7, h0, z, ID.dirt_path);
    const house = (hx, hz, doorSouth) => {
      fill(hx, h0, hz, hx + 4, h0, hz + 4, pl); fill(hx, h0 + 1, hz, hx + 4, h0 + 3, hz + 4, 0);
      for (let y = 1; y <= 3; y++)for (let k = 0; k < 5; k++)for (const [ex, ez] of [[hx + k, hz], [hx + k, hz + 4], [hx, hz + k], [hx + 4, hz + k]]) { const corner = (ex === hx || ex === hx + 4) && (ez === hz || ez === hz + 4); putL(ex, h0 + y, ez, corner ? lg : (y === 2 && k === 2 ? ID.glass : pl)); }
      fill(hx - 0, h0 + 4, hz, hx + 4, h0 + 4, hz + 4, desert ? ID.sandstone : ID.cobblestone);
      const dz = doorSouth ? hz + 4 : hz, dm = doorSouth ? 0 : 1; const dn = desert ? ID.door_acacia : ID.door_oak; putL(hx + 2, h0 + 1, dz, dn, dm); putL(hx + 2, h0 + 2, dz, dn, dm | 8);
      putL(hx + 1, h0 + 1, hz + 1, ID.torch, 0); putL(hx + 3, h0 + 1, hz + 1, ID.chest, doorSouth ? 0 : 2); const t = c.tiles.get(((h0 + 1) << 8) | ((hz + 1) << 4) | (hx + 3)); if (t) t.items = genLoot(rnd, 'village', 4);
      putL(hx + 1, h0 + 1, hz + 3, ID.bed, 0); putL(hx + 3, h0 + 1, hz + 3, ID.crafting_table);
    };
    house(1, 1, true); house(9, 1, true); house(1, 10, false);
    for (let z = 10; z <= 14; z++)for (let x = 9; x <= 13; x++) { const w = (x === 11 && z === 12); putL(x, h0, z, w ? WATER : ID.farmland, w ? 0 : 1); if (!w) putL(x, h0 + 1, z, ID.wheat_crop, 6 + (rnd() * 2 | 0)); }
    for (let i = 0; i < 2; i++)c.spawns.push({ type: 'villager', x: c.cx * 16 + 6 + i * 3, y: h0 + 2, z: c.cz * 16 + 7.5 });
  }
  genTemple(c, h0, rnd, putL, fill) {
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) { for (let y = h0 + 1; y <= h0 + 10; y++)putL(x, y, z, 0); }
    fill(1, h0 - 3, 1, 13, h0, 13, ID.sandstone);
    for (let k = 0; k < 7; k++) { fill(1 + k, h0 + 1 + k, 1 + k, 13 - k, h0 + 1 + k, 13 - k, ID.sandstone); }
    fill(4, h0 + 1, 4, 10, h0 + 4, 10, 0); fill(5, h0 + 4, 5, 9, h0 + 5, 9, 0);
    fill(3, h0 - 3, 3, 11, h0 - 1, 11, ID.sandstone); fill(6, h0 - 3, 6, 8, h0 - 2, 8, ID.tnt); putL(7, h0, 7, ID.stone_pressure_plate);
    fill(7, h0 + 1, 1, 7, h0 + 2, 4, 0);
    for (const [x, z, m] of [[5, 7, 1], [9, 7, 3], [7, 5, 0], [7, 9, 2]]) { putL(x, h0 + 1, z, ID.chest, m); const t = c.tiles.get(((h0 + 1) << 8) | (z << 4) | x); if (t) t.items = genLoot(rnd, 'temple', 5); }
    fill(4, h0 + 1, 4, 4, h0 + 3, 4, ID.sandstone); fill(10, h0 + 1, 10, 10, h0 + 3, 10, ID.sandstone); putL(7, h0 + 1, 4, ID.torch, 0);
  }
  genStronghold(c, ch, rnd, putL, fill) {
    const y0 = 18, I = (x, y, z) => (y << 8) | (z << 4) | x;
    fill(2, y0 - 1, 2, 12, y0 + 7, 12, ID.stone_bricks); fill(3, y0, 3, 11, y0 + 5, 11, 0);
    for (let k = 0; k < 30; k++) putL(2 + (rnd() * 11 | 0), y0 - 1, 2 + (rnd() * 11 | 0), ID.mossy_cobblestone);
    fill(4, y0, 4, 10, y0, 10, ID.stone_bricks);
    const frames = []; for (let k = 0; k < 3; k++) { frames.push([6 + k, 5], [6 + k, 9], [5, 6 + k], [9, 6 + k]); }
    const empty = new Set(); while (empty.size < 3) empty.add(rnd() * 12 | 0);
    frames.forEach((f, i) => putL(f[0], y0, f[1], ID.end_portal_frame, empty.has(i) ? 0 : 1)); fill(6, y0, 6, 8, y0, 8, LAVA);
    putL(3, y0, 11, ID.chest, 2); const t = c.tiles.get(I(3, y0, 11)); if (t) t.items = genLoot(rnd, 'stronghold', 6);
    const surf = Math.min(WH - 4, Math.floor(this.colH(c.cx * 16 + 4, c.cz * 16 + 4)) + 1);
    for (let y = y0 + 6; y <= surf; y++)putL(4, y, 4, 0);
    for (let y = y0 + 1; y <= y0 + 8; y++)putL(3, y, 4, ID.stone_bricks);
    for (let y = y0 + 1; y <= surf; y++)putL(4, y, 4, ID.ladder, 1);
  }
  genNether(c) {
    const nz = this.nz, x0 = c.cx * 16, z0 = c.cz * 16, B = c.blocks, M = c.meta, rnd = rng32(hash3(c.cx, 8, c.cz, this.seed + 99)), I = (x, y, z) => (y << 8) | (z << 4) | x; c.biome.fill(9);
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const wx = x0 + x, wz = z0 + z; const col = nz.b.n2(wx / 8, wz / 8);
      for (let y = 0; y < WH; y++) {
        let id = 0;
        if (y <= 2 || y >= 125) id = (y <= 1 || y >= 126 || rnd() < .6) ? ID.bedrock : ID.netherrack;
        else {
          const fl = Math.max(0, (36 - y) / 36), ce = Math.max(0, (y - 92) / 32);
          const v = nz.a.fbm3(wx / 36, y / 20, wz / 36, 3) * 1.1 + (fl + ce) * 1.3 - .3;
          if (v > 0) { id = ID.netherrack; if (y > 28 && y < 36 && col > .25) id = ID.soul_sand; else if (col < -.45 && y < 40) id = ID.gravel; else { const r = rnd(); if (r < .012) id = ID.nether_quartz_ore; else if (r < .02) id = ID.nether_gold_ore; else if (r < .0215 && y > 6 && y < 24) id = ID.ancient_debris; else if (y > 29 && y < 34 && r < .08) id = ID.magma; } }
          else if (y <= 31) id = LAVA;
        }
        B[I(x, y, z)] = id;
      }
    }
    for (let t = 0; t < 6; t++) {
      const px = 2 + (rnd() * 12 | 0), pz = 2 + (rnd() * 12 | 0); let y = 120; while (y > 60 && !(B[I(px, y, pz)] === 0 && B[I(px, y + 1, pz)] === ID.netherrack)) y--;
      if (y <= 60) continue; for (let dx = -2; dx <= 2; dx++)for (let dz = -2; dz <= 2; dz++)for (let dy = 0; dy >= -3; dy--) { if (Math.hypot(dx, dz, dy * .8) < 2.4 && rnd() < .8) { const xx = px + dx, zz = pz + dz; if (xx >= 0 && xx < 16 && zz >= 0 && zz < 16 && B[I(xx, y + dy, zz)] === 0) B[I(xx, y + dy, zz)] = ID.glowstone; } }
    }
    for (let x = 0; x < 16; x++)for (let z = 0; z < 16; z++) { for (let y = 33; y < 60; y++) if (B[I(x, y, z)] === ID.soul_sand && B[I(x, y + 1, z)] === 0 && rnd() < .06) { B[I(x, y + 1, z)] = ID.nether_wart_crop; M[I(x, y + 1, z)] = 7; } }
    let top = 0; for (let i = B.length - 1; i >= 0; i--) if (B[i]) { top = i >> 8; break; } c.top = top;
    const putL = (lx, y, lz, id, m = 0) => { if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= WH - 1) return; const i = I(lx, y, lz); B[i] = id; M[i] = m; const bl = BLOCKS[id]; if (bl && bl.tile) c.tiles.set(i, makeTile(bl.tile)); };
    const fill = (xa, ya, za, xb, yb, zb, id, m = 0) => { for (let y = ya; y <= yb; y++)for (let z = za; z <= zb; z++)for (let x = xa; x <= xb; x++)putL(x, y, z, id, m); };
    if (hash3(c.cx, 15, c.cz, this.seed + 3) < .07) {
      const y = 62; fill(5, y + 1, 0, 10, y + 6, 15, 0); fill(5, y, 0, 10, y, 15, ID.nether_bricks); for (let z = 0; z < 16; z++) { putL(5, y + 1, z, ID.fence_dark_oak); putL(10, y + 1, z, ID.fence_dark_oak); }
      fill(4, y - 4, 4, 11, y + 5, 11, ID.nether_bricks); fill(5, y + 1, 5, 10, y + 4, 10, 0); fill(6, y - 3, 6, 9, y - 1, 9, ID.nether_bricks);
      putL(7, y + 1, 7, ID.spawner); const sp = c.tiles.get(I(7, y + 1, 7)); if (sp) sp.mob = 'wraith'; putL(9, y + 1, 9, ID.chest, 2); const tc = c.tiles.get(I(9, y + 1, 9)); if (tc) tc.items = genLoot(rnd, 'nether', 6);
      fill(7, y + 1, 4, 8, y + 2, 4, 0); fill(7, y + 1, 11, 8, y + 2, 11, 0);
    }
  }
  genEnd(c) {
    const nz = this.nz, x0 = c.cx * 16, z0 = c.cz * 16, B = c.blocks, I = (x, y, z) => (y << 8) | (z << 4) | x; c.biome.fill(10); let top = 0;
    const pillars = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; pillars.push([Math.round(Math.cos(a) * 36), Math.round(Math.sin(a) * 36), 76 + ((i * 7) % 4) * 9]); }
    for (let z = 0; z < 16; z++)for (let x = 0; x < 16; x++) {
      const wx = x0 + x, wz = z0 + z, d = Math.hypot(wx, wz);
      if (d < 50) { const th = Math.floor((50 - d) * .5 + nz.a.n2(wx / 9, wz / 9) * 2); for (let y = 64 - th; y <= 64; y++)if (y > 1) { B[I(x, y, z)] = ID.end_stone; top = Math.max(top, y + 1); } }
      else if (d > 95) { const n = nz.b.fbm2(wx / 60, wz / 60, 2); if (n > .2) { const cy = 56 + Math.floor(nz.c.n2(wx / 80, wz / 80) * 14), t = Math.floor((n - .2) * 40) + 1; for (let y = cy - t; y <= cy; y++)if (y > 1) { B[I(x, y, z)] = ID.end_stone; top = Math.max(top, y + 1); } } }
      for (const [px, pz, ph] of pillars) if (Math.hypot(wx - px, wz - pz) <= 2.7) { for (let y = 60; y <= ph; y++)B[I(x, y, z)] = ID.obsidian; B[I(x, ph + 1, z)] = ID.bedrock; if (Math.abs(wx - px) === 0 && Math.abs(wz - pz) === 0) B[I(x, ph + 2, z)] = ID.fire; top = Math.max(top, ph + 3); }
    }
    c.top = Math.max(top, 70);
  }
}
