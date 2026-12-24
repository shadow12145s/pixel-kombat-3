// 100% procedural Web Audio: original synthesized stage/menu music + every SFX and fighter voice.
// No external audio files, no copyrighted material. Lazy-initialised after a user gesture.
import { clamp, seeded } from './engine.js';

const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  pentMin: [0, 3, 5, 7, 10],
  pentMaj: [0, 2, 4, 7, 9],
  yo: [0, 2, 5, 7, 9],
  hirajoshi: [0, 2, 3, 7, 8],
  insen: [0, 1, 5, 7, 10],
};

// Each track: bpm, root midi, scale, chords (semitone offsets from root), patterns.
// Pattern strings are 16 characters = one bar of sixteenth notes.
const K = 'x...............';
const TRACKS = {
  menu: {
    bpm: 104, root: 45, scale: 'minor', chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [-2, 2, 5, 9], [-5, 0, 2, 7]], chordBars: 1, seed: 11,
    leadWave: 'triangle', leadVol: 0.18, leadOct: 12, leadDensity: 0.42, leadGate: 'x..x..x...x..x..',
    arpWave: 'sine', arpVol: 0.07, arpOct: 24, arpPat: '..x...x...x...x.', padWave: 'sawtooth', padVol: 0.05,
    bassWave: 'triangle', bassVol: 0.3, bassPat: 'R...R...5...R...', kickPat: 'x.......x.......', snarePat: '....x.......x...', hatPat: 'x.x.x.x.x.x.x.x.', openHat: false, swing: 0.12,
  },
  select: {
    bpm: 124, root: 43, scale: 'pentMin', chords: [[0, 7, 12], [3, 7, 10], [5, 9, 12], [-2, 3, 7]], chordBars: 1, seed: 22,
    leadWave: 'square', leadVol: 0.11, leadOct: 12, leadDensity: 0.55, leadGate: 'x.xxx.x.x.xx.x.x',
    arpWave: 'triangle', arpVol: 0.08, arpOct: 12, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sawtooth', padVol: 0.035,
    bassWave: 'sawtooth', bassVol: 0.2, bassPat: 'R.R.R.R.5.5.R.R.', kickPat: 'x...x...x...x...', snarePat: '....x.......x..x', hatPat: 'x.x.x.x.x.x.x.x.', openHat: true, swing: 0.05, bassFilter: 700,
  },
  versus: {
    bpm: 138, root: 41, scale: 'dorian', chords: [[0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 9], [3, 7, 10, 14]], chordBars: 1, seed: 33,
    leadWave: 'square', leadVol: 0.13, leadOct: 12, leadDensity: 0.6, leadGate: 'x.xx.x.xx.xx.x.x',
    arpWave: 'triangle', arpVol: 0.085, arpOct: 12, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sawtooth', padVol: 0.04,
    bassWave: 'sawtooth', bassVol: 0.22, bassPat: 'R.R.5.R.R.8.5.R.', kickPat: 'x..x..x...x..x..', snarePat: '....x.......x...', hatPat: 'x.x.x.x.x.x.x.x.', openHat: true, swing: 0.04, bassFilter: 800,
  },
  practice: {
    bpm: 112, root: 45, scale: 'pentMin', chords: [[0, 7, 12], [5, 12, 17], [3, 10, 15], [-2, 5, 10]], chordBars: 2, seed: 44,
    leadWave: 'triangle', leadVol: 0.13, leadOct: 12, leadDensity: 0.3, leadGate: 'x...x...x...x...',
    arpWave: 'sine', arpVol: 0.07, arpOct: 24, arpPat: 'x...x...x...x...', padWave: 'sine', padVol: 0.05,
    bassWave: 'triangle', bassVol: 0.28, bassPat: 'R...5...R...8...', kickPat: 'x.......x.......', snarePat: '....x.......x...', hatPat: 'x...x...x...x...', openHat: false, swing: 0.1,
  },
  dojo: {
    bpm: 132, root: 40, scale: 'hirajoshi', chords: [[0, 7, 12], [7, 12, 15], [3, 10, 15], [0, 8, 12]], chordBars: 1, seed: 101,
    leadWave: 'triangle', leadVol: 0.2, leadOct: 12, leadDensity: 0.5, leadGate: 'x.xx..x.x.xx..x.',
    arpWave: 'sine', arpVol: 0.07, arpOct: 24, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sawtooth', padVol: 0.045,
    bassWave: 'triangle', bassVol: 0.32, bassPat: 'R.R.R.R.5.5.R.R.', kickPat: 'x..x..x.x..x..x.', snarePat: '....x..x....x..x', hatPat: 'x.x.x.x.x.x.x.x.', openHat: false, swing: 0.08, taiko: true,
  },
  neon: {
    bpm: 142, root: 38, scale: 'minor', chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [3, 7, 10, 14], [-2, 2, 5, 9]], chordBars: 1, seed: 202,
    leadWave: 'sawtooth', leadVol: 0.13, leadOct: 12, leadDensity: 0.62, leadGate: 'x.xx.x.xx.xx.x.x',
    arpWave: 'square', arpVol: 0.075, arpOct: 24, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sawtooth', padVol: 0.045,
    bassWave: 'sawtooth', bassVol: 0.24, bassPat: 'R.R.8.R.5.R.8.5.', kickPat: 'x...x...x...x...', snarePat: '....x.......x...', hatPat: 'xxxxxxxxxxxxxxxx', openHat: true, swing: 0.02, bassFilter: 750, leadFilter: 2600,
  },
  temple: {
    bpm: 118, root: 37, scale: 'phrygian', chords: [[0, 7, 12], [1, 8, 13], [0, 7, 10], [-2, 5, 10]], chordBars: 1, seed: 303,
    leadWave: 'triangle', leadVol: 0.2, leadOct: 12, leadDensity: 0.45, leadGate: 'x..xx...x..xx.x.',
    arpWave: 'sine', arpVol: 0.09, arpOct: 24, arpPat: 'x...x.x.x...x.x.', padWave: 'sawtooth', padVol: 0.06,
    bassWave: 'triangle', bassVol: 0.34, bassPat: 'R...R...5...R.R.', kickPat: 'x.....x...x.....', snarePat: '....x.......x...', hatPat: 'x...x...x...x...', openHat: false, swing: 0.1, taiko: true, padFilter: 480,
  },
  rooftop: {
    bpm: 126, root: 42, scale: 'pentMaj', chords: [[0, 4, 7, 11], [-3, 2, 5, 9], [-5, 0, 4, 7], [-1, 2, 7, 9]], chordBars: 1, seed: 404,
    leadWave: 'triangle', leadVol: 0.18, leadOct: 12, leadDensity: 0.52, leadGate: 'x.xx.x.x..xx.x..',
    arpWave: 'sine', arpVol: 0.085, arpOct: 24, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sawtooth', padVol: 0.05,
    bassWave: 'sawtooth', bassVol: 0.2, bassPat: 'R.R.5.R.R.R.5.8.', kickPat: 'x...x..x.x..x...', snarePat: '....x.......x...', hatPat: 'x.x.x.x.x.x.x.x.', openHat: true, swing: 0.06, bassFilter: 650,
  },
  forest: {
    bpm: 108, root: 40, scale: 'yo', chords: [[0, 7, 12], [2, 7, 14], [-3, 4, 9], [0, 5, 12]], chordBars: 2, seed: 505,
    leadWave: 'triangle', leadVol: 0.2, leadOct: 12, leadDensity: 0.4, leadGate: 'x...x.x...x.x...',
    arpWave: 'sine', arpVol: 0.08, arpOct: 24, arpPat: 'x...x.x.x...x.x.', padWave: 'sine', padVol: 0.075,
    bassWave: 'triangle', bassVol: 0.28, bassPat: 'R.....5.R...R...', kickPat: 'x.......x..x....', snarePat: '....x.......x...', hatPat: 'x...x...x...x...', openHat: false, swing: 0.14, padFilter: 1200,
  },
  underground: {
    bpm: 146, root: 36, scale: 'minor', chords: [[0, 3, 7, 10], [0, 3, 7, 10], [-4, 0, 3, 7], [-2, 1, 5, 8]], chordBars: 1, seed: 606,
    leadWave: 'sawtooth', leadVol: 0.15, leadOct: 12, leadDensity: 0.66, leadGate: 'x.xxx.x.x.xxx.xx',
    arpWave: 'square', arpVol: 0.06, arpOct: 12, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sawtooth', padVol: 0.05,
    bassWave: 'sawtooth', bassVol: 0.25, bassPat: 'R.R.8.R.5.R.8.5.', kickPat: 'x..x..x.x..x..x.', snarePat: '....x.......x..x', hatPat: 'x.xxx.x.x.xxx.x.', openHat: true, swing: 0.03, bassFilter: 520, leadFilter: 2200, taiko: true,
  },
  volcano: {
    bpm: 150, root: 35, scale: 'phrygian', chords: [[0, 7, 12], [1, 8, 13], [3, 10, 15], [0, 6, 12]], chordBars: 1, seed: 909,
    leadWave: 'sawtooth', leadVol: 0.15, leadOct: 12, leadDensity: 0.68, leadGate: 'x.xx.xxx.x.xx.x.',
    arpWave: 'square', arpVol: 0.06, arpOct: 12, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sawtooth', padVol: 0.055,
    bassWave: 'sawtooth', bassVol: 0.27, bassPat: 'R.R.R.5.R.8.5.R.', kickPat: 'x..x..x.x..x..x.', snarePat: '....x..x....x...', hatPat: 'x.x.x.x.x.xxx.x.', openHat: true, swing: 0.04, bassFilter: 540, leadFilter: 2300, taiko: true,
  },
  glacier: {
    bpm: 122, root: 44, scale: 'minor', chords: [[0, 3, 7, 12], [-5, 0, 3, 7], [-4, 0, 5, 8], [-2, 2, 7, 10]], chordBars: 2, seed: 1010,
    leadWave: 'triangle', leadVol: 0.17, leadOct: 12, leadDensity: 0.46, leadGate: 'x..x.x..x..x.x..',
    arpWave: 'sine', arpVol: 0.095, arpOct: 24, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sine', padVol: 0.075,
    bassWave: 'triangle', bassVol: 0.26, bassPat: 'R...5...R...8...', kickPat: 'x...x...x..x....', snarePat: '....x.......x...', hatPat: 'x.x...x.x.x...x.', openHat: false, swing: 0.09, padFilter: 1400,
  },
  boss: {
    bpm: 152, root: 37, scale: 'phrygian', chords: [[0, 1, 7, 10], [-2, 3, 7, 12], [0, 3, 7, 10], [1, 5, 8, 13]], chordBars: 1, seed: 707,
    leadWave: 'sawtooth', leadVol: 0.16, leadOct: 12, leadDensity: 0.7, leadGate: 'x.xxx.xxx.xxx.xx',
    arpWave: 'square', arpVol: 0.07, arpOct: 24, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sawtooth', padVol: 0.06,
    bassWave: 'sawtooth', bassVol: 0.26, bassPat: 'R.8.R.8.5.8.R.5.', kickPat: 'x..x..x.x..x..x.', snarePat: '....x..x....x.xx', hatPat: 'xxxxxxxxxxxxxxxx', openHat: true, swing: 0.02, bassFilter: 560, leadFilter: 2400, taiko: true,
  },
  results: {
    bpm: 100, root: 43, scale: 'pentMaj', chords: [[0, 4, 7, 12], [-5, 0, 4, 7], [-3, 2, 7, 9], [-7, 0, 5, 12]], chordBars: 1, seed: 808,
    leadWave: 'triangle', leadVol: 0.2, leadOct: 12, leadDensity: 0.42, leadGate: 'x..x..x..x..x.x.',
    arpWave: 'sine', arpVol: 0.09, arpOct: 24, arpPat: 'x.x.x.x.x.x.x.x.', padWave: 'sawtooth', padVol: 0.055,
    bassWave: 'triangle', bassVol: 0.28, bassPat: 'R...R...5...5...', kickPat: 'x.......x.......', snarePat: '....x.......x...', hatPat: 'x...x...x...x...', openHat: false, swing: 0.1,
  },
};

// ------------------------------------------------------------------ SFX synthesis recipes
const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

const VOICE_PITCH = { kaito: 48, rina: 60, bruiser: 38, sora: 54, mei: 57, dante: 44, kofi: 40, kurogane: 35, zara: 58, vex: 46, boris: 36, lyra: 62 };

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.unlocked = false;
    this.masterVol = 0.9;
    this.musicVol = 0.55;
    this.sfxVol = 0.8;
    this.muted = false;
    this.trackId = null;
    this.track = null;
    this.trackData = null;
    this._noise = null;
    this._lastPlay = new Map();
    this._pendingTrack = null;
    this._pausedForVisibility = false;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) { this._pausedForVisibility = true; try { this.ctx.suspend(); } catch (e) { /* */ } }
        else if (this._pausedForVisibility) { this._pausedForVisibility = false; try { this.ctx.resume(); } catch (e) { /* */ } }
      });
    }
  }

  // Must be called from a user gesture (pointerdown / keydown / touchstart).
  unlock() {
    if (!this.ctx) this._create();
    if (this.ctx && this.ctx.state === 'suspended' && !this._pausedForVisibility) { this.ctx.resume().catch(() => {}); }
    if (!this.unlocked) {
      this.unlocked = true;
      if (this._pendingTrack) { const t = this._pendingTrack; this._pendingTrack = null; this.setTrack(t, true); }
    } else if (this.trackId && !this.track) {
      this.setTrack(this.trackId, true);
    }
  }

  _create() {
    const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return;
    try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { this.ctx = new AC(); } catch (e2) { this.ctx = null; return; } }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.masterVol;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.16;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.musicGain = ctx.createGain(); this.musicGain.gain.value = this.musicVol; this.musicGain.connect(this.master);
    this.sfxGain = ctx.createGain(); this.sfxGain.gain.value = this.sfxVol; this.sfxGain.connect(this.master);
    // cached white noise buffer (2s)
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = buf;
    this.ready = true;
  }

  setVolumes(music, sfx, muted = this.muted) {
    this.musicVol = clamp(music, 0, 1); this.sfxVol = clamp(sfx, 0, 1); this.muted = !!muted;
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.musicGain.gain.setTargetAtTime(this.musicVol, t, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, t, 0.03);
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, t, 0.03);
  }

  // -------------------------------------------------------------- low-level voices
  _env(gainNode, t, vol, attack, dur, decay = 0) {
    const g = gainNode.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(Math.max(0.0002, vol), t + Math.max(0.001, attack));
    if (decay > 0) g.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.35), t + attack + decay);
    g.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, dur));
  }

  _tone(opt) {
    if (!this.ready) return;
    const ctx = this.ctx, t = (opt.when ?? ctx.currentTime) + (opt.delay || 0);
    const o = ctx.createOscillator();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(Math.max(20, opt.freq), t);
    if (opt.freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.freqEnd), t + (opt.bend || opt.dur));
    if (opt.detune) o.detune.value = opt.detune;
    const g = ctx.createGain();
    let node = o;
    if (opt.filter) {
      const f = ctx.createBiquadFilter(); f.type = opt.filter; f.frequency.setValueAtTime(opt.filterFreq || 900, t); f.Q.value = opt.q || 0.8;
      if (opt.filterEnd) f.frequency.exponentialRampToValueAtTime(Math.max(30, opt.filterEnd), t + opt.dur);
      o.connect(f); node = f;
    }
    node.connect(g);
    this._env(g, t, opt.vol ?? 0.2, opt.attack ?? 0.004, opt.dur ?? 0.15, opt.decay || 0);
    const out = opt.dest || this.sfxGain;
    if (opt.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(opt.pan, -1, 1); g.connect(p); p.connect(out); }
    else g.connect(out);
    o.start(t); o.stop(t + (opt.dur ?? 0.15) + 0.06);
  }

  _noiseHit(opt) {
    if (!this.ready) return;
    const ctx = this.ctx, t = (opt.when ?? ctx.currentTime) + (opt.delay || 0);
    const src = ctx.createBufferSource(); src.buffer = this._noise; src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = opt.filter || 'bandpass'; f.frequency.setValueAtTime(opt.freq || 1800, t); f.Q.value = opt.q ?? 0.9;
    if (opt.freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(40, opt.freqEnd), t + (opt.dur ?? 0.15));
    const g = ctx.createGain();
    src.connect(f); f.connect(g);
    this._env(g, t, opt.vol ?? 0.3, opt.attack ?? 0.002, opt.dur ?? 0.15, opt.decay || 0);
    const out = opt.dest || this.sfxGain;
    if (opt.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(opt.pan, -1, 1); g.connect(p); p.connect(out); }
    else g.connect(out);
    src.start(t, Math.random() * 1.5); src.stop(t + (opt.dur ?? 0.15) + 0.06);
  }

  // -------------------------------------------------------------- SFX dispatcher
  play(name, opts = {}) {
    if (!this.ready || this.muted || this.sfxVol <= 0.001) return;
    const now = this.ctx.currentTime;
    const vol = opts.vol ?? 1;
    const pan = opts.pan || 0;
    // throttle identical rapid-fire sounds
    const gap = name.startsWith('punch') || name.startsWith('kick') || name === 'hit' || name === 'block' ? 0.028 : 0.012;
    const last = this._lastPlay.get(name) || -1;
    if (now - last < gap) return;
    this._lastPlay.set(name, now);
    const T = (o) => this._tone({ pan, ...o });
    const N = (o) => this._noiseHit({ pan, ...o });
    switch (name) {
      // ---- menus
      case 'menuMove': T({ freq: 620, freqEnd: 720, type: 'square', dur: 0.06, vol: 0.09 * vol }); break;
      case 'menuSelect': T({ freq: 520, freqEnd: 1040, type: 'square', dur: 0.12, vol: 0.12 * vol }); T({ freq: 780, freqEnd: 1560, type: 'triangle', dur: 0.16, vol: 0.12 * vol, delay: 0.06 }); break;
      case 'menuBack': T({ freq: 520, freqEnd: 300, type: 'square', dur: 0.12, vol: 0.11 * vol }); break;
      case 'pause': T({ freq: 440, freqEnd: 220, type: 'triangle', dur: 0.16, vol: 0.16 * vol }); break;
      case 'select': T({ freq: 300 + (opts.pitch || 0) * 40, freqEnd: 620 + (opts.pitch || 0) * 60, type: 'sawtooth', dur: 0.16, vol: 0.14 * vol, filter: 'lowpass', filterFreq: 2400 }); break;
      // ---- round flow
      case 'roundIntro': T({ freq: 196, type: 'triangle', dur: 0.22, vol: 0.26 * vol }); T({ freq: 293.7, type: 'triangle', dur: 0.3, vol: 0.2 * vol, delay: 0.02 }); N({ freq: 3200, dur: 0.25, vol: 0.08 * vol, filter: 'highpass' }); break;
      case 'roundStart': T({ freq: 392, freqEnd: 784, type: 'sawtooth', dur: 0.35, vol: 0.14 * vol, filter: 'lowpass', filterFreq: 3000 }); T({ freq: 587.3, type: 'square', dur: 0.4, vol: 0.1 * vol, delay: 0.04 }); N({ freq: 5000, freqEnd: 800, dur: 0.5, vol: 0.25 * vol }); break;
      case 'fight': T({ freq: 261.6, type: 'sawtooth', dur: 0.16, vol: 0.22 * vol }); T({ freq: 392, type: 'sawtooth', dur: 0.22, vol: 0.22 * vol, delay: 0.11 }); T({ freq: 523.3, type: 'sawtooth', dur: 0.6, vol: 0.24 * vol, delay: 0.22 }); T({ freq: 784.9, type: 'square', dur: 0.55, vol: 0.12 * vol, delay: 0.22 }); N({ freq: 4200, freqEnd: 500, dur: 0.62, vol: 0.3 * vol, delay: 0.22 }); T({ freq: 70, freqEnd: 40, type: 'sine', dur: 0.5, vol: 0.42 * vol, delay: 0.22 }); break;
      case 'ko': T({ freq: 110, freqEnd: 28, type: 'sawtooth', dur: 1.1, vol: 0.42 * vol, filter: 'lowpass', filterFreq: 900, filterEnd: 120 }); T({ freq: 220, freqEnd: 55, type: 'square', dur: 0.7, vol: 0.16 * vol }); N({ freq: 1400, freqEnd: 180, dur: 0.9, vol: 0.5 * vol, filter: 'lowpass' }); T({ freq: 880, freqEnd: 110, type: 'sine', dur: 0.8, vol: 0.2 * vol, delay: 0.05 }); break;
      case 'win': [0, 0.11, 0.22, 0.36].forEach((d, i) => T({ freq: [392, 523.3, 659.3, 784][i], type: 'triangle', dur: 0.3, vol: 0.2 * vol, delay: d })); T({ freq: 1047, type: 'triangle', dur: 0.7, vol: 0.18 * vol, delay: 0.5 }); T({ freq: 523, type: 'square', dur: 0.7, vol: 0.07 * vol, delay: 0.5 }); break;
      case 'lose': [392, 349.2, 311.1, 261.6].forEach((f, i) => T({ freq: f, type: 'triangle', dur: 0.38, vol: 0.17 * vol, delay: i * 0.17 })); break;
      // ---- movement
      case 'jump': T({ freq: 220, freqEnd: 620, type: 'triangle', dur: 0.14, vol: 0.16 * vol }); N({ freq: 900, freqEnd: 2400, dur: 0.1, vol: 0.06 * vol }); break;
      case 'land': N({ freq: 240, freqEnd: 90, dur: 0.1, vol: 0.25 * vol, filter: 'lowpass' }); T({ freq: 110, freqEnd: 55, type: 'sine', dur: 0.1, vol: 0.24 * vol }); break;
      case 'knockdown': N({ freq: 300, freqEnd: 70, dur: 0.22, vol: 0.42 * vol, filter: 'lowpass' }); T({ freq: 90, freqEnd: 38, type: 'sine', dur: 0.24, vol: 0.46 * vol }); break;
      case 'wallSplat': N({ freq: 500, freqEnd: 80, dur: 0.26, vol: 0.5 * vol, filter: 'lowpass' }); T({ freq: 140, freqEnd: 42, type: 'square', dur: 0.2, vol: 0.22 * vol }); T({ freq: 60, type: 'sine', dur: 0.3, vol: 0.4 * vol, delay: 0.02 }); break;
      case 'getup': N({ freq: 600, freqEnd: 1500, dur: 0.12, vol: 0.09 * vol }); break;
      case 'whoosh': N({ freq: 700 + (opts.pitch || 0) * 220, freqEnd: 260, dur: 0.13, vol: 0.1 * vol, filter: 'bandpass', q: 1.6 }); break;
      case 'dash': N({ freq: 1800, freqEnd: 500, dur: 0.16, vol: 0.1 * vol }); break;
      // ---- strikes
      case 'punch': N({ freq: 1500, freqEnd: 500, dur: 0.075, vol: 0.28 * vol, filter: 'bandpass', q: 0.8 }); T({ freq: 175, freqEnd: 80, type: 'sine', dur: 0.08, vol: 0.24 * vol }); break;
      case 'punchHeavy': N({ freq: 1100, freqEnd: 260, dur: 0.14, vol: 0.42 * vol }); T({ freq: 130, freqEnd: 48, type: 'sine', dur: 0.15, vol: 0.42 * vol }); T({ freq: 240, freqEnd: 70, type: 'square', dur: 0.07, vol: 0.1 * vol }); break;
      case 'kick': N({ freq: 2100, freqEnd: 700, dur: 0.07, vol: 0.24 * vol, filter: 'bandpass', q: 1.1 }); T({ freq: 150, freqEnd: 74, type: 'triangle', dur: 0.085, vol: 0.24 * vol }); break;
      case 'kickHeavy': N({ freq: 1700, freqEnd: 300, dur: 0.16, vol: 0.42 * vol, q: 1.0 }); T({ freq: 112, freqEnd: 42, type: 'sine', dur: 0.17, vol: 0.46 * vol }); break;
      case 'block': N({ freq: 3400, freqEnd: 1400, dur: 0.06, vol: 0.28 * vol, filter: 'bandpass', q: 2 }); T({ freq: 920, freqEnd: 620, type: 'square', dur: 0.05, vol: 0.09 * vol }); T({ freq: 150, type: 'sine', dur: 0.07, vol: 0.2 * vol }); break;
      case 'parry': T({ freq: 1320, type: 'sine', dur: 0.45, vol: 0.24 * vol }); T({ freq: 1980, type: 'sine', dur: 0.4, vol: 0.2 * vol, delay: 0.012 }); T({ freq: 2640, type: 'triangle', dur: 0.5, vol: 0.15 * vol, delay: 0.024 }); N({ freq: 5200, freqEnd: 2200, dur: 0.3, vol: 0.22 * vol, filter: 'bandpass', q: 3 }); break;
      case 'counter': T({ freq: 660, freqEnd: 990, type: 'square', dur: 0.18, vol: 0.14 * vol }); T({ freq: 990, type: 'triangle', dur: 0.3, vol: 0.15 * vol, delay: 0.07 }); N({ freq: 3800, dur: 0.1, vol: 0.16 * vol }); break;
      case 'hit': N({ freq: 900 + (opts.pitch || 0) * 120, freqEnd: 300, dur: 0.09, vol: 0.3 * vol }); T({ freq: 155 + (opts.pitch || 0) * 12, freqEnd: 62, type: 'triangle', dur: 0.11, vol: 0.34 * vol }); break;
      case 'hitHeavy': N({ freq: 700, freqEnd: 180, dur: 0.19, vol: 0.5 * vol, filter: 'lowpass' }); T({ freq: 120, freqEnd: 36, type: 'sine', dur: 0.22, vol: 0.52 * vol }); N({ freq: 2600, freqEnd: 800, dur: 0.06, vol: 0.25 * vol }); break;
      case 'throw': N({ freq: 700, freqEnd: 300, dur: 0.2, vol: 0.3 * vol }); T({ freq: 200, freqEnd: 480, type: 'sawtooth', dur: 0.2, vol: 0.12 * vol, filter: 'lowpass', filterFreq: 1400 }); break;
      // ---- specials
      case 'special': N({ freq: 500, freqEnd: 3200, dur: 0.32, vol: 0.34 * vol }); T({ freq: 160, freqEnd: 720, type: 'sawtooth', dur: 0.3, vol: 0.18 * vol, filter: 'lowpass', filterFreq: 2600 }); T({ freq: 880, freqEnd: 1320, type: 'triangle', dur: 0.25, vol: 0.12 * vol, delay: 0.06 }); break;
      case 'fire': N({ freq: 700, freqEnd: 2400, dur: 0.4, vol: 0.3 * vol }); T({ freq: 120, freqEnd: 380, type: 'sawtooth', dur: 0.4, vol: 0.18 * vol, filter: 'lowpass', filterFreq: 1600 }); N({ freq: 400, dur: 0.3, vol: 0.2 * vol, filter: 'lowpass', delay: 0.08 }); break;
      case 'specialKick': T({ freq: 300, freqEnd: 1200, type: 'sawtooth', dur: 0.28, vol: 0.16 * vol, filter: 'bandpass', filterFreq: 1400 }); N({ freq: 900, freqEnd: 4200, dur: 0.34, vol: 0.28 * vol, filter: 'highpass' }); break;
      case 'specialHeavy': T({ freq: 90, freqEnd: 36, type: 'sawtooth', dur: 0.55, vol: 0.36 * vol, filter: 'lowpass', filterFreq: 600 }); N({ freq: 420, freqEnd: 70, dur: 0.5, vol: 0.5 * vol, filter: 'lowpass' }); T({ freq: 60, type: 'sine', dur: 0.6, vol: 0.5 * vol, delay: 0.36 }); N({ freq: 1800, freqEnd: 300, dur: 0.2, vol: 0.26 * vol, delay: 0.36 }); break;
      case 'specialSlash': N({ freq: 2600, freqEnd: 5600, dur: 0.06, vol: 0.3 * vol, filter: 'highpass' }); T({ freq: 1400, freqEnd: 360, type: 'sawtooth', dur: 0.22, vol: 0.15 * vol, filter: 'bandpass', filterFreq: 2200 }); N({ freq: 3200, freqEnd: 700, dur: 0.25, vol: 0.24 * vol, delay: 0.02 }); break;
      case 'specialRush': for (let i = 0; i < 4; i++) { N({ freq: 1500 + i * 240, freqEnd: 520, dur: 0.07, vol: 0.23 * vol, delay: i * 0.06 }); T({ freq: 170 - i * 10, freqEnd: 80, type: 'square', dur: 0.07, vol: 0.13 * vol, delay: i * 0.06 }); } break;
      case 'specialZap': N({ freq: 4200, freqEnd: 1200, dur: 0.22, vol: 0.3 * vol, filter: 'bandpass', q: 1.6 }); T({ freq: 180 + Math.random() * 60, type: 'square', dur: 0.24, vol: 0.12 * vol, filter: 'bandpass', filterFreq: 1600, q: 2 }); N({ freq: 2200, freqEnd: 5200, dur: 0.12, vol: 0.22 * vol, delay: 0.06 }); break;
      case 'zap': N({ freq: 3600, freqEnd: 900, dur: 0.16, vol: 0.32 * vol, filter: 'bandpass', q: 1.2 }); T({ freq: 110, freqEnd: 48, type: 'square', dur: 0.16, vol: 0.24 * vol }); T({ freq: 1300, freqEnd: 2400, type: 'sawtooth', dur: 0.12, vol: 0.09 * vol }); break;
      case 'projectileHit': N({ freq: 1800, freqEnd: 400, dur: 0.16, vol: 0.36 * vol }); T({ freq: 160, freqEnd: 54, type: 'sine', dur: 0.18, vol: 0.36 * vol }); break;
      case 'teleport': T({ freq: 1500, freqEnd: 300, type: 'sine', dur: 0.16, vol: 0.16 * vol }); N({ freq: 4600, freqEnd: 800, dur: 0.2, vol: 0.2 * vol }); T({ freq: 320, freqEnd: 1300, type: 'triangle', dur: 0.18, vol: 0.15 * vol, delay: 0.12 }); break;
      case 'explosion': N({ freq: 900, freqEnd: 90, dur: 0.5, vol: 0.55 * vol, filter: 'lowpass' }); T({ freq: 95, freqEnd: 30, type: 'sine', dur: 0.5, vol: 0.5 * vol }); break;
      case 'nomana': T({ freq: 190, freqEnd: 150, type: 'square', dur: 0.12, vol: 0.1 * vol }); T({ freq: 150, freqEnd: 110, type: 'square', dur: 0.14, vol: 0.1 * vol, delay: 0.09 }); break;
      // ---- combo & banner accents
      case 'combo': T({ freq: 587 + (opts.step || 0) * 150, freqEnd: 880 + (opts.step || 0) * 180, type: 'triangle', dur: 0.14, vol: 0.18 * vol }); T({ freq: 1174 + (opts.step || 0) * 240, type: 'sine', dur: 0.22, vol: 0.13 * vol, delay: 0.04 }); break;
      case 'perfect': [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, i) => T({ freq: f, type: 'triangle', dur: 0.36, vol: 0.18 * vol, delay: i * 0.065 })); N({ freq: 6200, dur: 0.5, vol: 0.1 * vol, filter: 'highpass', delay: 0.05 }); break;
      case 'tick': T({ freq: 880, type: 'square', dur: 0.035, vol: 0.07 * vol }); break;
      case 'survive': T({ freq: 392, freqEnd: 784, type: 'sawtooth', dur: 0.3, vol: 0.16 * vol, filter: 'lowpass', filterFreq: 2400 }); T({ freq: 659, type: 'triangle', dur: 0.4, vol: 0.16 * vol, delay: 0.12 }); break;
      case 'unlock': [392, 523.3, 659.3, 784, 1046.5].forEach((f, i) => { T({ freq: f, type: 'sawtooth', dur: 0.3, vol: 0.13 * vol, delay: i * 0.1, filter: 'lowpass', filterFreq: 2800 }); T({ freq: f * 2, type: 'triangle', dur: 0.3, vol: 0.08 * vol, delay: i * 0.1 }); }); break;
      default: break;
    }
  }

  // Stylized fighter voice: synthetic vowel-ish grunt with per-character pitch.
  voice(charId, kind = 'attack') {
    if (!this.ready || this.muted || this.sfxVol <= 0.001) return;
    const base = VOICE_PITCH[charId] || 46;
    const ctx = this.ctx, t = ctx.currentTime;
    let dur = 0.14, pitch = 0, bend = 0.7, vol = 0.12;
    if (kind === 'attack') { dur = 0.13; pitch = 4; bend = 0.72; vol = 0.11; }
    else if (kind === 'attackHeavy') { dur = 0.2; pitch = 0; bend = 0.62; vol = 0.15; }
    else if (kind === 'special') { dur = 0.42; pitch = 10; bend = 1.5; vol = 0.16; }
    else if (kind === 'hit') { dur = 0.15; pitch = 7; bend = 0.55; vol = 0.13; }
    else if (kind === 'ko') { dur = 0.62; pitch = 12; bend = 0.38; vol = 0.19; }
    else if (kind === 'win') { dur = 0.36; pitch = 12; bend = 1.25; vol = 0.14; }
    // throttle voices
    const key = 'v:' + charId;
    const last = this._lastPlay.get(key) || -1;
    if (t - last < 0.09) return;
    this._lastPlay.set(key, t);
    const f0 = midiToHz(base + pitch);
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0 * 0.86, t);
    o.frequency.linearRampToValueAtTime(f0 * (kind === 'win' ? 1.12 : 1.02), t + dur * 0.3);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f0 * bend), t + dur);
    // vibrato for long cries
    if (dur > 0.25) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = kind === 'win' ? 9 : 24;
      const lg = ctx.createGain(); lg.gain.value = f0 * 0.035; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 4.5;
    const vowel = kind === 'ko' ? 520 : kind === 'win' ? 760 : kind === 'hit' ? 640 : 720;
    f1.frequency.setValueAtTime(vowel * 0.8, t); f1.frequency.linearRampToValueAtTime(vowel * 1.25, t + dur * 0.5);
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 6;
    f2.frequency.setValueAtTime(vowel * 1.9, t); f2.frequency.linearRampToValueAtTime(vowel * 2.2, t + dur);
    const g = ctx.createGain(); this._env(g, t, vol, 0.012, dur, dur * 0.3);
    const g2 = ctx.createGain(); g2.gain.value = 0.45;
    o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g2); g2.connect(g); g.connect(this.sfxGain);
    o.start(t); o.stop(t + dur + 0.06);
  }

  // -------------------------------------------------------------- music engine
  setTrack(id, force = false) {
    if (!TRACKS[id]) id = 'menu';
    if (!force && this.trackId === id && (this.track || this._pendingTrack === id)) return;
    this.trackId = id;
    if (!this.ready || !this.unlocked) { this._pendingTrack = id; return; }
    if (this.track && this.track.id === id) return;
    this._stopTrack(true);
    this._startTrack(id);
  }

  stopMusic() { this.trackId = null; this._pendingTrack = null; this._stopTrack(true); }

  _stopTrack(immediate = false) {
    const tr = this.track;
    this.track = null;
    if (!tr) return;
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    try {
      const t = this.ctx.currentTime;
      tr.gain.gain.cancelScheduledValues(t);
      tr.gain.gain.setTargetAtTime(0.0001, t, immediate ? 0.03 : 0.2);
      setTimeout(() => { try { tr.gain.disconnect(); } catch (e) { /* */ } }, 900);
    } catch (e) { /* */ }
  }

  _startTrack(id) {
    const def = TRACKS[id];
    const ctx = this.ctx;
    const data = this._compose(def);
    const bus = ctx.createGain(); bus.gain.value = 0.0001; bus.connect(this.musicGain);
    bus.gain.setTargetAtTime(1, ctx.currentTime, 0.08);
    const stepDur = 60 / def.bpm / 4;
    this.track = {
      id, def, data, gain: bus, step: 0,
      nextTime: ctx.currentTime + 0.09, stepDur,
      // normalize bus level per track
      level: 0.9,
    };
    this.trackData = data;
    this._schedule();
  }

  // Deterministic composition: lead melody (8 bars), arp, bass line derived from chord + patterns.
  _compose(def) {
    const rng = seeded(def.seed);
    const scale = SCALES[def.scale] || SCALES.minor;
    const chords = def.chords, chordBars = def.chordBars || 1;
    const bars = 8;
    const lead = new Array(bars * 16).fill(null);
    const gate = def.leadGate || 'x...x...x...x...';
    for (let bar = 0; bar < bars; bar++) {
      // melodic contour: phrases rise and fall
      const phrase = bar % 4;
      let degree = [0, 2, 4, 3][phrase] + (rng() < 0.5 ? 1 : 0);
      for (let s = 0; s < 16; s++) {
        if (gate[s] !== 'x' || rng() > (def.leadDensity ?? 0.5) + 0.25) continue;
        // stepwise-ish motion weighted toward chord tones
        const stepMove = Math.floor(rng() * 5) - 2;
        degree = clamp(degree + stepMove, 0, scale.length * 2 - 1);
        if (s % 4 === 0) degree = Math.round(degree / 2) * 2;
        const oct = Math.floor(degree / scale.length);
        const semi = scale[degree % scale.length] + oct * 12;
        // how long until the next gated step?
        let len = 1;
        while (len < 4 && s + len < 16 && gate[s + len] !== 'x') len++;
        lead[bar * 16 + s] = { semi, len: len + 1, vel: 0.75 + rng() * 0.25 };
      }
    }
    const arp = [];
    for (let bar = 0; bar < 4; bar++) {
      const ch = chords[Math.floor(bar / chordBars) % chords.length];
      for (let s = 0; s < 16; s++) {
        if ((def.arpPat || 'x...x...x...x...')[s] !== 'x') { arp.push(null); continue; }
        const idx = (s / 2) % ch.length;
        arp.push(ch[Math.floor(idx) % ch.length] + (s % 8 >= 4 ? 12 : 0));
      }
    }
    return { lead, arp, scale };
  }

  _schedule() {
    const tr = this.track;
    if (!tr || !this.ready) return;
    if (this.ctx.state === 'suspended') { this._timer = setTimeout(() => this._schedule(), 120); return; }
    const ctx = this.ctx;
    const horizon = ctx.currentTime + 0.16;
    let guard = 0;
    while (tr.nextTime < horizon && guard++ < 8) {
      this._scheduleStep(tr, tr.step, tr.nextTime);
      tr.step++;
      tr.nextTime += tr.stepDur;
    }
    this._timer = setTimeout(() => this._schedule(), 45);
  }

  _scheduleStep(tr, step, t) {
    const def = tr.def, data = tr.data, ctx = this.ctx;
    const out = tr.gain;
    const bar = Math.floor(step / 16), s = step % 16;
    const chords = def.chords;
    const ch = chords[Math.floor(bar / (def.chordBars || 1)) % chords.length];
    const rootMidi = def.root;
    const sw = def.swing || 0;
    const ts = t + (s % 2 === 1 ? sw * tr.stepDur * 0.5 : 0);
    const tone = (midi, dur, opt) => {
      const o = ctx.createOscillator(); o.type = opt.type || 'triangle';
      const f = midiToHz(midi);
      o.frequency.setValueAtTime(f, ts);
      if (opt.slide) o.frequency.linearRampToValueAtTime(f * 0.985, ts + dur);
      const g = ctx.createGain();
      const v = opt.vol;
      g.gain.setValueAtTime(0.0001, ts);
      g.gain.linearRampToValueAtTime(v, ts + (opt.attack ?? 0.008));
      if (opt.decay) g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v * 0.32), ts + Math.min(dur * 0.7, opt.attack + opt.decay + 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, ts + dur);
      let node = o;
      if (opt.filterFreq) {
        const fl = ctx.createBiquadFilter(); fl.type = opt.filterType || 'lowpass'; fl.frequency.setValueAtTime(opt.filterFreq, ts); fl.Q.value = opt.q || 0.7;
        if (opt.filterEnd) fl.frequency.exponentialRampToValueAtTime(opt.filterEnd, ts + dur);
        o.connect(fl); node = fl;
      }
      node.connect(g); g.connect(out);
      if (opt.detune) o.detune.setValueAtTime(opt.detune, ts);
      o.start(ts); o.stop(ts + dur + 0.03);
    };
    // ---- bass
    const bp = def.bassPat ? def.bassPat[s] : '.';
    if (bp && bp !== '.') {
      const off = bp === '5' ? 7 : bp === '8' ? 12 : ch[0];
      const midi = rootMidi + off + (bp === 'R' && (bar % 2) === 1 && s >= 8 ? 12 : 0);
      const next = s + 1 < 16 ? def.bassPat[s + 1] : '.';
      const len = (next === '.' || next === '-') ? tr.stepDur * (s % 2 === 0 ? 3.2 : 1.8) : tr.stepDur * 1.25;
      const bf = def.bassFilter || 520;
      tone(midi, Math.max(0.11, len), { type: def.bassWave || 'triangle', vol: def.bassVol || 0.26, attack: 0.006, decay: 0.08, filterFreq: bf, filterEnd: bf * (bp === '8' ? 2.2 : 1.4), filterType: 'lowpass', q: 1.4 });
    }
    // ---- drums
    if (def.kickPat?.[s] === 'x') this._drum('kick', ts, out, def);
    if (def.snarePat?.[s] === 'x') this._drum('snare', ts, out, def);
    if (def.hatPat?.[s] === 'x') this._drum(s % 8 === 6 && def.openHat ? 'ohat' : 'hat', ts, out, def);
    if (def.taiko && (s === 0 || s === 6 || s === 10) && Math.random() < 0.5) this._drum('taiko', ts, out, def);
    // ---- pad chord at bar start
    if (s === 0 && (def.padVol || 0) > 0) {
      const barsLen = def.chordBars || 1;
      const dur = tr.stepDur * 16 * barsLen * 0.96;
      for (let i = 0; i < ch.length; i++) {
        const midi = rootMidi + ch[i] + 12;
        tone(midi, dur, { type: def.padWave || 'sawtooth', vol: (def.padVol || 0.05) / Math.sqrt(ch.length), attack: 0.18, detune: (i - ch.length / 2) * 6, filterFreq: def.padFilter || 900, filterType: 'lowpass', q: 0.6 });
      }
    }
    // ---- arp
    const arpStep = data.arp[(step % 64)];
    if (arpStep !== null && arpStep !== undefined) {
      const midi = rootMidi + ch[0] * 0 + arpStep + (def.arpOct || 24);
      tone(midi, tr.stepDur * 1.6, { type: def.arpWave || 'triangle', vol: def.arpVol || 0.07, attack: 0.004, decay: 0.05 });
    }
    // ---- lead
    const ln = data.lead[step % 128];
    if (ln) {
      const midi = rootMidi + ln.semi + (def.leadOct || 12);
      tone(midi, Math.max(tr.stepDur * 1.1, tr.stepDur * ln.len * 0.92), { type: def.leadWave || 'triangle', vol: (def.leadVol || 0.16) * ln.vel, attack: 0.006, decay: 0.09, filterFreq: def.leadFilter || (def.leadWave === 'square' ? 2600 : 0) || undefined, filterType: 'lowpass', q: 1.2, slide: true });
      // soft echo for atmosphere
      if (bar % 2 === 1 || def.bpm < 130) tone(midi, tr.stepDur * 1.4, { type: def.leadWave || 'triangle', vol: (def.leadVol || 0.16) * ln.vel * 0.22, attack: 0.01, filterFreq: def.leadFilter || 1800, filterType: 'lowpass', delay: 0 });
    }
  }

  _drum(kind, t, out, def) {
    const ctx = this.ctx;
    if (kind === 'kick' || kind === 'taiko') {
      const o = ctx.createOscillator(); o.type = 'sine';
      const f0 = kind === 'taiko' ? 135 : 155, f1 = kind === 'taiko' ? 46 : 44;
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + (kind === 'taiko' ? 0.2 : 0.13));
      const g = ctx.createGain(); const v = kind === 'taiko' ? 0.34 : 0.4;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'taiko' ? 0.26 : 0.2));
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.3);
      if (kind === 'taiko') this._drumNoise(t, out, 300, 0.05, 0.18, 'lowpass', 0.7);
    } else if (kind === 'snare') {
      this._drumNoise(t, out, 1900, 0.14, 0.24, 'bandpass', 0.8);
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(185, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.15, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.12);
    } else if (kind === 'hat') {
      this._drumNoise(t, out, 7800, 0.035, 0.09, 'highpass', 0.7);
    } else {
      this._drumNoise(t, out, 6800, 0.16, 0.085, 'highpass', 0.6);
    }
  }
  _drumNoise(t, out, freq, dur, vol, type, q) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = this._noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t, Math.random() * 1.6); src.stop(t + dur + 0.02);
  }
}

export { TRACKS };
