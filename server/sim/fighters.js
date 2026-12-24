// Original roster of 12 fighters and the Fighter entity (input handling + state machine).
import { GROUND_Y, clamp, FRAME } from './engine.js';
import { getMoveFor } from './combat.js';
import { integrateFighter, applyFriction } from './physics.js';

export const CHARACTERS = [
  {
    id: 'kaito', name: 'KAITO', title: 'The Rising Phoenix', style: 'karate',
    desc: 'A wandering karate master with balanced tools and a fiery reversal. Easy to learn, deadly in the right hands.',
    special: { id: 'phoenix', name: 'Phoenix Rising', desc: 'A blazing advancing uppercut that launches opponents skyward.', cost: 50 },
    stats: { power: 7, speed: 7, defense: 7, reach: 6 },
    gameplay: { speed: 246, jumpPower: 900, power: 1.0, defense: 1.0, weight: 1.0, halfWidth: 22, bodyHeight: 142, pushWidth: 46, health: 100, reach: 1.0 },
    build: { arm: 5, leg: 6.5, torso: 16, head: 15, hand: 6, foot: 8.5 },
    look: {
      skin: '#f0bd88', hair: '#231a2a', top: '#efe9dc', top2: '#c9c0ae', bottom: '#efe9dc', leg: '#e3dccd',
      belt: '#cf3340', accent: '#cf3340', glove: '#b92b38', boot: '#3a2a2a', outline: '#1a1322',
      aura: '#ff7a2f', sleeve: true, arm: '#efe9dc',
    },
  },
  {
    id: 'rina', name: 'RINA', title: 'Blade Dancer', style: 'taekwondo',
    desc: 'A taekwondo prodigy whose lightning kicks control space. Fragile, but her speed and reach are unmatched.',
    special: { id: 'storm', name: 'Crescent Storm', desc: 'A three-hit spinning kick flurry that carries foes across the arena.', cost: 50 },
    stats: { power: 6, speed: 10, defense: 5, reach: 8 },
    gameplay: { speed: 288, jumpPower: 930, power: 0.9, defense: 0.94, weight: 0.85, halfWidth: 20, bodyHeight: 138, pushWidth: 42, health: 95, reach: 1.06 },
    build: { arm: 4.5, leg: 6, torso: 14, head: 14.5, hand: 5.5, foot: 8.5 },
    look: {
      skin: '#f5c8a0', hair: '#3a1f4d', top: '#6a2c91', top2: '#a855d8', bottom: '#2f7f86', leg: '#2f7f86',
      belt: '#ffcf4d', accent: '#ffcf4d', glove: '#2f7f86', boot: '#6a2c91', outline: '#1a1322',
      aura: '#c06bff', sleeve: false, arm: '#6a2c91',
    },
  },
  {
    id: 'bruiser', name: 'BRUISER', title: 'Iron Titan', style: 'wrestler',
    desc: 'A mountain of muscle who trades speed for terrifying power. One opening is all he needs to end a fight.',
    special: { id: 'breaker', name: 'Titan Breaker', desc: 'An armored double-fist slam that shakes the ground and floors anyone close.', cost: 50 },
    stats: { power: 10, speed: 4, defense: 9, reach: 6 },
    gameplay: { speed: 192, jumpPower: 810, power: 1.22, defense: 1.12, weight: 1.45, halfWidth: 27, bodyHeight: 147, pushWidth: 54, health: 112, reach: 0.95 },
    build: { arm: 7.5, leg: 8.5, torso: 23, head: 16.5, hand: 8.5, foot: 10, shoulder: 6 },
    look: {
      skin: '#b77a4d', hair: '#2a1a14', top: '#3f6b3a', top2: '#6fa35a', bottom: '#4b3a2a', leg: '#4b3a2a',
      belt: '#c9a227', accent: '#c9a227', glove: '#5a4633', boot: '#2c211c', outline: '#17121b',
      aura: '#ffb347', sleeve: false, arm: '#b77a4d', metal: '#9aa3ad',
    },
  },
  {
    id: 'sora', name: 'SORA', title: 'Sky Ronin', style: 'ninja',
    desc: 'A shadowy shinobi specializing in hit-and-run tactics. Uses misdirection to appear right behind careless foes.',
    special: { id: 'shadow', name: 'Shadow Split', desc: 'Vanishes in a flash of smoke and reappears behind the opponent with a crescent slash.', cost: 50 },
    stats: { power: 6, speed: 9, defense: 5, reach: 7 },
    gameplay: { speed: 272, jumpPower: 940, power: 0.88, defense: 0.92, weight: 0.82, halfWidth: 20, bodyHeight: 138, pushWidth: 42, health: 92, reach: 1.0 },
    build: { arm: 4.5, leg: 6, torso: 14.5, head: 14.5, hand: 5.5, foot: 8 },
    look: {
      skin: '#e8b98f', hair: '#1b2440', top: '#1d3f73', top2: '#2d5fa8', bottom: '#22283c', leg: '#22283c',
      belt: '#4fc3f7', accent: '#4fc3f7', glove: '#1d3f73', boot: '#191d2c', outline: '#12111f',
      aura: '#4fc3f7', sleeve: true, arm: '#1d3f73', mask: '#24314a', scarf: '#39b7e8', metal: '#c7d2df',
    },
  },
  {
    id: 'mei', name: 'MEI', title: 'Jade Viper', style: 'kungfu',
    desc: 'A composed kung fu expert who controls the fight with long pokes and a serpent-shaped ki blast.',
    special: { id: 'serpent', name: 'Serpent Fang', desc: 'Fires a jade ki serpent across the stage that pierces through the opponent.', cost: 50 },
    stats: { power: 7, speed: 7, defense: 7, reach: 9 },
    gameplay: { speed: 240, jumpPower: 885, power: 0.98, defense: 0.98, weight: 0.95, halfWidth: 21, bodyHeight: 140, pushWidth: 44, health: 98, reach: 1.08 },
    build: { arm: 4.5, leg: 6, torso: 15, head: 14.5, hand: 5.5, foot: 8 },
    look: {
      skin: '#f1c39b', hair: '#1f1a22', top: '#1f7a63', top2: '#38b893', bottom: '#1f7a63', leg: '#1f7a63',
      belt: '#f0c24b', accent: '#f0c24b', glove: '#f0c24b', boot: '#2e2320', outline: '#151221',
      aura: '#5cf2b4', sleeve: false, arm: '#1f7a63', gold: '#f0c24b',
    },
  },
  {
    id: 'dante', name: 'DANTE', title: 'Neon Wolf', style: 'brawler',
    desc: 'A street brawler with explosive rushdown. Overdrive Rush lets him chain five hits and steal momentum.',
    special: { id: 'overdrive', name: 'Overdrive Rush', desc: 'A five-hit rushing flurry that overwhelms the guard and finishes with a heavy blow.', cost: 50 },
    stats: { power: 8, speed: 7, defense: 6, reach: 6 },
    gameplay: { speed: 256, jumpPower: 890, power: 1.02, defense: 0.98, weight: 1.0, halfWidth: 22, bodyHeight: 142, pushWidth: 46, health: 100, reach: 1.0 },
    build: { arm: 5.5, leg: 6.5, torso: 17, head: 15, hand: 6.5, foot: 8.5 },
    look: {
      skin: '#d99a6c', hair: '#d4551f', top: '#e07a1f', top2: '#2a2530', bottom: '#2a2530', leg: '#2a2530',
      belt: '#f5f0e6', accent: '#4fd1ff', glove: '#2a2530', boot: '#17151c', outline: '#141019',
      aura: '#ff8a1f', sleeve: true, arm: '#e07a1f',
    },
  },
  {
    id: 'kofi', name: 'KOFI', title: 'Thunder Monk', style: 'monk',
    desc: 'A cheerful warrior monk who channels lightning through his palms. Strong, sturdy and surprisingly mobile.',
    special: { id: 'thunder', name: 'Thunder Palm', desc: 'Unleashes a crackling lightning wave that stuns opponents and closes distance fast.', cost: 50 },
    stats: { power: 8, speed: 5, defense: 8, reach: 7 },
    gameplay: { speed: 230, jumpPower: 870, power: 1.1, defense: 1.04, weight: 1.15, halfWidth: 23, bodyHeight: 144, pushWidth: 48, health: 104, reach: 1.03 },
    build: { arm: 6, leg: 7, torso: 18.5, head: 15.5, hand: 7, foot: 9 },
    look: {
      skin: '#7c4b2c', hair: '#141018', top: '#e8dfc8', top2: '#f5c84c', bottom: '#e8dfc8', leg: '#ddd2b8',
      belt: '#f5c84c', accent: '#f5c84c', glove: '#f5c84c', boot: '#3a2618', outline: '#14101a',
      aura: '#ffe066', sleeve: false, arm: '#7c4b2c', headwrap: '#f5c84c', gold: '#f5c84c',
    },
  },
  {
    id: 'kurogane', name: 'KUROGANE', title: 'The Final Shogun', style: 'samurai', boss: true,
    desc: 'The legendary warlord who rules the underground circuit. Armored, relentless and wielding the Crimson Eclipse.',
    special: { id: 'eclipse', name: 'Crimson Eclipse', desc: 'A devastating armored iai slash that cleaves the air with a crescent of crimson energy.', cost: 50 },
    stats: { power: 10, speed: 6, defense: 9, reach: 8 },
    gameplay: { speed: 224, jumpPower: 850, power: 1.14, defense: 1.09, weight: 1.3, halfWidth: 25, bodyHeight: 148, pushWidth: 52, health: 110, reach: 1.08 },
    build: { arm: 6, leg: 7.2, torso: 19.5, head: 15.5, hand: 7, foot: 9.2 },
    look: {
      skin: '#c9a07a', hair: '#141018', top: '#2b2430', top2: '#6b1f2a', bottom: '#1c1722', leg: '#1c1722',
      belt: '#d9a441', accent: '#d9a441', gold: '#e0b34c', glove: '#3a3140', boot: '#141018', outline: '#0e0b14',
      aura: '#ff3b52', sleeve: true, arm: '#2b2430', mask: '#2a2430', metal: '#5b5f6b', cape: '#7c1626',
    },
  },
  {
    id: 'zara', name: 'ZARA', title: 'Solar Striker', style: 'muaythai',
    desc: 'A fierce Muay Thai champion whose blazing knees and roundhouses dominate close and mid range.',
    special: { id: 'sunburst', name: 'Sunburst Flurry', desc: 'A scorching four-hit spinning kick combo that launches foes across the stage.', cost: 50 },
    stats: { power: 8, speed: 9, defense: 6, reach: 7 },
    gameplay: { speed: 274, jumpPower: 915, power: 1.04, defense: 0.96, weight: 0.92, halfWidth: 20, bodyHeight: 140, pushWidth: 44, health: 98, reach: 1.05 },
    build: { arm: 4.8, leg: 6.4, torso: 15, head: 14.5, hand: 5.8, foot: 8.6 },
    look: {
      skin: '#d49464', hair: '#231418', top: '#b82838', top2: '#e85d3c', bottom: '#231a2a', leg: '#231a2a',
      belt: '#ffd166', accent: '#ffd166', glove: '#b82838', boot: '#2b1b1d', outline: '#170f18',
      aura: '#ffb703', sleeve: false, arm: '#d49464', headwrap: '#ffd166',
    },
  },
  {
    id: 'vex', name: 'VEX', title: 'Volt Ronin', style: 'cyber',
    desc: 'A high-voltage street duelist clad in cyber gear who controls space with blistering shockwaves.',
    special: { id: 'volt', name: 'Volt Surge', desc: 'Fires a crackling cyan plasma wave that shocks and pushes back opponents.', cost: 50 },
    stats: { power: 7, speed: 8, defense: 6, reach: 9 },
    gameplay: { speed: 266, jumpPower: 905, power: 0.98, defense: 0.96, weight: 0.94, halfWidth: 21, bodyHeight: 142, pushWidth: 45, health: 98, reach: 1.08 },
    build: { arm: 5, leg: 6.4, torso: 16, head: 15, hand: 6, foot: 8.6 },
    look: {
      skin: '#e4b898', hair: '#1d2738', top: '#1c2538', top2: '#00c8ff', bottom: '#181e2c', leg: '#181e2c',
      belt: '#00f0ff', accent: '#00f0ff', glove: '#22324d', boot: '#111622', outline: '#0b0f1c',
      aura: '#00f0ff', sleeve: true, arm: '#1c2538', scarf: '#00c8ff', metal: '#92a8c8',
    },
  },
  {
    id: 'boris', name: 'BORIS', title: 'Glacier Guard', style: 'sambo',
    desc: 'An unstoppable mountain grappler with frost-hardened armor and devastating ground slams.',
    special: { id: 'glacier', name: 'Glacier Slam', desc: 'An armored ice-charged double strike that shatters the floor and sends rivals flying.', cost: 50 },
    stats: { power: 9, speed: 5, defense: 10, reach: 6 },
    gameplay: { speed: 204, jumpPower: 825, power: 1.18, defense: 1.14, weight: 1.4, halfWidth: 26, bodyHeight: 146, pushWidth: 53, health: 112, reach: 0.97 },
    build: { arm: 7.2, leg: 8.2, torso: 22, head: 16, hand: 8, foot: 9.8, shoulder: 5 },
    look: {
      skin: '#ebc7ae', hair: '#c8d6e5', top: '#2b4f78', top2: '#6fa4d9', bottom: '#233040', leg: '#233040',
      belt: '#d9ecff', accent: '#9ae6ff', glove: '#3d6e9c', boot: '#1e2736', outline: '#0f1624',
      aura: '#7fe9ff', sleeve: true, arm: '#2b4f78', metal: '#b8d4ec',
    },
  },
  {
    id: 'lyra', name: 'LYRA', title: 'Mist Phantom', style: 'acrobat',
    desc: 'An elusive shadow acrobat who drifts like smoke and strikes from blind spots with razor precision.',
    special: { id: 'phantom', name: 'Mist Blink', desc: 'Phases through the air in violet mist and strikes from behind the opponent.', cost: 50 },
    stats: { power: 7, speed: 10, defense: 5, reach: 7 },
    gameplay: { speed: 284, jumpPower: 945, power: 0.92, defense: 0.92, weight: 0.84, halfWidth: 20, bodyHeight: 138, pushWidth: 42, health: 94, reach: 1.04 },
    build: { arm: 4.5, leg: 6, torso: 14.2, head: 14.5, hand: 5.5, foot: 8.2 },
    look: {
      skin: '#eed0be', hair: '#2e1e48', top: '#3f2260', top2: '#9b5de5', bottom: '#221438', leg: '#221438',
      belt: '#f15bb5', accent: '#f15bb5', glove: '#3f2260', boot: '#1b112c', outline: '#110a1c',
      aura: '#c77dff', sleeve: false, arm: '#3f2260', mask: '#2b1844', scarf: '#f15bb5',
    },
  },
];

export const CHARACTER_MAP = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
export const getChar = (id) => CHARACTER_MAP[id] || CHARACTERS[0];

export function blankInput() {
  return { left: false, right: false, up: false, down: false, punch: false, kick: false, block: false, special: false };
}

let fighterSeq = 0;

export class Fighter {
  constructor(char, playerIndex, x, facing, opts = {}) {
    this.uid = ++fighterSeq;
    this.char = typeof char === 'string' ? getChar(char) : char;
    this.playerIndex = playerIndex; // 0 = P1 / left, 1 = P2 / right
    this.isAI = !!opts.isAI;
    this.gp = this.char.gameplay;
    this.halfWidth = this.gp.halfWidth;
    this.pushWidth = this.gp.pushWidth;
    this.bodyHeight = this.gp.bodyHeight;
    this.maxHealth = this.gp.health;
    this.health = this.maxHealth;
    this.meter = 0;
    this.maxMeter = 100;
    this.facing = facing;
    this.x = x; this.y = GROUND_Y;
    this.prevInput = blankInput();
    this.wishVx = 0;
    this.events = [];
    this.stats = { damage: 0, maxCombo: 0, hits: 0, blocks: 0, parries: 0, specials: 0 };
    this.resetRound(x, facing, { keepMeter: false, keepHealth: false });
  }

  resetRound(x, facing, opts = {}) {
    this.x = x; this.y = GROUND_Y; this.vx = 0; this.vy = 0; this.wishVx = 0;
    this.facing = facing; this.grounded = true; this.justLanded = false;
    if (!opts.keepHealth) this.health = this.maxHealth;
    if (!opts.keepMeter) this.meter = 0;
    this.state = 'idle'; this.stateTime = 0; this.animTime = 0;
    this.walkDir = 1; this.running = false; this.crouching = false; this.blocking = false;
    this.attack = null; this.hitstunDuration = 0; this.hitAnim = 'hit'; this.stateTimer = 0;
    this.buffer = null; this.parryWindow = 0; this.parryCooldown = 0; this.counterReady = 0;
    this.invuln = 0; this.flash = 0; this.airAttackUsed = false; this.jumps = 0;
    this.comboHits = 0; this.comboDamage = 0; this.juggleCount = 0; this.wallSplatLock = 0;
    this.runningFrames = 0; this.blockChain = 0; this.dashTimer = 0;
    this.prevInput = blankInput(); this.events.length = 0;
    this.frameCounter = 0; this.lastPunchPress = -99; this.lastKickPress = -99;
    // per-round flags used by combat
    this.hitBy = null; this.armorHits = 0; this.tookDamageThisRound = false;
    this.lowProfile = false;
  }

  pstate(state) {
    if (this.state !== state) { this.state = state; this.stateTime = 0; }
  }

  emit(type, data) { this.events.push({ type, ...(data || {}) }); }

  isCrouching() {
    if (this.state === 'crouch') return true;
    if (this.state === 'block' && this.crouching) return true;
    if (this.state === 'attack' && this.attack && this.attack.move.crouchFlag) return true;
    return false;
  }

  isAttacking() { return !!this.attack && (this.state === 'attack' || this.state === 'air'); }

  canBeHit() {
    if (this.invuln > 0) return false;
    if (['ko', 'knockdown', 'getup', 'thrown', 'win', 'lose', 'intro'].includes(this.state)) return false;
    return true;
  }

  isBlockingState() { return this.state === 'block' && this.blocking; }

  addMeter(v) { this.meter = clamp(this.meter + v, 0, this.maxMeter); }

  // Called when the round starts. Freezes fighters into their intro animation.
  enterIntro() {
    this.pstate('intro'); this.wishVx = 0; this.vx = 0; this.attack = null; this.blocking = false; this.crouching = false;
  }
  enterFight() {
    if (this.state === 'intro') this.pstate('idle');
  }
  enterWin() { this.attack = null; this.pstate('win'); this.wishVx = 0; this.vx = 0; this.blocking = false; this.crouching = false; this.emit('win'); }
  enterLose() { this.attack = null; this.pstate('lose'); this.wishVx = 0; this.vx = 0; this.blocking = false; this.crouching = false; this.emit('lose'); }
  enterKO() {
    this.attack = null; this.pstate('ko'); this.grounded = true; this.y = GROUND_Y; this.vx = 0; this.vy = 0; this.wishVx = 0; this.invuln = 9999; this.blocking = false; this.crouching = false;
  }

  update(dt, input, opp) {
    this.frameCounter++;
    const J = (k) => !!input[k] && !this.prevInput[k];
    const pressed = {
      left: J('left'), right: J('right'), up: J('up'), down: J('down'),
      punch: J('punch'), kick: J('kick'), block: J('block'), special: J('special'),
    };
    this.stateTime += dt; this.animTime += dt;
    if (this.invuln > 0 && this.invuln < 9000) this.invuln--;
    if (this.parryCooldown > 0) this.parryCooldown--;
    if (this.counterReady > 0) this.counterReady--;
    if (this.wallSplatLock > 0) this.wallSplatLock--;
    if (this.flash > 0) this.flash--;
    this.wishVx = 0;

    // ---- landing resolution ----
    if (this.justLanded) {
      this.justLanded = false;
      if (['hitstun', 'parried', 'thrown', 'air'].includes(this.state)) {
        if (this.state === 'air') {
          this.attack = null; this.airAttackUsed = false;
          this.pstate('idle'); this.emit('land');
        } else if (this.state === 'parried') {
          this.attack = null; this.pstate('idle'); this.emit('land');
        } else {
          // knocked out of the air: knockdown with a dust burst
          this.attack = null; this.hitstunDuration = 0; this.vx *= 0.3;
          this.pstate('knockdown'); this.stateTimer = 0.46; this.knockTimer = 0.46;
          this.emit('knockdown');
        }
      }
    }

    // ---- parry input window ----
    if (pressed.block && this.grounded && !(this.state === 'block' && this.stateTimer > 0)) { this.parryWindow = 8; }
    else if (this.parryWindow > 0) this.parryWindow--;

    // ---- input buffering ----
    if (this.buffer) { this.buffer.time--; if (this.buffer.time <= 0) this.buffer = null; }
    const bothAttacks = input.punch && input.kick;
    if (pressed.punch && pressed.kick) {
      this.buffer = { type: 'throw', time: 9 };
      this.lastPunchPress = this.frameCounter; this.lastKickPress = this.frameCounter;
    } else if (bothAttacks && (pressed.punch || pressed.kick)) {
      this.buffer = { type: 'throw', time: 9 };
      this.lastPunchPress = this.frameCounter; this.lastKickPress = this.frameCounter;
    } else {
      if (pressed.punch && !input.kick) { this.buffer = { type: 'punch', time: 8 }; this.lastPunchPress = this.frameCounter; }
      if (pressed.kick && !input.punch) { this.buffer = { type: 'kick', time: 8 }; this.lastKickPress = this.frameCounter; }
    }
    if (pressed.special) this.buffer = { type: 'special', time: 9 };

    // ---- frozen states ----
    if (this.state === 'ko') { this.prevInput = { ...input }; return; }
    if (this.state === 'win' || this.state === 'lose' || this.state === 'intro') {
      this.wishVx = 0; this.prevInput = { ...input }; return;
    }

    // ---- face the opponent while neutral (not mid-attack / airborne) ----
    const neutral = ['idle', 'walk', 'run', 'crouch', 'block'].includes(this.state);
    if (opp && this.grounded && neutral) {
      const want = opp.x >= this.x ? 1 : -1;
      if (want !== this.facing && Math.abs(opp.x - this.x) > 4) this.facing = want;
    }

    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const fwdHeld = dir !== 0 && dir === this.facing;
    const backHeld = dir !== 0 && dir === -this.facing;

    // ---- state logic ----
    // ---- blockstun: locked in guard until timer expires ----
    if (this.state === 'block' && this.stateTimer > 0) {
      this.stateTimer -= dt;
      this.blocking = true;
      this.wishVx = 0;
      if (this.stateTimer <= 0) {
        this.stateTimer = 0;
        if (!input.block) {
          this.blocking = false;
          this.crouching = false;
          this.pstate(input.down && this.grounded ? 'crouch' : 'idle');
        }
      }
      this.prevInput = { ...input };
      return;
    }

    let cancelledThisTick = false;
    if (this.state === 'attack') {
      const a = this.attack, mv = a.move;
      // cancel window: cancel a confirmed normal into another attack
      if (a.hitConfirmed && mv.cancelable && this.buffer && this.buffer.type !== 'throw' &&
          this.frameCounter >= a.confirmFrame && this.frameCounter <= a.confirmFrame + (mv.cancelWindow ?? 5) &&
          a.frame >= mv.startup + (a.confirmOffset ?? 0)) {
        const b = this.buffer;
        if (this.startAttack(b.type, input, opp)) { this.buffer = null; cancelledThisTick = true; }
      }
    }
    if (this.state === 'attack' && this.attack && !cancelledThisTick) {
      const a = this.attack, mv = a.move;
      // advance during active/lunge frames
      const adv = mv.advance ? mv.advance / Math.max(1, mv.startup + mv.active) : 0;
      if (a.frame < mv.startup + mv.active && adv) this.wishVx = this.facing * (adv * 60);
      a.frame++;
      if (a.frame === mv.startup) this.emit('swing', { move: mv });
      if (a.frame >= mv.startup + mv.active + mv.recovery) {
        this.attack = null;
        this.pstate(input.down && this.grounded ? 'crouch' : 'idle');
      }
    } else if (this.state === 'air') {
      // jump attacks
      if (this.attack) {
        const a = this.attack, mv = a.move;
        a.frame++;
        if (a.frame === mv.startup) this.emit('swing', { move: mv });
        if (a.frame >= mv.startup + mv.active + mv.recovery) this.attack = null;
      } else if (this.buffer && (this.buffer.type === 'punch' || this.buffer.type === 'kick') && !this.airAttackUsed) {
        if (this.startAttack(this.buffer.type, input, opp)) { this.buffer = null; this.airAttackUsed = true; }
      }
    } else if (this.state === 'hitstun') {
      if (this.grounded) {
        this.hitstunDuration -= dt;
        if (this.hitstunDuration <= 0) {
          this.pstate(input.down ? 'crouch' : 'idle');
          this.comboHits = 0; this.comboDamage = 0;
        }
      } else {
        // hit while airborne: timer is paused until we land
      }
    } else if (this.state === 'parried') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.pstate('idle');
    } else if (this.state === 'knockdown') {
      this.stateTimer -= dt;
      this.knockTimer -= dt;
      if (this.stateTimer <= 0) {
        this.pstate('getup'); this.stateTimer = 0.2; this.invuln = Math.max(this.invuln, 16);
        this.emit('getup');
      }
    } else if (this.state === 'getup') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) { this.pstate('idle'); this.invuln = Math.max(this.invuln, 8); }
    } else if (this.state === 'thrown') {
      // physics carries the body; landing check turns this into a knockdown
    } else if (neutral || this.state === 'block') {
      // --- neutral actions, in priority order ---
      // 1) buffered attack / special / throw
      if (this.buffer) {
        const b = this.buffer;
        if (b.type === 'punch' || b.type === 'kick') {
          if (this.startAttack(b.type, input, opp)) this.buffer = null;
        } else if (b.type === 'special') {
          if (this.startAttack('special', input, opp)) this.buffer = null;
          else this.buffer = null; // not enough meter / unavailable
        } else if (b.type === 'throw') {
          if (this.startAttack('throw', input, opp)) this.buffer = null;
        }
      }
    }

    // Re-evaluate neutral movement only if we did not enter an attack/air state above
    if (['idle', 'walk', 'run', 'crouch', 'block'].includes(this.state)) {
      if (pressed.up && this.grounded) {
        this.performJump(dir);
      } else if (input.block && this.grounded) {
        this.pstate('block');
        this.blocking = true;
        this.crouching = !!input.down;
        this.running = false;
      } else if (input.down && this.grounded) {
        this.blocking = false; this.running = false;
        this.crouching = true;
        this.pstate('crouch');
      } else {
        this.blocking = false;
        this.crouching = false;
        if (dir !== 0) {
          // double-tap forward to run
          const forwardTap = pressed.right && this.facing === 1 || pressed.left && this.facing === -1;
          if (forwardTap) {
            if (this.lastForwardTap && this.frameCounter - this.lastForwardTap <= 15) this.running = true;
            this.lastForwardTap = this.frameCounter;
          }
          if (dir !== this.facing) this.running = false;
          const canRun = this.running && dir === this.facing;
          const spd = this.gp.speed * (dir === this.facing ? 1 : 0.8) * (canRun ? 1.55 : 1);
          this.wishVx = dir * spd;
          this.walkDir = dir === this.facing ? 1 : -1;
          this.pstate(canRun ? 'run' : 'walk');
        } else {
          this.running = false;
          this.pstate('idle');
        }
      }
    } else if (this.state === 'air') {
      // nothing extra: physics handles arc
    }

    // If a hit/throw interrupted an action in combat, keep prevInput updated below.
    this.prevInput = { ...input };
  }

  performJump(dir) {
    const spd = this.gp.speed;
    this.attack = null; this.buffer = this.buffer && this.buffer.time > 2 ? this.buffer : null;
    this.pstate('air');
    this.grounded = false;
    this.vy = -this.gp.jumpPower;
    this.vx = dir !== 0 ? dir * spd * 0.85 : 0;
    this.wishVx = 0; this.crouching = false; this.blocking = false; this.running = false;
    this.airAttackUsed = false;
    this.emit('jump');
  }

  // Decide the contextual move from held directions and try to start it.
  startAttack(type, input, opp) {
    if (this.isAI === false && type === 'throw' && this.buffer && this.buffer.time < 0) return false;
    let mv = getMoveFor(this, type, input, opp);
    if (!mv) return false;
    if (mv.cost && this.meter < mv.cost) {
      if (!this._noMeterWarned || this.frameCounter - this._noMeterWarned > 30) {
        this._noMeterWarned = this.frameCounter;
        this.emit('nomana');
      }
      return false;
    }
    if (mv.cost) { this.meter -= mv.cost; this.stats.specials++; }
    if (this.grounded) this.wishVx = 0;
    this.attack = {
      move: mv, frame: 0, hitDone: 0, hitTargets: 0, lastHitFrame: -99, lastHitIndex: -1,
      hitConfirmed: false, confirmFrame: -1, confirmOffset: 0, blockedOnce: false, spawned: false,
      hitsLanded: 0,
    };
    if (mv.invulnStartup) this.invuln = Math.max(this.invuln, mv.invulnStartup);
    this.stateTimer = 0;
    this.crouching = !!mv.crouchFlag;
    this.blocking = false; this.running = false;
    if (this.grounded) this.pstate('attack'); else this.state = 'air';
    this.emit('attack', { move: mv, char: this.char.id });
    if (mv.onStart) mv.onStart(this, opp);
    return true;
  }

  // Put the fighter into hitstun. Amounts are in seconds (converted from frames by combat).
  enterHitstun(duration, hitAnim, launched) {
    this.attack = null; this.buffer = null; this.blocking = false; this.crouching = false; this.running = false;
    this.pstate('hitstun');
    this.stateTime = 0;
    this.hitstunDuration = duration;
    this.hitAnim = hitAnim || 'hit';
    if (launched) this.grounded = false;
  }

  // Apply the knockback impulse. kx positive = away from attacker along attacker's facing.
  applyKnockback(attackerFacing, kx, ky) {
    this.facing = -attackerFacing; // face the attacker while recovering unless launched (overwritten when neutral)
    this.vx = attackerFacing * kx;
    if (ky > 0) { this.vy = -ky; this.grounded = false; this.y = Math.min(this.y, GROUND_Y - 0.1); }
  }

  drainEvents() { const e = this.events; this.events = []; return e; }
}
