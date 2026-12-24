// Renders a single pose of a fighter as original 16-bit style pixel art onto a 120x132 buffer.
import { clamp } from './engine.js';

const DEF_BUILD = { arm: 5, leg: 6.5, torso: 16, head: 15, hand: 6, foot: 8, shoulder: 4 };

export function shade(hex, f) {
  if (!hex || hex[0] !== '#') return hex;
  let r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  if (hex.length === 4) { r = parseInt(hex[1] + hex[1], 16); g = parseInt(hex[2] + hex[2], 16); b = parseInt(hex[3] + hex[3], 16); }
  if (f <= 0) { r = Math.round(r * (1 + f)); g = Math.round(g * (1 + f)); b = Math.round(b * (1 + f)); }
  else { r = Math.round(r + (255 - r) * f); g = Math.round(g + (255 - g) * f); b = Math.round(b + (255 - b) * f); }
  const h = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

function R(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

// Chunky pixel line: stamps square brushes along the segment.
function thick(ctx, x1, y1, x2, y2, t, color) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len));
  const s = Math.max(1, Math.round(t));
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    ctx.fillRect(Math.round(x1 + dx * u - s / 2), Math.round(y1 + dy * u - s / 2), s, s);
  }
}

function bone(ctx, ax, ay, bx, by, t, color, outline) {
  thick(ctx, ax, ay, bx, by, t + 2, outline);
  thick(ctx, ax, ay, bx, by, t, color);
}

function vadd(p, off) { return { x: p.x + off[0], y: p.y + off[1] }; }

function norm(dx, dy) {
  const l = Math.hypot(dx, dy) || 1;
  return { x: dx / l, y: dy / l };
}

function ribbon(ctx, ax, ay, dx, dy, len, width, color, wave, phase, outline) {
  const n = 5;
  let px = ax, py = ay;
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    const nx = ax + dx * len * u;
    const ny = ay + dy * len * u + Math.sin(u * 3.6 + phase) * wave * u;
    const w = width * (1 - 0.35 * u);
    thick(ctx, px, py, nx, ny, w + 2, outline);
    thick(ctx, px, py, nx, ny, w, color);
    px = nx; py = ny;
  }
}

function hashPhase(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 97;
  return h * 0.13;
}

function drawClothBack(ctx, char, pose, sx, sy, hc, hw, hh, t) {
  const L = char.look, O = L.outline;
  const phase = hashPhase(char.id) + t * 6.283;
  const w1 = Math.sin(phase * 2) * 1.8;
  if (L.cape) {
    ribbon(ctx, sx - 3, sy + 3, -0.55, 0.95, 34, 8, L.cape, 3.2, phase, O);
    ribbon(ctx, sx - 1, sy + 2, -0.22, 1.0, 31, 7, shade(L.cape, -0.15), 2.6, phase + 0.7, O);
    ribbon(ctx, sx - 6, sy + 4, -0.85, 0.75, 30, 7, L.cape, 3.6, phase + 1.3, O);
  }
  if (L.scarf) {
    ribbon(ctx, sx - 4, sy + 5, -1.0, 0.25, 25, 5, L.scarf, 3.4, phase, O);
    ribbon(ctx, sx - 4, sy + 6, -0.85, 0.65, 19, 4, shade(L.scarf, -0.18), 3.0, phase + 0.9, O);
  }
  switch (char.id) {
    case 'kaito':
      ribbon(ctx, hc.x - hw / 2, hc.y - 3, -1.0, 0.22 + w1 * 0.03, 16, 2.5, L.accent, 2.6, phase, O);
      ribbon(ctx, hc.x - hw / 2, hc.y - 2, -0.9, 0.55 + w1 * 0.03, 13, 2.2, shade(L.accent, -0.15), 2.2, phase + 0.8, O);
      break;
    case 'rina': {
      // long swaying ponytail
      const ax = hc.x - hw / 2 + 1, ay = hc.y - 4;
      ribbon(ctx, ax, ay, -0.55, 0.8, 27, 6, L.hair, 2.8, phase, O);
      ribbon(ctx, ax, ay, -0.55, 0.8, 17, 3, shade(L.hair, 0.22), 2.2, phase, null);
      // hair tie
      R(ctx, ax - 3, ay - 2, 3, 5, L.accent);
      break;
    }
    case 'mei':
      ribbon(ctx, sx - hw * 0.3, sy + 4, -0.5, 0.85, 16, 2.5, L.accent, 2.4, phase, O);
      ribbon(ctx, sx - hw * 0.3, sy + 4, -0.25, 0.95, 13, 2.2, shade(L.accent, 0.2), 2.0, phase + 1, O);
      break;
    case 'kofi':
      ribbon(ctx, hc.x - hw / 2, hc.y - 5, -0.8, 0.55, 16, 3.2, L.accent, 2.6, phase, O);
      break;
    case 'dante':
      ribbon(ctx, sx - 5, sy + 7, -0.7, 0.7, 13, 2.2, L.accent, 2.2, phase, O);
      break;
    case 'zara':
      ribbon(ctx, hc.x - hw / 2, hc.y - 4, -0.65, 0.72, 24, 5, L.hair, 2.8, phase, O);
      ribbon(ctx, hc.x - hw / 2, hc.y - 2, -0.95, 0.35, 16, 2.4, L.accent, 2.4, phase + 0.6, O);
      break;
    default: break;
  }
}

function drawLeg(ctx, char, pose, hip, leg, isBack) {
  const L = char.look, B = { ...DEF_BUILD, ...(char.build || {}) }, O = L.outline;
  const legColor = L.leg || L.bottom;
  const color = isBack ? shade(legColor, -0.22) : legColor;
  const hipP = { x: hip.x + (isBack ? -2.5 : 2.5), y: hip.y + 1 };
  const knee = vadd(hip, leg.k);
  const ankle = vadd(hip, leg.f);
  bone(ctx, hipP.x, hipP.y, knee.x, knee.y, B.leg + 1.5, color, O);
  bone(ctx, knee.x, knee.y, ankle.x, ankle.y, B.leg, color, O);
  // knee pad / cloth crease
  if (isBack) R(ctx, knee.x - 2, knee.y - 2, 4, 3, shade(color, -0.15));
  else R(ctx, knee.x - 2, knee.y - 2, 3, 2, shade(color, 0.16));
  // boot
  const dir = norm(ankle.x - knee.x, ankle.y - knee.y);
  let toe;
  if (ankle.y >= 97) toe = { x: ankle.x + B.foot, y: ankle.y + 1 };
  else toe = { x: ankle.x + dir.x * B.foot, y: ankle.y + dir.y * B.foot };
  const bootColor = isBack ? shade(L.boot, -0.2) : L.boot;
  bone(ctx, ankle.x, ankle.y, toe.x, toe.y, B.foot - 1.5, bootColor, O);
  // sole highlight & toe cap
  R(ctx, Math.min(ankle.x, toe.x) - 0.5, Math.max(ankle.y, toe.y) + 1.5, Math.abs(toe.x - ankle.x) + 3, 1.5, shade(bootColor, 0.25));
  if (!isBack) R(ctx, Math.max(ankle.x, toe.x) - 2, Math.min(ankle.y, toe.y) - 1.5, 2.5, 3, L.accent);
}

function drawArm(ctx, char, shoulder, arm, isBack) {
  const L = char.look, B = { ...DEF_BUILD, ...(char.build || {}) }, O = L.outline;
  const armColorBase = L.arm || L.top;
  const color = isBack ? shade(armColorBase, -0.22) : armColorBase;
  const S = { x: shoulder.x + (isBack ? -1.5 : 2), y: shoulder.y + 1.5 };
  const elbow = vadd(S, arm.e);
  const hand = vadd(S, arm.h);
  bone(ctx, S.x, S.y, elbow.x, elbow.y, B.arm + 0.6, color, O);
  const foreColor = L.sleeve === false ? (isBack ? shade(L.skin, -0.14) : L.skin) : color;
  bone(ctx, elbow.x, elbow.y, hand.x, hand.y, B.arm - 0.3, foreColor, O);
  // wrist wrap
  const wr = norm(hand.x - elbow.x, hand.y - elbow.y);
  R(ctx, hand.x - wr.x * 4 - 2.5, hand.y - wr.y * 4 - 2.5, 4, 3.5, isBack ? shade(L.accent || L.glove, -0.25) : (L.accent || L.glove));
  // fist / glove
  const hc = isBack ? shade(L.glove, -0.2) : L.glove;
  R(ctx, hand.x - B.hand / 2 - 1, hand.y - B.hand / 2 - 1, B.hand + 2, B.hand + 2, O);
  R(ctx, hand.x - B.hand / 2, hand.y - B.hand / 2, B.hand, B.hand, hc);
  if (!isBack) R(ctx, hand.x - 1, hand.y - B.hand / 2, 2.5, 2, shade(hc, 0.28));
  return hand;
}

function drawHead(ctx, char, hc, hw, hh, t) {
  const L = char.look, O = L.outline;
  const x = hc.x, y = hc.y, id = char.id;
  const half = hw / 2, hh2 = hh / 2;
  // face base
  R(ctx, x - half - 1.5, y - hh2 - 1.5, hw + 3, hh + 3, O);
  R(ctx, x - half, y - hh2, hw, hh, L.skin);
  R(ctx, x - half + 1, y + hh2 - 3.5, hw - 2.5, 3.5, shade(L.skin, -0.15));
  // ear
  R(ctx, x - half - 0.5, y + 0.5, 2.5, 4, shade(L.skin, -0.08));

  // --- character specific hair / helmets ---
  if (id === 'kaito') {
    R(ctx, x - half - 1, y - hh2 - 2.5, hw + 1, 7, L.hair);
    R(ctx, x - half - 3, y - hh2 - 2, 3.5, 4, O); R(ctx, x - half - 2, y - hh2 - 1.5, 2.5, 3, L.hair);
    R(ctx, x + half - 6, y - hh2 - 4, 4, 5, L.hair);
    R(ctx, x + 1, y - hh2 - 5, 3.5, 5, L.hair);
    R(ctx, x - half - 2, y - hh2 + 1, 4.5, hh - 8, L.hair);
    // headband + knot
    R(ctx, x - half - 1.5, y - hh2 + 4.5, hw + 2.5, 3.5, L.accent);
    R(ctx, x - half - 3.5, y - hh2 + 4.5, 3.5, 4, O); R(ctx, x - half - 3, y - hh2 + 5, 2.5, 3, shade(L.accent, 0.15));
    // eyes
    R(ctx, x + 0.5, y, 2.2, 2.2, O); R(ctx, x + 4, y, 2.5, 2.2, O);
    R(ctx, x + 4.5, y + 0.5, 1, 1, '#ffffff');
    R(ctx, x - 0.5, y - 2.5, 3.2, 1.2, L.hair); R(ctx, x + 3.5, y - 2.5, 3.5, 1.2, L.hair);
    R(ctx, x + 2.5, y + 5, 4, 1.2, '#7b3a3a');
  } else if (id === 'rina') {
    R(ctx, x - half - 1, y - hh2 - 2, hw + 1, 6.5, L.hair);
    R(ctx, x - half - 2.5, y - hh2, 4.5, hh - 4, L.hair);
    R(ctx, x + half - 5, y - hh2 + 1, 4.5, 5.5, L.hair); // bangs
    R(ctx, x - 1, y - hh2 - 2.5, 4, 2.5, shade(L.hair, 0.22));
    // hair pin
    R(ctx, x + half - 5.5, y - hh2 + 3.5, 5, 1.8, L.accent);
    // eyes (larger, teal iris)
    R(ctx, x + 0, y, 3, 2.6, '#2a1630'); R(ctx, x + 4, y, 3, 2.6, '#2a1630');
    R(ctx, x + 1, y + 0.6, 1.4, 1.4, L.accent); R(ctx, x + 5, y + 0.6, 1.4, 1.4, L.accent);
    R(ctx, x - 0.5, y - 2.4, 3.6, 1, L.hair); R(ctx, x + 3.8, y - 2.4, 3.6, 1, L.hair);
    R(ctx, x + 2.5, y + 5, 3.8, 1.2, L.accent);
  } else if (id === 'bruiser') {
    // bald head, shine, heavy brow and beard
    R(ctx, x - 2, y - hh2 + 1, 5, 2, shade(L.skin, 0.22));
    R(ctx, x - half + 2, y + 1, hw - 2.5, hh2 - 0.5, L.hair);
    R(ctx, x + 1, y + 2.5, 5, 3.5, shade(L.skin, -0.12));
    R(ctx, x + 2.5, y + 4.5, 4, 1.2, '#40241e');
    R(ctx, x - 1, y - 2.8, 5, 2, L.hair); R(ctx, x + 4.5, y - 2.8, 4, 2, L.hair);
    R(ctx, x + 1, y, 3, 2, O); R(ctx, x + 5.5, y, 2.8, 2, O);
    // scar
    R(ctx, x - 2.5, y - 1.5, 1.2, 5, L.accent);
  } else if (id === 'sora') {
    // ninja hood + mask
    R(ctx, x - half - 2.5, y - hh2 - 2.5, hw + 4, 7, L.hair);
    R(ctx, x - half - 3, y - hh2, 5.5, hh - 3, L.hair);
    R(ctx, x + half - 4, y - hh2 - 1, 5.5, 6.5, L.hair);
    R(ctx, x - 3, y - hh2 - 2, 5, 2, L.top2);
    // metal forehead protector
    R(ctx, x - half - 1, y - hh2 + 4, hw + 2, 4.5, L.outline);
    R(ctx, x - half, y - hh2 + 5, hw, 3, L.metal);
    R(ctx, x - 1, y - hh2 + 5.5, 2, 2, L.accent);
    // eyes
    R(ctx, x, y + 0.5, 3, 2.2, O); R(ctx, x + 4.5, y + 0.5, 3, 2.2, O);
    R(ctx, x + 1, y + 1, 1.2, 1.2, '#d7f6ff'); R(ctx, x + 5.2, y + 1, 1.2, 1.2, '#d7f6ff');
    // mask
    R(ctx, x - half, y + 3.3, hw, hh2 - 3, L.mask);
    R(ctx, x - half + 1, y + 4, hw - 2, 1.5, shade(L.mask, 0.2));
  } else if (id === 'mei') {
    // hair buns
    R(ctx, x - half - 4, y - hh2 - 1, 6.5, 6.5, O); R(ctx, x - half - 3, y - hh2, 4.5, 4.5, L.hair);
    R(ctx, x + half - 3.5, y - hh2 - 3.5, 6.5, 6.5, O); R(ctx, x + half - 2.5, y - hh2 - 2.5, 4.5, 4.5, L.hair);
    R(ctx, x - half - 5, y - hh2 + 1, 8, 1.8, L.accent); // hairpin
    R(ctx, x - half - 1, y - hh2 - 2, hw + 1, 6, L.hair);
    R(ctx, x - half - 2.5, y - hh2, 4.5, hh - 5, L.hair);
    R(ctx, x + half - 5.5, y - hh2 + 1.5, 5, 4.5, L.hair);
    R(ctx, x - 1, y - hh2 - 2.5, 4, 2.5, shade(L.hair, 0.2));
    R(ctx, x + 0, y, 2.8, 2.3, O); R(ctx, x + 4.3, y, 2.8, 2.3, O);
    R(ctx, x + 0.7, y + 0.6, 1.2, 1.2, '#fff3c4'); R(ctx, x + 5, y + 0.6, 1.2, 1.2, '#fff3c4');
    R(ctx, x - 0.5, y - 2.4, 3.5, 1, L.hair); R(ctx, x + 4, y - 2.4, 3.5, 1, L.hair);
    R(ctx, x + 2.5, y + 5, 3.5, 1.5, '#b53b54');
  } else if (id === 'dante') {
    // wild orange hair
    R(ctx, x - half - 1, y - hh2 - 3, hw + 2, 7, L.hair);
    R(ctx, x - half - 2, y - hh2 - 4, 4, 5, L.hair);
    R(ctx, x - 2, y - hh2 - 6, 4.5, 6, L.hair);
    R(ctx, x + half - 5, y - hh2 - 5, 4, 6, L.hair);
    R(ctx, x - half - 2.5, y - hh2, 4.5, 8, L.hair);
    R(ctx, x - 1, y - hh2 - 3, 4, 2, shade(L.hair, 0.3));
    R(ctx, x + 0.3, y - 0.3, 2.8, 2.2, O); R(ctx, x + 4.3, y - 0.3, 3, 2.2, O);
    R(ctx, x + 4.8, y + 0.2, 1.2, 1.2, L.accent);
    R(ctx, x - 0.5, y - 2.9, 4, 1.4, L.hair); R(ctx, x + 4, y - 2.9, 4, 1.4, L.hair);
    R(ctx, x + 2, y + 4.6, 5, 1.6, '#f4ead7'); // grin
  } else if (id === 'kofi') {
    // golden headwrap
    R(ctx, x - half - 1.5, y - hh2 - 3, hw + 3, 7, L.outline);
    R(ctx, x - half - 0.5, y - hh2 - 2, hw + 1, 5.5, L.headwrap || L.accent);
    R(ctx, x - half, y - hh2, hw, 2, shade(L.headwrap || L.accent, 0.28));
    R(ctx, x - half - 3.5, y - hh2 - 1.5, 3.5, 4, L.outline); R(ctx, x - half - 2.5, y - hh2 - 0.5, 2.5, 3, L.accent);
    // short beard
    R(ctx, x - half + 1.5, y + 3, hw - 2.5, hh2 - 1, L.hair);
    R(ctx, x + 2, y + 4.5, 4.5, 2, shade(L.skin, -0.12));
    R(ctx, x + 3, y + 5.3, 3.2, 1.1, '#2a1512');
    R(ctx, x + 0.2, y - 0.5, 3, 2.2, O); R(ctx, x + 4.3, y - 0.5, 3, 2.2, O);
    R(ctx, x + 4.8, y, 1.2, 1.2, '#fff3c4');
    R(ctx, x - 0.5, y - 2.8, 4, 1.4, L.hair); R(ctx, x + 4, y - 2.8, 4, 1.4, L.hair);
  } else if (id === 'kurogane') {
    // samurai helmet with golden horns
    const G = L.gold || L.accent;
    R(ctx, x - 4, y - hh2 - 7, 3.5, 6, O); R(ctx, x - 3, y - hh2 - 6, 2, 5, G);
    R(ctx, x + half - 6, y - hh2 - 6.5, 3.5, 6, O); R(ctx, x + half - 5, y - hh2 - 5.5, 2, 5, G);
    R(ctx, x - half - 3, y - hh2 - 3, hw + 5, 9, O);
    R(ctx, x - half - 2, y - hh2 - 2, hw + 3, 7, L.metal);
    R(ctx, x - half - 1, y - hh2 - 1, hw - 4, 2, shade(L.metal, 0.3));
    R(ctx, x - half - 2.5, y - hh2 + 4, hw + 4, 2.5, G); // gold brow trim
    // face mask
    R(ctx, x - half, y - hh2 + 6.3, hw, hh2 + 1, L.outline);
    R(ctx, x - half + 1, y - hh2 + 7, hw - 2, hh2 - 1.5, L.mask);
    R(ctx, x - half + 1, y + 1, hw - 2, 1.2, shade(L.mask, 0.28));
    // glowing eyes
    R(ctx, x + 0.2, y - 1, 3.4, 2, L.aura); R(ctx, x + 4.8, y - 1, 3, 2, L.aura);
    R(ctx, x + 1, y - 0.5, 1.2, 1, '#fff2b0'); R(ctx, x + 5.5, y - 0.5, 1.2, 1, '#fff2b0');
    // jaw plates
    R(ctx, x - half - 1, y + hh2 - 3, 4, 4.5, L.metal);
    R(ctx, x + half - 3.5, y + hh2 - 3, 4, 4.5, L.metal);
    R(ctx, x - half, y + 4.2, hw, 1.4, G);
  } else if (id === 'zara') {
    // spiky bangs + golden Muay Thai mongkol headband
    R(ctx, x - half - 1, y - hh2 - 2.5, hw + 1.5, 6.5, L.hair);
    R(ctx, x - half - 2.5, y - hh2, 4.5, hh - 5, L.hair);
    R(ctx, x + half - 5, y - hh2 + 0.5, 4.5, 5, L.hair);
    R(ctx, x - half - 1.5, y - hh2 + 3.8, hw + 3, 3.2, O);
    R(ctx, x - half - 0.5, y - hh2 + 4.3, hw + 1, 2.2, L.headwrap || L.accent);
    R(ctx, x + 0.5, y, 2.8, 2.4, O); R(ctx, x + 4.3, y, 2.8, 2.4, O);
    R(ctx, x + 1.2, y + 0.6, 1.2, 1.2, L.accent); R(ctx, x + 5, y + 0.6, 1.2, 1.2, L.accent);
    R(ctx, x - 0.5, y - 2.5, 3.5, 1.2, L.hair); R(ctx, x + 3.8, y - 2.5, 3.5, 1.2, L.hair);
    R(ctx, x + 2.5, y + 5, 4, 1.3, '#8a2b3a');
  } else if (id === 'vex') {
    // swept cyber hair + glowing neon visor
    R(ctx, x - half - 2, y - hh2 - 3, hw + 3, 7.5, L.hair);
    R(ctx, x - half - 1, y - hh2 - 5, 5, 4, L.hair);
    R(ctx, x + 1, y - hh2 - 4.5, 6, 4.5, L.hair);
    R(ctx, x - 1, y - hh2 - 2.5, 5, 2, shade(L.metal, 0.25));
    // glowing visor bar across eyes
    R(ctx, x - 1, y - 1.2, half + 2.2, 4, O);
    R(ctx, x - 0.2, y - 0.4, half + 0.8, 2.4, L.aura);
    R(ctx, x + 1.5, y, 3, 1, '#e8fbff');
    R(ctx, x + 2.5, y + 5, 4, 1.2, '#4a2b2b');
  } else if (id === 'boris') {
    // frosted fur cap/brow + thick white-grey beard
    R(ctx, x - half - 2, y - hh2 - 3.5, hw + 4, 7.5, O);
    R(ctx, x - half - 1, y - hh2 - 2.5, hw + 2, 5.5, L.hair);
    R(ctx, x - half, y - hh2 - 1.5, hw, 2, '#f0f7ff');
    R(ctx, x - half + 1.5, y + 1.5, hw - 2, hh2 + 0.5, L.hair);
    R(ctx, x + 1.5, y + 3, 5, 2.6, shade(L.skin, -0.1));
    R(ctx, x + 2.5, y + 4.8, 4, 1.2, '#5a3a35');
    R(ctx, x - 0.5, y - 2.5, 4.2, 1.8, L.hair); R(ctx, x + 4.2, y - 2.5, 4, 1.8, L.hair);
    R(ctx, x + 0.8, y, 2.8, 2, O); R(ctx, x + 5.2, y, 2.6, 2, O);
    R(ctx, x + 5.7, y + 0.4, 1, 1, L.aura);
  } else if (id === 'lyra') {
    // hooded violet acrobat + half mask + bright eyes
    R(ctx, x - half - 3, y - hh2 - 3, hw + 4.5, 8, L.top);
    R(ctx, x - half - 3.5, y - hh2 - 1, 5.5, hh - 2, L.top);
    R(ctx, x + half - 4.5, y - hh2 - 1, 5, 6, L.hair);
    R(ctx, x - half - 1, y - hh2 + 3.5, hw + 1, 1.5, L.accent);
    R(ctx, x + 0.2, y + 0.2, 3, 2.4, O); R(ctx, x + 4.5, y + 0.2, 3, 2.4, O);
    R(ctx, x + 1, y + 0.8, 1.3, 1.3, L.accent); R(ctx, x + 5.3, y + 0.8, 1.3, 1.3, L.accent);
    R(ctx, x - half, y + 3.4, hw, hh2 - 3, L.mask);
    R(ctx, x - half + 1, y + 4.2, hw - 2, 1.3, shade(L.accent, -0.1));
  }
}

function drawExtras(ctx, char, pose, sx, sy, hip, B) {
  const L = char.look, O = L.outline;
  const id = char.id;
  if (id === 'bruiser') {
    // iron shoulder pad on back arm
    const px = sx - 7, py = sy - 1;
    R(ctx, px - 1.5, py - 1.5, 11, 9, O);
    R(ctx, px, py, 8, 6, L.metal);
    R(ctx, px + 1, py + 1, 4, 1.5, shade(L.metal, 0.35));
    R(ctx, px, py + 4.5, 8, 1.5, L.accent);
  }
  if (id === 'boris') {
    // frosted fur shoulder mantle
    R(ctx, sx - 8, sy - 3, 18, 9, O);
    R(ctx, sx - 7, sy - 2, 16, 7, L.hair);
    R(ctx, sx - 6, sy - 2, 14, 2.5, '#f2f9ff');
    R(ctx, sx - 6, sy + 3.5, 14, 1.5, L.accent);
  }
  if (id === 'vex') {
    // neon cyber shoulder node
    R(ctx, sx - 5, sy - 2, 11, 7, O);
    R(ctx, sx - 4, sy - 1, 9, 5, L.metal);
    R(ctx, sx - 2, sy + 1, 6, 1.8, L.aura);
  }
  if (id === 'kurogane') {
    const G = L.gold || L.accent;
    // layered shoulder plates (front)
    R(ctx, sx - 4, sy - 3, 15, 10, O);
    R(ctx, sx - 3, sy - 2, 13, 8, L.metal);
    R(ctx, sx - 1, sy - 2, 9, 2, shade(L.metal, 0.32));
    R(ctx, sx - 3, sy + 4, 13, 2, G);
    R(ctx, sx - 3, sy + 3, 2, 3, G);
    // samurai tasset (armored skirt)
    const fx = hip.x - 8, fy = hip.y - 1;
    R(ctx, fx, fy, 20, 11, O);
    R(ctx, fx + 1, fy + 1, 18, 9, L.metal);
    R(ctx, fx + 1, fy + 7, 18, 2, G);
    R(ctx, fx + 7, fy + 1, 2, 6, shade(L.metal, -0.25));
    R(ctx, fx + 13, fy + 1, 2, 6, shade(L.metal, -0.25));
  }
}

// Main pose drawing entry. ctx should be a fresh low-resolution frame canvas (120x132).
export function drawPose(ctx, char, pose, anim, t, frame) {
  const L = char.look, B = { ...DEF_BUILD, ...(char.build || {}) }, O = L.outline;
  // Defaults mirror the BASE pose so partially-authored cycle poses can never yield NaN joints.
  const hx = pose.hx ?? 54, hy = pose.hy ?? 66, lean = pose.lean ?? 0, torso = pose.torso ?? 29;
  const hip = { x: hx, y: hy };
  const sw = { x: hx + lean, y: hy - torso };
  const hc = { x: sw.x + (pose.hdx ?? 3), y: sw.y + (pose.hdy ?? -10.5) };
  const hw = B.head, hh = B.head + 1.5;
  const phase = hashPhase(char.id) + t * 6.283;

  // 0) cloth / hair / cape behind the body
  drawClothBack(ctx, char, pose, sw.x, sw.y, hc, hw, hh, t);

  // 1) back leg
  drawLeg(ctx, char, pose, hip, pose.legB, true);

  // 2) back arm
  drawArm(ctx, char, { x: sw.x - 2, y: sw.y + 2 }, pose.armB, true);

  // 3) torso
  bone(ctx, hip.x, hip.y, sw.x, sw.y, B.torso, L.top, O);
  // chest / jacket lapel detail
  thick(ctx, sw.x + 2.5, sw.y + 4, hip.x + 2.5 + lean * 0.15, hip.y - 5, Math.max(3, B.torso * 0.26), L.top2);
  // shading on back side of torso
  thick(ctx, hip.x - B.torso * 0.32, hip.y - 3, sw.x - B.torso * 0.32, sw.y + 4, 2.5, shade(L.top, -0.2));
  // belt / sash
  thick(ctx, hip.x - B.torso / 2 - 1.5, hip.y - 1.5, hip.x + B.torso / 2 + 1.5, hip.y - 1.5, 5, O);
  thick(ctx, hip.x - B.torso / 2 - 1, hip.y - 1.5, hip.x + B.torso / 2 + 1, hip.y - 1.5, 3.4, L.belt);
  R(ctx, hip.x + B.torso * 0.18, hip.y - 3, 3, 3.5, shade(L.belt, 0.25));

  // 4) front leg
  drawLeg(ctx, char, pose, hip, pose.legF, false);

  // 5) neck + head
  bone(ctx, sw.x + 1, sw.y + 1, hc.x - 1, hc.y + hh * 0.35, 4.5, shade(L.skin, -0.1), O);
  drawHead(ctx, char, hc, hw, hh, t);

  // 6) shoulder & sleeve accents
  if (L.shoulderPad) {
    R(ctx, sw.x - 5, sw.y - 2, 12, 5, O);
    R(ctx, sw.x - 4, sw.y - 1, 10, 3, L.shoulderPad);
  }

  // 7) front arm
  const frontHand = drawArm(ctx, char, { x: sw.x + 3, y: sw.y + 2.5 }, pose.armF, false);

  // 8) extras that overlay arms/torso
  drawExtras(ctx, char, pose, sw.x, sw.y, hip, B);

  // small motion glint at collar for a couple of characters
  if ((char.id === 'kaito' || char.id === 'mei') && (anim === 'idle' || anim === 'intro' || anim === 'win')) {
    const glint = Math.sin(phase) > 0.55;
    if (glint) R(ctx, sw.x + 3, sw.y + 2, 2, 2, shade(L.accent, 0.55));
  }
  return { frontHand, head: hc, shoulder: sw, hip };
}

// Draw a larger, self-contained portrait inside an arbitrary canvas (used by character select).
export function paintPortrait(canvas, char, frameCanvas, options = {}) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const L = char.look;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);
  // background burst in character colors
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, shade(L.aura, -0.62));
  g.addColorStop(0.55, shade(L.aura, -0.82));
  g.addColorStop(1, '#0b0a14');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = 0.22; ctx.fillStyle = L.aura;
  const cx = W / 2, cy = H * 0.46;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + (options.phase || 0);
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a - 0.12) * W, cy + Math.sin(a - 0.12) * H);
    ctx.lineTo(cx + Math.cos(a + 0.12) * W, cy + Math.sin(a + 0.12) * H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 0.3; ctx.strokeStyle = L.aura; ctx.lineWidth = Math.max(1, W * 0.012);
  ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, W - ctx.lineWidth * 2, H - ctx.lineWidth * 2);
  ctx.globalAlpha = 1;
  if (!frameCanvas) return;
  const srcW = options.srcW || 120, srcH = options.srcH || 132;
  const sx = options.sx ?? 0, sy = options.sy ?? 0;
  const scale = options.scale || Math.min(W / srcW, H / srcH) * 1.05;
  const dw = srcW * scale, dh = srcH * scale;
  ctx.drawImage(frameCanvas, sx, sy, srcW, srcH, (W - dw) / 2 + (options.ox || 0), (H - dh) / 2 + (options.oy || 0), dw, dh);
}
