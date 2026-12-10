'use strict';
/* =====================================================================
   CHUNK STREAMING ENGINE (loaded after fx_ext.js — replaces World.prototype.update)
   - terrain generation AND chunk meshing run in a Web Worker pool (gen_worker.js): the render thread only
     installs finished chunks and uploads geometry, so entering new terrain no longer freezes the game
   - direction-aware priority queue (nearby first, then what the player is walking towards)
   - bounded pipeline (no request floods), duplicate-request protection, stale-request cancellation
   - pristine chunk cache: re-entering terrain that was never edited skips regeneration
   - pooled transfer buffers, typed-array mesher, no per-frame string/array allocation on the hot path
   - graceful fallback to the original single-thread path if workers are unavailable
   ===================================================================== */
const Stream = (() => {
  const S = { workers: [], ok: false, inited: false, wid: 0, jobId: 1, jobs: new Map(), worlds: new Map(), pool: [], slots: 0, stats: { genN: 0, genMs: 0, genAvg: 0, meshN: 0, meshMs: 0, meshAvg: 0, cacheHits: 0, installMs: 0, updMs: 0, updMax: 0, syncGen: 0, workerErrors: 0 } };
  const base = (document.currentScript && document.currentScript.src ? document.currentScript.src : location.href).replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const PER_WORKER = 2, PBN = 18 * 18 * WH, CACHE_MAX = 96;
  S.init = () => {
    if (S.inited) return; S.inited = true;
    if (typeof Worker === 'undefined' || /[?&]noworkers/.test(location.search)) return;
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1));
    for (let i = 0; i < n; i++) {
      try {
        const w = new Worker(base + 'gen_worker.js?v=7'), wk = { w, id: i, inflight: 0, ready: false, failed: false, inited: new Set() };
        w.onmessage = ev => S.onMsg(wk, ev.data);
        w.onerror = ev => { console.warn('[stream] worker failed:', ev && ev.message); S.stats.workerErrors++; wk.failed = true; S.rescue(wk); };
        S.workers.push(wk);
      } catch (e) { console.warn('[stream] cannot start worker', e); }
    }
    S.refresh();
  };
  S.refresh = () => { const live = S.workers.filter(w => !w.failed).length; S.ok = live > 0; S.slots = live * PER_WORKER; };
  S.rescue = wk => { for (const [id, j] of [...S.jobs]) if (j.wk === wk) { S.jobs.delete(id); try { j.cb({ err: 'worker failed' }); } catch (e) { console.error(e); } } wk.inflight = 0; S.refresh(); };
  S.free = () => { let b = null; for (const wk of S.workers) if (!wk.failed && wk.inflight < PER_WORKER && (!b || wk.inflight < b.inflight)) b = wk; return b; };
  S.busy = () => { let n = 0; for (const wk of S.workers) n += wk.inflight; return n; };
  S.send = (wk, world, msg, tr, cb) => {
    if (!world.wid) world.wid = ++S.wid;
    if (!wk.inited.has(world.wid)) {
      for (const [wid, w] of S.worlds) if (w.disposed) { S.worlds.delete(wid); for (const k of S.workers) { k.inited.delete(wid); try { k.w.postMessage({ k: 'drop', wid }); } catch (e) { } } }
      S.worlds.set(world.wid, world); wk.inited.add(world.wid);
      wk.w.postMessage({ k: 'init', wid: world.wid, seed: world.seed, dim: world.dim, genV: world.genV, biomeScale: world.bScale });
    }
    const id = S.jobId++; msg.id = id; msg.wid = world.wid; wk.inflight++; S.jobs.set(id, { wk, cb });
    wk.w.postMessage(msg, tr || []);
  };
  S.onMsg = (wk, m) => {
    if (m.k === 'ready') { wk.ready = true; return; }
    const j = S.jobs.get(m.id); if (!j) return; S.jobs.delete(m.id); wk.inflight = Math.max(0, wk.inflight - 1); j.cb(m);
  };
  S.snapshot = W => {
    const st = W && W.st; if (!st) return { loaded: 0, generating: 0, queued: 0, meshing: 0, installQ: 0 };
    return { loaded: W.chunks.size, generating: st.fetching + st.gen + st.genWait.length, queued: Math.max(0, st.want.length - st.wi), meshing: st.meshFly + st.meshWaiting, installQ: st.ready.length, cache: st.cache.size, workers: S.workers.filter(w => !w.failed).length };
  };

  const newState = w => ({ pcx: NaN, pcz: NaN, rd: 0, lx: 0, lz: 0, vx: 0, vz: 0, want: [], wi: 0, fetching: 0, gen: 0, genWait: [], ready: [], meshFly: 0, meshWaiting: 0, rescan: true, cache: new Map(), cand: [], frame: 0, noAsyncMesh: false });
  const bias = (st, cx, cz) => { const dx = cx - st.pcx, dz = cz - st.pcz, m = Math.hypot(st.vx, st.vz); let d = dx * dx + dz * dz; if (m > .05) d -= 1.5 * (dx * st.vx + dz * st.vz) / m; return d <= 4 ? d - 100 : d; };

  function startFetch(w, e) {
    const st = w.st, k = e.k, cx = e.cx, cz = e.cz; w.pending.add(k); st.fetching++;
    let p; try { p = Promise.resolve(w.fetch(cx, cz)); } catch (err) { p = Promise.resolve(null); }
    p.then(d => d, () => null).then(d => {
      st.fetching--; if (w.disposed) return;
      if (d && d.blocks) { st.ready.push({ cx, cz, k, data: d }); return; }
      const cg = st.cache.get(k); if (cg) { st.cache.delete(k); S.stats.cacheHits++; st.ready.push({ cx, cz, k, gen: cg }); return; }
      st.genWait.push({ cx, cz, k }); pumpGen(w);
    });
  }
  function pumpGen(w) {
    const st = w.st; if (w.disposed) return;
    if (!S.ok) { while (st.genWait.length) { const e = st.genWait.pop(); st.ready.push({ cx: e.cx, cz: e.cz, k: e.k, sync: true }); } return; }
    while (st.genWait.length) {
      if (st.meshWaiting && S.busy() >= S.slots - 1) break; // keep one slot free for visible meshing work
      const wk = S.free(); if (!wk) break;
      let bi = 0, bd = 1e18; for (let i = 0; i < st.genWait.length; i++) { const e = st.genWait[i], d = bias(st, e.cx, e.cz); if (d < bd) { bd = d; bi = i; } }
      const e = st.genWait.splice(bi, 1)[0], dd = (e.cx - st.pcx) ** 2 + (e.cz - st.pcz) ** 2;
      if (dd > (st.rd + 4) ** 2) { w.pending.delete(e.k); continue; } // player moved away while it waited
      st.gen++;
      S.send(wk, w, { k: 'gen', cx: e.cx, cz: e.cz }, null, m => {
        st.gen--; if (w.disposed) return;
        if (m.err) { st.ready.push({ cx: e.cx, cz: e.cz, k: e.k, sync: true }); pumpGen(w); return; }
        S.stats.genN++; S.stats.genMs += m.ms; S.stats.genAvg = S.stats.genAvg * .9 + m.ms * .1;
        st.ready.push({ cx: e.cx, cz: e.cz, k: e.k, gen: m }); pumpGen(w);
      });
    }
  }
  function dispatchMesh(w, c, wk) {
    const st = w.st;
    if (c.lightDirty) { w.relight(c); c.lightDirty = false; }
    const buf = S.pool.pop() || { pb: new Uint16Array(PBN), pm: new Uint8Array(PBN), pl: new Uint8Array(PBN) };
    const H = w.mesher.gather(c, buf.pb, buf.pm, buf.pl);
    c.dirty = false; c.urgent = false; const seq = c.mseq = (c.mseq | 0) + 1; st.meshFly++;
    S.send(wk, w, { k: 'mesh', pb: buf.pb, pm: buf.pm, pl: buf.pl, H, biome: c.biome, wt: c.wt }, [buf.pb.buffer, buf.pm.buffer, buf.pl.buffer], m => {
      st.meshFly--;
      if (m.err) { S.stats.workerErrors++; console.warn('[stream] mesh worker error', m.err); st.noAsyncMesh = true; c.dirty = true; return; }
      if (S.pool.length < 8) S.pool.push({ pb: m.pb, pm: m.pm, pl: m.pl });
      S.stats.meshN++; S.stats.meshMs += m.ms; S.stats.meshAvg = S.stats.meshAvg * .9 + m.ms * .1;
      if (w.disposed || w.chunks.get(c.cx + ',' + c.cz) !== c || c.mseq !== seq) return; // chunk unloaded or re-meshed since: stale result
      w.stats.mesh++; if (w.onMesh) w.onMesh(c, { solid: Bucket.toGeom(m.solid), trans: Bucket.toGeom(m.trans), water: Bucket.toGeom(m.water) });
    });
  }

  /* original unload + pristine cache (never-edited generated chunks keep their arrays for fast re-entry) */
  const _unload = World.prototype.unloadChunk;
  World.prototype.unloadChunk = function (c) {
    const st = this.st;
    if (st && c.gen && !c.em && !c.mod && !this.disposed) {
      const k = c.cx + ',' + c.cz; st.cache.delete(k);
      st.cache.set(k, { blocks: c.blocks, meta: c.meta, hm: c.hm, wt: c.wt, biome: c.biome, top: c.top, spawns: [], tiles: Array.from(c.tiles.entries()) });
      if (st.cache.size > CACHE_MAX) st.cache.delete(st.cache.keys().next().value);
    }
    c.mseq = (c.mseq | 0) + 1; // invalidate any in-flight mesh job
    return _unload.call(this, c);
  };

  World.prototype.update = function (px, pz, rd, budget) {
    S.init(); const tU0 = performance.now();
    const st = this.st || (this.st = newState(this)), t0 = performance.now(), pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16);
    st.frame++;
    /* --- player motion (smoothed heading for look-ahead loading) --- */
    const mx = px - st.lx, mz = pz - st.lz; st.lx = px; st.lz = pz;
    if (mx * mx + mz * mz > 400) { st.vx = st.vz = 0; st.rescan = true; } else { st.vx = st.vx * .9 + mx; st.vz = st.vz * .9 + mz; }
    /* --- priority list (rebuilt only when the player changes chunk / render distance) --- */
    if (pcx !== st.pcx || pcz !== st.pcz || rd !== st.rd || st.rescan || (st.frame % 45 === 0 && st.wi >= st.want.length && this.pending.size === 0)) {
      st.pcx = pcx; st.pcz = pcz; st.rd = rd; st.rescan = false;
      const m = Math.hypot(st.vx, st.vz), ux = m > .05 ? st.vx / m : 0, uz = m > .05 ? st.vz / m : 0, want = st.want; want.length = 0;
      for (const r of this.ring(rd + 1)) {
        const cx = pcx + r[0], cz = pcz + r[1], k = cx + ','; const key = k + cz; if (this.chunks.has(key) || this.pending.has(key)) continue;
        want.push({ cx, cz, k: key, p: r[2] <= 4 ? r[2] - 100 : r[2] - 1.5 * (r[0] * ux + r[1] * uz) });
      }
      want.sort((a, b) => a.p - b.p); st.wi = 0;
    }
    /* --- bounded request pipeline --- */
    const maxF = (typeof G !== 'undefined' && G.guest) ? 6 : 8, lim = (rd + 1) * (rd + 1) + rd + 1;
    while (st.fetching < maxF && st.wi < st.want.length && this.pending.size < 28) {
      const e = st.want[st.wi++]; if (this.chunks.has(e.k) || this.pending.has(e.k)) continue;
      if ((e.cx - pcx) ** 2 + (e.cz - pcz) ** 2 > lim) continue; startFetch(this, e);
    }
    /* --- install finished chunks (time-sliced, nearest first) --- */
    if (!S.ok && st.genWait.length) pumpGen(this);
    let n = 0, maxInstall = S.ok ? 6 : 2;
    while (st.ready.length && n < maxInstall && (n === 0 || performance.now() - t0 < budget)) {
      let bi = 0, bd = 1e18; for (let i = 0; i < st.ready.length; i++) { const e = st.ready[i], d = bias(st, e.cx, e.cz); if (d < bd) { bd = d; bi = i; } }
      const e = st.ready.splice(bi, 1)[0];
      if ((e.cx - pcx) ** 2 + (e.cz - pcz) ** 2 > (rd + 4) ** 2) { this.pending.delete(e.k); continue; }
      if (e.sync) S.stats.syncGen++;
      const ti = performance.now(); this.genChunk(e); S.stats.installMs = S.stats.installMs * .9 + (performance.now() - ti) * .1; n++;
      if (e.sync && !S.ok) break; // a synchronous generation is expensive: one per frame
    }
    /* --- meshing: urgent (player edits) synchronously, everything else in the worker pool --- */
    const cand = st.cand; cand.length = 0; const rr = rd * rd + rd;
    for (const c of this.chunks.values()) {
      if (!c.dirty) continue; const dx = c.cx - pcx, dz = c.cz - pcz, d = dx * dx + dz * dz; if (d > rr) continue;
      const ch = this.chunks; let ok = true;
      for (let k = 0; k < 4 && ok; k++) { const nb = ch.get((c.cx + (k === 0 ? -1 : k === 1 ? 1 : 0)) + ',' + (c.cz + (k === 2 ? -1 : k === 3 ? 1 : 0))); if (!nb || !nb.ready) ok = false; }
      if (ok) { c.ms = c.urgent ? d - 1e6 : bias(st, c.cx, c.cz) + (d > 4 ? 0 : -100); cand.push(c); }
    }
    let waiting = 0;
    if (cand.length) {
      if (cand.length > 1) cand.sort((a, b) => a.ms - b.ms);
      let urgentDone = 0, asyncDone = 0; const useW = S.ok && !st.noAsyncMesh;
      for (const c of cand) {
        if (c.urgent) { if (urgentDone < 4 || performance.now() - t0 <= budget) { urgentDone++; this.meshChunk(c); c.mseq = (c.mseq | 0) + 1; } else waiting++; continue; }
        if (useW) {
          const wk = (asyncDone < 4 && performance.now() - t0 < budget + 4) ? S.free() : null;
          if (wk) { dispatchMesh(this, c, wk); asyncDone++; } else waiting++;
        } else { if (performance.now() - t0 > budget) { waiting++; continue; } this.meshChunk(c); }
      }
    }
    st.meshWaiting = waiting;
    pumpGen(this);
    /* --- unload far chunks (throttled) --- */
    if (st.frame % 6 === 0) { let un = 0; const lim2 = (rd + 3) ** 2 + 2; for (const c of this.chunks.values()) { const d = (c.cx - pcx) ** 2 + (c.cz - pcz) ** 2; if (d > lim2) { this.unloadChunk(c); if (++un >= 6) break; } } }
    const du = performance.now() - tU0; S.stats.updMs = S.stats.updMs * .95 + du * .05; S.stats.updMax = Math.max(S.stats.updMax * .995, du);
  };

  S.Bucket = Bucket;
  return S;
})();
