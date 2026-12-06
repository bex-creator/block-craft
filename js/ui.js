'use strict';
/* =====================================================================
   UI: HUD, hotbar, inventory & container screens, crafting, tooltips, chat
   ===================================================================== */
const sameStack = (a, b) => a && b && a.id === b.id && !a.e && !b.e && (a.d || 0) === (b.d || 0);
const cloneS = (s, n) => s ? { id: s.id, n: n === undefined ? s.n : n, d: s.d || 0, e: s.e ? Object.assign({}, s.e) : null } : null;
class UI {
  constructor() {
    this.open = null; this.held = null; this.ctx = null; this.groups = []; this.hudDirty = true; this.toastT = 0; this.chatLines = []; this.craftArr = null; this.sig = '';
    this.hot = $('hotbar'); this.body = $('ct-body'); this.title = $('ct-title'); this.tip = $('tooltip'); this.heldEl = $('ct-held');
    this.upscale = this.loadUpscale(); this.upscaleApplied = false;
    window.addEventListener('mousemove', e => { this.heldEl.style.left = e.clientX + 'px'; this.heldEl.style.top = e.clientY + 'px'; if (!this.tip.classList.contains('hidden')) { this.tip.style.left = Math.min(window.innerWidth - 270, e.clientX + 14) + 'px'; this.tip.style.top = Math.min(window.innerHeight - 90, e.clientY + 14) + 'px'; } });
    window.addEventListener('resize', () => { this.applyUpscaling(); if (this.open === 'upscale') this.render(); });
    $('scr-container').addEventListener('contextmenu', e => e.preventDefault());
    this.applyUpscaling();
  }
  /* ---------- HUD ---------- */
  refreshHud() { this.hudDirty = true; }
  slotInner(s, el) {
    el.innerHTML = ''; if (!s) return; const img = document.createElement('img'); img.src = iconURL(s.id); img.draggable = false; el.appendChild(img);
    if (s.n > 1) { const c = document.createElement('div'); c.className = 'cnt'; c.textContent = s.n; el.appendChild(c); }
    const mx = maxDur(s); if (mx && s.d > 0) { const d = document.createElement('div'); d.className = 'dur'; const f = 1 - s.d / mx; d.innerHTML = `<div style="width:${f * 100}%;background:hsl(${f * 120},90%,45%)"></div>`; el.appendChild(d); }
    if (s.e && Object.keys(s.e).length) el.style.boxShadow = 'inset 0 0 8px 2px rgba(190,90,255,.65)'; else el.style.boxShadow = '';
  }
  renderHud() {
    const P = G.player; if (!P) return; this.hudDirty = false;
    this.hot.innerHTML = ''; for (let i = 0; i < 9; i++) { const d = document.createElement('div'); d.className = 'hslot' + (i === P.sel ? ' sel' : ''); this.slotInner(P.inv[i], d); d.onmousedown = e => { P.sel = i; this.refreshHud(); e.stopPropagation(); }; this.hot.appendChild(d); }
    const row = (id, n, cls, ch) => { const el = $(id); el.innerHTML = ''; for (let i = 0; i < 10; i++) { const v = n - i * 2, s = document.createElement('span'); s.className = 'ico ' + cls + (v >= 2 ? '' : v === 1 ? ' h' : ' e'); s.textContent = ch; el.appendChild(s); } };
    const cr = P.mode === 'creative'; $('statrow').style.visibility = cr ? 'hidden' : 'visible';
    row('hearts', Math.ceil(P.hp), 'heart', '❤'); row('hunger', Math.ceil(P.food), 'food', '●'); const ap = P.armorPoints()[0]; if (ap > 0) row('armorrow', ap, 'arm', '▼'); else $('armorrow').innerHTML = '';
    const air = $('airrow'); air.innerHTML = ''; if (P.air < 300) { for (let i = 0; i < Math.ceil(P.air / 30); i++) { const s = document.createElement('span'); s.className = 'ico air'; s.textContent = '○'; air.appendChild(s); } }
    $('xpfill').style.width = (P.xpP / P.xpNeed() * 100) + '%'; $('xplvl').textContent = P.level > 0 ? P.level : ''; $('xpbar').style.visibility = cr ? 'hidden' : 'visible';
    const h = P.held(); const hn = $('heldname'); if (h && h.id !== this.lastHeld) { hn.textContent = (ITEMS[h.id].label || ''); hn.style.opacity = 1; clearTimeout(this.hnT); this.hnT = setTimeout(() => hn.style.opacity = 0, 1800); } this.lastHeld = h ? h.id : 0;
    const fx = $('effects'); fx.innerHTML = ''; for (const k in P.fx) { const d = document.createElement('div'); d.textContent = pretty(k) + ' ' + ROMAN[P.fx[k].amp || 1] + ' ' + Math.ceil(P.fx[k].t) + 's'; fx.appendChild(d); }
    G.rend && G.rend.setHeld(h ? h.id : 0);
  }
  flashDamage() { const e = $('dmgflash'); e.style.opacity = 1; clearTimeout(this.dfT); this.dfT = setTimeout(() => e.style.opacity = 0, 150); }
  portalFx(v) { const e = $('overlayfx'); e.style.background = 'radial-gradient(circle,rgba(150,60,255,.25),rgba(80,0,160,.8))'; e.style.opacity = v * .9; }
  toast(t) { const e = $('toast'); e.textContent = t; e.style.opacity = 1; clearTimeout(this.toastT); this.toastT = setTimeout(() => e.style.opacity = 0, 2600); }
  chat(t) { const log = $('chat-log'), d = document.createElement('div'); d.textContent = t; log.appendChild(d); while (log.children.length > 9) log.removeChild(log.firstChild); setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 1000); }, this.chatOpen ? 60000 : 9000); }
  boss(f) { const b = $('boss'); if (f === null) { b.classList.add('hidden'); return; } b.classList.remove('hidden'); $('boss-fill').style.width = Math.max(0, f * 100) + '%'; }
  tick(dt) {
    if (!this.upscaleApplied && typeof G !== 'undefined' && G && G.rend) { this.upscaleApplied = true; this.applyUpscaling(); }
    if (this.hudDirty) this.renderHud();
    if (this.open && this.ctx && this.ctx.tile) { const t = this.ctx.tile, sig = JSON.stringify(t.items) + (t.burn > 0 ? 1 : 0) + Math.floor((t.cook || 0) * 2) + Math.floor((t.brew || 0) * 2); if (sig !== this.sig) { this.sig = sig; this.render(); } }
    if (this.open && this.ctx && this.ctx.other) { const sig = JSON.stringify(this.ctx.tile.items) + JSON.stringify(this.ctx.other.items); if (sig !== this.sig) { this.sig = sig; this.render(); } }
  }
  /* ---------- tooltip ---------- */
  showTip(s, e) {
    if (!s) return; const it = ITEMS[s.id]; let h = `<div class="tn" style="color:${s.e && Object.keys(s.e).length ? '#9ef' : '#fff'}">${it.label}</div>`;
    if (s.e) for (const k in s.e) h += `<div class="tench">${ENCH_NAMES[k]} ${ROMAN[s.e[k]]}</div>`;
    h += `<div class="tdesc">${describe(it)}</div>`; const mx = maxDur(s); if (mx) h += `<div class="tdesc">Durability: ${mx - s.d} / ${mx}</div>`;
    if (it.block && BLOCKS[it.block].shape === 'door') h += ''; this.tip.innerHTML = h; this.tip.classList.remove('hidden'); this.tip.style.left = (e.clientX + 14) + 'px'; this.tip.style.top = (e.clientY + 14) + 'px';
  }
  hideTip() { this.tip.classList.add('hidden'); }
  /* ---------- slots & screens ---------- */
  mkSlot(g, i) {
    const el = document.createElement('div'); el.className = 'slot' + (g.out ? ' out' : ''); const s = g.arr[i]; this.slotInner(s, el);
    if (g.ghost && !s) { el.classList.add('ghost'); }
    el.onmousedown = e => { e.preventDefault(); this.click(g, i, e.button, e.shiftKey); };
    el.onmouseenter = e => { const st = g.arr[i]; if (st) this.showTip(st, e); }; el.onmouseleave = () => this.hideTip(); return el;
  }
  mkGrid(g, cols) { const d = document.createElement('div'); d.className = 'grid'; d.style.gridTemplateColumns = `repeat(${cols},44px)`; for (let i = 0; i < g.arr.length; i++)d.appendChild(this.mkSlot(g, i)); return d; }
  sec(label, el) { const s = document.createElement('div'); s.className = 'sec'; if (label) { const l = document.createElement('div'); l.className = 'lbl'; l.textContent = label; s.appendChild(l); } s.appendChild(el); return s; }
  addPlayerGroups(root) {
    const P = G.player; const inv = { arr: new Proxy(P.inv, {}), role: 'inv', off: 9 };
    const view = (a, o, n) => new Proxy({}, { get: (t, k) => { if (k === 'length') return n; if (typeof k === 'string' && /^\d+$/.test(k)) return a[o + +k]; return undefined; }, set: (t, k, v) => { if (typeof k === 'string' && /^\d+$/.test(k)) { a[o + +k] = v; return true; } return true; } });
    const gi = { arr: view(P.inv, 9, 27), role: 'inv' }, gh = { arr: view(P.inv, 0, 9), role: 'hot' }; this.groups.push(gi, gh);
    root.appendChild(this.sec('Inventory', this.mkGrid(gi, 9))); const hs = this.sec('Hotbar', this.mkGrid(gh, 9)); hs.style.marginTop = '8px'; root.appendChild(hs); this.pgroups = { inv: gi, hot: gh };
  }
  openScreen(name, ctx) {
    if (this.open) this.closeScreen(true); this.open = name; this.ctx = ctx || {}; this.held = null; this.sig = '';
    const P = G.player; if (name === 'furnace' || name === 'brew' || name === 'hopper' || name === 'dispenser' || name === 'chest') { this.ctx.tile = G.world.tile(ctx.x, ctx.y, ctx.z); if (!this.ctx.tile) { this.open = null; return; } if (name === 'chest' && ctx.other) { const ot = G.world.tile(ctx.other.x, ctx.other.y, ctx.other.z); this.ctx.other = ot; } }
    if (name === 'craft') this.craftArr = new Array(9).fill(null); this.enchSeed = this.enchSeed || (Math.random() * 1e6 | 0); this.anvil = [null, null, null];
    this.ench = [null, null]; this.render(); $('scr-container').classList.remove('hidden'); G.releasePointer();
  }
  closeScreen(silent) {
    if (!this.open) return; const P = G.player;
    const ret = arr => { for (let i = 0; i < arr.length; i++) if (arr[i]) { const l = P.give(arr[i]); if (l) G.spawnItem(P.x, P.y + 1, P.z, l); arr[i] = null; } };
    if (this.open === 'craft') ret(this.craftArr); if (this.open === 'inv') ret(P.craft2); if (this.open === 'anvil') { ret(this.anvil); } if (this.open === 'enchant') ret(this.ench);
    if (this.held) { const l = P.give(this.held); if (l) G.spawnItem(P.x, P.y + 1, P.z, l); this.held = null; }
    this.open = null; this.ctx = null; this.hideTip(); this.heldEl.innerHTML = ''; $('scr-container').classList.add('hidden'); this.hudDirty = true; if (!silent) G.requestPointer();
  }
  render() {
    const P = G.player, name = this.open; if (!name) return; this.groups = []; this.body.innerHTML = ''; const root = this.body;
    const flexRow = () => { const d = document.createElement('div'); d.className = 'flex'; return d; };
    const outGroup = (arr, w, h, grid) => ({ arr: this.outArr = [null], out: true, getOut: () => { const r = matchRecipe(grid, w, h); return r ? mkStack(r.out, r.n) : null; }, take: () => { const r = matchRecipe(grid, w, h); if (!r) return null; const o = mkStack(r.out, r.n); for (let i = 0; i < grid.length; i++) if (grid[i]) { grid[i].n--; if (grid[i].n <= 0) grid[i] = null; } return o; } });
    const withOut = (g) => { g.arr[0] = g.getOut(); return g; };
    switch (name) {
      case 'inv': case 'creative': {
        if (P.mode === 'creative') { this.renderCreative(root); break; }
        this.title.textContent = 'Inventory'; const top = flexRow();
        const ga = { arr: P.armor, role: 'armor', filter: (i, s) => { const it = ITEMS[s.id]; return it.armor && it.armor.slot === i; }, ghost: 1 }, go = { arr: new Proxy({}, { get: (t, k) => k === 'length' ? 1 : (k === '0' ? P.off : undefined), set: (t, k, v) => { if (k === '0') P.off = v; return true; } }), role: 'armor' }; this.groups.push(ga, go);
        top.appendChild(this.sec('Armor', this.mkGrid(ga, 1))); top.appendChild(this.sec('Offhand', this.mkGrid(go, 1)));
        const gc = { arr: P.craft2, role: 'craft', onChange: () => { } }; const gout = outGroup(null, 2, 2, P.craft2); withOut(gout); this.groups.push(gc, gout);
        const cr = flexRow(); cr.appendChild(this.mkGrid(gc, 2)); const ar = document.createElement('div'); ar.className = 'arrow'; ar.textContent = '➜'; cr.appendChild(ar); cr.appendChild(this.mkGrid(gout, 1)); top.appendChild(this.sec('Crafting', cr));
        const st = document.createElement('div'); st.style.cssText = 'font-size:12px;color:#444;line-height:1.5'; st.innerHTML = `❤ ${Math.ceil(P.hp)}/20<br>🍗 ${Math.ceil(P.food)}/20<br>🛡 ${P.armorPoints()[0]}<br>XP lvl ${P.level}`; top.appendChild(st);
        root.appendChild(top); this.addPlayerGroups(root); break;
      }
      case 'craft': {
        this.title.textContent = 'Crafting Table'; const grid = this.craftArr; const gc = { arr: grid, role: 'craft' }, gout = outGroup(null, 3, 3, grid); withOut(gout); this.groups.push(gc, gout);
        const cr = flexRow(); cr.appendChild(this.mkGrid(gc, 3)); const ar = document.createElement('div'); ar.className = 'arrow'; ar.textContent = '➜'; cr.appendChild(ar); cr.appendChild(this.mkGrid(gout, 1)); root.appendChild(cr); this.addPlayerGroups(root); break;
      }
      case 'furnace': {
        const t = this.ctx.tile; const nm = { furnace: 'Furnace', blast_furnace: 'Blast Furnace', smoker: 'Smoker' }[t.type]; this.title.textContent = nm;
        const hint = t.type === 'blast_furnace' ? 'Smelts ores & metals 2× faster' : t.type === 'smoker' ? 'Cooks food 2× faster' : 'Smelts, cooks & burns';
        const gi = { arr: t.items.slice(0, 1) && this.sub(t.items, 0, 1), role: 'cont', filter: (i, s) => !!SMELT[s.id] }, gf = { arr: this.sub(t.items, 1, 1), role: 'cont', filter: (i, s) => !!FUEL[s.id] }, go = { arr: this.sub(t.items, 2, 1), role: 'cont', outOnly: true, filter: () => false };
        this.groups.push(gi, gf, go); const row = flexRow(); const col = document.createElement('div'); col.appendChild(this.mkGrid(gi, 1)); const fl = document.createElement('div'); fl.className = 'flame' + (t.burn > 0 ? ' on' : ''); col.appendChild(fl); col.appendChild(this.mkGrid(gf, 1)); row.appendChild(col);
        const pr = document.createElement('div'); pr.innerHTML = `<div class="prog"><div style="width:${t.cook ? Math.min(100, t.cook / (SMELT[t.items[0] && t.items[0].id] ? SMELT[t.items[0].id].time : 10) * 100) : 0}%"></div></div>`; row.appendChild(pr); row.appendChild(this.mkGrid(go, 1)); root.appendChild(this.sec(hint, row)); this.addPlayerGroups(root); break;
      }
      case 'chest': {
        const t = this.ctx.tile, o = this.ctx.other; this.title.textContent = o ? 'Large Chest' : 'Chest'; const g1 = { arr: this.sub(t.items, 0, 27), role: 'cont' }; this.groups.push(g1); const d = document.createElement('div'); d.appendChild(this.mkGrid(g1, 9));
        if (o) { const g2 = { arr: this.sub(o.items, 0, 27), role: 'cont' }; this.groups.push(g2); const d2 = this.mkGrid(g2, 9); d2.style.marginTop = '2px'; d.appendChild(d2); } root.appendChild(this.sec('Contents', d)); this.addPlayerGroups(root); break;
      }
      case 'hopper': case 'dispenser': { const t = this.ctx.tile; this.title.textContent = name === 'hopper' ? 'Hopper' : (t.type === 'dropper' ? 'Dropper' : 'Dispenser'); const g1 = { arr: this.sub(t.items, 0, t.items.length), role: 'cont' }; this.groups.push(g1); root.appendChild(this.sec('Contents', this.mkGrid(g1, name === 'hopper' ? 5 : 3))); this.addPlayerGroups(root); break; }
      case 'brew': {
        const t = this.ctx.tile; this.title.textContent = 'Brewing Stand'; const isP = (i, s) => ITEMS[s.id].potion !== undefined || s.id === ID.water_bottle; const gb = { arr: this.sub(t.items, 0, 3), role: 'cont', filter: isP }, gi = { arr: this.sub(t.items, 3, 1), role: 'cont' }, gf = { arr: this.sub(t.items, 4, 1), role: 'cont', filter: (i, s) => s.id === ID.blaze_powder };
        this.groups.push(gb, gi, gf); const row = flexRow(); row.appendChild(this.sec('Ingredient', this.mkGrid(gi, 1))); row.appendChild(this.sec('Bottles', this.mkGrid(gb, 3))); row.appendChild(this.sec('Fuel (blaze powder)', this.mkGrid(gf, 1)));
        const pr = document.createElement('div'); pr.innerHTML = `<div class="prog" style="width:80px"><div style="width:${t.brew / 15 * 100}%"></div></div><div style="font-size:11px;color:#555">Nether wart → Awkward; then sugar, golden carrot, bone meal, blaze powder, magma, spider eye, glowstone</div>`; row.appendChild(pr); root.appendChild(row); this.addPlayerGroups(root); break;
      }
      case 'anvil': this.renderAnvil(root); break;
      case 'enchant': this.renderEnchant(root); break;
      case 'trade': this.renderTrade(root); break;
      case 'upscale': this.renderUpscale(root); break;
    }
    this.heldEl.innerHTML = ''; if (this.held) { const im = document.createElement('img'); im.src = iconURL(this.held.id); this.heldEl.appendChild(im); if (this.held.n > 1) { const c = document.createElement('div'); c.className = 'cnt'; c.textContent = this.held.n; this.heldEl.appendChild(c); } }
  }
  sub(a, o, n) { return new Proxy({}, { get: (t, k) => { if (k === 'length') return n; if (typeof k === 'string' && /^\d+$/.test(k)) return a[o + +k]; if (k === 'slice') return () => a; return undefined; }, set: (t, k, v) => { if (typeof k === 'string' && /^\d+$/.test(k)) a[o + +k] = v; return true; } }); }
  /* ---------- slot interaction ---------- */
  click(g, i, btn, shift) {
    const arr = g.arr, s = arr[i], P = G.player;
    if (g.out) {
      if (!s) return;
      if (shift) { let guard = 0; while (guard++ < 64) { const r = g.getOut(); if (!r || !P.canTake(r)) break; const o = g.take(); if (!o || o.n <= 0) break; P.give(o); } g.arr[0] = g.getOut(); G.sfx('pop'); this.render(); this.hudDirty = true; return; }
      if (!this.held || (sameStack(this.held, s) && this.held.n + s.n <= maxStack(s.id))) { const o = g.take(); if (!o || o.n <= 0) { this.render(); return; } if (this.held) this.held.n += o.n; else this.held = o; G.sfx('pop'); }
      this.render(); this.hudDirty = true; return;
    }
    if (shift && s) this.quick(g, i);
    else if (btn === 0) {
      if (!this.held) { if (s) { this.held = cloneS(s); arr[i] = null; } }
      else if (g.outOnly) { }
      else if (g.filter && !g.filter(i, this.held)) { }
      else if (!s) { arr[i] = this.held; this.held = null; }
      else if (sameStack(s, this.held)) { const m = Math.min(this.held.n, maxStack(s.id) - s.n); s.n += m; this.held.n -= m; if (this.held.n <= 0) this.held = null; }
      else { arr[i] = this.held; this.held = cloneS(s); }
    } else if (btn === 2) {
      if (!this.held) { if (s) { const h = Math.ceil(s.n / 2); this.held = cloneS(s, h); s.n -= h; if (s.n <= 0) arr[i] = null; } }
      else if (g.outOnly || (g.filter && !g.filter(i, this.held))) { }
      else { if (!s) { arr[i] = cloneS(this.held, 1); this.held.n--; } else if (sameStack(s, this.held) && s.n < maxStack(s.id)) { s.n++; this.held.n--; } if (this.held && this.held.n <= 0) this.held = null; }
    }
    if (this.open === 'inv' || this.open === 'craft') { /* recompute craft output on render */ }
    this.hudDirty = true; G.sfx('click'); this.render(); G.world && 0;
  }
  moveInto(st, gs) {
    for (const g of gs) { if (g.out || g.outOnly) continue; for (let i = 0; i < g.arr.length && st.n > 0; i++) { const s = g.arr[i]; if (s && sameStack(s, st) && s.n < maxStack(s.id) && (!g.filter || g.filter(i, st))) { const m = Math.min(st.n, maxStack(s.id) - s.n); s.n += m; st.n -= m; } } }
    for (const g of gs) { if (g.out || g.outOnly) continue; for (let i = 0; i < g.arr.length && st.n > 0; i++) { if (!g.arr[i] && (!g.filter || g.filter(i, st))) { g.arr[i] = cloneS(st); st.n = 0; } } } return st.n <= 0;
  }
  quick(g, i) {
    const s = g.arr[i]; if (!s) return; const gi = this.pgroups ? this.pgroups.inv : null, gh = this.pgroups ? this.pgroups.hot : null; const cont = this.groups.filter(x => (x.role === 'cont' || x.role === 'armor' && x !== g) && !x.outOnly);
    let targets; if (g.role === 'inv') targets = [...this.groups.filter(x => x.role === 'armor' && x.filter), ...cont.filter(x => x.role === 'cont'), gh]; else if (g.role === 'hot') targets = [...this.groups.filter(x => x.role === 'armor' && x.filter), ...cont.filter(x => x.role === 'cont'), gi]; else targets = [gi, gh];
    targets = targets.filter(Boolean); const st = cloneS(s); this.moveInto(st, targets); if (st.n <= 0) g.arr[i] = null; else s.n = st.n;
  }
  /* ---------- creative ---------- */
  renderCreative(root) {
    this.title.textContent = 'Creative Inventory'; const inp = document.createElement('input'); inp.className = 'csearch'; inp.placeholder = 'Search items...'; inp.value = this.csearch || ''; root.appendChild(inp);
    const grid = document.createElement('div'); grid.className = 'cgrid'; root.appendChild(grid);
    const fill = () => { grid.innerHTML = ''; const q = (this.csearch || '').toLowerCase(); for (const it of ITEM_LIST) { if (q && !it.label.toLowerCase().includes(q) && !it.name.includes(q)) continue; const el = document.createElement('div'); el.className = 'slot'; this.slotInner(mkStack(it.id, 1), el); el.onmousedown = e => { e.preventDefault(); this.held = mkStack(it.id, e.button === 2 ? 1 : it.stack); this.render(); }; el.onmouseenter = e => this.showTip(mkStack(it.id, 1), e); el.onmouseleave = () => this.hideTip(); grid.appendChild(el); } };
    fill(); inp.oninput = () => { this.csearch = inp.value; fill(); }; inp.onkeydown = e => e.stopPropagation(); inp.onkeyup = e => e.stopPropagation();
    this.addPlayerGroups(root); const tr = document.createElement('button'); tr.className = 'cbtn'; tr.textContent = '🗑 Delete held item'; tr.onclick = () => { this.held = null; this.render(); }; root.appendChild(tr);
    const ga = { arr: G.player.armor, role: 'armor', filter: (i, s) => { const it = ITEMS[s.id]; return it.armor && it.armor.slot === i; } }; this.groups.push(ga); root.appendChild(this.sec('Armor', (() => { const d = this.mkGrid(ga, 4); return d; })()));
  }
  /* ---------- anvil ---------- */
  anvilCalc() {
    const [a, b] = this.anvil; this.anvilOut = null; this.anvilCost = 0; this.anvilUse = 0; if (!a) return; const ia = ITEMS[a.id], mx = maxDur(a); if (!mx) return;
    if (b && b.id === a.id) { const rem = (mx - a.d) + (mx - b.d) + Math.floor(mx * .12); const o = cloneS(a); o.d = Math.max(0, mx - Math.min(mx, rem)); o.e = Object.assign({}, a.e || {}, b.e || {}); if (!Object.keys(o.e).length) o.e = null; this.anvilOut = o; this.anvilCost = 2; this.anvilUse = 1; }
    else if (b) { const mat = ia.tool ? ia.tool.mat : ia.armor ? ia.armor.mat : null; const key = { wood: '#planks', stone: '#cobble', copper: 'copper_ingot', iron: 'iron_ingot', gold: 'gold_ingot', diamond: 'diamond', netherite: 'netherite_ingot', leather: 'leather' }[mat]; if (key && km(resKey(key), b) && a.d > 0) { const per = Math.ceil(mx * .25), use = Math.min(b.n, Math.ceil(a.d / per)); const o = cloneS(a); o.d = Math.max(0, a.d - per * use); this.anvilOut = o; this.anvilCost = use; this.anvilUse = use; } }
  }
  renderAnvil(root) {
    this.title.textContent = 'Anvil — repair & combine'; this.anvilCalc(); const g = { arr: this.anvil, role: 'cont', filter: (i) => i < 2 }; this.groups.push(g);
    const gout = { arr: [this.anvilOut], out: true, getOut: () => this.anvilOut, take: () => { const P = G.player; if (P.mode !== 'creative' && P.level < this.anvilCost) { G.toast('Need ' + this.anvilCost + ' levels'); return cloneS(this.anvilOut, 0); } const o = this.anvilOut; if (P.mode !== 'creative') P.level -= this.anvilCost; this.anvil[0] = null; if (this.anvil[1]) { this.anvil[1].n -= this.anvilUse; if (this.anvil[1].n <= 0) this.anvil[1] = null; } this.anvilCalc(); G.sfx('anvil'); return o; } };
    const g2 = { arr: this.sub(this.anvil, 0, 2), role: 'cont' }; this.groups.pop(); this.groups.push(g2); const row = document.createElement('div'); row.className = 'flex'; row.appendChild(this.mkGrid(g2, 2)); const ar = document.createElement('div'); ar.className = 'arrow'; ar.textContent = '➜'; row.appendChild(ar); this.groups.push(gout); row.appendChild(this.mkGrid(gout, 1));
    const c = document.createElement('div'); c.style.cssText = 'font-size:12px;color:#444'; c.textContent = this.anvilOut ? `Cost: ${this.anvilCost} level(s)` : 'Put a damaged tool/armor + same item or repair material'; row.appendChild(c); root.appendChild(row); this.addPlayerGroups(root);
  }
  /* ---------- enchanting ---------- */
  enchOptions(s) {
    if (!s) return []; const it = ITEMS[s.id]; let pool = []; if (it.tool) { const t = it.tool.type; if (['pickaxe', 'axe', 'shovel', 'hoe'].includes(t)) pool = ['eff', 'unb']; else if (t === 'sword') pool = ['sharp', 'unb']; else pool = ['unb']; } else if (it.armor) pool = ['prot', 'unb']; else return [];
    return [0, 1, 2].map(i => { const r = rng32(this.enchSeed * 7 + i * 13 + s.id); const k = pool[Math.floor(r() * pool.length)], lv = Math.min(k === 'unb' ? 3 : 5, i + 1 + (r() < .3 && i === 2 ? 1 : 0)); return { k, lv, cost: i + 1 }; });
  }
  renderEnchant(root) {
    this.title.textContent = 'Enchanting Table'; const g = { arr: this.sub(this.ench, 0, 2), role: 'cont', filter: (i, s) => i === 0 ? (!!ITEMS[s.id].tool || !!ITEMS[s.id].armor) && !s.e : s.id === ID.lapis_lazuli }; this.groups.push(g);
    const row = document.createElement('div'); row.className = 'flex'; row.appendChild(this.sec('Item / Lapis', this.mkGrid(g, 1))); const opts = this.enchOptions(this.ench[0]), P = G.player, lap = this.ench[1] ? this.ench[1].n : 0; const col = document.createElement('div'); col.style.minWidth = '250px';
    if (!opts.length) col.innerHTML = '<div style="font-size:12px;color:#555">Place an un-enchanted tool or armor piece and lapis lazuli.</div>';
    opts.forEach((o, i) => { const b = document.createElement('button'); b.className = 'cbtn ctbtn'; b.textContent = `${ENCH_NAMES[o.k]} ${ROMAN[o.lv]} — ${o.cost} level(s) + ${o.cost} lapis`; b.disabled = !(P.mode === 'creative' || (P.level >= o.cost && lap >= o.cost)); b.onclick = () => { if (P.mode !== 'creative') { P.level -= o.cost; this.ench[1].n -= o.cost; if (this.ench[1].n <= 0) this.ench[1] = null; } this.ench[0].e = { [o.k]: o.lv }; this.enchSeed = Math.random() * 1e6 | 0; G.sfx('level'); this.hudDirty = true; this.render(); }; col.appendChild(b); });
    row.appendChild(col); const lv = document.createElement('div'); lv.style.cssText = 'font-size:12px;color:#444'; lv.textContent = 'Your level: ' + P.level; row.appendChild(lv); root.appendChild(row); this.addPlayerGroups(root);
  }
  /* ---------- trading ---------- */
  openTrade(mob) { this.openScreen('trade', { mob }); }
  count(id) { let n = 0; for (const s of G.player.inv) if (s && s.id === id) n += s.n; return n; }
  remove(id, n) { for (let i = 0; i < 36 && n > 0; i++) { const s = G.player.inv[i]; if (s && s.id === id) { const m = Math.min(n, s.n); s.n -= m; n -= m; if (s.n <= 0) G.player.inv[i] = null; } } }
  renderTrade(root) {
    this.title.textContent = 'Villager Trading'; const m = this.ctx.mob; if (!m.trades) { const r = rng32(m.id * 7919); const pool = TRADES.slice(); m.trades = []; while (m.trades.length < 5) m.trades.push(pool.splice(Math.floor(r() * pool.length), 1)[0]); }
    const box = document.createElement('div'); box.style.minWidth = '320px';
    for (const t of m.trades) {
      const gv = ID[t.give[0]], gt = ID[t.get[0]], has = this.count(gv) >= t.give[1]; const b = document.createElement('button'); b.className = 'cbtn ctbtn'; b.disabled = !has;
      b.innerHTML = `<img src="${iconURL(gv)}" style="width:26px;vertical-align:middle;image-rendering:pixelated"> ${t.give[1]} ${ITEMS[gv].label}  ➜  <img src="${iconURL(gt)}" style="width:26px;vertical-align:middle;image-rendering:pixelated"> ${t.get[1]} ${ITEMS[gt].label}`;
      b.onclick = () => { if (this.count(gv) < t.give[1]) return; this.remove(gv, t.give[1]); const l = G.player.give(mkStack(gt, t.get[1])); if (l) G.spawnItem(G.player.x, G.player.y + 1, G.player.z, l); G.sfx('level'); G.player.addXp(1); this.render(); this.hudDirty = true; }; box.appendChild(b);
    }
    root.appendChild(box); this.addPlayerGroups(root);
  }
  /* ---------- upscaling ---------- */
  loadUpscale() {
    const def = { scale: 1, filter: 'pixelated', sharpen: 0, uiScale: 1 };
    try { return Object.assign(def, JSON.parse(localStorage.getItem('ui_upscale') || '{}')); } catch { return def; }
  }
  saveUpscale() { try { localStorage.setItem('ui_upscale', JSON.stringify(this.upscale)); } catch { } }
  setUpscale(patch) {
    Object.assign(this.upscale, patch); this.saveUpscale(); this.applyUpscaling();
    if (this.open === 'upscale') this.render();
  }
  applyUpscaling() {
    const { scale, filter, sharpen, uiScale } = this.upscale;
    const rend = typeof G !== 'undefined' && G && G.rend;
    const canvas = (rend && (rend.canvas || rend.domElement || (rend.gl && rend.gl.canvas) || (rend.renderer && rend.renderer.domElement))) || document.querySelector('canvas');
    if (canvas) {
      canvas.style.imageRendering = filter === 'pixelated' ? 'pixelated' : 'auto';
      canvas.style.filter = sharpen > 0 ? `contrast(${1 + sharpen * 0.08})` : '';
    }
    if (rend) {
      rend.renderScale = scale; rend.upscaleFilter = filter; rend.sharpen = sharpen;
      if (typeof rend.setRenderScale === 'function') rend.setRenderScale(scale, filter, sharpen);
      else if (rend.renderer && typeof rend.renderer.setPixelRatio === 'function') { rend.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2) * scale); if (typeof rend.resize === 'function') rend.resize(); }
      else if (typeof rend.resize === 'function') rend.resize();
    }
    for (const id of ['hotbar', 'statrow', 'xpbar']) { const el = $(id); if (el) el.style.zoom = uiScale !== 1 ? uiScale : ''; }
  }
  renderUpscale(root) {
    this.title.textContent = 'Upscaling & Display'; const u = this.upscale;
    const w = window.innerWidth, h = window.innerHeight, rw = Math.max(1, Math.round(w * u.scale)), rh = Math.max(1, Math.round(h * u.scale));
    const mkBtn = (label, active, fn) => {
      const b = document.createElement('button'); b.className = 'cbtn'; b.textContent = label;
      b.style.cssText = active ? 'outline:2px solid #4af;font-weight:bold;margin:2px' : 'margin:2px';
      b.onclick = () => { G.sfx && G.sfx('click'); fn(); }; return b;
    };
    const info = document.createElement('div'); info.style.cssText = 'font-size:12px;color:#444;margin-bottom:8px';
    info.textContent = `Internal: ${rw}×${rh}  ➜  Display: ${w}×${h} (${Math.round(u.scale * 100)}%)`;
    root.appendChild(info);

    const presets = document.createElement('div'); presets.className = 'flex';
    [[0.5, 'Ultra Perf (50%)'], [0.67, 'Performance (67%)'], [0.75, 'Balanced (75%)'], [0.85, 'Quality (85%)'], [1, 'Native (100%)']]
      .forEach(([v, lbl]) => presets.appendChild(mkBtn(lbl, Math.abs(u.scale - v) < 0.015, () => this.setUpscale({ scale: v }))));
    root.appendChild(this.sec('Resolution Presets', presets));

    const slRow = document.createElement('div'); slRow.className = 'flex'; slRow.style.alignItems = 'center';
    const sl = document.createElement('input'); sl.type = 'range'; sl.min = 25; sl.max = 100; sl.step = 5; sl.value = Math.round(u.scale * 100);
    sl.oninput = () => this.setUpscale({ scale: sl.value / 100 });
    sl.onkeydown = e => e.stopPropagation(); sl.onkeyup = e => e.stopPropagation();
    const slVal = document.createElement('span'); slVal.style.cssText = 'font-size:12px;margin-left:8px;min-width:40px'; slVal.textContent = sl.value + '%';
    slRow.appendChild(sl); slRow.appendChild(slVal);
    root.appendChild(this.sec('Custom Render Scale', slRow));

    const filt = document.createElement('div'); filt.className = 'flex';
    filt.appendChild(mkBtn('Nearest (Crisp / Retro)', u.filter === 'pixelated', () => this.setUpscale({ filter: 'pixelated' })));
    filt.appendChild(mkBtn('Bilinear (Smooth)', u.filter === 'smooth', () => this.setUpscale({ filter: 'smooth' })));
    root.appendChild(this.sec('Upscale Filter', filt));

    const shRow = document.createElement('div'); shRow.className = 'flex';
    [0, 1, 2, 3].forEach(v => shRow.appendChild(mkBtn(v === 0 ? 'Off' : `Level ${v}`, u.sharpen === v, () => this.setUpscale({ sharpen: v }))));
    root.appendChild(this.sec('Sharpening', shRow));

    const hudRow = document.createElement('div'); hudRow.className = 'flex';
    [[0.75, '75%'], [1, '100%'], [1.25, '125%'], [1.5, '150%']].forEach(([v, lbl]) => hudRow.appendChild(mkBtn(lbl, u.uiScale === v, () => this.setUpscale({ uiScale: v }))));
    root.appendChild(this.sec('HUD Scale', hudRow));

    const foot = document.createElement('div'); foot.style.marginTop = '10px';
    foot.appendChild(mkBtn('Reset Defaults', false, () => this.setUpscale({ scale: 1, filter: 'pixelated', sharpen: 0, uiScale: 1 })));
    foot.appendChild(mkBtn('Done', false, () => this.closeScreen()));
    root.appendChild(foot);
  }
}
