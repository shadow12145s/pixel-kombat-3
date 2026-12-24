// PIXEL KOMBAT 3 — bootstrap: persistence, audio, controls, UI, game and the fixed-step engine loop.
import { Engine, VIEW_W, VIEW_H, clamp } from './engine.js';
import { SaveSystem } from './save.js';
import { AudioSystem } from './audio.js';
import { Controls } from './controls.js';
import { UI } from './ui.js';
import { Game } from './game.js';
import './net.js';

function fitStage(game, save) {
  const wrap = document.getElementById('stage-wrap');
  const canvas = document.getElementById('game');
  if (!wrap) return;
  const vv = window.visualViewport;
  const vw = (vv && vv.width) || document.documentElement.clientWidth || window.innerWidth || VIEW_W;
  const vh = (vv && vv.height) || document.documentElement.clientHeight || window.innerHeight || VIEW_H;
  // The whole 960x540 arcade surface (canvas + DOM UI + touch pads) scales as one unit.
  const scale = Math.max(0.2, Math.min(vw / VIEW_W, vh / VIEW_H));
  wrap.style.setProperty('--scale', String(scale));

  // Scale canvas backing store for sharp rendering on high-DPI / large screens.
  if (canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const quality = save && save.settings ? save.settings.quality : 'medium';
    const maxScale = quality === 'low' ? 1 : quality === 'high' ? 2.5 : 2;
    const renderScale = clamp(Math.round(Math.min(maxScale, Math.max(1, scale * dpr)) * 20) / 20, 1, maxScale);
    const targetW = Math.round(VIEW_W * renderScale);
    const targetH = Math.round(VIEW_H * renderScale);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.imageSmoothingEnabled = false;
    }
    if (game) game.setRenderScale(renderScale);
  }
}

function boot() {
  const canvas = document.getElementById('game');
  if (!canvas) return;

  const save = new SaveSystem();
  const audio = new AudioSystem();
  const controls = new Controls();
  controls.bindTouch(document.getElementById('touch'));

  // UI first (it tolerates a null game), then the game, then connect the two.
  const ui = new UI(null, save, audio, controls);
  const game = new Game(canvas, { save, audio, controls, ui });
  ui.game = game;

  // Apply persisted settings to every subsystem and paint the initial screen.
  game.applySettings();
  ui.syncSettingsUI();
  ui.applyLanguage();
  ui.showScreen('menu');
  ui.refreshProgress();
  audio.setTrack('menu');

  // Web Audio must be unlocked from a real user gesture on Chrome/Android.
  const unlock = () => audio.unlock();
  window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  window.addEventListener('touchstart', unlock, { capture: true, passive: true });
  window.addEventListener('keydown', unlock, { capture: true, passive: true });

  // Viewport fitting (landscape 960x540 design scaled cleanly to any screen + DPR).
  const onResize = () => fitStage(game, save);
  game.onQualityChange = onResize;
  onResize();
  window.addEventListener('resize', onResize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 120));
  document.addEventListener('fullscreenchange', () => setTimeout(onResize, 80));
  document.addEventListener('webkitfullscreenchange', () => setTimeout(onResize, 80));

  let engine = null;
  engine = new Engine(
    (dt) => {
      game.update(dt);
      ui.update(dt);
      game.fps = engine.fps || 60;
    },
    (alpha, dt) => {
      game.render(alpha, dt);
    }
  );

  // Expose for debugging and automated smoke tests.
  window.__pk3 = { game, ui, audio, controls, save, engine };
  engine.start();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
