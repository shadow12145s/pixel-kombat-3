// PC Edition UI implementing the exact contract expected by js/game.js
// while keeping all desktop menus, keybind editor, and styling 100% isolated.
import { CHARACTERS, getChar, STAGES, drawPreview, renderPortrait, DIFFICULTY_NOTES, clamp } from '../shared/core.js';
import { PC_ACTIONS, prettyKey } from './pcControls.js';

const $ = (id) => document.getElementById(id);

export class PCUI {
  constructor(game, save, audio, controls, mp) {
    this.game = game;
    this.save = save;
    this.audio = audio;
    this.controls = controls;
    this.mp = mp;
    this.currentScreen = 'menu';
    this.navStack = [];
    this.modePreset = 'arcade';
    this.selectedArena = 'dojo';
    this.select = { purpose: 'match', mode: 'arcade', turn: 0, p1: null, p2: null, cursor: 0 };
    this.previewChar = null;
    this.previewTime = 0;
    this.bannerTimer = null;
    this.toastTimer = null;
    this._bind();
    this._buildStatic();
    this.syncSettingsUI();
    this.refreshProgress();
    this.updateModeUI();
  }

  L(en, es) { return this.save.settings.language === 'es' ? es : en; }

  _bind() {
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      if (t.closest('#vs-overlay')) { this.game?.skipVS(); return; }
      const mCard = t.closest('#mode-grid .mode-card');
      if (mCard) { this.modePreset = mCard.dataset.mode; this.updateModeUI(); this.audio.play('menuMove'); return; }
      const aBtn = t.closest('[data-arena]');
      if (aBtn) { this.selectedArena = aBtn.dataset.arena; this.updateModeUI(); this.audio.play('menuMove'); return; }
      const cCard = t.closest('#select-grid .char-card');
      if (cCard) { this._selectClick(cCard.dataset.char); return; }
      const seg = t.closest('[data-setting]');
      if (seg) { this._setSetting(seg.dataset.setting, seg.dataset.value); return; }
      const kb = t.closest('[data-bind-action]');
      if (kb) { this._startRebind(kb.dataset.bindAction, kb); return; }
      const act = t.closest('[data-action]');
      if (act) this._action(act.dataset.action, act);
    });

    $('set-music')?.addEventListener('input', (e) => {
      const v = clamp(parseInt(e.target.value, 10) || 0, 0, 100);
      this.save.setSetting('music', v / 100);
      $('set-music-val').textContent = String(v);
      this.game?.applySettings();
    });
    $('set-sfx')?.addEventListener('input', (e) => {
      const v = clamp(parseInt(e.target.value, 10) || 0, 0, 100);
      this.save.setSetting('sfx', v / 100);
      $('set-sfx-val').textContent = String(v);
      this.game?.applySettings();
      this.audio.play('hit', { vol: 0.5 });
    });

    window.addEventListener('keydown', (e) => {
      if (this.controls.captureCb) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.code === 'Enter' && e.target.id === 'online-join-code') { e.preventDefault(); this._action('online-join-submit'); }
        return;
      }
      if (this.game?.phase === 'vs') { if (e.code !== 'Escape') this.game.skipVS(); return; }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.currentScreen === 'pause') { e.preventDefault(); this.game.togglePause(false); return; }
        if (this.game?.inFight && !this.game.paused && this.game.phase !== 'matchEnd') { e.preventDefault(); this.game.togglePause(true); return; }
        if (e.code === 'Escape' && this.currentScreen && this.currentScreen !== 'menu') { this.back(); return; }
      }
      if (this.currentScreen === 'select') {
        const n = CHARACTERS.length;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') { e.preventDefault(); this._moveCursor(1); }
        else if (e.code === 'ArrowLeft' || e.code === 'KeyA') { e.preventDefault(); this._moveCursor(-1); }
        else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); this._moveCursor(4); }
        else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); this._moveCursor(-4); }
        else if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyJ') { e.preventDefault(); this._selectConfirm(); }
        else if (e.code === 'KeyR') { e.preventDefault(); this._selectRandom(); }
        if (this.select.cursor >= n) this.select.cursor = 0;
      } else if (this.currentScreen === 'menu' && e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
        this._action('menu-start');
      } else if (e.code === 'KeyR' && this.game?.mode === 'practice' && this.game.inFight && !this.game.paused) {
        this.game.practiceReset();
      }
    });
  }

  _buildStatic() {
    const grid = $('select-grid');
    if (grid) {
      grid.innerHTML = '';
      CHARACTERS.forEach((c, i) => {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'char-card'; btn.dataset.char = c.id;
        const cv = document.createElement('canvas'); cv.width = 160; cv.height = 138;
        const span = document.createElement('span'); span.textContent = c.name;
        btn.append(cv, span);
        try { renderPortrait(cv, c, 'idle', i * 0.7); } catch (e) { /* */ }
        grid.appendChild(btn);
      });
    }
    const arena = $('mode-arena');
    if (arena) {
      arena.innerHTML = STAGES.map((s) => `<button type="button" class="seg-btn" data-arena="${s.id}">${s.name}</button>`).join('');
    }
    const diff = $('mode-diff');
    if (diff) {
      diff.innerHTML = ['easy', 'normal', 'hard', 'expert'].map((d) => `<button type="button" class="seg-btn" data-setting="difficulty" data-value="${d}">${d.toUpperCase()}</button>`).join('');
    }
    const q = $('set-quality');
    if (q) q.innerHTML = ['low', 'medium', 'high'].map((v) => `<button type="button" class="seg-btn" data-setting="quality" data-value="${v}">${v.toUpperCase()}</button>`).join('');
    const lang = $('set-lang');
    if (lang) lang.innerHTML = `<button type="button" class="seg-btn" data-setting="language" data-value="en">EN</button><button type="button" class="seg-btn" data-setting="language" data-value="es">ES</button>`;
    this._renderKeybinds();
  }

  _renderKeybinds() {
    const list = $('keybind-list');
    if (!list) return;
    list.innerHTML = PC_ACTIONS.map((a) =>
      `<div class="kb-row"><span>${a.toUpperCase()}</span><button type="button" class="kb-btn" data-bind-action="${a}">${prettyKey(this.controls.bindings[a])}</button></div>`
    ).join('');
  }

  _startRebind(action, btn) {
    document.querySelectorAll('.kb-btn.listening').forEach((b) => b.classList.remove('listening'));
    btn.classList.add('listening');
    btn.textContent = 'PRESS KEY…';
    this.controls.captureNextKey((code) => {
      if (code) {
        this.controls.setBinding(action, code);
        this.toast(`${action.toUpperCase()} bound to ${prettyKey(code)}`);
      }
      this._renderKeybinds();
    });
  }

  _action(action, el) {
    switch (action) {
      case 'menu-start': {
        const fav = this.save.progress.favorite || 'kaito';
        this.game.startArcade(fav === 'kurogane' && !this.save.progress.bossUnlocked ? 'kaito' : fav, this.save.settings.difficulty);
        break;
      }
      case 'menu-mode': {
        this.modePreset = (el && el.dataset.mode) || 'arcade';
        this.go('mode'); this.updateModeUI();
        break;
      }
      case 'menu-online': $('online-join-box')?.classList.add('hidden'); this.go('online'); this.syncOnlineStatus(); break;
      case 'menu-select': this.openSelect('gallery', 'gallery'); break;
      case 'menu-settings': this.go('settings'); this.syncSettingsUI(); break;
      case 'back': this.back(); break;
      case 'mode-continue': this.openSelect(this.modePreset, 'match'); break;
      case 'select-back':
        if (this.select.purpose === 'match' && this.select.turn === 1) { this.select.turn = 0; this.select.p1 = null; this._updateSelectInfo(false); }
        else this.back();
        break;
      case 'select-random': this._selectRandom(); break;
      case 'select-confirm': this._selectConfirm(); break;
      case 'toggle-mute':
        this.save.setSetting('muted', !this.save.settings.muted);
        this.syncSettingsUI(); this.game?.applySettings();
        break;
      case 'reset-keys': this.controls.resetBindings(); this._renderKeybinds(); this.toast('PC key bindings reset to defaults'); break;
      case 'fullscreen': this.toggleFullscreen(); break;
      case 'pause': if (this.game?.canPause()) this.game.togglePause(true); break;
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
      case 'practice-reset': this.game?.practiceReset(); break;
      case 'dummy-cycle': this.game?.cycleDummy(); break;
      case 'online-retry': this.mp.connect(); this.syncOnlineStatus(); break;
      case 'online-create': this.mp.create(); break;
      case 'online-join-toggle': $('online-join-box')?.classList.toggle('hidden'); $('online-join-code')?.focus(); break;
      case 'online-join-submit': {
        const val = $('online-join-code')?.value.trim();
        if (!val) { this.toast('Enter a room code or invite link'); break; }
        this.mp.join(val);
        break;
      }
      case 'room-back': this.mp.leave(); this.back(); break;
      case 'room-copy': {
        const c = this.mp.getCode();
        if (c) navigator.clipboard?.writeText(c).then(() => this.toast('Copied code: ' + c)).catch(() => this.toast(c));
        break;
      }
      case 'room-share': {
        const u = this.mp.getShareUrl();
        if (u) navigator.clipboard?.writeText(u).then(() => this.toast('Invite link copied!')).catch(() => this.toast(u));
        break;
      }
      case 'room-char-prev': this._cycleRoomChar(-1); break;
      case 'room-char-next': this._cycleRoomChar(1); break;
      case 'room-ready': this.mp.toggleReady(); break;
      case 'room-fight': this.mp.fight(); break;
      default: break;
    }
  }

  _cycleRoomChar(delta) {
    const pool = CHARACTERS.filter((c) => !this._isLocked(c));
    const idx = this.mp.getPlayerIndex();
    const cur = this.mp.getChars()[idx] || 'kaito';
    let pos = Math.max(0, pool.findIndex((c) => c.id === cur));
    pos = (pos + delta + pool.length) % pool.length;
    this.mp.selectChar(pool[pos].id, this.selectedArena);
  }

  _isLocked(ch) { return ch.id === 'kurogane' && !this.save.progress.bossUnlocked; }

  showScreen(name) {
    document.querySelectorAll('.screen[data-screen]').forEach((s) => s.classList.toggle('active', s.dataset.screen === name));
    this.currentScreen = name || null;
    if (name === 'menu') { this.audio.setTrack('menu'); this.refreshProgress(); }
    if (name === 'select') this._updateSelectInfo(true);
    if (name === 'online' || name === 'room') this.syncOnlineStatus();
    if (this.controls) this.controls.inGameplay = !name;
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

  openSelect(mode, purpose) {
    const fav = this.save.progress.favorite || 'kaito';
    this.select = { purpose, mode, turn: 0, p1: null, p2: null, cursor: Math.max(0, CHARACTERS.findIndex((c) => c.id === fav)) };
    this.go('select');
  }

  _moveCursor(d) {
    const n = CHARACTERS.length;
    let cur = (this.select.cursor + d + n) % n;
    for (let g = 0; g < n && this._isLocked(CHARACTERS[cur]); g++) cur = (cur + (d >= 0 ? 1 : -1) + n) % n;
    this.select.cursor = cur;
    this._updateSelectInfo(false);
    this.audio.play('menuMove');
  }

  _selectClick(id) {
    const idx = CHARACTERS.findIndex((c) => c.id === id);
    if (idx < 0) return;
    if (this._isLocked(CHARACTERS[idx])) { this.toast('Defeat KUROGANE in Arcade to unlock him!'); return; }
    this.select.cursor = idx;
    this._updateSelectInfo(false);
    this.audio.play('menuMove');
  }

  _selectRandom() {
    const pool = CHARACTERS.map((c, i) => i).filter((i) => !this._isLocked(CHARACTERS[i]));
    this.select.cursor = pool[Math.floor(Math.random() * pool.length)];
    this._updateSelectInfo(false);
  }

  _selectConfirm() {
    const ch = CHARACTERS[this.select.cursor];
    if (this._isLocked(ch)) { this.toast('KUROGANE is locked!'); return; }
    if (this.select.purpose === 'gallery') {
      this.save.setProgress('favorite', ch.id);
      this.toast(ch.name + ' set as favorite!');
      this.refreshProgress(); this.back(); return;
    }
    if (this.select.turn === 0) {
      this.select.p1 = ch.id;
      if (this.select.mode === 'versus') {
        this.select.turn = 1;
        this.select.cursor = (this.select.cursor + 1) % CHARACTERS.length;
        this._updateSelectInfo(false); return;
      }
    } else {
      this.select.p2 = ch.id;
    }
    const { mode, p1, p2 } = this.select;
    if (mode === 'versus') this.game.startVersus(p1, p2, this.selectedArena);
    else if (mode === 'practice') this.game.startPractice(p1, this.selectedArena);
    else if (mode === 'survival') this.game.startSurvival(p1);
    else this.game.startArcade(p1, this.save.settings.difficulty);
  }

  _updateSelectInfo(force) {
    const ch = CHARACTERS[clamp(this.select.cursor, 0, CHARACTERS.length - 1)];
    $('sel-name').textContent = ch.name;
    $('sel-title').textContent = ch.title;
    $('sel-desc').textContent = ch.desc;
    $('sel-special').innerHTML = `<b>${ch.special.name}</b> — ${ch.special.desc}`;
    $('sel-stats').innerHTML = ['power', 'speed', 'defense', 'reach'].map((k) =>
      `<div class="stat-row">${k.toUpperCase()} ${ch.stats[k]}<i style="width:${ch.stats[k] * 10}%"></i></div>`).join('');
    const turn = $('select-turn');
    if (turn) { turn.textContent = this.select.turn === 1 ? 'P2' : 'P1'; turn.classList.toggle('p2', this.select.turn === 1); }
    document.querySelectorAll('#select-grid .char-card').forEach((card, i) => {
      const c = CHARACTERS[i];
      card.classList.toggle('cursor', i === this.select.cursor);
      card.classList.toggle('p1pick', this.select.p1 === c.id);
      card.classList.toggle('p2pick', this.select.p2 === c.id);
      card.classList.toggle('locked', this._isLocked(c));
    });
    if (force || this.previewChar !== ch) { this.previewChar = ch; this.previewTime = 0; }
  }

  updateModeUI() {
    document.querySelectorAll('#mode-grid .mode-card').forEach((c) => c.classList.toggle('selected', c.dataset.mode === this.modePreset));
    document.querySelectorAll('[data-arena]').forEach((b) => b.classList.toggle('active', b.dataset.arena === this.selectedArena));
    const note = DIFFICULTY_NOTES[this.modePreset];
    if ($('mode-detail') && note) $('mode-detail').innerHTML = this.L(note.en, note.es);
  }

  _setSetting(k, v) {
    this.save.setSetting(k, v);
    this.syncSettingsUI();
    this.updateModeUI();
    this.game?.applySettings();
  }

  syncSettingsUI() {
    const s = this.save.settings;
    if ($('set-music')) { $('set-music').value = String(Math.round(s.music * 100)); $('set-music-val').textContent = String(Math.round(s.music * 100)); }
    if ($('set-sfx')) { $('set-sfx').value = String(Math.round(s.sfx * 100)); $('set-sfx-val').textContent = String(Math.round(s.sfx * 100)); }
    if ($('set-mute')) $('set-mute').textContent = s.muted ? 'ON' : 'OFF';
    document.querySelectorAll('[data-setting]').forEach((b) => b.classList.toggle('active', String(s[b.dataset.setting]) === b.dataset.value));
  }

  syncOnlineStatus() {
    const st = this.mp.getStatus();
    const msg = this.mp.getStatusMessage();
    if ($('menu-net-status')) $('menu-net-status').textContent = st === 'connected' ? 'Connected' : st === 'connecting' || st === 'reconnecting' ? 'Connecting…' : 'Disconnected';
    if ($('online-status')) { $('online-status').dataset.status = st; $('online-status').textContent = msg; }
    if ($('room-conn-status')) { $('room-conn-status').dataset.status = st; $('room-conn-status').textContent = msg; }
    if ($('online-retry-btn')) $('online-retry-btn').classList.toggle('hidden', st === 'connected' || st === 'connecting');
  }

  refreshProgress() {
    const p = this.save.progress;
    if ($('pc-clears')) $('pc-clears').textContent = String(p.arcadeClears || 0);
    if ($('pc-survival')) $('pc-survival').textContent = String(p.bestSurvival || 0);
    if ($('pc-fav')) $('pc-fav').textContent = getChar(p.favorite || 'kaito').name;
    if ($('pc-boss')) $('pc-boss').textContent = p.bossUnlocked ? 'KUROGANE' : 'LOCKED';
  }

  toggleFullscreen() {
    const doc = document, el = doc.documentElement;
    if (!doc.fullscreenElement) (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => this.toast('Fullscreen unavailable'));
    else (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc)?.catch?.(() => {});
  }

  // ---- Required Game UI Contract ----
  setInFight(flag) {
    if (this.game) this.game.inFight = !!flag;
    if (this.controls) this.controls.inGameplay = !!flag;
    this.setHudVisible(!!flag);
    if (!flag) { this.hideBanner(); this.hideVS(); }
  }
  setHudVisible(flag) { $('pc-hud')?.classList.toggle('hidden', !flag); }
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
    $('practice-panel')?.classList.toggle('hidden', g.mode !== 'practice' || !g.inFight || g.paused);
    if (g.mode === 'practice') { $('pp-combo').textContent = String(a.comboHits || 0); $('pp-dmg').textContent = String(a.comboDamage || 0); }
  }
  _updatePracticeLabels() {
    if ($('pp-dummy') && this.game?.practice) $('pp-dummy').textContent = 'DUMMY: ' + this.game.practice.dummy.toUpperCase();
  }
  showBanner(text, cls, dur = 1.2) {
    const b = $('banner'); if (!b) return;
    clearTimeout(this.bannerTimer); b.textContent = text; b.classList.add('show');
    if (dur > 0) this.bannerTimer = setTimeout(() => this.hideBanner(), dur * 1000);
  }
  hideBanner() { clearTimeout(this.bannerTimer); $('banner')?.classList.remove('show'); }
  toast(msg, dur = 2.2) {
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
    card.innerHTML = `<h2>${title}</h2><p class="lead">${data.p1Name || ''}${data.p2Name ? ' vs ' + data.p2Name : ''}</p>
      <div class="online-btns">${btns.map(([a, l, c]) => `<button class="btn ${c}" data-action="${a}">${l}</button>`).join('')}</div>`;
    this.showScreen('results');
  }

  update(dt) {
    if (this.currentScreen === 'select' && this.previewChar && $('select-preview')) {
      this.previewTime += dt;
      try { drawPreview($('select-preview'), this.previewChar, 'idle', this.previewTime, { bg: true }); } catch (e) { /* */ }
    }
    if (this.currentScreen === 'settings' && $('set-fps')) $('set-fps').textContent = String(this.game?.fps || 60);
    if (this.currentScreen === 'menu' && $('menu-pad-status')) {
      $('menu-pad-status').textContent = this.controls.connectedPads ? `${this.controls.connectedPads} Connected` : 'None';
    }
  }
}
