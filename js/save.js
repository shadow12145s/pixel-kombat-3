// Persistent settings and progression, stored in localStorage.
const KEY = 'pixel-kombat-3-save-v1';

export const DEFAULT_SAVE = {
  settings: {
    music: 0.55,
    sfx: 0.8,
    quality: 'medium',     // low | medium | high
    difficulty: 'normal',  // easy | normal | hard | expert
    touch: 'auto',         // auto | on | off
    vibration: true,
    muted: false,
    language: 'en',        // en | es
    showHints: true,
  },
  progress: {
    bossUnlocked: false,
    arcadeCleared: false,
    arcadeClears: 0,
    bestSurvival: 0,
    favorite: 'kaito',
    seenHowTo: false,
  },
};

function clone(o) { return JSON.parse(JSON.stringify(o)); }

export class SaveSystem {
  constructor(storage) {
    this.storage = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    this.data = clone(DEFAULT_SAVE);
    this.load();
  }
  load() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      this.data.settings = { ...this.data.settings, ...(parsed.settings || {}) };
      this.data.progress = { ...this.data.progress, ...(parsed.progress || {}) };
      // sanitise ranges
      const s = this.data.settings;
      s.music = Math.max(0, Math.min(1, Number(s.music) || 0));
      s.sfx = Math.max(0, Math.min(1, Number(s.sfx) || 0));
      if (!['low', 'medium', 'high'].includes(s.quality)) s.quality = 'medium';
      if (!['easy', 'normal', 'hard', 'expert'].includes(s.difficulty)) s.difficulty = 'normal';
      if (!['auto', 'on', 'off'].includes(s.touch)) s.touch = 'auto';
      if (!['en', 'es'].includes(s.language)) s.language = 'en';
    } catch (e) {
      console.warn('Save load failed, using defaults', e);
    }
  }
  save() {
    if (!this.storage) return;
    try { this.storage.setItem(KEY, JSON.stringify(this.data)); }
    catch (e) { console.warn('Save failed', e); }
  }
  setSetting(key, value) {
    this.data.settings[key] = value;
    this.save();
  }
  setProgress(key, value) {
    this.data.progress[key] = value;
    this.save();
  }
  reset() {
    this.data = clone(DEFAULT_SAVE);
    this.save();
  }
  get settings() { return this.data.settings; }
  get progress() { return this.data.progress; }
}
