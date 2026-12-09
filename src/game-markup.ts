export const GAME_MARKUP = `<canvas id="gl"></canvas>
<div id="fade"></div>

<!-- ================= HUD ================= -->
<div id="hud" class="hidden">
  <div id="crosshair"></div>
  <div id="boss" class="hidden"><div id="boss-name">Ender Dragon</div><div class="bossbar"><div id="boss-fill"></div></div></div>
  <div id="hud-bottom">
    <div id="statrow">
      <div><div id="armorrow" class="row"></div><div id="hearts" class="row"></div></div>
      <div><div id="airrow" class="row right"></div><div id="hunger" class="row right"></div></div>
    </div>
    <div id="xpbar"><div id="xpfill"></div><span id="xplvl"></span></div>
    <div id="hotbar"></div>
  </div>
  <div id="heldname"></div>
  <div id="effects"></div>
  <div id="chat-log"></div>
  <input id="chat-input" class="hidden" maxlength="140" autocomplete="off" placeholder="Say something... (/help)">
  <div id="toast"></div>
  <pre id="debug" class="hidden"></pre>
  <div id="dmgflash"></div>
  <div id="overlayfx"></div>
  <div id="signtip" class="hidden"></div>
</div>

<!-- ================= SCREENS ================= -->
<section id="scr-loading" class="screen hidden bgdirt">
  <h1 class="logo small">VOXELANDS</h1>
  <div id="load-text" class="loadtxt">Loading...</div>
  <div class="loadbar"><div id="load-bar"></div></div>
  <div id="load-tip" class="loadtip"></div>
</section>

<section id="scr-main" class="screen hidden bgpano">
  <h1 class="logo">VOXELANDS</h1>
  <div class="splash" id="splash">Also try Ultra Real!</div>
  <div class="menucol">
    <button class="mcbtn" data-act="singleplayer">Singleplayer</button>
    <button class="mcbtn" data-act="multiplayer">Multiplayer (WebRTC)</button>
    <button class="mcbtn" data-act="main-world">World Settings</button>
    <button class="mcbtn" data-act="settings">Settings &amp; Controls</button>
    <button class="mcbtn" data-act="about">How to Play</button>
  </div>
  <div class="foot">VOXELANDS — original voxel survival engine · Three.js · all textures &amp; sounds are procedural</div>
</section>

<section id="scr-worlds" class="screen hidden bgdirt">
  <h2 class="title">Select World</h2>
  <div id="world-list" class="panel scrolly"></div>
  <div class="menurow">
    <button class="mcbtn" data-act="create-world">Create New World</button>
    <button class="mcbtn" data-act="back-main">Back</button>
  </div>
</section>

<section id="scr-create" class="screen hidden bgdirt">
  <h2 class="title" id="cw-title">Create New World</h2>
  <div class="panel form wset scrolly">
    <label class="fld">World Name<input id="cw-name" value="New World" maxlength="24"></label>
    <label class="fld">Seed (blank = random)<input id="cw-seed" placeholder="e.g. diamonds"></label>
    <div class="wrow">
      <button type="button" class="mcbtn cyc" data-cycle="cw-mode" data-label="Game Mode">Game Mode</button>
      <button type="button" class="mcbtn cyc" data-cycle="cw-diff" data-label="Difficulty">Difficulty</button>
    </div>
    <select id="cw-mode" class="hidden"><option value="survival">Survival</option><option value="creative">Creative</option></select>
    <select id="cw-diff" class="hidden"><option value="0">Peaceful</option><option value="1">Easy</option><option value="2" selected>Normal</option><option value="3">Hard</option></select>
    <label class="slider">Biome Size: <b id="cw-biome-v">Large</b><input type="range" id="cw-biome" min="1" max="5" step="1" value="3"></label>
    <p class="hint">Bigger biomes = longer stretches of forest, desert, snow and ocean before the terrain changes. Small is the classic patchwork.</p>
    <div class="wrow">
      <button type="button" class="mcbtn tog" data-toggle="cw-bonus" data-label="Bonus Chest">Bonus Chest</button>
    </div>
    <input type="checkbox" id="cw-bonus" class="hidden" checked>
  </div>
  <div class="menurow">
    <button class="mcbtn" data-act="create-go" id="cw-go">Create New World</button>
    <button class="mcbtn" data-act="back-worlds" id="cw-cancel">Cancel</button>
  </div>
</section>

<section id="scr-wset" class="screen hidden dim">
  <h2 class="title">World Settings</h2>
  <div class="panel form wset scrolly">
    <label class="fld">World Name<input id="ws-name" maxlength="24"></label>
    <div class="wrow">
      <button type="button" class="mcbtn cyc" data-cycle="ws-mode" data-label="Game Mode">Game Mode</button>
      <button type="button" class="mcbtn cyc" data-cycle="ws-diff" data-label="Difficulty">Difficulty</button>
    </div>
    <select id="ws-mode" class="hidden"><option value="survival">Survival</option><option value="creative">Creative</option></select>
    <select id="ws-diff" class="hidden"><option value="0">Peaceful</option><option value="1">Easy</option><option value="2">Normal</option><option value="3">Hard</option></select>
    <div class="wrow">
      <button type="button" class="mcbtn tog" data-toggle="ws-debug" data-label="Debug Info (F3)">Debug Info (F3)</button>
    </div>
    <input type="checkbox" id="ws-debug" class="hidden">
    <div class="statbox">
      <div>Seed: <b id="ws-seed"></b></div>
      <div>Biome Size: <b id="ws-biome"></b></div>
      <div>Dimension: <b id="ws-dim"></b></div>
    </div>
    <p class="hint">Seed and Biome Size are fixed once terrain has been generated, so already-built chunks never tear at the edges.</p>
  </div>
  <div class="menurow"><button class="mcbtn" data-act="ws-done">Done</button></div>
</section>

<section id="scr-multi" class="screen hidden bgdirt">
  <h2 class="title">Multiplayer (peer-to-peer WebRTC)</h2>
  <div class="panel form wide scrolly">
    <label>Your Name<input id="mp-name" value="Steve" maxlength="16"></label>
    <div class="grid2">
      <div>
        <h3>Host a game</h3>
        <p class="hint">Start a singleplayer world first (it becomes the shared world), then open Pause → Multiplayer to invite friends. Or use the buttons here to create an invite for the world you load next.</p>
        <button class="mcbtn sm" data-act="mp-host-world">Pick world &amp; host</button>
      </div>
      <div>
        <h3>Join a game</h3>
        <p class="hint">1) Paste the host's invite code. 2) Click Join. 3) Send the generated answer code back to the host.</p>
        <textarea id="mp-join-in" placeholder="Paste host invite code here" rows="3"></textarea>
        <button class="mcbtn sm" data-act="mp-join">Join</button>
        <textarea id="mp-join-out" placeholder="Your answer code appears here" rows="3" readonly></textarea>
        <div id="mp-join-status" class="hint"></div>
      </div>
    </div>
  </div>
  <div class="menurow"><button class="mcbtn" data-act="back-main">Back</button></div>
</section>

<section id="scr-settings" class="screen hidden bgdirt">
  <h2 class="title">Settings</h2>
  <div class="panel form wide scrolly" id="settings-body">
    <div class="grid2">
      <label>Graphics Preset
        <select id="st-gfx"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High (shadows)</option><option value="ultra">ULTRA REAL (shaders)</option></select></label>
      <label>Resolution Upscaling
        <select id="st-up"><option value="off">Off — Native Resolution</option><option value="quality">Quality (77% render scale)</option><option value="balanced">Balanced (67%)</option><option value="performance">Performance (50%)</option><option value="ultra">Ultra Performance (33%)</option></select></label>
      <label>Upscaler Sharpening: <b id="st-sharp-v"></b><input type="range" id="st-sharp" min="0" max="100"></label>
      <div id="st-up-info" class="hint" style="grid-column:1/-1"></div>
      <label>Render Distance: <b id="st-rd-v"></b><input type="range" id="st-rd" min="2" max="14" step="1"></label>
      <label>FOV: <b id="st-fov-v"></b><input type="range" id="st-fov" min="50" max="110"></label>
      <label>Mouse Sensitivity: <b id="st-sens-v"></b><input type="range" id="st-sens" min="1" max="100"></label>
      <label>Master Volume: <b id="st-vol-v"></b><input type="range" id="st-vol" min="0" max="100"></label>
      <label>Music / Ambience: <b id="st-mus-v"></b><input type="range" id="st-mus" min="0" max="100"></label>
      <label class="check"><input type="checkbox" id="st-clouds"> Clouds</label>
      <label class="check"><input type="checkbox" id="st-particles"> Particles</label>
      <label class="check"><input type="checkbox" id="st-bob"> View bobbing</label>
      <label class="check"><input type="checkbox" id="st-invert"> Invert mouse Y</label>
    </div>
    <h3>Controls (click, then press a key)</h3>
    <div id="keybinds" class="grid3"></div>
  </div>
  <div class="menurow"><button class="mcbtn" data-act="settings-back">Done</button><button class="mcbtn" data-act="settings-reset">Reset Controls</button></div>
</section>

<section id="scr-about" class="screen hidden bgdirt">
  <h2 class="title">How to Play</h2>
  <div class="panel form wide scrolly about">
    <p><b>Goal:</b> survive, build, explore and defeat the Ender Dragon.</p>
    <p>Punch a tree (hold left mouse) → craft planks (E) → crafting table → wooden pickaxe → mine stone → furnace → smelt iron → iron tools &amp; armor → find diamonds deep underground → build an obsidian frame (4×5), light it with flint &amp; steel to enter the Underworld → collect blaze rods → craft Eyes of Ender (pearl + blaze powder) and throw them (right-click) to locate the stronghold → fill the End portal and fight the dragon.</p>
    <p><b>Controls:</b> WASD move · Space jump (double-tap = fly in creative) · Shift sneak · Ctrl sprint · LMB mine/attack · RMB place/use · E inventory · Q drop · 1–9 hotbar · F offhand swap · T chat · F3 debug · Esc pause.</p>
    <p><b>Redstone:</b> levers, buttons, plates, torches, dust, repeaters, comparators power pistons, doors, lamps, TNT, hoppers and dispensers.</p>
    <p><b>Chat commands:</b> /help /time /weather /gamemode /tp /give /seed /kill /difficulty /spawn /dim</p>
  </div>
  <div class="menurow"><button class="mcbtn" data-act="back-main">Back</button></div>
</section>

<section id="scr-pause" class="screen hidden dim">
  <h2 class="title">Game Paused</h2>
  <div class="menucol">
    <button class="mcbtn" data-act="resume">Back to Game</button>
    <button class="mcbtn" data-act="pause-world">World Settings</button>
    <button class="mcbtn" data-act="pause-settings">Settings &amp; Controls</button>
    <button class="mcbtn" data-act="pause-mp">Multiplayer / Invite Friends</button>
    <button class="mcbtn" data-act="save-now">Save World</button>
    <button class="mcbtn" data-act="quit">Save &amp; Quit to Title</button>
  </div>
</section>

<section id="scr-host" class="screen hidden dim">
  <h2 class="title">Host — Invite Friends</h2>
  <div class="panel form wide scrolly">
    <p class="hint">Peer-to-peer: no server. For each friend: generate an invite, send it to them, paste their answer back and Connect.</p>
    <button class="mcbtn sm" data-act="mp-gen">Generate Invite Code</button>
    <textarea id="mp-offer" rows="3" readonly placeholder="Invite code"></textarea>
    <textarea id="mp-answer-in" rows="3" placeholder="Paste friend's answer code here"></textarea>
    <button class="mcbtn sm" data-act="mp-accept">Connect</button>
    <div id="mp-host-status" class="hint"></div>
  </div>
  <div class="menurow"><button class="mcbtn" data-act="host-back">Back</button></div>
</section>

<section id="scr-death" class="screen hidden deathbg">
  <h2 class="logo small died">You Died!</h2>
  <div id="death-msg" class="deathmsg"></div>
  <div id="death-score" class="deathscore"></div>
  <div class="menucol deathcol">
    <button class="mcbtn" data-act="respawn">Respawn</button>
    <button class="mcbtn" data-act="quit">Title Screen</button>
  </div>
</section>

<section id="scr-save" class="screen hidden dim">
  <h2 class="title">Saving world...</h2>
  <div class="loadbar"><div id="save-bar"></div></div>
</section>

<section id="scr-container" class="screen hidden clear">
  <div id="ct-panel" class="ctpanel">
    <div id="ct-title" class="cttitle"></div>
    <div id="ct-body"></div>
  </div>
  <div id="ct-held"></div>
  <div id="rb" class="hidden"></div>
  <button id="rb-toggle" class="cbtn hidden">📖 Recipe Book</button>
  <div id="tooltip" class="hidden"></div>
</section>

<div id="click-to-play" class="hidden">Click to play</div>

`;
