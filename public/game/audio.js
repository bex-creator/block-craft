'use strict';
/* =====================================================================
   AUDIO: procedural sound effects + generative, scene-aware soundtrack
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
      this.sfxBus = c.createGain(); this.sfxBus.gain.value = 1; this.sfxBus.connect(this.master);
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
  tone(f0, f1, dur, vol, type, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(); o.type = type || 'square'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + dur + .05);
  }
  duck(amount, hold) { if (!this.ctx) return; const t = this.ctx.currentTime, g = this.musicDuck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(1 - amount, t, .03); g.setTargetAtTime(this.paused ? .55 : 1, t + hold, .5); }
  play(name, sub) {
    if (!this.ctx || CFG.vol <= 0) return; const now = performance.now(); if (this.last[name] && now - this.last[name] < 35) return; this.last[name] = now;
    const T = { stone: [1500, 2], wood: [650, 3], grass: [900, 1], sand: [2300, 1], glass: [3800, 4], cloth: [500, 1], metal: [2600, 6], gravel: [1900, 1], snow: [700, 1], dirt: [600, 1] }, [f0, q] = T[sub] || T.stone, v = .92 + Math.random() * .16, f = f0 * v;
    switch (name) {
      case 'dig': this.noise(.09, f, q, .26, 'bandpass'); break; case 'break': this.noise(.26, f, q, .45, 'bandpass', f * .4); this.noise(.12, f * .5, 1, .25, 'lowpass'); break; case 'place': this.noise(.08, f * .7, q, .26, 'bandpass'); this.noise(.05, 300, 1, .18, 'lowpass'); break;
      case 'step': this.noise(.07, f * .55, 1, .09, 'bandpass'); break; case 'hurt': this.tone(320, 110, .22, .2, 'sawtooth'); this.noise(.15, 900, 1, .2, 'lowpass'); this.duck(.3, .3); break;
      case 'eat': this.noise(.07, 1400, 2, .28, 'bandpass'); setTimeout(() => this.ctx && this.noise(.07, 1100, 2, .28, 'bandpass'), 120); break; case 'drink': this.tone(500, 300, .15, .12, 'sine'); this.tone(420, 260, .15, .1, 'sine', .12); break;
      case 'pop': case 'pickup': this.tone(520 * v, 1150 * v, .08, .12, 'sine'); break; case 'click': this.tone(900, 700, .03, .07, 'square'); break; case 'equip': this.noise(.06, 2400, 2, .1, 'bandpass'); this.tone(700, 900, .05, .05, 'triangle'); break;
      case 'craft': this.tone(660, 880, .08, .08, 'triangle'); this.tone(880, 1100, .1, .08, 'triangle', .07); break;
      case 'jump': this.noise(.05, 1800, 1, .05, 'highpass'); break; case 'land': this.noise(.12, 350, 1, .32, 'lowpass'); break;
      case 'explode': this.noise(1.2, 900, 1, 1, 'lowpass', 60); this.tone(90, 25, .9, .5, 'sine'); this.duck(.6, 1.2); break; case 'fuse': this.noise(.9, 5000, 1, .13, 'highpass'); break;
      case 'thunder': this.noise(2.6, 420, 1, .85, 'lowpass', 40); this.noise(1.2, 900, 1, .4, 'lowpass', 80, .15); this.duck(.45, 2); break;
      case 'level': [523, 659, 784, 1046].forEach((fq, i) => this.tone(fq, fq, .2, .09, 'triangle', i * .07)); break; case 'door': this.noise(.14, 400, 1, .3, 'lowpass'); this.noise(.06, 1200, 2, .12, 'bandpass', 0, .1); break; case 'tp': this.tone(200, 1800, .3, .1, 'sine'); break;
      case 'splash': this.noise(.34, 2500, 1, .2, 'highpass'); this.noise(.3, 600, 1, .16, 'bandpass'); break; case 'fizz': this.noise(.5, 3000, 1, .18, 'highpass'); break; case 'bow': this.tone(220, 90, .15, .15, 'triangle'); break; case 'ignite': this.noise(.3, 3500, 1, .15, 'highpass'); break;
      case 'piston': this.noise(.12, 500, 1, .35, 'lowpass'); break; case 'chest': this.noise(.12, 700, 3, .22, 'bandpass'); this.tone(180, 120, .18, .08, 'triangle'); break; case 'anvil': this.tone(900, 700, .25, .18, 'square'); this.noise(.1, 3000, 2, .28, 'bandpass'); break;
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
  drip() { const c = this.ctx, t = c.currentTime, f = 900 + Math.random() * 1400, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .6, t + .12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .004); g.gain.exponentialRampToValueAtTime(.0005, t + .35); p.pan.value = Math.random() * 2 - 1; o.connect(g); g.connect(p); p.connect(this.ambBus); p.connect(this.rvIn); o.start(t); o.stop(t + .4); }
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
    const c = this.ctx, f = mtof(midi), g = c.createGain(), p = c.createStereoPanner(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vel, t + .01); g.gain.exponentialRampToValueAtTime(.0002, t + 7); p.pan.value = Math.random() * 1.4 - .7;
    for (const [mul, k, d] of [[1, 1, 1], [2.76, .35, .6], [5.4, .15, .35], [8.93, .06, .2]]) { const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.value = f * mul; og.gain.setValueAtTime(k, t); og.gain.exponentialRampToValueAtTime(.0005, t + 7 * d); o.connect(og); og.connect(g); o.start(t); o.stop(t + 7.2); }
    g.connect(p); p.connect(tr.out);
  }
  chordMidi(cfg, deg) { const n = cfg.scale.length; return cfg.root + cfg.scale[((deg % n) + n) % n] + 12 * Math.floor(deg / n); }
  /* schedule one chord (8 beats) worth of music */
  scheduleChord(tr, t0) {
    const cfg = tr.cfg, beat = 60 / cfg.bpm, dur = beat * 8, ch = cfg.prog[tr.step % cfg.prog.length], tones = ch.map(d => this.chordMidi(cfg, d)); tr.step++;
    if (cfg.pad) for (const m of tones) this.padNote(tr, t0 + Math.random() * .15, dur, m, .05 * cfg.pad / Math.sqrt(tones.length));
    if (cfg.bass) { this.subNote(tr, t0, dur, tones[0] - 12, .16 * cfg.bass); if (cfg.low) this.padNote(tr, t0 + .1, dur, tones[0] - 12, .035); }
    if (cfg.pulse) for (let i = 0; i < 8; i++) { const t = t0 + i * beat; const c = this.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = mtof(tones[0] - 24); fl.type = 'lowpass'; fl.frequency.value = 140; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(.12, t + .05); g.gain.exponentialRampToValueAtTime(.0005, t + beat * .9); o.connect(fl); fl.connect(g); g.connect(tr.out); o.start(t); o.stop(t + beat); }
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
    if (cfg.bell) for (let i = 0; i < 2; i++) if (Math.random() < cfg.bell * .75) this.bellNote(tr, t0 + beat * (1 + Math.random() * 6), tones[Math.random() * tones.length | 0] + (cfg.low ? 24 : 12) + (Math.random() < .4 ? 12 : 0), .045 * Math.min(1, cfg.bell + .2));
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
    this.rainG.gain.setTargetAtTime(st.running && st.dim === 0 && !st.under ? rain * .32 + (st.outdoors ? 0 : st.rain * .07) : 0, t, .8);
    this.rainLP.frequency.setTargetAtTime(st.outdoors ? 2400 : 900, t, .5);
    this.windG.gain.setTargetAtTime(out ? .035 + rain * .05 + (st.y > 90 ? .05 : 0) : (st.running && st.dim === 2 ? .05 : 0), t, 1.2);
    if (this.scene === 'cave' && st.running && Math.random() < dt * .25) this.drip();
  }
}
