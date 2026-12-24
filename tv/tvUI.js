// TV Edition UI: zero-touch, zero-mouse spatial focus navigation for TV remotes & gamepads.
// Implements the exact contract expected by js/game.js.
import { CHARACTERS, getChar, STAGES, drawPreview, renderPortrait, clamp } from '../shared/core.js';
import { TV_MAP_ACTIONS, labelButton } from './tvInput.js';

const $ = (id) => document.getElementById(id);

export class TVUI {
  constructor(game, save, audio, input, mp) {
    this.game = game;
    this.save = save;
    this.audio = audio;
    this.controls = input;
    this.mp = mp;
    this.currentScreen = 'menu';
    this.navStack = [];
    this.modePreset = 'arcade';
    this.selectedArena = 'dojo';
    this.select = { purpose: 'match', mode: 'arcade', turn: 0, p1: null, p2: null, cursor: 0 };
    this.previewChar = null;
    this.previewTime = 0;
    this.focusIndex = 0;
    this.lastMenuFocusIndex = 0;
    this.lastActivateAt = 0;
    this.remoteActive = false;
    this.bannerTimer = null;
    this.toastTimer = null;

    this._buildStatic();
    this._bindClicks();
    this.showCapabilities();
    this.syncSettingsUI();
  }

  L(en, es) { return this.save.settings.language === 'es' ? es : en; }

  _buildStatic() {
    const arena = $('mode-arena');
    if (arena) {
      arena.innerHTML = STAGES.map((s) => `<button class="tv-chip" data-arena="${s.id}">${s.name}</button>`).join('');
    }
    const grid = $('select-grid');
    if (grid) {
      grid.innerHTML = '';
      CHARACTERS.forEach((c, i) => {
        const b = document.createElement('button');
        b.className = 'tv-char-card';
        b.dataset.char = c.id;
        const cv = document.createElement('canvas'); cv.width = 160; cv.height = 138;
        const sp = document.createElement('span'); sp.textContent = c.name;
        b.append(cv, sp);
        try { renderPortrait(cv, c, 'idle', i * 0.7); } catch (e) { /* */ }
        grid.appendChild(b);
      });
    }
    this._renderPadMap();
  }

  _renderPadMap() {
    const row = $('tv-map-row');
    if (!row) return;
    row.innerHTML = TV_MAP_ACTIONS.map((a) =>
      `<button class="tv-chip" data-remap="${a}">${a.toUpperCase()}: ${labelButton(this.controls.padMap[a])}</button>`).join('');
  }

  showCapabilities() {
    const warn = $('tv-compat-warn');
    if (!warn) return;
    const msgs = [];
    if (!this.controls.capabilities.gamepadAPI) {
      msgs.push('This TV browser does not expose the Gamepad API — TV remote controls remain available.');
    }
    if (!this.controls.capabilities.fullscreenAPI) {
      msgs.push('Fullscreen API unavailable on this TV browser — use TV display zoom if needed.');
    }
    warn.textContent = msgs.join(' ');
    warn.classList.toggle('hidden', !msgs.length);
    this.updatePadBadge();
  }

  updateRemoteBadge(active = this.remoteActive) {
    this.remoteActive = !!active;
    const el = $('tv-remote-badge');
    if (!el) return;
    const textEl = el.querySelector('.tv-badge-text') || el;
    textEl.textContent = this.remoteActive ? 'REMOTE: Active' : 'REMOTE: Ready';
    el.dataset.status = this.remoteActive ? 'connected' : 'ready';
  }

  updatePadBadge() {
    const el = $('tv-pad-badge');
    if (!el) return;
    const textEl = el.querySelector('.tv-badge-text') || el;
    if (!this.controls.capabilities.gamepadAPI) {
      textEl.textContent = 'GAMEPAD: Unsupported';
      el.dataset.status = 'offline';
      return;
    }
    const n = this.controls.connectedPads.length;
    textEl.textContent = n ? `GAMEPAD: ${n} Connected` : 'GAMEPAD: None';
    el.dataset.status = n ? 'connected' : 'idle';
  }

  _bindClicks() {
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest('#vs-overlay')) { this.game?.skipVS(); return; }
      const m = t.closest('#mode-grid .tv-card');
      if (m) { this.modePreset = m.dataset.mode; this._syncMode(); return; }
      const a = t.closest('[data-arena]');
      if (a) { this.selectedArena = a.dataset.arena; this._syncMode(); return; }
      const ch = t.closest('[data-char]');
      if (ch) { this._selectChar(ch.dataset.char); return; }
      const rm = t.closest('[data-remap]');
      if (rm) {
        this.controls.setRemap(rm.dataset.remap);
        this.toast('Press a button on your gamepad for ' + rm.dataset.remap.toUpperCase(), 3.2);
        return;
      }
      const act = t.closest('[data-action]');
      if (act) {
        const now = Date.now();
        if (now - this.lastActivateAt < 220) return;
        this.lastActivateAt = now;
        if (this.currentScreen === 'menu') {
          const items = this._focusables();
          const idx = items.indexOf(act);
          if (idx >= 0) this.lastMenuFocusIndex = idx;
          act.classList.add('tv-activating');
          setTimeout(() => act.classList.remove('tv-activating'), 160);
        }
        this._action(act.dataset.action, act);
      }
    });
  }

  _focusables() {
    const scr = this.currentScreen ? document.querySelector(`.tv-screen[data-screen="${this.currentScreen}"]`) : null;
    if (!scr) return [];
    return Array.from(scr.querySelectorAll('button:not([disabled]):not(.hidden), input:not(.hidden)')).filter((el) => el.offsetParent !== null);
  }

  _applyFocus(idx) {
    const items = this._focusables();
    if (!items.length) return;
    this.focusIndex = (idx + items.length) % items.length;
    document.querySelectorAll('.tv-focus').forEach((el) => el.classList.remove('tv-focus'));
    const target = items[this.focusIndex];
    target.classList.add('tv-focus');
    if (this.currentScreen === 'menu') this.lastMenuFocusIndex = this.focusIndex;
    try { target.focus({ preventScroll: true }); } catch (e) { /* */ }
    if (target.dataset.char) {
      const ci = CHARACTERS.findIndex((c) => c.id === target.dataset.char);
      if (ci >= 0) { this.select.cursor = ci; this._updatePreview(false); }
    }
  }

  handleRemoteNav(dir) {
    if (!this.remoteActive) this.updateRemoteBadge(true);
    if (this.game?.phase === 'vs') { this.game.skipVS(); return; }
    const items = this._focusables();
    if (dir === 'back') {
      if (this.currentScreen === 'pause') this.game?.togglePause(false);
      else if (this.currentScreen === 'room') { this.mp.leave(); this.back(); }
      else if (this.currentScreen && this.currentScreen !== 'menu') this.back();
      return;
    }
    if (!items.length) return;
    if (dir === 'ok') {
      const now = Date.now();
      if (now - this.lastActivateAt < 220) return;
      const cur = items[this.focusIndex] || document.activeElement;
      if (cur && typeof cur.click === 'function') cur.click();
      return;
    }
    let nextIdx = this.focusIndex;
    if (this.currentScreen === 'menu' && items.length === 8) {
      const narrow = typeof window !== 'undefined' && (window.innerWidth || 1920) <= 900;
      const cols = narrow ? 2 : 4;
      const row = Math.floor(this.focusIndex / cols);
      const col = this.focusIndex % cols;
      const rows = Math.ceil(items.length / cols);
      if (dir === 'left') nextIdx = row * cols + ((col - 1 + cols) % cols);
      else if (dir === 'right') nextIdx = row * cols + ((col + 1) % cols);
      else if (dir === 'up') nextIdx = ((row - 1 + rows) % rows) * cols + col;
      else if (dir === 'down') nextIdx = ((row + 1) % rows) * cols + col;
    } else {
      const cols = (this.currentScreen === 'mode' || this.currentScreen === 'select' || this.currentScreen === 'settings') ? 4 : 1;
      let delta = 1;
      if (dir === 'left') delta = -1;
      else if (dir === 'right') delta = 1;
      else if (dir === 'up') delta = -cols;
      else if (dir === 'down') delta = cols;
      nextIdx = this.focusIndex + delta;
    }
    this._applyFocus(nextIdx);
    this.audio.play('menuMove');
  }

  handleInputOk(el) {
    if (el && el.id === 'online-join-code') this._action('online-join-submit');
  }

  _action(action, el) {
    switch (action) {
      case 'menu-start': {
        const fav = this.save.progress.favorite || 'kaito';
        this.game.startArcade(fav === 'kurogane' && !this.save.progress.bossUnlocked ? 'kaito' : fav, this.save.settings.difficulty);
        break;
      }
      case 'menu-mode': this.modePreset = el?.dataset.mode || 'arcade'; this.go('mode'); this._syncMode(); break;
      case 'menu-select': this.openSelect('gallery', 'gallery'); break;
      case 'menu-online': $('online-join-box')?.classList.add('hidden'); this.go('online'); this.syncOnlineStatus(); break;
      case 'menu-settings': this.go('settings'); this.syncSettingsUI(); break;
      case 'goto-editions': window.location.href = '../editions/'; break;
      case 'back': this.back(); break;
      case 'mode-continue': this.openSelect(this.modePreset, 'match'); break;
      case 'select-back':
        if (this.select.purpose === 'match' && this.select.turn === 1) { this.select.turn = 0; this.select.p1 = null; this._updatePreview(false); }
        else this.back();
        break;
      case 'select-confirm': this._confirmChar(); break;
      case 'toggle-mute': this.save.setSetting('muted', !this.save.settings.muted); this.game?.applySettings(); this.syncSettingsUI(); break;
      case 'cycle-quality': {
        const opts = ['low', 'medium', 'high'];
        this.save.setSetting('quality', opts[(opts.indexOf(this.save.settings.quality) + 1) % opts.length]);
        this.game?.applySettings(); this.syncSettingsUI(); break;
      }
      case 'cycle-difficulty': {
        const opts = ['easy', 'normal', 'hard', 'expert'];
        this.save.setSetting('difficulty', opts[(opts.indexOf(this.save.settings.difficulty) + 1) % opts.length]);
        this.syncSettingsUI(); break;
      }
      case 'reset-pad': this.controls.resetPadMap(); this._renderPadMap(); this.toast('Gamepad mapping reset'); break;
      case 'fullscreen': {
        const doc = document, elDoc = doc.documentElement;
        if (!doc.fullscreenElement) (elDoc.requestFullscreen || elDoc.webkitRequestFullscreen)?.call(elDoc)?.catch?.(() => this.toast('Fullscreen unavailable'));
        else (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc)?.catch?.(() => {});
        break;
      }
      case 'online-retry': this.mp.connect(); this.syncOnlineStatus(); break;
      case 'online-create': this.mp.create(); break;
      case 'online-join-toggle': $('online-join-box')?.classList.toggle('hidden'); $('online-join-code')?.focus(); break;
      case 'online-join-submit': {
        const v = $('online-join-code')?.value.trim();
        if (!v) { this.toast('Enter a room code'); break; }
        this.mp.join(v); break;
      }
      case 'room-back': this.mp.leave(); this.back(); break;
      case 'room-char-next': {
        const pool = CHARACTERS.filter((c) => !this._isLocked(c));
        const cur = this.mp.getChars()[this.mp.getPlayerIndex()] || 'kaito';
        const next = pool[(Math.max(0, pool.findIndex((c) => c.id === cur)) + 1) % pool.length];
        this.mp.selectChar(next.id, this.selectedArena); break;
      }
      case 'room-ready': this.mp.toggleReady(); break;
      case 'room-fight': this.mp.fight(); break;
      case 'pause-resume': this.game?.togglePause(false); break;
      case 'pause-restart': this.game?.restartFight(); break;
      case 'pause-quit': this.game?.quitToMenu(); break;
      case 'rematch': this.game?.rematch(); break;
      case 'retry-fight': this.game?.restartFight(); break;
      case 'arcade-next': this.game?.nextArcade(); break;
      case 'arcade-again': this.game?.replayArcade(); break;
      case 'survival-next': this.game?.nextSurvival(); break;
      case 'survival-retry': this.game?.retrySurvival(); break;
      case 'quit-menu': this.game?.quitToMenu(); break;
      default: break;
    }
  }

  _isLocked(ch) { return ch.id === 'kurogane' && !this.save.progress.bossUnlocked; }

  _syncMode() {
    document.querySelectorAll('#mode-grid .tv-card').forEach((c) => c.classList.toggle('selected', c.dataset.mode === this.modePreset));
    document.querySelectorAll('[data-arena]').forEach((b) => b.classList.toggle('active', b.dataset.arena === this.selectedArena));
  }

  syncSettingsUI() {
    const s = this.save.settings;
    if ($('tv-mute-val')) $('tv-mute-val').textContent = s.muted ? 'MUTED' : 'SOUND ON';
    if ($('tv-qual-val')) $('tv-qual-val').textContent = s.quality.toUpperCase();
    if ($('tv-diff-val')) $('tv-diff-val').textContent = s.difficulty.toUpperCase();
  }

  syncOnlineStatus() {
    const st = this.mp.getStatus();
    const msg = this.mp.getStatusMessage();
    const netEl = $('tv-net-badge');
    if (netEl) {
      netEl.dataset.status = st;
      const textEl = netEl.querySelector('.tv-badge-text') || netEl;
      textEl.textContent = 'ONLINE: ' + msg;
    }
    if ($('online-status')) { $('online-status').dataset.status = st; $('online-status').textContent = msg; }
    if ($('room-conn-status')) { $('room-conn-status').dataset.status = st; $('room-conn-status').textContent = msg; }
    if ($('online-retry-btn')) $('online-retry-btn').classList.toggle('hidden', st === 'connected' || st === 'connecting');
  }

  openSelect(mode, purpose) {
    this.select = { purpose, mode, turn: 0, p1: null, p2: null, cursor: 0 };
    this.go('select');
    this._updatePreview(true);
  }

  _selectChar(id) {
    const idx = CHARACTERS.findIndex((c) => c.id === id);
    if (idx < 0) return;
    if (this._isLocked(CHARACTERS[idx])) { this.toast('Defeat KUROGANE in Arcade to unlock!'); return; }
    this.select.cursor = idx;
    this._updatePreview(false);
    this._confirmChar();
  }

  _confirmChar() {
    const ch = CHARACTERS[this.select.cursor];
    if (this._isLocked(ch)) { this.toast('KUROGANE is locked!'); return; }
    if (this.select.purpose === 'gallery') {
      this.save.setProgress('favorite', ch.id);
      this.toast(ch.name + ' saved as favorite!');
      this.back(); return;
    }
    if (this.select.turn === 0) {
      this.select.p1 = ch.id;
      if (this.select.mode === 'versus') { this.select.turn = 1; this._updatePreview(false); return; }
    } else {
      this.select.p2 = ch.id;
    }
    const { mode, p1, p2 } = this.select;
    if (mode === 'versus') this.game.startVersus(p1, p2, this.selectedArena);
    else if (mode === 'practice') this.game.startPractice(p1, this.selectedArena);
    else if (mode === 'survival') this.game.startSurvival(p1);
    else this.game.startArcade(p1, this.save.settings.difficulty);
  }

  _updatePreview(force) {
    const ch = CHARACTERS[clamp(this.select.cursor, 0, CHARACTERS.length - 1)];
    if ($('sel-name')) $('sel-name').textContent = ch.name;
    if ($('sel-title')) $('sel-title').textContent = ch.title;
    if ($('select-turn')) { $('select-turn').textContent = this.select.turn === 1 ? 'P2' : 'P1'; $('select-turn').classList.toggle('p2', this.select.turn === 1); }
    document.querySelectorAll('#select-grid .tv-char-card').forEach((card, i) => card.classList.toggle('locked', this._isLocked(CHARACTERS[i])));
    if (force || this.previewChar !== ch) { this.previewChar = ch; this.previewTime = 0; }
  }

  // ---- Required Game UI Contract ----
  showScreen(name) {
    document.querySelectorAll('.tv-screen[data-screen]').forEach((s) => s.classList.toggle('active', s.dataset.screen === name));
    this.currentScreen = name || null;
    if (this.controls) this.controls.inGameplay = !name;
    if (name === 'menu') { this.audio.setTrack('menu'); this.syncOnlineStatus(); this.updatePadBadge(); this.updateRemoteBadge(); }
    if (name === 'online' || name === 'room') this.syncOnlineStatus();
    if (name) {
      const targetIdx = name === 'menu' ? this.lastMenuFocusIndex : 0;
      setTimeout(() => this._applyFocus(targetIdx), 20);
    }
  }
  go(name) {
    if (this.currentScreen && this.currentScreen !== name) this.navStack.push(this.currentScreen);
    this.showScreen(name);
  }
  back() {
    const prev = this.navStack.pop() || 'menu';
    this.showScreen(prev);
    this.audio.play('menuBack');
  }
  refreshProgress() {}
  setInFight(flag) {
    if (this.game) this.game.inFight = !!flag;
    if (this.controls) this.controls.inGameplay = !!flag;
    this.setHudVisible(!!flag);
    if (!flag) { this.hideBanner(); this.hideVS(); }
  }
  setHudVisible(flag) { $('tv-hud')?.classList.toggle('hidden', !flag); }
  updateHud() {
    const g = this.game;
    if (!g || !g.fighters || g.fighters.length < 2) return;
    const [a, b] = g.fighters;
    $('p1-name').textContent = a.char.name;
    $('p2-name').textContent = b.char.name;
    $('p2-tag').textContent = g.mode === 'versus' ? 'P2' : 'CPU';
    $('p1-health').style.width = clamp(a.health / a.maxHealth, 0, 1) * 100 + '%';
    $('p2-health').style.width = clamp(b.health / b.maxHealth, 0, 1) * 100 + '%';
    $('p1-meter').style.width = clamp(a.meter / a.maxMeter, 0, 1) * 100 + '%';
    $('p2-meter').style.width = clamp(b.meter / b.maxMeter, 0, 1) * 100 + '%';
    $('round-label').textContent = g.mode === 'practice' ? 'TRAINING' : 'ROUND ' + g.round;
    $('timer').textContent = g.mode === 'practice' ? '∞' : String(Math.max(0, Math.ceil(g.timer)));
    $('mode-label').textContent = g.mode.toUpperCase();
    for (let i = 0; i < 2; i++) {
      const pips = $('p' + (i + 1) + '-pips');
      if (pips) Array.from(pips.children).forEach((el, k) => el.classList.toggle('won', k < (g.roundsWon?.[i] || 0)));
      const cb = $('combo-p' + (i + 1));
      const h = g.fighters[i].comboHits || 0;
      if (cb) { cb.classList.toggle('show', h >= 2); if (h >= 2) cb.textContent = h + ' HIT'; }
    }
  }
  _updatePracticeLabels() {}
  showBanner(text, cls, dur = 1.2) {
    const b = $('banner'); if (!b) return;
    clearTimeout(this.bannerTimer); b.textContent = text; b.classList.add('show');
    if (dur > 0) this.bannerTimer = setTimeout(() => this.hideBanner(), dur * 1000);
  }
  hideBanner() { clearTimeout(this.bannerTimer); $('banner')?.classList.remove('show'); }
  toast(msg, dur = 2.4) {
    const el = $('toast'); if (!el) return;
    clearTimeout(this.toastTimer); el.textContent = msg; el.classList.add('show');
    this.toastTimer = setTimeout(() => el.classList.remove('show'), dur * 1000);
  }
  showVS(data) {
    $('vs-p1-name').textContent = data.p1.name; $('vs-p2-name').textContent = data.p2.name;
    $('vs-p1-tag').textContent = data.p1Tag || 'P1'; $('vs-p2-tag').textContent = data.p2Tag || 'CPU';
    $('vs-stage').textContent = data.stage.name; $('vs-round').textContent = 'ROUND ' + (data.round || 1);
    try { renderPortrait($('vs-p1'), data.p1, 'idle', 0.5); renderPortrait($('vs-p2'), data.p2, 'idle', 1.4); } catch (e) { /* */ }
    $('vs-overlay')?.classList.remove('hidden');
  }
  hideVS() { $('vs-overlay')?.classList.add('hidden'); }
  showResults(data) {
    const card = $('results-card'); if (!card) return;
    const btns = [];
    let title = 'RESULTS';
    if (data.kind === 'versus') { title = (data.winner === 0 ? 'P1' : 'P2') + ' WINS!'; btns.push(['rematch', 'REMATCH', 'primary'], ['quit-menu', 'MENU', '']); }
    else if (data.kind === 'arcadeNext') { title = 'YOU WIN!'; btns.push(['arcade-next', 'NEXT FIGHT', 'primary'], ['quit-menu', 'QUIT', '']); }
    else if (data.kind === 'arcadeClear') { title = 'ARCADE CLEARED!'; btns.push(['arcade-again', 'PLAY AGAIN', 'primary'], ['quit-menu', 'MENU', '']); }
    else if (data.kind === 'arcadeLose') { title = 'DEFEATED'; btns.push(['retry-fight', 'RETRY', 'primary'], ['quit-menu', 'MENU', '']); }
    else if (data.kind === 'survivalNext') { title = 'SURVIVED!'; btns.push(['survival-next', 'NEXT', 'primary'], ['quit-menu', 'QUIT', '']); }
    else { title = 'GAME OVER'; btns.push(['survival-retry', 'TRY AGAIN', 'primary'], ['quit-menu', 'MENU', '']); }
    card.innerHTML = `<h2>${title}</h2><p class="tv-lead">${data.p1Name || ''}${data.p2Name ? ' vs ' + data.p2Name : ''}</p>
      <div class="tv-btn-pair">${btns.map(([a, l, c]) => `<button class="tv-btn ${c}" data-action="${a}">${l}</button>`).join('')}</div>`;
    this.showScreen('results');
  }
  update(dt) {
    if (this.currentScreen === 'select' && this.previewChar && $('select-preview')) {
      this.previewTime += dt;
      try { drawPreview($('select-preview'), this.previewChar, 'idle', this.previewTime, { bg: true }); } catch (e) { /* */ }
    }
  }
}
