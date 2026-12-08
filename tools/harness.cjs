// Headless engine harness: loads the classic scripts into one shared scope and exercises world generation.
const vm = require('vm'), fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'public', 'game');
const ctx2d = new Proxy({}, { get: (t, k) => k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4096) }) : k === 'createImageData' ? () => ({ data: new Uint8ClampedArray(4096) }) : k === 'measureText' ? () => ({ width: 5 }) : (() => ctx2d), set: () => true });
const canvas = () => ({ width: 16, height: 16, getContext: () => ctx2d, style: {}, toDataURL: () => '', addEventListener() {} });
const el = () => ({ style: {}, classList: { add() {}, remove() {}, contains() { return false; } }, addEventListener() {}, appendChild() {}, getContext: () => ctx2d, querySelectorAll: () => [] });
const sandbox = { console, Math, Date, performance, setTimeout, clearTimeout, setInterval, Uint8Array, Uint16Array, Int16Array, Int8Array, Float32Array, Uint32Array, Int32Array, Map, Set, JSON, Promise, Object, Array, String, Number, Symbol, Error, RegExp, Infinity, NaN, parseInt, parseFloat, isNaN, btoa: s => Buffer.from(s, 'binary').toString('base64'), atob: s => Buffer.from(s, 'base64').toString('binary'),
  document: { createElement: t => t === 'canvas' ? canvas() : el(), getElementById: () => el(), addEventListener() {}, body: el(), querySelectorAll: () => [], readyState: 'loading' },
  window: { addEventListener() {}, innerWidth: 800, innerHeight: 600 }, localStorage: { getItem: () => null, setItem() {} }, navigator: { hardwareConcurrency: 4 }, Image: function () { }, requestAnimationFrame() {}, indexedDB: undefined };
sandbox.globalThis = sandbox; sandbox.window.document = sandbox.document;
sandbox.self = sandbox; vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(dir,'three.min.js'),'utf8'), sandbox, {filename:'three.min.js'}); sandbox.THREE = sandbox.THREE || sandbox.window.THREE;
const files = (process.env.FILES || 'utils.js,blocks.js,blocks_ext.js,recipes.js,content_ext.js,world.js,biomes.js,worldgen.js,structures.js,terrain_ext.js,structures_ext.js').split(',');
// Concatenate so top-level const/class declarations share one lexical scope exactly like browser classic scripts.
let src = ''; for (const f of files) src += '\n;/*FILE ' + f + '*/\n' + fs.readFileSync(path.join(dir, f), 'utf8').replace(/^'use strict';/, '');
src += `\n;globalThis.__X = { Redstone: typeof Redstone !== "undefined" ? Redstone : null, Mob: typeof Mob !== "undefined" ? Mob : null, G: typeof G !== "undefined" ? G : null, MOBDEF: typeof MOBDEF !== "undefined" ? MOBDEF : null, PROF_TRADES: typeof PROF_TRADES !== "undefined" ? PROF_TRADES : {}, Chunk, World, ID, BLOCKS, BI, BIOME, SEA, WH, WATER, LAVA, OPQ, SOL, hash3, Noise, LOOT, BT };`;
vm.runInContext(src, sandbox, { filename: 'bundle.js' });
module.exports = sandbox.__X;
