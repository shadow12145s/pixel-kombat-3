// PIXEL KOMBAT 3 — Socket.IO multiplayer server (rooms, fight start, real-time sync & reconnection).
// Event contract:
//   Client -> Server:
//     create { clientId, char, stage }
//     join   { code, clientId, char }
//     rejoin { code, clientId }
//     select { char, stage }
//     ready  (boolean)
//     fight  ()                        [host only, when both players ready]
//     input  { p, input }
//     state  (snapshot)                [host only]
//     matchOver { winner }             [host only]
//     leave  ()
//   Server -> Client:
//     room         { kind, code, player, players, ready, chars, stage, started, connected }
//     match        { code, p1, p2, stage }
//     input        { p, input }
//     state        (sanitized snapshot)
//     matchOver    { winner, reason }
//     opponentLeft { code, reconnecting }
import http from 'node:http';
import crypto from 'node:crypto';
import { Server } from 'socket.io';

const PORT = Number(process.env.PORT) || 8081;
const GAME_URL = process.env.GAME_URL || 'https://shadow12145s.github.io/pixel-kombat-3/';
const RECONNECT_GRACE_MS = 20000;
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
  if (!origin) return true; // curl / same-origin / native WebView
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

const rooms = new Map();       // code -> room
const socketRoom = new Map();  // socket.id -> { code, player }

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
  const out = {};
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const k of INPUT_KEYS) out[k] = !!src[k];
  return out;
}

function clampNum(v, min, max, fallback) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function sanitizeFighterSnap(s) {
  if (!s || typeof s !== 'object') return null;
  const out = {
    x: clampNum(s.x, 0, 1600, 800),
    y: clampNum(s.y, -400, 600, 450),
    vx: clampNum(s.vx, -2000, 2000, 0),
    vy: clampNum(s.vy, -2000, 2000, 0),
    health: clampNum(s.health, 0, 200, 100),
    maxHealth: clampNum(s.maxHealth, 1, 200, 100),
    meter: clampNum(s.meter, 0, 100, 0),
    combo: clampNum(s.combo, 0, 99, 0),
    comboDamage: clampNum(s.comboDamage, 0, 999, 0),
    maxCombo: clampNum(s.maxCombo, 0, 99, 0),
    flash: clampNum(s.flash, 0, 20, 0),
    animTime: clampNum(s.animTime, 0, 1e6, 0),
    stateTime: clampNum(s.stateTime, 0, 1e6, 0),
    facing: s.facing === -1 ? -1 : 1,
    blocking: !!s.blocking,
    crouching: !!s.crouching,
    grounded: s.grounded !== false,
  };
  if (typeof s.state === 'string' && s.state.length <= 24) out.state = s.state;
  if (typeof s.hitAnim === 'string' && s.hitAnim.length <= 24) out.hitAnim = s.hitAnim;
  if (s.attack && typeof s.attack === 'object' && typeof s.attack.key === 'string' && s.attack.key.length <= 24) {
    out.attack = {
      key: s.attack.key,
      frame: clampNum(s.attack.frame, 0, 300, 0),
      special: !!s.attack.special,
    };
  }
  return out;
}

function sanitizeProjectile(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    x: clampNum(p.x, -100, 1700, 800),
    y: clampNum(p.y, -200, 600, 350),
    vx: clampNum(p.vx, -2000, 2000, 0),
    dir: p.dir === -1 ? -1 : 1,
    w: clampNum(p.w, 8, 300, 60),
    h: clampNum(p.h, 8, 300, 40),
    kind: typeof p.kind === 'string' && p.kind.length <= 24 ? p.kind : 'serpent',
    aura: typeof p.aura === 'string' && p.aura.length <= 16 ? p.aura : '#7fe9ff',
  };
}

function sanitizeState(snap) {
  if (!snap || typeof snap !== 'object') return null;
  const p1 = sanitizeFighterSnap(snap.p1);
  const p2 = sanitizeFighterSnap(snap.p2);
  if (!p1 || !p2) return null;
  const out = { p1, p2 };
  if (typeof snap.timer === 'number' && Number.isFinite(snap.timer)) out.timer = clampNum(snap.timer, 0, 99, 60);
  if (Array.isArray(snap.roundsWon) && snap.roundsWon.length === 2) {
    out.roundsWon = [clampNum(snap.roundsWon[0], 0, 9, 0), clampNum(snap.roundsWon[1], 0, 9, 0)];
  }
  if (typeof snap.round === 'number' && Number.isFinite(snap.round)) out.round = clampNum(snap.round, 1, 99, 1);
  if (typeof snap.phase === 'string' && snap.phase.length <= 20) out.phase = snap.phase;
  if (Array.isArray(snap.projectiles)) {
    out.projectiles = snap.projectiles.slice(0, 6).map(sanitizeProjectile).filter(Boolean);
  }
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

function finalizeLeaveSlot(room, idx, notify = true) {
  const slot = room.slots[idx];
  if (slot && slot.disconnectTimer) clearTimeout(slot.disconnectTimer);
  room.slots[idx] = null;
  room.ready[idx] = false;

  const remainingIdx = room.slots[0] ? 0 : (room.slots[1] ? 1 : -1);
  if (remainingIdx === -1) {
    rooms.delete(room.code);
    return;
  }
  const remSid = room.slots[remainingIdx].socketId;
  if (room.started) {
    room.started = false;
    if (notify && remSid) {
      io.to(remSid).emit('opponentLeft', { code: room.code, reconnecting: false });
      io.to(remSid).emit('matchOver', { winner: 'OPPONENT LEFT', reason: 'disconnect' });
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

  // Soft disconnect: hold slot briefly so mobile network blips / reconnects recover cleanly.
  slot.socketId = null;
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
    <p class="sub">Online Multiplayer Server</p>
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

    // Rejoin by clientId if this player was briefly disconnected
    const byClient = room.slots.findIndex((sl) => sl && sl.clientId === clientId);
    if (byClient !== -1) {
      const slot = room.slots[byClient];
      if (slot.disconnectTimer) { clearTimeout(slot.disconnectTimer); slot.disconnectTimer = null; }
      slot.socketId = socket.id;
      socketRoom.set(socket.id, { code, player: byClient });
      socket.join(code);
      socket.emit('room', roomSummary(room, 'rejoined', byClient));
      broadcastRoom(room, 'updated');
      return;
    }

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
    const slot = room.slots[idx];
    if (slot.disconnectTimer) { clearTimeout(slot.disconnectTimer); slot.disconnectTimer = null; }
    slot.socketId = socket.id;
    socketRoom.set(socket.id, { code, player: idx });
    socket.join(code);
    socket.emit('room', roomSummary(room, 'rejoined', idx));
    broadcastRoom(room, 'updated');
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
    if (!meta || meta.player !== 0) return; // only host launches fight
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
    room.started = true;
    const payload = {
      code: room.code,
      p1: { char: room.chars[0] },
      p2: { char: room.chars[1] },
      stage: room.stage,
    };
    io.to(room.code).emit('match', payload);
    broadcastRoom(room, 'updated');
  });

  socket.on('input', (data) => {
    const meta = socketRoom.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.code);
    if (!room || !room.started) return;
    const otherSid = room.slots[1 - meta.player] && room.slots[1 - meta.player].socketId;
    if (!otherSid) return;
    const input = sanitizeInput(data && data.input ? data.input : data);
    io.to(otherSid).emit('input', { p: meta.player, input });
  });

  socket.on('state', (snap) => {
    const meta = socketRoom.get(socket.id);
    if (!meta || meta.player !== 0) return; // host-authoritative only
    const room = rooms.get(meta.code);
    if (!room || !room.started) return;
    const clean = sanitizeState(snap);
    if (!clean) return;
    const guestSid = room.slots[1] && room.slots[1].socketId;
    if (guestSid) io.to(guestSid).emit('state', clean);
  });

  socket.on('matchOver', (data) => {
    const meta = socketRoom.get(socket.id);
    if (!meta || meta.player !== 0) return;
    const room = rooms.get(meta.code);
    if (!room) return;
    room.started = false;
    room.ready = [false, false];
    const winner = data && typeof data.winner === 'string' ? data.winner.slice(0, 32) : '?';
    io.to(room.code).emit('matchOver', { winner, reason: 'ko' });
    broadcastRoom(room, 'updated');
  });

  socket.on('leave', () => leaveCurrentRoom(socket, true));
  socket.on('disconnect', () => leaveCurrentRoom(socket, false));
});

server.listen(PORT, () => {
  console.log(`PIXEL KOMBAT 3 server listening on :${PORT} (game: ${GAME_URL})`);
});
