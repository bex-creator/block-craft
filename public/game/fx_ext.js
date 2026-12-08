'use strict';
/* =====================================================================
   FX / PERFORMANCE / AUDIO EXTENSION (loaded last)
   PERFORMANCE: hardware-aware first-run preset, live render-distance governor, nearest-first chunk
     scheduling (sorted once per frame), throttled unloading, particle emission budget.
   GRAPHICS: depth-aware underwater fog, warm golden-hour haze, rain haze (all uniform tweaks => ~zero cost).
   AUDIO: biome/time/depth ambience (birds, crickets, frogs, wind, cave rumble, lava crackle, waterfalls),
     distance-delayed thunder with sub-bass rumble.
   ===================================================================== */
/* ---------- chunk scheduling ---------- */
World.prototype.update = function (px, pz, rd, budget) {
  const t0 = performance.now(), pcx = Math.floor(px / 16), pcz = Math.floor(pz / 16); let reqs = 0;
  for (const [dx, dz] of this.ring(rd + 1)) {
    const cx = pcx + dx, cz = pcz + dz, k = cx + ',' + cz; if (this.chunks.has(k) || this.pending.has(k)) continue; this.pending.add(k);
    const p = this.fetch(cx, cz), push = d => { if (!this.disposed) this.genQueue.push({ cx, cz, data: d }); }; Promise.resolve(p).then(push, () => push(null)); if (++reqs >= 8) break;
  }
  const q = this.genQueue;
  if (q.length) {
    for (const e of q) e.d = (e.cx - pcx) ** 2 + (e.cz - pcz) ** 2; if (q.length > 1) q.sort((a, b) => b.d - a.d); // nearest at the end => O(1) pop
    let n = 0;
    while (q.length && (n === 0 || performance.now() - t0 < budget)) { const e = q.pop(); if (e.d > (rd + 4) ** 2) { this.pending.delete(e.cx + ',' + e.cz); continue; } this.genChunk(e); n++; if (n >= 4) break; }
  }
  const cand = [];
  for (const c of this.chunks.values()) {
    if (!c.dirty) continue; const d = (c.cx - pcx) ** 2 + (c.cz - pcz) ** 2; if (d > rd * rd + rd) continue;
    let ok = true; for (let k = 0; k < 4; k++) { const n = this.chunks.get((c.cx + (k === 0 ? -1 : k === 1 ? 1 : 0)) + ',' + (c.cz + (k === 2 ? -1 : k === 3 ? 1 : 0))); if (!n || !n.ready) { ok = false; break; } }
    if (ok) cand.push([c, d - (c.urgent ? 1e6 : 0)]);
  }
  cand.sort((a, b) => a[1] - b[1]); let urgentDone = 0;
  for (const [c] of cand) { if (performance.now() - t0 > budget && !(c.urgent && urgentDone < 4)) break; if (c.urgent) urgentDone++; this.meshChunk(c); }
  this._un = (this._un || 0) + 1;
  if (this._un % 6 === 0) { let un = 0; for (const c of this.chunks.values()) { const d = (c.cx - pcx) ** 2 + (c.cz - pcz) ** 2; if (d > (rd + 3) ** 2 + 2) { this.unloadChunk(c); if (++un >= 6) break; } } }
};
/* ---------- particle budget ---------- */
if (typeof Renderer !== 'undefined') {
  const _emit = Renderer.prototype.emit, _up = Renderer.prototype.updateParticles; let spent = 0;
  Renderer.prototype.emit = function () { const cap = G.fps < 28 ? 10 : G.fps < 45 ? 24 : 48; if (!CFG.particles || spent++ > cap) return; return _emit.apply(this, arguments); };
  Renderer.prototype.updateParticles = function (dt) { spent = 0; return _up.call(this, dt); };
  /* atmosphere: uniform-only polish */
  const _sky = Renderer.prototype.updateSky;
  Renderer.prototype.updateSky = function (time, rain, thunder, dim, under, lava, dt) {
    const r = _sky.call(this, time, rain, thunder, dim, under, lava, dt), U = this.U; if (!U || !U.uFogColor) return r;
    const fc = U.uFogColor.value;
    if (under && !lava) { const depth = clamp(SEA - this.cam.position.y, 0, 60), k = 1 - depth / 90; U.uFogFar.value = clamp(26 - depth * .32, 10, 26); fc.x *= k; fc.y *= (.55 + .45 * k); fc.z *= (.7 + .3 * k); }
    else if (dim === 0 && !lava) {
      const df = this.dayF, gold = clamp(1 - Math.abs(df - .42) * 5, 0, 1) * (1 - rain); // low sun
      if (gold > 0) { fc.x += .09 * gold; fc.y += .035 * gold; fc.z -= .03 * gold; }
      if (rain > 0) { U.uFogFar.value *= 1 - .22 * rain; U.uFogNear.value *= 1 - .3 * rain; fc.x = fc.x * (1 - .2 * rain) + .46 * .2 * rain; fc.y = fc.y * (1 - .2 * rain) + .5 * .2 * rain; fc.z = fc.z * (1 - .2 * rain) + .54 * .2 * rain; }
    }
    return r;
  };
}
/* ---------- hardware-aware presets + live governor ---------- */
{
  const boot = setInterval(() => {
    if (!G.rend || !G.ui || typeof applyCfg !== 'function') return; clearInterval(boot);
    let first = false; try { first = !localStorage.getItem('voxelands.cfg'); } catch (e) { }
    const cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4, weak = cores <= 4 || mem <= 4, strong = cores >= 8 && mem >= 8;
    G.hw = { cores, mem, tier: weak ? 'low' : strong ? 'high' : 'medium' };
    if (first) { CFG.gfx = weak ? 'low' : strong ? 'high' : 'medium'; CFG.rd = weak ? 5 : strong ? 9 : 7; if (weak) CFG.particles = true; saveCfg(); applyCfg(); }
  }, 250);
  let low = 0, high = 0;
  setInterval(() => {
    if (!G.running || G.paused || document.hidden) { low = high = 0; return; }
    const want = CFG.rd; if (!G.rdEff) G.rdEff = want; if (G.rdEff > want) G.rdEff = want;
    const fps = G.fps;
    if (fps < 30) { low++; high = 0; } else if (fps > 56) { high++; low = 0; } else { low = Math.max(0, low - 1); high = Math.max(0, high - 1); }
    if (low >= 2 && G.rdEff > 3) { G.rdEff--; low = 0; } else if (high >= 6 && G.rdEff < want) { G.rdEff++; high = 0; }
    G.updBudget = fps < 30 ? 4 : fps < 45 ? 5.5 : 7;
  }, 2000);
}
/* ---------- audio: environmental ambience + thunder ---------- */
if (typeof Sound !== 'undefined') {
  const _play = Sound.prototype.play;
  Sound.prototype.play = function (name, sub) {
    if (name === 'thunder' && this.ctx && G.lightD !== undefined) { const d = G.lightD; G.lightD = undefined; const delay = clamp(d / 70, .15, 4.5); setTimeout(() => { _play.call(this, 'thunder', sub); if (this.ctx) { this.noise(3.2, 110, 1.2, clamp(.4 - d / 220, .12, .4), 'lowpass', 60); this.tone(48, 28, 2.4, .12, 'sine', .1); } }, delay * 1000); return; }
    return _play.call(this, name, sub);
  };
  if (typeof Renderer !== 'undefined') { const _l = Renderer.prototype.lightning; Renderer.prototype.lightning = function (x, z) { const P = G.player; G.lightD = P ? Math.hypot(x - P.x, z - P.z) : 30; return _l.call(this, x, z); }; }
  let wf = null, env = { wfall: 0, shore: 0, key: '', under: false, cave: false, day: 1, y: 64, dim: 0 }, timers = {};
  const sample = () => {
    const P = G.player, W = G.world; if (!P || !W) return; const x = Math.floor(P.x), z = Math.floor(P.z), y = Math.floor(P.y);
    env.dim = W.dim; env.y = P.y; env.day = G.dayF; env.under = !!(G.rend && G.rend.under); const b = BI[W.biomeAt(x, z)]; env.key = b ? b.key : ''; env.bi = b;
    const sy = W.dim === 0 ? W.surfaceY(x, z) : 64; env.cave = W.dim === 0 && P.y < sy - 7; env.cb = env.cave ? W.caveBiomeAt(x, y, z) : -1;
    let fall = 0, still = 0; for (let dz = -6; dz <= 6; dz += 2)for (let dx = -6; dx <= 6; dx += 2)for (let dy = -3; dy <= 4; dy++) { if (W.get(x + dx, y + dy, z + dz) === WATER) { if (W.getMeta(x + dx, y + dy, z + dz) >= 8) fall++; else still++; } }
    env.wfall = Math.min(1, fall / 7); env.shore = Math.min(1, still / 40) * (env.cave ? .5 : 1);
  };
  const chirp = (s, base, n, vol) => { for (let i = 0; i < n; i++) s.tone(base * (1 + Math.random() * .25), base * (1.25 + Math.random() * .4), .07 + Math.random() * .05, vol, 'sine', i * (.09 + Math.random() * .05)); };
  setInterval(() => {
    const s = snd; if (!s || !s.ctx || s.ctx.state !== 'running' || !G.running || G.paused || !G.world) return;
    sample(); const c = s.ctx, t = c.currentTime;
    if (!wf && s.ambBus) { const src = s.loopNoise(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; const g = c.createGain(); g.gain.value = 0; src.connect(lp); lp.connect(g); g.connect(s.ambBus); wf = { g, lp }; }
    if (wf) { wf.g.gain.setTargetAtTime(env.under ? .02 : env.wfall * .2 + env.shore * .035, t, .5); wf.lp.frequency.setTargetAtTime(500 + env.wfall * 1100, t, .5); }
    const due = (k, lo, hi) => { timers[k] = (timers[k] === undefined ? Math.random() * 3 : timers[k]) - .1; if (timers[k] <= 0) { timers[k] = lo + Math.random() * (hi - lo); return true; } return false; };
    const b = env.bi || {}, key = env.key, day = env.day > .45, out = !env.cave && !env.under && env.dim === 0, snow = b.snow, forest = b.trees && b.td > .03;
    if (out && day && G.rain < .3) {
      if (forest && due('bird', 2.5, 8)) chirp(s, 2300 + Math.random() * 1500, 2 + (Math.random() * 3 | 0), .018);
      else if (!forest && !snow && /plains|meadow|steppe|savanna|cherry|flower/.test(key) && due('bird2', 6, 16)) chirp(s, 2800, 2, .012);
      if (/jungle/.test(key) && due('jung', 3, 8)) { chirp(s, 1500, 3, .02); s.tone(900, 500, .25, .02, 'sawtooth', .35); }
      if (/swamp|glowfen|mangrove/.test(key) && due('frog', 4, 10)) { s.tone(140, 210, .13, .05, 'sine'); s.tone(150, 220, .13, .05, 'sine', .2); }
      if (/desert|badlands/.test(key) && due('dwind', 8, 20)) s.noise(2.2, 700, .4, .035, 'bandpass', 1200);
    }
    if (out && !day && G.rain < .3 && !snow) {
      if (due('cricket', 1.5, 3.5)) for (let i = 0; i < 5; i++) s.tone(4300, 4300, .035, .007, 'square', i * .06);
      if (/swamp|glowfen|mangrove|jungle/.test(key) && due('frogn', 3, 7)) { s.tone(120, 190, .15, .06, 'sine'); s.tone(125, 200, .15, .06, 'sine', .22); }
      if (/forest|taiga|dark|pale/.test(key) && due('owl', 14, 32)) { s.tone(420, 380, .35, .035, 'sine'); s.tone(400, 340, .45, .035, 'sine', .5); }
    }
    if (out && (env.y > 92 || /peaks|slopes|windswept|spires|grove/.test(key)) && due('wind', 7, 16)) s.noise(2.8, 450, .6, .06, 'bandpass', 900);
    if (out && /volcanic/.test(key) && due('lava', 1.2, 3)) { s.noise(.25, 3000, .8, .03, 'highpass'); if (Math.random() < .3) s.tone(55, 40, .9, .07, 'sine'); }
    if (env.cave) {
      if (due('rumble', 22, 55)) s.noise(3.5, 90, 1, .1, 'lowpass', 50);
      const cb = env.cb, K = cb >= 0 ? BI[cb].key : '';
      if (K === 'deep_dark' && due('heart', 3.5, 5)) { s.tone(52, 46, .22, .12, 'sine'); s.tone(52, 46, .22, .1, 'sine', .3); }
      else if (K === 'sulfur_caves' && due('bubble', 1.5, 4)) s.tone(220, 520, .1, .03, 'sine');
      else if (K === 'lush_caves' && due('lushdrip', 2.5, 6)) s.drip();
      else if (due('cdrip', 5, 14)) s.drip();
      if (env.wfall > .2 || env.shore > .1) if (due('echo', 8, 18)) s.noise(1.6, 800, .5, .03, 'bandpass', 500);
    }
    if (env.under && due('bubbles', 2, 5)) for (let i = 0; i < 3; i++) s.tone(300 + Math.random() * 300, 700 + Math.random() * 400, .08, .03, 'sine', i * .12);
  }, 100);
}
