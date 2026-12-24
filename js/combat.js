// Frame-data driven combat: contextual moves, hitboxes, blocking, parry, juggles, projectiles and wall splats.
import { clamp } from './engine.js';
import { localToWorldHitbox, getHurtbox, rectsOverlap, intersectRect, circleRect } from './collision.js';

export const STAGE_LEFT = 90, STAGE_RIGHT = 1510;

// ---------------------------------------------------------------------------
// Normal move table. Frames are at 60 fps. Hitbox: x = forward offset to near
// edge, y = height of top edge above feet, w/h = size.
// ---------------------------------------------------------------------------
export const BASE_MOVES = {
  jab: {
    key: 'jab', name: 'Jab', anim: 'jab', type: 'punch', startup: 4, active: 3, recovery: 7,
    damage: 4, hitstun: 14, blockstun: 9, knockback: { x: 130, y: 0 }, hitbox: { x: 18, y: 134, w: 62, h: 28 },
    level: 'mid', cancelable: true, cancelWindow: 6, hitstop: 4, hitstopBlock: 3, meterGain: 6, sfx: 'punch', voice: 'attack',
  },
  heavy: {
    key: 'heavy', name: 'Heavy Punch', anim: 'heavy', type: 'punch', startup: 9, active: 4, recovery: 16,
    damage: 10, hitstun: 22, blockstun: 13, knockback: { x: 310, y: 0 }, hitbox: { x: 16, y: 140, w: 80, h: 32 },
    level: 'mid', cancelable: true, cancelWindow: 6, hitstop: 7, hitstopBlock: 4, hitAnim: 'hitHeavy', meterGain: 9,
    advance: 24, sfx: 'punchHeavy', voice: 'attack',
  },
  highPunch: {
    key: 'highPunch', name: 'High Punch', anim: 'highPunch', type: 'punch', startup: 10, active: 4, recovery: 15,
    damage: 9, hitstun: 21, blockstun: 12, knockback: { x: 240, y: 0 }, hitbox: { x: 12, y: 162, w: 72, h: 38 },
    level: 'high', cancelable: true, cancelWindow: 5, hitstop: 6, hitstopBlock: 4, hitAnim: 'hitHeavy', meterGain: 8,
    advance: 18, sfx: 'punchHeavy', voice: 'attack',
  },
  lowPunch: {
    key: 'lowPunch', name: 'Low Punch', anim: 'lowPunch', type: 'punch', startup: 5, active: 3, recovery: 8,
    damage: 4, hitstun: 14, blockstun: 8, knockback: { x: 120, y: 0 }, hitbox: { x: 14, y: 100, w: 64, h: 28 },
    level: 'low', cancelable: true, cancelWindow: 5, hitstop: 4, hitstopBlock: 3, crouchFlag: true, meterGain: 6, sfx: 'punch', voice: 'attack',
  },
  uppercut: {
    key: 'uppercut', name: 'Uppercut', anim: 'uppercut', type: 'punch', startup: 8, active: 5, recovery: 22,
    damage: 9, hitstun: 30, blockstun: 13, knockback: { x: 170, y: 760 }, hitbox: { x: 8, y: 174, w: 62, h: 98 },
    level: 'mid', cancelable: true, cancelWindow: 4, hitstop: 8, hitstopBlock: 4, hitAnim: 'hitHeavy', meterGain: 9,
    advance: 8, sfx: 'punchHeavy', voice: 'attack', antiAir: true, cancelOnWhiffWindow: 0,
  },
  frontKick: {
    key: 'frontKick', name: 'Front Kick', anim: 'frontKick', type: 'kick', startup: 7, active: 4, recovery: 12,
    damage: 7, hitstun: 18, blockstun: 11, knockback: { x: 250, y: 0 }, hitbox: { x: 20, y: 126, w: 82, h: 32 },
    level: 'mid', cancelable: true, cancelWindow: 5, hitstop: 5, hitstopBlock: 4, meterGain: 7, advance: 18, sfx: 'kick', voice: 'attack',
  },
  highKick: {
    key: 'highKick', name: 'High Kick', anim: 'highKick', type: 'kick', startup: 10, active: 4, recovery: 15,
    damage: 10, hitstun: 22, blockstun: 13, knockback: { x: 330, y: 0 }, hitbox: { x: 18, y: 158, w: 88, h: 36 },
    level: 'high', cancelable: true, cancelWindow: 5, hitstop: 7, hitstopBlock: 4, hitAnim: 'hitHeavy', meterGain: 9,
    advance: 26, sfx: 'kickHeavy', voice: 'attack',
  },
  roundhouse: {
    key: 'roundhouse', name: 'Roundhouse Kick', anim: 'roundhouse', type: 'kick', startup: 12, active: 5, recovery: 18,
    damage: 12, hitstun: 24, blockstun: 14, knockback: { x: 360, y: 0 }, hitbox: { x: 16, y: 144, w: 94, h: 42 },
    level: 'mid', cancelable: true, cancelWindow: 5, hitstop: 8, hitstopBlock: 5, hitAnim: 'hitHeavy', meterGain: 10,
    advance: 30, knockdown: true, sfx: 'kickHeavy', voice: 'attack',
  },
  lowKick: {
    key: 'lowKick', name: 'Low Kick', anim: 'lowKick', type: 'kick', startup: 5, active: 3, recovery: 9,
    damage: 4, hitstun: 14, blockstun: 8, knockback: { x: 120, y: 0 }, hitbox: { x: 16, y: 46, w: 74, h: 28 },
    level: 'low', cancelable: true, cancelWindow: 5, hitstop: 4, hitstopBlock: 3, crouchFlag: true, meterGain: 6, sfx: 'kick', voice: 'attack',
  },
  sweep: {
    key: 'sweep', name: 'Sweep', anim: 'sweep', type: 'kick', startup: 11, active: 4, recovery: 20,
    damage: 9, hitstun: 22, blockstun: 13, knockback: { x: 250, y: 0 }, hitbox: { x: 14, y: 40, w: 94, h: 30 },
    level: 'low', cancelable: false, cancelWindow: 0, hitstop: 8, hitstopBlock: 5, hitAnim: 'hitHeavy', meterGain: 9,
    knockdown: true, crouchFlag: true, sfx: 'kickHeavy', voice: 'attack',
  },
  airPunch: {
    key: 'airPunch', name: 'Jump Punch', anim: 'jumpPunch', type: 'punch', startup: 4, active: 8, recovery: 8,
    damage: 7, hitstun: 18, blockstun: 10, knockback: { x: 190, y: 0 }, hitbox: { x: 14, y: 104, w: 72, h: 60 },
    level: 'high', cancelable: false, hitstop: 6, hitstopBlock: 4, meterGain: 7, air: true, sfx: 'punch', voice: 'attack',
  },
  airKick: {
    key: 'airKick', name: 'Jump Kick', anim: 'jumpKick', type: 'kick', startup: 5, active: 10, recovery: 8,
    damage: 9, hitstun: 20, blockstun: 11, knockback: { x: 290, y: 0 }, hitbox: { x: 16, y: 104, w: 86, h: 48 },
    level: 'high', cancelable: false, hitstop: 7, hitstopBlock: 4, hitAnim: 'hitHeavy', meterGain: 8, air: true, sfx: 'kick', voice: 'attack',
  },
  throw: {
    key: 'throw', name: 'Throw', anim: 'throw', type: 'throw', startup: 3, active: 3, recovery: 26,
    damage: 13, hitstun: 34, blockstun: 0, knockback: { x: 360, y: 440 }, hitbox: { x: 2, y: 132, w: 78, h: 84 },
    level: 'throw', cancelable: false, hitstop: 10, hitstopBlock: 0, hitAnim: 'hitHeavy', meterGain: 8, air: false,
    knockdown: true, sfx: 'throw', voice: 'attack', throw: true,
  },
};

// ---------------------------------------------------------------------------
// Character specials (cost 50 meter). Multi-hit attacks use `multi` specs.
// ---------------------------------------------------------------------------
export const SPECIALS = {
  phoenix: {
    key: 'phoenix', name: 'Phoenix Rising', anim: 'sp_phoenix', type: 'special', special: 'phoenix', cost: 50,
    startup: 9, active: 8, recovery: 26, damage: 20, hitstun: 34, blockstun: 18, knockback: { x: 250, y: 980 },
    hitbox: { x: 6, y: 176, w: 88, h: 146 }, level: 'mid', cancelable: false, hitstop: 11, hitstopBlock: 6,
    meterGain: 0, meterGainBlock: 0, advance: 92, invulnStartup: 10, knockdown: true, hitAnim: 'hitHeavy',
    chip: 2, sfx: 'special', voice: 'special', fx: 'phoenix',
  },
  storm: {
    key: 'storm', name: 'Crescent Storm', anim: 'sp_storm', type: 'special', special: 'storm', cost: 50,
    startup: 8, active: 28, recovery: 22, hitbox: { x: 16, y: 158, w: 88, h: 104 }, level: 'mid',
    hitInterval: 7, cancelable: false, hitstop: 4, hitstopBlock: 3, meterGain: 0, meterGainBlock: 0,
    advance: 125, knockdown: true, hitAnim: 'hitHeavy', chip: 1.5, sfx: 'specialKick', voice: 'special', fx: 'storm',
    multi: [
      { damage: 4, hitstun: 22, blockstun: 10, knockback: { x: 30, y: 0 }, hitstop: 4 },
      { damage: 4, hitstun: 22, blockstun: 10, knockback: { x: 30, y: 0 }, hitstop: 4 },
      { damage: 5, hitstun: 24, blockstun: 11, knockback: { x: 40, y: 0 }, hitstop: 5 },
      { damage: 8, hitstun: 32, blockstun: 16, knockback: { x: 420, y: 400 }, hitstop: 10, knockdown: true },
    ],
  },
  breaker: {
    key: 'breaker', name: 'Titan Breaker', anim: 'sp_breaker', type: 'special', special: 'breaker', cost: 50,
    startup: 18, active: 6, recovery: 30, damage: 23, hitstun: 34, blockstun: 20, knockback: { x: 330, y: 470 },
    hitbox: { x: -14, y: 130, w: 138, h: 140 }, level: 'mid', cancelable: false, hitstop: 13, hitstopBlock: 7,
    meterGain: 0, meterGainBlock: 0, advance: 36, invulnStartup: 20, armor: true, knockdown: true, hitAnim: 'hitHeavy',
    chip: 3, sfx: 'specialHeavy', voice: 'special', fx: 'quake', groundShake: true,
  },
  shadow: {
    key: 'shadow', name: 'Shadow Split', anim: 'sp_shadow', type: 'special', special: 'shadow', cost: 50,
    startup: 11, active: 5, recovery: 20, damage: 17, hitstun: 32, blockstun: 16, knockback: { x: 380, y: 420 },
    hitbox: { x: 14, y: 158, w: 88, h: 92 }, level: 'mid', cancelable: false, hitstop: 10, hitstopBlock: 5,
    meterGain: 0, meterGainBlock: 0, invulnStartup: 12, knockdown: true, hitAnim: 'hitHeavy',
    chip: 2, sfx: 'specialSlash', voice: 'special', fx: 'shadow', teleport: true,
    onStart(f, opp) {
      if (!opp) return;
      const oldX = f.x;
      if (Math.abs(opp.x - f.x) <= 360) {
        // appear on the far side of the opponent, facing them
        const side = opp.x >= f.x ? 1 : -1;
        f.x = clamp(opp.x + side * 58, 110, 1490);
        if (f.x === 110 || f.x === 1490) f.x = clamp(opp.x - side * 58, 110, 1490);
        f.facing = opp.x >= f.x ? 1 : -1;
      } else {
        f.x = clamp(f.x + f.facing * 110, 110, 1490);
      }
      f.emit('teleport', { fromX: oldX, toX: f.x, facing: f.facing });
    },
  },
  serpent: {
    key: 'serpent', name: 'Serpent Fang', anim: 'sp_serpent', type: 'special', special: 'serpent', cost: 50,
    startup: 12, active: 5, recovery: 24, damage: 17, hitstun: 28, blockstun: 16, knockback: { x: 420, y: 0 },
    hitbox: { x: 20, y: 128, w: 54, h: 40 }, level: 'mid', cancelable: false, hitstop: 9, hitstopBlock: 5,
    meterGain: 0, meterGainBlock: 0, knockdown: true, hitAnim: 'hitHeavy', chip: 2, sfx: 'special', voice: 'special', fx: 'serpent',
    projectile: {
      kind: 'serpent', advance: 58, height: 102, vx: 640, w: 62, h: 42, life: 1.5, damage: 15, hitstun: 28,
      blockstun: 16, knockback: { x: 430, y: 0 }, chip: 2, hitstop: 9, hitAnim: 'hitHeavy', knockdown: true, sfx: 'projectileHit',
    },
  },
  overdrive: {
    key: 'overdrive', name: 'Overdrive Rush', anim: 'sp_overdrive', type: 'special', special: 'overdrive', cost: 50,
    startup: 7, active: 25, recovery: 22, hitbox: { x: 16, y: 152, w: 88, h: 88 }, level: 'mid',
    hitInterval: 5, cancelable: false, hitstop: 3, hitstopBlock: 2, meterGain: 0, meterGainBlock: 0,
    advance: 160, knockdown: true, hitAnim: 'hitHeavy', chip: 1.2, sfx: 'specialRush', voice: 'special', fx: 'overdrive',
    multi: [
      { damage: 3, hitstun: 22, blockstun: 9, knockback: { x: 24, y: 0 }, hitstop: 3 },
      { damage: 3, hitstun: 22, blockstun: 9, knockback: { x: 24, y: 0 }, hitstop: 3 },
      { damage: 4, hitstun: 23, blockstun: 9, knockback: { x: 24, y: 0 }, hitstop: 4 },
      { damage: 4, hitstun: 24, blockstun: 10, knockback: { x: 30, y: 0 }, hitstop: 4 },
      { damage: 9, hitstun: 32, blockstun: 16, knockback: { x: 440, y: 380 }, hitstop: 11, knockdown: true },
    ],
  },
  thunder: {
    key: 'thunder', name: 'Thunder Palm', anim: 'sp_thunder', type: 'special', special: 'thunder', cost: 50,
    startup: 14, active: 4, recovery: 25, damage: 16, hitstun: 33, blockstun: 17, knockback: { x: 400, y: 0 },
    hitbox: { x: 18, y: 140, w: 72, h: 70 }, level: 'mid', cancelable: false, hitstop: 10, hitstopBlock: 5,
    meterGain: 0, meterGainBlock: 0, knockdown: true, hitAnim: 'hitHeavy', chip: 2, sfx: 'specialZap', voice: 'special', fx: 'thunder',
    projectile: {
      kind: 'thunder', advance: 56, height: 108, vx: 760, w: 132, h: 76, life: 1.1, damage: 13, hitstun: 32,
      blockstun: 20, knockback: { x: 390, y: 0 }, chip: 2, hitstop: 9, hitAnim: 'hitHeavy', knockdown: true, sfx: 'zap',
    },
  },
  eclipse: {
    key: 'eclipse', name: 'Crimson Eclipse', anim: 'sp_eclipse', type: 'special', special: 'eclipse', cost: 50,
    startup: 13, active: 7, recovery: 26, damage: 24, hitstun: 36, blockstun: 20, knockback: { x: 470, y: 560 },
    hitbox: { x: 8, y: 164, w: 118, h: 124 }, level: 'mid', cancelable: false, hitstop: 14, hitstopBlock: 8,
    meterGain: 0, meterGainBlock: 0, advance: 90, invulnStartup: 14, armor: true, knockdown: true, hitAnim: 'hitHeavy',
    chip: 3, sfx: 'specialSlash', voice: 'special', fx: 'eclipse',
    projectile: {
      kind: 'eclipse', advance: 96, height: 112, vx: 560, w: 76, h: 96, life: 1.1, damage: 10, hitstun: 26,
      blockstun: 14, knockback: { x: 380, y: 330 }, chip: 2, hitstop: 8, hitAnim: 'hitHeavy', knockdown: true, sfx: 'specialSlash',
    },
  },
  sunburst: {
    key: 'sunburst', name: 'Sunburst Flurry', anim: 'sp_storm', type: 'special', special: 'sunburst', cost: 50,
    startup: 7, active: 28, recovery: 21, hitbox: { x: 16, y: 158, w: 92, h: 106 }, level: 'mid',
    hitInterval: 7, cancelable: false, hitstop: 4, hitstopBlock: 3, meterGain: 0, meterGainBlock: 0,
    advance: 136, knockdown: true, hitAnim: 'hitHeavy', chip: 1.6, sfx: 'specialKick', voice: 'special', fx: 'storm',
    multi: [
      { damage: 4, hitstun: 22, blockstun: 10, knockback: { x: 32, y: 0 }, hitstop: 4 },
      { damage: 5, hitstun: 22, blockstun: 10, knockback: { x: 35, y: 0 }, hitstop: 4 },
      { damage: 5, hitstun: 24, blockstun: 11, knockback: { x: 42, y: 0 }, hitstop: 5 },
      { damage: 9, hitstun: 34, blockstun: 16, knockback: { x: 430, y: 460 }, hitstop: 10, knockdown: true },
    ],
  },
  volt: {
    key: 'volt', name: 'Volt Surge', anim: 'sp_thunder', type: 'special', special: 'volt', cost: 50,
    startup: 12, active: 4, recovery: 23, damage: 15, hitstun: 31, blockstun: 16, knockback: { x: 380, y: 0 },
    hitbox: { x: 18, y: 140, w: 74, h: 72 }, level: 'mid', cancelable: false, hitstop: 9, hitstopBlock: 5,
    meterGain: 0, meterGainBlock: 0, knockdown: true, hitAnim: 'hitHeavy', chip: 2, sfx: 'specialZap', voice: 'special', fx: 'thunder',
    projectile: {
      kind: 'thunder', advance: 58, height: 108, vx: 820, w: 128, h: 72, life: 1.15, damage: 14, hitstun: 30,
      blockstun: 18, knockback: { x: 370, y: 0 }, chip: 2, hitstop: 8, hitAnim: 'hitHeavy', knockdown: true, sfx: 'zap',
    },
  },
  glacier: {
    key: 'glacier', name: 'Glacier Slam', anim: 'sp_breaker', type: 'special', special: 'glacier', cost: 50,
    startup: 17, active: 6, recovery: 29, damage: 22, hitstun: 35, blockstun: 20, knockback: { x: 360, y: 510 },
    hitbox: { x: -12, y: 132, w: 140, h: 142 }, level: 'mid', cancelable: false, hitstop: 13, hitstopBlock: 7,
    meterGain: 0, meterGainBlock: 0, advance: 44, invulnStartup: 19, armor: true, knockdown: true, hitAnim: 'hitHeavy',
    chip: 3, sfx: 'specialHeavy', voice: 'special', fx: 'quake', groundShake: true,
  },
  phantom: {
    key: 'phantom', name: 'Mist Blink', anim: 'sp_shadow', type: 'special', special: 'phantom', cost: 50,
    startup: 10, active: 5, recovery: 19, damage: 18, hitstun: 33, blockstun: 16, knockback: { x: 390, y: 440 },
    hitbox: { x: 14, y: 158, w: 92, h: 96 }, level: 'mid', cancelable: false, hitstop: 10, hitstopBlock: 5,
    meterGain: 0, meterGainBlock: 0, invulnStartup: 11, knockdown: true, hitAnim: 'hitHeavy',
    chip: 2, sfx: 'specialSlash', voice: 'special', fx: 'shadow', teleport: true,
    onStart(f, opp) {
      if (!opp) return;
      const oldX = f.x;
      if (Math.abs(opp.x - f.x) <= 400) {
        const side = opp.x >= f.x ? 1 : -1;
        f.x = clamp(opp.x + side * 62, 110, 1490);
        if (f.x === 110 || f.x === 1490) f.x = clamp(opp.x - side * 62, 110, 1490);
        f.facing = opp.x >= f.x ? 1 : -1;
      } else {
        f.x = clamp(f.x + f.facing * 130, 110, 1490);
      }
      f.emit('teleport', { fromX: oldX, toX: f.x, facing: f.facing });
    },
  },
};

// Decide which move a fighter wants from its held directions and the pressed button type.
export function getMoveFor(f, type, input, opp) {
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const fwd = dir !== 0 && dir === f.facing;
  const back = dir !== 0 && dir === -f.facing;
  if (type === 'special') {
    if (!f.grounded) return null;
    return SPECIALS[f.char.special.id] || null;
  }
  if (!f.grounded) {
    if (type === 'punch') return BASE_MOVES.airPunch;
    if (type === 'kick') return BASE_MOVES.airKick;
    return null;
  }
  if (type === 'throw') return BASE_MOVES.throw;
  if (type === 'punch') {
    if (input.down) return fwd ? BASE_MOVES.uppercut : BASE_MOVES.lowPunch;
    if (fwd) return BASE_MOVES.heavy;
    if (back) return BASE_MOVES.highPunch;
    return BASE_MOVES.jab;
  }
  if (type === 'kick') {
    if (input.down) return fwd ? BASE_MOVES.sweep : BASE_MOVES.lowKick;
    if (fwd) return BASE_MOVES.highKick;
    if (back) return BASE_MOVES.roundhouse;
    return BASE_MOVES.frontKick;
  }
  return null;
}

export function moveTotal(mv) { return mv.startup + mv.active + mv.recovery; }

// Scaled hitbox (character reach stat stretches normal/special melee ranges slightly).
export function scaledHitbox(att, mv) {
  const r = att.gp.reach || 1;
  return { x: mv.hitbox.x * (0.8 + 0.2 * r), y: mv.hitbox.y, w: mv.hitbox.w * r, h: mv.hitbox.h };
}

export function getMoveHitbox(att, mv) {
  return localToWorldHitbox(att, scaledHitbox(att, mv));
}

export function getHitSpec(mv, index) {
  return mv.multi ? mv.multi[Math.min(index, mv.multi.length - 1)] : null;
}

export class Combat {
  constructor(game) {
    this.game = game;
  }

  reset() { /* projectiles live on game.projectiles and are cleared by Game between rounds */ }

  // Called once per simulation tick, after fighters have updated and physics integrated.
  update(dt) {
    const g = this.game;
    for (const att of g.fighters) {
      const def = att === g.fighters[0] ? g.fighters[1] : g.fighters[0];
      const a = att.attack;
      if (!a || !(att.state === 'attack' || att.state === 'air')) continue;
      const mv = a.move;
      // spawn projectiles at active start
      if (mv.projectile && !a.spawned && a.frame >= mv.startup) {
        a.spawned = true;
        this.spawnProjectile(att, mv.projectile, mv);
      }
      const start = mv.startup, end = mv.startup + mv.active;
      if (a.frame < start || a.frame >= end) continue;
      let hitSpec = null, hitIndex = 0;
      if (mv.multi) {
        const idx = Math.floor((a.frame - start) / mv.hitInterval);
        if (idx >= mv.multi.length || a.lastHitIndex === idx) continue;
        hitIndex = idx; hitSpec = mv.multi[idx];
      } else {
        if (a.hitDone) continue;
        hitSpec = null; hitIndex = 0;
      }
      if (!def.canBeHit()) continue;
      if (mv.air && def.state === 'knockdown') continue;
      const hb = getMoveHitbox(att, mv);
      const hurt = getHurtbox(def);
      if (!rectsOverlap(hb, hurt)) continue;
      const contact = intersectRect(hb, hurt) || { cx: (hb.x + hb.w / 2), cy: (hb.y + hb.h / 2) };
      const spec = hitSpec || mv;
      // throws can only grab grounded, non-downed opponents
      if (mv.type === 'throw' && (!def.grounded || ['knockdown', 'getup', 'thrown', 'air'].includes(def.state))) continue;
      const hit = this.resolveHit(att, def, mv, a, spec, contact, hitIndex);
      if (!hit) continue;
      if (mv.multi) a.lastHitIndex = hitIndex; else a.hitDone = true;
      a.hitsLanded++;
    }
    this.updateProjectiles(dt);
    this.checkWalls();
    this.updateCombos();
  }

  updateCombos() {
    const g = this.game;
    for (const att of g.fighters) {
      const def = att === g.fighters[0] ? g.fighters[1] : g.fighters[0];
      if (att.comboHits > 0) {
        const inCombo = def.state === 'hitstun' || def.state === 'thrown' || (def.state === 'knockdown' && !def.grounded);
        if (!inCombo) { att.comboHits = 0; att.comboDamage = 0; att.juggleCount = 0; }
      }
    }
  }

  checkWalls() {
    const g = this.game;
    for (const f of g.fighters) {
      if (f.state !== 'hitstun' || f.wallSplatLock > 0) continue;
      if (Math.abs(f.vx) < 170) continue;
      const atLeft = f.x <= STAGE_LEFT + f.halfWidth + 1 && f.vx < 0;
      const atRight = f.x >= STAGE_RIGHT - f.halfWidth - 1 && f.vx > 0;
      if (!atLeft && !atRight) continue;
      const att = f === g.fighters[0] ? g.fighters[1] : g.fighters[0];
      f.vx = 0;
      f.wallSplatLock = 40;
      f.attack = null; f.buffer = null;
      f.pstate('knockdown');
      f.stateTimer = 0.56; f.knockTimer = 0.56;
      f.grounded = true; f.y = 450; f.vy = 0;
      const extra = Math.max(1, Math.round(5 * (att.gp.power || 1) / (f.gp.defense || 1)));
      f.health = Math.max(0, f.health - extra);
      f.tookDamageThisRound = true;
      g.onWallSplat(att, f, extra, atLeft ? STAGE_LEFT : STAGE_RIGHT);
    }
  }

  spawnProjectile(owner, spec, mv) {
    const g = this.game;
    if (!g.projectiles) g.projectiles = [];
    // avoid stacking identical projectiles from one owner
    for (const p of g.projectiles) if (p.owner === owner && p.kind === spec.kind && p.life > 0.25) p.life = Math.min(p.life, 0.1);
    g.projectiles.push({
      owner, kind: spec.kind, move: mv, spec,
      x: owner.x + owner.facing * spec.advance, y: owner.y - spec.height, vx: owner.facing * spec.vx,
      w: spec.w, h: spec.h, life: spec.life, maxLife: spec.life, t: 0, dead: false,
    });
    g.onProjectileSpawn(owner, spec, mv);
  }

  updateProjectiles(dt) {
    const g = this.game;
    if (!g.projectiles) return;
    for (const p of g.projectiles) {
      if (p.dead) continue;
      p.t += dt; p.life -= dt;
      p.x += p.vx * dt;
      if (p.life <= 0 || p.x < 20 || p.x > 1580) { p.dead = true; continue; }
      const def = p.owner === g.fighters[0] ? g.fighters[1] : g.fighters[0];
      if (!def.canBeHit()) continue;
      const r = { x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h };
      const hurt = getHurtbox(def);
      if (!rectsOverlap(r, hurt)) continue;
      const contact = intersectRect(r, hurt) || { cx: p.x, cy: p.y };
      const spec = { ...p.spec };
      // projectiles use their own motion, not the owner's facing (owner may be facing away now)
      const worldSpec = { ...p.spec, knockback: { x: Math.abs(p.spec.knockback.x) * (p.vx >= 0 ? 1 : -1), y: p.spec.knockback.y || 0 } };
      // resolveHit pushes along attacker's facing; temporarily align with projectile direction
      const savedFacing = p.owner.facing;
      p.owner.facing = p.vx >= 0 ? 1 : -1;
      const aRef = { hitConfirmed: true, confirmFrame: p.owner.frameCounter };
      const hit = this.resolveHit(p.owner, def, { ...p.move, ...worldSpec, multi: undefined, type: 'projectile', special: p.move.special, fx: p.move.fx, name: p.move.name, hitAnim: p.spec.hitAnim || 'hitHeavy', chip: p.spec.chip, sfx: p.spec.sfx }, aRef, worldSpec, contact, 0, { projectile: true });
      p.owner.facing = savedFacing;
      if (hit) p.dead = true;
    }
    g.projectiles = g.projectiles.filter((p) => !p.dead);
  }

  // Returns true when the attack connected (hit, block or parry).
  resolveHit(att, def, mv, attack, spec, contact, hitIndex = 0, opts = {}) {
    const g = this.game;
    const cx = contact.cx, cy = contact.cy;
    const isThrow = mv.type === 'throw';
    const canBlock = def.isBlockingState() && def.grounded && !isThrow && !mv.unblockable && mv.type !== 'projectile' ? true : (def.isBlockingState() && def.grounded && !isThrow && !mv.unblockable);
    // wait: projectiles are blockable too; simplify:
    const blockOk = def.isBlockingState() && def.grounded && !isThrow && !mv.unblockable;
    let correctGuard = true;
    if (mv.level === 'low') correctGuard = !!def.crouching;
    else if (mv.level === 'high') correctGuard = !def.crouching;

    // --- Parry: fresh block press just before impact ---
    if (blockOk && def.parryWindow > 0 && def.parryCooldown <= 0 && !isThrow) {
      def.parryWindow = 0; def.parryCooldown = 32; def.counterReady = 65;
      def.addMeter(14);
      def.stats.parries++;
      att.attack = null; att.buffer = null;
      if (att.grounded) {
        att.pstate('parried'); att.stateTimer = 0.42; att.vx = -att.facing * 160; att.wishVx = 0;
      } else {
        att.vy = Math.min(att.vy, -100); att.vx = -att.facing * 120;
      }
      if (!opts.projectile) { attack.hitConfirmed = false; }
      if (att.comboHits) { att.comboHits = 0; att.comboDamage = 0; }
      g.hitstop = Math.max(g.hitstop || 0, 7);
      g.onParry(att, def, cx, cy, mv);
      return true;
    }

    if (blockOk && correctGuard) {
      // --- Blocked ---
      const chip = (spec.chip ?? mv.chip ?? 0);
      const chipDmg = chip > 0 ? Math.max(1, Math.round(chip * att.gp.power / def.gp.defense)) : 0;
      if (chipDmg) { def.health = Math.max(0, def.health - chipDmg); def.tookDamageThisRound = true; }
      const bs = (spec.blockstun ?? mv.blockstun ?? 10) / 60;
      def.stats.blocks = (def.stats.blocks || 0) + 1;
      def.pstate('block');
      def.blocking = true;
      def.stateTimer = Math.max(def.stateTimer || 0, bs);
      const kb = spec.knockback || mv.knockback;
      const push = Math.abs(kb.x) * 0.5;
      def.vx = att.facing * push;
      def.attack = null; def.buffer = null;
      const hs = spec.hitstopBlock ?? mv.hitstopBlock ?? 4;
      g.hitstop = Math.max(g.hitstop || 0, hs);
      att.addMeter((mv.meterGainBlock ?? 3));
      def.addMeter(3);
      attack.hitConfirmed = true;
      if (attack.confirmFrame === undefined || attack.confirmFrame < 0) attack.confirmFrame = att.frameCounter;
      if (att.comboHits) { att.comboHits = 0; att.comboDamage = 0; att.juggleCount = 0; }
      g.onBlock(att, def, { ...mv, ...spec }, cx, cy, chipDmg);
      return true;
    }
    if (blockOk && !correctGuard) {
      // wrong guard: hit, but mark it as a guard crush for feedback
      opts.wrongGuard = true;
    }

    // --- Clean hit ---
    const defWasAttacking = !!def.attack && ['attack', 'air'].includes(def.state) && def.attack.frame <= def.attack.move.startup + def.attack.move.active;
    const counter = !isThrow && (defWasAttacking || def.counterReady > 0 || def.state === 'parried');
    if (def.counterReady > 0) def.counterReady = 0;
    const wasInCombo = def.state === 'hitstun' || def.state === 'thrown';
    const comboBefore = wasInCombo ? att.comboHits : 0;
    const wasAirborne = !def.grounded;
    const juggleBefore = def.state === 'hitstun' && wasAirborne ? (att.juggleCount || 0) : 0;
    let scale = Math.max(0.3, 1 - 0.085 * comboBefore);
    if (juggleBefore > 0) scale *= Math.max(0.45, Math.pow(0.86, juggleBefore));
    if (att.comboDamage >= 55) scale *= 0.8;
    const counterMult = counter ? 1.2 : 1;
    const base = spec.damage ?? mv.damage;
    const raw = base * (att.gp.power || 1) / (def.gp.defense || 1) * scale * counterMult;
    const dmg = Math.max(1, Math.round(raw));
    def.health = Math.max(0, def.health - dmg);
    def.tookDamageThisRound = true;
    att.stats.damage += dmg; att.stats.hits++;
    att.comboHits = comboBefore + 1;
    att.comboDamage = (comboBefore > 0 ? att.comboDamage : 0) + dmg;
    att.stats.maxCombo = Math.max(att.stats.maxCombo, att.comboHits);

    // meter gain
    att.addMeter((mv.meterGain ?? 6) * (comboBefore > 0 ? 0.6 : 1));
    def.addMeter(3 + dmg * 0.18);

    // --- Super armor: an armored special absorbs one hit and keeps its attack going ---
    if (!isThrow && def.attack && def.attack.move && def.attack.move.armor && def.state === 'attack' && (def.armorHits || 0) < 1) {
      def.armorHits = (def.armorHits || 0) + 1;
      def.flash = 6;
      g.hitstop = Math.max(g.hitstop || 0, 5);
      attack.hitConfirmed = true;
      if (attack.confirmFrame === undefined || attack.confirmFrame < 0) attack.confirmFrame = att.frameCounter;
      g.onHit(att, def, { ...mv, ...spec }, { x: cx, y: cy, damage: dmg, counter: false, ko: def.health <= 0, launched: false, hitIndex, wrongGuard: false, projectile: !!opts.projectile, isThrow: false, armor: true });
      return true;
    }

    // frame advantage / stun
    let stunFrames = spec.hitstun ?? mv.hitstun ?? 18;
    if (counter) stunFrames += 6;
    const kb = spec.knockback || mv.knockback || { x: 200, y: 0 };
    const knockdownSpec = spec.knockdown ?? mv.knockdown ?? false;
    const midMulti = mv.multi && hitIndex < mv.multi.length - 1;
    let launched = false;
    if (!midMulti) {
      if (wasAirborne) {
        att.juggleCount = juggleBefore + 1;
        launched = true;
      } else if ((kb.y || 0) > 0) {
        att.juggleCount = 1;
        launched = true;
      }
    }
    def.attack = null; def.buffer = null; def.blocking = false; def.crouching = false;
    if (launched) {
      def.grounded = false;
      const popY = (kb.y || 0) > 0 ? kb.y : Math.max(240, Math.abs(def.vy) * 0.4 + 240);
      def.enterHitstun(stunFrames / 60, spec.hitAnim || mv.hitAnim || (counter ? 'hitHeavy' : 'hit'), true);
      def.y = Math.min(def.y, 450 - 0.5);
      def.vy = -popY;
      def.vx = att.facing * Math.abs(kb.x || 0);
      def.facing = -att.facing;
    } else if (knockdownSpec && !midMulti) {
      def.pstate('knockdown'); def.stateTimer = 0.48; def.knockTimer = 0.48; def.grounded = true; def.vy = 0;
      def.vx = att.facing * Math.abs(kb.x || 0) * 0.42;
      def.facing = -att.facing;
    } else {
      def.enterHitstun(stunFrames / 60, spec.hitAnim || mv.hitAnim || (counter ? 'hitHeavy' : 'hit'), false);
      def.vx = att.facing * Math.abs(kb.x || 0);
      def.facing = -att.facing;
      if (def.y < 450) def.grounded = false;
    }

    // attacker confirm data for cancels
    attack.hitConfirmed = true;
    if (attack.confirmFrame === undefined || attack.confirmFrame < 0) attack.confirmFrame = att.frameCounter;

    const hs = (spec.hitstop ?? mv.hitstop ?? 5) + (counter ? 2 : 0) + (def.health <= 0 ? 5 : 0);
    g.hitstop = Math.max(g.hitstop || 0, hs);
    g.onHit(att, def, { ...mv, ...spec }, { x: cx, y: cy, damage: dmg, counter, ko: def.health <= 0, launched, hitIndex, wrongGuard: !!opts.wrongGuard, projectile: !!opts.projectile, isThrow });
    return true;
  }

  // Draw active projectiles in world space (called from Game render under camera transform).
  drawProjectiles(ctx) {
    const g = this.game;
    if (!g.projectiles) return;
    for (const p of g.projectiles) {
      const dir = p.vx >= 0 ? 1 : -1;
      const owner = p.owner;
      const aura = owner.char.look.aura;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(dir, 1);
      const pulse = 0.85 + Math.sin(p.t * 28) * 0.15;
      if (p.kind === 'serpent') {
        // sinuous jade serpent
        for (let i = 7; i >= 0; i--) {
          const px = -i * 8 - 4;
          const py = Math.sin(p.t * 18 - i * 0.85) * 7 * (i / 7 + 0.3);
          const r = 12 * (1 - i * 0.09) * pulse;
          ctx.fillStyle = '#0e2a25'; ctx.fillRect(px - r - 2, py - r - 2, r * 2 + 4, r * 2 + 4);
          ctx.fillStyle = i < 2 ? '#f0c24b' : (i % 2 ? '#3fe0a8' : '#27b58a'); ctx.fillRect(px - r, py - r, r * 2, r * 2);
          if (i === 0) { ctx.fillStyle = '#ff4d5e'; ctx.fillRect(px + 2, py - 4, 4, 4); }
        }
        ctx.fillStyle = '#eafff5'; ctx.fillRect(4, Math.sin(p.t * 18 + 1) * 7 - 5, 4, 4);
      } else if (p.kind === 'thunder') {
        ctx.strokeStyle = 'rgba(255,224,102,0.35)'; ctx.lineWidth = 14;
        ctx.beginPath(); ctx.moveTo(-44, 0);
        for (let i = 1; i <= 6; i++) ctx.lineTo(-44 + i * 14, Math.sin(p.t * 40 + i * 2.1) * 22);
        ctx.stroke();
        ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(-44, 0);
        for (let i = 1; i <= 6; i++) ctx.lineTo(-44 + i * 14, Math.sin(p.t * 40 + i * 2.1) * 22);
        ctx.stroke();
        ctx.fillStyle = '#fff8c4'; ctx.fillRect(26, -12 * pulse, 18, 24 * pulse);
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(34, -6, 14, 12);
      } else {
        // crimson crescent
        ctx.fillStyle = 'rgba(255,59,82,0.28)'; ctx.beginPath(); ctx.ellipse(-8, 0, 42, 52, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff3b52'; ctx.beginPath();
        ctx.moveTo(-26, -46); ctx.quadraticCurveTo(36, -8, -26, 46); ctx.quadraticCurveTo(8, 0, -26, -46); ctx.fill();
        ctx.fillStyle = '#ffb3bd'; ctx.beginPath();
        ctx.moveTo(-18, -30); ctx.quadraticCurveTo(18, -4, -18, 30); ctx.quadraticCurveTo(0, 0, -18, -30); ctx.fill();
      }
      ctx.restore();
    }
  }
}
