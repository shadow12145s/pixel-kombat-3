// PIXEL KOMBAT 3 — lightweight Socket.IO matchmaking, room & state relay server.
// Matches the event contract in ../js/net.js:
//   Client -> Server: create, join {code}, quick, select {char, stage}, ready (bool),
//                     input {input}, state (snapshot, host only), matchOver {winner}, leave
//   Server -> Client: room {kind, code, player, players, ready, stage, chars},
//                     match {code, p1, p2, stage}, input {p, input}, state (snapshot),
//                     matchOver {winner, reason}, opponentLeft
import http from 'node:http';
import crypto from 'node:crypto';
import { Server } from 'socket.io';

const PORT = Number(process.env.PORT) || 8081;
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const INPUT_KEYS = ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special'];
const VALID_CHARS = new Set([
  'kaito', 'rina', 'bruiser', 'sora', 'mei', 'dante', 'kofi', 'kurogane',
  'zara', 'vex', 'boris', 'lyra',
]);
const VALID_STAGES = new Set([
  'dojo', 'neon', 'temple', 'rooftop', 'forest', 'underground', 'volcano', 'glacier',
]);

const rooms = new Map(); // code -> room
const socketRoom = new Map(); // socket.id -> { code, player }
let quickQueue = []; // socket ids waiting for quick match

function makeCode() {
  for (let attempt = 0; attempt < 40; attempt++) {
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
    health: clampNum(s.health, 0, 200, 100),
    meter: clampNum(s.meter, 0, 100, 0),
    combo: clampNum(s.combo, 0, 99, 0),
    maxCombo: clampNum(s.maxCombo, 0, 99, 0),
    facing: s.facing === -1 ? -1 : 1,
    blocking: !!s.blocking,
    crouching: !!s.crouching,
  };
  if (typeof s.state === 'string' && s.state.length <= 24) out.state = s.state;
  return out;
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
  return out;
}

function roomSummary(room, kind, player) {
  return {
    kind,
    code: room.code,
    player,
    players: room.players.filter(Boolean).length,
    ready: [!!room.ready[0], !!room.ready[1]],
    chars: [room.chars[0], room.chars[1]],
    stage: room.stage,
  };
}

function removeFromQueue(socketId) {
  quickQueue = quickQueue.filter((id) => id !== socketId);
}

function startMatchIfReady(room) {
  if (room.started) return;
  if (!room.players[0] || !room.players[1]) return;
  if (!room.ready[0] || !room.ready[1]) return;
  room.started = true;
  const payload = {
    code: room.code,
    p1: { char: room.chars[0] },
    p2: { char: room.chars[1] },
    stage: room.stage,
  };
  io.to(room.code).emit('match', payload);
}

function leaveCurrentRoom(socket) {
  removeFromQueue(socket.id);
  const meta = socketRoom.get(socket.id);
  if (!meta) return;
  socketRoom.delete(socket.id);
  socket.leave(meta.code);

  const room = rooms.get(meta.code);
  if (!room) return;
  const idx = room.players.indexOf(socket.id);
  if (idx !== -1) {
    room.players[idx] = null;
    room.ready[idx] = false;
  }

  const remainingId = room.players[0] || room.players[1];
  if (!remainingId) {
    rooms.delete(meta.code);
    return;
  }

  if (room.started) {
    room.started = false;
    io.to(remainingId).emit('opponentLeft', { code: room.code });
    io.to(remainingId).emit('matchOver', { winner: 'OPPONENT LEFT', reason: 'disconnect' });
  }
  const nextIdx = room.players[0] === remainingId ? 0 : 1;
  io.to(remainingId).emit('room', roomSummary(room, 'updated', nextIdx));
}

function createRoomFor(socket) {
  leaveCurrentRoom(socket);
  const code = makeCode();
  const room = {
    code,
    players: [socket.id, null],
    ready: [false, false],
    chars: ['kaito', 'rina'],
    stage: 'dojo',
    started: false,
    createdAt: Date.now(),
  };
  rooms.set(code, room);
  socketRoom.set(socket.id, { code, player: 0 });
  socket.join(code);
  return room;
}

const GAME_URL = process.env.GAME_URL || 'https://shadow12145s.github.io/pixel-kombat-3/';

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
  .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:20px}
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
      <div class="stat"><b>${stats.rooms}</b><span>Rooms</span></div>
      <div class="stat"><b>${stats.queue}</b><span>Queue</span></div>
      <div class="stat"><b>${stats.uptime}s</b><span>Uptime</span></div>
    </div>
    <a class="play" href="${esc(GAME_URL)}">PLAY GAME ▶</a>
    <div class="url-box">
      <code id="srv-url">${esc(serverUrl)}</code>
      <button class="copy" onclick="navigator.clipboard?.writeText(document.getElementById('srv-url').textContent);this.textContent='COPIED'">COPY</button>
    </div>
    <p class="hint">Paste this server URL in <b>Online Multiplayer → SAVE SERVER</b> inside the game.<br>Health JSON: <a href="/health">/health</a></p>
  </div>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url || '/', 'http://localhost');
  const path = urlObj.pathname;
  const stats = {
    ok: true,
    service: 'pixel-kombat-3-server',
    rooms: rooms.size,
    queue: quickQueue.length,
    uptime: Math.round(process.uptime()),
  };
  if (path === '/health' || (path === '/' && urlObj.searchParams.get('json') === '1')) {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': CORS_ORIGIN,
    });
    res.end(JSON.stringify(stats));
    return;
  }
  if (path === '/') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Access-Control-Allow-Origin': CORS_ORIGIN,
    });
    res.end(renderStatusPage(req, stats));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
});

const io = new Server(server, {
  cors: {
    origin: CORS_ORIGIN === '*' ? '*' : CORS_ORIGIN.split(',').map((s) => s.trim()),
    methods: ['GET', 'POST'],
  },
});

io.on('connection', (socket) => {
  socket.on('create', () => {
    const room = createRoomFor(socket);
    socket.emit('room', roomSummary(room, 'created', 0));
  });

  socket.on('join', (data) => {
    const code = String(data && data.code ? data.code : '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      socket.emit('room', { kind: 'notfound', code });
      return;
    }
    const existingIdx = room.players.indexOf(socket.id);
    if (existingIdx !== -1) {
      socket.emit('room', roomSummary(room, 'joined', existingIdx));
      return;
    }
    const openIdx = room.players[0] === null ? 0 : (room.players[1] === null ? 1 : -1);
    if (openIdx === -1) {
      socket.emit('room', { kind: 'full', code });
      return;
    }
    leaveCurrentRoom(socket);
    room.players[openIdx] = socket.id;
    room.ready[openIdx] = false;
    room.started = false;
    socketRoom.set(socket.id, { code, player: openIdx });
    socket.join(code);

    socket.emit('room', roomSummary(room, 'joined', openIdx));
    const otherId = room.players[1 - openIdx];
    if (otherId) io.to(otherId).emit('room', roomSummary(room, 'updated', 1 - openIdx));
  });

  socket.on('quick', () => {
    leaveCurrentRoom(socket);
    // Drop disconnected sockets from queue
    quickQueue = quickQueue.filter((id) => io.sockets.sockets.has(id) && id !== socket.id);
    const waitingId = quickQueue.shift();
    if (waitingId) {
      const waitingSocket = io.sockets.sockets.get(waitingId);
      if (waitingSocket) {
        const room = createRoomFor(waitingSocket);
        room.players[1] = socket.id;
        room.ready = [true, true];
        socketRoom.set(socket.id, { code: room.code, player: 1 });
        socket.join(room.code);
        waitingSocket.emit('room', roomSummary(room, 'joined', 0));
        socket.emit('room', roomSummary(room, 'joined', 1));
        startMatchIfReady(room);
        return;
      }
    }
    quickQueue.push(socket.id);
    socket.emit('room', { kind: 'queued', players: 1, queueSize: quickQueue.length });
  });

  socket.on('select', (data) => {
    const meta = socketRoom.get(socket.id);
    if (!meta || !data || typeof data !== 'object') return;
    const room = rooms.get(meta.code);
    if (!room || room.started) return;
    if (typeof data.char === 'string' && VALID_CHARS.has(data.char)) {
      room.chars[meta.player] = data.char;
    }
    if (meta.player === 0 && typeof data.stage === 'string' && VALID_STAGES.has(data.stage)) {
      room.stage = data.stage;
    }
    for (let i = 0; i < 2; i++) {
      if (room.players[i]) io.to(room.players[i]).emit('room', roomSummary(room, 'updated', i));
    }
  });

  socket.on('ready', (val) => {
    const meta = socketRoom.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.code);
    if (!room) return;
    room.ready[meta.player] = val !== false;
    for (let i = 0; i < 2; i++) {
      if (room.players[i]) io.to(room.players[i]).emit('room', roomSummary(room, 'updated', i));
    }
    startMatchIfReady(room);
  });

  socket.on('input', (data) => {
    const meta = socketRoom.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.code);
    if (!room || !room.started) return;
    const otherId = room.players[1 - meta.player];
    if (!otherId) return;
    const input = sanitizeInput(data && data.input ? data.input : data);
    io.to(otherId).emit('input', { p: meta.player, input });
  });

  socket.on('state', (snap) => {
    const meta = socketRoom.get(socket.id);
    if (!meta || meta.player !== 0) return; // host-authoritative only
    const room = rooms.get(meta.code);
    if (!room || !room.started) return;
    const clean = sanitizeState(snap);
    if (!clean) return;
    const guestId = room.players[1];
    if (guestId) io.to(guestId).emit('state', clean);
  });

  socket.on('matchOver', (data) => {
    const meta = socketRoom.get(socket.id);
    if (!meta || meta.player !== 0) return;
    const room = rooms.get(meta.code);
    if (!room) return;
    room.started = false;
    room.ready = [false, false];
    const winner = data && typeof data.winner === 'string' ? data.winner.slice(0, 32) : '?';
    io.to(room.code).emit('matchOver', { winner });
  });

  socket.on('leave', () => leaveCurrentRoom(socket));
  socket.on('disconnect', () => leaveCurrentRoom(socket));
});

server.listen(PORT, () => {
  console.log(`PIXEL KOMBAT 3 server listening on :${PORT} (CORS: ${CORS_ORIGIN})`);
});
