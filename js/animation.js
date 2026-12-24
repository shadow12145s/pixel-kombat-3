// Sprite cache + fighter animation state resolver + public rendering API.
import { clamp, makeCanvas, VIEW_W, VIEW_H } from './engine.js';
import { getAnimDef, getPose, ANIMS } from './animPoses.js';
import { drawPose, paintPortrait, shade } from './animDraw.js';

export const SPR_W = 120, SPR_H = 132, SPR_OX = 56, SPR_OY = 106, SPR_SCALE = 1.55;
export const ANIM_NAMES = Object.keys(ANIMS);

const cache = new Map();
let cacheLimit = 460;

export function setAnimCacheLimit(n) { cacheLimit = n; while (cache.size > cacheLimit) cache.delete(cache.keys().next().value); }
export function clearAnimCache() { cache.clear(); }

export function getFrameCanvas(char, anim, frame) {
  const def = getAnimDef(anim);
  const f = clamp(Math.round(frame), 0, def.frames - 1);
  const key = char.id + ':' + anim + ':' + f;
  let c = cache.get(key);
  if (c) {
    // refresh LRU position
    cache.delete(key); cache.set(key, c);
    return c;
  }
  c = makeCanvas(SPR_W, SPR_H);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const t = def.loop ? f / def.frames : (def.frames <= 1 ? 0 : f / (def.frames - 1));
  const pose = getPose(char, anim, f);
  drawPose(ctx, char, pose, anim, t, f);
  cache.set(key, c);
  while (cache.size > cacheLimit) cache.delete(cache.keys().next().value);
  return c;
}

export function drawFighterFrame(ctx, char, anim, frame, x, y, facing = 1, opts = {}) {
  const c = getFrameCanvas(char, anim, frame);
  const scale = opts.scale || SPR_SCALE;
  const sx = x + (opts.shakeX || 0), sy = y + (opts.shakeY || 0);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.translate(Math.round(sx), Math.round(sy));
  ctx.scale(facing * scale, scale);
  if (opts.rotate) ctx.rotate(opts.rotate);
  ctx.drawImage(c, -SPR_OX - (opts.camShakeX || 0), -SPR_OY - (opts.camShakeY || 0));
  ctx.restore();
}

// Determine which animation and frame a Fighter should display right now.
export function pickFighterAnim(f) {
  const def = (a) => getAnimDef(a);
  const seqFrame = (a, speedScale = 1) => {
    const d = def(a);
    const elapsed = f.stateTime * 60 * (d.speed * speedScale) / 60;
    return d.loop ? Math.floor(elapsed) % d.frames : Math.min(d.frames - 1, Math.floor(elapsed));
  };
  switch (f.state) {
    case 'idle':
      return { anim: 'idle', frame: Math.floor(f.animTime * def('idle').speed) % def('idle').frames };
    case 'walk': {
      const a = f.walkDir < 0 ? 'walkB' : 'walkF';
      const d = def(a);
      return { anim: a, frame: Math.floor(f.animTime * d.speed) % d.frames };
    }
    case 'run': {
      const d = def('run');
      return { anim: 'run', frame: Math.floor(f.animTime * d.speed) % d.frames };
    }
    case 'crouch': {
      const d = def('crouch');
      return { anim: 'crouch', frame: Math.floor(f.animTime * d.speed) % d.frames };
    }
    case 'block': {
      const a = f.crouching ? 'blockLow' : 'block';
      const d = def(a);
      return { anim: a, frame: Math.floor(f.animTime * d.speed) % d.frames };
    }
    case 'air': {
      if (f.attack) {
        const mv = f.attack.move;
        const total = mv.startup + mv.active + mv.recovery;
        const prog = clamp(f.attack.frame / Math.max(1, total - 1), 0, 1);
        const d = def(mv.anim);
        return { anim: mv.anim, frame: Math.min(d.frames - 1, Math.floor(prog * d.frames)) };
      }
      // choose lift-off / apex / falling pose
      let frame = 0;
      if (f.vy < -520) frame = 0;
      else if (f.vy < -120) frame = 1;
      else if (f.vy < 260) frame = 2;
      else frame = 3;
      return { anim: 'jump', frame };
    }
    case 'attack':
    case 'throw': {
      if (!f.attack) return { anim: 'idle', frame: 0 };
      const mv = f.attack.move;
      const total = mv.startup + mv.active + mv.recovery;
      const prog = clamp(f.attack.frame / Math.max(1, total - 1), 0, 1);
      const d = def(mv.anim);
      return { anim: mv.anim, frame: Math.min(d.frames - 1, Math.floor(prog * d.frames)) };
    }
    case 'hitstun': {
      if (!f.grounded) return { anim: 'airHit', frame: Math.floor(f.stateTime * 60 * 0.16) % def('airHit').frames };
      const a = f.hitAnim || 'hit';
      const d = def(a);
      const elapsed = f.stateTime * 60 * 0.55;
      // recoil, hold, then settle only near the end of hitstun
      if (f.stateTime < f.hitstunDuration - 0.09) return { anim: a, frame: Math.min(d.frames - 2, Math.floor(elapsed)) };
      return { anim: a, frame: d.frames - 1 };
    }
    case 'parried':
      return { anim: 'parried', frame: Math.min(2, Math.floor(f.stateTime * 60 * 0.15)) };
    case 'knockdown':
      return { anim: 'knockdown', frame: Math.min(def('knockdown').frames - 1, Math.floor(f.stateTime * 60 * 0.14)) };
    case 'getup': {
      const d = def('getup');
      const elapsed = f.stateTime * 60 * 0.22;
      return { anim: 'getup', frame: Math.min(d.frames - 1, Math.floor(elapsed)) };
    }
    case 'thrown':
      return { anim: 'thrown', frame: Math.min(3, Math.floor(f.stateTime * 60 * 0.25)) };
    case 'ko':
      return { anim: 'ko', frame: 0 };
    case 'win': {
      const d = def('win');
      return { anim: 'win', frame: Math.floor(f.stateTime * d.speed) % d.frames };
    }
    case 'lose': {
      const d = def('lose');
      return { anim: 'lose', frame: Math.min(d.frames - 1, Math.floor(f.stateTime * d.speed)) };
    }
    case 'intro': {
      const d = def('intro');
      return { anim: 'intro', frame: Math.floor(f.stateTime * d.speed) % d.frames };
    }
    default:
      return { anim: 'idle', frame: 0 };
  }
}

export function drawFighter(ctx, f) {
  const { anim, frame } = pickFighterAnim(f);
  drawFighterFrame(ctx, f.char, anim, frame, f.x, f.y, f.facing, { scale: SPR_SCALE });
}

// ---------- Menus / portraits ----------
// Draw an animated fighter preview into a canvas (fills the canvas, transparent background).
export function drawPreview(canvas, char, anim = 'idle', time = 0, opts = {}) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const d = getAnimDef(anim);
  const frame = d.loop ? Math.floor(time * d.speed) % d.frames : Math.min(d.frames - 1, Math.floor(time * d.speed));
  // background tint optional
  if (opts.bg) {
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, shade(char.look.aura, -0.55));
    g.addColorStop(1, '#0a0914');
    ctx.fillStyle = g; ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const scale = opts.scale || Math.min(canvas.width / SPR_W, canvas.height / SPR_H) * 1.06;
  const cx = canvas.width / 2 + (opts.ox || 0), cy = canvas.height * (opts.baseY ?? 0.93);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale * (opts.facing || 1), scale);
  // floor shadow
  if (opts.shadow !== false) {
    ctx.globalAlpha *= 0.35; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(0, 2, 38, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = opts.alpha ?? 1;
  }
  ctx.drawImage(getFrameCanvas(char, anim, frame), -SPR_OX, -SPR_OY);
  ctx.restore();
}

export function renderPortrait(canvas, char, anim = 'idle', time = 0) {
  const d = getAnimDef(anim);
  const frame = d.loop ? Math.floor(time * d.speed) % d.frames : Math.min(d.frames - 1, Math.floor(time * d.speed));
  const fc = getFrameCanvas(char, anim, frame);
  paintPortrait(canvas, char, fc, { phase: time * 0.4 });
}

export { ANIMS, paintPortrait, shade };
