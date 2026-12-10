'use strict';
/* =====================================================================
   DEVELOPER PERFORMANCE MONITOR (F4 or Settings -> Performance monitor)
   FPS, frame-time percentiles, chunk pipeline, draw calls, memory, peers, RTT, traffic.
   Costs nothing while hidden.
   ===================================================================== */
{
  const el = document.getElementById('perf'); let on = false, raf = 0, last = 0, acc = 0, shown = 0, long = 0, vis = 0, visT = 0, bytes = { tx: 0, rx: 0, t: 0, txr: 0, rxr: 0 };
  const ring = new Float32Array(180); let ri = 0, rn = 0;
  try { if ('PerformanceObserver' in window) new PerformanceObserver(l => { long += l.getEntries().length; }).observe({ entryTypes: ['longtask'] }); } catch (e) { }
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4();
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : (n / 1024).toFixed(0) + ' KB';
  function visible() {
    const R = G.rend, W = G.world; if (!R || !W) return 0; R.cam.updateMatrixWorld(); pm.multiplyMatrices(R.cam.projectionMatrix, R.cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    let n = 0; for (const c of W.chunks.values()) { const m = c.meshes; if (m && ((m.solid && fr.intersectsObject(m.solid)) || (m.trans && fr.intersectsObject(m.trans)) || (m.water && fr.intersectsObject(m.water)))) n++; } return n;
  }
  function draw() {
    const W = G.world, R = G.rend, net = G.net, S = Stream, sn = Stream.snapshot(W), n = rn, a = [], now = performance.now();
    for (let i = 0; i < n; i++) a.push(ring[i]); a.sort((x, y) => x - y); const avg = a.reduce((s, v) => s + v, 0) / (n || 1), p95 = a[Math.floor(n * .95)] || 0, mx = a[n - 1] || 0;
    if (now - visT > 500) { visT = now; vis = visible(); }
    if (now - bytes.t > 1000) { const dt = (now - bytes.t) / 1000; bytes.txr = (net.stats.tx - bytes.tx) / dt; bytes.rxr = (net.stats.rx - bytes.rx) / dt; bytes.tx = net.stats.tx; bytes.rx = net.stats.rx; bytes.t = now; }
    const info = R && R.r ? R.r.info : null, mem = performance.memory;
    const rows = [
      'FPS ' + (avg ? (1000 / avg).toFixed(0) : '-') + '   frame ' + avg.toFixed(1) + ' ms  p95 ' + p95.toFixed(1) + '  max ' + mx.toFixed(1) + '  long tasks ' + long,
      'Chunks loaded ' + sn.loaded + '  visible ' + vis + '  generating ' + sn.generating + '  mesh jobs ' + sn.meshing,
      'Queue: pending ' + sn.queued + '  install ' + sn.installQ + '  cache ' + (sn.cache || 0) + '  workers ' + (sn.workers || 0) + (S.ok ? '' : ' (fallback: main thread)'),
      'Main-thread chunk update avg ' + S.stats.updMs.toFixed(2) + ' ms  peak ' + S.stats.updMax.toFixed(1) + ' ms',
      'Worker gen ' + S.stats.genAvg.toFixed(0) + ' ms  mesh ' + S.stats.meshAvg.toFixed(1) + ' ms  install ' + S.stats.installMs.toFixed(1) + ' ms  cache hits ' + S.stats.cacheHits,
      info ? 'GPU: draw calls ' + info.render.calls + '  tris ' + (info.render.triangles / 1000).toFixed(0) + 'k  geometries ' + info.memory.geometries + '  textures ' + info.memory.textures : '',
      mem ? 'JS heap ' + kb(mem.usedJSHeapSize) + ' / ' + kb(mem.jsHeapSizeLimit) : 'JS heap n/a (Chromium only)',
      'Net: ' + net.state + (net.role ? ' (' + net.role + ')' : '') + '  peers ' + net.openPeers.length + '  RTT ' + (net.rtt ? net.rtt.toFixed(0) + ' ms' : '-') + (net.relay ? '  via TURN relay' : ''),
      'Traffic: ↑ ' + kb(bytes.txr) + '/s  ↓ ' + kb(bytes.rxr) + '/s   total ↑ ' + kb(net.stats.tx) + '  ↓ ' + kb(net.stats.rx),
    ];
    el.textContent = rows.filter(Boolean).join('\n');
  }
  function loop(t) {
    if (!on) return; raf = requestAnimationFrame(loop); if (last) { const d = t - last; ring[ri] = d; ri = (ri + 1) % ring.length; if (rn < ring.length) rn++; acc += d; } last = t;
    if (t - shown > 500) { shown = t; draw(); }
  }
  G.togglePerf = v => {
    on = v === undefined ? !on : !!v; el.classList.toggle('hidden', !on); const cb = document.getElementById('st-perf'); if (cb) cb.checked = on;
    try { localStorage.setItem('vx_perf', on ? '1' : '0'); } catch (e) { } cancelAnimationFrame(raf); last = 0; if (on) { rn = ri = 0; long = 0; raf = requestAnimationFrame(loop); }
  };
  window.addEventListener('keydown', e => { if (e.code === 'F4') { e.preventDefault(); G.togglePerf(); } });
  const cb = document.getElementById('st-perf'); if (cb) cb.addEventListener('change', () => G.togglePerf(cb.checked));
  try { if (localStorage.getItem('vx_perf') === '1') G.togglePerf(true); } catch (e) { }
}
