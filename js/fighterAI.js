// Intelligent CPU opponent: spacing, reactive guarding, parry attempts, whiff punishes,
// hit-confirmed combo routes, anti-airs, jump-ins, throws, projectiles and specials.
import { clamp } from './engine.js';
import { blankInput } from './fighters.js';
import { BASE_MOVES, SPECIALS } from './combat.js';

export const AI_DIFFICULTY = {
  easy:   { key: 'easy',   label: 'Easy',   react: [17, 26], block: 0.34, guardIQ: 0.55, parry: 0.00, combo: 0.42, comboLen: 1, comboDelay: 5, punish: 0.28, special: 0.22, throw: 0.05, jump: 0.12, antiAir: 0.25, aggression: 0.42, think: [18, 32] },
  normal: { key: 'normal', label: 'Normal', react: [11, 18], block: 0.55, guardIQ: 0.78, parry: 0.03, combo: 0.72, comboLen: 2, comboDelay: 3, punish: 0.58, special: 0.42, throw: 0.13, jump: 0.18, antiAir: 0.5,  aggression: 0.58, think: [13, 24] },
  hard:   { key: 'hard',   label: 'Hard',   react: [6, 11],  block: 0.74, guardIQ: 0.92, parry: 0.11, combo: 0.9,  comboLen: 3, comboDelay: 2, punish: 0.84, special: 0.62, throw: 0.22, jump: 0.24, antiAir: 0.75, aggression: 0.76, think: [9, 18] },
  expert: { key: 'expert', label: 'Expert', react: [3, 6],   block: 0.9,  guardIQ: 1.0,  parry: 0.24, combo: 1.0,  comboLen: 4, comboDelay: 1, punish: 0.96, special: 0.8,  throw: 0.32, jump: 0.3,  antiAir: 0.92, aggression: 0.9,  think: [5, 12] },
};

// Preferred spacing and range helpers
const PREFERRED = { kaito: 100, rina: 118, bruiser: 88, sora: 98, mei: 124, dante: 102, kofi: 108, kurogane: 112, zara: 112, vex: 126, boris: 90, lyra: 102 };

const PLANS = {
  jab:         [{ btn: 'punch', dir: 'neutral' }, { btn: 'punch', dir: 'toward' }, { btn: 'kick', dir: 'toward' }, { btn: 'special', dir: 'toward' }],
  heavy:       [{ btn: 'punch', dir: 'toward' }, { btn: 'kick', dir: 'toward' }, { btn: 'special', dir: 'toward' }],
  frontKick:   [{ btn: 'kick', dir: 'neutral' }, { btn: 'punch', dir: 'toward' }, { btn: 'special', dir: 'toward' }],
  highKick:    [{ btn: 'kick', dir: 'toward' }, { btn: 'special', dir: 'toward' }],
  lowKick:     [{ btn: 'kick', dir: 'down' }, { btn: 'punch', dir: 'toward' }, { btn: 'special', dir: 'toward' }],
  sweep:       [{ btn: 'kick', dir: 'downToward' }],
  uppercut:    [{ btn: 'punch', dir: 'downToward' }, { btn: 'special', dir: 'toward' }],
  highPunch:   [{ btn: 'punch', dir: 'away' }, { btn: 'special', dir: 'toward' }],
  roundhouse:  [{ btn: 'kick', dir: 'away' }],
};

class MinHeapQueue {
  constructor() { this.a = []; }
  push(v) { const a = this.a; a.push(v); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].at <= a[i].at) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  peek() { return this.a[0]; }
  pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let l = i * 2 + 1, r = l + 1, m = i; if (l < a.length && a[l].at < a[m].at) m = l; if (r < a.length && a[r].at < a[m].at) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get length() { return this.a.length; }
  removeWhere(fn) { this.a = this.a.filter((x) => !fn(x)); this.a.sort((x, y) => x.at - y.at); }
  clear() { this.a.length = 0; }
}

export class AIController {
  constructor(fighter, opponent, difficulty = 'normal') {
    this.fighter = fighter;
    this.opponent = opponent;
    this.difficulty = AI_DIFFICULTY[difficulty] ? difficulty : 'normal';
    this.diff = AI_DIFFICULTY[this.difficulty];
    this.preferred = PREFERRED[fighter.char.id] || 105;
    this.frame = 0;
    this.queue = new MinHeapQueue();
    this.hold = { up: 0, down: 0, punch: 0, kick: 0, block: 0, special: 0 };
    this.guard = null;
    this.pendingGuard = null;
    this.guardActive = false;
    this.dirOverride = null;
    this.plan = null;
    this.comboPlan = null;
    this.comboIdx = 0;
    this.comboExpire = 0;
    this.currentAttackRef = null;
    this.lastHits = 0;
    this.lastSeenAttack = null;
    this.punishRef = null;
    this.seenProjectiles = new WeakSet();
    this.nextDecisionFrame = 0;
    this.specialCooldown = 90;
    this.jumpCooldown = 0;
    this.antiAirCooldown = 0;
    this.jumpIn = null;
    this.aggression = this.diff.aggression;
    this.blockStreak = 0;
    this.input = blankInput();
    // difficulty scaling hooks (used by arcade/survival)
    this.tempoBoost = 0;
  }

  setDifficulty(key) {
    if (!AI_DIFFICULTY[key]) return;
    this.difficulty = key; this.diff = AI_DIFFICULTY[key]; this.aggression = this.diff.aggression;
  }

  reset() {
    this.frame = 0;
    this.queue.clear();
    for (const k in this.hold) this.hold[k] = 0;
    this.guard = null; this.pendingGuard = null; this.guardActive = false; this.dirOverride = null;
    this.plan = null; this.comboPlan = null; this.comboIdx = 0; this.comboExpire = 0;
    this.currentAttackRef = null; this.lastHits = 0; this.lastSeenAttack = null; this.punishRef = null;
    this.seenProjectiles = new WeakSet();
    this.nextDecisionFrame = 0; this.specialCooldown = 70; this.jumpCooldown = 0; this.antiAirCooldown = 0;
    this.jumpIn = null; this.blockStreak = 0; this.input = blankInput();
    this.aggression = this.diff.aggression;
  }

  rangeOf(mv) {
    const f = this.fighter, opp = this.opponent, r = f.gp.reach || 1;
    if (!mv || !mv.hitbox) return 0;
    const hb = mv.hitbox.x * (0.8 + 0.2 * r) + mv.hitbox.w * r;
    return hb + opp.halfWidth - 6 + (mv.advance || 0) * 0.55;
  }
  maxRange() {
    return Math.max(this.rangeOf(BASE_MOVES.highKick), this.rangeOf(BASE_MOVES.roundhouse), this.rangeOf(BASE_MOVES.heavy));
  }
  specialMaxRange(sp) {
    if (sp.projectile) {
      if (sp.key === 'serpent') return 700;
      if (sp.key === 'thunder') return 660;
      return Math.max(this.rangeOf(sp), 300);
    }
    if (sp.key === 'shadow') return 360;
    return this.rangeOf(sp) + 15;
  }

  // ---------------- input queue helpers ----------------
  queueAction(at, btn, dir, extra = {}) { this.queue.push({ at: Math.max(this.frame, at), btn, dir, ...extra }); }

  executeAction(a) {
    if (a.btn === 'throw') { this.hold.punch = 1; this.hold.kick = 1; }
    else if (a.btn === 'up') { this.hold.up = 1; }
    else if (this.hold[a.btn] !== undefined) this.hold[a.btn] = 1;
    this.dirOverride = { dir: a.dir, ticks: 1 };
    if (a.comboStarter && this.comboPlan) { this.comboPlan.started = true; this.comboPlan.armFrame = this.frame + 2; this.plan = null; }
  }

  // ---------------- threat scanning ----------------
  scanThreat(opp, game, dist, dirTo) {
    const f = this.fighter, diff = this.diff;
    // Only react while reasonably neutral
    if (!['idle', 'walk', 'run', 'crouch', 'block'].includes(f.state) || f.attack || f.buffer) return;
    if (this.guard || this.pendingGuard) return;

    // Opponent melee attack
    const a = opp.attack;
    if (a && a !== this.lastSeenAttack && (opp.state === 'attack' || opp.state === 'air')) {
      const mv = a.move;
      if (mv.type === 'throw') { this.lastSeenAttack = a; return; }
      if (mv.projectile && !mv.hitbox) return;
      const range = this.rangeOf(mv) + 34;
      // Out of melee range: do not return — the same attack may have launched a projectile
      // that still needs to be scanned for below.
      if (dist <= range) {
        this.lastSeenAttack = a;
        this.threatRoll(a, mv, dist, diff);
        return;
      }
    }
    // Incoming projectiles
    if (game.projectiles) {
      for (const p of game.projectiles) {
        if (p.owner === f || this.seenProjectiles.has(p)) continue;
        const dx = f.x - p.x;
        if (dx * p.vx <= 0) continue; // moving away
        const adx = Math.abs(dx);
        if (adx > 360) continue;
        this.seenProjectiles.add(p);
        const eta = adx / Math.abs(p.vx); // seconds
        const reactFrames = diff.react[0] + Math.random() * (diff.react[1] - diff.react[0]);
        const delay = Math.round(reactFrames * 0.7);
        if (Math.random() < diff.jump * 0.75 && eta > 0.22) {
          // jump over the projectile
          this.queueAction(this.frame + Math.min(delay, 6), 'up', 'toward');
          this.plan = null;
          this.jumpIn = { until: this.frame + 50, start: this.frame };
          this.nextDecisionFrame = this.frame + 35;
        } else if (Math.random() < diff.block + 0.15) {
          const startTicks = Math.round(eta * 60) - 3;
          const at = this.frame + Math.max(0, Math.min(startTicks, delay + 8));
          this.pendingGuard = { at, until: this.frame + Math.round(eta * 60) + 16, type: 'stand', ref: null };
          this.nextDecisionFrame = this.frame + Math.round(eta * 60) + 16;
        }
      }
    }
  }

  threatRoll(a, mv, dist, diff) {
    const f = this.fighter;
    const reactFrames = diff.react[0] + Math.random() * (diff.react[1] - diff.react[0]);
    let chance = diff.block;
    if (f.health < 30) chance += 0.08;
    if (mv.type === 'special') chance += 0.05;
    if (this.tempoBoost) chance = Math.min(0.96, chance + this.tempoBoost * 0.03);
    if (Math.random() > chance) return; // failed to react in time
    const activeIn = Math.max(1, mv.startup - a.frame); // frames until active (approx, AI sees one tick late)
    const totalLeft = Math.max(activeIn, mv.startup + mv.active - a.frame) + 4;
    let type;
    if (mv.level === 'low') type = 'crouch';
    else if (mv.level === 'high') type = 'stand';
    else type = Math.random() < 0.78 ? 'stand' : 'crouch';
    // imperfect guard-reading on lower difficulties
    if (Math.random() > diff.guardIQ) {
      if (mv.level === 'low') type = 'stand';
      else if (mv.level === 'high') type = 'crouch';
    }
    // Parry attempt: tap block right before impact (window is 8 frames)
    if (Math.random() < diff.parry + (this.tempoBoost || 0) * 0.02 && activeIn >= 2) {
      const at = this.frame + Math.max(0, activeIn - 4);
      this.pendingGuard = { at, until: this.frame + totalLeft + 7, type, ref: a, parry: true };
      this.nextDecisionFrame = this.frame + totalLeft + 8;
      return;
    }
    const at = this.frame + Math.round(reactFrames);
    this.pendingGuard = { at, until: this.frame + Math.max(totalLeft + 4, Math.round(reactFrames) + 12), type, ref: a };
    this.nextDecisionFrame = this.frame + totalLeft + 8;
  }

  // ---------------- decisions ----------------
  decide(dist, dirTo, opp, game) {
    const f = this.fighter, diff = this.diff;
    // difficulty pressure adapts to the state of the match
    const hpDiff = opp.health - f.health;
    let aggro = diff.aggression + (hpDiff > 15 ? 0.08 : hpDiff < -15 ? -0.05 : 0) + (opp.state === 'parried' ? 0.2 : 0);
    aggro += (this.tempoBoost || 0) * 0.02;
    this.aggression = clamp(aggro, 0.2, 1.0);

    const specialDef = SPECIALS[f.char.special.id];
    const canSpecial = f.meter >= specialDef.cost && this.specialCooldown <= 0;

    // 1) Special attack decision
    if (canSpecial && Math.random() < diff.special) {
      const maxR = this.specialMaxRange(specialDef);
      let use = dist <= maxR;
      if (specialDef.projectile) use = use && dist > 120;
      if (use) {
        this.queueAction(this.frame, 'special', 'toward');
        this.specialCooldown = 100 + Math.random() * 110;
        this.comboPlan = null; this.plan = null;
        this.nextDecisionFrame = this.frame + 36;
        return;
      }
    }

    // 2) Throw when opponent turtles up or as a close-range mixup
    if (dist < 92 && !opp.attack) {
      const turtle = opp.state === 'block';
      const chance = diff.throw + (turtle ? 0.3 : 0) + (this.tempoBoost || 0) * 0.02;
      if (Math.random() < chance) {
        this.queueAction(this.frame, 'throw', 'neutral');
        this.plan = null; this.nextDecisionFrame = this.frame + 34;
        return;
      }
    }

    // 3) Jump-in from mid range
    if (dist > 132 && dist < 235 && this.frame > this.jumpCooldown && Math.random() < diff.jump * (0.55 + this.aggression * 0.3)) {
      this.queueAction(this.frame, 'up', 'toward');
      this.jumpIn = { until: this.frame + 85, start: this.frame, attacked: false };
      this.jumpCooldown = this.frame + 80;
      this.plan = null; this.nextDecisionFrame = this.frame + 42;
      return;
    }

    // 4) Attack when in range
    const inRange = dist <= this.maxRange() + 6;
    if (inRange) {
      const oppAtk = opp.attack;
      const dangerous = oppAtk && oppAtk.frame <= oppAtk.move.startup + oppAtk.move.active && dist <= this.rangeOf(oppAtk.move) + 24;
      if (dangerous && diff.key !== 'easy' && diff.key !== 'normal' && !(f.meter >= specialDef.cost && specialDef.invulnStartup)) {
        // don't blindly attack into active attacks; reset spacing
        this.startMove('away', 8 + Math.random() * 8);
        return;
      }
      let pAttack = 0.42 + this.aggression * 0.5;
      if (opp.state === 'block') pAttack -= 0.12;
      if (hpDiff > 20) pAttack += 0.08;
      if (dangerous) pAttack *= diff.key === 'easy' ? 0.7 : 0.4;
      if (Math.random() < pAttack) {
        this.chooseAttack(dist, opp, false);
        return;
      }
      // feint / reposition
      if (dist > this.preferred + 4) this.startMove('toward', 7 + Math.random() * 8);
      else if (Math.random() < 0.45) this.startMove('away', 7 + Math.random() * 7);
      else { this.plan = null; this.nextDecisionFrame = this.frame + 4 + Math.random() * 7; }
      return;
    }

    // 5) Spacing / approach
    const cornered = (dirTo > 0 ? f.x > 1410 : f.x < 190); // wall is behind us when moving away goes toward it
    if (dist > this.preferred + 8) {
      const run = dist > 235 && Math.random() < 0.55;
      this.startMove('toward', (run ? 22 : 14) + Math.random() * 10, { run });
    } else if (cornered) {
      this.startMove('toward', 8 + Math.random() * 6);
    } else if (Math.random() < 0.55) {
      this.startMove('away', 8 + Math.random() * 8);
    } else {
      this.plan = null; this.nextDecisionFrame = this.frame + 5 + Math.random() * 8;
    }
  }

  startMove(dir, ticks, opts = {}) {
    this.plan = { dir, until: this.frame + Math.max(4, Math.round(ticks)), run: !!opts.run, start: this.frame };
    this.nextDecisionFrame = this.plan.until;
  }

  buildPlan(starterKey) {
    const base = PLANS[starterKey];
    if (!base) return [];
    const diff = this.diff, f = this.fighter, cost = f.char.special.cost;
    const steps = [base[0]];
    let follow = Math.min(diff.comboLen, base.length - 1);
    for (let i = 1; i <= follow; i++) {
      if (Math.random() > diff.combo + (this.tempoBoost || 0) * 0.03) break;
      const step = base[i];
      if (step.btn === 'special' && f.meter < cost) break;
      steps.push(step);
    }
    return steps;
  }

  chooseAttack(dist, opp, punish = false) {
    const f = this.fighter;
    const cands = [];
    const add = (key, weight) => {
      const mv = BASE_MOVES[key];
      if (weight > 0 && dist <= this.rangeOf(mv) + 9) cands.push({ key, weight });
    };
    const standBlock = opp.state === 'block' && !opp.crouching;
    const crouchBlock = opp.state === 'block' && opp.crouching;
    const crouching = opp.state === 'crouch';
    // guard breaking / mixups
    if (crouchBlock) { add('highKick', 6); add('highPunch', 3.2); add('uppercut', 0.5); }
    else if (crouching) { add('highKick', 3); add('highPunch', 1.6); add('roundhouse', 0.7); }
    if (standBlock) { add('sweep', 2.6); add('lowKick', 4.5); }
    // standard toolkit
    add('jab', 3.0);
    add('heavy', 2.4);
    add('frontKick', 2.0);
    add('highKick', 1.5);
    add('lowKick', 1.3);
    add('sweep', standBlock ? 0 : 0.8);
    if (!opp.grounded) add('uppercut', 4.5); else add('uppercut', 0.5);
    if (dist > 104) { add('roundhouse', 0.9); add('highPunch', 0.8); }
    if (punish) {
      add('heavy', 3); add('jab', 1.5);
      // extra chance to use a special as a punish
      const sp = SPECIALS[f.char.special.id];
      if (f.meter >= sp.cost && dist <= this.specialMaxRange(sp) && Math.random() < this.diff.punish) {
        this.queueAction(this.frame, 'special', 'toward');
        this.comboPlan = null; this.plan = null; this.nextDecisionFrame = this.frame + 32;
        return true;
      }
    }
    if (!cands.length) return false;
    let total = 0; for (const c of cands) total += c.weight;
    let r = Math.random() * total, pick = cands[0];
    for (const c of cands) { r -= c.weight; if (r <= 0) { pick = c; break; } }
    const steps = this.buildPlan(pick.key);
    if (!steps.length) return false;
    this.comboPlan = { steps, started: false, armFrame: this.frame + 2, expire: this.frame + 150, idx: 0 };
    this.comboIdx = 0; this.currentAttackRef = null; this.lastHits = 0;
    // remove old pending combo inputs
    this.queue.removeWhere((q) => q.combo);
    const first = steps[0];
    this.queueAction(this.frame, first.btn, first.dir, { combo: true, comboStarter: true });
    this.plan = null;
    this.nextDecisionFrame = this.frame + 34;
    return true;
  }

  // ---------------- combo hit confirmation ----------------
  trackCombo(opp) {
    const f = this.fighter;
    const plan = this.comboPlan;
    if (!plan) return;
    if (f.attack && f.attack !== this.currentAttackRef) {
      this.currentAttackRef = f.attack;
      this.lastHits = 0;
    }
    const a = f.attack;
    if (!a) {
      if (this.frame > plan.armFrame && !this.queue.a.some((q) => q.combo)) this.comboPlan = null;
      return;
    }
    if (this.frame > plan.expire) { this.comboPlan = null; return; }
    if (a.hitsLanded > this.lastHits) {
      this.lastHits = a.hitsLanded;
      // for multi-hit moves only cancel after the final hit; specials are always finishers in plans
      const isMulti = !!a.move.multi && this.lastHits < a.move.multi.length;
      if (!isMulti && plan.idx + 1 < plan.steps.length) {
        const def = opp;
        const canContinue = def.health > 0 && (def.state === 'hitstun' || def.state === 'thrown' || def.state === 'knockdown' || def.state === 'parried');
        if (canContinue) {
          const next = plan.steps[plan.idx + 1];
          if (next.btn !== 'special' || f.meter >= f.char.special.cost) {
            plan.idx++;
            this.queueAction(this.frame + this.diff.comboDelay, next.btn, next.dir, { combo: true });
          } else { this.comboPlan = null; }
        } else {
          // hit connected but opponent cannot be comboed further (e.g. launched too far)
          this.comboPlan = null;
        }
      }
    }
  }

  // ---------------- jump-in air attack ----------------
  updateJumpIn(opp, dist) {
    if (!this.jumpIn) return;
    const f = this.fighter;
    if (this.frame > this.jumpIn.until || (f.grounded && this.frame > this.jumpIn.start + 4) || f.state === 'hitstun') { this.jumpIn = null; return; }
    if (f.state === 'air' && !f.attack && !f.airAttackUsed && !f.buffer && this.queue.length === 0) {
      if (dist < 142 && f.vy > -300) {
        const btn = Math.random() < 0.6 ? 'kick' : 'punch';
        this.queueAction(this.frame, btn, 'neutral');
        this.jumpIn.attacked = true;
      }
    }
  }

  // ---------------- main per-tick update ----------------
  update(dt, game) {
    this.frame++;
    const f = this.fighter, opp = this.opponent;
    const diff = this.diff;
    if (this.specialCooldown > 0) this.specialCooldown--;
    if (this.guardActive) {
      // evaluated below
    }

    // 1. Guard activation / expiry
    if (this.guard) {
      if (this.frame > this.guard.until) this.guard = null;
    }
    if (this.pendingGuard) {
      const pg = this.pendingGuard;
      if (pg.ref && (!opp.attack || opp.attack !== pg.ref)) {
        // attack already ended before guard started: drop unless currently mid-guard
        if (this.frame < pg.at) this.pendingGuard = null;
      }
      if (this.pendingGuard && this.frame >= pg.at) {
        this.guard = { type: pg.type, until: Math.max(pg.until, this.frame + 6), parry: pg.parry };
        this.pendingGuard = null;
        this.nextDecisionFrame = Math.max(this.nextDecisionFrame, this.guard.until + 2);
        this.plan = null;
      }
    }
    this.guardActive = !!this.guard;

    // 2. Execute queued inputs
    while (this.queue.length && this.queue.peek().at <= this.frame) {
      this.executeAction(this.queue.pop());
    }

    const dist = Math.abs(opp.x - f.x);
    const dirTo = opp.x >= f.x ? 1 : -1;

    // 3. Threat reaction (guard/parry/jump-over)
    this.scanThreat(opp, game, dist, dirTo);

    // 4. Hit-confirm follow-ups
    this.trackCombo(opp);
    this.updateJumpIn(opp, dist);

    // 5. Neutral planning
    const fNeutral = f.grounded && ['idle', 'walk', 'run', 'crouch'].includes(f.state) && !f.attack;
    if (fNeutral && !this.guardActive && !this.pendingGuard) {
      if (this.comboPlan) {
        // waiting for an attack to come out or for it to finish; don't start new decisions
      } else {
        // anti-air reaction
        if (!opp.grounded && dist < 116 && this.frame > this.antiAirCooldown && opp.y < 386 && opp.vy > -260) {
          const react = diff.key === 'expert' ? 2 : diff.key === 'hard' ? 4 : diff.key === 'normal' ? 7 : 11;
          if (Math.random() < diff.antiAir) {
            this.queueAction(this.frame + react, 'punch', 'downToward', { comboStarter: false, antiAir: true });
            this.antiAirCooldown = this.frame + 36;
            this.nextDecisionFrame = this.frame + 24;
            if (f.meter >= f.char.special.cost && Math.random() < 0.3) this.queueAction(this.frame + react + 4, 'special', 'toward');
          } else this.antiAirCooldown = this.frame + 20;
        }
        // punish whiffed / recovering attacks
        if (opp.attack && opp.attack !== this.punishRef) {
          const om = opp.attack.move;
          const inRecovery = opp.attack.frame > om.startup + om.active;
          if (inRecovery && (opp.state === 'attack' || opp.state === 'air')) {
            this.punishRef = opp.attack;
            if (Math.random() < diff.punish && dist <= this.maxRange() + 40) {
              const react = diff.key === 'expert' ? 0 : diff.key === 'hard' ? 1 : diff.key === 'normal' ? 3 : 6;
              if (dist > this.maxRange() + 6) this.startMove('toward', 5 + react);
              else { this.queueAction(this.frame + react, 'punch', 'toward', { combo: false }); this.nextDecisionFrame = this.frame + 24; this.startMove('toward', 3); }
            }
          }
        }
        // parried opponent: always punish
        if (opp.state === 'parried' && this.frame >= this.nextDecisionFrame) {
          if (dist <= this.maxRange() + 12) {
            this.chooseAttack(dist, opp, true);
          } else this.startMove('toward', 10);
        }
        // regular decision cadence
        if (this.frame >= this.nextDecisionFrame) {
          if (this.plan && this.frame < this.plan.until) { /* keep moving */ }
          else {
            this.plan = null;
            this.decide(dist, dirTo, opp, game);
          }
        }
      }
    }
    // clear finished combo plan if we got interrupted
    if (this.comboPlan && (f.state === 'hitstun' || f.state === 'knockdown' || f.state === 'parried' || f.state === 'ko')) {
      this.comboPlan = null;
      this.queue.removeWhere((q) => q.combo);
    }
    // cancel pending guards if we get hit or knocked down
    if (['hitstun', 'ko', 'thrown', 'knockdown', 'getup', 'parried'].includes(f.state)) {
      this.pendingGuard = null; this.jumpIn = null;
    }
    if (f.attack) this.guard = null;
    this.guardActive = !!this.guard;

    // 6. Assemble the input snapshot
    const inp = blankInput();
    if (this.guardActive) {
      inp.block = true;
      if (this.guard.type === 'crouch') inp.down = true;
    }
    for (const b of ['up', 'down', 'punch', 'kick', 'block', 'special']) {
      if (this.hold[b] > 0) { inp[b] = true; this.hold[b]--; }
    }
    // Direction: guard > queued override > movement plan
    let dirMode = 'neutral';
    if (this.guardActive || this.pendingGuard) {
      dirMode = 'neutral';
    } else if (this.dirOverride && this.dirOverride.ticks > 0) {
      dirMode = this.dirOverride.dir; this.dirOverride.ticks--;
    } else if (this.plan && this.frame <= this.plan.until) {
      const pl = this.plan;
      if (pl.run) {
        const e = this.frame - pl.start;
        // release, tap, release, hold again => double-tap run
        if (e === 0 || e === 2) dirMode = 'neutral';
        else dirMode = pl.dir;
      } else dirMode = pl.dir;
    }
    switch (dirMode) {
      case 'toward': inp[dirTo > 0 ? 'right' : 'left'] = true; break;
      case 'away': inp[dirTo > 0 ? 'left' : 'right'] = true; break;
      case 'down': inp.down = true; break;
      case 'downToward': inp.down = true; inp[dirTo > 0 ? 'right' : 'left'] = true; break;
      case 'downAway': inp.down = true; inp[dirTo > 0 ? 'left' : 'right'] = true; break;
      default: break;
    }
    // guard holds block, but up input from jump queue must still be allowed (handled above)
    this.input = inp;
    return inp;
  }
}
