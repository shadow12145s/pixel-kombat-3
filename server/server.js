// PIXEL KOMBAT 3 — 100% Server-Authoritative Socket.IO Multiplayer Backend.
// Runs the exact core Fighter + Combat + Physics simulation at 60 Hz per active room.
// Clients send ONLY sanitized inputs; clients are NEVER trusted for health, damage,
// positions, rounds, timer, or match results.
import http from 'node:http';
import crypto from 'node:crypto';
import { Server } from 'socket.io';
import { STEP, GROUND_Y } from './sim/engine.js';
import { Fighter, getChar, blankInput } from './sim/fighters.js';
import { Combat, STAGE_LEFT, STAGE_RIGHT } from './sim/combat.js';
import { integrateFighter, applyFriction, resolvePushboxes, clampBodyToWalls } from './sim/physics.js';

const PORT = Number(process.env.PORT) || 8081;
const GAME_URL = process.env.GAME_URL || 'https://shadow12145s.github.io/pixel-kombat-3/';
const RECONNECT_GRACE_MS = 20000;
const ROUND_TIME = 60;
const ROUNDS_TO_WIN = 2;
const START_X = [640, 960];
const STAGE_BOUNDS = { bounds: { left: STAGE_LEFT, right: STAGE_RIGHT } };
const SIM_TICK_MS = Math.round(STEP * 1000); // ~16ms (60 Hz)
const SNAPSHOT_EVERY_TICKS = 2;              // 30 Hz authoritative snapshots

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INPUT_KEYS = ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special'];
const VALID_CHARS = new Set([
  'kaito', 'rina', 'bruiser', 'sora', 'mei', 'dante', 'kofi', 'kurogane',
  'zara', 'vex', 'boris', 'lyra',
]);
const VALID_STAGES = new Set([
  'dojo', 'neon', 'temple', 'rooftop', 'forest', 'underground', 'volcano', 'glacier',
]);

// Explicit CORS configuration for GitHub Pages + local development + custom CORS_ORIGIN env var.
const EXTRA_ORIGINS = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (EXTRA_ORIGINS.includes('*')) return true;
  if (EXTRA_ORIGINS.includes(origin)) return true;
  if (origin === 'https://shadow12145s.github.io') return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  return false;
}

function applyHttpCors(req, res) {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else if (!origin) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

const rooms = new Map();      // code -> room
const socketRoom = new Map(); // socket.id -> { code, player }

function makeCode() {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) code += CODE_CHARS[bytes[i] % CODE_CHARS.length];
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function sanitizeInput(raw) {
  const out = blankInput();
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const k of INPUT_KEYS) out[k] = !!src[k];
  return out;
}

function roomSummary(room, kind, player) {
  return {
    kind,
    code: room.code,
    player,
    players: room.slots.filter((sl) => sl && (sl.socketId || sl.disconnectTimer)).length,
    connected: [!!(room.slots[0] && room.slots[0].socketId), !!(room.slots[1] && room.slots[1].socketId)],
    ready: [!!room.ready[0], !!room.ready[1]],
    chars: [room.chars[0], room.chars[1]],
    stage: room.stage,
    started: !!room.started,
  };
}

function broadcastRoom(room, kind = 'updated') {
  for (let i = 0; i < 2; i++) {
    const sid = room.slots[i] && room.slots[i].socketId;
    if (sid) io.to(sid).emit('room', roomSummary(room, kind, i));
  }
}

// ------------------------------------------------------------ authoritative simulation
function createMatchSim(room) {
  const f1 = new Fighter(getChar(room.chars[0]), 0, START_X[0], 1, { isAI: false });
  const f2 = new Fighter(getChar(room.chars[1]), 1, START_X[1], -1, { isAI: false });
  const sim = {
    fighters: [f1, f2],
    projectiles: [],
    hitstop: 0,
    mode: 'versus',
    phase: 'intro',
    phaseTimer: 1.0,
    round: 1,
    roundsWon: [0, 0],
    roundsToWin: ROUNDS_TO_WIN,
    timer: ROUND_TIME,
    inputs: [blankInput(), blankInput()],
    tickCount: 0,
    koTimer: 0,
    koWinner: -1,
    koDraw: false,
    cam: { shake() {}, kickZoom() {} },
    onHit() {},
    onBlock() {},
    onParry() {},
    onWallSplat() {},
    onProjectileSpawn() {},
  };
  sim.combat = new Combat(sim);
  f1.resetRound(START_X[0], 1);
  f2.resetRound(START_X[1], -1);
  f1.enterIntro();
  f2.enterIntro();
  return sim;
}

function startNextRound(sim) {
  sim.phase = 'intro';
  sim.phaseTimer = 0.95;
  sim.hitstop = 0;
  sim.projectiles = [];
  sim.timer = ROUND_TIME;
  sim.koTimer = 0;
  sim.koWinner = -1;
  sim.koDraw = false;
  sim.inputs = [blankInput(), blankInput()];
  const [f1, f2] = sim.fighters;
  f1.resetRound(START_X[0], 1);
  f2.resetRound(START_X[1], -1);
  f1.enterIntro();
  f2.enterIntro();
}

function packFighter(f) {
  return {
    x: Math.round(f.x * 10) / 10,
    y: Math.round(f.y * 10) / 10,
    vx: Math.round(f.vx || 0),
    vy: Math.round(f.vy || 0),
    health: Math.round(f.health * 10) / 10,
    maxHealth: f.maxHealth,
    meter: Math.round(f.meter * 10) / 10,
    state: f.state,
    hitAnim: f.hitAnim || 'hit',
    facing: f.facing,
    grounded: !!f.grounded,
    combo: f.comboHits || 0,
    comboDamage: f.comboDamage || 0,
    maxCombo: f.maxCombo || 0,
    flash: f.flash || 0,
    animTime: Math.round((f.animTime || 0) * 100) / 100,
    stateTime: Math.round((f.stateTime || 0) * 100) / 100,
    blocking: !!f.blocking,
    crouching: !!f.crouching,
    attack: f.attack && f.attack.move ? {
      key: f.attack.move.key,
      frame: f.attack.frame || 0,
      special: !!f.attack.move.special,
    } : null,
  };
}

function buildSnapshot(sim) {
  return {
    p1: packFighter(sim.fighters[0]),
    p2: packFighter(sim.fighters[1]),
    projectiles: (sim.projectiles || []).slice(0, 6).map((p) => ({
      x: Math.round(p.x),
      y: Math.round(p.y),
      vx: Math.round(p.vx || 0),
      dir: p.dir === -1 ? -1 : 1,
      w: p.w || 60,
      h: p.h || 40,
      kind: p.kind || 'serpent',
      aura: (p.owner && p.owner.char && p.owner.char.look && p.owner.char.look.aura) || '#7fe9ff',
    })),
    timer: Math.round(sim.timer * 10) / 10,
    round: sim.round,
    roundsWon: [sim.roundsWon[0], sim.roundsWon[1]],
    phase: sim.phase,
    seq: sim.tickCount,
  };
}

function stopRoomSim(room) {
  if (room.simTimer) {
    clearInterval(room.simTimer);
    room.simTimer = null;
  }
  room.sim = null;
}

function endMatch(room, winnerIdx, reason = 'ko') {
  const f1 = room.sim && room.sim.fighters[0];
  const f2 = room.sim && room.sim.fighters[1];
  const winnerName = winnerIdx === 0
    ? (f1 ? f1.char.name : 'P1')
    : winnerIdx === 1
      ? (f2 ? f2.char.name : 'P2')
      : String(winnerIdx);
  const finalSnap = room.sim ? buildSnapshot(room.sim) : null;
  if (finalSnap) io.to(room.code).emit('state', finalSnap);
  stopRoomSim(room);
  room.started = false;
  room.ready = [false, false];
  io.to(room.code).emit('matchOver', {
    winner: winnerName,
    winnerIndex: typeof winnerIdx === 'number' ? winnerIdx : -1,
    reason,
    roundsWon: finalSnap ? finalSnap.roundsWon : [0, 0],
  });
  broadcastRoom(room, 'updated');
}

function stepRoomSim(room) {
  const sim = room.sim;
  if (!sim || !room.started) return;

  // Pause authoritative sim while either player is temporarily reconnecting.
  const bothConnected = !!(room.slots[0] && room.slots[0].socketId && room.slots[1] && room.slots[1].socketId);
  if (!bothConnected) return;

  sim.tickCount++;
  const [a, b] = sim.fighters;

  if (sim.phase === 'intro') {
    sim.phaseTimer -= STEP;
    a.stateTime += STEP; a.animTime += STEP;
    b.stateTime += STEP; b.animTime += STEP;
    if (sim.phaseTimer <= 0) {
      sim.phase = 'fight';
      a.enterFight();
      b.enterFight();
      io.to(room.code).emit('state', buildSnapshot(sim));
    }
  } else if (sim.phase === 'fight') {
    if (sim.hitstop > 0) {
      sim.hitstop--;
    } else {
      a.update(STEP, sim.inputs[0], b);
      b.update(STEP, sim.inputs[1], a);
      applyFriction(a, STEP); applyFriction(b, STEP);
      integrateFighter(a, STEP); integrateFighter(b, STEP);
      resolvePushboxes(a, b);
      clampBodyToWalls(a, STAGE_BOUNDS, a.state === 'hitstun');
      clampBodyToWalls(b, STAGE_BOUNDS, b.state === 'hitstun');
      sim.combat.update(STEP);
      a.drainEvents();
      b.drainEvents();
    }
    sim.timer = Math.max(0, sim.timer - STEP);
    if (a.health <= 0 || b.health <= 0) {
      let winner;
      if (a.health <= 0 && b.health <= 0) winner = a.health / a.maxHealth >= b.health / b.maxHealth ? 0 : 1;
      else winner = a.health <= 0 ? 1 : 0;
      sim.roundsWon[winner]++;
      sim.phase = 'ko';
      sim.koTimer = 0;
      sim.koWinner = winner;
      sim.koDraw = false;
      sim.fighters[1 - winner].enterKO();
      io.to(room.code).emit('state', buildSnapshot(sim));
    } else if (sim.timer <= 0) {
      const ra = a.health / a.maxHealth, rb = b.health / b.maxHealth;
      sim.phase = 'ko';
      sim.koTimer = 0;
      if (Math.abs(ra - rb) < 0.0001) {
        sim.koWinner = -1;
        sim.koDraw = true;
        a.enterLose(); b.enterLose();
      } else {
        const winner = ra > rb ? 0 : 1;
        sim.roundsWon[winner]++;
        sim.koWinner = winner;
        sim.koDraw = false;
        sim.fighters[winner].enterWin();
        sim.fighters[1 - winner].enterLose();
      }
      io.to(room.code).emit('state', buildSnapshot(sim));
    }
  } else if (sim.phase === 'ko') {
    sim.koTimer += STEP;
    a.stateTime += STEP; a.animTime += STEP;
    b.stateTime += STEP; b.animTime += STEP;
    if (!sim.koDraw && sim.koTimer >= 0.5 && sim.koWinner >= 0) {
      const wf = sim.fighters[sim.koWinner];
      if (wf.state !== 'win') wf.enterWin();
    }
    if (sim.koTimer >= 2.6) {
      if (!sim.koDraw && sim.koWinner >= 0 && sim.roundsWon[sim.koWinner] >= sim.roundsToWin) {
        endMatch(room, sim.koWinner, sim.timer <= 0 ? 'timeout' : 'ko');
        return;
      }
      if (!sim.koDraw) sim.round++;
      startNextRound(sim);
      io.to(room.code).emit('state', buildSnapshot(sim));
    }
  }

  if (sim.tickCount % SNAPSHOT_EVERY_TICKS === 0) {
    io.to(room.code).emit('state', buildSnapshot(sim));
  }
}

function startRoomSim(room) {
  stopRoomSim(room);
  room.sim = createMatchSim(room);
  room.started = true;
  const payload = {
    code: room.code,
    p1: { char: room.chars[0] },
    p2: { char: room.chars[1] },
    stage: room.stage,
  };
  io.to(room.code).emit('match', payload);
  io.to(room.code).emit('state', buildSnapshot(room.sim));
  room.simTimer = setInterval(() => stepRoomSim(room), SIM_TICK_MS);
  broadcastRoom(room, 'updated');
}

// ------------------------------------------------------------ room lifecycle
function finalizeLeaveSlot(room, idx, notify = true) {
  const slot = room.slots[idx];
  if (slot && slot.disconnectTimer) clearTimeout(slot.disconnectTimer);
  room.slots[idx] = null;
  room.ready[idx] = false;

  const remainingIdx = room.slots[0] ? 0 : (room.slots[1] ? 1 : -1);
  if (remainingIdx === -1) {
    stopRoomSim(room);
    rooms.delete(room.code);
    return;
  }
  const remSid = room.slots[remainingIdx].socketId;
  if (room.started) {
    stopRoomSim(room);
    room.started = false;
    room.ready = [false, false];
    if (notify && remSid) {
      io.to(remSid).emit('opponentLeft', { code: room.code, reconnecting: false });
      io.to(remSid).emit('matchOver', { winner: 'OPPONENT LEFT', winnerIndex: remainingIdx, reason: 'disconnect' });
    }
  }
  broadcastRoom(room, 'updated');
}

function leaveCurrentRoom(socket, explicit = false) {
  const meta = socketRoom.get(socket.id);
  if (!meta) return;
  socketRoom.delete(socket.id);
  socket.leave(meta.code);

  const room = rooms.get(meta.code);
  if (!room) return;
  const idx = meta.player;
  const slot = room.slots[idx];
  if (!slot || slot.socketId !== socket.id) return;

  if (explicit) {
    finalizeLeaveSlot(room, idx, true);
    return;
  }

  // Soft disconnect: hold slot for RECONNECT_GRACE_MS so brief drops recover cleanly.
  slot.socketId = null;
  if (room.sim) room.sim.inputs[idx] = blankInput();
  const otherSid = room.slots[1 - idx] && room.slots[1 - idx].socketId;
  if (otherSid) {
    io.to(otherSid).emit('opponentLeft', { code: room.code, reconnecting: true });
    broadcastRoom(room, 'updated');
  }
  slot.disconnectTimer = setTimeout(() => {
    slot.disconnectTimer = null;
    if (!slot.socketId) finalizeLeaveSlot(room, idx, true);
  }, RECONNECT_GRACE_MS);
}

function createRoomFor(socket, data) {
  leaveCurrentRoom(socket, true);
  const code = makeCode();
  const clientId = (data && typeof data.clientId === 'string' && data.clientId.slice(0, 64)) || socket.id;
  const startChar = data && VALID_CHARS.has(data.char) ? data.char : 'kaito';
  const startStage = data && VALID_STAGES.has(data.stage) ? data.stage : 'dojo';
  const room = {
    code,
    slots: [{ clientId, socketId: socket.id, disconnectTimer: null }, null],
    ready: [false, false],
    chars: [startChar, 'rina'],
    stage: startStage,
    started: false,
    sim: null,
    simTimer: null,
    createdAt: Date.now(),
  };
  rooms.set(code, room);
  socketRoom.set(socket.id, { code, player: 0 });
  socket.join(code);
  return room;
}

function renderStatusPage(req, stats) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || ('localhost:' + PORT)).split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https')).split(',')[0].trim();
  const serverUrl = `${proto}://${host}`;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>PIXEL KOMBAT 3 — Multiplayer Server</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:radial-gradient(ellipse at 50% 30%,#1b1338 0%,#08060f 70%);color:#f2edff;font-family:'Trebuchet MS','Segoe UI',Roboto,sans-serif}
  .card{width:100%;max-width:460px;background:rgba(16,12,34,.92);border:2px solid #ffd166;border-radius:16px;padding:28px 24px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.7),0 0 0 4px rgba(255,209,102,.12)}
  h1{margin:0 0 6px;font-size:32px;letter-spacing:2px;color:#ffd166;text-shadow:3px 3px 0 #7a1f3d;font-style:italic}
  .sub{margin:0 0 18px;font-size:13px;color:#a79fd0;letter-spacing:1.2px;text-transform:uppercase}
  .badge{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:rgba(123,241,168,.14);border:1px solid #7bf1a8;color:#7bf1a8;font-weight:800;font-size:12px;letter-spacing:1px;margin-bottom:20px}
  .dot{width:8px;height:8px;border-radius:50%;background:#7bf1a8;box-shadow:0 0 10px #7bf1a8}
  .stats{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-bottom:20px}
  .stat{background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.1);border-radius:10px;padding:10px 6px}
  .stat b{display:block;font-size:20px;color:#4fd1ff;font-family:'Courier New',monospace}
  .stat span{font-size:11px;color:#a79fd0;text-transform:uppercase;letter-spacing:.8px}
  .play{display:block;width:100%;padding:13px 20px;border-radius:10px;text-decoration:none;font-weight:900;font-size:18px;letter-spacing:1.2px;font-style:italic;color:#1b0d1c;background:linear-gradient(180deg,#ffe89c 0%,#ffc24d 50%,#e6782a 100%);border:2px solid #fff3c4;box-shadow:0 4px 0 #7a3418;margin-bottom:14px}
  .url-box{display:flex;gap:8px;align-items:center;background:#0c0918;border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:8px 10px;font-size:12px;color:#cfd6ff;font-family:'Courier New',monospace}
  .url-box code{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
  .copy{padding:5px 10px;border-radius:6px;border:1px solid #4fd1ff;background:rgba(79,209,255,.16);color:#c9f1ff;font-weight:800;font-size:11px;cursor:pointer}
  .hint{margin:12px 0 0;font-size:12px;color:#9d94c4;line-height:1.45}
  .hint a{color:#7fe9ff;text-decoration:none}
</style>
</head>
<body>
  <div class="card">
    <h1>PIXEL KOMBAT 3</h1>
    <p class="sub">Authoritative Multiplayer Server</p>
    <div class="badge"><span class="dot"></span>SERVER ONLINE</div>
    <div class="stats">
      <div class="stat"><b>${stats.rooms}</b><span>Active Rooms</span></div>
      <div class="stat"><b>${stats.uptime}s</b><span>Uptime</span></div>
    </div>
    <a class="play" href="${esc(GAME_URL)}">PLAY GAME ▶</a>
    <div class="url-box">
      <code id="srv-url">${esc(serverUrl)}</code>
      <button class="copy" onclick="navigator.clipboard?.writeText(document.getElementById('srv-url').textContent);this.textContent='COPIED'">COPY</button>
    </div>
    <p class="hint">Health JSON: <a href="/health">/health</a></p>
  </div>
</body>
</html>`;
}

// ------------------------------------------------------------ HTTP + Socket.IO
const server = http.createServer((req, res) => {
  applyHttpCors(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  const urlObj = new URL(req.url || '/', 'http://localhost');
  const path = urlObj.pathname;
  const stats = {
    ok: true,
    service: 'pixel-kombat-3-server',
    authoritative: true,
    rooms: rooms.size,
    uptime: Math.round(process.uptime()),
  };
  if (path === '/health' || (path === '/' && urlObj.searchParams.get('json') === '1')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(stats));
    return;
  }
  if (path === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderStatusPage(req, stats));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
});

const io = new Server(server, {
  cors: {
    origin: (origin, cb) => cb(null, isOriginAllowed(origin)),
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    credentials: false,
  },
  pingInterval: 10000,
  pingTimeout: 20000,
});

function rejoinSocketToRoom(socket, room, idx) {
  // Prevent duplicate room membership if this socket belonged to another room.
  const prevMeta = socketRoom.get(socket.id);
  if (prevMeta && prevMeta.code !== room.code) {
    leaveCurrentRoom(socket, true);
  }
  const slot = room.slots[idx];
  if (slot.disconnectTimer) { clearTimeout(slot.disconnectTimer); slot.disconnectTimer = null; }
  slot.socketId = socket.id;
  socketRoom.set(socket.id, { code: room.code, player: idx });
  socket.join(room.code);
  socket.emit('room', roomSummary(room, 'rejoined', idx));
  if (room.started && room.sim) {
    socket.emit('match', {
      code: room.code,
      p1: { char: room.chars[0] },
      p2: { char: room.chars[1] },
      stage: room.stage,
    });
    socket.emit('state', buildSnapshot(room.sim));
  }
  broadcastRoom(room, 'updated');
}

io.on('connection', (socket) => {
  socket.on('create', (data) => {
    const room = createRoomFor(socket, data);
    socket.emit('room', roomSummary(room, 'created', 0));
  });

  socket.on('join', (data) => {
    const code = String(data && data.code ? data.code : '').trim().toUpperCase();
    const clientId = (data && typeof data.clientId === 'string' && data.clientId.slice(0, 64)) || socket.id;
    const room = rooms.get(code);
    if (!room) {
      socket.emit('room', { kind: 'notfound', code });
      return;
    }

    // Rejoin if this clientId already holds a slot in this room
    const byClient = room.slots.findIndex((sl) => sl && sl.clientId === clientId);
    if (byClient !== -1) {
      rejoinSocketToRoom(socket, room, byClient);
      return;
    }

    // Prevent joining a full room
    const openIdx = room.slots[0] === null ? 0 : (room.slots[1] === null ? 1 : -1);
    if (openIdx === -1) {
      socket.emit('room', { kind: 'full', code });
      return;
    }

    leaveCurrentRoom(socket, true);
    room.slots[openIdx] = { clientId, socketId: socket.id, disconnectTimer: null };
    room.ready[openIdx] = false;
    room.started = false;
    if (data && VALID_CHARS.has(data.char)) room.chars[openIdx] = data.char;
    socketRoom.set(socket.id, { code, player: openIdx });
    socket.join(code);

    socket.emit('room', roomSummary(room, 'joined', openIdx));
    broadcastRoom(room, 'updated');
  });

  socket.on('rejoin', (data) => {
    const code = String(data && data.code ? data.code : '').trim().toUpperCase();
    const clientId = data && typeof data.clientId === 'string' ? data.clientId.slice(0, 64) : '';
    const room = rooms.get(code);
    if (!room || !clientId) {
      socket.emit('room', { kind: 'notfound', code });
      return;
    }
    const idx = room.slots.findIndex((sl) => sl && sl.clientId === clientId);
    if (idx === -1) {
      socket.emit('room', { kind: 'notfound', code });
      return;
    }
    rejoinSocketToRoom(socket, room, idx);
  });

  socket.on('select', (data) => {
    const meta = socketRoom.get(socket.id);
    if (!meta || !data || typeof data !== 'object') return;
    const room = rooms.get(meta.code);
    if (!room || room.started) return;
    if (typeof data.char === 'string' && VALID_CHARS.has(data.char)) room.chars[meta.player] = data.char;
    if (meta.player === 0 && typeof data.stage === 'string' && VALID_STAGES.has(data.stage)) room.stage = data.stage;
    broadcastRoom(room, 'updated');
  });

  socket.on('ready', (val) => {
    const meta = socketRoom.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.code);
    if (!room || room.started) return;
    room.ready[meta.player] = val !== false;
    broadcastRoom(room, 'updated');
  });

  socket.on('fight', () => {
    const meta = socketRoom.get(socket.id);
    if (!meta || meta.player !== 0) return;
    const room = rooms.get(meta.code);
    if (!room || room.started) return;
    if (!room.slots[0] || !room.slots[1] || !room.slots[0].socketId || !room.slots[1].socketId) {
      socket.emit('room', { ...roomSummary(room, 'error', 0), message: 'Wait for your friend to join first' });
      return;
    }
    if (!room.ready[0] || !room.ready[1]) {
      socket.emit('room', { ...roomSummary(room, 'error', 0), message: 'Both players must tap READY first' });
      return;
    }
    startRoomSim(room);
  });

  // Clients send ONLY input flags; the server validates membership & drives the simulation.
  socket.on('input', (data) => {
    const meta = socketRoom.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.code);
    if (!room || !room.started || !room.sim) return;
    const slot = room.slots[meta.player];
    if (!slot || slot.socketId !== socket.id) return;
    room.sim.inputs[meta.player] = sanitizeInput(data && data.input ? data.input : data);
  });

  // Client-supplied 'state' and 'matchOver' are intentionally ignored (server-authoritative).

  socket.on('leave', () => leaveCurrentRoom(socket, true));
  socket.on('disconnect', () => leaveCurrentRoom(socket, false));
});

server.listen(PORT, () => {
  console.log(`PIXEL KOMBAT 3 authoritative server listening on :${PORT} (game: ${GAME_URL})`);
});
