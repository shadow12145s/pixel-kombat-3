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

const server = http.createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/' || path === '/health') {
    const body = JSON.stringify({
      ok: true,
      service: 'pixel-kombat-3-server',
      rooms: rooms.size,
      queue: quickQueue.length,
      uptime: Math.round(process.uptime()),
    });
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': CORS_ORIGIN,
    });
    res.end(body);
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
