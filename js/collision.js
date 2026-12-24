// Collision helpers: AABB tests, hurtboxes, hitboxes and pushboxes.
import { GROUND_Y } from './engine.js';

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function rectsOverlapE(a, b, margin = 0) {
  return a.x - margin < b.x + b.w && a.x + a.w + margin > b.x &&
         a.y - margin < b.y + b.h && a.y + a.h + margin > b.y;
}

export function intersectRect(a, b) {
  const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x2 <= x1 || y2 <= y1) return null;
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2 };
}

// Convert a fighter-local hitbox {x: forward offset to near edge, y: height of top above feet, w, h}
// into a world-space AABB.
export function localToWorldHitbox(f, hb) {
  const left = f.facing > 0 ? f.x + hb.x : f.x - hb.x - hb.w;
  return { x: left, y: f.y - hb.y, w: hb.w, h: hb.h };
}

export function getHurtbox(f) {
  if (f.state === 'knockdown' || f.state === 'getup' || f.state === 'thrown' || f.state === 'ko') {
    // grounded / downed fighters are low targets
    const w = f.halfWidth * 2.6;
    return { x: f.x - w / 2, y: GROUND_Y - 36, w, h: 36 };
  }
  const crouched = f.isCrouching();
  const h = crouched ? 96 : f.bodyHeight;
  return { x: f.x - f.halfWidth, y: f.y - h, w: f.halfWidth * 2, h };
}

export function getPushbox(f) {
  const w = f.halfWidth * 2;
  return { x: f.x - w / 2, y: f.y - f.bodyHeight, w, h: f.bodyHeight };
}

export function pointInRect(px, py, r) {
  return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

// Segment/rect rough helper for projectile collision
export function circleRect(cx, cy, cr, r) {
  const nx = Math.max(r.x, Math.min(cx, r.x + r.w));
  const ny = Math.max(r.y, Math.min(cy, r.y + r.h));
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy <= cr * cr;
}
