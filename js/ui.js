// DOM UI layer: screens, menus, mode select, character select, settings, HUD,
// banners, results, how-to-play, i18n and keyboard menu navigation.
import { clamp } from './engine.js';
import { CHARACTERS, getChar } from './fighters.js';
import { STAGES, getStageDef } from './stages.js';
import { drawPreview, renderPortrait } from './animation.js';
import { t, MOVES, MECHANICS, MODES_HELP, DIFFICULTY_NOTES } from './i18n.js';
import { CONTROL_HELP } from './controls.js?v=6';

const $ = (id) => document.getElementById(id);
const ROMAN = ['', 'I', 'II', 'III'];

export class UI {
  constructor(game, save, audio, controls) {
    this.game = game; this.save = save; this.audio = audio; this.controls = controls;
    this.currentScreen = 'menu';
    this.navStack = [];
    this.enText = new Map();
    this.hudCache = {};
    this.bannerTimer = null;
    this.toastTimer = null;
    this.lastResults = null;
    this.previewChar = null;
    this.previewTime = 0;
    this.activeConfetti = 0;
    this.modePreset = 'arcade';
    this.selectedArena = 'dojo';
    this.select = { purpose: 'match', mode: 'arcade', turn: 0, p1: null, p2: null, cursor: 0 };
    this._bind();
    this._buildStatic();
    this.applyLanguage();
    this.syncSettingsUI();
    this.syncTouchClass();
    this.refreshProgress();
    this.updateModeUI();
  }

  L(en, es) { return this.save.settings.language === 'es' ? es : en; }
  tr(key, fallback) { return t(key, fallback, this.save.settings.language); }

  // ------------------------------------------------------------------ setup
  _bind() {
    // Click delegation for every non-touch-control button
    document.addEventListener('click', (e) => {
      const tgt = e.target;
      if (!(tgt instanceof Element)) return;
      if (tgt.closest('#vs-overlay')) { this.game.skipVS(); return; }
      const arenaBtn = tgt.closest('[data-arena]');
      if (arenaBtn) { this.selectedArena = arenaBtn.dataset.arena; this._syncArenaUI(); this.audio.play('menuMove'); return; }
      const segBtn = tgt.closest('.seg-btn[data-setting]');
      if (segBtn) { this._applySeg(segBtn.dataset.setting, segBtn.dataset.value); return; }
      const card = tgt.closest('.char-card');
      if (card && card.dataset.char) { this.selectClick(card.dataset.char); return; }
      const actionEl = tgt.closest('[data-action]');
      if (!actionEl || actionEl.closest('#touch')) return;
      this._action(actionEl.dataset.action, actionEl, e);
    });
    // mode cards
    const grid = $('mode-grid');
    if (grid) grid.addEventListener('click', (e) => {
      const card = e.target instanceof Element ? e.target.closest('.mode-card') : null;
      if (!card) return;
      this.modePreset = card.dataset.mode;
      this.audio.play('menuMove');
      this.updateModeUI();
    });
    // sliders
    const mus = $('set-music'), sfx = $('set-sfx');
    if (mus) mus.addEventListener('input', () => {
      const v = clamp(parseInt(mus.value, 10) || 0, 0, 100);
      this.save.setSetting('music', v / 100);
      $('set-music-val').textContent = String(v);
      this._applyAudio();
    });
    if (sfx) sfx.addEventListener('input', () => {
      const v = clamp(parseInt(sfx.value, 10) || 0, 0, 100);
      this.save.setSetting('sfx', v / 100);
      $('set-sfx-val').textContent = String(v);
      this._applyAudio();
      this.audio.play('hit', { vol: 0.6 });
    });
    window.addEventListener('keydown', (e) => this._onKey(e));
  }

  _buildStatic() {
    // character cards
    const grid = $('select-grid');
    if (grid) {
      grid.innerHTML = '';
      CHARACTERS.forEach((c, i) => {
        const card = document.createElement('button');
        card.type = 'button'; card.className = 'char-card'; card.dataset.char = c.id;
        const cv = document.createElement('canvas'); cv.width = 160; cv.height = 138;
        const nm = document.createElement('span'); nm.className = 'cc-name'; nm.textContent = c.name;
        const tt = document.createElement('span'); tt.className = 'cc-title'; tt.textContent = c.title;
        card.append(cv, nm, tt);
        try { renderPortrait(cv, c, 'idle', i * 0.9); } catch (err) { /* canvas may be unavailable in tests */ }
        grid.appendChild(card);
      });
    }
    // arena buttons
    const arena = $('mode-arena');
    if (arena) {
      arena.innerHTML = '';
      STAGES.forEach((s) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'seg-btn'; b.dataset.arena = s.id; b.textContent = s.name;
        arena.appendChild(b);
      });
    }
    // how-to content is rebuilt in applyLanguage
  }

  // ------------------------------------------------------------------ i18n
  applyLanguage() {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      if (!this.enText.has(el)) this.enText.set(el, el.textContent);
      const key = el.dataset.i18n;
      el.textContent = this.tr(key, this.enText.get(el));
    });
    document.documentElement.lang = this.save.settings.language;
    this._buildHowTo();
    this.syncSettingsUI();
    this.updateModeUI();
    this.refreshProgress();
    this._updateSelectTurn();
    if (this.game && this.game.inFight) this._updatePracticeLabels();
    if (this.lastResults && this.currentScreen === 'results') this.showResults(this.lastResults, true);
  }

  _buildHowTo() {
    const lang = this.save.settings.language;
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const ctrl = $('howto-controls');
    if (ctrl) {
      const card = (title, cls, rows) => '<div class="ctrl-card ' + cls + '"><h4>' + title + '</h4>' +
        rows.map((r) => '<div class="ctrl-line"><span>' + r[0] + '</span><span>' + esc(r[1]) + '</span></div>').join('') + '</div>';
      ctrl.innerHTML = '<div class="ctrl-cards">' +
        card(this.L('PLAYER 1', 'JUGADOR 1'), '', CONTROL_HELP.p1) +
        card(this.L('PLAYER 2 (VERSUS)', 'JUGADOR 2 (VERSUS)'), 'p2c', CONTROL_HELP.p2) + '</div>' +
        '<div class="ctrl-card" style="margin-top:8px"><h4>' + this.L('TOUCH CONTROLS', 'CONTROLES TÁCTILES') + '</h4><div class="ctrl-line"><span>' +
        this.L('D-pad = move / jump / crouch', 'Cruceta = mover / saltar / agacharse') + '</span><span>DPAD</span></div><div class="ctrl-line"><span>' +
        this.L('PCH = Punch · KCK = Kick · BLK = Block / Parry · SP = Special', 'PCH = Puño · KCK = Patada · BLK = Bloquear / Parar · SP = Especial') + '</span><span>4 BUTTONS</span></div></div>';
    }
    const fill = (id, arr, idx) => {
      const ul = $(id); if (!ul) return;
      ul.innerHTML = arr.map((item) => '<li>' + esc(item[idx]) + '</li>').join('');
    };
    fill('howto-mechanics', MECHANICS, lang === 'es' ? 1 : 0);
    fill('howto-moves', MOVES, lang === 'es' ? 1 : 0);
    fill('howto-modes', MODES_HELP, lang === 'es' ? 1 : 0);
  }

  _syncOnlineUI() {
    if (!window.NetOnline) return;
    const urlInput = $('online-server-url');
    if (urlInput) urlInput.value = window.NetOnline.getUrl() || '';
    const st = window.NetOnline.getStatus();
    const url = window.NetOnline.getUrl();
    const msg = window.NetOnline.getStatusMessage();
    const statusEl = $('online-status');
    if (statusEl) {
      statusEl.dataset.status = st;
      statusEl.textContent = msg || (st === 'connected' ? 'Connected · Live' : url ? ('Server: ' + url + ' (' + st + ')') : 'Enter your Render backend URL to play online');
    }
    const srvBox = $('online-server-box');
    if (srvBox && !url) srvBox.classList.remove('hidden');
  }

  _cycleRoomFighter(delta) {
    if (!window.NetOnline) return;
    const pool = CHARACTERS.filter((c) => !this._isLocked(c));
    if (!pool.length) return;
    const myIdx = window.NetOnline.getPlayerIndex();
    const curId = (window.NetOnline.getChars() || [])[myIdx] || 'kaito';
    let idx = pool.findIndex((c) => c.id === curId);
    if (idx < 0) idx = 0;
    idx = (idx + delta + pool.length) % pool.length;
    window.NetOnline.selectChar(pool[idx].id, this.selectedArena);
    this.audio.play('menuMove');
  }

  _showJoinBox() {
    const el = document.getElementById('online-join-box');
    if (el) {
      el.classList.remove('hidden');
      const inp = document.getElementById('online-join-code');
      if (inp && inp.focus) { try { inp.focus({ preventScroll: true }); } catch (e) { /* */ } }
    }
  }

  _hideJoinBox() {
    const el = document.getElementById('online-join-box');
    if (el) el.classList.add('hidden');
  }

  // ------------------------------------------------------------------ screens
  // Pure view switch: navigation history is managed by go()/back() and cleared
  // explicitly by flows (openMode, openSelect, starting/ending a fight).
  showScreen(name) {
    document.querySelectorAll('.screen[data-screen]').forEach((s) => {
      s.classList.toggle('active', s.dataset.screen === name);
    });
    this.currentScreen = name || null;
    document.body.dataset.screen = name || 'fight';
    const inFight = !!(this.game && this.game.inFight);
    if (name === 'menu' && this.game) { this.audio.setTrack('menu'); this.refreshProgress(); }
    if (name && !inFight) {
      const track = (name === 'select' || name === 'howto') ? 'select' : (name === 'credits' ? 'results' : 'menu');
      this.audio.setTrack(track);
    }
    if (name === 'select') { // refresh preview
      this.previewChar = null;
      this._updateSelectInfo(true);
    }
    if (name === 'online') {
      this._syncOnlineUI();
    }
  }

  // navigate forward with a back-stack
  go(name) {
    if (this.currentScreen && this.currentScreen !== 'results') {
      // Avoid stacking duplicates and don't stack gameplay (null) entries.
      if (this.navStack[this.navStack.length - 1] !== this.currentScreen) this.navStack.push(this.currentScreen);
    }
    this.showScreen(name);
    if (name === 'pause') return;
    // Auto-focus for keyboard users (also enables native Enter activation)
    const first = document.querySelector('#screen-' + name + ' button:not([disabled])');
    if (first && first.focus) { try { first.focus({ preventScroll: true }); } catch (e) { /* */ } }
  }

  back() {
    const prev = this.navStack.pop() || 'menu';
    this.showScreen(prev);
    this.audio.play('menuBack');
    if (prev === 'menu') this.refreshProgress();
  }

  // ------------------------------------------------------------------ menu actions
  startQuick() {
    const fav = this.save.progress.favorite || 'kaito';
    const char = (fav === 'kurogane' && !this.save.progress.bossUnlocked) ? 'kaito' : fav;
    this.audio.play('menuSelect');
    this.game.startArcade(char, this.save.settings.difficulty);
  }

  openMode(preset) {
    this.modePreset = preset || 'arcade';
    if (!this.modePreset) this.modePreset = 'arcade';
    this.navStack = [];
    this.showScreen('mode');
    this.updateModeUI();
    this.audio.play('menuMove');
  }

  updateModeUI() {
    const mode = this.modePreset;
    document.querySelectorAll('#mode-grid .mode-card').forEach((c) => c.classList.toggle('selected', c.dataset.mode === mode));
    const detail = $('mode-detail');
    if (detail) {
      const notes = DIFFICULTY_NOTES[mode];
      detail.innerHTML = notes ? (this.save.settings.language === 'es' ? notes.es : notes.en) : '';
    }
    const arenaGroup = $('mode-arena') ? $('mode-arena').closest('.opt-group') : null;
    if (arenaGroup) arenaGroup.classList.toggle('hidden', mode === 'arcade' || mode === 'survival');
    const diffGroup = $('mode-difficulty') ? $('mode-difficulty').closest('.opt-group') : null;
    if (diffGroup) diffGroup.classList.toggle('hidden', mode === 'versus');
    this._syncArenaUI();
  }

  _syncArenaUI() {
    document.querySelectorAll('[data-arena]').forEach((b) => b.classList.toggle('active', b.dataset.arena === this.selectedArena));
  }

  _syncSeg(setting, value) {
    const v = String(value);
    document.querySelectorAll('.seg-btn[data-setting="' + setting + '"]').forEach((b) => {
      b.classList.toggle('active', b.dataset.value === v);
    });
  }

  syncSettingsUI() {
    const s = this.save.settings;
    const mus = $('set-music'), sfx = $('set-sfx');
    if (mus) { mus.value = String(Math.round(s.music * 100)); $('set-music-val').textContent = String(Math.round(s.music * 100)); }
    if (sfx) { sfx.value = String(Math.round(s.sfx * 100)); $('set-sfx-val').textContent = String(Math.round(s.sfx * 100)); }
    const mute = $('set-mute');
    if (mute) {
      mute.classList.toggle('on', !!s.muted);
      const lbl = mute.querySelector('.tg-label');
      if (lbl) lbl.textContent = s.muted ? this.L('ON', 'SÍ') : this.L('OFF', 'NO');
    }
    this._syncSeg('difficulty', s.difficulty);
    this._syncSeg('language', s.language);
    this._syncSeg('quality', s.quality);
    this._syncSeg('touch', s.touch);
    this._syncSeg('vibration', String(!!s.vibration));
  }

  _applyAudio() {
    const s = this.save.settings;
    this.audio.setVolumes(s.music, s.sfx, !!s.muted);
  }

  _applySeg(setting, value) {
    const s = this.save.settings;
    let v = value;
    if (setting === 'vibration') v = value === 'true';
    this.save.setSetting(setting, v);
    this._syncSeg(setting, value);
    if (setting === 'language') { this.audio.play('menuSelect'); this.applyLanguage(); return; }
    if (setting === 'quality') { this.game.applySettings(); this.audio.play('menuSelect'); this._updateFpsNote(); return; }
    if (setting === 'touch') { this.syncTouchClass(); }
    if (setting === 'difficulty') { this.updateModeUI(); }
    this.game.applySettings();
    this.audio.play('menuSelect');
  }

  refreshProgress() {
    const p = this.save.progress;
    const set = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
    set('pc-clears', String(p.arcadeClears || 0));
    set('pc-survival', String(p.bestSurvival || 0));
    const fav = getChar(p.favorite || 'kaito');
    set('pc-fav', fav.name);
    const boss = $('pc-boss');
    if (boss) {
      boss.textContent = p.bossUnlocked ? 'KUROGANE' : this.L('LOCKED', 'BLOQUEADO');
      boss.classList.toggle('unlocked', !!p.bossUnlocked);
    }
  }

  // ------------------------------------------------------------------ mode screen
  beginSelectForMode() {
    const mode = this.modePreset || 'arcade';
    this.openSelect(mode, 'match');
  }

  openSelect(mode, purpose) {
    const favId = this.save.progress.favorite || 'kaito';
    let cursor = CHARACTERS.findIndex((c) => c.id === favId);
    if (cursor < 0) cursor = 0;
    this.select = { purpose, mode, turn: 0, p1: null, p2: null, cursor };
    this.navStack = [];
    this.showScreen('select');
    this._updateSelectInfo(true);
  }

  _isLocked(char) { return char.id === 'kurogane' && !this.save.progress.bossUnlocked; }

  _updateSelectTurn() {
    const turn = $('select-turn'); if (!turn) return;
    const sel = this.select;
    turn.classList.remove('p2', 'gallery');
    if (sel.purpose === 'gallery') { turn.textContent = this.L('GALLERY', 'GALERÍA'); turn.classList.add('gallery'); }
    else if (sel.turn === 1) { turn.textContent = this.L('P2 CHOOSE', 'ELIGE P2'); turn.classList.add('p2'); }
    else { turn.textContent = this.tr('p1Choose', 'P1 CHOOSE'); }
    const conf = document.querySelector('#select-confirm span');
    if (conf) conf.textContent = sel.purpose === 'gallery' ? this.L('SET FAVORITE', 'ELEGIR FAVORITO') : this.tr('lockIn', 'LOCK IN');
  }

  _updateSelectInfo(force) {
    const sel = this.select;
    const ch = CHARACTERS[clamp(sel.cursor, 0, CHARACTERS.length - 1)];
    const info = $('sel-info');
    const set = (id, txt) => { const el = $(id); if (el) el.textContent = txt; };
    set('sel-name', ch.name);
    set('sel-title', ch.title);
    set('sel-desc', ch.desc);
    const sp = ch.special;
    const spEl = $('sel-special-name');
    if (spEl) spEl.innerHTML = sp.name + ' <span class="sp-cost">' + sp.cost + ' METER</span>';
    set('sel-special-desc', sp.desc);
    const stats = $('sel-stats');
    if (stats) {
      const labels = [['power', this.L('POWER', 'FUERZA')], ['speed', this.L('SPEED', 'VELOCIDAD')], ['defense', this.L('DEFENSE', 'DEFENSA')], ['reach', this.L('REACH', 'ALCANCE')]];
      stats.innerHTML = labels.map(([k, lab]) => {
        const v = ch.stats[k];
        return '<div class="stat-box"><div class="stat-label"><span>' + lab + '</span><b>' + v + '</b></div><div class="stat-bar"><i style="width:' + (v * 10) + '%"></i></div></div>';
      }).join('');
    }
    const rec = $('sel-record');
    if (rec) {
      let txt;
      if (this._isLocked(ch)) txt = '🔒 ' + this.L('LOCKED — defeat the Final Boss in Arcade to unlock.', 'BLOQUEADO — derrota al Jefe Final en Arcade para desbloquearlo.');
      else if (ch.id === this.save.progress.favorite) txt = '★ ' + this.L('YOUR FAVORITE FIGHTER', 'TU LUCHADOR FAVORITO');
      else txt = ch.style.toUpperCase() + ' · ' + (this.save.progress.bossUnlocked ? this.L('BOSS UNLOCKED', 'JEFE DESBLOQUEADO') : this.L('READY', 'LISTO'));
      rec.textContent = txt;
    }
    // cards
    document.querySelectorAll('#select-grid .char-card').forEach((card, i) => {
      const c = CHARACTERS[i];
      card.classList.toggle('cursor', i === sel.cursor);
      card.classList.toggle('locked', this._isLocked(c));
      card.classList.toggle('p1pick', sel.p1 === c.id || (sel.purpose === 'gallery' && sel.cursor === i));
      card.classList.toggle('p2pick', sel.p2 === c.id);
      card.querySelectorAll('.cc-pick, .lock-badge').forEach((x) => x.remove());
      const mk = (cls, txt) => { const s = document.createElement('span'); s.className = cls; s.textContent = txt; card.appendChild(s); };
      if (this._isLocked(c)) mk('lock-badge', '🔒 ' + this.L('BOSS', 'JEFE'));
      if (sel.p1 === c.id) mk('cc-pick p1', 'P1 ✓');
      if (sel.p2 === c.id) mk('cc-pick p2', 'P2 ✓');
    });
    this._updateSelectTurn();
    if (force || this.previewChar !== ch) { this.previewChar = ch; this.previewTime = 0; }
  }

  selectClick(charId) {
    const idx = CHARACTERS.findIndex((c) => c.id === charId);
    if (idx < 0) return;
    const ch = CHARACTERS[idx];
    if (this._isLocked(ch)) {
      // Keep the cursor on the previous (valid) fighter and refuse with feedback.
      const card = document.querySelector('#select-grid .char-card[data-char="' + charId + '"]');
      if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
      this.audio.play('nomana');
      this.toast(this.L('KUROGANE is locked — defeat him in Arcade to unlock!', '¡KUROGANE está bloqueado: véncelo en Arcade para desbloquearlo!'));
      this._updateSelectInfo();
      return;
    }
    this.select.cursor = idx;
    this.audio.play('menuMove');
    this._updateSelectInfo();
  }

  selectRandom() {
    const pool = CHARACTERS.map((c, i) => i).filter((i) => !this._isLocked(CHARACTERS[i]));
    const idx = pool[Math.floor(Math.random() * pool.length)];
    this.select.cursor = idx;
    this.audio.play('select');
    this._updateSelectInfo();
  }

  // confirm current selection
  selectConfirm() {
    const sel = this.select;
    const ch = CHARACTERS[clamp(sel.cursor, 0, CHARACTERS.length - 1)];
    if (this._isLocked(ch)) { this.selectClick(ch.id); return; }
    this.audio.play('select', { pitch: sel.turn });
    if (sel.purpose === 'gallery') {
      this.save.setProgress('favorite', ch.id);
      this.audio.play('menuSelect');
      this.toast(ch.name + ' ' + this.L('is now your favorite fighter!', '¡es ahora tu luchador favorito!'));
      this.refreshProgress();
      this.back();
      return;
    }
    if (sel.turn === 0) {
      sel.p1 = ch.id;
      if (sel.mode === 'versus') {
        sel.turn = 1; sel.p2 = null;
        // P2 starts on a different fighter for convenience
        sel.cursor = (sel.cursor + 1) % CHARACTERS.length;
        this._updateSelectInfo();
        return;
      }
      this._finishSelect();
      return;
    }
    sel.p2 = ch.id;
    this._finishSelect();
  }

  _finishSelect() {
    const sel = this.select;
    const p1 = sel.p1 || 'kaito', p2 = sel.p2;
    const arena = this.selectedArena || 'dojo';
    this.controls.reset();
    this.audio.play('menuSelect');
    if (sel.mode === 'versus') this.game.startVersus(p1, p2, arena);
    else if (sel.mode === 'practice') this.game.startPractice(p1, arena);
    else if (sel.mode === 'survival') this.game.startSurvival(p1);
    else this.game.startArcade(p1, this.save.settings.difficulty);
  }

  selectBack() {
    const sel = this.select;
    if (sel.purpose === 'match' && sel.turn === 1) {
      sel.turn = 0; sel.p1 = null; this.audio.play('menuBack');
      this._updateSelectInfo();
      return;
    }
    this.back();
  }

  // ------------------------------------------------------------------ keyboard nav
  _onKey(e) {
    const code = e.code;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      if (code === 'Enter') {
        if (e.target.id === 'online-join-code') { e.preventDefault(); this._action('online-join-submit', e.target, e); }
        else if (e.target.id === 'online-server-url') { e.preventDefault(); this._action('online-save-server', e.target, e); }
      } else if (code === 'Escape') {
        e.target.blur();
      }
      return;
    }
    const g = this.game;
    // VS overlay: any key skips
    if (g && g.phase === 'vs') { if (code !== 'Escape') g.skipVS(); return; }
    const scr = this.currentScreen;
    // global pause keys
    if (code === 'Escape' || code === 'KeyP') {
      if (scr === 'pause') { if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); g.togglePause(false); } return; }
      // Paused with a sub-screen open (e.g. How to Play from the pause menu): Esc goes back to pause.
      if (g && g.paused) { if (code === 'Escape' && scr !== 'settings') { e.preventDefault(); this.back(); } return; }
      if (g && g.inFight && g.phase !== 'results' && g.phase !== 'matchEnd' && scr !== 'results') {
        if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); g.togglePause(true); }
        return;
      }
      if (scr === 'results') { return; }
      if (code === 'Escape') {
        if (scr === 'select') { this.selectBack(); return; }
        if (scr && scr !== 'menu' && scr !== null) { this.back(); return; }
      }
      return;
    }
    // practice reset
    if (code === 'KeyR' && g && g.mode === 'practice' && g.inFight && !g.paused && (g.phase === 'fight' || g.phase === 'intro')) {
      g.practiceReset(); return;
    }
    if (scr === 'select') {
      const sel = this.select;
      const cols = 4, n = CHARACTERS.length;
      let cur = sel.cursor;
      const move = (d) => {
        cur = (cur + d + n) % n;
        // skip locked cards when moving with keyboard
        let guard = 0;
        while (this._isLocked(CHARACTERS[cur]) && guard++ < n) cur = (cur + d + n) % n;
        sel.cursor = cur; this.audio.play('menuMove'); this._updateSelectInfo();
      };
      if (code === 'ArrowRight' || code === 'KeyD') { e.preventDefault(); move(1); }
      else if (code === 'ArrowLeft' || code === 'KeyA') { e.preventDefault(); move(-1); }
      else if (code === 'ArrowDown' || code === 'KeyS') { e.preventDefault(); move(cols); }
      else if (code === 'ArrowUp' || code === 'KeyW') { e.preventDefault(); move(-cols); }
      else if (code === 'Enter' || code === 'Space' || code === 'KeyJ' || code === 'Numpad1' || code === 'Comma') { e.preventDefault(); this.selectConfirm(); }
      else if (code === 'KeyR') { e.preventDefault(); this.selectRandom(); }
      return;
    }
    if (scr === 'menu') {
      const items = Array.from(document.querySelectorAll('#screen-menu .mbtn'));
      if (code === 'ArrowDown' || code === 'ArrowUp') {
        e.preventDefault();
        let i = items.indexOf(document.activeElement);
        i = (i + (code === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[i].focus(); this.audio.play('menuMove');
      } else if (code === 'Enter' && !document.activeElement?.classList?.contains('mbtn')) {
        e.preventDefault(); items[0].focus(); items[0].click();
      }
      return;
    }
    if (scr === 'results') {
      if (code === 'Enter' || code === 'Space') {
        const b = document.querySelector('#results-card .res-actions .primary-btn, #results-card .res-actions button');
        if (b) { e.preventDefault(); b.click(); }
      }
      return;
    }
    if (scr === 'pause') return;
    // simple vertical navigation for other list screens
    if (code === 'ArrowDown' || code === 'ArrowUp') {
      const items = Array.from(document.querySelectorAll('#screen-' + scr + ' button:not([disabled])')).filter((b) => b.offsetParent !== null);
      if (items.length) {
        e.preventDefault();
        let i = items.indexOf(document.activeElement);
        if (i < 0) i = 0; else i = (i + (code === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[i].focus(); this.audio.play('menuMove');
      }
    }
  }

  // ------------------------------------------------------------------ action dispatch
  _action(action, el, ev) {
    switch (action) {
      case 'menu-start': this.startQuick(); break;
      case 'menu-arcade': this.audio.play('menuSelect'); this.openMode('arcade'); break;
      case 'menu-versus': this.audio.play('menuSelect'); this.openMode('versus'); break;
      case 'menu-practice': this.audio.play('menuSelect'); this.openMode('practice'); break;
      case 'menu-survival': this.audio.play('menuSelect'); this.openMode('survival'); break;
      case 'menu-select': this.audio.play('menuSelect'); this.openSelect('gallery', 'gallery'); break;
      case 'menu-online': this.audio.play('menuSelect'); this._hideJoinBox(); this.go('online'); break;
      case 'menu-create-room': this.audio.play('menuSelect'); if (window.NetOnline) window.NetOnline.create(); break;
      case 'menu-join-room': this.audio.play('menuSelect'); this.go('online'); this._showJoinBox(); break;
      case 'menu-quick-match': this.audio.play('menuSelect'); if (window.NetOnline) window.NetOnline.quick(); break;
      case 'online-back': this.back(); break;
      case 'online-save-server': {
        if (!window.NetOnline) break;
        const inp = document.getElementById('online-server-url');
        const saved = window.NetOnline.setUrl(inp ? inp.value : '');
        this._syncOnlineUI();
        this.toast(saved ? 'Server saved: ' + saved : 'Server URL cleared', 2.2);
        this.audio.play('menuSelect');
        break;
      }
      case 'online-create': if (window.NetOnline) window.NetOnline.create(); break;
      case 'online-join': this._showJoinBox(); break;
      case 'online-quick': if (window.NetOnline) window.NetOnline.quick(); break;
      case 'online-join-submit': {
        const inp = document.getElementById('online-join-code');
        const code = inp ? inp.value.trim() : '';
        if (!code) { this.toast('Enter a room code or paste invite link'); break; }
        if (window.NetOnline && window.NetOnline.join(code)) this._hideJoinBox();
        break;
      }
      case 'room-copy': {
        const code = window.NetOnline && window.NetOnline.getCode();
        if (!code) break;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(code).then(() => this.toast('Code copied: ' + code)).catch(() => this.toast('Code: ' + code));
        } else {
          this.toast('Room code: ' + code);
        }
        break;
      }
      case 'room-share': {
        if (!window.NetOnline) break;
        const url = window.NetOnline.getShareUrl();
        const code = window.NetOnline.getCode();
        if (!url) break;
        if (navigator.share) {
          navigator.share({
            title: 'PIXEL KOMBAT 3',
            text: 'Fight me in PIXEL KOMBAT 3! Room code: ' + code,
            url,
          }).catch(() => {});
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(() => this.toast('Invite link copied!')).catch(() => this.toast(url, 3.5));
        } else {
          this.toast('Share code: ' + code, 3.2);
        }
        break;
      }
      case 'room-char-prev': this._cycleRoomFighter(-1); break;
      case 'room-char-next': this._cycleRoomFighter(1); break;
      case 'room-back': if (window.NetOnline) window.NetOnline.leave(); this.back(); break;
      case 'online-retry': if (window.NetOnline) { window.NetOnline.connect(); this._syncOnlineUI(); } break;
      case 'online-toggle-server': {
        const box = document.getElementById('online-server-box');
        if (box) box.classList.toggle('hidden');
        break;
      }
      case 'online-save-server': {
        if (!window.NetOnline) break;
        const inp = document.getElementById('online-server-url');
        const saved = window.NetOnline.setUrl(inp ? inp.value : '');
        if (saved) window.NetOnline.connect();
        this._syncOnlineUI();
        this.toast(saved ? 'Connecting to ' + saved : 'Server URL cleared', 2.4);
        this.audio.play('menuSelect');
        break;
      }
      case 'room-fight': {
        if (!window.NetOnline) break;
        window.NetOnline.fight();
        this.audio.play('menuSelect');
        break;
      }
      case 'room-ready': {
        if (!window.NetOnline) break;
        window.NetOnline.toggleReady();
        this.audio.play('menuSelect');
        break;
      }
      case 'menu-settings': this.audio.play('menuMove'); this.go('settings'); break;
      case 'menu-howto': this.audio.play('menuMove'); this.go('howto'); break;
      case 'menu-credits': this.audio.play('menuMove'); this.go('credits'); break;
      case 'mode-back': this.back(); break;
      case 'mode-continue': this.audio.play('menuSelect'); this.beginSelectForMode(); break;
      case 'select-back': this.selectBack(); break;
      case 'select-random': this.selectRandom(); break;
      case 'select-confirm': this.selectConfirm(); break;
      case 'settings-back': case 'howto-back': case 'credits-back': this.back(); break;
      case 'toggle-mute': {
        const m = !this.save.settings.muted;
        this.save.setSetting('muted', m);
        this.syncSettingsUI(); this._applyAudio();
        this.audio.play('menuSelect');
        break;
      }
      case 'fullscreen': this.toggleFullscreen(); break;
      case 'reset-save': this.resetSave(); break;
      case 'pause': if (this.game.canPause()) this.game.togglePause(true); break;
      case 'pause-resume': this.game.togglePause(false); break;
      case 'pause-restart': this.game.restartFight(); break;
      case 'pause-howto': this.go('howto'); break;
      case 'pause-quit': this.game.quitToMenu(); break;
      case 'rematch': this.audio.play('menuSelect'); this.game.rematch(); break;
      case 'retry-fight': this.audio.play('menuSelect'); this.game.restartFight(); break;
      case 'arcade-next': this.audio.play('menuSelect'); this.game.nextArcade(); break;
      case 'arcade-again': this.audio.play('menuSelect'); this.game.replayArcade(); break;
      case 'survival-next': this.audio.play('menuSelect'); this.game.nextSurvival(); break;
      case 'survival-retry': this.audio.play('menuSelect'); this.game.retrySurvival(); break;
      case 'quit-menu': this.audio.play('menuBack'); this.game.quitToMenu(); break;
      case 'practice-reset': this.game.practiceReset(); break;
      case 'dummy-cycle': this.game.cycleDummy(); break;
      default: break;
    }
  }

  // ------------------------------------------------------------------ settings extras
  toggleFullscreen() {
    const doc = document, el = doc.documentElement;
    const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
    try {
      if (!fsEl) {
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (req) { const p = req.call(el); if (p && p.catch) p.catch(() => this.toast(this.L('Fullscreen is not available here.', 'Pantalla completa no disponible aquí.'))); }
        else this.toast(this.L('Fullscreen is not available here.', 'Pantalla completa no disponible aquí.'));
      } else {
        const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
        if (exit) { const p = exit.call(doc); if (p && p.catch) p.catch(() => {}); }
      }
    } catch (err) { this.toast(this.L('Fullscreen is not available here.', 'Pantalla completa no disponible aquí.')); }
  }

  resetSave() {
    const ok = window.confirm(this.L('Reset all progress and settings to defaults?', '¿Borrar todo el progreso y ajustes?'));
    if (!ok) return;
    this.save.reset();
    this.syncSettingsUI(); this._applyAudio(); this.applyLanguage(); this.refreshProgress();
    this.game.applySettings();
    this.audio.play('menuBack');
    this.toast(this.L('Progress and settings reset.', 'Progreso y ajustes borrados.'));
  }

  _updateFpsNote() {
    const el = $('set-fps');
    if (!el || !this.game) return;
    const q = this.save.settings.quality;
    el.textContent = this.L('FPS', 'FPS') + ': ' + (this.game.fps || 60) + ' · ' + this.L('Quality', 'Calidad') + ': ' + q.toUpperCase() +
      ' · ' + this.L('Particles', 'Partículas') + ': ' + (this.game.particles ? this.game.particles.max : 0);
  }

  // ------------------------------------------------------------------ HUD
  setInFight(flag) {
    if (this.game) this.game.inFight = !!flag;
    document.body.classList.toggle('in-fight', !!flag);
    const localSplit = !!(flag && this.game.mode === 'versus' && !(this.game.online && this.game.online.active));
    document.body.classList.toggle('mode-versus', localSplit);
    this.setHudVisible(!!flag);
    this.syncTouchClass();
    if (!flag) { this.hideBanner(); $('vs-overlay')?.classList.add('hidden'); }
  }

  setHudVisible(flag) {
    const hud = $('hud'); if (!hud) return;
    hud.classList.toggle('hidden', !flag);
    hud.setAttribute('aria-hidden', flag ? 'false' : 'true');
    if (!flag) {
      for (const id of ['combo-p1', 'combo-p2']) { const el = $(id); if (el) el.classList.remove('show'); }
      const pp = $('practice-panel'); if (pp) pp.classList.add('hidden');
      this.hudCache = {};
    }
  }

  syncTouchClass() {
    const s = this.save.settings;
    let show = false;
    if (s.touch === 'on') show = true;
    else if (s.touch === 'auto') show = !!(this.controls && (this.controls.hasTouch || this.controls.touchUsed));
    document.body.classList.toggle('show-touch', show);
  }

  _setText(id, txt) {
    const c = this.hudCache;
    if (c[id] === txt) return;
    c[id] = txt;
    const el = $(id); if (el) el.textContent = txt;
  }
  _setWidth(id, pct) {
    const c = this.hudCache;
    const v = Math.round(pct * 10) / 10 + '%';
    if (c[id] === v) return;
    c[id] = v;
    const el = $(id); if (el) el.style.width = v;
  }
  _setClass(el, cls) {
    if (!el) return;
    if (el.className !== cls) el.className = cls;
  }

  updateHud() {
    const g = this.game;
    if (!g || !g.fighters || g.fighters.length < 2) return;
    const [a, b] = g.fighters;
    const c = this.hudCache;
    const lang = this.save.settings.language;
    // names / tags
    this._setText('p1-name', a.char.name);
    this._setText('p2-name', b.char.name);
    this._setText('p1-tag', 'P1');
    const p2IsHuman = g.mode === 'versus';
    if (c.p2tag !== (p2IsHuman ? 'human' : 'cpu')) {
      c.p2tag = p2IsHuman ? 'human' : 'cpu';
      const tag = $('p2-tag'); if (tag) { tag.textContent = p2IsHuman ? 'P2' : 'CPU'; tag.className = 'tag p2-tag' + (p2IsHuman ? ' human' : ''); }
    }
    // health + meter for both sides
    for (let i = 0; i < 2; i++) {
      const f = g.fighters[i], pre = 'p' + (i + 1);
      const pct = clamp(f.health / f.maxHealth, 0, 1) * 100;
      this._setWidth(pre + '-health', pct);
      this._setWidth(pre + '-ghost', pct);
      const hcls = 'health' + (pct <= 25 ? ' low' : pct <= 50 ? ' mid' : '');
      if (c[pre + 'hcls'] !== hcls) { c[pre + 'hcls'] = hcls; const el = $(pre + '-health')?.parentElement; if (el) el.className = hcls; }
      const m = clamp(f.meter / f.maxMeter, 0, 1) * 100;
      this._setWidth(pre + '-meter', m);
      const charged = f.meter >= (f.char.special.cost || 50);
      if (c[pre + 'charged'] !== charged) {
        c[pre + 'charged'] = charged;
        const mEl = $(pre + '-meter')?.parentElement; if (mEl) mEl.classList.toggle('charged', charged);
      }
      // round pips
      const need = Math.max(1, g.roundsToWin || 2);
      const wins = g.roundsWon ? g.roundsWon[i] : 0;
      const key = pre + 'pips:' + need + ':' + wins;
      if (c[pre + 'pips'] !== key) {
        c[pre + 'pips'] = key;
        const pips = $(pre + '-pips');
        if (pips) Array.from(pips.children).forEach((el, k) => {
          el.style.display = k < need ? '' : 'none';
          el.classList.toggle('won', k < wins);
        });
      }
    }
    // center
    const practice = g.mode === 'practice';
    this._setText('round-label', practice ? this.L('TRAINING', 'ENTRENAMIENTO') : (g.mode === 'survival' ? this.L('SURVIVAL', 'SUPERVIVENCIA') : 'ROUND ' + g.round));
    let timerTxt;
    if (practice) timerTxt = '∞';
    else { const tsec = Math.max(0, Math.ceil(g.timer)); timerTxt = String(tsec); }
    this._setText('timer', timerTxt);
    const low = !practice && g.timer <= 10 && g.phase === 'fight';
    if (c.timerLow !== low) { c.timerLow = low; $('timer')?.classList.toggle('low', low); }
    let modeTxt;
    if (g.mode === 'arcade') modeTxt = this.L('ARCADE', 'ARCADE') + ' ' + Math.min((g.arcade ? g.arcade.index + 1 : 1), g.arcade ? g.arcade.ladder.length : 5) + '/' + (g.arcade ? g.arcade.ladder.length : 5);
    else if (g.mode === 'versus') modeTxt = 'VERSUS';
    else if (g.mode === 'practice') modeTxt = this.L('PRACTICE', 'PRÁCTICA');
    else modeTxt = this.L('SURVIVAL', 'SUPERVIVENCIA') + ' · ' + (g.survival ? g.survival.streak : 0);
    this._setText('mode-label', modeTxt);
    // combo banners
    this._updateCombo(0, a, b);
    this._updateCombo(1, b, a);
    // practice panel
    const pp = $('practice-panel');
    if (pp) {
      pp.classList.toggle('hidden', !(practice && g.inFight && !g.paused));
      if (practice) {
        this._setText('pp-combo', String(a.comboHits || 0));
        this._setText('pp-dmg', String(a.comboDamage || 0));
        this._updatePracticeLabels();
      }
    }
  }

  _updatePracticeLabels() {
    const dummy = (this.game && this.game.practice) ? this.game.practice.dummy : 'stand';
    const names = { stand: this.L('STAND', 'DE PIE'), block: this.L('BLOCK', 'BLOQUEO'), crouch: this.L('CROUCH', 'AGACHADO'), jump: this.L('JUMP', 'SALTO'), ai: 'AI' };
    const el = $('pp-dummy');
    if (el) el.textContent = this.L('DUMMY: ', 'MUÑECO: ') + (names[dummy] || names.stand);
    const hint = document.querySelector('.pp-hint');
    if (hint) {
      hint.textContent = this.L(
        'R = reset · Punch+Kick = throw · tap Block just before impact = parry · hold Down+Forward + Punch = uppercut',
        'R = reiniciar · Puño+Patada = lanzamiento · pulsa Bloqueo justo antes del golpe = parada · mantén Abajo+Adelante + Puño = uppercut');
    }
    const rst = document.querySelector('#practice-panel [data-i18n="reset"]');
    if (rst) rst.textContent = this.tr('reset', 'RESET');
  }

  _updateCombo(i, att, def) {
    const c = this.hudCache;
    const el = $(i === 0 ? 'combo-p1' : 'combo-p2');
    if (!el) return;
    const hits = att.comboHits || 0;
    const dmg = att.comboDamage || 0;
    const show = hits >= 2;
    const showKey = 'cshow' + i;
    if (!show) {
      if (c[showKey]) { c[showKey] = false; el.classList.remove('show'); }
      c['chits' + i] = 0; c['cdmg' + i] = -1;
      return;
    }
    const rank = hits >= 8 ? 8 : hits >= 5 ? 5 : hits >= 4 ? 4 : hits >= 3 ? 3 : 0;
    const cls = 'combo-banner p' + (i + 1) + (show ? ' show' : '') + (rank ? ' c' + rank : '');
    if (c['ccls' + i] !== cls) {
      const wasShown = c[showKey];
      c['ccls' + i] = cls;
      // retrigger pop animation on first appearance / rank-up
      el.className = 'combo-banner p' + (i + 1) + (rank ? ' c' + rank : '');
      if (!wasShown) { void el.offsetWidth; this.audio.play('combo', { step: Math.min(4, Math.max(0, hits - 2)) }); }
      el.classList.add('show');
      c[showKey] = true;
    }
    if (c['chits' + i] !== hits) {
      c['chits' + i] = hits;
      const n = el.querySelector('.combo-num'); if (n) n.textContent = String(hits);
      const r = el.querySelector('.combo-rank');
      if (r) r.textContent = hits >= 8 ? 'GODLIKE' : hits >= 7 ? 'SAVAGE' : hits >= 5 ? 'BRUTAL' : hits >= 4 ? 'GREAT' : 'NICE';
      const ct = el.querySelector('.combo-text'); if (ct) ct.textContent = this.L('HIT COMBO', 'GOLPES');
    }
    if (c['cdmg' + i] !== dmg) {
      c['cdmg' + i] = dmg;
      const d = el.querySelector('.combo-dmg'); if (d) d.textContent = dmg + ' ' + this.L('DMG', 'DAÑO');
    }
  }

  // ------------------------------------------------------------------ banners / toast / VS / results
  showBanner(text, cls = '', dur = 1.2) {
    const b = $('banner'); if (!b) return;
    clearTimeout(this.bannerTimer);
    b.className = 'banner';
    void b.offsetWidth;
    b.textContent = text;
    b.className = 'banner ' + cls + ' show';
    if (dur > 0) this.bannerTimer = setTimeout(() => this.hideBanner(), dur * 1000);
  }
  hideBanner() {
    clearTimeout(this.bannerTimer);
    const b = $('banner'); if (!b) return;
    if (!b.classList.contains('show') && !b.textContent) return;
    b.classList.remove('show'); b.classList.add('leaving');
    setTimeout(() => b.classList.remove('leaving'), 210);
  }

  toast(msg, dur = 2.0) {
    const el = $('toast'); if (!el) return;
    clearTimeout(this.toastTimer);
    el.textContent = msg; el.classList.add('show');
    this.toastTimer = setTimeout(() => el.classList.remove('show'), dur * 1000);
  }

  showVS(data) {
    const ov = $('vs-overlay'); if (!ov) return;
    const { p1, p2, stage, round, p1Tag, p2Tag } = data;
    $('vs-p1-name').textContent = p1.name; $('vs-p1-sub').textContent = p1.title; $('vs-p1-tag').textContent = p1Tag || 'P1';
    $('vs-p2-name').textContent = p2.name; $('vs-p2-sub').textContent = p2.title; $('vs-p2-tag').textContent = p2Tag || 'CPU';
    $('vs-stage').textContent = stage.name;
    $('vs-round').textContent = 'ROUND ' + (round || 1) + ((data.bestOf || 3) > 1 ? ' · BEST OF ' + (data.bestOf || 3) : '');
    try {
      renderPortrait($('vs-p1'), p1, 'idle', 0.6);
      renderPortrait($('vs-p2'), p2, 'idle', 1.8);
    } catch (err) { /* */ }
    ov.classList.remove('hidden');
  }
  hideVS() { $('vs-overlay')?.classList.add('hidden'); }

  // Results overlay. `data.kind` selects the layout.
  showResults(data, rerender = false) {
    this.lastResults = data;
    const card = $('results-card'); if (!card) return;
    if (!rerender) this.hideBanner();
    const lang = this.save.settings.language;
    const L = (en, es) => (lang === 'es' ? es : en);
    const s1 = data.s1 || { damage: 0, maxCombo: 0, parries: 0, hits: 0 };
    const s2 = data.s2 || { damage: 0, maxCombo: 0, parries: 0, hits: 0 };
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const btns = (list) => '<div class="res-actions">' + list.map(([action, label, cls, primary]) =>
      '<button class="' + (cls || (primary ? 'primary-btn' : 'secondary-btn')) + '" data-action="' + action + '">' + label + '</button>').join('') + '</div>';
    const table2 = (rows) => '<table class="res-table"><thead><tr><th></th><th class="col-p1">' + esc(data.p1Name) + '</th><th class="col-p2">' + esc(data.p2Name) + '</th></tr></thead><tbody>' +
      rows.map((r) => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + (r[2] ?? '—') + '</td></tr>').join('') + '</tbody></table>';
    const table1 = (rows) => '<table class="res-table"><thead><tr><th></th><th class="col-p1">' + esc(data.p1Name || 'P1') + '</th></tr></thead><tbody>' +
      rows.map((r) => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</tbody></table>';
    const statRows2 = [
      [L('Damage', 'Daño'), s1.damage, s2.damage],
      [L('Max Combo', 'Combo máx.'), s1.maxCombo, s2.maxCombo],
      [L('Hits', 'Golpes'), s1.hits, s2.hits],
      [L('Parries', 'Paradas'), s1.parries, s2.parries],
    ];
    const statRows1 = (st, extra) => (extra || []).concat([
      [L('Damage Dealt', 'Daño infligido'), st.damage],
      [L('Max Combo', 'Combo máx.'), st.maxCombo],
      [L('Hits Landed', 'Golpes conectados'), st.hits],
      [L('Parries', 'Paradas'), st.parries],
    ]);
    let html = '';
    const kind = data.kind;
    if (kind === 'versus') {
      const wName = data.winner === 0 ? 'P1' : 'P2';
      const wChar = data.winner === 0 ? data.p1Name : data.p2Name;
      html = '<div class="res-kicker">' + L('VERSUS · MATCH COMPLETE', 'VERSUS · COMBATE TERMINADO') + '</div>' +
        '<div class="res-title">' + wName + ' ' + L('WINS!', '¡GANA!') + '</div>' +
        '<div class="res-sub"><b>' + esc(wChar) + '</b> ' + L('takes the match', 'se lleva el combate') + ' · ' + data.rounds[0] + ' – ' + data.rounds[1] + '</div>' +
        '<div class="res-chips"><span class="res-chip gold">' + wName + ': ' + esc(wChar) + '</span><span class="res-chip">' + L('BEST OF 3', 'AL MEJOR DE 3') + '</span>' +
        (data.perfect ? '<span class="res-chip red">PERFECT</span>' : '') + '</div>' +
        table2(statRows2) +
        btns([['rematch', L('REMATCH', 'REVANCHA'), 'primary-btn', true], ['quit-menu', L('MAIN MENU', 'MENÚ PRINCIPAL')]]);
    } else if (kind === 'arcadeNext') {
      html = '<div class="res-kicker">' + L('ARCADE · FIGHT ' + data.fightNo + ' OF ' + data.totalFights + ' CLEARED', 'ARCADE · COMBATE ' + data.fightNo + ' DE ' + data.totalFights + ' SUPERADO') + '</div>' +
        '<div class="res-title">' + L('YOU WIN!', '¡GANASTE!') + '</div>' +
        '<div class="res-sub">' + L('Next opponent', 'Siguiente rival') + ': <b>' + esc(data.opponent) + '</b> — ' + esc(data.oppTitle) + ' · <b>' + esc(data.stageName) + '</b>' +
        (data.isBoss ? ' · <b>FINAL BOSS</b>' : '') + '</div>' +
        '<div class="res-chips"><span class="res-chip gold">' + L('ROUNDS', 'ASALTOS') + ' ' + data.rounds[0] + '–' + data.rounds[1] + '</span><span class="res-chip">' + L('LADDER', 'ESCALERA') + ' ' + data.fightNo + '/' + data.totalFights + '</span></div>' +
        table1(statRows1(s1, [[L('Rounds Won', 'Asaltos ganados'), data.rounds[0]]])) +
        btns([['arcade-next', L('NEXT FIGHT', 'SIGUIENTE COMBATE') + ' ▶', 'primary-btn', true], ['quit-menu', L('QUIT', 'SALIR')]]);
    } else if (kind === 'arcadeClear') {
      html = '<div class="res-kicker">' + L('ARCADE · CHAMPION', 'ARCADE · CAMPEÓN') + '</div>' +
        '<div class="res-title clear">' + L('ARCADE CLEARED!', '¡ARCADE COMPLETADO!') + '</div>' +
        '<div class="res-sub"><b>' + esc(data.p1Name) + '</b> ' + L('defeated the Final Boss KUROGANE and conquered the ladder!', 'derrotó al Jefe Final KUROGANE y conquistó la escalera.') + '</div>' +
        (data.unlockedBoss ? '<div class="res-unlock">🎉 <b>KUROGANE</b> ' + L('is now unlocked as a playable fighter! Pick him in Character Select or Versus.', '¡ya está desbloqueado como luchador jugable! Elígelo en Selección de Personaje o Versus.') + '</div>' : '<div class="res-chips"><span class="res-chip gold">' + L('ARCADE CLEARS', 'VICTORIAS ARCADE') + ': ' + data.clears + '</span></div>') +
        table1(statRows1(s1, [[L('Total Clears', 'Victorias totales'), data.clears], [L('Ladder', 'Escalera'), data.totalFights + '/' + data.totalFights]])) +
        btns([['arcade-again', L('PLAY AGAIN', 'JUGAR DE NUEVO'), 'primary-btn', true], ['quit-menu', L('MAIN MENU', 'MENÚ PRINCIPAL')]]);
    } else if (kind === 'arcadeLose') {
      html = '<div class="res-kicker">' + L('ARCADE · GAME OVER', 'ARCADE · FIN DEL JUEGO') + '</div>' +
        '<div class="res-title lose">' + L('DEFEATED', 'DERROTADO') + '</div>' +
        '<div class="res-sub">' + L('Stopped by', 'Detenido por') + ' <b>' + esc(data.opponent) + '</b> ' + L('in fight', 'en el combate') + ' ' + data.fightNo + ' / ' + data.totalFights + '.</div>' +
        '<div class="res-chips"><span class="res-chip red">' + L('ROUNDS', 'ASALTOS') + ' ' + data.rounds[0] + '–' + data.rounds[1] + '</span><span class="res-chip">' + L('LADDER', 'ESCALERA') + ' ' + data.fightNo + '/' + data.totalFights + '</span></div>' +
        table1(statRows1(s1, [[L('Rounds Won', 'Asaltos ganados'), data.rounds[0]]])) +
        btns([['retry-fight', L('RETRY FIGHT', 'REINTENTAR COMBATE'), 'primary-btn', true], ['quit-menu', L('MAIN MENU', 'MENÚ PRINCIPAL')]]);
    } else if (kind === 'survivalNext') {
      html = '<div class="res-kicker">' + L('SURVIVAL · CHALLENGER DEFEATED', 'SUPERVIVENCIA · RETADOR DERROTADO') + '</div>' +
        '<div class="res-title">' + L('SURVIVED!', '¡SOBREVIVISTE!') + '</div>' +
        '<div class="res-sub">' + L('Streak', 'Racha') + ': <b>' + data.streak + '</b> · ' + L('Best', 'Mejor') + ': <b>' + data.best + '</b>' +
        (data.newBest ? ' · <b>' + L('NEW BEST!', '¡NUEVO RÉCORD!') + '</b>' : '') + '</div>' +
        '<div class="res-chips"><span class="res-chip gold">+' + data.heal + ' HP ' + L('RECOVERED', 'RECUPERADOS') + '</span><span class="res-chip">' + L('NEXT', 'SIGUIENTE') + ': ' + esc(data.nextOpp) + ' — ' + esc(data.nextTitle) + '</span></div>' +
        table1(statRows1(s1, [[L('Win Streak', 'Racha de victorias'), data.streak], [L('Best Streak', 'Mejor racha'), data.best]])) +
        btns([['survival-next', L('NEXT CHALLENGER', 'SIGUIENTE RETADOR') + ' ▶', 'primary-btn', true], ['quit-menu', L('QUIT', 'SALIR')]]);
    } else if (kind === 'survivalEnd') {
      html = '<div class="res-kicker">' + L('SURVIVAL · RUN OVER', 'SUPERVIVENCIA · FIN DE LA RONDA') + '</div>' +
        '<div class="res-title lose">' + L('GAME OVER', 'FIN DEL JUEGO') + '</div>' +
        '<div class="res-sub">' + L('You defeated', 'Derrotaste a') + ' <b>' + data.streak + '</b> ' + L('opponent(s) in a row.', 'rival(es) seguidos.') + ' ' + L('Best', 'Mejor') + ': <b>' + data.best + '</b></div>' +
        '<div class="res-chips"><span class="res-chip gold">' + L('STREAK', 'RACHA') + ' ' + data.streak + '</span><span class="res-chip">' + L('BEST', 'MEJOR') + ' ' + data.best + '</span>' +
        (data.newBest ? '<span class="res-chip red">' + L('NEW BEST!', '¡NUEVO RÉCORD!') + '</span>' : '') + '</div>' +
        table1(statRows1(s1, [[L('Best Streak', 'Mejor racha'), data.best]])) +
        btns([['survival-retry', L('TRY AGAIN', 'REINTENTAR'), 'primary-btn', true], ['quit-menu', L('MAIN MENU', 'MENÚ PRINCIPAL')]]);
    } else {
      html = '<div class="res-title">' + L('RESULTS', 'RESULTADOS') + '</div>' + btns([['quit-menu', L('MAIN MENU', 'MENÚ PRINCIPAL'), 'primary-btn', true]]);
    }
    card.innerHTML = html;
    this.showScreen('results');
    this.audio.setTrack('results');
  }

  updateResultsOnShow() { /* reserved */ }

  // ------------------------------------------------------------------ per-frame (preview animation, fps note)
  update(dt) {
    if (!this.save) return;
    if (this.currentScreen === 'select') {
      this.previewTime += dt;
      const ch = this.previewChar;
      const cv = $('select-preview');
      if (ch && cv) {
        const phase = this.previewTime % 6;
        const anim = phase > 4.4 ? 'win' : 'idle';
        try {
          drawPreview(cv, ch, anim, anim === 'win' ? phase - 4.4 : this.previewTime, { bg: true });
        } catch (err) { /* canvas may be unavailable in tests */ }
      }
    }
    if (this.currentScreen === 'settings') {
      this._fpsAcc = (this._fpsAcc || 0) + dt;
      if (this._fpsAcc > 0.3) { this._fpsAcc = 0; this._updateFpsNote(); }
    }
  }
}
