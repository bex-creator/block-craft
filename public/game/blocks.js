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


/* ---------- imported 16x16 texture pack ---------- */
const RETEX = (() => {
  function createSeededRandom(seed) {
    let s = (seed >>> 0) || 1;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function pick(arr, rand) { return arr[Math.floor(rand() * arr.length)]; }
  function hexToRgb(hex) {
    const h = hex.replace('#', ''); const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    const clamp8 = v => Math.max(0, Math.min(255, Math.round(v)));
    return '#' + [clamp8(r), clamp8(g), clamp8(b)].map(v => v.toString(16).padStart(2, '0')).join('');
  }
  function shadeHex(hex, factor) { const [r, g, b] = hexToRgb(hex); return rgbToHex(r * factor, g * factor, b * factor); }
  function mixHex(a, b, t) {
    const [r1, g1, b1] = hexToRgb(a), [r2, g2, b2] = hexToRgb(b);
    return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
  }
  function px(ctx, x, y, color) { if (x < 0 || x >= 16 || y < 0 || y >= 16) return; ctx.fillStyle = color; ctx.fillRect(x, y, 1, 1); }
  function rect(ctx, x, y, w, h, color) { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); }
  function drawAscii(ctx, rows, palette) {
    for (let y = 0; y < rows.length && y < 16; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length && x < 16; x++) {
        const ch = row[x]; if (ch !== '.' && ch !== ' ' && palette[ch]) px(ctx, x, y, palette[ch]);
      }
    }
  }

  const WOOD_PALETTES = {
      Oak:      { id: 'oak',      plank: ['#b8945f', '#ad8853', '#c29f6a', '#a17c48'], seam: '#6d502b', bark: ['#6b5132', '#5c4429', '#775b39', '#4c3720'], ring: '#c4a16c', leaves: ['#4c8a28', '#5ba032', '#3f7620', '#68b03c'] },
      Spruce:   { id: 'spruce',   plank: ['#755534', '#6a4b2d', '#82603c', '#5d4126'], seam: '#3f2a17', bark: ['#3b2615', '#472f1a', '#2e1d0f', '#523820'], ring: '#8a6740', leaves: ['#36593a', '#426b46', '#2a472e', '#4f7a53'] },
      Birch:    { id: 'birch',    plank: ['#d4c79a', '#c9bb8d', '#dfd3a8', '#bdb082'], seam: '#8c7f57', bark: ['#e6e4de', '#d6d4ce', '#f0eee8', '#c7c5bf'], birchSpots: true, ring: '#d4c79a', leaves: ['#5d8f44', '#6da152', '#4d7a36', '#7cb35f'] },
      Jungle:   { id: 'jungle',   plank: ['#a87754', '#9c6c4a', '#b5835f', '#8f6141'], seam: '#613d25', bark: ['#59462b', '#4d3b23', '#665234', '#4d5c28'], ring: '#ad7c58', leaves: ['#3f8f24', '#4ca62d', '#33781c', '#5cb839'] },
      Acacia:   { id: 'acacia',   plank: ['#b56134', '#a6562b', '#c46c3d', '#964b24'], seam: '#632f14', bark: ['#69645c', '#5c5750', '#78726a', '#4f4b45'], ring: '#ba6336', leaves: ['#619929', '#71ad32', '#50821f', '#81bf3d'] },
      'Dark Oak': { id: 'dark_oak', plank: ['#4a2f19', '#3f2714', '#57381f', '#362010'], seam: '#211207', bark: ['#382616', '#2e1e10', '#45301d', '#24170c'], ring: '#593b21', leaves: ['#386e1f', '#448027', '#2c5917', '#519130'] },
      Cherry:   { id: 'cherry',   isNew: true, plank: ['#ebb6b2', '#e0a7a2', '#f5c7c4', '#d49892'], seam: '#a86b66', bark: ['#3b242c', '#472c36', '#2e1b22', '#543540'], ring: '#e8b3ae', leaves: ['#f299bf', '#faaecd', '#e37ea9', '#ffd1e3'] },
      Mangrove: { id: 'mangrove', isNew: true, plank: ['#7d3632', '#702e2a', '#8c403b', '#612521'], seam: '#421512', bark: ['#574437', '#4a382c', '#665142', '#3d2d23'], ring: '#8a3e3a', leaves: ['#4c7a26', '#5a8f2e', '#3e661d', '#6ba339'] },
      'Pale Oak': { id: 'pale_oak', isNew: true, plank: ['#ded8cf', '#d1cbc2', '#ebe6de', '#c4beb4'], seam: '#968f84', bark: ['#5e5a55', '#524e4a', '#6e6963', '#c9c4bc'], ring: '#ded7cd', leaves: ['#768274', '#859183', '#657063', '#96a393'] },
      Poplar:   { id: 'poplar',   isNew: true, plank: ['#cfa868', '#c29b5b', '#dbb576', '#b38c4e'], seam: '#7d5d2d', bark: ['#7c786e', '#6e6a61', '#8c887d', '#5c5850'], ring: '#d4b072', leaves: ['#e6bf27', '#f5d142', '#cfa617', '#ffe26e'] }
    };
function drawNoise(ctx, colors, seed, strata = 0) {
  const rand = createSeededRandom(seed);
  for (let y = 0; y < 16; y++) {
    let cur = pick(colors, rand);
    for (let x = 0; x < 16; x++) {
      if (!strata || rand() > strata) cur = pick(colors, rand);
      px(ctx, x, y, cur);
    }
  }
}

function drawStone(ctx, seed = 404) {
  drawNoise(ctx, ['#7d7d7d', '#868686', '#757575', '#8f8f8f', '#6b6b6b', '#7f7f7f'], seed, 0.35);
}

function drawDirt(ctx, seed = 101) {
  const rand = createSeededRandom(seed);
  const browns = ['#866043', '#866043', '#79553a', '#966c4a', '#6b4a32', '#593d29', '#a07452'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = rand();
      px(ctx, x, y, r < 0.045 ? (r < 0.022 ? '#8b8b8b' : '#6f6f6f') : pick(browns, rand));
    }
  }
}

function drawGrassTop(ctx, seed = 202) {
  drawNoise(ctx, ['#5da832', '#5da832', '#66b538', '#539b2b', '#71c142', '#4a8e25', '#78c948'], seed);
}

function drawGrassSide(ctx, seed = 303) {
  drawDirt(ctx, seed);
  const rand = createSeededRandom(seed + 77);
  const overhang = [3, 4, 3, 2, 4, 5, 3, 2, 3, 4, 3, 2, 4, 5, 3, 3];
  const greens = ['#5da832', '#66b538', '#539b2b', '#71c142', '#4a8e25'];
  const darks = ['#468523', '#3e771f', '#4e9128'];
  for (let x = 0; x < 16; x++) {
    const d = overhang[x];
    for (let y = 0; y < d; y++) px(ctx, x, y, y === d - 1 ? pick(darks, rand) : pick(greens, rand));
    if (d < 16) px(ctx, x, d, '#543925');
  }
}

function drawDirtPathTop(ctx) {
  drawNoise(ctx, ['#9c844a', '#a88f52', '#8c753f', '#b39a5b', '#7d6736'], 111, 0.25);
}

function drawDirtPathSide(ctx) {
  drawDirt(ctx, 112);
  const rand = createSeededRandom(113);
  for (let x = 0; x < 16; x++) {
    px(ctx, x, 0, rand() < 0.5 ? '#b39a5b' : '#a88f52');
    px(ctx, x, 1, rand() < 0.5 ? '#a88f52' : '#9c844a');
    px(ctx, x, 2, rand() < 0.5 ? '#8c753f' : '#7d6736');
    px(ctx, x, 3, '#5c4028');
  }
}

function drawCobblestone(ctx, seed = 1001, mossy = false) {
  const rand = createSeededRandom(seed);
  drawNoise(ctx, ['#757575', '#828282', '#8e8e8e', '#696969', '#969696'], seed);
  const cobbles = [
    [0, 0, 6, 4], [6, 0, 5, 5], [11, 0, 5, 4],
    [0, 4, 4, 4], [4, 5, 6, 4], [10, 4, 6, 5],
    [0, 8, 5, 4], [5, 9, 6, 4], [11, 9, 5, 4],
    [0, 12, 6, 4], [6, 13, 5, 3], [11, 13, 5, 3]
  ];
  cobbles.forEach(([cx, cy, cw, ch]) => {
    for (let y = cy; y < cy + ch && y < 16; y++) {
      for (let x = cx; x < cx + cw && x < 16; x++) {
        if (x === cx + cw - 1 || y === cy + ch - 1) px(ctx, x, y, mossy && rand() < 0.55 ? '#3e6126' : '#4a4a4a');
        else if (x === cx && y === cy) px(ctx, x, y, '#a8a8a8');
        else if (y === cy || x === cx) px(ctx, x, y, mossy && rand() < 0.35 ? '#5b8a36' : '#999999');
      }
    }
  });
  if (mossy) {
    for (let i = 0; i < 36; i++) {
      const mx = Math.floor(rand() * 16), my = Math.floor(rand() * 16);
      px(ctx, mx, my, pick(['#4d782d', '#5c8c38', '#3c6122', '#6fa346'], rand));
    }
  }
}

function drawStoneBricks(ctx, seed = 1011, palette = ['#787878', '#828282', '#707070', '#8a8a8a'], mortar = '#474747', hi = '#9c9c9c') {
  const rand = createSeededRandom(seed);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const hm = y === 7 || y === 15;
      const vm = (y < 8 && x === 15) || (y >= 8 && x === 7);
      const isHi = y === 0 || y === 8 || (y < 8 && x === 0) || (y >= 8 && x === 8);
      px(ctx, x, y, (hm || vm) ? mortar : (isHi ? hi : pick(palette, rand)));
    }
  }
}

function drawBricks(ctx, seed = 1021, clay = ['#9c4738', '#ab5241', '#8f3f31', '#b55b48'], mortar = '#c9c3b8') {
  const rand = createSeededRandom(seed);
  for (let y = 0; y < 16; y++) {
    const offset = (Math.floor(y / 4) % 2) * 4;
    const my = y % 4 === 3;
    for (let x = 0; x < 16; x++) {
      const mx = (x + offset) % 8 === 7;
      if (my || mx) px(ctx, x, y, mortar);
      else if (y % 4 === 0) px(ctx, x, y, shadeHex(clay[1], 1.12));
      else px(ctx, x, y, pick(clay, rand));
    }
  }
}

function drawSandstone(ctx, red = false, face = 'side') {
  const base = red ? ['#b85e22', '#c46929', '#ab541c', '#cf7332'] : ['#dcd1a4', '#e3d8ad', '#cfc395', '#eadfba'];
  const dark = red ? '#8c4213' : '#b5a87a';
  const rand = createSeededRandom(red ? 221 : 220);
  drawNoise(ctx, base, red ? 222 : 223, 0.3);
  if (face === 'side') {
    for (let x = 0; x < 16; x++) {
      px(ctx, x, 0, shadeHex(base[3], 1.06));
      px(ctx, x, 2, dark);
      px(ctx, x, 3, base[0]);
      if (x % 4 === 0) { px(ctx, x, 1, dark); px(ctx, x, 2, dark); }
    }
  } else if (face === 'top') {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (x === 0 || y === 0 || x === 15 || y === 15) px(ctx, x, y, dark);
    }
  }
}

function drawPurpur(ctx) {
  const rand = createSeededRandom(310);
  const tones = ['#a674a6', '#b382b3', '#996699', '#bd8fbd'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const seam = x === 7 || x === 15 || y === 7 || y === 15;
      const hi = x === 0 || x === 8 || y === 0 || y === 8;
      px(ctx, x, y, seam ? '#694069' : (hi ? '#cc9ecc' : pick(tones, rand)));
    }
  }
}

function drawObsidian(ctx, seed = 901) {
  const rand = createSeededRandom(seed);
  drawNoise(ctx, ['#0c0a14', '#120f1c', '#181426', '#100c18', '#1e1830'], seed);
  const facets = ['#2b2042', '#3a2957', '#4a326b', '#231936'];
  for (let i = 0; i < 24; i++) {
    const cx = Math.floor(rand() * 16), cy = Math.floor(rand() * 16);
    px(ctx, cx, cy, pick(facets, rand));
    if (cx + 1 < 16 && rand() < 0.65) px(ctx, cx + 1, cy, '#241a38');
  }
}

function drawBlackstone(ctx, top = false) {
  const rand = createSeededRandom(top ? 945 : 941);
  const tones = ['#1a1920', '#232129', '#2b2933', '#363440', '#131217'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (top) {
        const d = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
        px(ctx, x, y, (d === 7 || d === 4 || d === 1) ? (rand() < 0.55 ? '#100f14' : '#3f3d4a') : pick(tones, rand));
      } else {
        px(ctx, x, y, (y % 4 === 0 && rand() < 0.55) ? '#0e0d12' : pick(tones, rand));
      }
    }
  }
}

function drawDeepslate(ctx, top = false) {
  const rand = createSeededRandom(top ? 975 : 971);
  const slates = ['#323238', '#3c3c44', '#484852', '#545460', '#27272c'];
  for (let y = 0; y < 16; y++) {
    let row = pick(slates, rand);
    for (let x = 0; x < 16; x++) {
      if (top) {
        const r = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
        px(ctx, x, y, rand() < 0.25 ? '#595966' : (r % 2 === 0 ? '#45454f' : '#313138'));
      } else {
        if (rand() < 0.35) row = pick(slates, rand);
        px(ctx, x, y, (y % 3 === 0 && rand() < 0.45) ? '#202026' : row);
      }
    }
  }
}

function drawMagma(ctx, glowOnly = false) {
  if (glowOnly) rect(ctx, 0, 0, 16, 16, '#000000');
  else drawNoise(ctx, ['#241111', '#301614', '#3d1c18', '#1a0c0c'], 991);
  const veins = [
    [1,3,1],[2,3,2],[3,4,3],[4,4,2],[5,5,1],[6,5,2],[7,4,3],[8,4,2],[9,3,1],[10,3,2],[11,2,3],[12,2,1],[13,3,2],[14,4,1],
    [4,5,1],[4,6,2],[4,7,3],[3,8,2],[2,9,1],[1,10,2],[4,8,1],[5,9,2],[6,9,3],[7,10,3],[8,10,2],[9,11,1],[10,11,2],[11,12,3],[12,12,2],[13,13,1],
    [10,6,1],[11,6,2],[11,7,3],[12,8,2],[13,9,1],[10,8,2],[9,9,1],[6,12,1],[7,13,2],[8,13,3],[8,14,1],[2,13,2],[3,14,1]
  ];
  const lava = ['#a82607', '#e3550b', '#ff9914', '#fff066'];
  veins.forEach(([x, y, s]) => px(ctx, x, y, lava[s]));
}

function drawGlass(ctx, tintHex = null, isIce = false) {
  if (isIce) {
    drawNoise(ctx, ['#8cb8f5', '#9bc2fa', '#7daaed', '#a9cdfc'], 512, 0.3);
    // Diagonal ice sheen streaks
    [[2,3],[3,2],[4,1],[10,7],[11,6],[12,5],[5,12],[6,11],[7,10]].forEach(([x, y]) => px(ctx, x, y, '#d9ebff'));
    return;
  }
  if (tintHex) {
    const [r, g, b] = hexToRgb(tintHex);
    ctx.fillStyle = `rgba(${r},${g},${b},0.46)`;
    ctx.fillRect(0, 0, 16, 16);
  } else {
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = 'rgba(210,242,255,0.14)';
    ctx.fillRect(1, 1, 14, 14);
  }
  const border = tintHex ? shadeHex(tintHex, 0.78) : '#a8d6e6';
  const hiEdge = tintHex ? mixHex(tintHex, '#ffffff', 0.45) : '#e6f8ff';
  const inner = tintHex ? mixHex(tintHex, '#ffffff', 0.52) : '#f2fcff';
  for (let i = 0; i < 16; i++) {
    px(ctx, i, 0, border); px(ctx, i, 15, border);
    px(ctx, 0, i, border); px(ctx, 15, i, border);
  }
  // Crisp inner corner bevels
  px(ctx, 1, 1, hiEdge); px(ctx, 2, 1, hiEdge); px(ctx, 1, 2, hiEdge);
  px(ctx, 14, 14, border); px(ctx, 13, 14, border); px(ctx, 14, 13, border);
  // Classic Minecraft glass diagonal glint pixels
  [[2,4],[3,3],[4,2],[3,4],[11,13],[12,12],[13,11]].forEach(([x, y]) => px(ctx, x, y, inner));
}

function drawGlowstone(ctx, glowOnly = false) {
  const rand = createSeededRandom(555);
  if (glowOnly) rect(ctx, 0, 0, 16, 16, '#000000');
  const tones = ['#7a521f', '#ab792e', '#d9a441', '#f7cf60', '#fff1a8', '#fffce0'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const isCrack = ((x * 3 + y * 5) % 11 === 0) || (x === 0 && y % 3 === 0);
      if (glowOnly) {
        if (!isCrack && rand() > 0.35) px(ctx, x, y, pick(tones.slice(2), rand));
      } else {
        px(ctx, x, y, isCrack ? '#613e14' : pick(tones, rand));
      }
    }
  }
}

function drawSoulSand(ctx) {
  drawNoise(ctx, ['#4a382d', '#544033', '#3d2e24', '#5e483a'], 609);
  // Iconic spooky embedded soul faces
  [[3,3],[4,3],[6,3],[7,3],[4,5],[5,5],[6,5],[4,6],[6,6],
   [10,9],[11,9],[13,9],[14,9],[11,11],[12,11],[13,11],[11,12],[13,12]].forEach(([x, y]) => px(ctx, x, y, '#261b14'));
}

function drawOre(ctx, baseType, shades, seed, ancient = false, top = false) {
  if (ancient) {
    const rand = createSeededRandom(seed);
    if (top) {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const d = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
        px(ctx, x, y, d % 2 === 0 ? '#6e564a' : '#4a3830');
      }
    } else {
      drawNoise(ctx, ['#5e493f', '#6b5348', '#4f3c33', '#786054'], seed, 0.3);
      for (let x = 0; x < 16; x++) { px(ctx, x, 0, '#3b2c25'); px(ctx, x, 15, '#3b2c25'); px(ctx, x, 7, '#47362e'); }
    }
    return;
  }
  if (baseType === 'nether') drawNoise(ctx, ['#6b2d2b', '#7a3533', '#5c2422', '#873d3b', '#4f1e1c'], seed);
  else if (baseType === 'deepslate') drawDeepslate(ctx, false);
  else drawStone(ctx, seed);

  const gems = [
    [2,2,1],[3,2,2],[4,2,0],[2,3,2],[3,3,3],[4,3,1],[3,4,0],
    [10,3,1],[11,3,2],[12,3,1],[11,4,3],[12,4,2],[13,4,0],
    [5,7,1],[6,7,3],[7,7,2],[5,8,2],[6,8,1],[7,8,0],
    [2,11,1],[3,11,2],[2,12,0],[3,12,3],[4,12,1],
    [10,10,0],[11,10,2],[12,10,1],[9,11,1],[10,11,3],[11,11,2],[12,11,0]
  ];
  const shadowCol = baseType === 'nether' ? '#401816' : (baseType === 'deepslate' ? '#1f1f26' : '#575757');
  gems.forEach(([x, y]) => { if (y + 1 < 16) px(ctx, x, y + 1, shadowCol); });
  gems.forEach(([x, y, s]) => px(ctx, x, y, shades[s]));
}

function drawStorageBlock(ctx, colors, style = 'metal', seed = 700) {
  const rand = createSeededRandom(seed);
  const [d, m, l, h] = colors;
  if (style === 'coal') {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const cr = ((x + y) % 5 === 0 && rand() < 0.55) || x === 0 || y === 0;
      px(ctx, x, y, cr ? '#080808' : ((x + y) % 5 === 1 ? '#2e2e2e' : pick(colors, rand)));
    }
    return;
  }
  if (style === 'netherite') {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (x === 0 || y === 0 || x === 15 || y === 15) px(ctx, x, y, (x === 0 || y === 0) ? l : '#1f1c1e');
      else if (x === 7 || x === 8 || y === 7 || y === 8) px(ctx, x, y, (x === 7 || y === 7) ? d : h);
      else px(ctx, x, y, pick([d, m, l], rand));
    }
    return;
  }
  if (style === 'emerald') {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const dist = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
      if (dist > 6.5) px(ctx, x, y, d);
      else if (dist > 4.5) px(ctx, x, y, m);
      else if (dist > 2.5) px(ctx, x, y, l);
      else px(ctx, x, y, h);
    }
    return;
  }
  if (style === 'lapis') {
    drawNoise(ctx, colors, seed, 0.2);
    for (let i = 0; i < 16; i++) { px(ctx, i, 0, d); px(ctx, 0, i, d); px(ctx, i, 15, h); px(ctx, 15, i, h); }
    return;
  }
  // Classic beveled Minecraft metal/gem block (Iron, Gold, Diamond, Copper, Quartz, Redstone)
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const border = x === 0 || y === 0 || x === 15 || y === 15;
      const inner = x === 1 || y === 1 || x === 14 || y === 14;
      const sheen = Math.abs(x - y) <= 1 && x >= 3 && x <= 12;
      if (border) px(ctx, x, y, (x === 0 || y === 0) ? h : d);
      else if (inner) px(ctx, x, y, (x === 1 || y === 1) ? l : m);
      else if (sheen) px(ctx, x, y, rand() < 0.5 ? h : l);
      else px(ctx, x, y, rand() < 0.35 ? l : m);
    }
  }
}

// --- WOOD TEXTURE FAMILY ---
function drawPlanks(ctx, w, seed = 601) {
  const rand = createSeededRandom(seed);
  for (let y = 0; y < 16; y++) {
    const seamY = y % 4 === 0;
    const jointX = (Math.floor(y / 4) * 5 + 3) % 16;
    for (let x = 0; x < 16; x++) {
      if (seamY || x === jointX) px(ctx, x, y, w.seam);
      else if (y % 4 === 1) px(ctx, x, y, w.plank[2]);
      else px(ctx, x, y, pick(w.plank, rand));
    }
  }
}

function drawLogBark(ctx, w, seed = 701) {
  const rand = createSeededRandom(seed);
  for (let x = 0; x < 16; x++) {
    let col = pick(w.bark, rand);
    for (let y = 0; y < 16; y++) {
      if (rand() < 0.4) col = pick(w.bark, rand);
      px(ctx, x, y, col);
    }
  }
  if (w.birchSpots) {
    [[2,2],[3,2],[4,2],[9,5],[10,5],[11,5],[1,9],[2,9],[3,9],[7,12],[8,12],[9,12],[12,1],[13,1],[5,7],[6,7]].forEach(([x, y]) => {
      px(ctx, x, y, '#2b2b2b');
      if (x + 1 < 16) px(ctx, x + 1, y, '#545454');
    });
  }
}

function drawLogRings(ctx, w, seed = 709) {
  const rand = createSeededRandom(seed);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    if (d >= 7) px(ctx, x, y, pick(w.bark, rand));
    else if (Math.floor(d) % 2 === 0) px(ctx, x, y, w.ring);
    else px(ctx, x, y, shadeHex(w.ring, 0.82));
  }
}

function drawLeaves(ctx, w, seed = 720) {
  const rand = createSeededRandom(seed);
  ctx.clearRect(0, 0, 16, 16);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (rand() > 0.22) px(ctx, x, y, pick(w.leaves, rand));
  }
}

function drawSapling(ctx, w) {
  ctx.clearRect(0, 0, 16, 16);
  drawAscii(ctx, [
    '................',
    '......llL.......',
    '....llLLLl......',
    '...lLLLLLLl.....',
    '...lLLlLLLl.....',
    '....lLLLLl......',
    '.....lLLl.......',
    '......bb........',
    '......bb........',
    '......bB........',
    '......bb........',
    '......bb........',
    '.....bbb........',
    '....bb.bb.......',
    '................',
    '................'
  ], { l: w.leaves[0], L: w.leaves[1], b: w.bark[1], B: w.bark[2] });
}

function drawTrapdoor(ctx, w) {
  drawPlanks(ctx, w, 730);
  // Dark beveled outer frame
  for (let i = 0; i < 16; i++) {
    px(ctx, i, 0, w.seam); px(ctx, i, 15, w.seam);
    px(ctx, 0, i, w.seam); px(ctx, 15, i, w.seam);
  }
  // 4 classic Minecraft trapdoor window cutouts with dark rims
  const holes = [[3,3,4,4],[9,3,4,4],[3,9,4,4],[9,9,4,4]];
  holes.forEach(([hx, hy, hw, hh]) => {
    for (let x = hx - 1; x <= hx + hw; x++) {
      px(ctx, x, hy - 1, w.seam);
      px(ctx, x, hy + hh, w.seam);
    }
    for (let y = hy - 1; y <= hy + hh; y++) {
      px(ctx, hx - 1, y, w.seam);
      px(ctx, hx + hw, y, w.seam);
    }
    ctx.clearRect(hx, hy, hw, hh);
  });
  // Iron hinge pins
  rect(ctx, 1, 6, 2, 4, '#54585e'); px(ctx, 1, 7, '#9ca3ad');
  rect(ctx, 13, 6, 2, 4, '#54585e'); px(ctx, 14, 7, '#9ca3ad');
}

function drawDoorHalf(ctx, w, iron = false, isTop = true) {
  const base = iron ? ['#d9d9d9', '#c4c4c4', '#e8e8e8', '#b0b0b0'] : w.plank;
  const seam = iron ? '#6e7278' : w.seam;
  const hi = iron ? '#ffffff' : w.plank[2];
  drawPlanks(ctx, { plank: base, seam }, isTop ? 740 : 745);
  // Outer door stile & rail border
  for (let i = 0; i < 16; i++) {
    px(ctx, 0, i, seam); px(ctx, 15, i, seam);
    px(ctx, 1, i, hi);
    if (isTop) { px(ctx, i, 0, seam); px(ctx, i, 1, hi); }
    else { px(ctx, i, 15, seam); }
  }
  if (isTop) {
    if (!iron && (w.id === 'spruce' || w.id === 'dark_oak' || w.id === 'poplar')) {
      // Solid paneled doors (Spruce / Dark Oak / Poplar) with dark recessed panels
      rect(ctx, 3, 3, 4, 10, seam); rect(ctx, 4, 4, 2, 8, base[3]);
      rect(ctx, 9, 3, 4, 10, seam); rect(ctx, 10, 4, 2, 8, base[3]);
      if (w.id === 'spruce') {
        rect(ctx, 0, 4, 16, 2, '#3d3f45');
        px(ctx, 2, 4, '#7a7e87'); px(ctx, 13, 4, '#7a7e87');
      }
    } else if (!iron && (w.id === 'acacia' || w.id === 'mangrove')) {
      // Louvered slatted / arched cutout doors
      [3, 6, 9, 12].forEach((wy) => {
        rect(ctx, 3, wy - 1, 10, 1, seam);
        ctx.clearRect(3, wy, 10, 2);
      });
    } else {
      // Classic 4-pane window grid (Oak, Birch, Jungle, Cherry, Pale Oak, Iron)
      const panes = [[3,3,4,4],[9,3,4,4],[3,9,4,4],[9,9,4,4]];
      panes.forEach(([hx, hy, hw, hh]) => {
        rect(ctx, hx - 1, hy - 1, hw + 2, hh + 2, seam);
        ctx.clearRect(hx, hy, hw, hh);
      });
    }
    // Iron hinges on left edge
    rect(ctx, 0, 11, 2, 3, '#4a4e54'); px(ctx, 1, 12, '#8b919c');
  } else {
    // Lower recessed door panels
    rect(ctx, 3, 2, 10, 5, seam); rect(ctx, 4, 3, 8, 3, base[3]);
    rect(ctx, 3, 9, 10, 5, seam); rect(ctx, 4, 10, 8, 3, base[3]);
    // Lower iron hinge & handle mounting plate
    rect(ctx, 0, 10, 2, 3, '#4a4e54'); px(ctx, 1, 11, '#8b919c');
    rect(ctx, 12, 1, 2, 3, iron ? '#4f545c' : '#2e2b28');
    px(ctx, 12, 2, iron ? '#9ba3b0' : '#d6b24c');
  }
}

function drawDoorIcon(ctx, w, iron = false) {
  ctx.clearRect(0, 0, 16, 16);
  const base = iron ? '#d4d4d4' : w.plank[0];
  const hi = iron ? '#f2f2f2' : w.plank[2];
  const seam = iron ? '#666b73' : w.seam;
  rect(ctx, 4, 1, 8, 14, seam);
  rect(ctx, 5, 2, 6, 12, base);
  rect(ctx, 5, 2, 1, 12, hi);
  if (!iron && (w.id === 'spruce' || w.id === 'dark_oak')) {
    rect(ctx, 6, 3, 4, 4, seam);
  } else {
    ctx.clearRect(6, 3, 2, 2); ctx.clearRect(9, 3, 1, 2);
    ctx.clearRect(6, 6, 2, 1); ctx.clearRect(9, 6, 1, 1);
  }
  rect(ctx, 6, 9, 4, 4, seam);
  rect(ctx, 7, 10, 2, 2, base);
  px(ctx, 10, 8, iron ? '#44484f' : '#e0bd52');
}

function drawCraftingTop(ctx) {
  drawPlanks(ctx, WOOD_PALETTES.Oak, 619);
  // Dark outer crafting frame
  for (let i = 0; i < 16; i++) {
    px(ctx, i, 0, '#4f3016'); px(ctx, i, 15, '#4f3016');
    px(ctx, 0, i, '#4f3016'); px(ctx, 15, i, '#4f3016');
  }
  // Classic 3x3 crafting grid inlaid on top
  rect(ctx, 2, 2, 12, 12, '#b0844f');
  for (let i = 2; i <= 14; i += 4) {
    rect(ctx, i, 2, 1, 12, '#3d2410');
    rect(ctx, 2, i, 12, 1, '#3d2410');
  }
}

function drawCraftingSide(ctx, alt = false) {
  drawPlanks(ctx, WOOD_PALETTES.Oak, alt ? 621 : 620);
  rect(ctx, 0, 0, 16, 3, '#68401e');
  rect(ctx, 0, 3, 16, 1, '#472a13');
  if (!alt) {
    // Saw & hammer icons
    rect(ctx, 3, 5, 3, 2, '#472a13'); rect(ctx, 4, 7, 2, 6, '#cfd5db'); px(ctx, 3, 9, '#9ba2ab'); px(ctx, 3, 11, '#9ba2ab');
    rect(ctx, 9, 5, 4, 2, '#5c626b'); rect(ctx, 10, 7, 2, 6, '#6b4220'); px(ctx, 10, 5, '#8e96a3');
  } else {
    // Pliers / chisel & wrench side
    rect(ctx, 4, 5, 2, 7, '#9ba2ab'); px(ctx, 3, 5, '#cfd5db'); px(ctx, 6, 5, '#cfd5db'); rect(ctx, 4, 10, 2, 3, '#5c3818');
    rect(ctx, 10, 5, 2, 8, '#6b4220'); rect(ctx, 9, 5, 4, 2, '#cfd5db');
  }
}

function drawFurnaceTop(ctx, dark = false) {
  const tones = dark
    ? ['#47474c', '#525259', '#3e3e42', '#5c5c63']
    : ['#787878', '#858585', '#6e6e6e', '#919191'];
  const seam = dark ? '#2a2a2e' : '#4a4a4a';
  const hi = dark ? '#6e6e75' : '#a6a6a6';
  drawNoise(ctx, tones, dark ? 1029 : 1030, 0.25);
  for (let i = 0; i < 16; i++) {
    px(ctx, i, 0, seam); px(ctx, i, 15, seam); px(ctx, 0, i, seam); px(ctx, 15, i, seam);
    px(ctx, i, 1, hi); px(ctx, 1, i, hi);
  }
  // Inner carved stone border
  for (let i = 3; i <= 12; i++) {
    px(ctx, i, 3, seam); px(ctx, i, 12, seam); px(ctx, 3, i, seam); px(ctx, 12, i, seam);
  }
}

function drawFurnaceFront(ctx, variant = 'furnace', glowOnly = false) {
  if (glowOnly) {
    rect(ctx, 0, 0, 16, 16, '#000000');
    if (variant === 'blast') {
      rect(ctx, 4, 10, 8, 3, '#ff6a00');
      rect(ctx, 5, 11, 6, 2, '#ffd24d');
    } else if (variant === 'smoker') {
      rect(ctx, 5, 10, 6, 2, '#ff7b1c');
      rect(ctx, 6, 11, 4, 1, '#ffe066');
    } else if (variant === 'furnace_lit') {
      rect(ctx, 4, 10, 8, 4, '#ff6a00');
      rect(ctx, 5, 11, 6, 3, '#ffbb26');
      rect(ctx, 6, 12, 4, 2, '#fff08a');
    }
    return;
  }
  drawCobblestone(ctx, 1035);
  if (variant === 'blast') {
    rect(ctx, 0, 0, 16, 16, '#4c4c52');
    rect(ctx, 1, 1, 14, 14, '#66666e');
    rect(ctx, 2, 2, 12, 4, '#2e2e33');
    for (let x = 3; x <= 12; x += 2) rect(ctx, x, 3, 1, 2, '#141417');
    rect(ctx, 0, 7, 16, 1, '#333338');
    rect(ctx, 3, 8, 10, 6, '#1a1a1d');
    rect(ctx, 4, 10, 8, 3, '#e85d0c');
    rect(ctx, 5, 11, 6, 2, '#ffc947');
  } else if (variant === 'smoker') {
    drawLogBark(ctx, WOOD_PALETTES.Oak, 1036);
    rect(ctx, 2, 2, 12, 12, '#696969');
    rect(ctx, 3, 3, 10, 10, '#7a7a7a');
    rect(ctx, 4, 4, 8, 2, '#242424');
    rect(ctx, 4, 8, 8, 5, '#171717');
    rect(ctx, 5, 10, 6, 2, '#e86815');
    rect(ctx, 6, 11, 4, 1, '#ffd95e');
  } else {
    for (let i = 0; i < 16; i++) { px(ctx, i, 0, '#4f4f4f'); px(ctx, i, 15, '#4f4f4f'); }
    rect(ctx, 2, 3, 12, 4, '#595959');
    rect(ctx, 3, 4, 10, 2, '#1f1f1f');
    rect(ctx, 3, 9, 10, 5, '#4f4f4f');
    rect(ctx, 4, 10, 8, 4, '#141414');
    if (variant === 'furnace_lit') {
      rect(ctx, 4, 10, 8, 4, '#e85d0c');
      rect(ctx, 5, 11, 6, 3, '#ffbb26');
      rect(ctx, 6, 12, 4, 2, '#fff08a');
    }
  }
}

function drawRedstoneLamp(ctx, glowOnly = false) {
  if (glowOnly) rect(ctx, 0, 0, 16, 16, '#000000');
  else rect(ctx, 0, 0, 16, 16, '#4d2d18');
  for (let y = 1; y < 15; y++) for (let x = 1; x < 15; x++) {
    const bar = x === 7 || x === 8 || y === 7 || y === 8;
    if (!bar) px(ctx, x, y, (x + y) % 2 ? '#f7c568' : '#e39a3b');
    else if (!glowOnly) px(ctx, x, y, '#5e391f');
  }
}

function drawPumpkin(ctx, top = false) {
  if (top) {
    drawNoise(ctx, ['#d97618', '#e68522', '#c76410'], 1042);
    rect(ctx, 6, 6, 4, 4, '#6e5632');
    px(ctx, 7, 7, '#556e2d');
    return;
  }
  for (let x = 0; x < 16; x++) {
    const rib = x % 4 === 0 || x === 15;
    for (let y = 0; y < 16; y++) px(ctx, x, y, rib ? '#a6510e' : (x % 4 === 2 ? '#eb8b26' : '#d47015'));
  }
}

function drawMelon(ctx, top = false) {
  if (top) {
    drawNoise(ctx, ['#73a82c', '#82ba34', '#5d8c20'], 1046);
    rect(ctx, 7, 7, 2, 2, '#5a6e28');
    return;
  }
  for (let x = 0; x < 16; x++) {
    const stripe = x % 4 === 0 || x % 4 === 1;
    for (let y = 0; y < 16; y++) px(ctx, x, y, stripe ? '#44701c' : '#8bbf36');
  }
}

function drawHayBlock(ctx, top = false) {
  if (top) {
    drawNoise(ctx, ['#c9a42c', '#b59020', '#dbb639', '#a38018'], 1048);
    return;
  }
  for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) {
    if (y === 4 || y === 5 || y === 11 || y === 12) px(ctx, x, y, '#a3291f');
    else px(ctx, x, y, (x + y) % 2 ? '#d6b033' : '#ba9523');
  }
}

function drawCactus(ctx, top = false) {
  drawNoise(ctx, ['#477a27', '#558f31', '#3b6620', '#63a33b'], 1049);
  if (!top) {
    for (let y = 0; y < 16; y += 3) {
      px(ctx, 2, y, '#1d360e'); px(ctx, 7, y + 1, '#1d360e'); px(ctx, 13, y, '#1d360e');
    }
  }
}

function drawWool(ctx, hex, seed = 3000) {
  const rand = createSeededRandom(seed);
  const tones = [shadeHex(hex, 0.88), hex, shadeHex(hex, 1.07), mixHex(hex, '#ffffff', 0.14)];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const weave = (x + y) % 2 === 0;
      px(ctx, x, y, weave ? pick(tones, rand) : shadeHex(pick(tones, rand), 0.94));
    }
  }
}

function drawConcrete(ctx, hex, seed = 3100) {
  drawNoise(ctx, [hex, shadeHex(hex, 0.97), shadeHex(hex, 1.03), shadeHex(hex, 0.95)], seed);
}

function drawEndPortalFrame(ctx, top = false) {
  if (top) {
    drawNoise(ctx, ['#d9d6a3', '#cfc993', '#e3e0b1'], 1092);
    rect(ctx, 1, 1, 14, 14, '#2f6e62');
    rect(ctx, 2, 2, 12, 12, '#3d8779');
    rect(ctx, 4, 4, 8, 8, '#1e4a42');
    rect(ctx, 5, 5, 6, 6, '#14332d');
  } else {
    drawNoise(ctx, ['#d9d6a3', '#cfc993', '#e3e0b1'], 1093);
    rect(ctx, 0, 0, 16, 4, '#2f6e62');
    rect(ctx, 0, 3, 16, 1, '#1c473f');
    rect(ctx, 4, 4, 8, 5, '#3b7d70');
    rect(ctx, 5, 5, 6, 3, '#224f46');
  }
}

// ============================================================================
// 3B. RETEXTURED EXTENDED BLOCK GENERATORS (FROM blocks.js & blocks_ext.js)
// ============================================================================
function drawBedrock(ctx) {
  const rand = createSeededRandom(4001);
  const tones = ['#141414', '#262626', '#3d3d3d', '#545454', '#6b6b6b', '#1c1c1c'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const v = rand();
      px(ctx, x, y, v < 0.2 ? '#0a0a0a' : (v > 0.88 ? '#7a7a7a' : pick(tones, rand)));
    }
  }
}

function drawSnowyGrassSide(ctx) {
  drawDirt(ctx, 4002);
  const rand = createSeededRandom(4003);
  const overhang = [4, 5, 4, 3, 5, 6, 4, 3, 4, 5, 4, 3, 5, 5, 4, 4];
  const snows = ['#f2fafc', '#ffffff', '#e4f2f7', '#d8eaf0'];
  for (let x = 0; x < 16; x++) {
    const d = overhang[x];
    for (let y = 0; y < d; y++) px(ctx, x, y, y === d - 1 ? '#c7dfe8' : pick(snows, rand));
    if (d < 16) px(ctx, x, d, '#593d29');
  }
}

function drawFarmlandTop(ctx, wet = false) {
  const base = wet
    ? ['#3b2718', '#452e1d', '#301f13', '#4f3522']
    : ['#785438', '#855e40', '#6b4a30', '#916847'];
  const furrow = wet ? '#21150c' : '#4a311e';
  const ridge = wet ? '#593d28' : '#a37752';
  drawNoise(ctx, base, wet ? 4011 : 4010);
  for (let y = 0; y < 16; y += 4) {
    rect(ctx, 0, y, 16, 1, furrow);
    rect(ctx, 0, y + 1, 16, 1, ridge);
  }
}

function drawWater(ctx) {
  const rand = createSeededRandom(4020);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const wave = Math.sin((x * 0.7) + (y * 0.45));
      const c = wave > 0.55 ? '#4c88f5' : (wave < -0.45 ? '#2154bd' : pick(['#2f69db', '#3874e8', '#2860cc'], rand));
      const [r, g, b] = hexToRgb(c);
      ctx.fillStyle = `rgba(${r},${g},${b},0.74)`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  [[2,3],[3,3],[10,7],[11,7],[5,12],[6,12],[13,2]].forEach(([x, y]) => {
    ctx.fillStyle = 'rgba(180,224,255,0.75)';
    ctx.fillRect(x, y, 1, 1);
  });
}

function drawLava(ctx, glowOnly = false) {
  const rand = createSeededRandom(4025);
  const tones = ['#c93b08', '#e65a0e', '#ff8c1a', '#ffc833', '#fff078'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const crust = ((x * 5 + y * 3) % 13 === 0) || ((x * 2 + y * 7) % 17 === 0);
      if (crust) px(ctx, x, y, glowOnly ? '#6b1803' : '#7a1f07');
      else px(ctx, x, y, pick(tones, rand));
    }
  }
}

function drawNetherPortal(ctx, glowOnly = false) {
  const rand = createSeededRandom(4030);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const dx = x - 7.5, dy = y - 7.5;
      const swirl = Math.sin(Math.hypot(dx, dy) * 0.9 - Math.atan2(dy, dx) * 2.0);
      const col = swirl > 0.4 ? '#c76bff' : (swirl < -0.35 ? '#4e128a' : pick(['#7c22cf', '#9839eb', '#6618b0'], rand));
      if (glowOnly) px(ctx, x, y, col);
      else {
        const [r, g, b] = hexToRgb(col);
        ctx.fillStyle = `rgba(${r},${g},${b},0.78)`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

function drawEndPortal(ctx, glowOnly = false) {
  rect(ctx, 0, 0, 16, 16, '#050812');
  const rand = createSeededRandom(4035);
  const stars = ['#2be0d4', '#63f5eb', '#a38cff', '#d9faff', '#1c8a8a'];
  for (let i = 0; i < 28; i++) {
    px(ctx, Math.floor(rand() * 16), Math.floor(rand() * 16), pick(stars, rand));
  }
  if (!glowOnly) {
    for (let i = 0; i < 16; i++) {
      if (i % 2 === 0) px(ctx, i, 0, '#0f1f2b');
    }
  }
}

function drawPodzolTop(ctx) {
  drawNoise(ctx, ['#6b471e', '#785124', '#5c3b17', '#875c2a', '#4d3012'], 4040);
  const rand = createSeededRandom(4041);
  for (let i = 0; i < 20; i++) {
    const x = Math.floor(rand() * 15), y = Math.floor(rand() * 16);
    px(ctx, x, y, '#9c6e35');
    px(ctx, x + 1, y, '#523415');
  }
}

function drawPodzolSide(ctx) {
  drawDirt(ctx, 4042);
  const rand = createSeededRandom(4043);
  const overhang = [3, 4, 3, 2, 3, 4, 2, 3, 4, 3, 2, 3, 4, 3, 2, 3];
  for (let x = 0; x < 16; x++) {
    const d = overhang[x];
    for (let y = 0; y < d; y++) px(ctx, x, y, pick(['#6b471e', '#7a5223', '#5c3b17', '#8a5f2b'], rand));
    if (d < 16) px(ctx, x, d, '#452b11');
  }
}

function drawMyceliumTop(ctx) {
  drawNoise(ctx, ['#736578', '#807085', '#66586b', '#8d7d94', '#5c4e61'], 4045);
  const rand = createSeededRandom(4046);
  for (let i = 0; i < 18; i++) {
    px(ctx, Math.floor(rand() * 16), Math.floor(rand() * 16), rand() < 0.5 ? '#a696ad' : '#4a3d4f');
  }
}

function drawMyceliumSide(ctx) {
  drawDirt(ctx, 4047);
  const rand = createSeededRandom(4048);
  const overhang = [3, 3, 4, 2, 3, 4, 3, 2, 3, 4, 3, 2, 3, 4, 3, 3];
  for (let x = 0; x < 16; x++) {
    const d = overhang[x];
    for (let y = 0; y < d; y++) px(ctx, x, y, pick(['#736578', '#807085', '#66586b', '#94849c'], rand));
    if (d < 16) px(ctx, x, d, '#4d3726');
  }
}

function drawCoarseDirt(ctx) {
  drawNoise(ctx, ['#755238', '#694830', '#825c40', '#5e3f29'], 4050);
  const pebbles = [[2,2],[3,2],[2,3],[10,4],[11,4],[5,9],[6,9],[5,10],[12,11],[13,11],[12,12],[1,13],[8,14]];
  pebbles.forEach(([x, y], i) => px(ctx, x, y, i % 3 === 0 ? '#9c9c9c' : '#6e6e6e'));
}

function drawMud(ctx) {
  drawNoise(ctx, ['#3b3840', '#423f47', '#333038', '#4a4650', '#2d2a30'], 4052, 0.35);
}

function drawMoss(ctx) {
  drawNoise(ctx, ['#547524', '#638a2b', '#49661e', '#739e35', '#3f5919', '#81ad3e'], 4055);
}

function drawTuff(ctx) {
  drawNoise(ctx, ['#6b6d62', '#787a6e', '#5e6056', '#85877a', '#52544b'], 4060, 0.45);
  [[3,4],[4,4],[11,9],[12,9],[6,13],[7,13]].forEach(([x, y]) => px(ctx, x, y, '#45473e'));
}

function drawCalcite(ctx) {
  drawNoise(ctx, ['#dfe0da', '#eaeae4', '#d1d2cb', '#f5f5f0', '#c4c5be'], 4062, 0.35);
  for (let i = 0; i < 16; i++) {
    px(ctx, i, (i + 3) % 16, '#c2c4bc');
    px(ctx, i, (i + 10) % 16, '#f7f7f2');
  }
}

function drawDripstoneBlock(ctx) {
  drawNoise(ctx, ['#876c5b', '#947765', '#785f50', '#a18370', '#695244'], 4064, 0.3);
  for (let x = 2; x < 16; x += 4) {
    for (let y = 0; y < 16; y++) {
      px(ctx, (x + (y >> 2)) % 16, y, y % 3 === 0 ? '#5e483b' : '#735a4b');
    }
  }
}

function drawBasalt(ctx, top = false) {
  const rand = createSeededRandom(top ? 4066 : 4067);
  const tones = ['#45454d', '#505059', '#393940', '#5c5c66', '#2c2c33'];
  if (top) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
      px(ctx, x, y, (d === 7 || d === 4 || d === 1) ? '#26262c' : pick(tones, rand));
    }
  } else {
    for (let x = 0; x < 16; x++) {
      const darkCol = x % 3 === 0;
      const hiCol = x % 3 === 1;
      for (let y = 0; y < 16; y++) {
        px(ctx, x, y, darkCol ? '#2b2b32' : (hiCol && rand() < 0.5 ? '#61616b' : pick(tones, rand)));
      }
    }
  }
}

function drawBlueIce(ctx) {
  drawNoise(ctx, ['#5e9cf5', '#70aaff', '#4d8ce6', '#85baff'], 4070, 0.3);
  [[1,4],[2,3],[3,2],[4,1],[9,8],[10,7],[11,6],[12,5],[4,13],[5,12],[6,11]].forEach(([x, y]) => px(ctx, x, y, '#c7e3ff'));
}

function drawPrismarine(ctx, dark = false) {
  if (dark) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const grid = x % 4 === 0 || y % 4 === 0;
      const diag = (x + y) % 4 === 2;
      px(ctx, x, y, grid ? '#1d3d33' : (diag ? '#437866' : '#2f5c4d'));
    }
    return;
  }
  drawCobblestone(ctx, 4075, false);
  const rand = createSeededRandom(4076);
  const teals = ['#579e8d', '#68b3a0', '#488778', '#7ac7b4', '#3b7365'];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const crack = ((x * 3 + y * 5) % 13 === 0) || ((x + y * 4) % 11 === 0);
    px(ctx, x, y, crack ? '#29574c' : pick(teals, rand));
  }
}

function drawSeaLantern(ctx, glowOnly = false) {
  if (glowOnly) {
    rect(ctx, 0, 0, 16, 16, '#000000');
    rect(ctx, 2, 2, 12, 12, '#8ce8dc');
    rect(ctx, 4, 4, 8, 8, '#d4fff9');
    rect(ctx, 6, 6, 4, 4, '#ffffff');
    return;
  }
  drawNoise(ctx, ['#9cc9bf', '#add9cf', '#8bbab0'], 4080);
  for (let i = 0; i < 16; i++) {
    px(ctx, i, 0, '#6a9e93'); px(ctx, i, 15, '#6a9e93');
    px(ctx, 0, i, '#6a9e93'); px(ctx, 15, i, '#6a9e93');
  }
  rect(ctx, 2, 2, 12, 12, '#bcebe3');
  rect(ctx, 4, 4, 8, 8, '#e0fff9');
  rect(ctx, 6, 6, 4, 4, '#ffffff');
}

function drawSulfur(ctx, potent = false, glowOnly = false) {
  const rand = createSeededRandom(potent ? 4086 : 4085);
  if (glowOnly) {
    rect(ctx, 0, 0, 16, 16, '#000000');
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if ((x * 3 + y * 5) % 7 < 3) px(ctx, x, y, rand() < 0.45 ? '#fff799' : '#f2d922');
    }
    return;
  }
  const tones = potent
    ? ['#d6c218', '#f0dd2e', '#fff066', '#fff9ad', '#b0990e']
    : ['#b8a31d', '#cfb92b', '#e0cc3f', '#9c8814', '#edd953'];
  drawNoise(ctx, tones, potent ? 4087 : 4088);
  for (let i = 0; i < 16; i++) {
    const cx = Math.floor(rand() * 14), cy = Math.floor(rand() * 14);
    rect(ctx, cx, cy, 2, 2, potent ? '#fff79e' : '#f0df59');
    px(ctx, cx + 1, cy + 1, potent ? '#9e880b' : '#7d6b0c');
  }
}

function drawCinnabar(ctx) {
  drawNoise(ctx, ['#8c2516', '#a8301d', '#751c10', '#bf3c26', '#5e140a'], 4090);
  const rand = createSeededRandom(4091);
  for (let i = 0; i < 18; i++) {
    const cx = Math.floor(rand() * 15), cy = Math.floor(rand() * 15);
    px(ctx, cx, cy, '#eb5436');
    px(ctx, cx + 1, cy, '#ff8566');
    px(ctx, cx, cy + 1, '#541209');
  }
}

function drawSculk(ctx, glowOnly = false) {
  const rand = createSeededRandom(4095);
  if (glowOnly) rect(ctx, 0, 0, 16, 16, '#000000');
  else drawNoise(ctx, ['#08151f', '#0d1f2b', '#122938', '#061017'], 4096);
  const nodes = [[2,2],[3,2],[2,3],[11,3],[12,3],[6,7],[7,7],[7,8],[13,10],[14,10],[3,12],[4,12],[4,13],[9,13],[10,13]];
  nodes.forEach(([x, y], i) => px(ctx, x, y, i % 3 === 0 ? '#5ef2f0' : '#1ca6ab'));
  if (!glowOnly) {
    for (let i = 0; i < 20; i++) px(ctx, Math.floor(rand() * 16), Math.floor(rand() * 16), '#174657');
  }
}

function drawNylium(ctx, warped = false, side = false) {
  const topCols = warped
    ? ['#157a75', '#1d948d', '#10635f', '#26ad9f', '#2ec4b3']
    : ['#8c1e2e', '#a32436', '#751624', '#bd2f42', '#61101c'];
  if (!side) {
    drawNoise(ctx, topCols, warped ? 4100 : 4101);
    const rand = createSeededRandom(warped ? 4102 : 4103);
    for (let i = 0; i < 16; i++) px(ctx, Math.floor(rand() * 16), Math.floor(rand() * 16), warped ? '#47dbd0' : '#d64550');
    return;
  }
  drawNoise(ctx, ['#6b2d2b', '#7a3533', '#5c2422', '#873d3b'], 4104);
  const rand = createSeededRandom(warped ? 4105 : 4106);
  const ov = [3, 4, 3, 5, 4, 3, 2, 4, 5, 3, 4, 3, 5, 4, 3, 3];
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < ov[x]; y++) px(ctx, x, y, pick(topCols, rand));
    if (ov[x] < 16) px(ctx, x, ov[x], '#421615');
  }
}

function drawNetherStem(ctx, warped = false, top = false) {
  const bark = warped ? ['#1f4f57', '#27616b', '#173e45', '#2e757d'] : ['#591f34', '#6e2741', '#471728', '#82314d'];
  const vein = warped ? '#3de0d2' : '#d93b5e';
  const ring = warped ? '#2f7a78' : '#85314b';
  if (top) {
    drawLogRings(ctx, { bark, ring }, warped ? 4110 : 4111);
    return;
  }
  drawLogBark(ctx, { bark }, warped ? 4112 : 4113);
  for (let x = 2; x < 16; x += 5) {
    for (let y = 0; y < 16; y++) {
      if ((y + x) % 3 !== 0) px(ctx, (x + Math.floor(Math.sin(y * 0.6))) & 15, y, vein);
    }
  }
}

function drawWartBlock(ctx, warped = false) {
  const cols = warped
    ? ['#0f6963', '#16857d', '#1fa197', '#0b524d', '#2ec4b6']
    : ['#781018', '#941620', '#b01e29', '#5e0a11', '#cc2b38'];
  drawNoise(ctx, cols, warped ? 4120 : 4121);
  const rand = createSeededRandom(warped ? 4122 : 4123);
  for (let i = 0; i < 12; i++) {
    const bx = Math.floor(rand() * 14), by = Math.floor(rand() * 14);
    rect(ctx, bx, by, 2, 2, cols[4]);
    px(ctx, bx + 1, by + 1, cols[3]);
  }
}

function drawShroomlight(ctx, glowOnly = false) {
  const cols = ['#c75412', '#e8791c', '#ffa92e', '#ffd866', '#fff2a6'];
  if (glowOnly) {
    rect(ctx, 0, 0, 16, 16, '#000000');
    drawNoise(ctx, ['#e8791c', '#ffa92e', '#ffd866', '#fff2a6'], 4125);
    return;
  }
  drawNoise(ctx, cols, 4126);
  [[3,3],[10,2],[6,8],[12,11],[2,12]].forEach(([x, y]) => {
    rect(ctx, x, y, 2, 2, '#fff5b8');
  });
}

function drawSoulSoil(ctx) {
  drawNoise(ctx, ['#47372c', '#544236', '#3b2d24', '#5e4b3d', '#2e221b'], 4130, 0.35);
  for (let y = 2; y < 16; y += 5) {
    for (let x = 0; x < 16; x++) {
      px(ctx, x, (y + Math.round(Math.sin(x * 0.6))) & 15, '#291e17');
    }
  }
}

function drawPurpurPillar(ctx, top = false) {
  if (top) {
    drawNoise(ctx, ['#a674a6', '#b584b5', '#966496'], 4135);
    for (let i = 0; i < 16; i++) { px(ctx, i, 0, '#6e456e'); px(ctx, i, 15, '#6e456e'); px(ctx, 0, i, '#6e456e'); px(ctx, 15, i, '#6e456e'); }
    rect(ctx, 3, 3, 10, 10, '#8c5c8c'); rect(ctx, 4, 4, 8, 8, '#bd8fbd');
    return;
  }
  for (let x = 0; x < 16; x++) {
    const c = x % 4 === 0 ? '#6e456e' : (x % 4 === 1 ? '#cc9ecc' : (x % 4 === 2 ? '#b07eb0' : '#966496'));
    for (let y = 0; y < 16; y++) px(ctx, x, y, c);
  }
}

function drawBoneBlock(ctx, top = false) {
  if (top) {
    drawNoise(ctx, ['#d9d4c1', '#e6e1cf', '#ccc7b4'], 4140);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const d = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
      if (d === 7 || d === 4) px(ctx, x, y, '#a8a28f');
      else if (d <= 2) px(ctx, x, y, '#8f8976');
    }
    return;
  }
  drawNoise(ctx, ['#e6e2d1', '#dcd8c5', '#f0ece0', '#cfcbb8'], 4141);
  for (let x = 0; x < 16; x++) {
    if (x % 4 === 0) for (let y = 0; y < 16; y++) px(ctx, x, y, '#bab5a0');
    px(ctx, x, 0, '#aba690'); px(ctx, x, 15, '#aba690');
  }
}

function drawCoralBlock(ctx, baseHex, seed) {
  const rand = createSeededRandom(seed);
  const d = shadeHex(baseHex, 0.58);
  const m = baseHex;
  const l = mixHex(baseHex, '#ffffff', 0.25);
  const h = mixHex(baseHex, '#ffffff', 0.48);
  drawNoise(ctx, [d, m, l], seed);
  for (let i = 0; i < 26; i++) {
    const cx = Math.floor(rand() * 15), cy = Math.floor(rand() * 15);
    px(ctx, cx, cy, d);
    px(ctx, cx + 1, cy, h);
    if (rand() < 0.5) px(ctx, cx, cy + 1, l);
  }
}

function drawLeafLitter(ctx) {
  ctx.clearRect(0, 0, 16, 16);
  const rand = createSeededRandom(4150);
  const leaves = ['#8f4318', '#b85c1f', '#d98829', '#6e3112', '#c77024', '#e3a634'];
  for (let i = 0; i < 42; i++) {
    const x = Math.floor(rand() * 15), y = Math.floor(rand() * 15);
    const c = pick(leaves, rand);
    px(ctx, x, y, c);
    px(ctx, x + 1, y, shadeHex(c, 0.8));
    if (rand() < 0.55) px(ctx, x, y + 1, shadeHex(c, 1.15));
  }
}

function drawIronBars(ctx) {
  ctx.clearRect(0, 0, 16, 16);
  const dark = '#363a40', mid = '#6d737d', hi = '#aeb5bf';
  [2, 7, 12].forEach((bx) => {
    rect(ctx, bx, 0, 2, 16, dark);
    rect(ctx, bx, 0, 1, 16, mid);
    for (let y = 1; y < 16; y += 4) px(ctx, bx, y, hi);
  });
  [3, 11].forEach((by) => {
    rect(ctx, 0, by, 16, 2, dark);
    rect(ctx, 0, by, 16, 1, mid);
  });
}

function drawChainTex(ctx) {
  ctx.clearRect(0, 0, 16, 16);
  // Crisp forged-iron vertical links
  [0, 6, 12].forEach((y) => {
    rect(ctx, 6, y, 4, 4, '#292e36');
    rect(ctx, 6, y, 1, 4, '#6d7887');
    rect(ctx, 9, y, 1, 4, '#47505c');
    ctx.clearRect(7, y + 1, 2, 2);
  });
  [3, 9].forEach((y) => {
    rect(ctx, 7, y, 2, 4, '#47505c');
    px(ctx, 7, y + 1, '#94a2b3');
  });
}

function drawCampfireEmbers(ctx, glowOnly = false) {
  if (glowOnly) rect(ctx, 0, 0, 16, 16, '#000000');
  else drawNoise(ctx, ['#241914', '#30221b', '#1a120e'], 4160);
  const rand = createSeededRandom(4161);
  for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) {
    if (rand() < 0.62) px(ctx, x, y, pick(['#b82908', '#eb5e0c', '#ff9d1c', '#ffe45e'], rand));
  }
}

function drawBarrel(ctx, face = 'side') {
  drawPlanks(ctx, WOOD_PALETTES.Spruce, 4165);
  if (face === 'side') {
    // Dark vertical stave lines + two riveted iron hoops
    for (let x = 0; x < 16; x += 4) rect(ctx, x, 0, 1, 16, '#382412');
    [3, 11].forEach((hy) => {
      rect(ctx, 0, hy, 16, 2, '#3d4047');
      rect(ctx, 0, hy, 16, 1, '#616670');
      [2, 6, 10, 14].forEach((rx) => px(ctx, rx, hy, '#9ca2b0'));
    });
  } else if (face === 'top') {
    for (let i = 0; i < 16; i++) {
      px(ctx, i, 0, '#382412'); px(ctx, i, 15, '#382412');
      px(ctx, 0, i, '#382412'); px(ctx, 15, i, '#382412');
      px(ctx, i, 1, '#4f545e'); px(ctx, 1, i, '#4f545e');
    }
    // Dark iron recessed lid handle
    rect(ctx, 5, 5, 6, 2, '#24262b');
    rect(ctx, 6, 5, 4, 1, '#7a808c');
  }
}

function drawSoulLanternGlass(ctx, glowOnly = false) {
  if (glowOnly) {
    rect(ctx, 0, 0, 16, 16, '#000000');
    rect(ctx, 2, 2, 12, 12, '#1fc7cc');
    rect(ctx, 4, 3, 8, 10, '#6ef7fa');
    rect(ctx, 6, 5, 4, 6, '#d9ffff');
    return;
  }
  rect(ctx, 0, 0, 16, 16, '#262b33');
  rect(ctx, 2, 2, 12, 12, '#13969e');
  rect(ctx, 3, 2, 10, 12, '#30dfe6');
  rect(ctx, 5, 4, 6, 8, '#8cfaff');
  rect(ctx, 6, 5, 4, 5, '#e6ffff');
  rect(ctx, 0, 7, 16, 1, '#262b33');
}

function drawTentWool(ctx) {
  const rand = createSeededRandom(4170);
  for (let x = 0; x < 16; x++) {
    const cream = (x % 8) >= 4;
    const base = cream ? '#e0d3b6' : '#b83b28';
    for (let y = 0; y < 16; y++) {
      const weave = (x + y) % 2 === 0 ? 1.04 : 0.94;
      px(ctx, x, y, shadeHex(base, weave * (0.96 + rand() * 0.08)));
    }
  }
}

function drawMushroomBlock(ctx, kind = 'red') {
  if (kind === 'stem') {
    drawNoise(ctx, ['#d9d2c1', '#e6dfd0', '#ccc4b2', '#ede7d8'], 4175);
    for (let x = 2; x < 16; x += 4) for (let y = 0; y < 16; y += 2) px(ctx, x, y, '#bfb6a3');
    return;
  }
  const cols = kind === 'red'
    ? ['#b8231d', '#cc2c25', '#a31c17', '#d9362e']
    : ['#7d5b39', '#8c6843', '#6e4e30', '#9c754d'];
  drawNoise(ctx, cols, kind === 'red' ? 4176 : 4177);
  if (kind === 'red') {
    [[2,2,3,2],[9,3,3,3],[3,9,3,3],[11,10,3,2],[7,7,2,2]].forEach(([sx, sy, sw, sh]) => {
      rect(ctx, sx, sy, sw, sh, '#f2ece1');
      px(ctx, sx, sy, '#dcd4c6');
    });
  } else {
    [[3,3],[10,4],[6,10],[12,11],[2,12]].forEach(([sx, sy]) => rect(ctx, sx, sy, 2, 2, '#a88159'));
  }
}

function drawChorusPlant(ctx) {
  drawNoise(ctx, ['#4a2d57', '#5c386b', '#3b2147', '#6d447d', '#2d1738'], 4180);
  [[3,4],[10,3],[6,9],[12,11],[4,13]].forEach(([x, y]) => px(ctx, x, y, '#8f62a3'));
}

function drawChorusFlower(ctx, top = false) {
  drawNoise(ctx, ['#734d85', '#875f99', '#5e3c6e', '#9c73ad'], 4182);
  for (let i = 0; i < 16; i++) {
    px(ctx, i, 0, '#472a54'); px(ctx, i, 15, '#472a54');
    px(ctx, 0, i, '#472a54'); px(ctx, 15, i, '#472a54');
  }
  if (top) {
    rect(ctx, 3, 3, 10, 10, '#e8dcf0');
    rect(ctx, 5, 5, 6, 6, '#ffffff');
    rect(ctx, 7, 7, 2, 2, '#a870c2');
  } else {
    rect(ctx, 4, 2, 8, 4, '#e6d8f0');
    rect(ctx, 6, 3, 4, 2, '#ffffff');
  }
}

function drawAzalea(ctx, flowering = false, top = false) {
  drawNoise(ctx, ['#4c7827', '#5c8f31', '#3d631e', '#6ea63c'], flowering ? 4185 : 4186);
  if (flowering) {
    const blossoms = top
      ? [[2,3],[10,2],[6,7],[12,9],[3,11],[9,13]]
      : [[3,2],[11,3],[7,6],[2,9],[12,8]];
    blossoms.forEach(([x, y]) => {
      rect(ctx, x, y, 2, 2, '#e35bb5');
      px(ctx, x, y, '#ff9ce0');
    });
  }
  if (!top) {
    for (let x = 0; x < 16; x++) {
      if (x % 3 === 0) px(ctx, x, 15, '#2b4714');
    }
  }
}

function drawBambooStalk(ctx) {
  for (let y = 0; y < 16; y++) {
    const node = y === 3 || y === 11;
    for (let x = 0; x < 16; x++) {
      if (node) px(ctx, x, y, '#477516');
      else px(ctx, x, y, x < 4 ? '#8bc738' : (x > 11 ? '#4d7d19' : '#6ea828'));
    }
  }
}

function drawRedstoneDust(ctx) {
  ctx.clearRect(0, 0, 16, 16);
  rect(ctx, 7, 0, 2, 16, '#c71212');
  rect(ctx, 0, 7, 16, 2, '#c71212');
  rect(ctx, 6, 6, 4, 4, '#ff2e2e');
  px(ctx, 7, 7, '#ff9494'); px(ctx, 8, 3, '#ff4747'); px(ctx, 3, 7, '#ff4747'); px(ctx, 12, 8, '#ff4747'); px(ctx, 7, 12, '#ff4747');
}

function drawVine(ctx) {
  ctx.clearRect(0, 0, 16, 16);
  const rand = createSeededRandom(4190);
  const greens = ['#376e20', '#48872b', '#5aa137', '#2b5918'];
  for (let y = 0; y < 16; y++) {
    [1, 2, 6, 7, 13, 14].forEach((x) => {
      if (rand() < 0.72) px(ctx, x, y, pick(greens, rand));
    });
    if (y < 4) {
      for (let x = 0; x < 16; x++) if (rand() < 0.7) px(ctx, x, y, pick(greens, rand));
    }
  }
}
  const PLANT_ART = {
  tall_grass: (ctx) => drawAscii(ctx, [
    '................','......g.........','.....gG...g.....','..g..gG..gG..g..','..gG.Gg..Gg.gG..','..Gg.Gg.gGg.Gg..',
    '.gGg.gG.GgG.gG..','.GgG.Gg.GgG.Gg..','.gGg.gGgGgG.gGg.','.GgGgGgGgGg.GgG.','..gGgGgGgGgGgGg.','..GgGgGgGgGgGgG.',
    '..gGgGgGgGgGgGg.','...GgGgGgGgGgG..','...gGgGgGgGgGg..','....gg.ggg.gg...'
  ], { g: '#468224', G: '#62ab33' }),
  dead_bush: (ctx) => drawAscii(ctx, [
    '................','................','...b.......b....','....b..b..b.....','....b..b.b......','..b..b.b.b..b...',
    '...b.b.bb..b....','....bb.bb.b.....','.....b.bbb......','.....bbb.b......','......bbb.......','.......b........',
    '......bb........','.......b........','......bbb.......','................'
  ], { b: '#6e4c2e' }),
  sugar_cane: (ctx) => drawAscii(ctx, [
    '...gG....gG.....','...gG....gG.....','..lgG...lgG.....','...Gg....Gg.....','...gG....gG.....','...gGl...gGl....',
    '...Gg....Gg.....','...gG....gG.....','..lgG...lgG.....','...Gg....Gg.....','...gG....gG.....','...gGl...gGl....',
    '...Gg....Gg.....','...gG....gG.....','...Gg....Gg.....','...gg....gg.....'
  ], { g: '#6ba839', G: '#88c94f', l: '#a6e06c' }),
  dandelion: (ctx) => drawAscii(ctx, [
    '................','................','................','................','................','......yyyy......',
    '.....yYYYYy.....','.....yYYYYy.....','......yyyy......','.......gg.......','......gGG.......','.......gG.......',
    '.......gg.......','......gGg.......','.......g........','................'
  ], { y: '#d6a81c', Y: '#ffea38', g: '#3b7a22', G: '#59a633' }),
  poppy: (ctx) => drawAscii(ctx, [
    '................','................','................','................','......rrrr......','.....rRRRRr.....',
    '....rRRkkRRr....','.....rRRRRr.....','......rrrr......','.......gg.......','.......gG.......','......gGg.......',
    '.......gg.......','.......gG.......','.......g........','................'
  ], { r: '#a31515', R: '#eb2626', k: '#2b1212', g: '#3b7a22', G: '#59a633' }),
  blue_orchid: (ctx) => drawAscii(ctx, [
    '................','................','................','.....bb..bb.....','....bBBbbBBb....','.....bbBBbb.....',
    '....bBBwwBBb....','.....bbBBbb.....','......bBBb......','.......gg.......','......gGG.......','.......gG.......',
    '......gGg.......','.......gg.......','.......g........','................'
  ], { b: '#1f88b8', B: '#4ad4ff', w: '#d4f7ff', g: '#3b7a22', G: '#59a633' }),
  red_mushroom: (ctx) => drawAscii(ctx, [
    '................','................','................','................','................','.....rrrrrr.....',
    '...rrRwRRwRrr...','..rRRRRRRRRwRr..','..rRwRRRRRRRRr..','..rrrrrrrrrrrr..','......ssss......','......sSSs......',
    '......sSSs......','......sSSs......','......ssss......','................'
  ], { r: '#9c1919', R: '#d92626', w: '#f5eceb', s: '#b59c82', S: '#decab1' }),
  brown_mushroom: (ctx) => drawAscii(ctx, [
    '................','................','................','................','................','................',
    '....bbbbbbbb....','...bBBBBBBBBb...','..bBBBBBBBBBBb..','..bbbbbbbbbbbb..','......ssss......','......sSSs......',
    '......sSSs......','......sSSs......','......ssss......','................'
  ], { b: '#6e4d32', B: '#9c724c', s: '#b59c82', S: '#decab1' }),
  // --- EXTENDED PLANTS, CORALS, CROPS & CAVE FORMATIONS ---
  fire: (ctx) => drawAscii(ctx, [
    '................','.......o........','......oO..r.....','...r..oO.rO.....','..rO..OYoOY.....','..oY.oYYoYO.r...',
    '.rOYoYYYYYYrO...','.oYYYYYYYYYOY...','.oYYWWYYYYYYo...','rOYYWWWYWWYYOr..','rOYYYYWWWWWYOo..','rOOYYWWWWWWYOr..',
    '.rOOYWWWWWWOr...','..rOOYWWWWOr....','...rrOOOOrr.....','................'
  ], { r: '#c92e08', o: '#f0640c', O: '#ff961a', Y: '#ffdc38', W: '#fff8b8' }),
  wheat_crop: (ctx) => drawAscii(ctx, [
    '................','..yY...yY...yY..','..Yy...Yy...Yy..','..yY...yY...yY..','..Yy...Yy...Yy..','..yY...yY...yY..',
    '..gg...gg...gg..','..gG...gG...gG..','..gg...gg...gg..','..gG...gG...gG..','..gg...gg...gg..','..gG...gG...gG..',
    '..gg...gg...gg..','..gG...gG...gG..','..gg...gg...gg..','..gg...gg...gg..'
  ], { y: '#cfa62d', Y: '#f0cf59', g: '#5a8f29', G: '#7cb541' }),
  carrots_crop: (ctx) => drawAscii(ctx, [
    '................','................','................','................','................','................',
    '..g..g....g..g..','..gGgG....gGgG..','...gG......gG...','..gGGg....gGGg..','...gg......gg...','...oo......oo...',
    '..oOOo....oOOo..','..oOOo....oOOo..','...oo......oo...','................'
  ], { g: '#3d7d24', G: '#62b33b', o: '#c95c0c', O: '#f58420' }),
  potatoes_crop: (ctx) => drawAscii(ctx, [
    '................','................','................','................','................','...gG......gG...',
    '..gGGg....gGGg..','.gGggGg..gGggGg.','..gGGg....gGGg..','...gg......gg...','..gGGg....gGGg..','...pp......pp...',
    '..pPPp....pPPp..','...pp......pp...','................','................'
  ], { g: '#3b7a22', G: '#5ea834', p: '#9e7634', P: '#d6ab5c' }),
  beetroots_crop: (ctx) => drawAscii(ctx, [
    '................','................','................','................','................','................',
    '...g..g...g..g..','..gG.Gg..gG.Gg..','...gGg....gGg...','....g......g....','...rrr....rrr...','..rRRRr..rRRRr..',
    '..rRRRr..rRRRr..','...rrr....rrr...','................','................'
  ], { g: '#3d7a24', G: '#64ab3c', r: '#701222', R: '#b82540' }),
  nether_wart_crop: (ctx) => drawAscii(ctx, [
    '................','................','................','................','................','..rrr......rrr..',
    '.rRRRr....rRRRr.','.rRHRr.rr.rRHRr.','..rrr.rRRr.rrr..','...r..rHRr..r...','...r...rr...r...','...r...r....r...',
    '..rrr..r...rrr..','..rrr.rrr..rrr..','..rrr.rrr..rrr..','................'
  ], { r: '#690f18', R: '#a61c28', H: '#db3745' }),
  tube_coral: (ctx) => drawAscii(ctx, [
    '................','................','...bb......bb...','..bBBb....bBBb..','..bBbb.bb.bBbb..','..bBBbbBBbbBBb..',
    '...bb.bBbb.bb...','..bBBbbBBbbBBb..','..bBBb.bb.bBBb..','...bb.bBBb.bb...','....b.bBBb.b....','.....bbBBbb.....',
    '......bBBb......','......bbbb......','................','................'
  ], { b: '#1e3fa6', B: '#3d70ff' }),
  brain_coral: (ctx) => drawAscii(ctx, [
    '................','................','................','.....pppppp.....','...ppPPppPPpp...','..pPPpPPPPpPPp..',
    '.pPPppPPppPPpp..','.pPppPPPPppPPp..','..pPPpPPpPPpp...','...ppPPPPpp.....','....pPPPPp......','.....pppp.......',
    '......pp........','................','................','................'
  ], { p: '#b53d87', P: '#f77ec7' }),
  bubble_coral: (ctx) => drawAscii(ctx, [
    '................','................','....pp....pp....','...pPPp..pPPp...','....pp.pp.pp....','..pp..pPPp..pp..',
    '.pPPp..pp..pPPp.','..pp..pPPp..pp..','....pp.pp.pp....','...pPPp..pPPp...','....pp.pp.pp....','......pPPp......',
    '.......pp.......','................','................','................'
  ], { p: '#731691', P: '#cf42ff' }),
  fire_coral: (ctx) => drawAscii(ctx, [
    '................','...r........r...','..rR...rr...Rr..','..rRr.rRRr.rRr..','...rRrRrrRrRr...','..rRRRRrrRRRRr..',
    '...rRrrRRrrRr...','....rRRRRRRr....','.....rRRRRr.....','....rRRrrRRr....','.....rrRRrr.....','......rRRr......',
    '.......rr.......','................','................','................'
  ], { r: '#9c1717', R: '#f53b3b' }),
  horn_coral: (ctx) => drawAscii(ctx, [
    '................','..yy........yy..','..yY...yy...Yy..','...yY..yY..Yy...','....yY.yY.Yy....','..yy.yYyYyY.yy..',
    '..yYyYYYYYYyYy...','....yYYYYYYy....','.....yYYYYy.....','......yYYy......','.....yyYYyy.....','......yYYy......',
    '.......yy.......','................','................','................'
  ], { y: '#b88f12', Y: '#ffe142' }),
  seagrass: (ctx) => drawAscii(ctx, [
    '................','........g.......','...g....gG..g...','...gG..gG...gG..','..gG...Gg..gG...','..Gg..gG...Gg...',
    '..gG..Gg..gG....','..Gg.gG...Gg....','.gG..Gg..gG..g..','.Gg..gG..Gg..gG.','..gG.Gg..gG.gG..','..Gg.gG..Gg.Gg..',
    '..gG.Gg..gG.gG..','..Gg.gG..Gg.Gg..','..gg.gg..gg.gg..','..gg.gg..gg.gg..'
  ], { g: '#1d7536', G: '#34ad56' }),
  kelp: (ctx) => drawAscii(ctx, [
    '.......gG.......','......gGG.......','.....gGGg.......','......gGgG......','......gGGg......','.....gGGg.......',
    '......gGgG......','......gGGg......','.....gGGg.......','......gGgG......','......gGGg......','.....gGGg.......',
    '......gGgG......','......gGGg......','......ggGg......','......gggg......'
  ], { g: '#3b7520', G: '#5ea334' }),
  fern: (ctx) => drawAscii(ctx, [
    '................','................','.......gG.......','......gGGg......','....ggGGGGgg....','...gGGgGGgGGg...',
    '..gG..gGGg..Gg..','.gGGggGGGGggGGg.','..gg.gGGGGg.gg..','.gGGg.gGGg.gGGg.','..gg..gGGg..gg..','...gGgGGGGgGg...',
    '....gg.gg.gg....','.......gg.......','.......gg.......','................'
  ], { g: '#367520', G: '#59a637' }),
  allium: (ctx) => drawAscii(ctx, [
    '................','................','.....pppppp.....','....pPPllPPp....','...pPllPPllPp...','...pPPPPPPPPp...',
    '....pPPllPPp....','.....pppppp.....','.......gg.......','.......gG.......','.......gg.......','......gGg.......',
    '.......gg.......','.......gG.......','.......g........','................'
  ], { p: '#8c42bd', P: '#c978f7', l: '#edd1ff', g: '#3b7a22', G: '#59a633' }),
  azure_bluet: (ctx) => drawAscii(ctx, [
    '................','................','................','................','.....ww..ww.....','....wYww.wYw....',
    '.....ww...ww....','...ww..gg..ww...','..wYw..gG..wYw..','...ww.gGGg.ww...','.....g.gg.g.....','......gGGg......',
    '.......gg.......','.......gG.......','.......g........','................'
  ], { w: '#eef2f7', Y: '#f0ce35', g: '#3b7a22', G: '#59a633' }),
  cornflower: (ctx) => drawAscii(ctx, [
    '................','................','................','.....bb..bb.....','....bBBbbBBb....','...bBBbkkbBBb...',
    '....bBBbbBBb....','.....bbBBbb.....','.......gg.......','......gGG.......','.......gG.......','......gGg.......',
    '.......gg.......','.......gG.......','.......g........','................'
  ], { b: '#2342a8', B: '#547eff', k: '#14245e', g: '#3b7a22', G: '#59a633' }),
  lily_of_the_valley: (ctx) => drawAscii(ctx, [
    '................','................','......gggg......','.....gG..gg.....','....gG..wwgg....','...gG..wWWwg....',
    '...g..wwWWw.g...','..ww.wWWw...g...','.wWWw.ww...gG...','..ww...g..gGG...','.......gGgGG....','.......gGGG.....',
    '.......gGG......','.......gg.......','.......g........','................'
  ], { w: '#d4dce0', W: '#ffffff', g: '#347020', G: '#559c36' }),
  oxeye_daisy: (ctx) => drawAscii(ctx, [
    '................','................','......wwww......','....wwWWWWww....','...wWWyYYyWWw...','...wWWYYYYWWw...',
    '...wWWyYYyWWw...','....wwWWWWww....','......wwww......','.......gg.......','.......gG.......','......gGg.......',
    '.......gg.......','.......gG.......','.......g........','................'
  ], { w: '#d6dce0', W: '#ffffff', y: '#d9a414', Y: '#ffe338', g: '#3b7a22', G: '#59a633' }),
  tulip_red: (ctx) => drawAscii(ctx, [
    '................','................','................','.....r.rr.r.....','....rRRRRRRr....','....rRhhRRRr....',
    '....rRRRRRRr....','.....rRRRRr.....','......rrrr......','.......gg.......','.....ggGGgg.....','......gGGg......',
    '.......gg.......','.......gG.......','.......g........','................'
  ], { r: '#8f1313', R: '#db2525', h: '#ff7070', g: '#3b7a22', G: '#59a633' }),
  tulip_orange: (ctx) => drawAscii(ctx, [
    '................','................','................','.....r.rr.r.....','....rRRRRRRr....','....rRhhRRRr....',
    '....rRRRRRRr....','.....rRRRRr.....','......rrrr......','.......gg.......','.....ggGGgg.....','......gGGg......',
    '.......gg.......','.......gG.......','.......g........','................'
  ], { r: '#a8470c', R: '#f27c1b', h: '#ffbe66', g: '#3b7a22', G: '#59a633' }),
  tulip_pink: (ctx) => drawAscii(ctx, [
    '................','................','................','.....r.rr.r.....','....rRRRRRRr....','....rRhhRRRr....',
    '....rRRRRRRr....','.....rRRRRr.....','......rrrr......','.......gg.......','.....ggGGgg.....','......gGGg......',
    '.......gg.......','.......gG.......','.......g........','................'
  ], { r: '#b85c8a', R: '#f598c5', h: '#ffd6ea', g: '#3b7a22', G: '#59a633' }),
  tulip_white: (ctx) => drawAscii(ctx, [
    '................','................','................','.....r.rr.r.....','....rRRRRRRr....','....rRhhRRRr....',
    '....rRRRRRRr....','.....rRRRRr.....','......rrrr......','.......gg.......','.....ggGGgg.....','......gGGg......',
    '.......gg.......','.......gG.......','.......g........','................'
  ], { r: '#b5babd', R: '#eef2f5', h: '#ffffff', g: '#3b7a22', G: '#59a633' }),
  sunflower: (ctx) => drawAscii(ctx, [
    '.....yyyyyy.....','...yyYYYYYYyy...','..yYYbbbbbbYYy..','..yYbBBBBBBbYy..','..yYbBbbbbBbYy..','..yYYbbbbbbYYy..',
    '...yyYYYYYYyy...','.....yyyyyy.....','.......gg.......','.....ggGGgg.....','......gGGg......','.......gg.......',
    '......gGGg......','.......gg.......','.......gg.......','................'
  ], { y: '#cc9310', Y: '#ffdc2e', b: '#472a0e', B: '#734719', g: '#3b7a22', G: '#59a633' }),
  pink_petals: (ctx) => drawAscii(ctx, [
    '................','..pp......pp....','.pPPp....pPPp...','..pp......pp....','................','........pp......',
    '.......pPPp..pp.','..pp....pp..pPPp','.pPPp........pp.','..pp....pp......','.......pPPp.....','...pp...pp......',
    '..pPPp......pp..','...pp......pPPp.','............pp..','................'
  ], { p: '#e37eab', P: '#ffc2de' }),
  sweet_berry_bush: (ctx) => drawAscii(ctx, [
    '................','................','................','.....gggggg.....','...ggGGrGGGgg...','..gGGGGGGrGGGg..',
    '.gGGrGGGGGGGGg..','.gGGGGGGGrGGGGg.','.gGGGrGGGGGGGrg.','..gGGGGGGGrGGg..','..gGGrGGGGGGGg..','...ggGGGGGGgg...',
    '....gGGbbGGg....','.....ggbbgg.....','.......bb.......','................'
  ], { g: '#26541c', G: '#3c7a2d', r: '#d61c38', b: '#52361c' }),
  shelf_mushroom: (ctx) => drawAscii(ctx, [
    '................','................','......bb........','..oooooooooo....','.oOOOhhhOOOOo...','..dddddddddd....',
    '......bb........','....oooooooo....','...oOOhhhOOOo...','....dddddddd....','......bb........','......bb........',
    '.....bbb........','.....bbb........','................','................'
  ], { o: '#b8621a', O: '#e3882b', h: '#ffbe66', d: '#783c0c', b: '#6b4d32' }),
  red_shrub: (ctx) => drawAscii(ctx, [
    '................','................','.....rr..rr.....','...rrRRrrRRrr...','..rRRooRRooRRr..','..rRRoRRRRoRRr..',
    '...rRRRoRRRRr...','..rRoRRRRRRoRr..','...rrRRbbRRrr...','.....rrbbbr.....','.......bb.......','......bbb.......',
    '.......bb.......','......bbbb......','................','................'
  ], { r: '#8c2219', R: '#c93e24', o: '#e87f24', b: '#57371d' }),
  glow_berries: (ctx) => drawAscii(ctx, [
    '.......gg.......','......gGG.......','.......gG.......','.....ooGG.......','....oYOGg.......','.....ooGg.......',
    '.......gGoo.....','.......gGoYo....','.......Ggoo.....','.....ooGg.......','....oYOgG.......','.....ooGg.......',
    '.......gG.......','.......gg.......','................','................'
  ], { g: '#3b6e24', G: '#599c36', o: '#e88e14', O: '#ffbd2e', Y: '#fff59c' }),
  stalagmite: (ctx) => drawAscii(ctx, [
    '................','................','.......d........','.......d........','......dDd.......','......dDd.......',
    '......dLDd......','.....dDLDDd.....','.....dDLDDd.....','....dDDLDDDd....','....dDDLDDDd....','...dDDDLDDDDd...',
    '...dDDDLDDDDd...','..dDDDDLDDDDDd..','..dDDDDLDDDDDd..','..dddddddddddd..'
  ], { d: '#5e493d', D: '#876c5b', L: '#a88a77' }),
  stalactite: (ctx) => drawAscii(ctx, [
    '..dddddddddddd..','..dDDDDLDDDDDd..','..dDDDDLDDDDDd..','...dDDDLDDDDd...','...dDDDLDDDDd...','....dDDLDDDd....',
    '....dDDLDDDd....','.....dDLDDd.....','.....dDLDDd.....','......dLDd......','......dDd.......','......dDd.......',
    '.......d........','.......d........','................','................'
  ], { d: '#5e493d', D: '#876c5b', L: '#a88a77' }),
  sulfur_spike: (ctx) => drawAscii(ctx, [
    '................','.......h........','.......h........','......yHy.......','......yHy.......','.....yYHYy......',
    '.....yYHYy......','....yYYHYYy.....','....yYYHYYy.....','...yYYYHYYYy....','...yYYYHYYYy....','..yYYYYHYYYYy...',
    '..yYYYYHYYYYy...','.yYYYYYHYYYYYy..','.yYYYYYHYYYYYy..','.yyyyyyyyyyyyy..'
  ], { y: '#9c8810', Y: '#dec826', H: '#fff275', h: '#ffffff' }),
  cobweb: (ctx) => drawAscii(ctx, [
    'w......w.......w','.w.....w......w.','..w...www....w..','...w.w.w.w..w...','....ww.w..ww....','...w..www..w....',
    '..w..w.w.w..w...','wwwwwwwwwwwwwwww','..w..w.w.w..w...','...w..www..w....','....ww.w..ww....','...w.w.w.w..w...',
    '..w...www....w..','.w.....w......w.','w......w.......w','................'
  ], { w: '#e6e8eb' }),
  crimson_roots: (ctx) => drawAscii(ctx, [
    '................','................','................','................','................','...r........r...',
    '..rR...r...rR...','..rR..rR...Rr...','...Rr.rR..rR..r.','..rR..Rr..Rr.rR.','..Rr.rR..rR..Rr.','..rR.Rr..Rr.rR..',
    '...RrR...Rr.Rr..','...rrr...rr.rr..','...rrr...rr.rr..','................'
  ], { r: '#8a172e', R: '#db2c4f' }),
  warped_roots: (ctx) => drawAscii(ctx, [
    '................','................','................','................','................','...r........r...',
    '..rR...r...rR...','..rR..rR...Rr...','...Rr.rR..rR..r.','..rR..Rr..Rr.rR.','..Rr.rR..rR..Rr.','..rR.Rr..Rr.rR..',
    '...RrR...Rr.Rr..','...rrr...rr.rr..','...rrr...rr.rr..','................'
  ], { r: '#10706a', R: '#29d4c6' }),
  crimson_fungus: (ctx) => drawAscii(ctx, [
    '................','................','................','................','.....rrrrrr.....','...rrRRoRRRrr...',
    '..rRRRRRRRRoRr..','..rRoRRRRRRRRr..','..rrrrrrrrrrrr..','......ssss......','......sSSs......','......sSSs......',
    '......sSSs......','......sSSs......','......ssss......','................'
  ], { r: '#7d1428', R: '#c2233d', o: '#f2a154', s: '#a88378', S: '#d4b2a7' }),
  warped_fungus: (ctx) => drawAscii(ctx, [
    '................','................','................','................','.....rrrrrr.....','...rrRRoRRRrr...',
    '..rRRRRRRRRoRr..','..rRoRRRRRRRRr..','..rrrrrrrrrrrr..','......ssss......','......sSSs......','......sSSs......',
    '......sSSs......','......sSSs......','......ssss......','................'
  ], { r: '#0e6969', R: '#20b5ad', o: '#e85838', s: '#8fa89f', S: '#bed4cc' })
}
  const MC_COLOR_PALETTES = {
    white: { hex: '#e9ecec', glass: '#ffffff', terra: '#d1b1a1' },
    orange: { hex: '#f07613', glass: '#d87f33', terra: '#a15325' },
    magenta: { hex: '#bd44b3', glass: '#b24cd8', terra: '#95586c' },
    light_blue: { hex: '#3aafd9', glass: '#6699d8', terra: '#716c89' },
    yellow: { hex: '#f8c627', glass: '#e5e533', terra: '#ba8523' },
    lime: { hex: '#70b919', glass: '#7fcc19', terra: '#677534' },
    pink: { hex: '#ed8dac', glass: '#f27fa5', terra: '#a14e4e' },
    gray: { hex: '#3e4447', glass: '#4c4c4c', terra: '#392a23' },
    light_gray: { hex: '#8e8e86', glass: '#999999', terra: '#876a61' },
    cyan: { hex: '#158991', glass: '#4c7f99', terra: '#565b5b' },
    purple: { hex: '#792aac', glass: '#7f3fb2', terra: '#764656' },
    blue: { hex: '#35399d', glass: '#334cb2', terra: '#4a3b5b' },
    brown: { hex: '#724728', glass: '#664c33', terra: '#4d3323' },
    green: { hex: '#546d1b', glass: '#667f33', terra: '#4c532a' },
    red: { hex: '#a12722', glass: '#993333', terra: '#8f3d2e' },
    black: { hex: '#141519', glass: '#191919', terra: '#251610' }
  };
  const ORE_PALETTES = {
    coal: ['#292929', '#414141', '#646464', '#858585'],
    iron: ['#8f6a54', '#ba9075', '#d6b096', '#edd1bd'],
    copper: ['#479973', '#c26542', '#e0815c', '#63c497'],
    gold: ['#a67210', '#dba21c', '#f7cc38', '#fff5a3'],
    redstone: ['#7a0d0d', '#c41616', '#f22424', '#ff7a7a'],
    lapis: ['#102b6b', '#1c48ab', '#2d68e0', '#699cff'],
    diamond: ['#1e9692', '#33d4c8', '#68f2e6', '#c2fff8'],
    emerald: ['#0a7d30', '#16bd4d', '#4ef282', '#c7ffda'],
    quartz: ['#9a938b', '#c8c1b8', '#e7e1d8', '#fffaf0']
  };
  const WOOD_BY_ID = {};
  for (const w of Object.values(WOOD_PALETTES)) WOOD_BY_ID[w.id] = w;

  const STATIC_DRAWERS = {
    // Functional blocks that are not part of the source pack's named terrain set.
    // These keep the same atlas keys while using the new pixel-art palette and shading.
    spawner: c => {
      drawDeepslate(c, false); rect(c, 1, 1, 14, 14, '#151d29');
      rect(c, 3, 3, 10, 10, '#263b4b'); rect(c, 5, 5, 6, 6, '#101923');
      rect(c, 6, 6, 4, 4, '#1b6973'); px(c, 7, 7, '#7df1e4');
      for (let i = 2; i < 14; i += 3) { px(c, i, 1, '#60717d'); px(c, i, 14, '#60717d'); px(c, 1, i, '#60717d'); px(c, 14, i, '#60717d'); }
    },
    anvil: c => {
      drawNoise(c, ['#30343b', '#414750', '#59616b', '#252a31'], 8501, 0.25);
      rect(c, 2, 3, 12, 3, '#171b21'); rect(c, 1, 6, 14, 4, '#727b87');
      rect(c, 3, 10, 10, 2, '#424a55'); rect(c, 5, 12, 6, 3, '#22272e');
      rect(c, 4, 6, 8, 1, '#aeb7c2');
    },
    bed: c => {
      drawWool(c, '#ad3038', 8502);
      rect(c, 0, 0, 16, 4, '#e6e0d4'); rect(c, 0, 4, 16, 1, '#b7b0a5');
      rect(c, 1, 9, 14, 1, '#79232b'); rect(c, 2, 13, 12, 1, '#79232b');
    },
    bookshelf: c => {
      drawPlanks(c, WOOD_PALETTES.Oak, 8503);
      rect(c, 0, 1, 16, 6, '#35251b'); rect(c, 0, 9, 16, 6, '#35251b');
      const bookColors = ['#a83232', '#315b9c', '#34734d', '#c18a32', '#754b91', '#b8b4a7'];
      for (let row = 0; row < 2; row++) for (let x = 1; x < 15; x += 3) {
        const color = bookColors[((x * 3 + row * 2) % bookColors.length)];
        rect(c, x, 2 + row * 8, 2, 5, color); px(c, x, 2 + row * 8, '#e2c887');
        px(c, x + 1, 6 + row * 8, '#2a211b');
      }
    },
    brewing_stand: c => {
      drawNoise(c, ['#454b54', '#59616b', '#343941'], 8504, 0.2);
      rect(c, 7, 1, 2, 11, '#c3a65f'); rect(c, 6, 2, 4, 2, '#e3c77b');
      rect(c, 3, 11, 10, 3, '#3a414b'); rect(c, 4, 10, 8, 2, '#a0a8b2');
      rect(c, 1, 7, 3, 5, '#246c83'); rect(c, 12, 7, 3, 5, '#246c83');
      rect(c, 2, 8, 1, 2, '#81e1ed'); rect(c, 13, 8, 1, 2, '#81e1ed');
    },
    chest_front: c => {
      drawPlanks(c, WOOD_PALETTES.Oak, 8505);
      rect(c, 0, 0, 16, 2, '#4a2c17'); rect(c, 0, 14, 16, 2, '#4a2c17');
      rect(c, 0, 6, 16, 2, '#4a2c17'); rect(c, 1, 2, 14, 4, '#b47a35');
      rect(c, 1, 8, 14, 6, '#9a632b'); rect(c, 6, 6, 4, 3, '#d9b45e');
      rect(c, 7, 7, 2, 2, '#30343b');
    },
    chest_side: c => {
      drawBarrel(c, 'side'); rect(c, 0, 0, 16, 2, '#4a2c17'); rect(c, 0, 14, 16, 2, '#4a2c17');
      rect(c, 0, 7, 16, 2, '#6b461f');
    },
    chest_top: c => drawBarrel(c, 'top'),
    dispenser_front: c => {
      drawCobblestone(c, 8506, false); rect(c, 3, 3, 10, 10, '#24282f');
      rect(c, 5, 5, 6, 6, '#111419'); rect(c, 6, 6, 4, 4, '#4f5965');
      px(c, 7, 7, '#c2cbd4'); px(c, 8, 8, '#747f8c');
    },
    dropper_front: c => {
      drawCobblestone(c, 8507, false); rect(c, 3, 3, 10, 10, '#333941');
      rect(c, 5, 5, 6, 6, '#15191f'); rect(c, 6, 6, 4, 4, '#525b66');
    },
    hopper_side: c => {
      drawNoise(c, ['#292d33', '#3a4048', '#555d68', '#20242a'], 8508, 0.25);
      rect(c, 0, 1, 16, 3, '#737e8b'); rect(c, 0, 4, 16, 1, '#252a31');
      rect(c, 2, 11, 12, 3, '#1d2229'); rect(c, 4, 5, 8, 6, '#424a55');
    },
    hopper_top: c => {
      drawNoise(c, ['#343941', '#454c56', '#5c6571'], 8509, 0.2);
      rect(c, 2, 2, 12, 12, '#20252c'); rect(c, 4, 4, 8, 8, '#0f1318');
      rect(c, 5, 5, 6, 6, '#303842'); rect(c, 6, 6, 4, 4, '#171b21');
    },
    piston_back: c => {
      drawNoise(c, ['#626a74', '#7b8490', '#454c55'], 8510, 0.18);
      rect(c, 1, 1, 14, 14, '#303740'); rect(c, 3, 3, 10, 10, '#68727e');
      rect(c, 5, 5, 6, 6, '#3a424c');
    },
    piston_side: c => {
      drawPlanks(c, WOOD_PALETTES.Oak, 8511);
      rect(c, 0, 0, 16, 3, '#646d78'); rect(c, 0, 3, 16, 1, '#252b33');
      rect(c, 0, 12, 16, 3, '#555e69');
    },
    piston_front: c => {
      drawNoise(c, ['#8a929d', '#6e7783', '#aab2bb'], 8512, 0.16);
      rect(c, 1, 1, 14, 14, '#282e36'); rect(c, 3, 3, 10, 10, '#b18a52');
      rect(c, 4, 4, 8, 8, '#c9a46a'); rect(c, 5, 5, 6, 6, '#8f693a');
    },
    piston_front_sticky: c => {
      drawNoise(c, ['#8a929d', '#6e7783', '#aab2bb'], 8513, 0.16);
      rect(c, 1, 1, 14, 14, '#282e36'); rect(c, 3, 3, 10, 10, '#4c8f2d');
      rect(c, 4, 4, 8, 8, '#79bd43'); rect(c, 5, 5, 6, 6, '#a1d86b');
    },
    piston_head_side: c => {
      drawPlanks(c, WOOD_PALETTES.Oak, 8514);
      rect(c, 0, 0, 16, 2, '#4d5661'); rect(c, 0, 14, 16, 2, '#4d5661');
    },
    tnt_side: c => {
      drawBricks(c, 8515, ['#a92b25', '#cf3b30', '#8f211e', '#e24a3b'], '#4b2724');
      rect(c, 0, 5, 16, 6, '#ded8c8'); rect(c, 0, 6, 16, 1, '#f5eee0');
      rect(c, 0, 10, 16, 1, '#a7a092');
      for (let x = 1; x < 16; x += 4) rect(c, x, 7, 2, 3, '#34302d');
    },
    tnt_top: c => {
      drawNoise(c, ['#a92b25', '#cf3b30', '#8f211e', '#e24a3b'], 8516, 0.2);
      rect(c, 2, 2, 12, 12, '#4a2925'); rect(c, 3, 3, 10, 10, '#d8d0c2');
      rect(c, 5, 5, 6, 6, '#3b3530'); rect(c, 6, 6, 4, 4, '#181818');
    },
    torch: c => {
      rect(c, 7, 6, 2, 9, '#784a28'); rect(c, 6, 4, 4, 3, '#f6aa28');
      rect(c, 7, 2, 2, 3, '#ffe76a'); px(c, 6, 3, '#ff6b21'); px(c, 9, 3, '#ff7d26');
    },
    redstone_torch: c => {
      rect(c, 7, 6, 2, 9, '#784a28'); rect(c, 6, 4, 4, 3, '#c92722');
      rect(c, 7, 2, 2, 3, '#ff5544'); px(c, 6, 3, '#ff8c78'); px(c, 9, 3, '#f13a2f');
    },
    redstone_torch_off: c => {
      rect(c, 7, 6, 2, 9, '#5f432e'); rect(c, 6, 4, 4, 3, '#61201d');
      rect(c, 7, 2, 2, 3, '#8d3028');
    },
    lantern: c => {
      rect(c, 0, 0, 16, 16, '#252a31'); rect(c, 5, 3, 6, 11, '#3b424c');
      rect(c, 6, 5, 4, 7, '#e9a72c'); rect(c, 7, 6, 2, 5, '#fff0a0');
      rect(c, 6, 1, 4, 2, '#707986'); rect(c, 5, 13, 6, 1, '#161a20');
    },
    repeater_off: c => {
      drawStone(c, 8517); rect(c, 7, 2, 2, 12, '#69211d');
      rect(c, 3, 3, 3, 3, '#80302a'); rect(c, 3, 10, 3, 3, '#80302a');
    },
    repeater_on: c => {
      drawStone(c, 8518); rect(c, 7, 2, 2, 12, '#f03b2d');
      rect(c, 3, 3, 3, 3, '#ff7958'); rect(c, 3, 10, 3, 3, '#ff7958');
    },
    comparator_off: c => {
      drawStone(c, 8519); rect(c, 7, 2, 2, 6, '#69211d');
      rect(c, 3, 9, 3, 4, '#80302a'); rect(c, 10, 9, 3, 4, '#80302a');
    },
    comparator_on: c => {
      drawStone(c, 8520); rect(c, 7, 2, 2, 6, '#f03b2d');
      rect(c, 3, 9, 3, 4, '#ff7958'); rect(c, 10, 9, 3, 4, '#ff7958');
    },
    lever: c => {
      drawStone(c, 8521); rect(c, 4, 11, 8, 4, '#5b6571');
      rect(c, 7, 4, 2, 8, '#92633a'); rect(c, 6, 2, 4, 3, '#c84a3c');
    },
    ladder: c => {
      drawPlanks(c, WOOD_PALETTES.Spruce, 8522);
      rect(c, 2, 0, 2, 16, '#a77b45'); rect(c, 12, 0, 2, 16, '#a77b45');
      for (let y = 2; y < 16; y += 4) { rect(c, 3, y, 10, 1, '#d4a86a'); rect(c, 3, y + 1, 10, 1, '#644324'); }
    },
    sign: c => {
      drawPlanks(c, WOOD_PALETTES.Oak, 8523);
      rect(c, 1, 1, 14, 12, '#68411f'); rect(c, 2, 2, 12, 10, '#b9874d');
      rect(c, 4, 4, 8, 1, '#6c4829'); rect(c, 5, 7, 6, 1, '#6c4829');
    },
    enchanting_table_top: c => {
      drawNoise(c, ['#542047', '#71305f', '#3b1839'], 8524, 0.18);
      rect(c, 1, 1, 14, 14, '#25192b'); rect(c, 3, 3, 10, 10, '#8b3f75');
      rect(c, 5, 5, 6, 6, '#252c49'); rect(c, 6, 6, 4, 4, '#53c9c9');
    },
    enchanting_table_side: c => {
      drawNoise(c, ['#4c1d3e', '#6a2c55', '#31182b'], 8525, 0.18);
      rect(c, 0, 11, 16, 5, '#211a27'); rect(c, 2, 12, 12, 2, '#a77a45');
      px(c, 3, 13, '#55d5d2'); px(c, 12, 13, '#55d5d2');
    },
    grass_block_dummy: c => drawGrassTop(c, 202),
    stone: c => drawStone(c, 404),
    dirt: c => drawDirt(c, 101),
    grass_top: c => drawGrassTop(c, 202),
    grass_side: c => drawGrassSide(c, 303),
    snow_side: c => drawSnowyGrassSide(c),
    snow_block: c => drawNoise(c, ['#f0f7fa', '#f7fcff', '#e4eff5', '#ffffff'], 4202),
    cobblestone: c => drawCobblestone(c, 1001, false),
    mossy_cobblestone: c => drawCobblestone(c, 1002, true),
    stone_bricks: c => drawStoneBricks(c, 1011),
    bricks: c => drawBricks(c, 1021),
    nether_bricks: c => drawBricks(c, 1022, ['#46191e', '#592127', '#351116', '#6b2a32'], '#241014'),
    purpur_block: c => drawPurpur(c),
    end_stone_bricks: c => drawStoneBricks(c, 1023, ['#d4d09b', '#ded9a7', '#c5c08c', '#e8e2b2'], '#98936b', '#f0e9b8'),
    sandstone: c => drawSandstone(c, false, 'side'),
    sandstone_top: c => drawSandstone(c, false, 'top'),
    red_sandstone: c => drawSandstone(c, true, 'side'),
    red_sandstone_top: c => drawSandstone(c, true, 'top'),
    obsidian: c => drawObsidian(c, 901),
    blackstone: c => drawBlackstone(c, false),
    polished_blackstone: c => drawBlackstone(c, true),
    deepslate: c => drawDeepslate(c, false),
    deepslate_bricks: c => drawStoneBricks(c, 4310, ['#3d3d45', '#474750', '#33333a', '#52525c'], '#222229', '#61616e'),
    tuff_bricks: c => drawStoneBricks(c, 4311, ['#63665c', '#707368', '#575950', '#7c8073'], '#3e4038', '#919687'),
    prismarine_bricks: c => drawStoneBricks(c, 4315, ['#5aa393', '#67b3a2', '#4c9182', '#74c2b0'], '#346e61', '#94ded0'),
    polished_blackstone_bricks: c => drawStoneBricks(c, 4312, ['#29262e', '#322f38', '#211f26', '#3d3945'], '#131217', '#4d4857'),
    cinnabar_bricks: c => drawStoneBricks(c, 4313, ['#9c2c1a', '#b33622', '#872415', '#c4402b'], '#5c150a', '#db5d48'),
    sulfur_bricks: c => drawStoneBricks(c, 4314, ['#c7b324', '#dbc632', '#b39e1b', '#ebd646'], '#7d6d0e', '#fff078'),
    red_sand: c => drawNoise(c, ['#b85e22', '#c46929', '#ab541c', '#cf7332'], 224),
    dirt_path: c => drawDirtPathTop(c),
    gravel: c => drawNoise(c, ['#777574', '#8b8885', '#a09b97', '#666361', '#b0aaa5'], 225),
    clay: c => drawConcrete(c, '#9ea4b0', 226),
    packed_ice: c => drawGlass(c, null, true),
    ice: c => drawGlass(c, null, true),
    blue_ice: c => drawBlueIce(c),
    glass: c => drawGlass(c, null, false),
    glass_pane: c => drawGlass(c, null, false),
    water: c => drawWater(c),
    lava: c => drawLava(c, false),
    portal: c => drawNetherPortal(c, false),
    end_portal: c => drawEndPortal(c, false),
    netherrack: c => drawNoise(c, ['#6b2d2b', '#7a3533', '#5c2422', '#873d3b', '#4f1e1c'], 107),
    netherrack_side: c => drawNoise(c, ['#6b2d2b', '#7a3533', '#5c2422', '#873d3b'], 4104),
    soul_sand: c => drawSoulSand(c),
    soul_soil: c => drawSoulSoil(c),
    magma: c => drawMagma(c, false),
    bedrock: c => drawBedrock(c),
    glowstone: c => drawGlowstone(c, false),
    redstone_lamp: c => drawRedstoneLamp(c, false),
    redstone_lamp_on: c => drawRedstoneLamp(c, false),
    redstone_dust_off: c => drawRedstoneDust(c),
    redstone_dust_on: c => drawRedstoneDust(c),
    cactus_side: c => drawCactus(c, false),
    cactus_top: c => drawCactus(c, true),
    pumpkin_side: c => drawPumpkin(c, false),
    pumpkin_top: c => drawPumpkin(c, true),
    melon_side: c => drawMelon(c, false),
    melon_top: c => drawMelon(c, true),
    hay_side: c => drawHayBlock(c, false),
    hay_top: c => drawHayBlock(c, true),
    crafting_table_top: c => drawCraftingTop(c),
    crafting_table_side: c => drawCraftingSide(c, false),
    furnace_top: c => drawFurnaceTop(c, false),
    furnace_side: c => drawCobblestone(c, 1032, false),
    furnace_front: c => drawFurnaceFront(c, 'furnace', false),
    furnace_front_on: c => drawFurnaceFront(c, 'furnace_lit', false),
    blast_furnace_front: c => drawFurnaceFront(c, 'blast', false),
    blast_furnace_front_on: c => drawFurnaceFront(c, 'blast', false),
    smoker_front: c => drawFurnaceFront(c, 'smoker', false),
    smoker_front_on: c => drawFurnaceFront(c, 'smoker', false),
    purpur_pillar_top: c => drawPurpurPillar(c, true),
    purpur_pillar_side: c => drawPurpurPillar(c, false),
    bone_block_top: c => drawBoneBlock(c, true),
    bone_block_side: c => drawBoneBlock(c, false),
    podzol_top: c => drawPodzolTop(c),
    podzol_side: c => drawPodzolSide(c),
    mycelium_top: c => drawMyceliumTop(c),
    mycelium_side: c => drawMyceliumSide(c),
    coarse_dirt: c => drawCoarseDirt(c),
    mud: c => drawMud(c),
    moss_block: c => drawMoss(c),
    moss_carpet: c => drawMoss(c),
    tuff: c => drawTuff(c),
    calcite: c => drawCalcite(c),
    dripstone_block: c => drawDripstoneBlock(c),
    basalt_top: c => drawBasalt(c, true),
    basalt_side: c => drawBasalt(c, false),
    sea_lantern: c => drawSeaLantern(c, false),
    sulfur_block: c => drawSulfur(c, false, false),
    potent_sulfur: c => drawSulfur(c, true, false),
    cinnabar: c => drawCinnabar(c),
    sculk: c => drawSculk(c, false),
    crimson_nylium_top: c => drawNylium(c, false, false),
    crimson_nylium_side: c => drawNylium(c, false, true),
    warped_nylium_top: c => drawNylium(c, true, false),
    warped_nylium_side: c => drawNylium(c, true, true),
    crimson_stem_top: c => drawNetherStem(c, false, true),
    crimson_stem_side: c => drawNetherStem(c, false, false),
    warped_stem_top: c => drawNetherStem(c, true, true),
    warped_stem_side: c => drawNetherStem(c, true, false),
    crimson_planks: c => drawPlanks(c, { plank: ['#6e324a', '#612a40', '#7d3b55', '#542337'], seam: '#3b1525' }, 4320),
    warped_planks: c => drawPlanks(c, { plank: ['#286e6c', '#205e5c', '#327d7b', '#1a4f4d'], seam: '#103635' }, 4321),
    nether_wart_block: c => drawWartBlock(c, false),
    warped_wart_block: c => drawWartBlock(c, true),
    shroomlight: c => drawShroomlight(c, false),
    purpur_pillar: c => drawPurpurPillar(c, false),
    bone_block: c => drawBoneBlock(c, false),
    vine: c => drawVine(c),
    leaf_litter: c => drawLeafLitter(c),
    iron_bars: c => drawIronBars(c),
    chain: c => drawChainTex(c),
    campfire: c => drawCampfireEmbers(c, false),
    campfire_top: c => drawCampfireEmbers(c, false),
    barrel_top: c => drawBarrel(c, 'top'),
    barrel_side: c => drawBarrel(c, 'side'),
    barrel_bottom: c => drawPlanks(c, WOOD_BY_ID.spruce, 4166),
    soul_lantern: c => drawSoulLanternGlass(c, false),
    tent_wool: c => drawTentWool(c),
    mushroom_stem: c => drawMushroomBlock(c, 'stem'),
    red_mushroom_block: c => drawMushroomBlock(c, 'red'),
    brown_mushroom_block: c => drawMushroomBlock(c, 'brown'),
    azalea: c => drawAzalea(c, false, false),
    flowering_azalea: c => drawAzalea(c, true, false),
    wheat_crop: c => PLANT_ART.wheat_crop(c),
    carrots_crop: c => PLANT_ART.carrots_crop(c),
    potatoes_crop: c => PLANT_ART.potatoes_crop(c),
    beetroots_crop: c => PLANT_ART.beetroots_crop(c),
    nether_wart_crop: c => PLANT_ART.nether_wart_crop(c)
  };

  function resolve(name) {
    if (STATIC_DRAWERS[name]) return STATIC_DRAWERS[name];
    if (PLANT_ART[name]) return c => PLANT_ART[name](c);

    let m = /^planks_(.+)$/.exec(name);
    if (m && WOOD_BY_ID[m[1]]) return c => drawPlanks(c, WOOD_BY_ID[m[1]], 601);
    m = /^log_(.+)_top$/.exec(name);
    if (m && WOOD_BY_ID[m[1]]) return c => drawLogRings(c, WOOD_BY_ID[m[1]], 709);
    m = /^log_(.+)$/.exec(name);
    if (m && WOOD_BY_ID[m[1]]) return c => drawLogBark(c, WOOD_BY_ID[m[1]], 701);
    m = /^leaves_(.+)$/.exec(name);
    if (m && WOOD_BY_ID[m[1]]) return c => drawLeaves(c, WOOD_BY_ID[m[1]], 720);
    m = /^sapling_(.+)$/.exec(name);
    if (m && WOOD_BY_ID[m[1]]) return c => drawSapling(c, WOOD_BY_ID[m[1]]);
    m = /^door_(.+)_(low|up|item)$/.exec(name);
    if (m && WOOD_BY_ID[m[1]]) {
      const w = WOOD_BY_ID[m[1]];
      if (m[2] === 'item') return c => drawDoorIcon(c, w, false);
      return c => drawDoorHalf(c, w, false, m[2] === 'up');
    }

    m = /^(wool|carpet|concrete|terracotta|stained_glass)_(.+)$/.exec(name);
    if (m && MC_COLOR_PALETTES[m[2]]) {
      const pal = MC_COLOR_PALETTES[m[2]];
      if (m[1] === 'wool' || m[1] === 'carpet') return c => drawWool(c, pal.hex, 3000 + Object.keys(MC_COLOR_PALETTES).indexOf(m[2]));
      if (m[1] === 'concrete') return c => drawConcrete(c, pal.hex, 3100 + Object.keys(MC_COLOR_PALETTES).indexOf(m[2]));
      if (m[1] === 'terracotta') return c => drawConcrete(c, pal.terra, 3200 + Object.keys(MC_COLOR_PALETTES).indexOf(m[2]));
      return c => drawGlass(c, pal.glass, false);
    }

    m = /^deepslate_(.+)_ore$/.exec(name);
    if (m && ORE_PALETTES[m[1]]) return c => drawOre(c, 'deepslate', ORE_PALETTES[m[1]], 4300 + Object.keys(ORE_PALETTES).indexOf(m[1]));
    m = /^(.+)_ore$/.exec(name);
    if (m && ORE_PALETTES[m[1]]) return c => drawOre(c, m[1].startsWith('nether_') ? 'nether' : 'stone', ORE_PALETTES[m[1].replace(/^nether_/, '')] || ORE_PALETTES[m[1]], 300 + Object.keys(ORE_PALETTES).indexOf(m[1].replace(/^nether_/, '')));

    if (name === 'coal_block') return c => drawStorageBlock(c, ['#080808', '#242424', '#3d3d3d', '#555555'], 'coal', 700);
    if (name === 'iron_block') return c => drawStorageBlock(c, ['#7d7d7d', '#bcbcbc', '#e3e3e3', '#ffffff'], 'metal', 701);
    if (name === 'gold_block') return c => drawStorageBlock(c, ['#8c5f0a', '#dba21c', '#f7cc38', '#fff5a3'], 'metal', 702);
    if (name === 'diamond_block') return c => drawStorageBlock(c, ['#0e6867', '#27b8b0', '#68f2e6', '#c2fff8'], 'metal', 703);
    if (name === 'emerald_block') return c => drawStorageBlock(c, ['#087a37', '#16bd4d', '#4ef282', '#c7ffda'], 'emerald', 704);
    if (name === 'lapis_block') return c => drawStorageBlock(c, ['#102b6b', '#1c48ab', '#2d68e0', '#699cff'], 'lapis', 705);
    if (name === 'copper_block') return c => drawStorageBlock(c, ['#8f3b20', '#c26542', '#e0815c', '#ffc1a5'], 'metal', 706);
    if (name === 'netherite_block') return c => drawStorageBlock(c, ['#211c21', '#413940', '#736870', '#9e929b'], 'netherite', 707);
    if (name === 'redstone_block') return c => drawStorageBlock(c, ['#64100c', '#b51a15', '#e83a2a', '#ff7868'], 'metal', 708);

    m = /^(tube|brain|bubble|fire|horn)_coral_block$/.exec(name);
    if (m) {
      const palette = { tube: '#2e5be0', brain: '#e060b0', bubble: '#a626c7', fire: '#d42c2c', horn: '#ebd028' };
      const seed = { tube: 4330, brain: 4331, bubble: 4332, fire: 4333, horn: 4334 };
      return c => drawCoralBlock(c, palette[m[1]], seed[m[1]]);
    }
    if (name === 'dead_coral_block') return c => drawNoise(c, ['#67645f', '#807c75', '#96928a', '#595650'], 4335);

    if (name === 'farmland_dry') return c => drawFarmlandTop(c, false);
    if (name === 'farmland_wet') return c => drawFarmlandTop(c, true);
    if (name === 'log_oak_alt') return c => drawLogRings(c, WOOD_BY_ID.oak, 709);
    if (name === 'red_sandstone') return c => drawSandstone(c, true, 'side');
    if (name === 'terracotta') return c => drawConcrete(c, '#a15325', 3200);
    if (name === 'end_frame_top') return c => drawEndPortalFrame(c, true);
    if (name === 'end_frame_side') return c => drawEndPortalFrame(c, false);
    if (name === 'end_frame_eye') return c => { drawEndPortalFrame(c, true); rect(c, 5, 5, 6, 6, '#3d8779'); rect(c, 7, 7, 2, 2, '#83edc5'); };
    if (name === 'redstone_lamp_on') return c => drawRedstoneLamp(c, false);

    // Stage-independent crop fallback textures used for dropped/preview icons.
    if (name === 'carrots') return c => PLANT_ART.carrots_crop(c);
    if (name === 'potatoes') return c => PLANT_ART.potatoes_crop(c);
    if (name === 'beetroots') return c => PLANT_ART.beetroots_crop(c);
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas context is required to render the replacement block textures.');
  ctx.imageSmoothingEnabled = false;

  function apply() {
    let count = 0;
    for (const name of TEXNAMES) {
      const drawer = resolve(name);
      if (!drawer) continue;
      T(name, painter => {
        ctx.clearRect(0, 0, 16, 16);
        drawer(ctx);
        painter.d.set(ctx.getImageData(0, 0, 16, 16).data);
      });
      count++;
    }
    return count;
  }
  return { apply };

})();
RETEX.apply();
/* ---------- end imported texture pack ---------- */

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
