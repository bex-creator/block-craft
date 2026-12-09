'use strict';
/* =====================================================================
   AUDIO: soft retro / 8-bit-inspired procedural sound effects + generative, scene-aware soundtrack
   (v2: removed the high-pitched random cave 'drip' ping and the piercing noise/square/saw effects; every cue is now low-passed, short and quiet)
   - Master chain: buses -> limiter (compressor) -> master volume
   - Music bus (reverb send, underwater low-pass, ducking under loud effects)
   - Scenes: menu / day / night / rain / cave / nether / end, with long cross-fades
   - Ambience layers: rain bed, wind bed, cave drips
   ===================================================================== */
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const TRACKS = {
  // root = MIDI of the tonic, scale = semitones, prog = chords as scale degrees, bpm drives chord length (8 beats / chord)
  menu: { root: 62, scale: [0, 2, 4, 6, 7, 9, 11], prog: [[0, 2, 4], [4, 6, 8], [5, 7, 9], [3, 5, 7], [0, 2, 4], [1, 3, 5], [3, 5, 7], [4, 6, 8]], bpm: 62, pad: 1, pluck: 1, arp: true, bell: .35, bass: .6, dens: .8 },
  day: { root: 60, scale: [0, 2, 4, 5, 7, 9, 11], prog: [[0, 2, 4], [5, 7, 9], [3, 5, 7], [4, 6, 8], [0, 2, 4], [2, 4, 6], [3, 5, 7], [4, 6, 8]], bpm: 56, pad: .8, pluck: .85, arp: false, bell: .25, bass: .45, dens: .42 },
  night: { root: 57, scale: [0, 2, 3, 5, 7, 9, 10], prog: [[0, 2, 4], [3, 5, 7], [6, 8, 10], [4, 6, 8], [0, 2, 4], [5, 7, 9], [3, 5, 7], [1, 3, 5]], bpm: 46, pad: 1, pluck: .45, arp: false, bell: .55, bass: .7, dens: .28 },
  rain: { root: 62, scale: [0, 2, 3, 5, 7, 8, 10], prog: [[0, 2, 4], [5, 7, 9], [2, 4, 6], [6, 8, 10], [0, 2, 4], [3, 5, 7], [5, 7, 9], [4, 6, 8]], bpm: 50, pad: .9, pluck: .6, arp: false, bell: .3, bass: .55, dens: .34 },
  cave: { root: 40, scale: [0, 1, 3, 5, 7, 8, 10], prog: [[0, 4, 7], [1, 4, 8], [0, 3, 7], [5, 8, 11]], bpm: 36, pad: .9, pluck: 0, arp: false, bell: .4, bass: .9, dens: .16, low: true },
  nether: { root: 38, scale: [0, 1, 4, 5, 7, 8, 11], prog: [[0, 2, 4], [1, 3, 5], [0, 2, 4], [5, 7, 9]], bpm: 48, pad: 1, pluck: 0, arp: false, bell: .3, bass: 1, dens: .2, low: true, pulse: true },
  end: { root: 64, scale: [0, 2, 4, 6, 8, 10], prog: [[0, 2, 4], [1, 3, 5], [2, 4, 6], [3, 5, 7]], bpm: 40, pad: .8, pluck: .25, arp: false, bell: 1, bass: .5, dens: .35 },
};
class Sound {
  constructor() { this.ctx = null; this.last = {}; this.scene = null; this.want = 'menu'; this.wantT = 0; this.sceneT = -99; this.cur = null; this.old = []; this.under = false; this.paused = false; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; const c = this.ctx = new C();
      this.master = c.createGain(); this.limiter = c.createDynamicsCompressor();
      this.limiter.threshold.value = -10; this.limiter.knee.value = 12; this.limiter.ratio.value = 6; this.limiter.attack.value = .004; this.limiter.release.value = .25;
      this.master.connect(this.limiter); this.limiter.connect(c.destination);
      this.sfxBus = c.createGain(); this.sfxBus.gain.value = .8; this.sfxLP = c.createBiquadFilter(); this.sfxLP.type = 'lowpass'; this.sfxLP.frequency.value = 4200; this.sfxLP.Q.value = .5; this.sfxBus.connect(this.sfxLP); this.sfxLP.connect(this.master);
      this.musicBus = c.createGain(); this.musicDuck = c.createGain(); this.musicLP = c.createBiquadFilter(); this.musicLP.type = 'lowpass'; this.musicLP.frequency.value = 18000; this.musicLP.Q.value = .4;
      this.musicBus.connect(this.musicDuck); this.musicDuck.connect(this.musicLP); this.musicLP.connect(this.master);
      this.ambBus = c.createGain(); this.ambBus.connect(this.master);
      // reverb (synthetic stereo impulse: exponentially decaying filtered noise)
      const len = Math.floor(c.sampleRate * 4.2), ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += (Math.random() * 2 - 1 - lp) * (.35 - .27 * t); d[i] = lp * Math.pow(1 - t, 2.6) * 1.9; } }
      this.verb = c.createConvolver(); this.verb.buffer = ir; this.rvIn = c.createGain(); this.rvIn.gain.value = .55; this.rvOut = c.createGain(); this.rvOut.gain.value = .9;
      this.rvIn.connect(this.verb); this.verb.connect(this.rvOut); this.rvOut.connect(this.musicBus);
      const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.nbuf = b;
      this.buildAmbience(); this.setVol();
      this.timer = setInterval(() => this.tick(), 160);
      document.addEventListener('visibilitychange', () => { if (this.ctx && !document.hidden && this.ctx.state === 'suspended') this.ctx.resume(); });
    } catch (e) { console.warn('Audio unavailable:', e); this.ctx = null; }
  }
  setVol() {
    if (!this.master) return; const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(CFG.vol / 100 * .85, t, .05);
    this.musicBus.gain.setTargetAtTime(CFG.mus / 100 * .55, t, .15);
    this.ambBus.gain.setTargetAtTime(CFG.mus / 100 * .9, t, .15);
  }
  /* ---------- sound effects ---------- */
  noise(dur, f, q, vol, type, f2, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(); s.buffer = this.nbuf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type || 'lowpass'; fl.frequency.setValueAtTime(f, t);
    if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur); fl.Q.value = q || 1; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.sfxBus); s.start(t, Math.random() * 1.5); s.stop(t + dur + .05);
  }
  tone(f0, f1, dur, vol, type, delay = 0, lp = 0) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(); o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g);
    if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; fl.Q.value = .4; g.connect(fl); fl.connect(this.sfxBus); } else g.connect(this.sfxBus);
    o.start(t); o.stop(t + dur + .05);
  }
  duck(amount, hold) { if (!this.ctx) return; const t = this.ctx.currentTime, g = this.musicDuck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - amount, t, .03); g.setTargetAtTime(this.paused ? .55 : 1, t + hold, .5); }
  play(name, sub) {
    if (!this.ctx || CFG.vol <= 0) return; const now = performance.now(), gap = name === 'step' ? 70 : 35; if (this.last[name] && now - this.last[name] < gap) return; this.last[name] = now;
    // material -> [body pitch Hz, noise low-pass Hz]: every surface is a soft, low "thud" rather than a bright crack
    const T = { stone: [190, 1100], wood: [240, 800], grass: [150, 650], sand: [130, 900], glass: [760, 2400], cloth: [120, 450], metal: [420, 1800], gravel: [160, 1000], snow: [110, 500], dirt: [130, 600] }, [fb, lp] = T[sub] || T.stone, v = .94 + Math.random() * .12, f = fb * v;
    switch (name) {
      case 'dig': this.tone(f * 1.1, f * .8, .06, .06, 'triangle', 0, 1800); this.noise(.05, lp, .6, .04, 'lowpass'); break;
      case 'break': this.tone(f, f * .45, .14, .11, 'triangle', 0, 1700); this.noise(.14, lp, .6, .09, 'lowpass', lp * .4); break;
      case 'place': this.tone(f * 1.3, f * .7, .08, .09, 'triangle', 0, 1700); this.noise(.04, lp * .7, .6, .04, 'lowpass'); break;
      case 'step': this.noise(.06, lp * .55, .5, .03, 'lowpass'); this.tone(f * .5, f * .35, .05, .02, 'sine'); break;
      case 'hit': this.tone(180, 90, .09, .09, 'triangle', 0, 1400); this.noise(.06, 700, .6, .05, 'lowpass'); break;
      case 'hurt': this.tone(300, 170, .16, .09, 'triangle', 0, 1300); this.tone(210, 120, .18, .06, 'sine', .03); this.duck(.2, .25); break;
      case 'eat': for (let i = 0; i < 3; i++) this.noise(.05, 850, .8, .07, 'lowpass', 0, i * .11); break;
      case 'drink': [420, 360, 300].forEach((fq, i) => this.tone(fq, fq * .75, .1, .06, 'sine', i * .11, 1500)); break;
      case 'pop': case 'pickup': this.tone(500 * v, 820 * v, .07, .06, 'sine', 0, 2400); break;
      case 'click': this.tone(520, 400, .035, .045, 'square', 0, 1500); break;
      case 'equip': this.tone(330, 440, .05, .05, 'triangle', 0, 1800); break;
      case 'craft': this.tone(392, 392, .08, .06, 'triangle', 0, 2000); this.tone(523, 523, .1, .06, 'triangle', .07, 2000); break;
      case 'jump': this.tone(170, 250, .07, .03, 'sine'); break;
      case 'land': this.tone(110, 55, .12, .13, 'sine'); this.noise(.1, 320, .6, .08, 'lowpass'); break;
      case 'explode': this.noise(1, 520, .7, .5, 'lowpass', 60); this.tone(70, 28, .7, .3, 'sine'); this.duck(.5, 1); break;
      case 'fuse': this.noise(.6, 1300, .6, .035, 'lowpass', 700); break;
      case 'thunder': this.noise(2.4, 320, .7, .45, 'lowpass', 40); this.noise(1.1, 520, .7, .2, 'lowpass', 70, .15); this.duck(.35, 2); break;
      case 'level': [392, 494, 587, 784].forEach((fq, i) => this.tone(fq, fq, .18, .06, 'triangle', i * .08, 2400)); break;
      case 'door': this.noise(.12, 360, .6, .12, 'lowpass'); this.tone(170, 120, .12, .07, 'triangle', .02, 1200); break;
      case 'tp': this.tone(260, 700, .26, .05, 'sine', 0, 2200); break;
      case 'splash': this.noise(.3, 1500, .6, .1, 'lowpass', 500); break;
      case 'fizz': this.noise(.35, 1800, .6, .04, 'lowpass', 900); break;
      case 'bow': this.tone(210, 110, .12, .07, 'triangle', 0, 1400); break;
      case 'ignite': this.noise(.22, 1500, .6, .05, 'lowpass', 800); break;
      case 'piston': this.tone(120, 80, .1, .1, 'triangle', 0, 900); this.noise(.1, 420, .6, .09, 'lowpass'); break;
      case 'chest': this.tone(200, 140, .14, .07, 'triangle', 0, 1200); this.noise(.1, 650, .8, .06, 'lowpass'); break;
      case 'anvil': this.tone(330, 300, .22, .07, 'triangle', 0, 2200); this.tone(495, 480, .16, .03, 'sine', 0, 2200); break;
    }
  }
  /* ---------- ambience beds ---------- */
  loopNoise() { const s = this.ctx.createBufferSource(); s.buffer = this.nbuf; s.loop = true; s.start(0, Math.random()); return s; }
  buildAmbience() {
    const c = this.ctx;
    const rs = this.loopNoise(), rbp = c.createBiquadFilter(), rhp = c.createBiquadFilter(); rbp.type = 'bandpass'; rbp.frequency.value = 2200; rbp.Q.value = .35; rhp.type = 'highpass'; rhp.frequency.value = 600;
    this.rainG = c.createGain(); this.rainG.gain.value = 0; rs.connect(rbp); rbp.connect(rhp); rhp.connect(this.rainG); this.rainG.connect(this.ambBus); this.rainLP = rbp;
    const ws = this.loopNoise(), wlp = c.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 420; wlp.Q.value = 1.2; this.windG = c.createGain(); this.windG.gain.value = 0;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .11; lg.gain.value = 260; lfo.connect(lg); lg.connect(wlp.frequency); lfo.start();
    ws.connect(wlp); wlp.connect(this.windG); this.windG.connect(this.ambBus);
  }
  /* cave drip: was a random 900-2300 Hz sine ping every ~4 s (piercing, repetitive). Now a rare, soft, low 'plop' triggered by fx_ext only. */
  drip() { if (!this.ctx) return; this.tone(420 + Math.random() * 120, 260, .12, .02, 'sine', 0, 1100); }
  /* ---------- soundtrack voices ---------- */
  env(g, t, a, hold, r, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(.0002, t + a + hold + r); }
  padNote(tr, t, dur, midi, vol) {
    const c = this.ctx, g = c.createGain(), fl = c.createBiquadFilter(), a = Math.min(3.2, dur * .35), r = 3.6; fl.type = 'lowpass'; fl.Q.value = .6; fl.frequency.setValueAtTime(260, t); fl.frequency.linearRampToValueAtTime(tr.cfg.low ? 520 : 1150, t + a + 1.5); fl.frequency.linearRampToValueAtTime(380, t + dur + r);
    this.env(g, t, a, Math.max(.1, dur - a), r, vol); const p = c.createStereoPanner(); p.pan.value = (Math.random() - .5) * .8;
    for (const [type, det, mul, k] of [['sawtooth', -8, 1, .5], ['sawtooth', 8, 1, .5], ['triangle', 0, 2, .35], ['sine', 0, .5, .5]]) { const o = c.createOscillator(); o.type = type; o.frequency.value = mtof(midi) * mul; o.detune.value = det; const og = c.createGain(); og.gain.value = k; o.connect(og); og.connect(fl); o.start(t); o.stop(t + dur + r + .1); }
    fl.connect(g); g.connect(p); p.connect(tr.out);
  }
  subNote(tr, t, dur, midi, vol) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = mtof(midi); this.env(g, t, 3, Math.max(.1, dur - 3), 3.5, vol); o.connect(g); g.connect(tr.out); o.start(t); o.stop(t + dur + 3.8); }
  pluckNote(tr, t, midi, vel) {
    const c = this.ctx, f = mtof(midi), g = c.createGain(), fl = c.createBiquadFilter(), p = c.createStereoPanner(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(Math.min(5200, f * 6), t); fl.frequency.exponentialRampToValueAtTime(Math.max(500, f * 1.3), t + 1.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + .008); g.gain.exponentialRampToValueAtTime(.0002, t + 2.8); p.pan.value = Math.max(-.7, Math.min(.7, (midi - 70) / 24 + (Math.random() - .5) * .3));
    for (const [type, mul, k] of [['triangle', 1, 1], ['sine', 2, .35], ['sine', 3.01, .08]]) { const o = c.createOscillator(), og = c.createGain(); o.type = type; o.frequency.value = f * mul; og.gain.value = k; o.connect(og); og.connect(fl); o.start(t); o.stop(t + 3); }
    fl.connect(g); g.connect(p); p.connect(tr.out);
  }
  bellNote(tr, t, midi, vel) {
    const c = this.ctx, f = mtof(midi), g = c.createGain(), p = c.createStereoPanner(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + .01); g.gain.exponentialRampToValueAtTime(.0002, t + 5); p.pan.value = Math.random() * 1.4 - .7;
    for (const [mul, k, d] of [[1, 1, 1], [2, .22, .5]]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = f * mul; og.gain.setValueAtTime(k, t); og.gain.exponentialRampToValueAtTime(.0005, t + 5 * d); o.connect(og); og.connect(g); o.start(t); o.stop(t + 5.2); }
    g.connect(p); p.connect(tr.out);
  }
  chordMidi(cfg, deg) { const n = cfg.scale.length; return cfg.root + cfg.scale[((deg % n) + n) % n] + 12 * Math.floor(deg / n); }
  /* schedule one chord (8 beats) worth of music */
  scheduleChord(tr, t0) {
    const cfg = tr.cfg, beat = 60 / cfg.bpm, dur = beat * 8, ch = cfg.prog[tr.step % cfg.prog.length], tones = ch.map(d => this.chordMidi(cfg, d)); tr.step++;
    if (cfg.pad) for (const m of tones) this.padNote(tr, t0 + Math.random() * .15, dur, m, .05 * cfg.pad / Math.sqrt(tones.length));
    if (cfg.bass) { this.subNote(tr, t0, dur, tones[0] - 12, .16 * cfg.bass); if (cfg.low) this.padNote(tr, t0 + .1, dur, tones[0] - 12, .035); }
    if (cfg.pulse) for (let i = 0; i < 8; i++) { const t = t0 + i * beat; const c = this.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = mtof(tones[0] - 12); fl.type = 'lowpass'; fl.frequency.value = 200; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.06, t + .08); g.gain.exponentialRampToValueAtTime(.0005, t + beat * .9); o.connect(fl); fl.connect(g); g.connect(tr.out); o.start(t); o.stop(t + beat); }
    const scaleNotes = []; for (let d = -2; d < cfg.scale.length * 2 + 2; d++) scaleNotes.push(this.chordMidi(cfg, d)); const lo = cfg.root + (cfg.low ? 12 : 7), hi = cfg.root + 26;
    if (cfg.pluck) {
      if (cfg.arp) { // flowing piano-like arpeggio (menu theme)
        const pattern = [0, 1, 2, 1, 2, 1, 0, 1]; for (let i = 0; i < 16; i++) { if (Math.random() < .14) continue; const ti = pattern[i % 8] % tones.length, m = tones[ti] + 12 + (i % 8 === 3 ? 12 : 0); this.pluckNote(tr, t0 + i * beat * .5, m, .075 * cfg.pluck * (i % 4 === 0 ? 1.15 : .85) * (.85 + Math.random() * .3)); }
        let idx = scaleNotes.findIndex(n => n >= tones[2] + 12); for (let i = 0; i < 4; i++) { if (Math.random() < .4) continue; idx = Math.max(2, Math.min(scaleNotes.length - 2, idx + (Math.random() < .5 ? 1 : -1) * (1 + (Math.random() * 2 | 0)))); this.pluckNote(tr, t0 + (i * 2 + (Math.random() < .5 ? 0 : 1)) * beat, scaleNotes[idx] + 12, .06 * cfg.pluck); }
      } else { // sparse, stepwise melody with rests
        let idx = scaleNotes.findIndex(n => n >= tr.last); if (idx < 0) idx = 7;
        for (let i = 0; i < 8; i++) { if (Math.random() > cfg.dens * (i % 2 === 0 ? 1.2 : .7)) continue; const stepv = [-2, -1, -1, 0, 1, 1, 2, 3][Math.random() * 8 | 0]; idx = Math.max(0, Math.min(scaleNotes.length - 1, idx + stepv)); let m = scaleNotes[idx]; if (m < lo) m += 12; if (m > hi) m -= 12; tr.last = m; this.pluckNote(tr, t0 + i * beat + Math.random() * .08, m, .07 * cfg.pluck * (.7 + Math.random() * .5)); }
      }
    }
    if (cfg.bell) for (let i = 0; i < 2; i++) if (Math.random() < cfg.bell * .75) this.bellNote(tr, t0 + beat * (1 + Math.random() * 6), tones[Math.random() * tones.length | 0] + (cfg.low ? 12 : 0), .03 * Math.min(1, cfg.bell + .2));
    return dur;
  }
  /* ---------- scene management (cross-fades) ---------- */
  setScene(name, fast) {
    if (!this.ctx || this.scene === name) return; const c = this.ctx, t = c.currentTime, fadeIn = fast ? 3.5 : 6, fadeOut = fast ? 3 : 5.5;
    if (this.cur) { const o = this.cur; o.out.gain.cancelScheduledValues(t); o.out.gain.setValueAtTime(o.out.gain.value, t); o.out.gain.linearRampToValueAtTime(0, t + fadeOut); this.old.push(o); setTimeout(() => { try { o.out.disconnect(); } catch (e) { } this.old = this.old.filter(x => x !== o); }, (fadeOut + 9) * 1000); }
    const out = c.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(1, t + fadeIn); out.connect(this.musicBus); out.connect(this.rvIn);
    const cfg = TRACKS[name]; this.cur = { name, cfg, out, step: Math.random() * cfg.prog.length | 0, next: t + .3, last: cfg.root + 12 }; this.scene = name; this.sceneT = performance.now();
  }
  tick() { // look-ahead scheduler (independent of frame rate / tab throttling)
    if (!this.ctx || this.ctx.state !== 'running' || !this.cur || CFG.mus <= 0) return; const tr = this.cur, now = this.ctx.currentTime;
    if (tr.next < now) tr.next = now + .1;
    while (tr.next < now + 1.5) { const d = this.scheduleChord(tr, tr.next); tr.next += d; }
  }
  update(dt, st) {
    if (!this.ctx || this.ctx.state === 'suspended') return; const t = this.ctx.currentTime;
    let want = 'menu'; if (st.running) { want = st.dim === 1 ? 'nether' : st.dim === 2 ? 'end' : (!st.outdoors && st.y < 52) ? 'cave' : st.dayF < .3 ? 'night' : st.rain > .45 ? 'rain' : 'day'; }
    if (want !== this.want) { this.want = want; this.wantT = 0; } else this.wantT += dt;
    const hard = (want === 'menu') !== (this.scene === 'menu') || want === 'nether' || want === 'end' || this.scene === 'nether' || this.scene === 'end';
    if (want !== this.scene && (!this.scene || (hard ? this.wantT > .2 : (this.wantT > 5 && performance.now() - this.sceneT > 30000)))) this.setScene(want, hard);
    const pausedNow = !!st.paused; if (pausedNow !== this.paused) { this.paused = pausedNow; this.musicDuck.gain.setTargetAtTime(pausedNow ? .55 : 1, t, .4); }
    if (!!st.under !== this.under) { this.under = !!st.under; this.musicLP.frequency.setTargetAtTime(this.under ? 520 : 18000, t, .25); }
    const out = st.running && st.dim === 0 && st.outdoors && !st.under, rain = out ? st.rain : 0;
    this.rainG.gain.setTargetAtTime(st.running && st.dim === 0 && !st.under ? rain * .2 + (st.outdoors ? 0 : st.rain * .05) : 0, t, .8);
    this.rainLP.frequency.setTargetAtTime(st.outdoors ? 2400 : 900, t, .5);
    this.windG.gain.setTargetAtTime(out ? .035 + rain * .05 + (st.y > 90 ? .05 : 0) : (st.running && st.dim === 2 ? .05 : 0), t, 1.2);
  }
}
