// Game state machine: modes (arcade, versus, practice, survival), round flow,
// AI wiring, camera/particles/audio hooks, hit resolution callbacks and rendering.
import { VIEW_W, VIEW_H, GROUND_Y, STEP, clamp, choice, rand } from './engine.js';
import { Camera } from './camera.js';
import { Combat, BASE_MOVES, SPECIALS, STAGE_LEFT, STAGE_RIGHT } from './combat.js';
import { Fighter, CHARACTERS, getChar, blankInput } from './fighters.js';
import { AIController, AI_DIFFICULTY } from './fighterAI.js';
import { Particles } from './particles.js';
import { STAGES, getStageDef, StageRenderer } from './stages.js';
import { drawFighter, setAnimCacheLimit } from './animation.js';
import { integrateFighter, applyFriction, resolvePushboxes, clampBodyToWalls } from './physics.js';

const STAGE_BOUNDS = { bounds: { left: STAGE_LEFT, right: STAGE_RIGHT } };
const ROUND_TIME = 60;

export const ARCADE_LADDER = [
  { char: 'rina', stage: 'dojo' },
  { char: 'zara', stage: 'temple' },
  { char: 'vex', stage: 'neon' },
  { char: 'boris', stage: 'glacier' },
  { char: 'lyra', stage: 'volcano' },
  { char: 'kurogane', stage: 'underground', boss: true },
];

const ARCADE_AI = {
  easy: ['easy', 'easy', 'easy', 'normal', 'normal', 'normal'],
  normal: ['normal', 'normal', 'normal', 'hard', 'hard', 'hard'],
  hard: ['hard', 'hard', 'hard', 'hard', 'hard', 'expert'],
  expert: ['expert', 'expert', 'expert', 'expert', 'expert', 'expert'],
};

const DUMMY_MODES = ['stand', 'block', 'crouch', 'jump', 'ai'];
const START_X = [640, 960];

export class Game {
  constructor(canvas, deps) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.save = deps.save; this.audio = deps.audio; this.controls = deps.controls; this.ui = deps.ui;
    this.ctx.imageSmoothingEnabled = false;

    this.cam = new Camera();
    this.combat = new Combat(this);
    this.particles = new Particles();

    this.fighters = [];
    this.ais = [null, null];
    this.projectiles = [];
    this.hitstop = 0;

    this.mode = 'attract';
    this.inFight = false;
    this.paused = false;
    this.phase = 'attract';
    this.phaseTimer = 0;

    this.round = 1;
    this.roundsWon = [0, 0];
    this.roundsToWin = 2;
    this.timer = ROUND_TIME;
    this.matchTime = 0;
    this.fightTime = 0;

    this.arcade = null;
    this.survival = null;
    this.config = null;
    this.practice = null;
    this.run = this._newRun();
    this.fightStartRun = this._newRun();
    this.fightStartHealth = null;

    this.stageId = null;
    this.stage = null;
    this._stageCache = null;

    this.koInfo = null;
    this.attractOver = false;
    this.attractTimer = 0;
    this.attractIndex = -1;
    this.survivalNextOpp = null;

    this.fps = 60;
    this.frame = 0;
    this.renderScale = 1;
    this.onQualityChange = null;
    this.online = null;
    this.orientationPaused = false;
    this._netStateTimer = 0;
    this._netInputTimer = 0;
    this._lastSentInput = '';

    this.applySettings();
    this.startAttract(true);
  }

  _newRun() { return { damage: 0, maxCombo: 0, hits: 0, parries: 0, specials: 0, time: 0 }; }

  setRenderScale(scale) {
    this.renderScale = clamp(Number(scale) || 1, 1, 3);
    if (this.ctx) this.ctx.imageSmoothingEnabled = false;
  }

  applySettings() {
    const s = this.save.settings;
    this.particles.setQuality(s.quality);
    setAnimCacheLimit(s.quality === 'low' ? 240 : s.quality === 'high' ? 820 : 480);
    this.audio.setVolumes(s.music, s.sfx, !!s.muted);
    if (typeof this.onQualityChange === 'function') this.onQualityChange();
  }

  // ------------------------------------------------------------------ stage
  _setStage(id) {
    id = getStageDef(id).id;
    if (this.stage && this.stageId === id) return;
    if (this._stageCache && this._stageCache.id === id) {
      this.stage = this._stageCache.renderer;
    } else {
      this._stageCache = null;
      const r = new StageRenderer(id);
      this.stage = r;
      this._stageCache = { id, renderer: r };
    }
    this.stageId = id;
  }

  _pickStage() {
    const pool = STAGES.filter((s) => s.id !== this.stageId);
    return choice(pool.length ? pool : STAGES);
  }

  // ------------------------------------------------------------------ attract mode (menu background)
  startAttract(initial = false) {
    this.mode = 'attract';
    this.phase = 'attract';
    this.paused = false;
    this.arcade = null; this.survival = null; this.config = null; this.practice = null;
    this.round = 1; this.roundsWon = [0, 0]; this.roundsToWin = 2;
    this.hitstop = 0; this.projectiles = []; this.koInfo = null;
    this._setInFight(false);
    this.ui.hideVS(); this.ui.hideBanner();
    this.particles.clear();
    this.controls.setMode('single');

    if (initial) this.attractIndex = 0;
    else this.attractIndex = (this.attractIndex + 1) % STAGES.length;
    // Start on the dojo for the first attract fight so the menu opens on a hero shot.
    const stageDef = STAGES[this.attractIndex % STAGES.length];
    this._setStage(stageDef.id);

    const pool = CHARACTERS.filter((c) => c.id !== 'kurogane');
    let a = choice(pool), b = choice(pool);
    let guard = 0;
    while (b.id === a.id && guard++ < 10) b = choice(pool);
    if (initial) { a = getChar('kaito'); b = getChar('rina'); }

    const f1 = new Fighter(a, 0, START_X[0], 1, { isAI: true });
    const f2 = new Fighter(b, 1, START_X[1], -1, { isAI: true });
    f1.resetRound(START_X[0], 1); f2.resetRound(START_X[1], -1);
    this.fighters = [f1, f2];
    this.ais = [new AIController(f1, f2, 'hard'), new AIController(f2, f1, 'hard')];
    this.ais[0].tempoBoost = 0.15; this.ais[1].tempoBoost = 0.15;
    this.cam.snap(this.fighters);
    this.attractOver = false; this.attractTimer = 0;
    if (!initial && this.ui.currentScreen === 'menu') this.audio.setTrack('menu');
  }

  _updateAttract(dt) {
    if (this.attractOver) {
      this.attractTimer -= dt;
      for (const f of this.fighters) { f.stateTime += dt; f.animTime += dt; }
      this.particles.update(dt);
      this.cam.update(dt, this.fighters);
      if (this.attractTimer <= 0) this.startAttract(false);
      return;
    }
    this._simulate(dt);
  }

  // ------------------------------------------------------------------ starting modes
  startArcade(charId, difficulty) {
    const diff = AI_DIFFICULTY[difficulty] ? difficulty : 'normal';
    this.arcade = { ladder: ARCADE_LADDER, index: 0, difficulty: diff, charId: getChar(charId).id };
    this.survival = null;
    this.run = this._newRun();
    this._arcadeNextFight();
  }

  _arcadeNextFight() {
    const a = this.arcade;
    const lv = a.ladder[a.index];
    const diff = (ARCADE_AI[a.difficulty] || ARCADE_AI.normal)[a.index] || a.difficulty;
    this.beginFight({
      mode: 'arcade', p1: a.charId, p2: lv.char, stage: lv.stage, difficulty: a.difficulty,
      aiDiff: diff, tempoBoost: Math.min(1.2, a.index * 0.22 + (lv.boss ? 0.35 : 0)),
      roundsToWin: 2, boss: !!lv.boss,
    });
  }

  nextArcade() {
    if (!this.arcade) return;
    this.arcade.index = Math.min(this.arcade.index + 1, this.arcade.ladder.length - 1);
    this._arcadeNextFight();
  }

  replayArcade() {
    const c = this.arcade ? this.arcade.charId : (this.config ? this.config.p1 : 'kaito');
    const d = this.arcade ? this.arcade.difficulty : this.save.settings.difficulty;
    this.startArcade(c, d);
  }

  startVersus(p1, p2, stage) {
    this.online = null; this.arcade = null; this.survival = null; this.run = this._newRun();
    const stageId = stage && getStageDef(stage).id ? stage : choice(STAGES).id;
    this.beginFight({ mode: 'versus', p1: getChar(p1).id, p2: getChar(p2).id, stage: stageId, roundsToWin: 2 });
  }

  startOnlineMatch(onlineCfg) {
    this.arcade = null; this.survival = null; this.run = this._newRun();
    this.online = { ...onlineCfg, active: true };
    this._netStateTimer = 0; this._netInputTimer = 0; this._lastSentInput = '';
    const stageId = onlineCfg.stage && getStageDef(onlineCfg.stage).id ? onlineCfg.stage : 'dojo';
    this.beginFight({
      mode: 'versus',
      p1: getChar(onlineCfg.p1).id,
      p2: getChar(onlineCfg.p2).id,
      stage: stageId,
      roundsToWin: 2,
      online: this.online,
    });
  }

  startPractice(p1, stage) {
    this.arcade = null; this.survival = null; this.run = this._newRun();
    const p1id = getChar(p1).id;
    const pool = CHARACTERS.filter((c) => c.id !== p1id && c.id !== 'kurogane');
    const opp = choice(pool).id;
    this.beginFight({ mode: 'practice', p1: p1id, p2: opp, stage: stage || 'dojo', roundsToWin: 99 });
  }

  startSurvival(charId) {
    this.arcade = null;
    this.survival = { streak: 0, charId: getChar(charId).id, carryHealth: null };
    this.run = this._newRun();
    this.survivalNextOpp = null;
    this._survivalFight(false);
  }

  _pickSurvivalOpponent(excludeId, alsoExclude) {
    let pool = CHARACTERS.filter((c) => c.id !== excludeId && c.id !== 'kurogane' && c.id !== alsoExclude);
    if (!pool.length) pool = CHARACTERS.filter((c) => c.id !== excludeId && c.id !== 'kurogane');
    return choice(pool).id;
  }

  _survivalFight(keep) {
    const s = this.survival;
    const oppId = this.survivalNextOpp || this._pickSurvivalOpponent(s.charId);
    this.survivalNextOpp = null;
    const streak = s.streak;
    const diff = streak >= 6 ? 'expert' : streak >= 4 ? 'hard' : streak >= 2 ? 'normal' : 'easy';
    const stageDef = this._pickStage();
    this.beginFight({
      mode: 'survival', p1: s.charId, p2: oppId, stage: stageDef.id, difficulty: diff, aiDiff: diff,
      tempoBoost: Math.min(1.5, streak * 0.14), roundsToWin: 1, track: stageDef.music,
      keepHealth: !!(keep && s.carryHealth != null), p1Health: s.carryHealth,
    });
  }

  nextSurvival() { if (!this.survival) return; this._survivalFight(true); }
  retrySurvival() {
    const id = (this.survival && this.survival.charId) || (this.config && this.config.p1) || this.save.progress.favorite || 'kaito';
    this.startSurvival(id);
  }

  // ------------------------------------------------------------------ fight setup
  beginFight(cfg) {
    this.mode = cfg.mode;
    this.config = { ...cfg };
    this.roundsToWin = cfg.roundsToWin || 2;
    this.round = 1; this.roundsWon = [0, 0];
    this.paused = false; this.phase = 'vs'; this.phaseTimer = cfg.mode === 'practice' ? 1.3 : 2.1;
    this.hitstop = 0; this.projectiles = []; this.koInfo = null;
    this.matchTime = 0; this.fightTime = 0;
    this.fightStartRun = { ...this.run };
    this.fightStartHealth = cfg.keepHealth ? cfg.p1Health : null;

    this._setStage(cfg.stage);
    const p1char = getChar(cfg.p1), p2char = getChar(cfg.p2);
    const f1 = new Fighter(p1char, 0, START_X[0], 1, { isAI: false });
    const f2 = new Fighter(p2char, 1, START_X[1], -1, { isAI: cfg.mode !== 'versus' });
    const keepHp = cfg.keepHealth && cfg.p1Health > 0;
    this.roundCarryHealth = keepHp ? clamp(cfg.p1Health, 1, f1.maxHealth) : null;
    f1.health = keepHp ? this.roundCarryHealth : f1.maxHealth;
    f1.meter = 0;
    f1.resetRound(START_X[0], 1, { keepHealth: true, keepMeter: true });
    f2.resetRound(START_X[1], -1);
    // fresh per-match stats
    f1.stats = { damage: 0, maxCombo: 0, hits: 0, blocks: 0, parries: 0, specials: 0 };
    f2.stats = { damage: 0, maxCombo: 0, hits: 0, blocks: 0, parries: 0, specials: 0 };
    f1.enterIntro(); f2.enterIntro();
    this.fighters = [f1, f2];
    this.ais = [null, null];
    // Practice uses its own scripted dummy controller (stand/block/crouch/jump/ai) instead of a live CPU.
    if (cfg.mode !== 'versus' && cfg.mode !== 'practice') {
      const ai = new AIController(f2, f1, cfg.aiDiff || cfg.difficulty || 'normal');
      ai.tempoBoost = cfg.tempoBoost || 0;
      this.ais[1] = ai;
    }
    if (cfg.mode === 'practice') {
      this.practice = {
        dummy: (this.practice && DUMMY_MODES.includes(this.practice.dummy)) ? this.practice.dummy : 'stand',
        jumpTimer: 0,
      };
    } else {
      this.practice = null;
    }

    this.particles.clear();
    this.cam.snap(this.fighters);
    this.controls.setMode(cfg.mode === 'versus' && !cfg.online ? 'versus' : 'single');
    this._setInFight(true);
    this.controls.reset();
    if (this.ui.currentScreen) this.ui.showScreen(null);

    const stageDef = this.stage.def;
    const track = cfg.mode === 'practice' ? 'practice' : (cfg.boss ? 'boss' : (cfg.track || stageDef.music || 'dojo'));
    this.audio.setTrack(track);
    this.ui.setHudVisible(true);
    this.ui.updateHud();
    this.ui.showVS({
      p1: p1char, p2: p2char, stage: stageDef, round: 1,
      p1Tag: 'P1', p2Tag: cfg.mode === 'versus' ? 'P2' : 'CPU',
      bestOf: this.roundsToWin === 1 ? 1 : 3,
    });
    this.audio.play('roundIntro');
  }

  skipVS() {
    if (this.phase !== 'vs') return;
    this.phaseTimer = 0;
    this.ui.hideVS();
  }

  startRound() {
    this.phase = 'intro';
    this.phaseTimer = this.round === 1 && this.mode !== 'practice' ? 1.15 : 0.95;
    this.hitstop = 0; this.koInfo = null; this.projectiles = [];
    this.particles.clear();
    this.ui.hideVS();

    const [f1, f2] = this.fighters;
    const prac = this.mode === 'practice';
    const carry = this.mode === 'survival' && this.round === 1 && this.roundCarryHealth != null;
    const keepFirst = prac || carry;
    f1.resetRound(START_X[0], 1, { keepHealth: keepFirst, keepMeter: prac });
    f2.resetRound(START_X[1], -1, { keepHealth: prac, keepMeter: prac });
    if (carry) f1.health = clamp(this.roundCarryHealth, 1, f1.maxHealth);
    if (prac) {
      f1.health = f1.maxHealth; f2.health = f2.maxHealth;
      f1.meter = 50; f2.meter = 0;
      if (this.practice) this.practice.jumpTimer = 0;
      if (this.ais[1]) { this.ais[1].reset(); this.ais[1] = null; }
    } else if (this.ais[1]) {
      this.ais[1].reset();
    }
    f1.enterIntro(); f2.enterIntro();
    this.timer = ROUND_TIME;
    this.cam.snap(this.fighters);
    this.controls.reset();

    let label = 'ROUND ' + this.round;
    if (this.mode === 'practice') label = this.ui.L('TRAINING', 'ENTRENAMIENTO');
    else if (this.mode === 'survival') label = this.ui.L('SURVIVAL', '¡SUPERVIVENCIA!');
    this.ui.showBanner(label, 'round', 0.85);
    this.audio.play('roundIntro');
    this.ui.updateHud();
  }

  // ------------------------------------------------------------------ pause / restart / quit
  canPause() { return this.inFight && !this.paused && this.phase !== 'matchEnd' && this.phase !== 'results'; }

  togglePause(pause) {
    if (!this.inFight || this.phase === 'matchEnd') return;
    const want = pause === undefined ? !this.paused : !!pause;
    if (want === this.paused) return;
    this.paused = want;
    this.audio.play('pause');
    this.controls.reset();
    if (want) {
      this.ui.showScreen('pause');
      this.ui.navStack = [];
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    } else {
      this.ui.navStack = [];
      this.ui.showScreen(null);
      this.controls.reset();
    }
  }

  restartFight() {
    const cfg = this.config;
    this.paused = false;
    if (!cfg) return;
    this.ui.navStack = [];
    if (this.ui.currentScreen) this.ui.showScreen(null);
    if (this.mode === 'arcade' && this.arcade) {
      this.run = { ...this.fightStartRun };
      this._arcadeNextFight();
    } else if (this.mode === 'survival' && this.survival) {
      this.run = { ...this.fightStartRun };
      this.beginFight({ ...cfg, keepHealth: this.fightStartHealth != null, p1Health: this.fightStartHealth });
    } else if (this.mode === 'versus') {
      this.startVersus(cfg.p1, cfg.p2, cfg.stage);
    } else if (this.mode === 'practice') {
      this.practiceReset(true);
    }
  }

  rematch() {
    const cfg = this.config;
    if (!cfg) return;
    if (this.mode === 'versus') this.startVersus(cfg.p1, cfg.p2, cfg.stage);
    else if (this.mode === 'arcade') this.replayArcade();
  }

  quitToMenu() {
    this.paused = false;
    if (this.online && this.online.active && typeof window !== 'undefined' && window.NetOnline) {
      window.NetOnline.leave();
    }
    this.online = null;
    this.ui.navStack = [];
    this.ui.showScreen(null);
    this.startAttract(false);
    this.ui.showScreen('menu');
    this.ui.refreshProgress();
  }

  _setInFight(flag) {
    this.inFight = !!flag;
    if (this.ui) this.ui.setInFight(!!flag);
  }

  // ------------------------------------------------------------------ practice helpers
  cycleDummy() {
    if (this.mode !== 'practice' || !this.practice) return;
    const i = DUMMY_MODES.indexOf(this.practice.dummy);
    this.practice.dummy = DUMMY_MODES[(i + 1) % DUMMY_MODES.length];
    this.practice.jumpTimer = 0;
    this.audio.play('menuMove');
    const f2 = this.fighters[1];
    if (f2 && !['hitstun', 'knockdown', 'getup', 'ko', 'air'].includes(f2.state)) {
      f2.blocking = false; f2.crouching = false;
    }
    if (this.practice.dummy === 'ai') {
      const ai = new AIController(f2, this.fighters[0], 'normal');
      ai.tempoBoost = 0.1;
      this.ais[1] = ai;
    } else {
      this.ais[1] = null;
    }
    this.ui._updatePracticeLabels();
  }

  practiceReset(skipToast) {
    if (this.mode !== 'practice') return;
    this.hitstop = 0; this.phase = 'fight'; this.phaseTimer = 0;
    this.projectiles = []; this.koInfo = null;
    const [f1, f2] = this.fighters;
    f1.resetRound(START_X[0], 1); f2.resetRound(START_X[1], -1);
    f1.health = f1.maxHealth; f2.health = f2.maxHealth; f1.meter = 50; f2.meter = 0;
    f1.stats = { damage: 0, maxCombo: 0, hits: 0, blocks: 0, parries: 0, specials: 0 };
    this.particles.clear();
    this.cam.snap(this.fighters);
    this.controls.reset();
    if (this.ais[1]) this.ais[1].reset();
    if (this.practice) { this.practice.jumpTimer = 0; this.practice.dummy = this.practice.dummy || 'stand'; }
    this.ui.hideBanner();
    if (!skipToast) {
      this.ui.toast(this.ui.L('Training reset — dummy & positions restored', 'Entrenamiento reiniciado: muñeco y posiciones restauradas'), 1.1);
      this.audio.play('menuSelect');
    }
    this.ui.updateHud();
  }

  // ------------------------------------------------------------------ per-tick update
  update(dt) {
    if (this.orientationPaused) return;
    this.frame++;
    if (this.mode === 'attract') { this._updateAttract(dt); return; }
    if (this.paused || !this.inFight) return;

    switch (this.phase) {
      case 'vs': {
        this.phaseTimer -= dt;
        for (const f of this.fighters) { f.stateTime += dt; f.animTime += dt; }
        this.particles.update(dt);
        this.cam.update(dt, this.fighters);
        if (this.phaseTimer <= 0) this.startRound();
        break;
      }
      case 'intro': {
        this.phaseTimer -= dt;
        for (const f of this.fighters) { f.stateTime += dt; f.animTime += dt; }
        this.particles.update(dt);
        this.cam.update(dt, this.fighters);
        if (this.phaseTimer <= 0) {
          this.phase = 'fight';
          for (const f of this.fighters) f.enterFight();
          this.controls.reset();
          if (this.ais[1]) this.ais[1].reset();
          this.ui.showBanner('FIGHT!', 'fight', 0.95);
          this.audio.play('fight');
          this.cam.kickZoom(0.05);
        }
        break;
      }
      case 'fight': {
        this._syncOnlineTick(dt);
        if (this.online && this.online.active && this.online.playerIndex === 1) {
          // Guest mirrors host's authoritative state snapshots smoothly.
          for (const f of this.fighters) { f.stateTime += dt; f.animTime += dt; }
          this.particles.update(dt);
          this.cam.update(dt, this.fighters);
          break;
        }
        this._simulate(dt);
        if (this.phase !== 'fight') break;
        if (this.mode !== 'practice') {
          const prev = Math.ceil(this.timer);
          this.timer -= dt;
          const now = Math.ceil(this.timer);
          if (now !== prev && now <= 10 && now > 0 && this.timer > 0) this.audio.play('tick');
          if (this.timer <= 0) { this.timer = 0; this._timeUp(); break; }
        }
        if (this.phase === 'fight') this.fightTime += dt;
        break;
      }
      case 'ko': {
        this._syncOnlineTick(dt);
        if (this.online && this.online.active && this.online.playerIndex === 1) {
          for (const f of this.fighters) { f.stateTime += dt; f.animTime += dt; }
          this.particles.update(dt);
          this.cam.update(dt, this.fighters);
          break;
        }
        this._updateKOPhase(dt);
        break;
      }
      default: break;
    }
    if (this.inFight) this.ui.updateHud();
  }

  _dummyInput() {
    const inp = blankInput();
    const mode = this.practice ? this.practice.dummy : 'stand';
    if (mode === 'block') { inp.block = true; return inp; }
    if (mode === 'crouch') { inp.down = true; return inp; }
    if (mode === 'jump') {
      this.practice.jumpTimer = (this.practice.jumpTimer || 0) - STEP;
      const f2 = this.fighters[1];
      if (f2.grounded && this.practice.jumpTimer <= 0) { inp.up = true; this.practice.jumpTimer = 0.8; }
      return inp;
    }
    if (mode === 'ai') {
      if (!this.ais[1]) {
        this.ais[1] = new AIController(this.fighters[1], this.fighters[0], 'normal');
        this.ais[1].tempoBoost = 0.12;
      }
      return this.ais[1].update(STEP, this);
    }
    return inp;
  }

  _syncOnlineTick(dt) {
    if (!this.online || !this.online.active || typeof window === 'undefined' || !window.NetOnline) return;
    const net = window.NetOnline;
    const myIdx = this.online.playerIndex === 1 ? 1 : 0;
    if (this.phase === 'fight') {
      const localIn = this.controls.snapshot(0);
      const sig = (localIn.left ? 'L' : '') + (localIn.right ? 'R' : '') + (localIn.up ? 'U' : '') +
        (localIn.down ? 'D' : '') + (localIn.punch ? 'P' : '') + (localIn.kick ? 'K' : '') +
        (localIn.block ? 'B' : '') + (localIn.special ? 'S' : '');
      this._netInputTimer += dt;
      if (sig !== this._lastSentInput || this._netInputTimer >= 0.1) {
        this._lastSentInput = sig;
        this._netInputTimer = 0;
        net.sendInput(myIdx, localIn);
      }
    }
    if (myIdx === 0 && this.fighters.length === 2) {
      this._netStateTimer += dt;
      if (this._netStateTimer >= 0.033) {
        this._netStateTimer = 0;
        const pack = (f) => ({
          x: Math.round(f.x * 10) / 10,
          y: Math.round(f.y * 10) / 10,
          vx: Math.round(f.vx || 0),
          vy: Math.round(f.vy || 0),
          health: Math.round(f.health * 10) / 10,
          maxHealth: f.maxHealth,
          meter: Math.round(f.meter * 10) / 10,
          state: f.state,
          hitAnim: f.hitAnim || 'hit',
          facing: f.facing,
          grounded: !!f.grounded,
          combo: f.comboHits || 0,
          comboDamage: f.comboDamage || 0,
          maxCombo: f.maxCombo || 0,
          flash: f.flash || 0,
          animTime: Math.round((f.animTime || 0) * 100) / 100,
          stateTime: Math.round((f.stateTime || 0) * 100) / 100,
          blocking: !!f.blocking,
          crouching: !!f.crouching,
          attack: f.attack && f.attack.move ? {
            key: f.attack.move.key,
            frame: f.attack.frame || 0,
            special: !!f.attack.move.special,
          } : null,
        });
        const projs = (this.projectiles || []).slice(0, 6).map((p) => ({
          x: Math.round(p.x),
          y: Math.round(p.y),
          vx: Math.round(p.vx || 0),
          dir: p.dir === -1 ? -1 : 1,
          w: p.w || 60,
          h: p.h || 40,
          kind: p.kind || 'serpent',
          aura: (p.owner && p.owner.char && p.owner.char.look && p.owner.char.look.aura) || '#7fe9ff',
        }));
        net.sendState({
          p1: pack(this.fighters[0]),
          p2: pack(this.fighters[1]),
          projectiles: projs,
          timer: Math.round(this.timer * 10) / 10,
          round: this.round,
          roundsWon: [this.roundsWon[0], this.roundsWon[1]],
          phase: this.phase,
        });
      }
    }
  }

  applyOnlineSnapshot(snap) {
    if (!snap || !snap.p1 || !snap.p2 || !this.fighters || this.fighters.length < 2) return;
    if (typeof snap.timer === 'number') this.timer = snap.timer;
    if (typeof snap.round === 'number') this.round = snap.round;
    if (Array.isArray(snap.roundsWon) && snap.roundsWon.length === 2) {
      this.roundsWon[0] = snap.roundsWon[0];
      this.roundsWon[1] = snap.roundsWon[1];
    }
    if (typeof snap.phase === 'string' && snap.phase !== 'vs') this.phase = snap.phase;
    for (const f of this.fighters) {
      const s = snap['p' + (f.playerIndex + 1)];
      if (!s) continue;
      if (typeof s.x === 'number') f.x = s.x;
      if (typeof s.y === 'number') f.y = s.y;
      if (typeof s.vx === 'number') f.vx = s.vx;
      if (typeof s.vy === 'number') f.vy = s.vy;
      if (typeof s.health === 'number') f.health = s.health;
      if (typeof s.maxHealth === 'number' && s.maxHealth > 0) f.maxHealth = s.maxHealth;
      if (typeof s.meter === 'number') f.meter = s.meter;
      if (typeof s.state === 'string') f.state = s.state;
      if (typeof s.hitAnim === 'string') f.hitAnim = s.hitAnim;
      if (typeof s.facing === 'number') f.facing = s.facing;
      if (typeof s.grounded === 'boolean') f.grounded = s.grounded;
      if (typeof s.combo === 'number') f.comboHits = s.combo;
      if (typeof s.comboDamage === 'number') f.comboDamage = s.comboDamage;
      if (typeof s.maxCombo === 'number') f.maxCombo = s.maxCombo;
      if (typeof s.flash === 'number') f.flash = s.flash;
      if (typeof s.animTime === 'number') f.animTime = s.animTime;
      if (typeof s.stateTime === 'number') f.stateTime = s.stateTime;
      if (typeof s.blocking === 'boolean') f.blocking = s.blocking;
      if (typeof s.crouching === 'boolean') f.crouching = s.crouching;
      if (s.attack && s.attack.key) {
        const mv = BASE_MOVES[s.attack.key] || SPECIALS[s.attack.key];
        if (mv) f.attack = { move: mv, frame: s.attack.frame || 0 };
      } else {
        f.attack = null;
      }
    }
    if (Array.isArray(snap.projectiles)) {
      this.projectiles = snap.projectiles.map((p) => ({
        x: p.x, y: p.y, vx: p.vx, dir: p.dir, w: p.w, h: p.h, kind: p.kind,
        owner: { char: { look: { aura: p.aura || '#7fe9ff' } } },
        life: 1,
        dead: false,
      }));
    }
  }

  _inputForSecond(dt) {
    if (this.online && this.online.active && this.online.playerIndex === 0 && typeof window !== 'undefined' && window.NetOnline) {
      return window.NetOnline.getRemoteInput(1);
    }
    if (this.mode === 'versus') return this.controls.snapshot(1);
    if (this.mode === 'practice') return this._dummyInput(dt);
    return this.ais[1] ? this.ais[1].update(dt, this) : blankInput();
  }

  _simulate(dt) {
    const [a, b] = this.fighters;
    if (this.hitstop > 0) {
      this.hitstop--;
      this.particles.update(dt * 0.2);
      this.cam.update(dt * 0.6, this.fighters);
      return;
    }
    const in0 = this.ais[0] ? this.ais[0].update(dt, this) : this.controls.snapshot(0);
    const in1 = this._inputForSecond(dt);
    const inputs = [in0, in1];

    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i], opp = this.fighters[1 - i];
      f.update(dt, inputs[i], opp);
    }
    for (const f of this.fighters) { applyFriction(f, dt); integrateFighter(f, dt); }
    resolvePushboxes(a, b);
    for (const f of this.fighters) {
      // Hitstunned fighters keep outward velocity at the wall so Combat.checkWalls can splat them.
      clampBodyToWalls(f, STAGE_BOUNDS, f.state === 'hitstun');
    }
    this.combat.update(dt);
    this._drainEvents();
    this.particles.update(dt);
    this.cam.update(dt, this.fighters);
    if (this.mode !== 'attract') this.matchTime += dt;
    if (this.phase === 'fight') this._checkKO();
  }

  _vibrate(ms) {
    if (!this.save.settings.vibration) return;
    try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(ms); } catch (err) { /* */ }
  }

  _drainEvents() {
    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i], opp = this.fighters[1 - i];
      const evs = f.drainEvents();
      for (const ev of evs) this._onFighterEvent(f, opp, ev);
    }
  }

  _onFighterEvent(f, opp, ev) {
    const silent = this.mode === 'attract';
    const x = f.x, dir = f.facing, aura = f.char.look.aura;
    switch (ev.type) {
      case 'jump':
        if (!silent) this.audio.play('jump');
        this.particles.dust(x, GROUND_Y, 0, 4);
        break;
      case 'land':
        if (!silent) this.audio.play('land', { vol: 0.7 });
        this.particles.dust(x, GROUND_Y, 0, 5);
        break;
      case 'swing': {
        if (silent) break;
        const mv = ev.move;
        if (mv && (mv.type === 'punch' || mv.type === 'kick')) this.audio.play('whoosh', { pitch: mv.type === 'kick' ? 1 : 0 });
        break;
      }
      case 'attack': {
        const mv = ev.move;
        if (mv && mv.cost) {
          if (!silent) {
            this.audio.play((mv && mv.sfx) || 'special');
            this.audio.voice(f.char.id, 'special');
            if (this.mode !== 'practice' || f === this.fighters[0]) this.cam.shake(0.2);
            this.cam.kickZoom(0.05);
            this.hitstop = Math.max(this.hitstop, 3);
          }
          this.particles.afterimage(x, f.y - 72, dir, aura);
          this.particles.sparks(x + dir * 26, f.y - 78, aura, 8, 220, 160);
          this.particles.fire(x + dir * 20, f.y - 76, dir, aura);
        } else if (!silent) {
          this.audio.voice(f.char.id, mv && mv.voice === 'attackHeavy' ? 'attackHeavy' : 'attack');
        }
        break;
      }
      case 'nomana':
        if (silent) break;
        this.audio.play('nomana');
        if (f === this.fighters[0]) {
          this.ui.toast(this.ui.L('NOT ENOUGH METER — charge 50% to use your SPECIAL', 'BARRA INSUFICIENTE — carga 50% para usar tu ESPECIAL'), 1.4);
        }
        break;
      case 'knockdown':
        if (!silent) this.audio.play('knockdown');
        this.particles.dust(x, GROUND_Y, 0, 8);
        if (!silent) this.cam.shake(0.3);
        break;
      case 'getup':
        if (!silent) this.audio.play('getup');
        break;
      case 'teleport':
        this.particles.afterimage(ev.fromX, GROUND_Y - 72, dir, aura);
        this.particles.dust(ev.fromX, GROUND_Y, 0, 6);
        this.particles.dust(x, GROUND_Y, 0, 6);
        if (!silent) this.audio.play('teleport');
        break;
      case 'win':
        if (!silent) { this.audio.play('win'); this.audio.voice(f.char.id, 'win'); }
        this.particles.confetti(x, f.y - 120, [aura, '#ffd166', '#ffffff'], 26);
        break;
      case 'lose':
        if (!silent) this.audio.play('lose');
        break;
      default: break;
    }
  }

  _checkKO() {
    if (this.phase !== 'fight') return;
    const [a, b] = this.fighters;
    if (a.health <= 0 || b.health <= 0) {
      let winner;
      if (a.health <= 0 && b.health <= 0) winner = a.health / a.maxHealth >= b.health / b.maxHealth ? 0 : 1;
      else winner = a.health <= 0 ? 1 : 0;
      this._onKO(winner, false);
    }
  }

  _timeUp() {
    if (this.phase !== 'fight') return;
    const [a, b] = this.fighters;
    const ra = a.health / a.maxHealth, rb = b.health / b.maxHealth;
    if (Math.abs(ra - rb) < 0.0001) {
      // dead even: replay the round without awarding a win
      this.phase = 'ko'; this.hitstop = 0;
      this.koInfo = { winner: -1, loser: -1, timeout: true, perfect: false, draw: true, t: 0, duration: 2.2 };
      a.enterLose(); b.enterLose();
      this.ui.showBanner('TIME UP', 'timeout', 1.3);
      this.audio.play('roundStart', { vol: 0.7 });
      return;
    }
    this._onKO(ra > rb ? 0 : 1, true);
  }

  _onKO(winner, timeout = false) {
    const [a, b] = this.fighters;
    const loserIdx = 1 - winner;
    const wf = this.fighters[winner], lf = this.fighters[loserIdx];
    if (this.mode !== 'practice') this.roundsWon[winner]++;
    const perfect = !timeout && wf.health >= wf.maxHealth && !wf.tookDamageThisRound;
    this.phase = 'ko';
    this.hitstop = Math.min(this.hitstop, 2);
    this.koInfo = {
      winner, loser: loserIdx, timeout, perfect, draw: false, t: 0,
      duration: timeout ? 2.35 : perfect ? 3.3 : 2.95,
      winPosed: false, perfectShown: false, winnerShown: false,
    };
    this.cam.kickZoom(0.09); this.cam.shake(0.5);
    if (timeout) {
      wf.enterWin(); lf.enterLose();
      this.ui.showBanner(this.mode === 'survival' ? 'SURVIVAL!' : 'TIME UP', 'timeout', 1.25);
      this.audio.play('roundStart', { vol: 0.8 });
    } else {
      lf.enterKO();
      this.ui.showBanner('K.O.', 'ko', 1.08);
      this.audio.play('ko');
      this.audio.voice(lf.char.id, 'ko');
      this.particles.sparks(lf.x, lf.y - 90, '#ffd166', 14, 380, 300);
      this.particles.confetti(lf.x, lf.y - 140, [lf.char.look.aura, '#ffffff', '#ffd166'], 14);
      if (this.mode === 'versus' || this.ais[0] === null) this._vibrate(30);
    }
    this.ui.updateHud();
  }

  _updateKOPhase(dt) {
    const info = this.koInfo;
    if (!info) { this.startRound(); return; }
    info.t += dt;
    for (const f of this.fighters) { f.stateTime += dt; f.animTime += dt; }
    this.particles.update(dt);
    this.cam.update(dt, this.fighters);

    if (info.draw) {
      if (info.t >= info.duration) this.startRound();
      return;
    }
    const wf = this.fighters[info.winner];
    if (!info.timeout && !info.winPosed && info.t >= 0.5) {
      info.winPosed = true;
      if (wf.state !== 'win') wf.enterWin();
      this.cam.kickZoom(0.04);
    }
    if (info.perfect && !info.perfectShown && info.t >= 1.1) {
      info.perfectShown = true;
      this.ui.showBanner('PERFECT!', 'perfect', 0.95);
      this.audio.play('perfect');
      this.particles.confetti(wf.x, wf.y - 120, ['#7fe9ff', '#ffd166', '#ffffff', wf.char.look.aura], 34);
    }
    const banAt = info.perfect ? 2.1 : info.timeout ? 1.05 : 1.42;
    if (!info.winnerShown && info.t >= banAt) {
      info.winnerShown = true;
      let txt = 'WINNER';
      if (this.mode === 'versus') txt = info.winner === 0 ? 'P1 WINS' : 'P2 WINS';
      else if (this.mode === 'survival' && info.timeout) txt = 'SURVIVED!';
      this.ui.showBanner(txt, 'winner', Math.max(1.0, info.duration - banAt + 0.03));
      this.audio.play('survive', { vol: 0.8 });
      this.cam.shake(0.18);
    }
    if (info.t >= info.duration) {
      if (this.roundsWon[info.winner] >= this.roundsToWin) this._finishMatch(info.winner);
      else { this.round++; this.startRound(); }
    }
  }

  _accumulateRun() {
    const f1 = this.fighters[0];
    if (!f1) return;
    this.run.damage += f1.stats.damage || 0;
    this.run.maxCombo = Math.max(this.run.maxCombo, f1.stats.maxCombo || 0);
    this.run.hits += f1.stats.hits || 0;
    this.run.parries += f1.stats.parries || 0;
    this.run.specials += f1.stats.specials || 0;
    this.run.time += this.fightTime || 0;
  }

  _finishMatch(winner) {
    this.phase = 'matchEnd';
    const [f1, f2] = this.fighters;
    this.hitstop = 0; this.projectiles = []; this.koInfo = null;
    this._accumulateRun();
    const mode = this.mode;
    const rounds = [this.roundsWon[0], this.roundsWon[1]];
    const p1Name = f1.char.name, p2Name = f2.char.name;
    const s1run = { damage: this.run.damage, maxCombo: this.run.maxCombo, hits: this.run.hits, parries: this.run.parries };
    this._setInFight(false);
    this.ui.navStack = [];

    if (mode === 'versus') {
      if (this.online && this.online.active && this.online.playerIndex === 0 && typeof window !== 'undefined' && window.NetOnline) {
        window.NetOnline.sendMatchOver(winner === 0 ? p1Name : p2Name);
      }
      this.online = null;
      this.ui.showResults({
        kind: 'versus', winner, p1Name, p2Name, rounds,
        s1: { ...f1.stats }, s2: { ...f2.stats },
      });
    } else if (mode === 'arcade' && this.arcade) {
      const a = this.arcade, total = a.ladder.length, fightNo = a.index + 1;
      if (winner === 0) {
        if (a.index >= total - 1) {
          const p = this.save.progress;
          const wasUnlocked = !!p.bossUnlocked;
          this.save.setProgress('arcadeCleared', true);
          this.save.setProgress('arcadeClears', (p.arcadeClears || 0) + 1);
          if (!wasUnlocked) this.save.setProgress('bossUnlocked', true);
          this.audio.play('unlock');
          this.ui.refreshProgress();
          this.ui.showResults({
            kind: 'arcadeClear', p1Name, unlockedBoss: !wasUnlocked, clears: this.save.progress.arcadeClears,
            totalFights: total, rounds, s1: s1run,
          });
        } else {
          const next = a.ladder[a.index + 1];
          const nextChar = getChar(next.char), nextStage = getStageDef(next.stage);
          this.ui.showResults({
            kind: 'arcadeNext', p1Name, fightNo, totalFights: total, rounds, s1: s1run,
            opponent: nextChar.name, oppTitle: nextChar.title, stageName: nextStage.name, isBoss: !!next.boss,
          });
        }
      } else {
        this.ui.showResults({ kind: 'arcadeLose', p1Name, opponent: p2Name, fightNo, totalFights: total, rounds, s1: s1run });
      }
    } else if (mode === 'survival' && this.survival) {
      const s = this.survival;
      const prevBest = this.save.progress.bestSurvival || 0;
      if (winner === 0) {
        s.streak++;
        const newBest = s.streak > prevBest;
        if (newBest) this.save.setProgress('bestSurvival', s.streak);
        const opp = this._pickSurvivalOpponent(f1.char.id, f2.char.id);
        this.survivalNextOpp = opp;
        const nextC = getChar(opp);
        const heal = Math.max(1, Math.round(f1.maxHealth * 0.22));
        s.carryHealth = Math.min(f1.maxHealth, Math.max(1, f1.health) + heal);
        this.audio.play('survive');
        this.ui.refreshProgress();
        this.ui.showResults({
          kind: 'survivalNext', p1Name, streak: s.streak, best: this.save.progress.bestSurvival, newBest, heal,
          nextOpp: nextC.name, nextTitle: nextC.title, rounds, s1: s1run,
        });
      } else {
        const newBest = s.streak > prevBest;
        if (newBest) this.save.setProgress('bestSurvival', s.streak);
        this.ui.refreshProgress();
        this.ui.showResults({
          kind: 'survivalEnd', p1Name, streak: s.streak, best: Math.max(prevBest, s.streak), newBest, rounds, s1: s1run,
        });
      }
    }
  }

  // ------------------------------------------------------------------ combat callbacks
  onHit(att, def, mv, info) {
    const cx = info.x, cy = info.y;
    const attract = this.mode === 'attract';
    const heavy = info.damage >= 9 || info.isThrow;
    const aura = att.char.look.aura;
    const kbx = (mv.knockback && mv.knockback.x) || 1;
    const kbDir = (att.facing || 1) * (kbx >= 0 ? 1 : -1);

    this.cam.shake(clamp(0.16 + info.damage / 44 + (heavy ? 0.14 : 0), 0.15, 0.85));
    this.cam.kickZoom(clamp(info.damage / 430, 0.015, 0.075));
    if (info.projectile) {
      this.particles.fire(cx, cy, kbDir, aura);
      this.particles.sparks(cx, cy, aura, 16, 420, 240);
    }
    this.particles.hit(cx, cy, kbDir, clamp(info.damage / 10, 0.45, 1.9), aura);
    if (info.counter) {
      this.particles.parry(cx, cy, '#ffe066');
      this.particles.sparks(cx, cy, '#ffe066', 12, 440, 280);
    }
    if (info.launched) {
      this.particles.slash(cx, cy, att.facing, '#ffffff', 56);
      this.particles.sparks(cx, cy, '#fff3c4', 8, 380, 420);
    }
    if (info.isThrow) this.particles.dust(cx, GROUND_Y, 0, 6);
    def.flash = 8;

    if (attract) {
      if (info.ko) {
        def.enterKO(); att.enterWin();
        this.particles.confetti(def.x, def.y - 130, [def.char.look.aura, '#ffffff', '#ffd166'], 34);
        this.attractOver = true; this.attractTimer = 2.0;
      }
      return;
    }
    if (info.counter) this.ui.showBanner('COUNTER HIT!', 'counter', 0.7);
    // sound design
    if (info.projectile) this.audio.play(mv.sfx || 'projectileHit');
    if (info.isThrow) this.audio.play('throw');
    if (mv.special) this.audio.play('hitHeavy', { vol: 0.85 });
    this.audio.play(heavy ? 'hitHeavy' : 'hit', { pitch: info.counter ? 2 : 0 });
    if (info.counter) this.audio.play('counter');
    this.audio.voice(def.char.id, 'hit');
    if (!att.isAI || !def.isAI) this._vibrate(heavy ? 24 : 11);

    if (this.mode === 'practice') {
      att.health = att.maxHealth; def.health = def.maxHealth;
      att.tookDamageThisRound = false; def.tookDamageThisRound = false;
      return;
    }
    if (info.ko || def.health <= 0) {
      if (def.state !== 'ko') def.enterKO();
    }
  }

  onBlock(att, def, mv, cx, cy, chipDmg) {
    this.cam.shake(0.1);
    this.particles.block(cx, cy, att.facing, '#7fdcff');
    if (chipDmg > 0) this.particles.sparks(cx, cy, '#9fe8ff', 6, 220, 260);
    def.flash = 3;
    if (this.mode === 'attract') return;
    this.audio.play('block');
    if (!att.isAI) this._vibrate(6);
    if (this.mode === 'practice') { att.health = att.maxHealth; def.health = def.maxHealth; }
  }

  onParry(att, def, cx, cy, mv) {
    this.cam.shake(0.34); this.cam.kickZoom(0.045);
    this.particles.parry(cx, cy, '#ffe066');
    this.particles.sparks(cx, cy, '#fff3c4', 12, 460, 260);
    def.flash = 8;
    if (this.mode === 'attract') return;
    this.audio.play('parry');
    if (!def.isAI) this._vibrate(12);
  }

  onWallSplat(att, def, extra, wallX) {
    const dirIn = wallX < 800 ? 1 : -1;
    const wx = wallX + dirIn * 16, y = GROUND_Y - 74;
    this.cam.shake(0.62); this.cam.kickZoom(0.07);
    this.particles.sparks(wx, y, '#ffd166', 20, 420, 480);
    this.particles.slash(wx + dirIn * 10, y, dirIn, '#ffe1a1', 64);
    this.particles.dust(wallX + dirIn * 18, GROUND_Y - 6, dirIn, 10, '#d8c7a6');
    def.flash = 10;
    if (this.mode === 'attract') return;
    this.audio.play('wallSplat');
    this.cam.kickZoom(0.03);
    if (this.mode === 'practice') {
      att.health = att.maxHealth; def.health = def.maxHealth;
      def.tookDamageThisRound = false; att.tookDamageThisRound = false;
    }
  }

  onProjectileSpawn(owner, spec, mv) {
    if (this.mode === 'attract') return;
    const s = spec.kind === 'thunder' ? 'zap' : spec.kind === 'eclipse' ? 'specialSlash' : 'fire';
    this.audio.play(s);
    this.cam.shake(0.15);
    const aura = owner.char.look.aura;
    const px = owner.x + owner.facing * (spec.advance || 50), py = owner.y - (spec.height || 100);
    this.particles.fire(px, py, owner.facing, aura);
  }

  // ------------------------------------------------------------------ rendering
  render(alpha, realDt) {
    const ctx = this.ctx;
    const rs = this.renderScale || 1;
    ctx.setTransform(rs, 0, 0, rs, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!this.stage) { ctx.fillStyle = '#08070f'; ctx.fillRect(0, 0, VIEW_W, VIEW_H); return; }
    const cam = this.cam;
    const quality = this.save.settings.quality;
    const bgDt = Math.min(0.05, realDt || STEP);

    this.stage.renderBackground(ctx, cam, bgDt, quality);

    ctx.save();
    cam.apply(ctx);
    this.stage.renderFloor(ctx, cam);

    const fs = this.fighters;
    // ground shadows first
    for (const f of fs) this._drawShadow(ctx, f);

    // fighters: draw the airborne / higher fighter first so grounded ones overlap naturally
    let order = [0, 1];
    if (fs.length === 2 && fs[1].y < fs[0].y) order = [1, 0];
    for (const i of order) {
      const f = fs[i];
      if (!f) continue;
      drawFighter(ctx, f);
      if (f.flash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.32, f.flash * 0.04);
        ctx.fillStyle = f.char.look.aura;
        const cx = f.x, cy = f.y - (f.crouching ? 52 : 76);
        ctx.beginPath();
        ctx.ellipse(cx, cy, f.halfWidth * 1.9, (f.crouching ? 46 : 72), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    this.combat.drawProjectiles(ctx);
    this.particles.draw(ctx);
    ctx.restore();

    this.stage.renderForeground(ctx, cam, quality);
  }

  _drawShadow(ctx, f) {
    const h = Math.max(0, GROUND_Y - f.y);
    const k = clamp(1 - h / 560, 0.22, 1);
    const w = (f.pushWidth * 0.62 + 10) * k;
    ctx.save();
    ctx.globalAlpha = 0.34 * k;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND_Y + 4, w, 6.5 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
