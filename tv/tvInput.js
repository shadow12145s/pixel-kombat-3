// TV Edition input adapter: Android TV / Smart TV remote navigation + USB/Bluetooth Gamepad API
// with analog sticks, D-pad, configurable button mapping, hotplug events, and capability detection.
import { blankInput } from '../shared/core.js';

const STORAGE_KEY = 'pk3-tv-controls-v1';
export const TV_MAP_ACTIONS = ['punch', 'kick', 'block', 'special'];
export const DEFAULT_PAD_MAP = { punch: 0, kick: 1, block: 4, special: 5 };

const BUTTON_NAMES = {
  0: 'A / Cross', 1: 'B / Circle', 2: 'X / Square', 3: 'Y / Triangle',
  4: 'LB / L1', 5: 'RB / R1', 6: 'LT / L2', 7: 'RT / R2',
  8: 'Select', 9: 'Start', 10: 'L3', 11: 'R3',
};

export function labelButton(idx) { return BUTTON_NAMES[idx] || ('BTN ' + idx); }

export class TVInput {
  constructor(onEvent) {
    this.mode = 'single';
    this.onEvent = onEvent || null;
    this.padMap = this._loadPadMap();
    this.heldKeys = new Set();
    this.pending = [blankInput(), blankInput()];
    this.prevPadButtons = [[], []];
    this.inGameplay = false;
    this.remapAction = null;
    this.capabilities = {
      gamepadAPI: typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function',
      fullscreenAPI: typeof document !== 'undefined' && !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen),
    };
    this.connectedPads = [];

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown, { passive: false });
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._onBlur);
      window.addEventListener('gamepadconnected', () => this._refreshPads(true));
      window.addEventListener('gamepaddisconnected', () => this._refreshPads(true));
      this._refreshPads(false);
    }
  }

  _loadPadMap() {
    try {
      const raw = window.localStorage?.getItem(STORAGE_KEY);
      if (raw) return { ...DEFAULT_PAD_MAP, ...JSON.parse(raw) };
    } catch (e) { /* ignore */ }
    return { ...DEFAULT_PAD_MAP };
  }

  savePadMap() {
    try { window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.padMap)); } catch (e) { /* ignore */ }
  }

  resetPadMap() {
    this.padMap = { ...DEFAULT_PAD_MAP };
    this.savePadMap();
  }

  setRemap(action) { this.remapAction = action; }

  _refreshPads(notify) {
    if (!this.capabilities.gamepadAPI) { this.connectedPads = []; return; }
    this.connectedPads = Array.from(navigator.getGamepads() || []).filter(Boolean);
    if (notify && this.onEvent) this.onEvent('pads', this.connectedPads);
  }

  _mapRemoteKey(e) {
    const k = e.key, kc = e.keyCode || 0;
    if (k === 'ArrowLeft' || kc === 21 || kc === 37) return 'left';
    if (k === 'ArrowRight' || kc === 22 || kc === 39) return 'right';
    if (k === 'ArrowUp' || kc === 19 || kc === 38) return 'up';
    if (k === 'ArrowDown' || kc === 20 || kc === 40) return 'down';
    if (k === 'Enter' || kc === 23 || kc === 66 || kc === 13) return 'ok';
    if (k === 'Escape' || k === 'Backspace' || k === 'GoBack' || k === 'BrowserBack' || kc === 4 || kc === 27 || kc === 461 || kc === 10009) return 'back';
    if (e.code === 'KeyJ' || e.code === 'KeyZ') return 'punch';
    if (e.code === 'KeyK' || e.code === 'KeyX') return 'kick';
    if (e.code === 'KeyL' || e.code === 'KeyC') return 'block';
    if (e.code === 'KeyI' || e.code === 'KeyV') return 'special';
    return null;
  }

  _onKeyDown(e) {
    const tag = (e.target && e.target.tagName) || '';
    const mapped = this._mapRemoteKey(e);
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (mapped === 'ok' && this.onEvent) this.onEvent('input-ok', e.target);
      else if (mapped === 'back') e.target.blur();
      return;
    }
    if (['left', 'right', 'up', 'down', 'ok', 'back'].includes(mapped)) e.preventDefault();

    if (!this.inGameplay && !e.repeat && mapped && this.onEvent) {
      if (['left', 'right', 'up', 'down', 'ok', 'back'].includes(mapped)) {
        this.onEvent('nav', mapped);
        return;
      }
    }

    if (this.inGameplay && mapped === 'back' && !e.repeat && this.onEvent) {
      this.onEvent('pause');
      return;
    }

    if (e.repeat) return;
    if (mapped) {
      this.heldKeys.add(mapped);
      const action = mapped === 'ok' ? 'punch' : mapped;
      if (action in this.pending[0]) this.pending[0][action] = true;
    }
  }

  _onKeyUp(e) {
    const mapped = this._mapRemoteKey(e);
    if (mapped) this.heldKeys.delete(mapped);
  }

  _onBlur() {
    this.heldKeys.clear();
    this.pending = [blankInput(), blankInput()];
  }

  pollGamepadNav() {
    if (!this.capabilities.gamepadAPI) return;
    const pads = Array.from(navigator.getGamepads() || []).filter(Boolean);
    if (pads.length !== this.connectedPads.length) {
      this.connectedPads = pads;
      if (this.onEvent) this.onEvent('pads', pads);
    }
    const pad = pads[0];
    if (!pad) return;
    const prev = this.prevPadButtons[0] || [];
    const cur = pad.buttons.map((b) => !!b?.pressed);
    this.prevPadButtons[0] = cur;

    if (this.remapAction) {
      const idx = cur.findIndex((pressed, i) => pressed && !prev[i] && i < 12);
      if (idx >= 0) {
        const act = this.remapAction;
        this.remapAction = null;
        this.padMap[act] = idx;
        this.savePadMap();
        if (this.onEvent) this.onEvent('remapped', { action: act, button: idx });
      }
      return;
    }

    const pressed = (i) => cur[i] && !prev[i];
    if (this.inGameplay) {
      if (pressed(9) && this.onEvent) this.onEvent('pause'); // Start
      return;
    }
    if (!this.onEvent) return;
    if (pressed(12) || (pad.axes[1] < -0.6 && !this._navStickY)) { this._navStickY = true; this.onEvent('nav', 'up'); }
    else if (pressed(13) || (pad.axes[1] > 0.6 && !this._navStickY)) { this._navStickY = true; this.onEvent('nav', 'down'); }
    else if (Math.abs(pad.axes[1] || 0) < 0.3) this._navStickY = false;

    if (pressed(14) || (pad.axes[0] < -0.6 && !this._navStickX)) { this._navStickX = true; this.onEvent('nav', 'left'); }
    else if (pressed(15) || (pad.axes[0] > 0.6 && !this._navStickX)) { this._navStickX = true; this.onEvent('nav', 'right'); }
    else if (Math.abs(pad.axes[0] || 0) < 0.3) this._navStickX = false;

    if (pressed(0) || pressed(9)) this.onEvent('nav', 'ok');
    if (pressed(1)) this.onEvent('nav', 'back');
  }

  _readPad(playerIndex, out) {
    if (!this.capabilities.gamepadAPI) return;
    const pad = Array.from(navigator.getGamepads() || []).filter(Boolean)[playerIndex];
    if (!pad) return;
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    if (ax < -0.35 || pad.buttons[14]?.pressed) out.left = true;
    if (ax > 0.35 || pad.buttons[15]?.pressed) out.right = true;
    if (ay < -0.45 || pad.buttons[12]?.pressed) out.up = true;
    if (ay > 0.45 || pad.buttons[13]?.pressed) out.down = true;
    if (pad.buttons[this.padMap.punch]?.pressed) out.punch = true;
    if (pad.buttons[this.padMap.kick]?.pressed) out.kick = true;
    if (pad.buttons[this.padMap.block]?.pressed) out.block = true;
    if (pad.buttons[this.padMap.special]?.pressed) out.special = true;
  }

  // Required Game contract
  setMode(mode) { this.mode = mode === 'versus' ? 'versus' : 'single'; this.reset(); }
  reset() {
    this.heldKeys.clear();
    this.pending = [blankInput(), blankInput()];
  }
  snapshot(playerIndex) {
    const p = playerIndex === 1 ? 1 : 0;
    const out = blankInput();
    if (p === 0) {
      for (const k of this.heldKeys) {
        const a = k === 'ok' ? 'punch' : k;
        if (a in out) out[a] = true;
      }
    }
    this._readPad(p, out);
    for (const k of Object.keys(this.pending[p])) {
      if (this.pending[p][k]) { out[k] = true; this.pending[p][k] = false; }
    }
    return out;
  }
}
