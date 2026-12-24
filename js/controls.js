// Keyboard + multi-touch controls with one-tick press latching for responsive fighting-game input.
import { blankInput } from './fighters.js';

export const ACTIONS = ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special'];

const P1_VS = {
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  KeyJ: 'punch', KeyK: 'kick', KeyL: 'block', KeyI: 'special',
};
const P2_VS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  Numpad1: 'punch', Numpad2: 'kick', Numpad3: 'block', Numpad5: 'special',
  Comma: 'punch', Period: 'kick', Slash: 'block', ShiftRight: 'special',
};
// In single-player mode the arrow keys and Z/X/C/V also drive player one.
const SINGLE_EXTRA = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyZ: 'punch', KeyX: 'kick', KeyC: 'block', KeyV: 'special',
  Numpad1: 'punch', Numpad2: 'kick', Numpad3: 'block', Numpad5: 'special',
};

function emptyFlags() { return { left: false, right: false, up: false, down: false, punch: false, kick: false, block: false, special: false }; }

export class Controls {
  constructor() {
    this.mode = 'single';
    this.heldKeys = new Set();
    this.pending = [emptyFlags(), emptyFlags()];
    this.virtual = [emptyFlags(), emptyFlags()];
    this.pointers = new Map();
    this.hasTouch = (typeof navigator !== 'undefined' && ((navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window)) ||
      (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches);
    this.touchUsed = false;
    this.extraHandlers = [];
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown, { passive: false });
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onBlur);
      document.addEventListener('visibilitychange', () => { if (document.hidden) this._onBlur(); });
      window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this._markTouch(); }, { passive: true });
    }
  }

  _markTouch() {
    if (!this.touchUsed) {
      this.touchUsed = true;
      if (typeof document !== 'undefined') document.body.classList.add('touch-used');
    }
  }

  bindTouch(root) {
    this.touchRoot = root;
    if (!root) return;
    root.querySelectorAll('[data-action][data-player]').forEach((btn) => {
      btn.addEventListener('pointerdown', this._onPointerDown, { passive: false });
      btn.addEventListener('pointerup', this._onPointerUp, { passive: false });
      btn.addEventListener('pointercancel', this._onPointerUp, { passive: false });
      btn.addEventListener('lostpointercapture', this._onPointerUp, { passive: false });
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  _onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    if (e.pointerType === 'touch') this._markTouch();
    const el = e.currentTarget;
    const action = el.dataset.action;
    const player = Math.max(0, Math.min(1, (parseInt(el.dataset.player, 10) || 1) - 1));
    if (!ACTIONS.includes(action)) return;
    this.pointers.set(e.pointerId, { el, action, player });
    this.virtual[player][action] = true;
    this.pending[player][action] = true;
    el.classList.add('active');
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }

  _onPointerUp(e) {
    const info = this.pointers.get(e.pointerId);
    if (!info) return;
    e.preventDefault?.();
    this.pointers.delete(e.pointerId);
    info.el.classList.remove('active');
    // only clear if no other pointer is holding the same button
    let still = false;
    for (const p of this.pointers.values()) if (p.player === info.player && p.action === info.action) still = true;
    if (!still) this.virtual[info.player][info.action] = false;
  }

  _onBlur() {
    this.heldKeys.clear();
    this.virtual = [emptyFlags(), emptyFlags()];
    this.pointers.forEach((info) => info.el.classList.remove('active'));
    this.pointers.clear();
  }

  reset() {
    this.heldKeys.clear();
    this.virtual = [emptyFlags(), emptyFlags()];
    this.pending = [emptyFlags(), emptyFlags()];
    this.pointers.forEach((info) => info.el.classList.remove('active'));
    this.pointers.clear();
  }

  setMode(mode) { this.mode = mode === 'versus' ? 'versus' : 'single'; this.reset(); }

  _onKeyDown(e) {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const code = e.code;
    // allow extra (system/pause) handlers to observe every keydown
    for (const fn of this.extraHandlers) fn(code, e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) e.preventDefault();
    if (e.repeat) return;
    this.heldKeys.add(code);
    const hits = this._mapKey(code);
    for (const [player, action] of hits) {
      if (!this.virtual[player][action]) this.pending[player][action] = true;
    }
  }

  _onKeyUp(e) { this.heldKeys.delete(e.code); }

  _mapKey(code) {
    const out = [];
    if (this.mode === 'versus') {
      if (P1_VS[code]) out.push([0, P1_VS[code]]);
      if (P2_VS[code]) out.push([1, P2_VS[code]]);
    } else {
      const a = P1_VS[code] || SINGLE_EXTRA[code];
      if (a) out.push([0, a]);
    }
    return out;
  }

  // Returns an input snapshot for the given player. Each edge stays visible for at least one tick.
  snapshot(playerIndex) {
    const p = playerIndex === 1 ? 1 : 0;
    const out = blankInput();
    for (const action of ACTIONS) out[action] = this.virtual[p][action];
    for (const code of this.heldKeys) {
      for (const [pl, action] of this._mapKey(code)) if (pl === p) out[action] = true;
    }
    for (const action of ACTIONS) {
      if (this.pending[p][action]) { out[action] = true; this.pending[p][action] = false; }
    }
    return out;
  }

  clearPlayer(playerIndex) {
    const p = playerIndex === 1 ? 1 : 0;
    this.virtual[p] = emptyFlags();
    this.pending[p] = emptyFlags();
  }

  onKey(fn) { this.extraHandlers.push(fn); return () => { this.extraHandlers = this.extraHandlers.filter((f) => f !== fn); }; }
}

export const CONTROL_HELP = {
  p1: [
    ['Move', 'A / D  or  ← / →'],
    ['Jump', 'W  or  ↑'],
    ['Crouch', 'S  or  ↓'],
    ['Punch', 'J  or  Z'],
    ['Kick', 'K  or  X'],
    ['Block / Parry', 'L  or  C'],
    ['Special', 'I  or  V'],
  ],
  p2: [
    ['Move', '← / →'],
    ['Jump / Crouch', '↑ / ↓'],
    ['Punch', 'Numpad 1  or  ,'],
    ['Kick', 'Numpad 2  or  .'],
    ['Block / Parry', 'Numpad 3  or  /'],
    ['Special', 'Numpad 5  or  R-Shift'],
  ],
};
