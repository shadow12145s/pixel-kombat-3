// Pose library for PIXEL KOMBAT 3. Each fighter animation is described as a small set of
// hand-authored key poses (deep-merged over BASE), sampled by frame and drawn by animDraw.js.
export const ANIMS = {
  idle:      { frames: 6, loop: true,  speed: 7 },
  walkF:     { frames: 8, loop: true,  speed: 11 },
  walkB:     { frames: 8, loop: true,  speed: 10 },
  run:       { frames: 8, loop: true,  speed: 16 },
  jump:      { frames: 4, loop: false, speed: 9 },
  crouch:    { frames: 4, loop: true,  speed: 6 },
  block:     { frames: 4, loop: true,  speed: 7 },
  blockLow:  { frames: 4, loop: true,  speed: 6 },
  hit:       { frames: 4, loop: false, speed: 14 },
  hitHeavy:  { frames: 4, loop: false, speed: 12 },
  airHit:    { frames: 3, loop: true,  speed: 10 },
  knockdown: { frames: 5, loop: false, speed: 10 },
  getup:     { frames: 5, loop: false, speed: 14 },
  ko:        { frames: 2, loop: true,  speed: 2 },
  win:       { frames: 8, loop: true,  speed: 9 },
  lose:      { frames: 6, loop: false, speed: 7 },
  intro:     { frames: 8, loop: true,  speed: 8 },
  parried:   { frames: 4, loop: false, speed: 10 },
  throw:     { frames: 6, loop: false, speed: 12 },
  thrown:    { frames: 4, loop: false, speed: 10 },
  // attacks
  jab:       { frames: 5, loop: false, speed: 20 },
  heavy:     { frames: 6, loop: false, speed: 18 },
  highPunch: { frames: 6, loop: false, speed: 16 },
  lowPunch:  { frames: 5, loop: false, speed: 18 },
  uppercut:  { frames: 6, loop: false, speed: 16 },
  frontKick: { frames: 6, loop: false, speed: 16 },
  highKick:  { frames: 6, loop: false, speed: 15 },
  roundhouse:{ frames: 7, loop: false, speed: 14 },
  lowKick:   { frames: 5, loop: false, speed: 18 },
  sweep:     { frames: 6, loop: false, speed: 15 },
  jumpPunch: { frames: 5, loop: false, speed: 18 },
  jumpKick:  { frames: 5, loop: false, speed: 18 },
  sp_phoenix:  { frames: 7, loop: false, speed: 16 },
  sp_storm:    { frames: 8, loop: false, speed: 16 },
  sp_breaker:  { frames: 7, loop: false, speed: 14 },
  sp_shadow:   { frames: 7, loop: false, speed: 22 },
  sp_serpent:  { frames: 7, loop: false, speed: 17 },
  sp_overdrive:{ frames: 8, loop: false, speed: 22 },
  sp_thunder:  { frames: 7, loop: false, speed: 17 },
  sp_eclipse:  { frames: 8, loop: false, speed: 15 },
};

const BASE = {
  hx: 54, hy: 66, lean: 0, torso: 29, hdx: 3, hdy: -10.5,
  armF: { e: [6, 12], h: [11, 22] },
  armB: { e: [-4, 12], h: [2, 23] },
  legF: { k: [5, 20], f: [9, 40] },
  legB: { k: [-5, 20], f: [-9, 40] },
};

function deepMerge(base, over) {
  const out = Array.isArray(base) ? base.slice() : { ...base };
  for (const key in over) {
    const v = over[key];
    if (v && typeof v === 'object' && !Array.isArray(v)) out[key] = deepMerge(base[key] || {}, v);
    else out[key] = v;
  }
  return out;
}
export function P(over = {}) { return deepMerge(BASE, over); }

// Standalone poses reused by several animations.
const CROUCH = {
  hx: 53, hy: 80, torso: 26, lean: 1, hdx: 2, hdy: -9.5,
  armF: { e: [8, 7], h: [13, 14] },
  armB: { e: [-3, 8], h: [4, 15] },
  legF: { k: [12, 9], f: [14, 26] },
  legB: { k: [-12, 9], f: [-14, 26] },
};
const GUARD = P({ armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } });
const LIE = {
  hx: 62, hy: 99, lean: -26, torso: 2, hdx: -11, hdy: -4,
  armF: { e: [10, -2], h: [18, 5] },
  armB: { e: [-8, 2], h: [-16, 7] },
  legF: { k: [10, -8], f: [26, 1] },
  legB: { k: [6, -10], f: [22, -3] },
  legB2: 0,
};
// Note: LIE legs are relative to hip (62,99): knees around y=91, ankles around y=100 (on the floor).
LIE.legF = { k: [12, -9], f: [28, -1] };
LIE.legB = { k: [8, -11], f: [23, -4] };

const K = (t, over) => ({ t, pose: P(over) });
const lerp = (a, b, u) => a + (b - a) * u;

function sampleKeys(keys, t) {
  if (t <= keys[0].t) return keys[0].pose;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b.t) {
      let u = (t - a.t) / Math.max(1e-6, b.t - a.t);
      u = u * u * (3 - 2 * u) * 0.35 + u * 0.65; // gentle easing
      return lerpPose(a.pose, b.pose, u);
    }
  }
  return keys[keys.length - 1].pose;
}
function lerpPose(a, b, u) {
  const out = {};
  for (const key in a) {
    const av = a[key], bv = b[key];
    if (typeof av === 'number') out[key] = lerp(av, bv ?? av, u);
    else if (av && typeof av === 'object') {
      out[key] = {};
      for (const k2 in av) {
        const a2 = av[k2], b2 = bv ? bv[k2] : a2;
        if (Array.isArray(a2)) out[key][k2] = a2.map((n, i) => lerp(n, b2 ? b2[i] : n, u));
        else if (typeof a2 === 'number') out[key][k2] = lerp(a2, b2 ?? a2, u);
        else out[key][k2] = a2;
      }
    } else out[key] = av;
  }
  return out;
}

// ---------- Attack key tables ----------
const ATTACKS = {
  jab: [
    K(0, { armF: { e: [1, 11], h: [2, 17] }, armB: { e: [-4, 12], h: [2, 22] } }),
    K(0.24, { hx: 55, lean: 4, armF: { e: [15, 1], h: [30, 0] }, armB: { e: [-5, 11], h: [0, 21] }, legF: { k: [7, 20], f: [12, 40] } }),
    K(0.42, { hx: 57, lean: 8, torso: 28, armF: { e: [21, -2], h: [43, -2] }, armB: { e: [-6, 12], h: [-1, 24] }, legF: { k: [8, 20], f: [13, 40] } }),
    K(0.58, { hx: 57, lean: 8, torso: 28, armF: { e: [21, -2], h: [43, -2] }, armB: { e: [-6, 12], h: [-1, 24] }, legF: { k: [8, 20], f: [13, 40] } }),
    K(0.8, { hx: 55, lean: 3, armF: { e: [10, 4], h: [20, 8] }, armB: { e: [-4, 12], h: [2, 22] } }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
  heavy: [
    K(0, { lean: -4, armF: { e: [-8, 6], h: [-15, 2] }, armB: { e: [6, 8], h: [13, 14] }, hx: 52 }),
    K(0.28, { hx: 57, lean: 6, torso: 28, armF: { e: [16, 0], h: [34, -1] }, armB: { e: [-7, 11], h: [-2, 22] }, legF: { k: [9, 20], f: [15, 40] } }),
    K(0.46, { hx: 60, lean: 11, torso: 28, armF: { e: [23, -3], h: [46, -3] }, armB: { e: [-8, 13], h: [-5, 25] }, legF: { k: [10, 20], f: [17, 40] }, legB: { k: [-8, 20], f: [-14, 40] }, hdx: 4 }),
    K(0.62, { hx: 60, lean: 11, torso: 28, armF: { e: [23, -3], h: [46, -3] }, armB: { e: [-8, 13], h: [-5, 25] }, legF: { k: [10, 20], f: [17, 40] }, legB: { k: [-8, 20], f: [-14, 40] }, hdx: 4 }),
    K(0.84, { hx: 55, lean: 3, armF: { e: [10, 5], h: [22, 9] }, armB: { e: [-3, 12], h: [3, 22] } }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
  highPunch: [
    K(0, { lean: -3, armF: { e: [-2, -12], h: [-6, -25] }, armB: { e: [4, 10], h: [10, 17] } }),
    K(0.3, { hx: 55, lean: 2, torso: 28, armF: { e: [4, -14], h: [12, -26] }, armB: { e: [-4, 12], h: [2, 22] } }),
    K(0.5, { hx: 58, hy: 69, lean: 8, torso: 28, armF: { e: [14, -8], h: [34, 4] }, armB: { e: [-6, 12], h: [0, 23] }, legF: { k: [9, 21], f: [15, 37] }, legB: { k: [-7, 21], f: [-12, 37] } }),
    K(0.68, { hx: 58, hy: 69, lean: 8, torso: 28, armF: { e: [14, -8], h: [34, 4] }, armB: { e: [-6, 12], h: [0, 23] }, legF: { k: [9, 21], f: [15, 37] }, legB: { k: [-7, 21], f: [-12, 37] } }),
    K(0.86, { armF: { e: [8, 6], h: [18, 14] } }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
  lowPunch: [
    K(0, { ...CROUCH, armF: { e: [1, 7], h: [2, 11] } }),
    K(0.35, { ...CROUCH, hx: 55, armF: { e: [14, 3], h: [28, 5] }, lean: 3 }),
    K(0.55, { ...CROUCH, hx: 55, armF: { e: [15, 3], h: [31, 5] }, lean: 4 }),
    K(0.8, { ...CROUCH, hx: 54, armF: { e: [9, 6], h: [16, 11] } }),
    K(1, { ...CROUCH }),
  ],
  uppercut: [
    K(0, { ...CROUCH, armF: { e: [2, 12], h: [4, 18] } }),
    K(0.26, { hx: 54, hy: 76, torso: 27, armF: { e: [8, 8], h: [12, 14] }, legF: { k: [10, 12], f: [12, 30] }, legB: { k: [-10, 12], f: [-12, 30] } }),
    K(0.48, { hx: 56, hy: 62, lean: 5, torso: 28, hdx: 4, armF: { e: [12, -3], h: [23, -28] }, armB: { e: [-8, 10], h: [-13, 19] }, legF: { k: [8, 21], f: [13, 42] }, legB: { k: [-8, 20], f: [-15, 41] } }),
    K(0.64, { hx: 56, hy: 62, lean: 5, torso: 28, hdx: 4, armF: { e: [12, -3], h: [23, -28] }, armB: { e: [-8, 10], h: [-13, 19] }, legF: { k: [8, 21], f: [13, 42] }, legB: { k: [-8, 20], f: [-15, 41] } }),
    K(0.84, { hx: 54, hy: 65, armF: { e: [10, 2], h: [16, -8] }, armB: { e: [-5, 11], h: [0, 21] } }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
  frontKick: [
    K(0, { hy: 65, legF: { k: [9, 6], f: [5, 20] }, lean: -2 }),
    K(0.26, { hx: 53, hy: 64, lean: -3, legF: { k: [14, -4], f: [10, 10] }, armB: { e: [-7, 9], h: [-11, 17] }, armF: { e: [7, 10], h: [11, 19] } }),
    K(0.48, { hx: 51, hy: 64, lean: -5, torso: 28, legF: { k: [20, -10], f: [44, -14] }, legB: { k: [-4, 21], f: [-8, 42] }, armB: { e: [-10, 4], h: [-16, 11] }, armF: { e: [8, 9], h: [5, 17] }, hdx: 1 }),
    K(0.64, { hx: 51, hy: 64, lean: -5, torso: 28, legF: { k: [20, -10], f: [44, -14] }, legB: { k: [-4, 21], f: [-8, 42] }, armB: { e: [-10, 4], h: [-16, 11] }, armF: { e: [8, 9], h: [5, 17] }, hdx: 1 }),
    K(0.84, { hx: 53, hy: 65, legF: { k: [12, 2], f: [12, 22] } }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
  highKick: [
    K(0, { hy: 65, legF: { k: [10, 4], f: [6, 18] } }),
    K(0.28, { hx: 52, hy: 64, lean: -5, legF: { k: [16, -12], f: [11, 2] }, armF: { e: [5, 10], h: [8, 18] }, armB: { e: [-7, 8], h: [-12, 16] } }),
    K(0.5, { hx: 49, hy: 63, lean: -8, torso: 28, hdx: 1, legF: { k: [20, -18], f: [44, -34] }, legB: { k: [-3, 22], f: [-7, 43] }, armB: { e: [-10, -2], h: [-18, 3] }, armF: { e: [7, 9], h: [11, 18] } }),
    K(0.66, { hx: 49, hy: 63, lean: -8, torso: 28, hdx: 1, legF: { k: [20, -18], f: [44, -34] }, legB: { k: [-3, 22], f: [-7, 43] }, armB: { e: [-10, -2], h: [-18, 3] }, armF: { e: [7, 9], h: [11, 18] } }),
    K(0.84, { hx: 52, hy: 64, legF: { k: [14, -2], f: [14, 20] }, lean: -2 }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
  roundhouse: [
    K(0, { hx: 50, lean: -5, legF: { k: [6, 8], f: [0, 22] }, armF: { e: [9, 8], h: [15, 14] }, armB: { e: [-2, 10], h: [6, 16] } }),
    K(0.24, { hx: 48, hy: 64, lean: -9, torso: 27, hdx: 0, legF: { k: [10, -4], f: [2, 8] }, legB: { k: [-8, 21], f: [-12, 42] }, armF: { e: [-6, 8], h: [-12, 14] }, armB: { e: [8, 8], h: [16, 12] } }),
    K(0.48, { hx: 58, hy: 65, lean: 10, torso: 26, hdx: 4, legF: { k: [23, -15], f: [45, -26] }, legB: { k: [-6, 21], f: [-12, 41] }, armF: { e: [-8, 7], h: [-16, 11] }, armB: { e: [12, 2], h: [22, -4] } }),
    K(0.64, { hx: 58, hy: 65, lean: 10, torso: 26, hdx: 4, legF: { k: [23, -15], f: [45, -26] }, legB: { k: [-6, 21], f: [-12, 41] }, armF: { e: [-8, 7], h: [-16, 11] }, armB: { e: [12, 2], h: [22, -4] } }),
    K(0.84, { hx: 54, hy: 67, lean: 2, legF: { k: [12, 2], f: [12, 22] }, armF: { e: [4, 10], h: [9, 18] } }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
  lowKick: [
    K(0, { ...CROUCH, hy: 76, torso: 27 }),
    K(0.3, { ...CROUCH, hx: 52, hy: 72, torso: 27, legF: { k: [15, 10], f: [38, 28] }, lean: 1 }),
    K(0.55, { ...CROUCH, hx: 52, hy: 72, torso: 27, legF: { k: [16, 10], f: [42, 29] }, lean: 2 }),
    K(0.8, { ...CROUCH, hx: 53, hy: 76, torso: 27, legF: { k: [12, 11], f: [22, 28] } }),
    K(1, { ...CROUCH }),
  ],
  sweep: [
    K(0, { ...CROUCH, hy: 76, torso: 27, lean: -3 }),
    K(0.25, { hx: 48, hy: 83, lean: -5, torso: 25, hdx: 2, armF: { e: [8, 10], h: [18, 15] }, armB: { e: [-8, 10], h: [-14, 16] }, legF: { k: [14, 8], f: [28, 20] }, legB: { k: [-12, 8], f: [-15, 24] } }),
    K(0.48, { hx: 47, hy: 84, lean: -5, torso: 24, hdx: 2, armF: { e: [10, 10], h: [22, 14] }, armB: { e: [-9, 12], h: [-12, 21] }, legF: { k: [24, 8], f: [54, 18] }, legB: { k: [-13, 8], f: [-16, 24] } }),
    K(0.66, { hx: 47, hy: 84, lean: -5, torso: 24, hdx: 2, armF: { e: [10, 10], h: [22, 14] }, armB: { e: [-9, 12], h: [-12, 21] }, legF: { k: [24, 8], f: [54, 18] }, legB: { k: [-13, 8], f: [-16, 24] } }),
    K(0.86, { ...CROUCH, hy: 80, legF: { k: [14, 9], f: [26, 22] } }),
    K(1, { ...CROUCH }),
  ],
  jumpPunch: [
    K(0, { hy: 62, torso: 28, legF: { k: [11, 10], f: [3, 26] }, legB: { k: [-10, 10], f: [-15, 23] }, armF: { e: [4, 8], h: [2, 14] } }),
    K(0.3, { hx: 55, hy: 62, lean: 5, torso: 28, legF: { k: [11, 10], f: [3, 26] }, legB: { k: [-10, 10], f: [-15, 23] }, armF: { e: [14, 4], h: [30, 13] }, armB: { e: [-6, 10], h: [-12, 17] } }),
    K(0.55, { hx: 58, hy: 62, lean: 8, torso: 28, legF: { k: [12, 9], f: [4, 25] }, legB: { k: [-11, 9], f: [-17, 21] }, armF: { e: [15, 5], h: [34, 16] }, armB: { e: [-7, 9], h: [-14, 15] } }),
    K(0.75, { hx: 57, hy: 62, lean: 7, torso: 28, legF: { k: [12, 9], f: [4, 25] }, legB: { k: [-11, 9], f: [-17, 21] }, armF: { e: [14, 5], h: [32, 15] }, armB: { e: [-7, 9], h: [-14, 15] } }),
    K(1, { hx: 54, hy: 62, torso: 28, legF: { k: [11, 10], f: [3, 26] }, legB: { k: [-10, 10], f: [-15, 23] }, armF: { e: [7, 10], h: [11, 18] } }),
  ],
  jumpKick: [
    K(0, { hy: 64, torso: 28, legF: { k: [12, -2], f: [10, 15] }, legB: { k: [-8, 10], f: [-13, 24] } }),
    K(0.32, { hx: 54, hy: 64, lean: 4, torso: 28, legF: { k: [18, -6], f: [40, -4] }, legB: { k: [-7, 12], f: [-15, 25] }, armF: { e: [8, 8], h: [8, 16] }, armB: { e: [-8, 7], h: [-16, 11] } }),
    K(0.58, { hx: 56, hy: 64, lean: 6, torso: 28, legF: { k: [21, -7], f: [46, -3] }, legB: { k: [-8, 12], f: [-16, 24] }, armF: { e: [9, 8], h: [10, 16] }, armB: { e: [-9, 6], h: [-17, 9] } }),
    K(0.8, { hx: 56, hy: 64, lean: 5, torso: 28, legF: { k: [20, -6], f: [43, -2] }, legB: { k: [-8, 12], f: [-16, 24] }, armF: { e: [9, 8], h: [10, 16] }, armB: { e: [-9, 6], h: [-17, 9] } }),
    K(1, { hx: 54, hy: 64, torso: 28, legF: { k: [12, -1], f: [10, 16] }, legB: { k: [-8, 10], f: [-13, 24] } }),
  ],
  sp_serpent: [
    K(0, { lean: -3, armF: { e: [2, 8], h: [4, 14] }, armB: { e: [8, 8], h: [14, 14] } }),
    K(0.28, { hx: 56, lean: 5, torso: 28, armF: { e: [16, 2], h: [34, 1] }, armB: { e: [8, 8], h: [12, 15] } }),
    K(0.48, { hx: 59, lean: 9, torso: 28, legF: { k: [9, 20], f: [16, 40] }, armF: { e: [22, 0], h: [44, 0] }, armB: { e: [-4, 9], h: [6, 12] }, hdx: 4 }),
    K(0.68, { hx: 59, lean: 9, torso: 28, legF: { k: [9, 20], f: [16, 40] }, armF: { e: [22, 0], h: [44, 0] }, armB: { e: [-4, 9], h: [6, 12] }, hdx: 4 }),
    K(0.86, { hx: 55, lean: 3, armF: { e: [10, 5], h: [22, 9] } }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
  sp_overdrive: [
    K(0, { hx: 53, lean: -1, armF: { e: [2, 11], h: [3, 17] }, armB: { e: [-4, 12], h: [2, 22] } }),
    K(0.14, { hx: 57, lean: 7, torso: 28, armF: { e: [21, -2], h: [43, -2] }, armB: { e: [-4, 10], h: [4, 16] } }),
    K(0.28, { hx: 58, lean: 6, torso: 28, armF: { e: [4, 8], h: [10, 12] }, armB: { e: [17, -1], h: [36, -1] } }),
    K(0.43, { hx: 59, lean: 8, torso: 28, armF: { e: [21, -3], h: [43, -3] }, armB: { e: [-2, 10], h: [6, 16] } }),
    K(0.58, { hx: 59, lean: 7, torso: 28, armF: { e: [4, 8], h: [10, 13] }, armB: { e: [18, -2], h: [38, -2] } }),
    K(0.73, { hx: 60, lean: 9, torso: 28, armF: { e: [22, -4], h: [45, -4] }, armB: { e: [-2, 10], h: [6, 16] } }),
    K(0.88, { hx: 58, lean: 5, armF: { e: [12, 3], h: [26, 5] }, armB: { e: [0, 11], h: [8, 18] } }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
  sp_thunder: [
    K(0, { hy: 67, lean: -4, armF: { e: [-4, 8], h: [-12, 10] }, armB: { e: [-4, 9], h: [-8, 16] } }),
    K(0.3, { hx: 55, hy: 66, lean: 3, armF: { e: [15, 0], h: [32, 0] }, armB: { e: [13, 2], h: [28, 3] } }),
    K(0.5, { hx: 59, hy: 65, lean: 9, torso: 28, legF: { k: [10, 21], f: [18, 41] }, legB: { k: [-8, 21], f: [-15, 41] }, armF: { e: [22, -1], h: [45, -1] }, armB: { e: [18, 2], h: [38, 3] }, hdx: 4 }),
    K(0.68, { hx: 59, hy: 65, lean: 9, torso: 28, legF: { k: [10, 21], f: [18, 41] }, legB: { k: [-8, 21], f: [-15, 41] }, armF: { e: [22, -1], h: [45, -1] }, armB: { e: [18, 2], h: [38, 3] }, hdx: 4 }),
    K(0.86, { hx: 55, hy: 66, lean: 3, armF: { e: [10, 5], h: [22, 9] } }),
    K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
  ],
};

function circularKeys(baseFn, t) {
  // helpers for cyclic pose functions
  const w = Math.sin(t * Math.PI * 2);
  return baseFn(w, Math.cos(t * Math.PI * 2), t);
}

const CYCLES = {
  idle(char, w, c, t) {
    const style = char.style || 'karate';
    const bounce = Math.sin(t * Math.PI * 2);
    const sway = Math.sin(t * Math.PI * 2 + 0.9) * 0.7;
    // Start from BASE so hx / torso / both legs are always present; the neutral stance
    // below only overrides the swaying upper body and hip bob.
    let p = P({
      hy: 66 + bounce * 0.8,
      lean: (style === 'ninja' ? 2 : style === 'wrestler' ? 1 : 0) + sway * 0.25,
      hdx: 3 + sway * 0.2,
      hdy: -10.5 + bounce * 0.3,
      armF: { e: [6.5 + sway * 0.5, 12 - bounce * 0.7], h: [11 + sway, 22 - bounce * 1.1] },
      armB: { e: [-4 - sway * 0.4, 12 + bounce * 0.5], h: [2 + sway * 0.5, 23 + bounce * 0.8] },
    });
    if (style === 'wrestler' || style === 'brawler') {
      // wide, lower grappler guard
      p = deepMerge(p, { hy: 67 + bounce * 0.9, lean: 1, armF: { e: [10, 10 + c], h: [18, 16 - bounce] }, armB: { e: [5, 11], h: [14, 18 + bounce] }, legF: { k: [8, 20], f: [13, 40] }, legB: { k: [-8, 20], f: [-12, 40] } });
    } else if (style === 'ninja') {
      p = deepMerge(p, { hy: 68 + bounce * 0.7, lean: 4, torso: 27, hdx: 5, armB: { e: [-7, 9], h: [-11, 17 - bounce] }, legF: { k: [9, 19], f: [11, 38] }, legB: { k: [-9, 20], f: [-15, 40] } });
    } else if (style === 'monk') {
      p = deepMerge(p, { armB: { e: [-5, 11], h: [4, 18 - bounce] }, armF: { e: [8, 9], h: [16, 16 + bounce * 0.6] } });
    } else if (style === 'samurai') {
      p = deepMerge(p, { hy: 67 + bounce * 0.7, lean: 1, torso: 30, armF: { e: [8, 11], h: [14, 21] }, armB: { e: [-2, 10], h: [8, 18] }, legF: { k: [8, 20], f: [12, 39] }, legB: { k: [-8, 20], f: [-13, 40] } });
    } else if (style === 'taekwondo') {
      p = deepMerge(p, { lean: -1, legF: { k: [6, 20], f: [11, 40] }, legB: { k: [-6, 20], f: [-11, 40] }, armB: { e: [-7, 9], h: [-6, 19 + bounce] } });
    }
    return p;
  },
  walkF(char, w, c, t) {
    const stride = Math.sin(t * Math.PI * 2);
    const lift = Math.max(0, Math.cos(t * Math.PI * 2));
    const lift2 = Math.max(0, -Math.cos(t * Math.PI * 2));
    return {
      hx: 54, hy: 65.5 + Math.abs(stride) * 1.2, torso: 28, lean: 3 + stride * 0.6, hdx: 3, hdy: -10.5,
      armF: { e: [6 + stride * 1.5, 11], h: [11 + stride * 2.5, 21 - Math.abs(stride) * 1.2] },
      armB: { e: [-4 - stride * 1.5, 12], h: [1 - stride * 2, 22] },
      legF: { k: [7 + stride * 7, 20 - lift * 2], f: [11 + stride * 13, 40 - lift * 9] },
      legB: { k: [-6 - stride * 7, 20 - lift2 * 2], f: [-11 - stride * 13, 40 - lift2 * 9] },
    };
  },
  walkB(char, w, c, t) {
    const stride = Math.sin(t * Math.PI * 2);
    const lift = Math.max(0, Math.cos(t * Math.PI * 2));
    const lift2 = Math.max(0, -Math.cos(t * Math.PI * 2));
    return {
      hx: 54, hy: 66 + Math.abs(stride) * 1.0, torso: 28, lean: 1 - stride * 0.5, hdx: 2, hdy: -10.4,
      armF: { e: [6.5, 11 + Math.abs(stride) * 0.8], h: [11, 21 + Math.abs(stride)] },
      armB: { e: [-4, 12], h: [2, 22] },
      legF: { k: [6 - stride * 5, 20 - lift * 2], f: [9 - stride * 10 + 2, 40 - lift * 8] },
      legB: { k: [-5 + stride * 5, 20 - lift2 * 2], f: [-8 + stride * 10 + 1, 40 - lift2 * 8] },
    };
  },
  run(char, w, c, t) {
    const stride = Math.sin(t * Math.PI * 2);
    const lift = Math.max(0, Math.cos(t * Math.PI * 2));
    const lift2 = Math.max(0, -Math.cos(t * Math.PI * 2));
    return {
      hx: 55, hy: 66 + Math.abs(stride) * 1.4, torso: 27, lean: 10 + stride * 1.2, hdx: 3, hdy: -10,
      armF: { e: [4 - stride * 6, 7], h: [8 - stride * 13, 8 + Math.abs(stride) * 4] },
      armB: { e: [-4 + stride * 6, 8], h: [-3 + stride * 13, 12 - Math.abs(stride) * 3] },
      legF: { k: [5 + stride * 11, 18 - lift * 4], f: [8 + stride * 20, 34 - lift * 17] },
      legB: { k: [-5 - stride * 11, 18 - lift2 * 4], f: [-8 - stride * 20, 35 - lift2 * 16] },
    };
  },
  crouch(char, w, c, t) {
    return deepMerge(CROUCH, {
      hy: 80 + Math.sin(t * Math.PI * 4) * 0.7,
      armF: { e: [8, 7 + Math.sin(t * Math.PI * 4) * 0.5], h: [13, 14 + Math.sin(t * Math.PI * 4) * 0.8] },
    });
  },
  block(char, w, c, t) {
    const b = Math.sin(t * Math.PI * 2) * 0.5;
    return {
      hx: 53, hy: 67 + b * 0.5, torso: 28, lean: -3, hdx: 1, hdy: -10,
      armF: { e: [10, 9], h: [9 + b * 0.4, -7] },
      armB: { e: [7, 13], h: [10, 0 + b * 0.6] },
      legF: { k: [7, 20], f: [11, 39] }, legB: { k: [-7, 20], f: [-12, 39] },
    };
  },
  blockLow(char, w, c, t) {
    const b = Math.sin(t * Math.PI * 4) * 0.4;
    return deepMerge(CROUCH, {
      hy: 81 + b, torso: 25, lean: -2,
      armF: { e: [10, 7], h: [9 + b, 1] },
      armB: { e: [8, 10], h: [12, 8 + b] },
    });
  },
  win(char, w, c, t) {
    const b = Math.sin(t * Math.PI * 2);
    const b2 = Math.sin(t * Math.PI * 4);
    const style = char.style;
    if (style === 'taekwondo') {
      return { hx: 54, hy: 65 - Math.abs(b) * 2, lean: -1, torso: 28, hdx: 2, armF: { e: [12, -4], h: [22, -16 + b * 2] }, armB: { e: [-10, -2], h: [-20, -12 - b * 2] }, legF: { k: [8, 20], f: [13, 39] }, legB: { k: [-8, 20], f: [-13, 39] } };
    }
    if (style === 'wrestler') {
      return { hx: 54, hy: 66 + b * 1.4, lean: 2, torso: 29, hdx: 3, armF: { e: [12, -8], h: [20, -22 + b2 * 1.5] }, armB: { e: [-12, -8], h: [-20, -22 - b2 * 1.5] }, legF: { k: [10, 20], f: [15, 40] }, legB: { k: [-10, 20], f: [-15, 40] } };
    }
    if (style === 'ninja') {
      return { hx: 52, hy: 66 + b * 0.8, lean: -2, torso: 28, hdx: 2, armF: { e: [10, 8], h: [20, 4 + b2] }, armB: { e: [-12, 4], h: [-20, -6 - b2] }, legF: { k: [8, 20], f: [12, 40] }, legB: { k: [-8, 20], f: [-14, 40] } };
    }
    if (style === 'monk') {
      return { hx: 54, hy: 66 + b * 1.0, lean: 1, torso: 29, hdx: 3, armF: { e: [8, -12], h: [4, -30 + b2] }, armB: { e: [7, -10], h: [8, -28 - b2] }, legF: { k: [7, 20], f: [11, 40] }, legB: { k: [-8, 20], f: [-13, 40] } };
    }
    if (style === 'samurai') {
      return { hx: 54, hy: 66 + b * 0.6, lean: 1, torso: 30, hdx: 3, armF: { e: [12, 6], h: [22, 12 - b2] }, armB: { e: [-8, 10], h: [-2, 20] }, legF: { k: [8, 20], f: [13, 40] }, legB: { k: [-9, 20], f: [-15, 40] } };
    }
    return { hx: 54, hy: 66 + b * 1.2, lean: 0, torso: 29, hdx: 3, armF: { e: [8, -10], h: [12, -29 + b2 * 1.5] }, armB: { e: [-6, 11], h: [2, 21] }, legF: { k: [6, 20], f: [11, 40] }, legB: { k: [-6, 20], f: [-11, 40] } };
  },
  intro(char, w, c, t) {
    const style = char.style;
    const s = Math.sin(t * Math.PI * 2);
    const p = CYCLES.idle(char, w, c, t);
    if (style === 'taekwondo') return deepMerge(p, { armF: { e: [8, 9], h: [16, 12 + s * 2] }, armB: { e: [-8, 8], h: [-8, 16 - s] }, lean: -2 });
    if (style === 'samurai') return deepMerge(p, { armF: { e: [10, 9], h: [20, 16] }, armB: { e: [-2, 10], h: [8, 18 + s] }, hy: 67 + s * 0.6 });
    if (style === 'ninja') return deepMerge(p, { armF: { e: [12, 4], h: [22, 6 + s] }, armB: { e: [-8, 6], h: [-12, 12] } });
    return p;
  },
};

export function getAnimDef(anim) { return ANIMS[anim] || ANIMS.idle; }

export function getFrameCount(anim) { return getAnimDef(anim).frames; }

// Resolve a pose for (anim, frame). Looping anims cycle; one-shot anims clamp at the final pose.
export function getPose(char, anim, frame) {
  const def = getAnimDef(anim);
  const frames = def.frames;
  frame = Math.max(0, Math.min(frames - 1, Math.round(frame)));
  if (CYCLES[anim]) {
    const t = frame / frames;
    const a = t * Math.PI * 2;
    return CYCLES[anim](char, Math.sin(a), Math.cos(a), t);
  }
  if (ATTACKS[anim]) {
    const t = frames <= 1 ? 0 : frame / (frames - 1);
    return sampleKeys(ATTACKS[anim], t);
  }
  if (anim === 'sp_phoenix') {
    const t = frame / (frames - 1);
    // uppercut with bigger rise
    const keys = [
      K(0, { ...CROUCH, armF: { e: [2, 12], h: [4, 18] } }),
      K(0.25, { hx: 55, hy: 74, torso: 27, armF: { e: [9, 6], h: [14, 10] }, legF: { k: [11, 11], f: [14, 28] }, legB: { k: [-11, 11], f: [-13, 28] } }),
      K(0.48, { hx: 57, hy: 60, lean: 5, torso: 28, armF: { e: [13, -5], h: [25, -31] }, armB: { e: [-8, 10], h: [-14, 18] }, legF: { k: [8, 22], f: [15, 44] }, legB: { k: [-8, 21], f: [-16, 43] } }),
      K(0.66, { hx: 57, hy: 60, lean: 5, torso: 28, armF: { e: [13, -5], h: [25, -31] }, armB: { e: [-8, 10], h: [-14, 18] }, legF: { k: [8, 22], f: [15, 44] }, legB: { k: [-8, 21], f: [-16, 43] } }),
      K(0.85, { hx: 55, hy: 64, armF: { e: [10, 2], h: [17, -8] }, armB: { e: [-5, 11], h: [0, 21] } }),
      K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
    ];
    return sampleKeys(keys, t);
  }
  if (anim === 'sp_storm') {
    const t = frame / (frames - 1);
    const keys = [
      K(0, { hx: 50, lean: -5, legF: { k: [6, 8], f: [0, 22] } }),
      K(0.18, { hx: 52, hy: 63, lean: -8, torso: 27, legF: { k: [18, -16], f: [32, -28] }, armF: { e: [-6, 8], h: [-13, 12] }, armB: { e: [9, 8], h: [16, 12] } }),
      K(0.36, { hx: 58, hy: 65, lean: 9, torso: 26, legF: { k: [23, -15], f: [45, -26] }, legB: { k: [-6, 21], f: [-12, 41] }, armF: { e: [-8, 7], h: [-16, 11] }, armB: { e: [12, 2], h: [22, -4] } }),
      K(0.52, { hx: 56, hy: 64, lean: 5, torso: 27, legF: { k: [20, -10], f: [42, -8] }, legB: { k: [-4, 21], f: [-10, 42] }, armF: { e: [8, 8], h: [12, 16] }, armB: { e: [-8, 6], h: [-14, 12] } }),
      K(0.68, { hx: 58, hy: 65, lean: 9, torso: 26, legF: { k: [23, -15], f: [45, -26] }, legB: { k: [-6, 21], f: [-12, 41] }, armF: { e: [-8, 7], h: [-16, 11] }, armB: { e: [12, 2], h: [22, -4] } }),
      K(0.84, { hx: 54, hy: 66, lean: 2, legF: { k: [13, 2], f: [14, 22] } }),
      K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
    ];
    return sampleKeys(keys, t);
  }
  if (anim === 'sp_breaker') {
    const t = frame / (frames - 1);
    const keys = [
      K(0, { lean: -3, armF: { e: [-2, -10], h: [-4, -23] }, armB: { e: [-8, -8], h: [-12, -20] } }),
      K(0.3, { hx: 53, hy: 62, lean: -2, torso: 29, armF: { e: [-2, -14], h: [0, -30] }, armB: { e: [-8, -13], h: [-6, -29] }, legF: { k: [9, 18], f: [12, 36] }, legB: { k: [-9, 18], f: [-12, 36] } }),
      K(0.5, { hx: 56, hy: 78, lean: 8, torso: 26, armF: { e: [14, 6], h: [30, 20] }, armB: { e: [10, 8], h: [24, 22] }, legF: { k: [14, 8], f: [16, 28] }, legB: { k: [-14, 8], f: [-16, 28] }, hdx: 4 }),
      K(0.7, { hx: 56, hy: 78, lean: 8, torso: 26, armF: { e: [14, 6], h: [30, 20] }, armB: { e: [10, 8], h: [24, 22] }, legF: { k: [14, 8], f: [16, 28] }, legB: { k: [-14, 8], f: [-16, 28] }, hdx: 4 }),
      K(0.87, { hx: 54, hy: 70, lean: 3, torso: 28, armF: { e: [10, 8], h: [18, 16] }, armB: { e: [2, 10], h: [8, 18] } }),
      K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
    ];
    return sampleKeys(keys, t);
  }
  if (anim === 'sp_shadow') {
    const t = frame / (frames - 1);
    const keys = [
      K(0, { hx: 52, hy: 70, torso: 27, lean: 4, armF: { e: [-8, 6], h: [-15, 10] }, armB: { e: [8, 9], h: [16, 13] } }),
      K(0.3, { hx: 57, hy: 68, torso: 27, lean: 8, armF: { e: [16, -2], h: [34, -4] }, armB: { e: [-8, 8], h: [-15, 14] }, legF: { k: [12, 17], f: [22, 36] }, legB: { k: [-10, 21], f: [-18, 40] } }),
      K(0.48, { hx: 60, hy: 68, torso: 27, lean: 11, armF: { e: [20, -4], h: [43, -8] }, armB: { e: [-9, 9], h: [-17, 16] }, legF: { k: [14, 17], f: [25, 36] }, legB: { k: [-11, 21], f: [-20, 40] } }),
      K(0.68, { hx: 60, hy: 68, torso: 27, lean: 11, armF: { e: [20, -4], h: [43, -8] }, armB: { e: [-9, 9], h: [-17, 16] }, legF: { k: [14, 17], f: [25, 36] }, legB: { k: [-11, 21], f: [-20, 40] } }),
      K(0.86, { hx: 55, hy: 67, lean: 3, armF: { e: [12, 4], h: [22, 12] } }),
      K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
    ];
    return sampleKeys(keys, t);
  }
  if (anim === 'sp_eclipse') {
    const t = frame / (frames - 1);
    const keys = [
      K(0, { hx: 52, hy: 68, lean: -6, torso: 29, armF: { e: [-10, 2], h: [-18, -4] }, armB: { e: [8, 8], h: [16, 12] } }),
      K(0.26, { hx: 54, hy: 66, lean: -2, torso: 29, armF: { e: [-12, 0], h: [-22, -6] }, armB: { e: [10, 8], h: [20, 12] } }),
      K(0.48, { hx: 60, hy: 66, lean: 11, torso: 28, armF: { e: [18, -4], h: [40, -10] }, armB: { e: [-8, 8], h: [-15, 14] }, legF: { k: [12, 19], f: [23, 39] }, legB: { k: [-12, 21], f: [-21, 41] }, hdx: 5 }),
      K(0.66, { hx: 60, hy: 66, lean: 11, torso: 28, armF: { e: [18, -4], h: [40, -10] }, armB: { e: [-8, 8], h: [-15, 14] }, legF: { k: [12, 19], f: [23, 39] }, legB: { k: [-12, 21], f: [-21, 41] }, hdx: 5 }),
      K(0.86, { hx: 55, hy: 66, lean: 3, armF: { e: [12, 5], h: [24, 13] } }),
      K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
    ];
    return sampleKeys(keys, t);
  }
  // ---- Non-looping utility animations ----
  const t = frames <= 1 ? 0 : frame / (frames - 1);
  switch (anim) {
    case 'jump': {
      const keys = [
        K(0, { hx: 54, hy: 64, lean: 3, torso: 28, hdy: -10, legF: { k: [10, 10], f: [2, 26] }, legB: { k: [-8, 13], f: [-14, 28] }, armF: { e: [8, -4], h: [12, -14] }, armB: { e: [-8, 4], h: [-12, 10] } }),
        K(0.3, { hx: 54, hy: 62, lean: 4, torso: 28, hdy: -10, legF: { k: [12, 8], f: [5, 22] }, legB: { k: [-9, 10], f: [-15, 23] }, armF: { e: [10, 0], h: [17, -8] }, armB: { e: [-8, 5], h: [-14, 12] } }),
        K(0.65, { hx: 54, hy: 64, lean: 1, torso: 29, hdy: -10, legF: { k: [8, 16], f: [12, 34] }, legB: { k: [-8, 16], f: [-14, 32] }, armF: { e: [6, 8], h: [10, 16] }, armB: { e: [-8, 5], h: [-14, 13] } }),
        K(1, { hx: 54, hy: 66, lean: 0, torso: 29, legF: { k: [6, 19], f: [10, 38] }, legB: { k: [-6, 19], f: [-11, 38] }, armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
      ];
      return sampleKeys(keys, t);
    }
    case 'hit': {
      const keys = [
        K(0, { hx: 54, lean: 0 }),
        K(0.3, { hx: 50, hy: 67, lean: -8, torso: 27, hdx: -2, hdy: -9, armF: { e: [11, 5], h: [18, 11] }, armB: { e: [-9, 7], h: [-15, 13] }, legF: { k: [7, 19], f: [10, 39] }, legB: { k: [-5, 21], f: [-12, 40] } }),
        K(0.65, { hx: 51, hy: 67, lean: -6, torso: 28, hdx: 0, armF: { e: [10, 7], h: [16, 14] }, armB: { e: [-7, 9], h: [-11, 16] }, legF: { k: [6, 20], f: [9, 40] }, legB: { k: [-6, 20], f: [-12, 40] } }),
        K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
      ];
      return sampleKeys(keys, t);
    }
    case 'hitHeavy': {
      const keys = [
        K(0, { hx: 54, lean: 0 }),
        K(0.28, { hx: 48, hy: 68, lean: -13, torso: 26, hdx: -4, hdy: -8, armF: { e: [13, 2], h: [23, 5] }, armB: { e: [-11, 4], h: [-20, 8] }, legF: { k: [8, 18], f: [12, 38] }, legB: { k: [-4, 22], f: [-13, 40] } }),
        K(0.64, { hx: 49, hy: 66, lean: -9, torso: 27, hdx: -2, armF: { e: [12, 4], h: [20, 9] }, armB: { e: [-9, 6], h: [-15, 13] }, legF: { k: [7, 20], f: [10, 40] }, legB: { k: [-5, 21], f: [-13, 40] } }),
        K(1, { hx: 52, lean: -2, armF: { e: [8, 9], h: [13, 17] }, armB: { e: [-5, 10], h: [0, 21] } }),
      ];
      return sampleKeys(keys, t);
    }
    case 'airHit': {
      const keys = [
        K(0, { hx: 51, hy: 66, lean: -10, torso: 27, hdx: -2, armF: { e: [12, 2], h: [22, 2] }, armB: { e: [-10, 2], h: [-18, 6] }, legF: { k: [12, 8], f: [24, 16] }, legB: { k: [-6, 14], f: [-10, 26] } }),
        K(0.5, { hx: 49, hy: 63, lean: -14, torso: 26, hdx: -3, armF: { e: [10, -2], h: [20, -6] }, armB: { e: [-12, -2], h: [-22, -4] }, legF: { k: [10, 6], f: [24, 10] }, legB: { k: [-8, 10], f: [-16, 20] } }),
        K(1, { hx: 51, hy: 66, lean: -10, torso: 27, hdx: -2, armF: { e: [12, 2], h: [22, 2] }, armB: { e: [-10, 2], h: [-18, 6] }, legF: { k: [12, 8], f: [24, 16] }, legB: { k: [-6, 14], f: [-10, 26] } }),
      ];
      return sampleKeys(keys, t);
    }
    case 'knockdown':
    case 'thrown': {
      const keys = [
        K(0, { hx: 50, hy: 60, lean: -12, torso: 26, hdx: -3, armF: { e: [11, -2], h: [21, -8] }, armB: { e: [-11, -4], h: [-20, -8] }, legF: { k: [12, 4], f: [26, 4] }, legB: { k: [-4, 12], f: [-4, 26] } }),
        K(0.35, { hx: 54, hy: 80, lean: -20, torso: 14, hdx: -7, hdy: -7, armF: { e: [12, -4], h: [24, -4] }, armB: { e: [-12, -2], h: [-22, 2] }, legF: { k: [12, 2], f: [30, 12] }, legB: { k: [4, 2], f: [22, 15] } }),
        K(0.62, LIE),
        K(1, LIE),
      ];
      return sampleKeys(keys, t);
    }
    case 'ko': {
      return frame === 0 ? P(LIE) : P(deepMerge(LIE, { hy: 100, lean: -27 }));
    }
    case 'getup': {
      const keys = [
        K(0, LIE),
        K(0.3, { hx: 54, hy: 86, lean: -12, torso: 18, hdx: -3, hdy: -9, armF: { e: [10, 10], h: [14, 20] }, armB: { e: [-8, 8], h: [-8, 18] }, legF: { k: [12, 9], f: [20, 20] }, legB: { k: [-10, 10], f: [-14, 22] } }),
        K(0.62, { ...CROUCH }),
        K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
      ];
      return sampleKeys(keys, t);
    }
    case 'lose': {
      const keys = [
        K(0, { hx: 54, hy: 68, armF: { e: [8, 9], h: [13, 17] } }),
        K(0.35, { hx: 53, hy: 78, torso: 24, lean: 3, hdy: -8, armF: { e: [4, 12], h: [6, 22] }, armB: { e: [-4, 12], h: [2, 22] }, legF: { k: [12, 8], f: [14, 26] }, legB: { k: [-12, 8], f: [-14, 26] } }),
        K(0.65, { hx: 53, hy: 84, torso: 21, lean: 6, hdx: 2, hdy: -7, armF: { e: [2, 14], h: [2, 22] }, armB: { e: [-5, 12], h: [-3, 21] }, legF: { k: [14, 7], f: [16, 22] }, legB: { k: [-14, 7], f: [-16, 22] } }),
        K(1, { hx: 53, hy: 84, torso: 20, lean: 8, hdx: 2, hdy: -6, armF: { e: [2, 14], h: [2, 22] }, armB: { e: [-5, 12], h: [-3, 21] }, legF: { k: [14, 7], f: [16, 22] }, legB: { k: [-14, 7], f: [-16, 22] } }),
      ];
      return sampleKeys(keys, t);
    }
    case 'parried': {
      const keys = [
        K(0, { hx: 53, lean: -2 }),
        K(0.35, { hx: 48, hy: 67, lean: -12, torso: 27, hdx: -2, armF: { e: [12, 4], h: [22, 8] }, armB: { e: [-10, 4], h: [-16, 12] }, legF: { k: [6, 20], f: [10, 40] }, legB: { k: [-6, 21], f: [-14, 40] } }),
        K(0.7, { hx: 50, hy: 68, lean: -7, torso: 28, armF: { e: [10, 7], h: [18, 13] }, armB: { e: [-7, 7], h: [-10, 15] } }),
        K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
      ];
      return sampleKeys(keys, t);
    }
    case 'throw': {
      // Grab and hurl: both arms reach forward, then swing down.
      const keys = [
        K(0, { hx: 54, lean: 1, armF: { e: [8, 8], h: [15, 13] }, armB: { e: [3, 9], h: [11, 14] } }),
        K(0.3, { hx: 57, lean: 7, torso: 28, armF: { e: [16, 0], h: [32, -2] }, armB: { e: [12, 2], h: [27, 0] }, legF: { k: [8, 20], f: [14, 40] } }),
        K(0.55, { hx: 56, hy: 62, lean: 1, torso: 28, armF: { e: [12, -8], h: [24, -22] }, armB: { e: [8, -6], h: [18, -18] }, legF: { k: [7, 20], f: [12, 40] } }),
        K(0.8, { hx: 55, hy: 70, lean: 9, torso: 27, armF: { e: [15, 8], h: [28, 18] }, armB: { e: [10, 10], h: [20, 19] } }),
        K(1, { armF: { e: [7, 10], h: [11, 19] }, armB: { e: [-4, 11], h: [2, 22] } }),
      ];
      return sampleKeys(keys, t);
    }
    default:
      return CYCLES.idle(char, 0, 1, 0);
  }
}

// Ordered timeline for multi-hit or special cancel previews (unused by core physics, handy for UI/debug).
export function getAnimFrames(anim) { return getAnimDef(anim).frames; }
