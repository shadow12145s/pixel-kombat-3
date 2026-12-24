// PC Edition controls adapter: configurable keyboard bindings (with Space support),
// prevents accidental browser scrolling during active gameplay, plus optional Gamepad API.
import { blankInput } from '../shared/core.js';

export const PC_ACTIONS = ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special'];
const STORAGE_KEY = 'pk3-pc-controls-v1';

export const DEFAULT_P1_BINDS = {
  left: 'KeyA',
  right: 'KeyD',
  up: 'KeyW',
  down: 'KeyS',
  punch: 'KeyJ',
  kick: 'KeyK',
  block: 'KeyL',
  special: 'KeyI',
};

const P1_ALT = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  Space: 'up', KeyZ: 'punch', KeyX: 'kick', KeyC: 'block', KeyV: 'special',
};

const P2_VS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  Numpad1: 'punch', Numpad2: 'kick', Numpad3: 'block', Numpad5: 'special',
  Comma: 'punch', Period: 'kick', Slash: 'block', ShiftRight: 'special',
};

export function prettyKey(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'Space') return 'SPACE';
  return code.replace(/^Arrow/, '').toUpperCase();
}

function emptyFlags() { return blankInput(); }

export class PCControls {
  constructor(onGamepadChange) {
    this.mode = 'single';
    this.bindings = this._loadBindings();
    this.heldKeys = new Set();
    this.pending = [emptyFlags(), emptyFlags()];
    this.captureCb = null;
    this.inGameplay = false;
    this.onGamepadChange = onGamepadChange || null;
    this.connectedPads = 0;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown, { passive: false });
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onBlur);
      window.addEventListener('gamepadconnected', () => this._syncPads());
      window.addEventListener('gamepaddisconnected', () => this._syncPads());
      this._syncPads();
    }
  }

  _loadBindings() {
    try {
      const raw = window.localStorage?.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULT_P1_BINDS, ...JSON.parse(raw) };
    } catch (e) { /* ignore */ }
    return { ...DEFAULT_P1_BINDS };
  }

  saveBindings() {
    try { window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.bindings)); } catch (e) { /* ignore */ }
  }

  setBinding(action, code) {
    if (!PC_ACTIONS.includes(action)) return;
    this.bindings[action] = code;
    this.saveBindings();
  }

  resetBindings() {
    this.bindings = { ...DEFAULT_P1_BINDS };
    this.saveBindings();
  }

  captureNextKey(cb) { this.captureCb = cb; }

  _syncPads() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = Array.from(navigator.getGamepads() || []).filter(Boolean);
    this.connectedPads = pads.length;
    if (this.onGamepadChange) this.onGamepadChange(pads);
  }

  _mapKey(code) {
    const out = [];
    for (const action of PC_ACTIONS) {
      if (this.bindings[action] === code) out.push([0, action]);
    }
    if (this.mode === 'versus') {
      if (P2_VS[code]) out.push([1, P2_VS[code]]);
    } else if (P1_ALT[code]) {
      out.push([0, P1_ALT[code]]);
    }
    return out;
  }

  _onKeyDown(e) {
    if (this.captureCb) {
      e.preventDefault();
      e.stopPropagation();
      const cb = this.captureCb;
      this.captureCb = null;
      if (e.code !== 'Escape') cb(e.code);
      else cb(null);
      return;
    }
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (this.inGameplay && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    this.heldKeys.add(e.code);
    for (const [p, action] of this._mapKey(e.code)) {
      this.pending[p][action] = true;
    }
  }

  _onKeyUp(e) { this.heldKeys.delete(e.code); }

  _onBlur() {
    this.heldKeys.clear();
    this.pending = [emptyFlags(), emptyFlags()];
  }

  _applyGamepad(playerIndex, out) {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pad = Array.from(navigator.getGamepads() || []).filter(Boolean)[playerIndex];
    if (!pad) return;
    const ax = pad.axes[0] || 0;
    const ay = pad.axes[1] || 0;
    if (ax < -0.35 || pad.buttons[14]?.pressed) out.left = true;
    if (ax > 0.35 || pad.buttons[15]?.pressed) out.right = true;
    if (ay < -0.45 || pad.buttons[12]?.pressed) out.up = true;
    if (ay > 0.45 || pad.buttons[13]?.pressed) out.down = true;
    if (pad.buttons[0]?.pressed || pad.buttons[2]?.pressed) out.punch = true;
    if (pad.buttons[1]?.pressed || pad.buttons[3]?.pressed) out.kick = true;
    if (pad.buttons[4]?.pressed || pad.buttons[6]?.pressed) out.block = true;
    if (pad.buttons[5]?.pressed || pad.buttons[7]?.pressed) out.special = true;
  }

  // Required Game contract
  setMode(mode) { this.mode = mode === 'versus' ? 'versus' : 'single'; this.reset(); }
  reset() {
    this.heldKeys.clear();
    this.pending = [emptyFlags(), emptyFlags()];
  }
  snapshot(playerIndex) {
    const p = playerIndex === 1 ? 1 : 0;
    const out = blankInput();
    for (const code of this.heldKeys) {
      for (const [pl, action] of this._mapKey(code)) if (pl === p) out[action] = true;
    }
    this._applyGamepad(p, out);
    for (const action of PC_ACTIONS) {
      if (this.pending[p][action]) { out[action] = true; this.pending[p][action] = false; }
    }
    return out;
  }
}
