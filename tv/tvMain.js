// TV Edition bootstrap: reuses shared Game engine & Render Socket.IO multiplayer backend.
import { Engine, VIEW_W, VIEW_H, clamp, SaveSystem, AudioSystem, Game } from '../shared/core.js';
import { createMPAdapter, extractInviteCode } from '../shared/mpAdapter.js';
import '../js/net.js?v=9';
import { TVInput, labelButton } from './tvInput.js?v=2';
import { TVUI } from './tvUI.js?v=2';

function resizeCanvas(game, save) {
  const canvas = document.getElementById('game');
  if (!canvas) return;
  const vw = window.innerWidth || VIEW_W;
  const vh = window.innerHeight || VIEW_H;
  const scale = Math.max(0.5, Math.min(vw / VIEW_W, vh / VIEW_H));
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const q = save?.settings?.quality || 'medium';
  const cap = q === 'low' ? 1 : q === 'medium' ? 2 : 2.5;
  const rs = clamp(Math.round(Math.min(cap, Math.max(1, scale * dpr)) * 20) / 20, 1, cap);
  canvas.width = Math.round(VIEW_W * rs);
  canvas.height = Math.round(VIEW_H * rs);
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.imageSmoothingEnabled = false;
  if (game) game.setRenderScale(rs);
}

function boot() {
  const canvas = document.getElementById('game');
  if (!canvas) return;
  const save = new SaveSystem();
  const audio = new AudioSystem();
  let ui = null;
  let game = null;
  const mp = createMPAdapter(() => ui?.syncOnlineStatus());
  const tvInput = new TVInput((evt, data) => {
    if (evt === 'nav') ui?.handleRemoteNav(data);
    else if (evt === 'input-ok') ui?.handleInputOk(data);
    else if (evt === 'pause' && game?.canPause()) game.togglePause(true);
    else if (evt === 'pads') {
      ui?.updatePadBadge();
      ui?.toast(data.length ? `Controller connected (${data.length})` : 'Controller disconnected', 2.4);
    } else if (evt === 'remapped') {
      ui?._renderPadMap();
      ui?.toast(`${data.action.toUpperCase()} mapped to ${labelButton(data.button)}`, 2.2);
    }
  });
  ui = new TVUI(null, save, audio, tvInput, mp);
  game = new Game(canvas, { save, audio, controls: tvInput, ui });
  ui.game = game;
  game.onQualityChange = () => resizeCanvas(game, save);
  resizeCanvas(game, save);
  window.addEventListener('resize', () => resizeCanvas(game, save));
  window.addEventListener('keydown', () => audio.unlock(), { capture: true, passive: true });
  game.applySettings();
  ui.showScreen('menu');

  const engine = new Engine(
    (dt) => {
      tvInput.pollGamepadNav();
      game.update(dt);
      ui.update(dt);
      game.fps = engine.fps || 60;
    },
    (alpha, dt) => game.render(alpha, dt),
  );
  window.__pk3_tv = { game, ui, audio, controls: tvInput, save, engine, mp };
  window.__pk3 = window.__pk3_tv;
  engine.start();

  mp.connect();
  const code = extractInviteCode();
  if (code) setTimeout(() => mp.join(code), 350);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
