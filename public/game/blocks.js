'use strict';
/* =====================================================================
   BLOCKS, ITEMS, PROCEDURAL TEXTURES (texture atlas), ICONS
   ===================================================================== */
const TEXNAMES = [], TEXIDX = {}, TEXFN = {};
function hash32(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function hx(c) { if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
function shade(c, k) { const q = hx(c); return '#' + q.map(v => clamp(Math.round(v * k), 0, 255).toString(16).padStart(2, '0')).join(''); }
function T(n, f) { if (!(n in TEXIDX)) { TEXIDX[n] = TEXNAMES.length; TEXNAMES.push(n); } if (f) TEXFN[n] = f; return TEXIDX[n]; }
class Painter {
  constructor(n) { this.d = new Uint8ClampedArray(1024); this.r = rng32(hash32(n)); }
  px(x, y, c, k = 1, a = 255) { x |= 0; y |= 0; if (x < 0 || y < 0 || x > 15 || y > 15) return; const o = (y * 16 + x) * 4, q = typeof c === 'string' ? hx(c) : c; this.d[o] = q[0] * k; this.d[o + 1] = q[1] * k; this.d[o + 2] = q[2] * k; this.d[o + 3] = a; }
  fill(c, amp = 10) { const q = hx(c), st = Math.max(1, amp / 2.2); for (let i = 0; i < 256; i++) { const n = Math.round(((this.r() - .5) * 2 * amp) / st) * st, o = i * 4; this.d[o] = q[0] + n; this.d[o + 1] = q[1] + n; this.d[o + 2] = q[2] + n; this.d[o + 3] = 255; } }
  rect(x, y, w, h, c, k = 1, a = 255) { for (let j = 0; j < h; j++)for (let i = 0; i < w; i++)this.px(x + i, y + j, c, k, a); }
  dots(c, n, k0 = .8, k1 = 1.2) { for (let i = 0; i < n; i++)this.px(this.r() * 16, this.r() * 16, c, k0 + this.r() * (k1 - k0)); }
  sprite(rows, pal) { for (let y = 0; y < 16; y++) { const row = rows[y] || ''; for (let x = 0; x < 16; x++) { const ch = row[x]; if (ch && ch !== '.' && pal[ch]) this.px(x, y, pal[ch]); } } }
}
const mk = (n, base, amp, post) => T(n, p => { p.fill(base, amp); if (post) post(p); });
const brick = (n, b, m) => T(n, p => { p.fill(b, 10); for (let y = 0; y < 16; y++) { if (y % 4 === 3) for (let x = 0; x < 16; x++)p.px(x, y, m); else { const off = (Math.floor(y / 4) % 2) * 4; for (let x = off; x < 16 + off; x += 8)p.px(x % 16, y, m); } } });
const planksT = (n, b) => T(n, p => { p.fill(b, 7); for (let y = 3; y < 16; y += 4)for (let x = 0; x < 16; x++)p.px(x, y, b, .72); for (let y = 0; y < 16; y += 4) { const x = (y * 5 + 3) % 16; p.px(x, y, b, .8); p.px(x, y + 1, b, .8); p.px(x, y + 2, b, .8); } });
const logS = (n, b) => T(n, p => { for (let x = 0; x < 16; x++) { const k = .78 + ((x * 7) % 5) * .07; for (let y = 0; y < 16; y++)p.px(x, y, b, k * (.9 + p.r() * .2)); } });
const logT = (n, rim, wood) => T(n, p => { for (let y = 0; y < 16; y++)for (let x = 0; x < 16; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); p.px(x, y, d > 6.5 ? rim : (Math.floor(d) % 2 ? wood : shade(wood, .85)), .92 + p.r() * .16); } });
const leavesT = (n, b) => T(n, p => { for (let i = 0; i < 256; i++) { if (p.r() < .16) continue; p.px(i & 15, i >> 4, b, .72 + p.r() * .5); } });
const oreT = (n, c, s = 6, base = '#7e7e7e') => T(n, p => { p.fill(base, 8); p.dots(shade(base, .85), 12); for (let i = 0; i < s; i++) { const cx = 1 + p.r() * 12 | 0, cy = 1 + p.r() * 12 | 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (p.r() < .85) p.px(cx + dx, cy + dy, c, .85 + p.r() * .3); } });
const plantT = (n, fn) => T(n, p => { fn(p); });
function stem(p, x, c, y0 = 15, y1 = 6) { for (let y = y0; y >= y1; y--)p.px(x + (y % 5 === 0 ? 1 : 0), y, c, .9 + p.r() * .2); }

/* ---------- custom textures ---------- */
T('cobblestone', p => { p.fill('#777', 10); for (let i = 0; i < 12; i++) { const x = p.r() * 14 | 0, y = p.r() * 14 | 0, k = .65 + p.r() * .6; p.rect(x, y, 2 + (p.r() * 3 | 0), 2 + (p.r() * 2 | 0), '#808080', k); } for (let i = 0; i < 40; i++) p.px(p.r() * 16, p.r() * 16, '#444', .8); });
T('mossy_cobblestone', p => { TEXFN.cobblestone(p); for (let i = 0; i < 50; i++) p.px(p.r() * 16, p.r() * 16, '#4f8a3a', .8 + p.r() * .4); });
T('grass_top', p => p.fill('#c6c6c6', 12));
T('grass_side', p => { p.fill('#866043', 14); for (let x = 0; x < 16; x++) { const d = 3 + (p.r() * 3 | 0); for (let y = 0; y < d; y++)p.px(x, y, '#b6c9a6', .9 + p.r() * .2); } });
T('snow_side', p => { p.fill('#866043', 14); for (let x = 0; x < 16; x++) { const d = 4 + (p.r() * 2 | 0); for (let y = 0; y < d; y++)p.px(x, y, '#f4fbfb', .95 + p.r() * .05); } });
T('ice', p => { p.fill('#8cb4f2', 6); for (let i = 0; i < 256; i++)p.d[i * 4 + 3] = 190; });
T('glass', p => { for (let i = 0; i < 16; i++) { p.px(i, 0, '#dff', 1); p.px(i, 15, '#cdd', 1); p.px(0, i, '#dff', 1); p.px(15, i, '#cdd', 1); } p.px(3, 3, '#fff'); p.px(4, 4, '#fff'); p.px(3, 4, '#fff'); p.px(11, 9, '#fff'); p.px(10, 10, '#fff'); });
T('portal', p => { for (let i = 0; i < 256; i++) { const k = .6 + p.r() * .7; p.px(i & 15, i >> 4, '#8a2be2', k, 150); } });
T('end_portal', p => { p.fill('#0a0f1c', 6); for (let i = 0; i < 10; i++)p.px(p.r() * 16, p.r() * 16, '#7fe', 1); });
T('lava', p => { p.fill('#e4570f', 28); p.dots('#ffcf3a', 40, .8, 1.1); p.dots('#9b2a05', 20); });
T('water', p => { p.fill('#2a5fd8', 10); });
T('spawner', p => { p.fill('#1a1d24', 6); for (let i = 0; i < 16; i++) { p.px(i, 0, '#3a4252'); p.px(i, 15, '#3a4252'); p.px(0, i, '#3a4252'); p.px(15, i, '#3a4252'); p.px(i, i, '#3a4252'); p.px(15 - i, i, '#3a4252'); } p.px(0, 0, '#000', 1, 0); });
brick('stone_bricks', '#7a7a7a', '#555'); brick('bricks', '#a0503a', '#c9b8a8'); brick('nether_bricks', '#3d1519', '#220a0c'); brick('purpur_block', '#a77aa7', '#8d5f8d');
brick('end_stone_bricks', '#d7d493', '#b3b074');
for (const w of ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak']) { }
const WOODS = ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak', 'cherry', 'mangrove', 'pale_oak', 'poplar'];
const LEAFC = { spruce: '#2f5a2f', birch: '#7aa84e', cherry: '#f2a6c8', pale_oak: '#8f9d8a', poplar: '#e6c030' };
const WCOL = { oak: '#a8864f', spruce: '#6b4d2c', birch: '#d3c590', jungle: '#a07148', acacia: '#ba6a3c', dark_oak: '#442e17', cherry: '#e6b4b0', mangrove: '#7a3b3a', pale_oak: '#d8d0c4', poplar: '#c9a46a' };
const LOGC = { oak: '#5e4a2a', spruce: '#3b2a17', birch: '#e8e8e0', jungle: '#58441e', acacia: '#6d6558', dark_oak: '#2e2012', cherry: '#3a2a30', mangrove: '#5a3a30', pale_oak: '#cfc8c0', poplar: '#7a7468' };
for (const w of WOODS) {
  planksT('planks_' + w, WCOL[w]); logS('log_' + w, LOGC[w]); logT('log_' + w + '_top', LOGC[w], WCOL[w]);
  leavesT('leaves_' + w, LEAFC[w] || '#a0a0a0');
  plantT('sapling_' + w, p => { const lc = LEAFC[w] || '#3f8a2a'; stem(p, 7, '#6b4d2c', 15, 9); for (let y = 3; y < 10; y++)for (let x = 3; x < 13; x++) if (Math.hypot(x - 8, y - 6) < 3.8 + p.r()) p.px(x, y, lc, .7 + p.r() * .5); });
  T('door_' + w + '_low', p => { p.fill(WCOL[w], 6); p.rect(0, 0, 16, 1, WCOL[w], .6); p.rect(0, 15, 16, 1, WCOL[w], .6); p.rect(0, 0, 1, 16, WCOL[w], .6); p.rect(15, 0, 1, 16, WCOL[w], .6); p.rect(3, 3, 10, 4, WCOL[w], .8); p.rect(3, 9, 10, 5, WCOL[w], .8); p.px(12, 8, '#222'); });
  T('door_' + w + '_up', p => { p.fill(WCOL[w], 6); p.rect(0, 0, 16, 1, WCOL[w], .6); p.rect(0, 15, 16, 1, WCOL[w], .6); p.rect(0, 0, 1, 16, WCOL[w], .6); p.rect(15, 0, 1, 16, WCOL[w], .6); p.rect(3, 3, 10, 5, '#9ac4e0', .9, 200); p.rect(3, 10, 10, 4, WCOL[w], .8); });
  T('door_' + w + '_item', p => { p.fill(WCOL[w], 5); p.rect(0, 0, 16, 16, WCOL[w], 1, 0); p.rect(3, 0, 10, 16, WCOL[w], 1); p.rect(3, 0, 10, 1, WCOL[w], .6); p.rect(3, 15, 10, 1, WCOL[w], .6); p.rect(5, 2, 6, 4, '#9ac4e0'); p.rect(5, 9, 6, 5, WCOL[w], .8); p.px(10, 8, '#222'); });
}
T('log_oak_alt', p => { });
mk('farmland_dry', '#6b4a30', 8, p => { for (let x = 0; x < 16; x += 4)for (let y = 0; y < 16; y++)p.px(x, y, '#503620'); });
mk('farmland_wet', '#3d2a1c', 6, p => { for (let x = 0; x < 16; x += 4)for (let y = 0; y < 16; y++)p.px(x, y, '#2a1c12'); });
mk('dirt_path', '#9c8147', 8);
T('sandstone', p => { p.fill('#d9cf9a', 6); for (let y = 4; y < 16; y += 6)for (let x = 0; x < 16; x++)p.px(x, y, '#c4b983'); });
T('red_sandstone', p => { p.fill('#b4561c', 6); for (let y = 4; y < 16; y += 6)for (let x = 0; x < 16; x++)p.px(x, y, '#9a4616'); });
T('cactus_side', p => { p.fill('#2f7a2a', 8); for (let y = 0; y < 16; y++) { p.px(3, y, '#1f5a1c'); p.px(11, y, '#1f5a1c'); } p.dots('#d8e8a0', 8); });
T('cactus_top', p => { p.fill('#3c8a35', 6); p.rect(4, 4, 8, 8, '#2f7a2a'); });
T('crafting_table_top', p => { planksT('x', '#a8864f'); TEXFN.planks_oak(p); for (let i = 0; i < 16; i++) { p.px(i, 0, '#3b2a17'); p.px(i, 15, '#3b2a17'); p.px(0, i, '#3b2a17'); p.px(15, i, '#3b2a17'); } for (let i = 4; i < 12; i++) { p.px(i, 5, '#3b2a17'); p.px(i, 10, '#3b2a17'); p.px(5, i, '#3b2a17'); p.px(10, i, '#3b2a17'); } });
T('crafting_table_side', p => { TEXFN.planks_oak(p); p.rect(0, 0, 16, 3, '#6b4d2c'); p.rect(3, 6, 4, 4, '#bbb'); p.rect(9, 5, 3, 7, '#8a5a2a'); });
T('furnace_front', p => { p.fill('#7a7a7a', 8); p.rect(3, 3, 10, 6, '#2a2a2a'); p.rect(3, 11, 10, 3, '#333'); p.rect(4, 12, 8, 1, '#111'); });
T('furnace_front_on', p => { TEXFN.furnace_front(p); p.rect(3, 3, 10, 6, '#ff9a2a'); p.rect(5, 5, 6, 4, '#ffd84a'); });
T('furnace_side', p => { p.fill('#7a7a7a', 8); p.dots('#5a5a5a', 14); });
T('furnace_top', p => { p.fill('#6a6a6a', 6); p.rect(1, 1, 14, 14, '#7a7a7a'); });
T('blast_furnace_front', p => { p.fill('#5a5a62', 8); p.rect(2, 2, 12, 8, '#222'); for (let x = 3; x < 13; x += 2)p.rect(x, 3, 1, 6, '#555'); p.rect(3, 12, 10, 2, '#999'); });
T('blast_furnace_front_on', p => { TEXFN.blast_furnace_front(p); p.rect(3, 6, 10, 3, '#ff7a1a'); });
T('smoker_front', p => { p.fill('#7a5a3a', 8); p.rect(2, 3, 12, 7, '#222'); p.rect(3, 4, 10, 5, '#3a3a3a'); p.rect(3, 12, 10, 2, '#999'); });
T('smoker_front_on', p => { TEXFN.smoker_front(p); p.rect(4, 6, 8, 3, '#ff9a2a'); });
T('chest_front', p => { p.fill('#9a6a2a', 8); p.rect(0, 6, 16, 1, '#3b2a17'); p.rect(0, 0, 16, 1, '#4a3317'); p.rect(0, 15, 16, 1, '#4a3317'); p.rect(0, 0, 1, 16, '#4a3317'); p.rect(15, 0, 1, 16, '#4a3317'); p.rect(7, 5, 2, 3, '#ddd'); });
T('chest_side', p => { p.fill('#9a6a2a', 8); p.rect(0, 6, 16, 1, '#3b2a17'); p.rect(0, 0, 16, 1, '#4a3317'); p.rect(0, 15, 16, 1, '#4a3317'); p.rect(0, 0, 1, 16, '#4a3317'); p.rect(15, 0, 1, 16, '#4a3317'); });
T('chest_top', p => { p.fill('#a8742c', 8); p.rect(0, 0, 16, 1, '#4a3317'); p.rect(0, 15, 16, 1, '#4a3317'); p.rect(0, 0, 1, 16, '#4a3317'); p.rect(15, 0, 1, 16, '#4a3317'); });
T('dispenser_front', p => { TEXFN.cobblestone(p); p.rect(4, 4, 8, 8, '#2a2a2a'); p.rect(6, 6, 4, 4, '#111'); p.px(7, 7, '#666'); });
T('dropper_front', p => { TEXFN.cobblestone(p); p.rect(4, 4, 8, 8, '#2a2a2a'); p.rect(6, 6, 4, 4, '#333'); });
T('piston_side', p => { TEXFN.planks_oak(p); p.rect(0, 0, 16, 4, '#777'); });
T('piston_front', p => { p.fill('#777', 6); p.rect(1, 1, 14, 14, '#a8864f', 1); p.rect(3, 3, 10, 10, '#a8864f', .85); });
T('piston_front_sticky', p => { p.fill('#777', 6); p.rect(1, 1, 14, 14, '#7bbf3a', 1); p.rect(3, 3, 10, 10, '#6aa82e'); });
T('piston_back', p => { p.fill('#6a6a6a', 6); });
T('piston_head_side', p => { p.fill('#a8864f', 8); });
T('tnt_side', p => { p.fill('#d03a2a', 8); p.rect(0, 5, 16, 6, '#ddd'); for (let x = 1; x < 16; x += 4)p.rect(x, 6, 2, 4, '#222'); });
T('tnt_top', p => { p.fill('#bb3a2a', 8); p.rect(6, 6, 4, 4, '#222'); });
T('bookshelf', p => { TEXFN.planks_oak(p); const cs = ['#a33', '#35a', '#3a5', '#a83', '#738']; for (let r = 0; r < 2; r++) { p.rect(0, 1 + r * 8, 16, 6, '#222'); for (let x = 0; x < 15; x += 3)p.rect(x, 1 + r * 8, 2, 6, cs[(x + r) % 5]); } });
T('pumpkin_side', p => { p.fill('#d07a1a', 10); for (let x = 2; x < 16; x += 4)for (let y = 0; y < 16; y++)p.px(x, y, '#a85a10'); });
T('pumpkin_top', p => { p.fill('#c46a14', 8); p.rect(7, 7, 2, 2, '#4a7a2a'); });
T('melon_side', p => { p.fill('#6aa02a', 10); for (let x = 1; x < 16; x += 4)for (let y = 0; y < 16; y++)p.px(x, y, '#3f7a1a'); });
T('melon_top', p => { p.fill('#5a9a24', 8); });
T('hay_side', p => { p.fill('#d4a82a', 10); p.rect(0, 4, 16, 2, '#7a5a1a'); p.rect(0, 10, 16, 2, '#7a5a1a'); });
T('hay_top', p => { p.fill('#c89a1e', 10); });
T('glowstone', p => { p.fill('#d9a64a', 22); p.dots('#fff0a0', 30, .9, 1.1); p.dots('#9a6a20', 14); });
T('redstone_lamp', p => { p.fill('#6a4a2a', 8); p.rect(2, 2, 12, 12, '#4a3220'); p.rect(4, 4, 8, 8, '#5a4028'); });
T('redstone_lamp_on', p => { p.fill('#e8b05a', 10); p.rect(2, 2, 12, 12, '#ffd078'); p.rect(4, 4, 8, 8, '#fff0b0'); });
T('redstone_block', p => { p.fill('#b01408', 8); p.dots('#e83a1a', 20); p.dots('#700', 14); });
T('torch', p => { p.rect(7, 5, 2, 10, '#8b5a2b'); p.rect(7, 3, 2, 3, '#ffd24a'); p.px(7, 2, '#ff9a2a'); p.px(8, 2, '#ff9a2a'); });
T('redstone_torch', p => { p.rect(7, 5, 2, 10, '#8b5a2b'); p.rect(7, 3, 2, 3, '#ff3a2a'); p.px(7, 2, '#ff8a6a'); p.px(8, 2, '#ff8a6a'); });
T('redstone_torch_off', p => { p.rect(7, 5, 2, 10, '#6b4a2b'); p.rect(7, 3, 2, 3, '#5a1a14'); });
T('lantern', p => { p.rect(5, 3, 6, 10, '#4a4a4a'); p.rect(6, 5, 4, 6, '#ffd24a'); p.rect(6, 1, 4, 2, '#4a4a4a'); });
T('redstone_dust_off', p => { for (let i = 0; i < 16; i++) { p.px(i, 7, '#5a0a0a'); p.px(i, 8, '#5a0a0a'); p.px(7, i, '#5a0a0a'); p.px(8, i, '#5a0a0a'); } });
T('redstone_dust_on', p => { for (let i = 0; i < 16; i++) { p.px(i, 7, '#ff2a1a'); p.px(i, 8, '#ff4a2a'); p.px(7, i, '#ff2a1a'); p.px(8, i, '#ff4a2a'); } });
T('repeater_off', p => { p.fill('#9a9a9a', 5); p.rect(7, 2, 2, 12, '#5a0a0a'); p.rect(3, 3, 3, 3, '#7a1a14'); p.rect(3, 10, 3, 3, '#7a1a14'); });
T('repeater_on', p => { p.fill('#a8a8a8', 5); p.rect(7, 2, 2, 12, '#ff3a2a'); p.rect(3, 3, 3, 3, '#ff6a4a'); p.rect(3, 10, 3, 3, '#ff6a4a'); });
T('comparator_off', p => { p.fill('#9a9a9a', 5); p.rect(7, 2, 2, 6, '#5a0a0a'); p.rect(3, 9, 3, 4, '#7a1a14'); p.rect(10, 9, 3, 4, '#7a1a14'); p.rect(7, 9, 2, 3, '#7a1a14'); });
T('comparator_on', p => { p.fill('#a8a8a8', 5); p.rect(7, 2, 2, 6, '#ff3a2a'); p.rect(3, 9, 3, 4, '#ff6a4a'); p.rect(10, 9, 3, 4, '#ff6a4a'); p.rect(7, 9, 2, 3, '#ff6a4a'); });
T('lever', p => { p.rect(5, 12, 6, 3, '#777'); p.rect(7, 4, 2, 9, '#8b5a2b'); p.rect(7, 3, 2, 2, '#c33'); });
T('ladder', p => { for (let y = 0; y < 16; y++) { p.px(2, y, '#8b5a2b'); p.px(3, y, '#8b5a2b'); p.px(12, y, '#8b5a2b'); p.px(13, y, '#8b5a2b'); } for (let y = 1; y < 16; y += 4)p.rect(2, y, 12, 2, '#a8864f'); });
T('sign', p => { p.fill('#a8864f', 6); p.rect(0, 0, 16, 1, '#6b4d2c'); p.rect(0, 15, 16, 1, '#6b4d2c'); });
T('bed', p => { p.fill('#b02a2a', 8); p.rect(0, 0, 16, 5, '#eee'); });
T('anvil', p => { p.fill('#3a3a3f', 6); p.dots('#555', 14); });
T('enchanting_table_top', p => { p.fill('#7a1a2a', 6); p.rect(0, 0, 16, 1, '#111'); p.rect(0, 15, 16, 1, '#111'); p.rect(0, 0, 1, 16, '#111'); p.rect(15, 0, 1, 16, '#111'); p.px(7, 7, '#5ef'); p.px(8, 8, '#5ef'); });
T('enchanting_table_side', p => { p.fill('#7a1a2a', 6); p.rect(0, 11, 16, 5, '#111'); p.px(3, 13, '#5ef'); p.px(12, 13, '#5ef'); });
T('brewing_stand', p => { p.rect(7, 2, 2, 12, '#c8c8c8'); p.rect(3, 12, 10, 3, '#777'); p.rect(2, 8, 3, 5, '#7fd'); p.rect(11, 8, 3, 5, '#7fd'); });
T('hopper_side', p => { p.fill('#3a3a3f', 6); p.rect(0, 0, 16, 4, '#555'); });
T('hopper_top', p => { p.fill('#3a3a3f', 6); p.rect(3, 3, 10, 10, '#111'); });
T('end_frame_top', p => { p.fill('#2e5a4a', 6); p.rect(3, 3, 10, 10, '#1a3a30'); });
T('end_frame_eye', p => { p.fill('#2e5a4a', 6); p.rect(3, 3, 10, 10, '#1a3a30'); p.rect(5, 5, 6, 6, '#6ae'); p.rect(7, 7, 2, 2, '#023'); });
T('end_frame_side', p => { p.fill('#d7d493', 8); p.rect(0, 0, 16, 10, '#2e5a4a'); });
T('fire', p => { for (let i = 0; i < 256; i++) { const x = i & 15, y = i >> 4; const h = 16 - y; if (p.r() < h / 20 + .1 && Math.abs(x - 7.5) < 7 - y * .2) p.px(x, y, y < 7 ? '#ffe36a' : (y < 11 ? '#ff9a2a' : '#e5420f'), .9 + p.r() * .2); } });
T('tall_grass', p => { for (let x = 1; x < 15; x += 2) { const h = 5 + (p.r() * 8 | 0); for (let y = 15; y > 15 - h; y--)p.px(x + (y % 3 === 0 ? 1 : 0), y, '#c8c8c8', .6 + p.r() * .5); } });
T('dead_bush', p => { for (let i = 0; i < 40; i++) { const x = 3 + p.r() * 10, y = 4 + p.r() * 11; if (Math.abs(x - 8) < (15 - y) * .5 + 1) p.px(x, y, '#7a5a2a', .7 + p.r() * .6); } });
const flower = (n, c, c2) => plantT(n, p => { stem(p, 7, '#3a7a2a', 15, 7); p.rect(5, 3, 5, 5, c); p.rect(6, 4, 3, 3, c2); });
flower('dandelion', '#ffe04a', '#c9a010'); flower('poppy', '#e02a2a', '#8a1010'); flower('blue_orchid', '#3aa8ff', '#1a5ab0');
plantT('red_mushroom', p => { p.rect(7, 9, 2, 6, '#e8e0d0'); p.rect(4, 5, 8, 4, '#d02a2a'); p.px(6, 6, '#fff'); p.px(9, 7, '#fff'); });
plantT('brown_mushroom', p => { p.rect(7, 9, 2, 6, '#e8e0d0'); p.rect(4, 6, 8, 3, '#8a6a4a'); });
plantT('sugar_cane', p => { for (const x of [3, 8, 12]) for (let y = 0; y < 16; y++)p.px(x, y, y % 5 === 0 ? '#5a9a3a' : '#8ad05a', .85 + p.r() * .3), p.px(x + 1, y, '#6ab04a'); });
const crop = (n, cols, top) => { for (let s = 0; s < 4; s++) T(n + '_' + s, p => { const h = [3, 6, 10, 14][s]; for (let x = 1; x < 16; x += 3) { for (let y = 15; y > 15 - h; y--)p.px(x, y, cols[0], .8 + p.r() * .4); if (s === 3 && top) p.rect(x - 1, 1, 3, 4, top, .9 + p.r() * .2); } }); };
crop('wheat', ['#5aa83a'], '#d8b85a'); crop('carrots', ['#4a9a30'], '#e8801a'); crop('potatoes', ['#4a9a30'], '#d8c46a'); crop('beetroots', ['#4a9a30'], '#9a1a3a'); crop('nether_wart_crop', ['#8a1a2a'], '#c0283a');
for (const n of ['carrots', 'potatoes', 'beetroots', 'nether_wart_crop']) T(n, p => TEXFN[n + '_3'](p)); // base tile = fully grown stage (used by particles / fallbacks)
T('grass_block_dummy', p => TEXFN.grass_side(p));
const crack = [];
// dye / items palette helpers
const COLORS = [['white', '#e9ecec'], ['orange', '#f07613'], ['magenta', '#bd44b3'], ['light_blue', '#3aafd9'], ['yellow', '#f8c527'], ['lime', '#70b919'], ['pink', '#ed8dac'], ['gray', '#3e4447'], ['light_gray', '#8e8e86'], ['cyan', '#158991'], ['purple', '#792aac'], ['blue', '#35399d'], ['brown', '#724728'], ['green', '#546d1b'], ['red', '#a12722'], ['black', '#141519']];
for (const [n, c] of COLORS) {
  mk('wool_' + n, c, 6, p => { for (let i = 0; i < 20; i++)p.px(p.r() * 16, p.r() * 16, c, .85); });
  mk('concrete_' + n, c, 3); mk('terracotta_' + n, shade(c, .72), 6);
  T('stained_glass_' + n, p => { for (let i = 0; i < 256; i++)p.px(i & 15, i >> 4, c, 1, 120); for (let i = 0; i < 16; i++) { p.px(i, 0, c, .9); p.px(i, 15, c, .9); p.px(0, i, c, .9); p.px(15, i, c, .9); } });
  T('carpet_' + n, p => { p.fill(c, 6); });
}
// ores
oreT('coal_ore', '#222', 7); oreT('iron_ore', '#d8b090', 6); oreT('copper_ore', '#d0763f', 7); oreT('gold_ore', '#f8d83a', 5); oreT('redstone_ore', '#e02a1a', 8);
oreT('lapis_ore', '#2a46c0', 7); oreT('diamond_ore', '#5ee8e0', 5); oreT('emerald_ore', '#2ed06a', 3); oreT('nether_quartz_ore', '#eee8e0', 6, '#6b2d2d'); oreT('nether_gold_ore', '#f8d83a', 6, '#6b2d2d');
oreT('ancient_debris', '#7a5a4a', 14, '#4a3a34');
// simple colored blocks
/* [name,color,amp,hard,tool,tier,snd,extra] */
const SIMPLE = [
  ['stone', '#7d7d7d', 9, 1.5, 'pickaxe', 1, 'stone', { drop: 'cobblestone' }],
  ['dirt', '#866043', 14, .5, 'shovel', 0, 'grass'], ['sand', '#dbd3a0', 8, .5, 'shovel', 0, 'sand', { gravity: 1 }], ['red_sand', '#be6621', 8, .5, 'shovel', 0, 'sand', { gravity: 1 }],
  ['gravel', '#837f7e', 18, .6, 'shovel', 0, 'sand', { gravity: 1, drop: (m, r) => r() < .1 ? 'flint' : 'gravel' }],
  ['clay', '#9ea4b0', 5, .6, 'shovel', 0, 'sand', { drop: [['clay_ball', 4]] }], ['snow_block', '#f4fbfb', 3, .2, 'shovel', 0, 'cloth'],
  ['packed_ice', '#7da6e6', 6, .5, 'pickaxe', 0, 'glass'], ['bedrock', '#3a3a3a', 22, -1, null, 0, 'stone', { noItem: false }],
  ['obsidian', '#150f26', 8, 50, 'pickaxe', 4, 'stone'], ['netherrack', '#6b2d2d', 14, .4, 'pickaxe', 1, 'stone'], ['soul_sand', '#4f3d33', 10, .5, 'shovel', 0, 'sand'],
  ['end_stone', '#dedba0', 8, 3, 'pickaxe', 1, 'stone'], ['granite', '#9a6b59', 10, 1.5, 'pickaxe', 1], ['diorite', '#bdbdbd', 12, 1.5, 'pickaxe', 1], ['andesite', '#888', 9, 1.5, 'pickaxe', 1],
  ['deepslate', '#4d4d52', 8, 3, 'pickaxe', 1], ['blackstone', '#2a252c', 8, 2, 'pickaxe', 1],
  ['coal_block', '#161616', 5, 5, 'pickaxe', 1], ['iron_block', '#d8d8d8', 3, 5, 'pickaxe', 2, 'stone'], ['gold_block', '#f6d33d', 5, 3, 'pickaxe', 3], ['diamond_block', '#5fe3d4', 6, 5, 'pickaxe', 3],
  ['emerald_block', '#2ecc5f', 6, 5, 'pickaxe', 3], ['lapis_block', '#1f46a8', 8, 3, 'pickaxe', 2], ['copper_block', '#c0734f', 6, 3, 'pickaxe', 2], ['netherite_block', '#3e373c', 4, 50, 'pickaxe', 4],
  ['quartz_block', '#ece6df', 3, .8, 'pickaxe', 1], ['terracotta', '#9a5d43', 6, 1.25, 'pickaxe', 1], ['magma', '#8a2d0a', 14, .5, 'pickaxe', 1, 'stone', { em: 3 }],
  ['packed_mud', '#7a5a42', 8, 1, 'shovel', 0, 'grass'],
];
const SIMPLE_BY = {};
// ===== registry =====
const BLOCKS = [null], ITEMS = [], ID = {};
let nextB = 1, nextI = 1000;
BLOCKS[0] = { id: 0, name: 'air', op: false, lb: false, solid: false, hard: 0, air: true, tx: [0, 0, 0, 0, 0, 0] };
ID.air = 0;
function faceTex(name, t) {
  let top, side, bot;
  if (!t) top = side = bot = name; else if (typeof t === 'string') top = side = bot = t; else if (t.length === 1) top = side = bot = t[0]; else if (t.length === 2) { top = bot = t[0]; side = t[1]; } else { top = t[0]; side = t[1]; bot = t[2]; }
  return [side, side, top, bot, side, side].map(n => T(n));
}
function B(name, o = {}) {
  const id = nextB++;
  const shape = o.cross ? 'cross' : o.crop ? 'crop' : o.shape || null;
  const b = Object.assign({ id, name, label: o.label || pretty(name), hard: 1, tool: null, tier: 0, snd: 'stone', em: 0 }, o);
  b.shape = shape;
  b.op = o.op !== undefined ? o.op : !(shape || o.cut || o.liquid || o.trans);
  b.lb = o.lb !== undefined ? o.lb : b.op;
  b.solid = o.solid !== undefined ? o.solid : !(o.liquid || o.cross || o.crop || o.nc);
  b.tx = faceTex(name, o.t);
  if (o.front) b.frontI = T(o.front); if (o.frontOn) b.frontOnI = T(o.frontOn);
  BLOCKS[id] = b; ID[name] = id;
  if (!o.noItem) ITEMS[id] = { id, name, label: b.label, stack: o.stack || 64, block: id, icon: o.icon };
  return id;
}
for (const s of SIMPLE) { if (!TEXFN[s[0]]) mk(s[0], s[1], s[2]); B(s[0], Object.assign({ hard: s[3], tool: s[4], tier: s[5], snd: s[6] || 'stone' }, s[7] || {})); }
B('cobblestone', { hard: 2, tool: 'pickaxe', tier: 1 }); B('mossy_cobblestone', { hard: 2, tool: 'pickaxe', tier: 1 });
B('grass', { t: ['grass_top', 'grass_side', 'dirt'], hard: .6, tool: 'shovel', snd: 'grass', tint: 'grass', drop: 'dirt' });
B('snowy_grass', { t: ['snow_block', 'snow_side', 'dirt'], hard: .6, tool: 'shovel', snd: 'cloth', drop: 'dirt', noItem: true });
B('farmland', { shape: 'farmland', lb: true, t: ['farmland_dry', 'dirt'], hard: .6, tool: 'shovel', snd: 'grass', drop: 'dirt', texFn: (m, d) => d === 2 ? (m ? 'farmland_wet' : 'farmland_dry') : 'dirt', noItem: true });
B('dirt_path', { shape: 'path', lb: true, t: ['dirt_path', 'dirt'], hard: .6, tool: 'shovel', snd: 'grass', drop: 'dirt' });
B('ice', { trans: true, op: false, lb: false, hard: .5, snd: 'glass', drop: null, cullSame: true });
B('sandstone', { hard: .8, tool: 'pickaxe', tier: 1, snd: 'sand' }); B('red_sandstone', { hard: .8, tool: 'pickaxe', tier: 1, snd: 'sand' });
B('stone_bricks', { hard: 1.5, tool: 'pickaxe', tier: 1 }); B('bricks', { hard: 2, tool: 'pickaxe', tier: 1 }); B('nether_bricks', { hard: 2, tool: 'pickaxe', tier: 1 }); B('purpur_block', { hard: 1.5, tool: 'pickaxe', tier: 1 }); B('end_stone_bricks', { hard: 3, tool: 'pickaxe', tier: 1 });
B('glowstone', { hard: .3, snd: 'glass', em: 15, drop: [['glowstone_dust', 3]] });
// ores
const ORE = (n, hard, tier, drop, extra) => B(n, Object.assign({ hard, tool: 'pickaxe', tier, drop }, extra || {}));
ORE('coal_ore', 3, 1, 'coal'); ORE('iron_ore', 3, 2); ORE('copper_ore', 3, 2); ORE('gold_ore', 3, 3); ORE('redstone_ore', 3, 3, (m, r) => [['redstone', 4 + (r() * 2 | 0)]]);
ORE('lapis_ore', 3, 2, (m, r) => [['lapis_lazuli', 4 + (r() * 5 | 0)]]); ORE('diamond_ore', 3, 3, 'diamond'); ORE('emerald_ore', 3, 3, 'emerald');
ORE('nether_quartz_ore', 3, 1, 'quartz'); ORE('nether_gold_ore', 3, 1, (m, r) => [['gold_ingot', 1 + (r() * 2 | 0)]]); ORE('ancient_debris', 30, 4);
// liquids
B('water', { liquid: true, op: false, lb: false, hard: -1, noItem: true, t: ['water'] });
B('lava', { liquid: true, op: false, lb: false, hard: -1, em: 15, noItem: true, t: ['lava'] });
B('fire', { cross: true, nc: true, hard: 0, em: 15, drop: null, noItem: true, snd: 'cloth' });
// wood family
for (const w of WOODS) {
  B('planks_' + w, { hard: 2, tool: 'axe', snd: 'wood', flam: 1 });
  B('log_' + w, { t: ['log_' + w + '_top', 'log_' + w], hard: 2, tool: 'axe', snd: 'wood', axis: true, flam: 1 });
  B('leaves_' + w, { cut: true, lb: true, hard: .2, snd: 'grass', tint: LEAFC[w] ? null : 'leaf', flam: 1, cullSame: true, sway: true, tool: 'shears_axe',
    drop: (m, r) => { const d = []; if (r() < .06) d.push(['sapling_' + w, 1]); if (r() < .03) d.push(['stick', 1 + (r() * 2 | 0)]); if (w === 'oak' && r() < .01) d.push(['apple', 1]); return d; } });
  B('sapling_' + w, { cross: true, hard: 0, snd: 'grass', sup: 'ground', sway: true });
  B('stairs_' + w, { shape: 'stairs', t: ['planks_' + w], hard: 2, tool: 'axe', snd: 'wood', flam: 1 });
  B('slab_' + w, { shape: 'slab', t: ['planks_' + w], hard: 2, tool: 'axe', snd: 'wood', slabOf: 'planks_' + w, flam: 1 });
  B('fence_' + w, { shape: 'fence', t: ['planks_' + w], hard: 2, tool: 'axe', snd: 'wood', flam: 1 });
  B('trapdoor_' + w, { shape: 'trapdoor', t: ['planks_' + w], hard: 3, tool: 'axe', snd: 'wood', nopaque: 1 });
  B('door_' + w, { shape: 'door', t: ['planks_' + w], hard: 3, tool: 'axe', snd: 'wood', sup: 'door', icon: 'door_' + w + '_item', texFn: (m, d) => d < 2 || d > 3 ? 'door_' + w + (m & 8 ? '_up' : '_low') : 'planks_' + w, drop: m => (m & 8) ? null : 'door_' + w });
}
B('door_iron', { shape: 'door', t: ['iron_block'], hard: 5, tool: 'pickaxe', tier: 1, sup: 'door', icon: 'door_oak_item', texFn: (m, d) => d < 2 || d > 3 ? 'door_oak' + (m & 8 ? '_up' : '_low') : 'iron_block', ironDoor: true, drop: m => (m & 8) ? null : 'door_iron' });
// stone-like stairs/slabs
const SMATS = ['cobblestone', 'stone', 'stone_bricks', 'sandstone', 'bricks', 'nether_bricks', 'quartz_block', 'purpur_block', 'blackstone', 'mossy_cobblestone', 'red_sandstone', 'deepslate', 'end_stone_bricks'];
for (const m of SMATS) {
  B('stairs_' + m, { shape: 'stairs', t: [m], hard: 2, tool: 'pickaxe', tier: 1 });
  B('slab_' + m, { shape: 'slab', t: [m], hard: 2, tool: 'pickaxe', tier: 1, slabOf: m });
}
B('cobblestone_wall', { shape: 'fence', t: ['cobblestone'], hard: 2, tool: 'pickaxe', tier: 1, wall: true });
B('glass', { cut: true, lb: false, hard: .3, snd: 'glass', drop: null, cullSame: true });
for (const [n, c] of COLORS) {
  B('wool_' + n, { hard: .8, snd: 'cloth', flam: 1 }); B('concrete_' + n, { hard: 1.8, tool: 'pickaxe', tier: 1 }); B('terracotta_' + n, { hard: 1.25, tool: 'pickaxe', tier: 1 });
  B('stained_glass_' + n, { trans: true, op: false, lb: false, hard: .3, snd: 'glass', drop: null, cullSame: true });
  B('carpet_' + n, { shape: 'carpet', hard: .1, snd: 'cloth', sup: 'solid', flam: 1 });
}
// plants & nature
B('tall_grass', { cross: true, hard: 0, snd: 'grass', tint: 'plant', sway: true, sup: 'ground', drop: (m, r) => r() < .12 ? 'wheat_seeds' : null, tool: 'shears_any' });
for (const n of ['dandelion', 'poppy', 'blue_orchid', 'red_mushroom', 'brown_mushroom']) B(n, { cross: true, hard: 0, snd: 'grass', sway: true, sup: 'ground' });
B('dead_bush', { cross: true, hard: 0, snd: 'grass', sway: true, sup: 'ground', drop: (m, r) => r() < .5 ? 'stick' : null });
B('sugar_cane', { cross: true, hard: 0, snd: 'grass', sup: 'cane', sway: true });
B('cactus', { shape: 'cactus', t: ['cactus_top', 'cactus_side', 'cactus_top'], hard: .4, snd: 'cloth', sup: 'cactus' });
B('pumpkin', { t: ['pumpkin_top', 'pumpkin_side', 'pumpkin_top'], hard: 1, tool: 'axe', snd: 'wood' });
B('melon', { t: ['melon_top', 'melon_side', 'melon_top'], hard: 1, tool: 'axe', snd: 'wood', drop: (m, r) => [['melon_slice', 3 + (r() * 5 | 0)]] });
B('hay_block', { t: ['hay_top', 'hay_side', 'hay_top'], hard: .5, snd: 'grass', flam: 1 });
const CROP = (n, seed, extra) => B(n, Object.assign({ crop: true, hard: 0, snd: 'grass', sup: 'farm', sway: true, texFn: (m) => n + '_' + (m >> 1), noItem: true }, extra));
CROP('wheat', 0, { drop: (m, r) => m >= 7 ? [['wheat', 1], ['wheat_seeds', 1 + (r() * 3 | 0)]] : [['wheat_seeds', 1]] });
CROP('carrots', 0, { drop: (m, r) => [['carrot', m >= 7 ? 1 + (r() * 4 | 0) : 1]] });
CROP('potatoes', 0, { drop: (m, r) => [['potato', m >= 7 ? 1 + (r() * 4 | 0) : 1]] });
CROP('beetroots', 0, { drop: (m, r) => m >= 7 ? [['beetroot', 1], ['beetroot_seeds', 1 + (r() * 2 | 0)]] : [['beetroot_seeds', 1]] });
CROP('nether_wart_crop', 0, { sup: 'soul', drop: (m, r) => [['nether_wart', m >= 7 ? 2 + (r() * 3 | 0) : 1]] });
// functional blocks
B('crafting_table', { t: ['crafting_table_top', 'crafting_table_side', 'planks_oak'], hard: 2.5, tool: 'axe', snd: 'wood', use: 'craft' });
B('furnace', { t: ['furnace_top', 'furnace_side', 'furnace_top'], front: 'furnace_front', frontOn: 'furnace_front_on', fm: 'h', hard: 3.5, tool: 'pickaxe', tier: 1, tile: 'furnace', use: 'furnace' });
B('furnace_lit', { t: ['furnace_top', 'furnace_side', 'furnace_top'], front: 'furnace_front_on', fm: 'h', hard: 3.5, tool: 'pickaxe', tier: 1, tile: 'furnace', use: 'furnace', em: 13, drop: 'furnace', noItem: true });
B('blast_furnace', { t: ['furnace_top', 'furnace_side', 'furnace_top'], front: 'blast_furnace_front', fm: 'h', hard: 3.5, tool: 'pickaxe', tier: 1, tile: 'blast_furnace', use: 'furnace' });
B('blast_furnace_lit', { t: ['furnace_top', 'furnace_side', 'furnace_top'], front: 'blast_furnace_front_on', fm: 'h', hard: 3.5, tool: 'pickaxe', tier: 1, tile: 'blast_furnace', use: 'furnace', em: 13, drop: 'blast_furnace', noItem: true });
B('smoker', { t: ['furnace_top', 'furnace_side', 'furnace_top'], front: 'smoker_front', fm: 'h', hard: 3.5, tool: 'pickaxe', tier: 1, tile: 'smoker', use: 'furnace' });
B('smoker_lit', { t: ['furnace_top', 'furnace_side', 'furnace_top'], front: 'smoker_front_on', fm: 'h', hard: 3.5, tool: 'pickaxe', tier: 1, tile: 'smoker', use: 'furnace', em: 13, drop: 'smoker', noItem: true });
B('chest', { shape: 'chest', t: ['chest_top', 'chest_side', 'chest_top'], front: 'chest_front', fm: 'h', hard: 2.5, tool: 'axe', snd: 'wood', tile: 'chest', use: 'chest' });
B('anvil', { shape: 'anvil', t: ['anvil'], hard: 5, tool: 'pickaxe', tier: 1, use: 'anvil', gravity: 0, nopaque: 1 });
B('enchanting_table', { shape: 'enchtable', t: ['enchanting_table_top', 'enchanting_table_side', 'enchanting_table_side'], hard: 5, tool: 'pickaxe', tier: 1, use: 'enchant' });
B('brewing_stand', { shape: 'brew', t: ['brewing_stand'], hard: .5, tool: 'pickaxe', tier: 0, tile: 'brewing', use: 'brew', icon: 'brewing_stand', cut: true });
B('hopper', { shape: 'hopper', t: ['hopper_top', 'hopper_side', 'hopper_side'], hard: 3, tool: 'pickaxe', tier: 1, tile: 'hopper', use: 'hopper', rs: 'hopper' });
B('dispenser', { t: ['piston_back', 'cobblestone', 'piston_back'], front: 'dispenser_front', fm: '6', hard: 3.5, tool: 'pickaxe', tier: 1, tile: 'dispenser', use: 'dispenser', rs: 'dispenser' });
B('dropper', { t: ['piston_back', 'cobblestone', 'piston_back'], front: 'dropper_front', fm: '6', hard: 3.5, tool: 'pickaxe', tier: 1, tile: 'dropper', use: 'dispenser', rs: 'dropper' });
B('tnt', { t: ['tnt_top', 'tnt_side', 'tnt_top'], hard: 0, snd: 'grass', rs: 'tnt', use: 'tnt' });
B('bookshelf', { t: ['planks_oak', 'bookshelf', 'planks_oak'], hard: 1.5, tool: 'axe', snd: 'wood', drop: [['book', 3]] });
B('spawner', { cut: true, t: ['spawner'], hard: 5, tool: 'pickaxe', tier: 1, tile: 'spawner', drop: null, noItem: false });
B('bed', { shape: 'bed', t: ['bed'], hard: .2, snd: 'cloth', use: 'bed', sup: 'solid' });
B('sign', { shape: 'sign', t: ['sign'], hard: 1, tool: 'axe', snd: 'wood', tile: 'sign', use: 'sign', sup: 'solid', icon: 'sign' });
B('ladder', { shape: 'ladder', t: ['ladder'], hard: .4, tool: 'axe', snd: 'wood', sup: 'attach', cut: true, climb: true });
B('torch', { shape: 'torch', t: ['torch'], hard: 0, snd: 'wood', em: 14, sup: 'attach', cut: true });
B('lantern', { shape: 'lantern', t: ['lantern'], hard: 3.5, tool: 'pickaxe', tier: 0, snd: 'stone', em: 15, sup: 'solid_or_top', cut: true });
// redstone
B('redstone_dust', { shape: 'dust', t: ['redstone_dust_off'], hard: 0, snd: 'stone', sup: 'solid', rs: 'dust', icon: 'redstone', texFn: (m) => m ? 'redstone_dust_on' : 'redstone_dust_off', cut: true, noItem: true, drop: 'redstone' });
B('redstone_torch', { shape: 'torch', t: ['redstone_torch'], hard: 0, snd: 'wood', em: 7, sup: 'attach', rs: 'rtorch', cut: true });
B('redstone_torch_off', { shape: 'torch', t: ['redstone_torch_off'], hard: 0, snd: 'wood', sup: 'attach', rs: 'rtorch', cut: true, drop: 'redstone_torch', noItem: true });
B('redstone_block', { hard: 5, tool: 'pickaxe', tier: 1, rs: 'source' });
B('redstone_lamp', { t: ['redstone_lamp'], hard: .3, snd: 'glass', rs: 'lamp' });
B('redstone_lamp_on', { t: ['redstone_lamp_on'], hard: .3, snd: 'glass', em: 15, rs: 'lamp', drop: 'redstone_lamp', noItem: true });
B('lever', { shape: 'lever', t: ['lever'], hard: .5, snd: 'stone', sup: 'attach', rs: 'lever', use: 'lever', cut: true });
B('stone_button', { icon: 'stone', shape: 'button', t: ['stone'], hard: .5, snd: 'stone', sup: 'attach', rs: 'button', use: 'button', tool: 'pickaxe' });
B('wood_button', { icon: 'planks_oak', shape: 'button', t: ['planks_oak'], hard: .5, snd: 'wood', sup: 'attach', rs: 'button', use: 'button', tool: 'axe' });
B('stone_pressure_plate', { shape: 'plate', t: ['stone'], hard: .5, snd: 'stone', sup: 'solid', rs: 'plate', tool: 'pickaxe', tier: 1 });
B('wood_pressure_plate', { shape: 'plate', t: ['planks_oak'], hard: .5, snd: 'wood', sup: 'solid', rs: 'plate', tool: 'axe' });
B('repeater', { shape: 'repeater', t: ['repeater_off'], hard: 0, snd: 'stone', sup: 'solid', rs: 'repeater', use: 'repeater', texFn: (m, d) => d === 2 ? (m & 16 ? 'repeater_on' : 'repeater_off') : 'stone', cut: true });
B('comparator', { shape: 'repeater', t: ['comparator_off'], hard: 0, snd: 'stone', sup: 'solid', rs: 'comparator', use: 'comparator', texFn: (m, d) => d === 2 ? (m & 16 ? 'comparator_on' : 'comparator_off') : 'stone', cut: true });
B('piston', { t: ['piston_back', 'piston_side', 'piston_back'], front: 'piston_front', fm: '6', hard: 1.5, tool: 'pickaxe', tier: 0, rs: 'piston', pbase: 'piston' });
B('sticky_piston', { t: ['piston_back', 'piston_side', 'piston_back'], front: 'piston_front_sticky', fm: '6', hard: 1.5, tool: 'pickaxe', tier: 0, rs: 'piston', sticky: true, pbase: 'sticky_piston' });
B('piston_head', { shape: 'pistonhead', t: ['piston_head_side'], hard: 1.5, tool: 'pickaxe', rs: 'head', fm: '6', noItem: true, drop: null });
// nether / end special
B('nether_portal', { shape: 'portal', t: ['portal'], trans: true, op: false, lb: false, nc: true, hard: -1, em: 11, noItem: true, drop: null });
B('end_portal', { shape: 'endportal', t: ['end_portal'], op: false, lb: false, nc: true, hard: -1, em: 8, noItem: true, drop: null, cut: false });
B('end_portal_frame', { shape: 'frame', t: ['end_frame_top', 'end_frame_side', 'end_stone'], hard: -1, noItem: false, texFn: (m, d) => d === 2 ? (m ? 'end_frame_eye' : 'end_frame_top') : d === 3 ? 'end_stone' : 'end_frame_side' });
B('snow', { shape: 'snow', t: ['snow_block'], hard: .1, tool: 'shovel', snd: 'cloth', sup: 'solid', drop: null, noItem: true });
B('grass_block_dummy', { noItem: true });

/* ---------- finalize block tables ---------- */
let NB = nextB;
const OPQ = new Uint8Array(2048), LBK = new Uint8Array(2048), EMT = new Uint8Array(2048), SOL = new Uint8Array(2048);
for (let i = 1; i < NB; i++) { const b = BLOCKS[i]; OPQ[i] = b.op ? 1 : 0; LBK[i] = b.lb ? 1 : 0; EMT[i] = b.em || 0; SOL[i] = b.solid ? 1 : 0; }
const WATER = ID.water, LAVA = ID.lava;
const HD = [4, 0, 5, 1]; // horizontal facing meta -> face index (+z,+x,-z,-x)

/* ---------- block shapes (boxes in local 0..1 coords) ---------- */
function sbox(f, d0, d1, i) { const a = [i, i, i, 1 - i, 1 - i, 1 - i]; const ax = f >> 1; if (!(f & 1)) { a[ax] = 1 - d1; a[ax + 3] = 1 - d0; } else { a[ax] = d0; a[ax + 3] = d1; } return a; }
const TORCHDIR = [3, 0, 1, 4, 5]; // meta -> direction (face idx) toward support block
const SHAPES = {
  slab: m => [m & 1 ? [0, .5, 0, 1, 1, 1] : [0, 0, 0, 1, .5, 1]],
  stairs: m => { const up = m & 4, base = up ? [0, .5, 0, 1, 1, 1] : [0, 0, 0, 1, .5, 1], y0 = up ? 0 : .5, y1 = up ? .5 : 1; return [base, [[.5, y0, 0, 1, y1, 1], [0, y0, 0, .5, y1, 1], [0, y0, .5, 1, y1, 1], [0, y0, 0, 1, y1, .5]][m & 3]]; },
  fence: (m, nb, col, b) => {
    const h = col ? 1.5 : 1, r = [[.375, 0, .375, .625, h, .625]], t = b && b.wall ? .3125 : .4375, u = 1 - t;
    const conn = q => { const o = nb(q[0], 0, q[1]); return o && (o.shape === 'fence' || (o.solid && o.op)); };
    if (conn([1, 0])) r.push([.625, .375, t, 1, col ? 1.5 : .9375, u]); if (conn([-1, 0])) r.push([0, .375, t, .375, col ? 1.5 : .9375, u]);
    if (conn([0, 1])) r.push([t, .375, .625, u, col ? 1.5 : .9375, 1]); if (conn([0, -1])) r.push([t, .375, 0, u, col ? 1.5 : .9375, .375]); return r;
  },
  door: m => { const f = (m & 3) + ((m & 4) ? [2, 3, 1, 0][m & 3] - (m & 3) : 0); const S = [[0, 0, .8125, 1, 1, 1], [0, 0, 0, 1, 1, .1875], [.8125, 0, 0, 1, 1, 1], [0, 0, 0, .1875, 1, 1]]; return [S[(m & 4) ? [2, 3, 1, 0][m & 3] : m & 3]]; },
  trapdoor: m => { if (m & 4) return [[[0, 0, .8125, 1, 1, 1], [0, 0, 0, 1, 1, .1875], [.8125, 0, 0, 1, 1, 1], [0, 0, 0, .1875, 1, 1]][m & 3]]; return [m & 8 ? [0, .8125, 0, 1, 1, 1] : [0, 0, 0, 1, .1875, 1]]; },
  torch: m => m === 0 ? [[.4375, 0, .4375, .5625, .625, .5625]] : (() => { const f = TORCHDIR[m & 7]; const b = sbox(f, 0, .15, .4); const o = [0, 0, 0, 0, 0, 0]; b[1] = .15; b[4] = .85; return [b.map((v, i) => i === 1 ? .2 : i === 4 ? .8 : v)]; })(),
  plate: m => [[.0625, 0, .0625, .9375, m & 1 ? .03 : .0625, .9375]],
  carpet: () => [[0, 0, 0, 1, .0625, 1]],
  cross: () => [], crop: () => [],
  lever: m => [sbox(m & 7, 0, .2, .3), sbox(m & 7, .1, .75, .45)],
  button: m => [sbox(m & 7, 0, m & 8 ? .0625 : .125, .3125)],
  bed: () => [[0, 0, 0, 1, .5625, 1]], cactus: () => [[.0625, 0, .0625, .9375, 1, .9375]],
  snow: m => [[0, 0, 0, 1, .125 * ((m & 7) + 1), 1]],
  dust: () => [[0, 0, 0, 1, .02, 1]], path: () => [[0, 0, 0, 1, .9375, 1]], farmland: () => [[0, 0, 0, 1, .9375, 1]],
  piston: () => [[0, 0, 0, 1, 1, 1]],
  pistonhead: m => { const f = m & 7; return [sbox(f, 0, .25, 0), sbox(f, .25, 1, .375)]; },
  chest: () => [[.0625, 0, .0625, .9375, .875, .9375]],
  anvil: () => [[.125, 0, .125, .875, .25, .875], [.3125, .25, .25, .6875, .6, .75], [0, .6, .1875, 1, 1, .8125]],
  enchtable: () => [[0, 0, 0, 1, .75, 1]], brew: () => [[.4375, 0, .4375, .5625, .85, .5625], [.1, 0, .1, .9, .12, .9]],
  hopper: () => [[0, .625, 0, 1, 1, 1], [.25, .25, .25, .75, .625, .75], [.375, 0, .375, .625, .25, .625]],
  ladder: m => [sbox(m & 7, 0, .1, 0)], sign: () => [[.45, 0, .45, .55, .6, .55], [.1, .5, .45, .9, .95, .55]],
  lantern: () => [[.3125, 0, .3125, .6875, .5, .6875], [.4, .5, .4, .6, .65, .6]],
  repeater: () => [[0, 0, 0, 1, .125, 1]],
  portal: m => [m & 1 ? [.375, 0, 0, .625, 1, 1] : [0, 0, .375, 1, 1, .625]],
  endportal: () => [[0, 0, 0, 1, .75, 1]], frame: () => [[0, 0, 0, 1, .8125, 1]],
};
const NOCOLL = new Set(['cross', 'crop', 'torch', 'plate', 'lever', 'button', 'dust', 'ladder', 'sign', 'portal', 'endportal', 'lantern']);
const FULLBOX = [[0, 0, 0, 1, 1, 1]];
function shapeBoxes(b, m, nb, col) {
  if (!b.shape) return FULLBOX;
  if (col && (!b.solid || (NOCOLL.has(b.shape) && b.shape !== 'ladder'))) { if (b.shape === 'ladder' || b.shape === 'sign' || b.shape === 'lantern') { } if (!(b.shape === 'sign' || b.shape === 'lantern')) return []; }
  const f = SHAPES[b.shape]; return f ? f(m, nb, col, b) : FULLBOX;
}
/* ---------- items ---------- */
function I(name, o = {}) { const id = nextI++; const it = Object.assign({ id, name, label: o.label || pretty(name), stack: 64, tex: o.tex || name }, o); ITEMS[id] = it; ID[name] = id; T(it.tex); return id; }
const SPR = {
  ingot: ['', '', '', '......cccccc....', '.....caaaaaab...', '....caaaaaabb...', '...caaaaaabb....', '..cbbbbbbbb.....'],
  gem: ['', '', '.....cccccc.....', '....caaaaaab....', '...caaaaaaaab...', '...caaaaaaaab...', '....baaaaaab....', '.....baaaab.....', '......baab......', '.......bb.......'],
  dust: ['', '', '', '', '.......cc.......', '......caaa......', '.....caaaaab....', '....caaaaaabb...', '...caaaaaaaabb..', '...bbbbbbbbbbb..'],
  blob: ['', '......g.........', '......g.........', '....aaaaaa......', '...caaaaaaa.....', '..caaaaaaaab....', '..caaaaaaaab....', '..aaaaaaaaab....', '...aaaaaaabb....', '....bbbbbb......'],
  stick: ['..............aa', '.............aab', '............aab.', '...........aab..', '..........aab...', '.........aab....', '........aab.....', '.......aab......', '......aab.......', '.....aab........', '....aab.........', '...aab..........', '..aab...........', '.aab............', 'aab.............'],
  meat: ['', '......aaaa......', '.....aaaaaa.....', '....caaaaaab....', '....caaaaabb....', '.....abbbbb.....', '......bb........', '.....w..........', '....ww..........', '....w...........'],
  fish: ['', '', '', '..........aa....', '....aaaaaaaaa...', '...aaaakaaaaab..', '....cccccbbb..b.', '..........bb....'],
  carrot: ['.........gg.....', '........ggg.....', '.......caab.....', '......caaab.....', '.....caaab......', '....caaab.......', '...caaab........', '..caab..........', '..cab...........', '..bb............'],
  bottle: ['.....kkkk.......', '.....kccc.......', '......ww........', '.....kwwwk......', '....kwaaawk.....', '...kwaaaaawk....', '...kwaaaaawk....', '...kwaaaaawk....', '....kwaaawk.....', '.....kkkkk......'],
  bucket: ['', '...kkkkkkkkk....', '...kffffffk.....', '....kaaaaak.....', '....kaaaaak.....', '....kaaaaak.....', '.....kaaak......', '.....kkkkk......'],
  arrow: ['..............ww', '.............wcw', '............kc..', '...........k....', '..........k.....', '.........k......', '........k.......', '.......k........', '......k.........', '.....k..........', '..ww............', '.wcw............', '..w.............'],
  bow: ['....hhh.........', '...h...h........', '..h.....h.......', '..h......w......', '.h........w.....', '.h.........w....', '.h.........w....', '.h........w.....', '..h......w......', '..h.....h.......', '...h...h........', '....hhh.........'],
  shears: ['', '....aa....aa....', '...a..a..a..a...', '...a..a..a..a...', '....aa.aa.aa....', '......aaa.......', '.....aa.aa......', '....hh...hh.....', '...hh.....hh....', '...hh.....hh....'],
  rod: ['..............hh', '.............hhg', '............hh..', '...........hh...', '..........hh....', '.........hh.....', '........hh......', '.......hh.......', '......hh........', '.....hh.........', '....hh..........', '...hh...........', '..hh............', '.hh.............', 'wk..............'],
  steel: ['', '....kkkk........', '...kaaaak.......', '...ka..ak.......', '...kaaaak.......', '....kkkkaa......', '.......wacb.....', '.......aaaab....', '........ccbb....'],
  string: ['................', '.......w........', '......w.........', '.....w..........', '.....w..........', '......w.........', '.......w........', '........w.......', '.......w........', '......w.........'],
  feather: ['..............ww', '............wwwc', '..........wwwc..', '........wwwc....', '.......wwwc.....', '......wwc.......', '.....wcc........', '....k...........', '...k............'],
  bone: ['..............ww', '.............www', '...........www..', '..........ww....', '.........ww.....', '........ww......', '.......ww.......', '......ww........', '.....ww.........', '.ww.ww..........', '.www............'],
  book: ['', '..kkkkkkkkkk....', '..kaaaaaaaak....', '..kaabbbbaak....', '..kaaaaaaaak....', '..kaabbbbaak....', '..kaaaaaaaak....', '..kkkkkkkkkk....'],
  helmet: ['', '....cccccccc....', '...caaaaaaaab...', '..caaaaaaaaaab..', '..caaaaaaaaaab..', '..caab....baab..', '..caab....baab..', '..bbb......bbb..'],
  chestplate: ['', '..cca......acc..', '.caaa.cccc.aaab.', '.caaacaaaabaaab.', '.caaacaaaabaaab.', '.cbbbcaaaabbbbb.', '...bcaaaaaab....', '...bcaaaaaab....', '...bcaaaaaab....', '...bcaaaaaab....', '...bbbbbbbbb....'],
  leggings: ['', '...cccccccccc...', '...caaaaaaaab...', '...caaaaaaaab...', '...caab..baab...', '...caab..baab...', '...caab..baab...', '...caab..baab...', '...bbb....bbb...'],
  boots: ['', '', '', '', '...cab....cab...', '...caab..caab...', '...caab..caab...', '..ccaab.ccaab...', '..bbbbb.bbbbb...'],
  pickaxe: ['', '....cccccc......', '..ccaaaaaabb....', '.caab....habb...', '.ca......hgab...', '........hg.ab...', '.......hg...b...', '......hg........', '.....hg.........', '....hg..........', '...hg...........', '..hg............', '.hg.............', '.g..............'],
  sword: ['..............cc', '.............caa', '............caab', '...........caab.', '..........caab..', '.........caab...', '..g.....caab....', '...g...caab.....', '....g.caab......', '.....gcab.......', '....ggg.........', '...hgg..........', '..hg............', '.hg.............', 'hg..............'],
  axe: ['', '.......ccaa.....', '......caaaab....', '......caaaaab...', '......caaahab...', '.......bbhg.b...', '........hg......', '.......hg.......', '......hg........', '.....hg.........', '....hg..........', '...hg...........', '..hg............', '.hg.............'],
  shovel: ['...........cca..', '..........caaab.', '..........caaab.', '.........hbaabb.', '........hg.bb...', '.......hg.......', '......hg........', '.....hg.........', '....hg..........', '...hg...........', '..hg............', '.hg.............', 'hg..............'],
  hoe: ['', '......ccaaa.....', '.....caabbb.....', '.........hb.....', '........hg......', '.......hg.......', '......hg........', '.....hg.........', '....hg..........', '...hg...........', '..hg............', '.hg.............', 'hg..............'],
};
function S(name, spr, color, extra) { const pal = Object.assign({ a: color, b: shade(color, .65), c: shade(color, 1.3), g: '#4a7a2a', k: '#222222', w: '#ffffff', h: '#8b5a2b' }, extra || {}); T(name, p => p.sprite(SPR[spr], pal)); }
function IT(name, spr, color, o, extra) { S(name, spr, color, extra); return I(name, o); }
const TIERS = { wood: { lvl: 1, spd: 2, dur: 59, dmg: 0, c: '#a07848' }, stone: { lvl: 2, spd: 4, dur: 131, dmg: 1, c: '#8a8a8a' }, copper: { lvl: 2, spd: 5, dur: 190, dmg: 1.5, c: '#c0734f' }, iron: { lvl: 3, spd: 6, dur: 250, dmg: 2, c: '#d8d8d8' }, gold: { lvl: 1, spd: 12, dur: 32, dmg: 0, c: '#f6d33d' }, diamond: { lvl: 4, spd: 8, dur: 1561, dmg: 3, c: '#4fe3d4' }, netherite: { lvl: 5, spd: 9, dur: 2031, dmg: 4, c: '#4a4248' } };
const TOOLBASE = { sword: 4, pickaxe: 2, axe: 3, shovel: 1.5, hoe: 1 };
for (const m in TIERS) for (const t in TOOLBASE) { const M = TIERS[m]; IT(m + '_' + t, t, M.c, { stack: 1, tool: { type: t, lvl: M.lvl, spd: M.spd, dur: M.dur, dmg: TOOLBASE[t] + M.dmg, mat: m } }, { h: '#8b5a2b' }); }
const ARMORM = { leather: { c: '#a0652d', d: [1, 3, 2, 1], f: 5 }, copper: { c: '#c0734f', d: [2, 4, 3, 1], f: 10 }, iron: { c: '#d8d8d8', d: [2, 6, 5, 2], f: 15 }, gold: { c: '#f6d33d', d: [2, 5, 3, 1], f: 7 }, diamond: { c: '#4fe3d4', d: [3, 8, 6, 3], f: 33 }, netherite: { c: '#4a4248', d: [3, 8, 6, 3], f: 37 } };
const ARMORT = ['helmet', 'chestplate', 'leggings', 'boots'], ARMORB = [11, 16, 15, 13];
for (const m in ARMORM) ARMORT.forEach((t, i) => IT(m + '_' + t, t, ARMORM[m].c, { stack: 1, armor: { slot: i, def: ARMORM[m].d[i], dur: ARMORB[i] * ARMORM[m].f, mat: m, tough: m === 'netherite' ? 3 : m === 'diamond' ? 2 : 0 } }));
const FOODS = { apple: [4, 2.4, '#d32', 'blob'], bread: [5, 6, '#c8903a', 'blob'], cooked_beef: [8, 12.8, '#7a3a1a', 'meat'], beef: [3, 1.8, '#c0463a', 'meat'], porkchop: [3, 1.8, '#e89a8a', 'meat'], cooked_porkchop: [8, 12.8, '#a8683a', 'meat'], chicken: [2, 1.2, '#e8c8b0', 'meat'], cooked_chicken: [6, 7.2, '#c8883a', 'meat'], mutton: [2, 1.2, '#c06a5a', 'meat'], cooked_mutton: [6, 9.6, '#8a4a2a', 'meat'], cod: [2, .4, '#a8b8c0', 'fish'], cooked_cod: [5, 6, '#c8a070', 'fish'], rotten_flesh: [4, .8, '#7a8a3a', 'meat'], spider_eye: [2, 3.2, '#a02a4a', 'blob'], potato: [1, .6, '#d8b46a', 'blob'], baked_potato: [5, 6, '#c8943a', 'blob'], beetroot: [1, 1.2, '#8a1a3a', 'blob'], melon_slice: [2, 1.2, '#e84a4a', 'blob'], golden_apple: [4, 9.6, '#f6d33d', 'blob'], golden_carrot: [6, 14.4, '#f6c03d', 'carrot'], carrot_food: [3, 3.6, '#e8801a', 'carrot'] };
for (const n in FOODS) { if (n === 'carrot_food') continue; const f = FOODS[n]; IT(n, f[3], f[2], { food: { h: f[0], s: f[1], bad: n === 'rotten_flesh' || n === 'spider_eye' }, place: n === 'potato' ? 'potatoes' : null }); }
IT('carrot', 'carrot', '#e8801a', { food: { h: 3, s: 3.6 }, place: 'carrots' });
// materials
IT('stick', 'stick', '#8b6a3a', {}); IT('coal', 'blob', '#222', {}, { g: '#222' }); IT('charcoal', 'blob', '#3a3030', {}, { g: '#3a3030' });
IT('iron_ingot', 'ingot', '#d8d8d8', {}); IT('gold_ingot', 'ingot', '#f6d33d', {}); IT('copper_ingot', 'ingot', '#c0734f', {}); IT('netherite_ingot', 'ingot', '#4a4248', {}); IT('netherite_scrap', 'ingot', '#7a5a4a', {}); IT('brick', 'ingot', '#a0503a', {}); IT('nether_brick', 'ingot', '#4a1a22', {});
IT('diamond', 'gem', '#4fe3d4', {}); IT('emerald', 'gem', '#2ecc5f', {}); IT('lapis_lazuli', 'gem', '#2a46c0', {}); IT('quartz', 'gem', '#ece6df', {});
IT('redstone', 'dust', '#d01a10', { place: 'redstone_dust' }); IT('glowstone_dust', 'dust', '#e8b64a', {}); IT('gunpowder', 'dust', '#555', {}); IT('sugar', 'dust', '#f4f4f4', {}); IT('blaze_powder', 'dust', '#ffb02a', {}); IT('bone_meal', 'dust', '#eee', {});
IT('blaze_rod', 'rod', '#ffb02a', {}, { h: '#ffb02a', g: '#c07a10' }); IT('ender_pearl', 'blob', '#1a7a6a', {}, { g: '#1a7a6a' }); IT('eye_of_ender', 'blob', '#2aa88a', {}, { g: '#c0ff60' });
IT('bone', 'bone', '#e8e4d0', {}); IT('string', 'string', '#eeeeee', {}); IT('feather', 'feather', '#eeeeee', {}); IT('leather', 'blob', '#a0652d', {}, { g: '#a0652d' }); IT('flint', 'gem', '#444', {}); IT('clay_ball', 'blob', '#9ea4b0', {}, { g: '#9ea4b0' });
IT('wheat', 'stick', '#d8b85a', {}); IT('wheat_seeds', 'dust', '#6ab04a', { place: 'wheat' }); IT('beetroot_seeds', 'dust', '#8a6a4a', { place: 'beetroots' }); IT('nether_wart', 'blob', '#9a1a2a', { place: 'nether_wart_crop' }, { g: '#9a1a2a' });
IT('paper', 'ingot', '#f4f4ee', {}); IT('book', 'book', '#8a4a1a', {});
IT('flint_and_steel', 'steel', '#aaaaaa', { stack: 1, dur: 64, tool: { type: 'lighter', dur: 64, lvl: 0, spd: 1, dmg: 1 } });
IT('bucket', 'bucket', '#bbbbbb', { stack: 1 }, { f: '#222' }); IT('water_bucket', 'bucket', '#bbbbbb', { stack: 1 }, { f: '#3a6ae8' }); IT('lava_bucket', 'bucket', '#bbbbbb', { stack: 1 }, { f: '#ff7a1a' });
IT('bow', 'bow', '#d8c8a0', { stack: 1, dur: 384, tool: { type: 'bow', dur: 384, lvl: 0, spd: 1, dmg: 1 } }); IT('arrow', 'arrow', '#999999', {});
IT('shears', 'shears', '#cccccc', { stack: 1, dur: 238, tool: { type: 'shears', dur: 238, lvl: 1, spd: 5, dmg: 1 } });
IT('fishing_rod', 'rod', '#8b6a3a', { stack: 1, dur: 64, tool: { type: 'rod', dur: 64, lvl: 0, spd: 1, dmg: 1 } }, { h: '#8b6a3a' });
IT('glass_bottle', 'bottle', '#d8ecff', {});
const POTIONS = { water_bottle: ['#3a6ae8', null], awkward_potion: ['#6a4a8a', null], potion_swiftness: ['#7fc7ff', { speed: [180, 1] }], potion_healing: ['#f82050', { heal: [0, 8] }], potion_regeneration: ['#cd5cab', { regen: [45, 1] }], potion_strength: ['#932423', { strength: [180, 1] }], potion_fire_resistance: ['#e49a3a', { fireres: [180, 1] }], potion_night_vision: ['#1f1fa1', { nightvision: [180, 1] }], potion_poison: ['#4e9331', { poison: [20, 1] }] };
for (const n in POTIONS) IT(n, 'bottle', POTIONS[n][0], { stack: 1, potion: POTIONS[n][1], label: pretty(n.replace('potion_', 'Potion of ')) }, {});
for (const [n, c] of COLORS) IT('dye_' + n, 'dust', c, { label: pretty(n) + ' Dye' });
IT('dummy_item', 'blob', '#f0f', { stack: 1 });
const ITEM_LIST = []; for (let i = 1; i < ITEMS.length; i++) if (ITEMS[i] && ITEMS[i].name !== 'bedrock') ITEM_LIST.push(ITEMS[i]); for (let i = 1000; i < nextI; i++) if (ITEMS[i] && ITEMS[i].name !== 'dummy_item') ITEM_LIST.push(ITEMS[i]);
// ensure each block item (except special) listed once
{ const seen = new Set(); for (let i = ITEM_LIST.length - 1; i >= 0; i--) { if (seen.has(ITEM_LIST[i].id)) ITEM_LIST.splice(i, 1); else seen.add(ITEM_LIST[i].id); } }
const N = n => { const v = ID[n]; if (v === undefined) console.warn('unknown item', n); return v; };
function mkStack(id, n = 1) { const it = ITEMS[id]; return { id, n, d: 0, e: null }; }
function maxStack(id) { return ITEMS[id] ? ITEMS[id].stack : 64; }
function maxDur(s) { const it = ITEMS[s.id]; return it.tool ? it.tool.dur : it.armor ? it.armor.dur : 0; }
function dropsOf(b, meta, r) { let d = b.drop; if (d === undefined) d = b.name; if (d === null) return []; if (typeof d === 'function') d = d(meta, r); if (!d) return []; if (typeof d === 'string') return [[d, 1]]; return d; }
function describe(it) {
  if (it.tool) { const t = it.tool; return t.type === 'sword' ? `Attack damage ${t.dmg}` : ['pickaxe', 'axe', 'shovel', 'hoe'].includes(t.type) ? `${pretty(t.type)} · Mining speed ${t.spd} · Tier ${t.lvl} · Dmg ${t.dmg}` : t.type === 'lighter' ? 'Right-click to ignite' : pretty(t.type); }
  if (it.armor) return `Armor +${it.armor.def}` + (it.armor.tough ? ` · Toughness ${it.armor.tough}` : '');
  if (it.food) return `Restores ${it.food.h / 2} hunger` + (it.food.bad ? ' (may cause illness)' : '');
  if (it.potion) return 'Drink to gain an effect'; if (it.block) { const b = BLOCKS[it.block]; return b.hard < 0 ? 'Unbreakable' : `Hardness ${b.hard}` + (b.tool ? ` · ${pretty(b.tool.replace('shears_', ''))}` : ''); }
  return 'Crafting material';
}

/* ---------- atlas ---------- */
const AC = 32; let AR = 1, ATLAS_CV = null;
function buildAtlas() {
  const n = TEXNAMES.length; AR = Math.ceil(n / AC); const cv = document.createElement('canvas'); cv.width = AC * 16; cv.height = AR * 16;
  const g = cv.getContext('2d'); const img = g.createImageData(16, 16);
  for (let i = 0; i < n; i++) {
    const nm = TEXNAMES[i], p = new Painter(nm), fn = TEXFN[nm];
    if (fn) fn(p); else { const h = hash32(nm); p.fill('#' + ((h & 0xffffff) | 0x404040).toString(16).padStart(6, '0').slice(-6), 12); }
    img.data.set(p.d); g.putImageData(img, (i % AC) * 16, Math.floor(i / AC) * 16);
  }
  ATLAS_CV = cv; return cv;
}
function tileUV(i) { const col = i % AC, row = Math.floor(i / AC); return [col / AC, 1 - (row + 1) / AR, 1 / AC, 1 / AR]; }
/* ---------- icons ---------- */
const ICONS = {}, TINTC = { grass: 'rgba(110,190,60,.6)', leaf: 'rgba(80,170,50,.55)', plant: 'rgba(100,180,60,.55)' };
const FLATSHAPES = new Set(['cross', 'crop', 'torch', 'door', 'lever', 'button', 'dust', 'ladder', 'sign', 'lantern', 'brew']);
function iconURL(id) {
  if (ICONS[id]) return ICONS[id]; const it = ITEMS[id]; if (!it) return ''; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const tile = i => [(i % AC) * 16, Math.floor(i / AC) * 16];
  const b = it.block ? BLOCKS[it.block] : null;
  if (b && !FLATSHAPES.has(b.shape)) {
    const face = (ti, m, poly, dark, tint) => { const [sx, sy] = tile(ti); g.setTransform(m[0] / 16, m[1] / 16, m[2] / 16, m[3] / 16, m[4], m[5]); g.drawImage(ATLAS_CV, sx, sy, 16, 16, 0, 0, 16, 16); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.moveTo(poly[0], poly[1]); for (let i = 2; i < 8; i += 2)g.lineTo(poly[i], poly[i + 1]); g.closePath(); if (tint) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fill(); g.globalCompositeOperation = 'source-over'; } if (dark) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(0,0,0,${dark})`; g.fill(); g.globalCompositeOperation = 'source-over'; } };
    const tn = b.tint ? TINTC[b.tint] : null, front = b.frontI !== undefined && b.fm === 'h' ? b.frontI : b.tx[4];
    const hh = b.shape === 'slab' ? .5 : 1; const yo = (1 - hh) * 26;
    face(b.tx[1], [28, 14, 0, 26 * hh, 4, 20 + yo], [4, 20 + yo, 32, 34 + yo, 32, 60, 4, 46], .25, b.tint === 'grass' ? null : tn);
    face(front, [28, -14, 0, 26 * hh, 32, 34 + yo], [32, 34 + yo, 60, 20 + yo, 60, 46, 32, 60], .42, b.tint === 'grass' ? null : tn);
    face(b.tx[2], [28, -14, 28, 14, 4, 20 + yo], [4, 20 + yo, 32, 6 + yo, 60, 20 + yo, 32, 34 + yo], 0, tn);
  } else { const ti = TEXIDX[(b && b.icon) || it.icon || it.tex || it.name] ?? (b ? b.tx[4] : 0); const [sx, sy] = tile(ti); g.drawImage(ATLAS_CV, sx, sy, 16, 16, 4, 4, 56, 56); if (b && b.tint) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = TINTC[b.tint] || TINTC.plant; g.fillRect(0, 0, 64, 64); g.globalCompositeOperation = 'source-over'; } }
  ICONS[id] = c.toDataURL(); return ICONS[id];
}
