// Dynamic side-view camera: frames both fighters, zooms with distance, clamps to the
// stage, and layers trauma-based shake + push zoom for specials and KOs.
import { VIEW_W, VIEW_H, GROUND_Y, clamp, lerp } from './engine.js';

export const WORLD_LEFT = 50, WORLD_RIGHT = 1550;
export const GROUND_SCREEN = 436;

export class Camera {
  constructor() {
    this.x = 800;
    this.y = GROUND_Y - (GROUND_SCREEN - VIEW_H / 2);
    this.zoom = 1;
    this.targetZoom = 1;
    this.shakeX = 0; this.shakeY = 0;
    this.trauma = 0;
    this.punch = 0;
    this.offsetX = 0;
    this.t = 0;
    this.baseY = this.y;
  }

  snap(fighters) {
    this.trauma = 0; this.punch = 0; this.shakeX = 0; this.shakeY = 0; this.offsetX = 0;
    if (fighters && fighters.length) {
      const midX = (fighters[0].x + fighters[1].x) / 2;
      const dist = Math.abs(fighters[0].x - fighters[1].x);
      this.targetZoom = clamp((VIEW_W * 0.9) / (dist + 360), 0.58, 1.06);
      this.zoom = this.targetZoom;
      this.x = this._clampX(midX, this.zoom);
      this._vertical(fighters, 1);
      this.baseY = this.y;
    }
  }

  shake(amount) { this.trauma = clamp(this.trauma + amount, 0, 1.2); }
  kickZoom(amount) { this.punch = clamp(this.punch + amount, 0, 0.25); }

  _clampX(midX, zoom) {
    const halfW = VIEW_W / (2 * zoom);
    const worldW = WORLD_RIGHT - WORLD_LEFT;
    if (halfW * 2 >= worldW) return 800;
    return clamp(midX, WORLD_LEFT + halfW, WORLD_RIGHT - halfW);
  }

  _vertical(fighters, k) {
    let lowest = GROUND_Y;
    for (const f of fighters) if (f.y < lowest) lowest = f.y;
    let lift = clamp((GROUND_Y - lowest) * 0.32, 0, 54);
    // on the way down from a big launch, don't let feet clip under HUD: subtle only
    const base = GROUND_Y - (GROUND_SCREEN - VIEW_H / 2) / this.zoom;
    const targetY = base - lift / this.zoom;
    this.y = lerp(this.y, targetY, k);
  }

  update(dt, fighters) {
    this.t += dt;
    if (!fighters || fighters.length < 2) return;
    const a = fighters[0], b = fighters[1];
    const dist = Math.abs(a.x - b.x);
    const midX = (a.x + b.x) / 2 + ((a.vx + b.vx) * 0.04) + this.offsetX;

    // Distance-based zoom keeps both fighters comfortably in frame.
    let wantZoom = clamp((VIEW_W * 0.9) / (dist + 380), 0.58, 1.06);
    // Slight close-in during an active exchange adds drama.
    const clashing = (a.attack || b.attack) && dist < 280;
    if (clashing) wantZoom = Math.min(1.08, wantZoom + 0.03);
    this.targetZoom = wantZoom;
    const zk = 1 - Math.exp(-dt * 5.2);
    this.zoom = lerp(this.zoom, this.targetZoom + this.punch, zk);
    this.punch = Math.max(0, this.punch - dt * 0.55);

    const xk = 1 - Math.exp(-dt * 6.5);
    const cx = this._clampX(midX, this.zoom);
    this.x = lerp(this.x, cx, xk);
    this.x = this._clampX(this.x, this.zoom);
    this._vertical(fighters, 1 - Math.exp(-dt * 4));

    // Trauma shake: smooth pseudo-noise
    if (this.trauma > 0.001) {
      const s = this.trauma * this.trauma;
      const tt = this.t;
      this.shakeX = (Math.sin(tt * 91.7) * 0.6 + Math.sin(tt * 53.3 + 1.7) * 0.4) * 22 * s;
      this.shakeY = (Math.sin(tt * 83.1 + 0.6) * 0.6 + Math.sin(tt * 47.9 + 2.4) * 0.4) * 16 * s;
      this.trauma = Math.max(0, this.trauma - dt * 2.6);
    } else { this.trauma = 0; this.shakeX = 0; this.shakeY = 0; }
  }

  // World -> screen transform. Draw in world units at (cam.x, cam.y).
  apply(ctx) {
    ctx.translate(Math.round(VIEW_W / 2 + this.shakeX), Math.round(VIEW_H / 2 + this.shakeY));
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.x) * this.zoom + VIEW_W / 2 + this.shakeX,
      y: (wy - this.y) * this.zoom + VIEW_H / 2 + this.shakeY,
    };
  }
  screenToWorld(sx, sy) {
    return {
      x: (sx - VIEW_W / 2 - this.shakeX) / this.zoom + this.x,
      y: (sy - VIEW_H / 2 - this.shakeY) / this.zoom + this.y,
    };
  }
}
