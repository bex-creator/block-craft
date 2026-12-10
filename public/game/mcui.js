'use strict';
/* =====================================================================
   MCUI: classic-Minecraft look + World Settings glue (loaded after main.js)
   - procedural pixel textures (dirt / stone) exposed as CSS variables
   - pixel-art HUD icons (hearts, hunger, armor, bubbles) generated on a canvas
   - soft UI click / slider ticks
   - World Settings: "new world" panel (main menu / world list) + live panel (pause menu)
   ===================================================================== */
(function () {
  const root = document.documentElement;
  const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* ---------- procedural 16x16 block textures ---------- */
  function tile(base, shades, seed, density) {
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'), r = mulberry(seed);
    x.fillStyle = base; x.fillRect(0, 0, 16, 16);
    for (let py = 0; py < 16; py++) for (let px = 0; px < 16; px++) if (r() < density) { x.fillStyle = shades[(r() * shades.length) | 0]; x.fillRect(px, py, 1, 1); }
    return c.toDataURL();
  }
  root.style.setProperty('--t-dirt', 'url(' + tile('#7a5539', ['#6a4a31', '#876147', '#5b3f29', '#926b4c', '#6f4d34'], 11, .55) + ')');
  root.style.setProperty('--t-stone', 'url(' + tile('#7d7d7d', ['#707070', '#8a8a8a', '#686868', '#969696', '#777'], 23, .5) + ')');
  root.style.setProperty('--t-dark', 'url(' + tile('#3a3a3a', ['#333', '#414141', '#2e2e2e', '#454545'], 37, .5) + ')');

  /* ---------- pixel icons ---------- */
  const PAL = {
    heart: { X: '#d81c1c', h: '#ff9a9a', d: '#8c0e0e' }, heartE: { X: '#3b1313', h: '#3b1313', d: '#2a0c0c' },
    food: { X: '#c4772f', h: '#f2b567', d: '#7a4318', b: '#f1e6cf' }, foodE: { X: '#2e1d0c', h: '#2e1d0c', d: '#24160a', b: '#3a3226' },
    arm: { X: '#c9d3dc', h: '#ffffff', d: '#7d8892' }, armE: { X: '#33383d', h: '#33383d', d: '#2a2e32' },
    air: { X: '#4da6ff', h: '#d6efff', d: '#2a6fc0' },
  };
  const MAPS = {
    heart: ['.XXX.XXX.', 'XhhXXXXXX', 'XhXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXd', '.XXXXXXd.', '..XXXXd..', '...XXd...', '....d....'],
    food: ['....XXXX.', '...XhXXXX', '..XhXXXXX', '..XXXXXXX', '..XXXXXXd', '.bXXXXXd.', 'bb.XXdd..', '.b.......', '.........'],
    arm: ['.XX...XX.', 'XXXX.XXXX', 'XhXXXXXdX', 'XhXXXXXdX', '.XXXXXXd.', '.XXXXXXd.', '.XXXXXXd.', '.XXXXXdd.', '..dddddd.'],
    air: ['..XXXXX..', '.XhhXXXX.', 'XhXXXXXXX', 'XhXXXXXXX', 'XXXXXXXXX', 'XXXXXXXXX', 'XXXXXXXdX', '.XXXXXdd.', '..XXXdd..'],
  };
  function icon(kind, pal, half) { // half: 'L' keeps the left half filled, 'R' the right half (rest uses the empty palette)
    const m = MAPS[kind], n = m.length, w = m[0].length, c = document.createElement('canvas'); c.width = w + 2; c.height = n + 2; const x = c.getContext('2d');
    const filled = (px, py) => px >= 0 && py >= 0 && px < w && py < n && m[py][px] !== '.';
    for (let py = -1; py <= n; py++) for (let px = -1; px <= w; px++) {
      if (filled(px, py)) { const p = (half === 'L' && px > 4) || (half === 'R' && px < 4) ? PAL[kind + 'E'] || pal : pal; x.fillStyle = p[m[py][px]] || p.X; x.fillRect(px + 1, py + 1, 1, 1); }
      else if (filled(px + 1, py) || filled(px - 1, py) || filled(px, py + 1) || filled(px, py - 1)) { x.fillStyle = '#000'; x.fillRect(px + 1, py + 1, 1, 1); }
    }
    return 'url(' + c.toDataURL() + ')';
  }
  const css = [];
  const add = (sel, img) => css.push(sel + '{background-image:' + img + '}');
  add('.ico.heart', icon('heart', PAL.heart)); add('.ico.heart.h', icon('heart', PAL.heart, 'L')); add('.ico.heart.e', icon('heart', PAL.heartE));
  add('.ico.food', icon('food', PAL.food)); add('.ico.food.h', icon('food', PAL.food, 'R')); add('.ico.food.e', icon('food', PAL.foodE));
  add('.ico.arm', icon('arm', PAL.arm)); add('.ico.arm.h', icon('arm', PAL.arm, 'L')); add('.ico.arm.e', icon('arm', PAL.armE));
  add('.ico.air', icon('air', PAL.air));
  const st = document.createElement('style'); st.textContent = css.join('\n'); document.head.appendChild(st);

  /* ---------- soft UI sounds ---------- */
  let lastTick = 0;
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('button, select, .rb-tab'); if (!t || t.disabled) return;
    if (typeof G !== 'undefined' && G.sfx) G.sfx('click');
  }, true);
  document.addEventListener('input', e => {
    if (e.target && e.target.type === 'range') { const n = performance.now(); if (n - lastTick > 70) { lastTick = n; G.sfx('click'); } }
  }, true);

  /* ---------- World Settings ---------- */
  const $ = id => document.getElementById(id);
  const KEY = 'voxelands.newworld';
  function syncControls() {
    document.querySelectorAll('[data-cycle]').forEach(b => { const s = $(b.dataset.cycle); if (s) b.textContent = b.dataset.label + ': ' + s.options[s.selectedIndex].text; });
    document.querySelectorAll('[data-toggle]').forEach(b => { const c = $(b.dataset.toggle); if (c) { b.textContent = b.dataset.label + ': ' + (c.checked ? 'ON' : 'OFF'); b.classList.toggle('on', c.checked); } });
    const bs = $('cw-biome'); if (bs) $('cw-biome-v').textContent = BIOME_LABELS[(+bs.value || 3) - 1];
    document.querySelectorAll('input[type=range]').forEach(el => el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%'));
  }
  function saveDefaults() { try { localStorage.setItem(KEY, JSON.stringify({ name: $('cw-name').value, mode: $('cw-mode').value, diff: $('cw-diff').value, biome: $('cw-biome').value, bonus: $('cw-bonus').checked })); } catch (e) { } }
  function loadDefaults() { try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); if (d.mode) $('cw-mode').value = d.mode; if (d.diff !== undefined) $('cw-diff').value = d.diff; if (d.biome) $('cw-biome').value = d.biome; if (d.bonus !== undefined) $('cw-bonus').checked = !!d.bonus; if (d.name) $('cw-name').value = d.name; } catch (e) { } }
  function openCreate(fromMain) {
    loadDefaults(); $('cw-title').textContent = fromMain ? 'World Settings' : 'Create New World'; $('cw-go').textContent = fromMain ? 'Create World' : 'Create New World';
    $('cw-cancel').dataset.act = fromMain ? 'back-main' : 'back-worlds'; $('cw-cancel').textContent = fromMain ? 'Back' : 'Cancel'; syncControls();
  }
  function openLive() {
    const m = G.meta, P = G.player; if (!m || !P) return;
    $('ws-name').value = m.name || ''; $('ws-mode').value = P.mode; $('ws-diff').value = String(G.diff); $('ws-debug').checked = !$('debug').classList.contains('hidden');
    $('ws-seed').textContent = String(m.seed); $('ws-dim').textContent = ['Overworld', 'Underworld', 'The End'][(G.world && G.world.dim) || 0];
    $('ws-biome').textContent = (m.genV || 1) >= 3 ? BIOME_LABELS[(m.biomeSize || 3) - 1] : 'Classic';
    $('ws-name').disabled = !!G.guest; hideMenus(); $('scr-wset').classList.remove('hidden'); syncControls();
  }
  document.body.addEventListener('click', e => {
    const cyc = e.target.closest('[data-cycle]'), tog = e.target.closest('[data-toggle]');
    if (cyc) { const s = $(cyc.dataset.cycle); s.selectedIndex = (s.selectedIndex + 1) % s.options.length; syncControls(); if (cyc.dataset.cycle.startsWith('cw-')) saveDefaults(); return; }
    if (tog) { const c = $(tog.dataset.toggle); c.checked = !c.checked; syncControls(); if (tog.dataset.toggle.startsWith('cw-')) saveDefaults(); return; }
    const t = e.target.closest('[data-act]'); if (!t) return;
    switch (t.dataset.act) {
      case 'main-world': showMenu('scr-create'); openCreate(true); break;
      case 'create-world': openCreate(false); break;
      case 'pause-world': openLive(); break;
      case 'ws-done': {
        const m = G.meta, P = G.player; if (m && P) {
          const nm = $('ws-name').value.trim(); if (nm && !G.guest) m.name = nm;
          const mode = $('ws-mode').value; if (mode !== P.mode) { P.mode = mode; m.mode = mode; P.flying = false; G.ui.refreshHud(); }
          const d = +$('ws-diff').value; if (d !== G.diff) { G.diff = d; m.diff = d; }
          if ($('ws-debug').checked === $('debug').classList.contains('hidden')) $('debug').classList.toggle('hidden');
          if (G.toast) G.toast('World settings saved'); saveGame();
        }
        hideMenus(); $('scr-pause').classList.remove('hidden'); break;
      }
    }
  });
  ['input', 'change'].forEach(ev => document.addEventListener(ev, e => {
    if (e.target.type === 'range') { const el = e.target; el.style.setProperty('--p', ((el.value - el.min) / (el.max - el.min) * 100) + '%'); }
    if (e.target.id === 'cw-biome') { syncControls(); saveDefaults(); }
    if (e.target.id === 'cw-name') saveDefaults();
  }));
  // settings sliders get their fill refreshed when the settings screen opens
  new MutationObserver(() => { if (!$('scr-settings').classList.contains('hidden')) syncControls(); }).observe($('scr-settings'), { attributes: true, attributeFilter: ['class'] });
  syncControls();
})();
