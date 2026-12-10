'use strict';
/* =====================================================================
   VOXELANDS WORKER — terrain generation + chunk meshing off the main thread.
   Loads the very same game scripts as the page (so the output is bit-identical to the
   main-thread implementation), with the DOM / WebGL parts stubbed out.
   ===================================================================== */
{
  const noop = () => { };
  const mkCtx = () => new Proxy({}, {
    get(o, k) { if (k === 'getImageData' || k === 'createImageData') return (a, b, c, d) => ({ data: new Uint8ClampedArray(((typeof a === 'number' && c === undefined) ? a * b : (c || 16) * (d || 16)) * 4) }); return k in o ? o[k] : noop; },
    set(o, k, v) { o[k] = v; return true; }
  });
  const stubObj = () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : noop), set: (o, k, v) => { o[k] = v; return true; } });
  self.document = { getElementById: () => null, createElement: () => ({ width: 16, height: 16, getContext: () => mkCtx(), toDataURL: () => '' }), addEventListener: noop };
  self.window = self;
  self.THREE = new Proxy(function () { }, { get: (o, k) => (k === 'prototype' ? {} : function () { return stubObj(); }) });
  self.G = { fps: 60 };
}
{
  const base = self.location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
  const files = ['utils', 'blocks', 'blocks_ext', 'recipes', 'content_ext', 'world', 'biomes', 'worldgen', 'structures', 'terrain_ext', 'structures_ext', 'redstone'];
  importScripts.apply(self, files.map(f => base + f + '.js?v=7'));
}

/* the atlas layout (rows) is normally set when the main thread paints the atlas: derive the same value here so tile UVs match */
AR = Math.ceil(TEXNAMES.length / AC);

const worlds = new Map(); // wid -> World (generator only: no rendering, no chunks kept)
let mesher = null;

self.onmessage = e => {
  const m = e.data;
  try {
    switch (m.k) {
      case 'init': worlds.set(m.wid, new World(m.seed, m.dim, { genV: m.genV, biomeScale: m.biomeScale })); break;
      case 'drop': worlds.delete(m.wid); break;
      case 'gen': {
        const w = worlds.get(m.wid); if (!w) { self.postMessage({ k: 'gen', id: m.id, err: 'no world' }); break; }
        const t0 = performance.now(), c = new Chunk(m.cx, m.cz); w.generate(c);
        const tiles = Array.from(c.tiles.entries());
        self.postMessage({ k: 'gen', id: m.id, ms: performance.now() - t0, blocks: c.blocks, meta: c.meta, hm: c.hm, wt: c.wt, biome: c.biome, top: c.top, spawns: c.spawns, tiles }, [c.blocks.buffer, c.meta.buffer, c.hm.buffer, c.wt.buffer, c.biome.buffer]);
        break;
      }
      case 'mesh': {
        if (!mesher) mesher = new Mesher(null);
        const t0 = performance.now();
        mesher.mesh({ biome: m.biome, wt: m.wt }, m.pb, m.pm, m.pl, m.H);
        const solid = mesher.sb.pack(), trans = mesher.tb.pack(), water = mesher.wb.pack(), tr = [m.pb.buffer, m.pm.buffer, m.pl.buffer];
        for (const g of [solid, trans, water]) if (g) tr.push(g.p.buffer, g.u.buffer, g.l.buffer, g.i.buffer);
        self.postMessage({ k: 'mesh', id: m.id, ms: performance.now() - t0, solid, trans, water, pb: m.pb, pm: m.pm, pl: m.pl }, tr);
        break;
      }
    }
  } catch (err) {
    self.postMessage({ k: m.k, id: m.id, err: String(err && err.stack || err) });
  }
};
self.postMessage({ k: 'ready' });
