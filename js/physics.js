// Fighting physics: gravity, jumping, friction, pushboxes, stage bounds and knockdowns.
import { GROUND_Y, clamp } from './engine.js';

export const GRAVITY = 2500;       // px / s^2
export const JUMP_VELOCITY = 880;  // px / s
export const AIR_DRAG = 0.999;
export const GROUND_FRICTION = 2400;

// Integrate a single fighter. State machine lives in Fighter; this only moves bodies.
export function integrateFighter(f, dt) {
  if (f.state === 'knockdown' || f.state === 'getup' || f.state === 'ko') {
    // keep attached to the floor
    f.y = GROUND_Y;
    f.vy = 0;
    return;
  }
  if (!f.grounded) {
    f.vy += GRAVITY * dt;
    f.x += (f.vx + (f.wishVx || 0)) * dt;
    f.y += f.vy * dt;
    f.vx *= AIR_DRAG;
    if (f.y >= GROUND_Y && f.vy >= 0) {
      f.y = GROUND_Y;
      f.vy = 0;
      f.grounded = true;
      f.justLanded = true;
      f.wishVx = 0;
    }
  } else {
    f.y += f.vy * dt;
    if (f.y < GROUND_Y) {
      // walked off / pushed off something: become airborne
      f.grounded = false;
    } else {
      f.y = GROUND_Y;
      f.x += (f.vx + (f.wishVx || 0)) * dt;
    }
  }
}

// Ground friction / air control, executed before integration.
export function applyFriction(f, dt, multiplier = 1) {
  if (f.grounded) {
    const fr = GROUND_FRICTION * multiplier * dt;
    if (f.vx > 0) f.vx = Math.max(0, f.vx - fr);
    else if (f.vx < 0) f.vx = Math.min(0, f.vx + fr);
  }
}

export function clampToStage(f, stage) {
  const left = stage.bounds.left, right = stage.bounds.right;
  if (f.x < left) { f.x = left; return -1; }
  if (f.x > right) { f.x = right; return 1; }
  return 0;
}

// Resolve fighter-to-fighter body overlap. Fighters can leap over one another when one is high in the air.
export function resolvePushboxes(a, b) {
  if (a.state === 'thrown' || b.state === 'thrown') return 0;
  if (Math.abs(a.y - b.y) > 78) return 0;
  if (a.state === 'knockdown' || b.state === 'knockdown' || a.state === 'getup' || b.state === 'getup') return 0;
  const minDist = a.pushWidth * 0.5 + b.pushWidth * 0.5;
  let dx = b.x - a.x;
  const adx = Math.abs(dx);
  if (adx >= minDist) return 0;
  const dir = dx === 0 ? (a.facing || 1) : Math.sign(dx);
  const overlap = minDist - adx;
  // Heavier fighters push lighter ones further
  const wa0 = a.weight ?? a.gp?.weight ?? 1, wb0 = b.weight ?? b.gp?.weight ?? 1;
  const wa = wb0 / (wa0 + wb0);
  const wb = wa0 / (wa0 + wb0);
  a.x -= dir * overlap * wa;
  b.x += dir * overlap * wb;
  return dir;
}

// Keep fighters inside stage bounds. Returns wall side if a fighter slammed into a wall while being knocked back.
export function clampBodyToWalls(f, stage, wasKnocked) {
  let wall = 0;
  if (f.x - f.halfWidth < stage.bounds.left) wall = -1;
  else if (f.x + f.halfWidth > stage.bounds.right) wall = 1;
  if (wall) {
    f.x = wall < 0 ? stage.bounds.left + f.halfWidth : stage.bounds.right - f.halfWidth;
    // Knocked-back fighters keep their outward velocity for this tick so Combat.checkWalls can
    // detect the impact and convert it into a wall splat (it zeroes vx when it does).
    if (wasKnocked && Math.abs(f.vx) > 170) return wall;
    if (f.vx * wall > 0) f.vx = 0;
  }
  return 0;
}
