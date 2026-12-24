// Dedicated isolated launcher navigation controller.
// Supports Touch, Mouse, Keyboard, TV Remote (D-pad / OK / Back), and USB/Bluetooth Gamepads.
// Includes focus restoration (sessionStorage) and double-activation prevention.
const LAST_KEY = 'pk3-launcher-last-edition';

export class LauncherNav {
  constructor(cards, opts = {}) {
    this.cards = Array.from(cards || []);
    this.onLaunch = opts.onLaunch || (() => {});
    this.onPadChange = opts.onPadChange || (() => {});
    this.onBack = opts.onBack || (() => {});
    this.focusIndex = 0;
    this.launching = false;
    this.prevPadButtons = [];
    this.stickXLock = false;
    this.padTimer = null;
    this.lastPadCount = -1;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onPadEvent = this._onPadEvent.bind(this);
    this._onPageShow = this._onPageShow.bind(this);
    this._pollGamepads = this._pollGamepads.bind(this);
  }

  getSavedEdition() {
    try { return window.sessionStorage?.getItem(LAST_KEY) || null; } catch (e) { return null; }
  }

  saveEdition(name) {
    try { if (name) window.sessionStorage?.setItem(LAST_KEY, name); } catch (e) { /* ignore */ }
  }

  start(initialEdition) {
    const saved = this.getSavedEdition();
    const target = saved || initialEdition;
    const found = this.cards.findIndex((c) => c.dataset.edition === target);
    this.focusIndex = found >= 0 ? found : 0;

    this.cards.forEach((card, i) => {
      card.addEventListener('click', (e) => {
        e.preventDefault();
        this.activate(i);
      });
      card.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') this.setFocus(i, false);
      });
      card.addEventListener('focus', () => {
        this.focusIndex = i;
        this.cards.forEach((c, k) => c.classList.toggle('selected', k === i));
      });
    });

    window.addEventListener('keydown', this._onKeyDown, { passive: false });
    window.addEventListener('gamepadconnected', this._onPadEvent);
    window.addEventListener('gamepaddisconnected', this._onPadEvent);
    window.addEventListener('pageshow', this._onPageShow);
    this._pollGamepads();
    this.padTimer = setInterval(this._pollGamepads, 60);
    this.setFocus(this.focusIndex, true);
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('gamepadconnected', this._onPadEvent);
    window.removeEventListener('gamepaddisconnected', this._onPadEvent);
    window.removeEventListener('pageshow', this._onPageShow);
    if (this.padTimer) { clearInterval(this.padTimer); this.padTimer = null; }
  }

  _onPageShow() {
    this.launching = false;
    this.cards.forEach((c) => c.classList.remove('launching'));
    const saved = this.getSavedEdition();
    if (saved) {
      const idx = this.cards.findIndex((c) => c.dataset.edition === saved);
      if (idx >= 0) this.setFocus(idx, true);
    }
  }

  setFocus(idx, moveDomFocus = true) {
    if (!this.cards.length) return;
    this.focusIndex = (idx + this.cards.length) % this.cards.length;
    this.cards.forEach((c, i) => c.classList.toggle('selected', i === this.focusIndex));
    if (moveDomFocus) {
      try { this.cards[this.focusIndex].focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  activate(idx = this.focusIndex) {
    if (this.launching) return; // prevent accidental double activation
    const card = this.cards[idx];
    if (!card) return;
    this.launching = true;
    this.setFocus(idx, false);
    card.classList.add('launching');
    this.saveEdition(card.dataset.edition);
    this.onLaunch(card);
  }

  _onKeyDown(e) {
    if (this.launching) return;
    const k = e.key, kc = e.keyCode || 0;
    const isNext = k === 'ArrowRight' || k === 'ArrowDown' || kc === 22 || kc === 20 || kc === 39 || kc === 40 || k === 'd' || k === 'D';
    const isPrev = k === 'ArrowLeft' || k === 'ArrowUp' || kc === 21 || kc === 19 || kc === 37 || kc === 38 || k === 'a' || k === 'A';
    const isOk = k === 'Enter' || k === ' ' || kc === 23 || kc === 66 || kc === 13;
    const isBack = k === 'Escape' || k === 'GoBack' || k === 'BrowserBack' || kc === 4 || kc === 27 || kc === 461 || kc === 10009;

    if (isNext) {
      e.preventDefault();
      this.setFocus(this.focusIndex + 1, true);
    } else if (isPrev) {
      e.preventDefault();
      this.setFocus(this.focusIndex - 1, true);
    } else if (isOk) {
      e.preventDefault();
      this.activate(this.focusIndex);
    } else if (isBack) {
      e.preventDefault();
      this.onBack();
    }
  }

  _onPadEvent() {
    this._pollGamepads();
  }

  _pollGamepads() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    const pads = Array.from(navigator.getGamepads() || []).filter(Boolean);
    if (pads.length !== this.lastPadCount) {
      this.lastPadCount = pads.length;
      this.onPadChange(pads);
    }
    const pad = pads[0];
    if (!pad || this.launching) return;
    const cur = pad.buttons.map((b) => !!b?.pressed);
    const prev = this.prevPadButtons;
    this.prevPadButtons = cur;
    const pressed = (i) => cur[i] && !prev[i];

    const ax = pad.axes[0] || 0;
    const ay = pad.axes[1] || 0;
    const moveAxis = ax > 0.6 || ay > 0.6 ? 1 : (ax < -0.6 || ay < -0.6 ? -1 : 0);

    if (pressed(15) || pressed(13) || (moveAxis === 1 && !this.stickXLock)) {
      if (moveAxis === 1) this.stickXLock = true;
      this.setFocus(this.focusIndex + 1, true);
    } else if (pressed(14) || pressed(12) || (moveAxis === -1 && !this.stickXLock)) {
      if (moveAxis === -1) this.stickXLock = true;
      this.setFocus(this.focusIndex - 1, true);
    } else if (moveAxis === 0) {
      this.stickXLock = false;
    }

    if (pressed(0) || pressed(9)) this.activate(this.focusIndex);
    else if (pressed(1)) this.onBack();
  }
}
