'use strict';
/* =====================================================================
   MULTIPLAYER LOBBY UI — one-click hosting, join-by-code, live connection status,
   retry button, invite copy, player list, in-game connection badge / banner.
   ===================================================================== */
{
  const net = G.net, el = id => document.getElementById(id);
  const LABEL = { idle: 'Offline', creating: 'Creating room…', hosting: 'Hosting', searching: 'Searching…', connecting: 'Connecting…', connected: 'Connected', reconnecting: 'Reconnecting…', failed: 'Failed' };
  const COLOR = { idle: '#aaa', creating: '#ff5', hosting: '#7dff7a', searching: '#ff5', connecting: '#ff5', connected: '#7dff7a', reconnecting: '#ffa040', failed: '#ff5555' };
  const myName = () => { const n = (el('mp-name').value || 'Steve').trim().slice(0, 16) || 'Steve'; net.name = n; try { localStorage.setItem('vx_name', n); } catch (e) { } return n; };
  try { const n = localStorage.getItem('vx_name'); if (n) el('mp-name').value = n; } catch (e) { }
  const inviteLink = code => location.origin + location.pathname.replace(/index\.html$/, '') + '?join=' + code;
  const inviteText = code => 'Join my VOXELANDS world!  Room code: ' + fmtCode(code) + '\n' + inviteLink(code);
  const copy = async (text, ok) => {
    try { await navigator.clipboard.writeText(text); } catch (e) { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (x) { } t.remove(); }
    if (G.toast) G.toast(ok || 'Copied!');
  };
  const dot = s => '<span class="dot" style="background:' + COLOR[s] + '"></span>';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* ---------- state rendering ---------- */
  let retryFn = null, helloTimer = null;
  function render() {
    const s = net.state, msg = net.stateMsg;
    const js = el('mp-join-state'); if (js) js.innerHTML = (net.role === 'guest' || s === 'failed' && net.role !== 'host') && s !== 'idle' ? dot(s) + '<b>' + LABEL[s] + '</b> — ' + esc(msg) : '';
    const jb = el('mp-join-btn'); if (jb) jb.disabled = ['searching', 'connecting', 'reconnecting'].includes(s) && net.role === 'guest';
    const hs = el('mp-host-state'); const guest = G.guest || net.role === 'guest';
    if (hs) hs.innerHTML = dot(s) + '<b>' + LABEL[s] + '</b> — ' + esc(msg || (guest ? 'You are a guest in this world.' : 'Not hosting yet.'));
    const code = net.room && net.room.code, rc = el('mp-room-code');
    el('host-controls').classList.toggle('hidden', guest || !code); if (rc) rc.textContent = code ? fmtCode(code) : '------';
    const rb = el('mp-retry'), hb = el('mp-host-retry'); const showRetry = s === 'failed' && !!retryFn;
    if (rb) rb.classList.toggle('hidden', !(showRetry && net.role !== 'host' && !G.running)); if (hb) hb.classList.toggle('hidden', !showRetry);
    const bn = el('netbanner'); if (bn) { const show = G.running && (s === 'reconnecting' || (s === 'failed' && (G.guest || net.role === 'host'))); bn.classList.toggle('hidden', !show); bn.innerHTML = show ? dot(s) + esc(msg) + (s === 'failed' ? '  <span class="hint">(Esc → Multiplayer → Retry)</span>' : '') : ''; }
    badge();
  }
  function badge() {
    const b = el('netbadge'); if (!b) return; const on = (net.isHost || net.isGuest) && G.running && net.state !== 'idle';
    b.classList.toggle('hidden', !on); if (!on) return;
    const n = net.openPeers.length, ping = net.rtt ? Math.round(net.rtt) + ' ms' : '…';
    b.innerHTML = dot(net.state) + (net.isHost ? 'Host ' + (net.room ? fmtCode(net.room.code) : '') + ' · ' + n + ' player' + (n === 1 ? '' : 's') : LABEL[net.state] + ' · ' + ping) + (net.relay ? ' · relay' : '');
  }
  function players() {
    const box = el('mp-players'); if (!box) return;
    const rows = [esc(net.name) + ' <span class="hint">(you' + (net.isHost ? ', host' : '') + ')</span>'];
    for (const p of net.openPeers) { const r = G.remote.get(p.id), st = r && r.state; rows.push(esc(p.name || (r && r.name) || 'Player') + ' <span class="hint">' + (p.rtt ? Math.round(p.rtt) + ' ms' : '…') + (st && st.hp != null ? ' · ❤ ' + st.hp : '') + (p.relay ? ' · relay' : ' · direct') + '</span>'); }
    if (net.isGuest && !net.isHost) { const r = G.remote; for (const q of r.values()) rows.push(esc(q.name) + (q.state && q.state.hp != null ? ' <span class="hint">❤ ' + q.state.hp + '</span>' : '')); }
    box.innerHTML = rows.join('<br>');
  }
  net.onState = (s, msg, extra) => {
    retryFn = extra && extra.retry || null;
    if (s === 'connected' && net.role === 'guest' && !G.running) { clearTimeout(helloTimer); helloTimer = setTimeout(() => { if (!G.running && net.state === 'connected' && !G.starting) net.fail('nohost', 'Connected, but the host did not send the world. Press Retry.'); }, 15000); }
    render();
  };
  setInterval(() => { if (net.state !== 'idle') { badge(); if (!el('scr-host').classList.contains('hidden')) players(); } }, 1000);

  /* ---------- hosting panel: auto-start when opened ---------- */
  function hostPanelShown() {
    render(); players();
    if (G.guest || !G.running || !G.meta) return;
    if (!net.isHost || !net.room) { myName(); net.hostWorldName = G.meta.name; net.startHosting(G.meta.name).then(render).catch(() => render()); }
  }
  new MutationObserver(() => { if (!el('scr-host').classList.contains('hidden')) hostPanelShown(); }).observe(el('scr-host'), { attributes: true, attributeFilter: ['class'] });

  /* ---------- clicks ---------- */
  const codeIn = el('mp-code');
  codeIn.addEventListener('input', () => { const c = cleanCode(codeIn.value).slice(0, 6); codeIn.value = c.length > 3 ? c.slice(0, 3) + '-' + c.slice(3) : c; });
  codeIn.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') doJoin(); });
  codeIn.addEventListener('paste', () => setTimeout(() => codeIn.dispatchEvent(new Event('input')), 0));
  function doJoin() { myName(); if (net.isHost) { net.setState('failed', 'Leave your hosted world first.'); return; } retryFn = null; net.joinRoom(codeIn.value); }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-act]'); if (!b) return;
    switch (b.dataset.act) {
      case 'mp-join-code': doJoin(); break;
      case 'mp-retry': case 'mp-host-retry': if (retryFn) { const f = retryFn; retryFn = null; f(); } break;
      case 'mp-copy-invite': if (net.room) copy(inviteText(net.room.code), 'Invitation copied!'); break;
      case 'mp-copy-code': if (net.room) copy(fmtCode(net.room.code), 'Room code copied!'); break;
      case 'mp-host-world': myName(); break;
      case 'pause-mp': setTimeout(() => { render(); players(); }, 0); break;
    }
  });
  el('mp-name').addEventListener('change', myName);

  /* a guest whose connection is permanently lost returns to a safe state */
  net.onLost = () => { if (G.toast) G.toast('Disconnected from host'); };

  /* ---------- invite links: ?join=ABC-DEF ---------- */
  const q = new URLSearchParams(location.search).get('join');
  if (q) { codeIn.value = cleanCode(q).replace(/^(.{3})(.{1,3})$/, '$1-$2'); setTimeout(() => { try { showMenu('scr-multi'); } catch (e) { } }, 900); }
  render();
}
