// PIXEL KOMBAT 3 — zero-config peer-to-peer online multiplayer (PeerJS / WebRTC).
// No custom server URL needed: Create Room automatically generates a 6-character code
// (and shareable ?room=CODE link); friends join directly peer-to-peer!
(function (global) {
  const PEER_PREFIX = 'pk3-shadow12145s-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const INPUT_KEYS = ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special'];
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];

  function emptyInput() {
    return { left: false, right: false, up: false, down: false, punch: false, kick: false, block: false, special: false };
  }

  function sanitizeInput(raw) {
    const out = emptyInput();
    if (!raw || typeof raw !== 'object') return out;
    for (const k of INPUT_KEYS) out[k] = !!raw[k];
    return out;
  }

  function makeCode() {
    let code = '';
    for (let i = 0; i < 6; i++) {
      const idx = (global.crypto && global.crypto.getRandomValues)
        ? global.crypto.getRandomValues(new Uint8Array(1))[0] % CODE_CHARS.length
        : Math.floor(Math.random() * CODE_CHARS.length);
      code += CODE_CHARS[idx];
    }
    return code;
  }

  const S = {
    peer: null,
    conn: null,
    role: null, // 'host' | 'guest'
    status: 'ready', // ready | connecting | connected | error
    code: null,
    playerIndex: 0,
    players: 1,
    ready: [false, false],
    chars: ['kaito', 'rina'],
    stage: 'dojo',
    started: false,
    remoteInputs: [emptyInput(), emptyInput()],
    handlers: Object.create(null),
  };

  function emitLocal(evt, payload) {
    const set = S.handlers[evt];
    if (set) for (const cb of set) {
      try { cb(payload); } catch (e) { /* ignore listener errors */ }
    }
  }

  function setStatus(status, message) {
    S.status = status;
    const el = global.document && global.document.getElementById('online-status');
    if (el) {
      el.textContent = message || status.toUpperCase();
      el.dataset.status = status;
    }
    if (global.NetOnline && global.NetOnline.onStatus) {
      try { global.NetOnline.onStatus(status, message); } catch (e) { /* ignore */ }
    }
  }

  function showToast(msg, dur) {
    const ui = global.__pk3 && global.__pk3.ui;
    if (ui && typeof ui.toast === 'function') {
      ui.toast(msg, dur || 2.8);
      return;
    }
    const d = global.document;
    if (d && d.getElementById) {
      const t = d.getElementById('toast');
      if (t) {
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(S._toastTimer);
        S._toastTimer = setTimeout(() => t.classList.remove('show'), (dur || 2.8) * 1000);
      }
    }
  }

  function getRoomSummary(kind) {
    return {
      kind,
      code: S.code,
      player: S.playerIndex,
      players: S.players,
      ready: [!!S.ready[0], !!S.ready[1]],
      chars: [S.chars[0], S.chars[1]],
      stage: S.stage,
    };
  }

  function getMyFavoriteChar() {
    const save = global.__pk3 && global.__pk3.save;
    const fav = save && save.progress && save.progress.favorite;
    return fav && fav !== 'kurogane' ? fav : 'kaito';
  }

  function getSelectedArena() {
    const ui = global.__pk3 && global.__pk3.ui;
    return (ui && ui.selectedArena) || 'dojo';
  }

  function syncRoomUI() {
    const doc = global.document;
    if (!doc) return;
    const codeEl = doc.getElementById('room-code');
    if (codeEl) codeEl.textContent = S.code || '------';
    const readyBtn = doc.querySelector('[data-action="room-ready"]');
    if (readyBtn) {
      const isR = !!S.ready[S.playerIndex];
      readyBtn.classList.toggle('active', isR);
      readyBtn.textContent = isR ? 'READY ✓' : 'READY';
      readyBtn.disabled = S.players < 2;
    }
    const myCharEl = doc.getElementById('room-my-char');
    if (myCharEl) myCharEl.textContent = String(S.chars[S.playerIndex] || 'kaito').toUpperCase();
    const oppCharEl = doc.getElementById('room-opp-char');
    if (oppCharEl) {
      oppCharEl.textContent = S.players === 2
        ? String(S.chars[1 - S.playerIndex] || 'rina').toUpperCase()
        : '—';
    }
    const waitEl = doc.getElementById('room-waiting');
    if (waitEl) {
      if (S.players < 2) {
        waitEl.textContent = S.role === 'guest'
          ? 'Connecting to room ' + (S.code || '') + '…'
          : 'Share this code or link with your friend…';
      } else if (S.ready[1 - S.playerIndex] && !S.ready[S.playerIndex]) {
        waitEl.textContent = 'Friend is READY! Tap READY to fight!';
      } else if (S.ready[S.playerIndex] && !S.ready[1 - S.playerIndex]) {
        waitEl.textContent = 'Waiting for friend to tap READY…';
      } else {
        waitEl.textContent = 'Friend connected! Pick your fighter & tap READY.';
      }
    }
  }

  function clearGameOnline() {
    const g = global.__pk3 && global.__pk3.game;
    if (g) g.online = null;
    S.started = false;
    S.remoteInputs = [emptyInput(), emptyInput()];
  }

  function sendPacket(t, d) {
    if (!S.conn || !S.conn.open) return false;
    try { S.conn.send({ t, d }); return true; } catch (e) { return false; }
  }

  function mirrorMatch(payload) {
    S.started = true;
    S.remoteInputs = [emptyInput(), emptyInput()];
    const g = global.__pk3 && global.__pk3.game;
    if (!g || !payload || !payload.p1 || !payload.p2) return;
    const onlineCfg = {
      active: true,
      playerIndex: S.playerIndex,
      code: payload.code || S.code,
      p1: payload.p1.char,
      p2: payload.p2.char,
      stage: payload.stage || 'dojo',
    };
    try {
      if (typeof g.startOnlineMatch === 'function') g.startOnlineMatch(onlineCfg);
      else g.startVersus(payload.p1.char, payload.p2.char, payload.stage || 'dojo');
      if (g.phase === 'vs') g.skipVS();
    } catch (e) { /* offline test guard */ }
    if (global.NetOnline.onMatch) global.NetOnline.onMatch(payload);
    emitLocal('match', payload);
  }

  function applyOnlineState(snap) {
    if (S.playerIndex === 0) return; // host is authoritative
    if (!snap || !snap.p1 || !snap.p2) return;
    const g = global.__pk3 && global.__pk3.game;
    if (!g || !g.fighters) return;
    if (typeof snap.timer === 'number') g.timer = snap.timer;
    if (typeof snap.round === 'number') g.round = snap.round;
    if (Array.isArray(snap.roundsWon) && snap.roundsWon.length === 2) {
      g.roundsWon[0] = snap.roundsWon[0];
      g.roundsWon[1] = snap.roundsWon[1];
    }
    if (typeof snap.phase === 'string' && snap.phase !== 'vs') g.phase = snap.phase;
    for (const f of g.fighters) {
      const s = snap['p' + (f.playerIndex + 1)];
      if (!s) continue;
      if (typeof s.x === 'number') f.x = s.x;
      if (typeof s.y === 'number') f.y = s.y;
      if (typeof s.health === 'number') f.health = s.health;
      if (typeof s.state === 'string') f.state = s.state;
      if (typeof s.facing === 'number') f.facing = s.facing;
      if (typeof s.meter === 'number') f.meter = s.meter;
      if (typeof s.combo === 'number') f.comboHits = s.combo;
      if (typeof s.maxCombo === 'number') f.maxCombo = s.maxCombo;
      if (typeof s.blocking === 'boolean') f.blocking = s.blocking;
      if (typeof s.crouching === 'boolean') f.crouching = s.crouching;
    }
    if (global.NetOnline.onState) global.NetOnline.onState(snap);
    emitLocal('state', snap);
  }

  function maybeHostStartMatch() {
    if (S.role !== 'host' || S.started || S.players < 2) return;
    if (!S.ready[0] || !S.ready[1]) return;
    const payload = {
      code: S.code,
      p1: { char: S.chars[0] },
      p2: { char: S.chars[1] },
      stage: S.stage,
    };
    sendPacket('match', payload);
    mirrorMatch(payload);
  }

  function broadcastRoomState() {
    if (S.role !== 'host') return;
    sendPacket('room', {
      code: S.code,
      players: S.players,
      ready: S.ready,
      chars: S.chars,
      stage: S.stage,
    });
    syncRoomUI();
    emitLocal('room', getRoomSummary('updated'));
  }

  function handlePacket(msg) {
    if (!msg || typeof msg !== 'object') return;
    const { t, d } = msg;
    switch (t) {
      case 'hello':
        if (S.role === 'host') {
          if (d && typeof d.char === 'string') S.chars[1] = d.char;
          broadcastRoomState();
        }
        break;
      case 'room':
        if (S.role === 'guest' && d) {
          S.code = d.code || S.code;
          S.players = d.players || 2;
          if (Array.isArray(d.ready)) S.ready = [!!d.ready[0], !!d.ready[1]];
          if (Array.isArray(d.chars)) S.chars = [d.chars[0] || 'kaito', d.chars[1] || 'rina'];
          if (typeof d.stage === 'string') S.stage = d.stage;
          syncRoomUI();
          emitLocal('room', getRoomSummary('updated'));
        }
        break;
      case 'select':
        if (S.role === 'host' && d) {
          if (typeof d.char === 'string') S.chars[1] = d.char;
          broadcastRoomState();
        }
        break;
      case 'ready':
        if (S.role === 'host') {
          S.ready[1] = d !== false;
          broadcastRoomState();
          maybeHostStartMatch();
        }
        break;
      case 'match':
        if (S.role === 'guest') mirrorMatch(d);
        break;
      case 'input':
        if (S.role === 'host' && d) {
          const clean = sanitizeInput(d.input || d);
          S.remoteInputs[1] = clean;
          if (global.NetOnline.onInput) global.NetOnline.onInput(1, clean);
          emitLocal('input', { p: 1, input: clean });
        }
        break;
      case 'state':
        applyOnlineState(d);
        break;
      case 'matchOver':
        clearGameOnline();
        S.ready = [false, false];
        syncRoomUI();
        if (global.NetOnline.onMatchOver) global.NetOnline.onMatchOver(d);
        emitLocal('matchOver', d);
        showToast('MATCH OVER — ' + (d && d.winner !== undefined ? d.winner : '?'), 3.2);
        break;
      case 'leave':
        handlePeerClose();
        break;
      default: break;
    }
  }

  function handlePeerClose() {
    const wasStarted = S.started;
    if (S.conn) {
      try { S.conn.close(); } catch (e) { /* ignore */ }
      S.conn = null;
    }
    clearGameOnline();
    if (S.role === 'host') {
      S.players = 1;
      S.ready = [false, false];
      setStatus('connected', 'Waiting for friend…');
      syncRoomUI();
      if (wasStarted) showToast('Opponent left the match', 3.2);
    } else {
      setStatus('ready', 'Disconnected from room');
      showToast('Room closed by host', 3.0);
    }
  }

  function bindConn(conn) {
    S.conn = conn;
    conn.on('data', handlePacket);
    conn.on('close', handlePeerClose);
    conn.on('error', () => showToast('Connection error — check internet', 3.0));
  }

  function destroyPeer() {
    if (S.conn) {
      try { S.conn.close(); } catch (e) { /* ignore */ }
      S.conn = null;
    }
    if (S.peer) {
      try { S.peer.destroy(); } catch (e) { /* ignore */ }
      S.peer = null;
    }
  }

  function ensurePeerLib() {
    if (typeof global.Peer === 'undefined') {
      setStatus('error', 'Multiplayer library failed to load (check internet)');
      showToast('Check internet connection and reload', 3.2);
      return false;
    }
    return true;
  }

  function openRoomScreen() {
    const ui = global.__pk3 && global.__pk3.ui;
    if (ui && ui.go && ui.currentScreen !== 'room') ui.go('room');
    else if (ui && ui.showScreen) ui.showScreen('room');
    syncRoomUI();
  }

  function createHostPeer(attempt) {
    if (!ensurePeerLib()) return null;
    destroyPeer();
    clearGameOnline();
    const code = makeCode();
    S.role = 'host';
    S.playerIndex = 0;
    S.code = code;
    S.players = 1;
    S.ready = [false, false];
    S.chars = [getMyFavoriteChar(), 'rina'];
    S.stage = getSelectedArena();
    setStatus('connecting', 'Creating room…');
    openRoomScreen();

    const peer = new global.Peer(PEER_PREFIX + code, {
      config: { iceServers: ICE_SERVERS },
    });
    S.peer = peer;

    peer.on('open', () => {
      setStatus('connected', 'Room ' + code + ' ready!');
      syncRoomUI();
      emitLocal('room', getRoomSummary('created'));
    });

    peer.on('connection', (conn) => {
      if (S.players >= 2 && S.conn && S.conn.open) {
        conn.on('open', () => { try { conn.send({ t: 'leave', d: { reason: 'full' } }); } catch (e) { /* */ } conn.close(); });
        return;
      }
      bindConn(conn);
      conn.on('open', () => {
        S.players = 2;
        S.ready = [false, false];
        setStatus('connected', 'Friend joined room ' + S.code + '!');
        showToast('Friend joined! Tap READY to fight!', 2.8);
        broadcastRoomState();
      });
    });

    peer.on('error', (err) => {
      if (err && err.type === 'unavailable-id' && (attempt || 0) < 4) {
        createHostPeer((attempt || 0) + 1);
        return;
      }
      const msg = (err && (err.message || err.type)) || 'Connection error';
      setStatus('error', 'Error: ' + msg);
      showToast('Room error: ' + msg, 3.2);
    });
    return code;
  }

  function extractRoomCode(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    // Allow pasting a full invite URL like https://.../?room=AB12CD
    const m = s.match(/[?&]room=([A-Za-z0-9]{4,10})/i);
    if (m) return m[1].toUpperCase();
    return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }

  function joinGuestPeer(rawCode) {
    const code = extractRoomCode(rawCode);
    if (!code || code.length < 4) {
      showToast('Enter a valid 6-character code or invite link');
      return null;
    }
    if (!ensurePeerLib()) return null;
    destroyPeer();
    clearGameOnline();
    S.role = 'guest';
    S.playerIndex = 1;
    S.code = code;
    S.players = 1;
    S.ready = [false, false];
    S.chars = ['kaito', getMyFavoriteChar()];
    setStatus('connecting', 'Joining room ' + code + '…');
    openRoomScreen();

    const peer = new global.Peer({
      config: { iceServers: ICE_SERVERS },
    });
    S.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(PEER_PREFIX + code, { reliable: true });
      bindConn(conn);
      conn.on('open', () => {
        S.players = 2;
        setStatus('connected', 'Connected to room ' + code + '!');
        showToast('Joined room ' + code + '!', 2.2);
        sendPacket('hello', { char: S.chars[1] });
        syncRoomUI();
      });
    });

    peer.on('error', (err) => {
      const type = err && err.type;
      if (type === 'peer-unavailable') {
        setStatus('error', 'Room ' + code + ' not found');
        showToast('Room not found: ' + code, 3.2);
        const waitEl = global.document && global.document.getElementById('room-waiting');
        if (waitEl) waitEl.textContent = 'Room not found. Double-check the code and try again.';
      } else {
        const msg = (err && (err.message || type)) || 'Join failed';
        setStatus('error', msg);
        showToast('Online error: ' + msg, 3.2);
      }
    });
    return code;
  }

  const api = {
    getStatus() { return S.status; },
    getCode() { return S.code; },
    getPlayerIndex() { return S.playerIndex; },
    isReady() { return !!S.ready[S.playerIndex]; },
    getChars() { return [S.chars[0], S.chars[1]]; },
    getShareUrl() {
      if (!S.code) return '';
      const base = (global.location && global.location.href)
        ? global.location.href.split('?')[0].split('#')[0]
        : 'https://shadow12145s.github.io/pixel-kombat-3/';
      return base + '?room=' + encodeURIComponent(S.code);
    },
    getRemoteInput(p) {
      const idx = p === 1 ? 1 : 0;
      return sanitizeInput(S.remoteInputs[idx]);
    },
    create() { return createHostPeer(0); },
    join(code) { return joinGuestPeer(code); },
    quick() { return createHostPeer(0); },
    selectChar(char, stage) {
      if (typeof char === 'string') S.chars[S.playerIndex] = char;
      if (S.role === 'host' && typeof stage === 'string') S.stage = stage;
      syncRoomUI();
      if (S.role === 'host') broadcastRoomState();
      else sendPacket('select', { char: S.chars[1] });
      return true;
    },
    setReady(v) {
      const flag = v !== false;
      S.ready[S.playerIndex] = flag;
      syncRoomUI();
      if (S.role === 'host') {
        broadcastRoomState();
        maybeHostStartMatch();
      } else {
        sendPacket('ready', flag);
      }
      return true;
    },
    toggleReady() {
      return api.setReady(!S.ready[S.playerIndex]);
    },
    sendInput(p, input) {
      if (S.role === 'guest') return sendPacket('input', { p: 1, input: sanitizeInput(input) });
      return false;
    },
    sendState(snap) {
      if (S.role === 'host') return sendPacket('state', snap);
      return false;
    },
    sendMatchOver(winner) {
      if (S.role === 'host') {
        S.ready = [false, false];
        S.started = false;
        return sendPacket('matchOver', { winner });
      }
      return false;
    },
    on(event, cb) {
      if (typeof cb !== 'function') return () => {};
      if (!S.handlers[event]) S.handlers[event] = new Set();
      S.handlers[event].add(cb);
      return () => {
        if (S.handlers[event]) {
          S.handlers[event].delete(cb);
          if (!S.handlers[event].size) delete S.handlers[event];
        }
      };
    },
    leave() {
      if (S.conn && S.conn.open) {
        try { S.conn.send({ t: 'leave' }); } catch (e) { /* ignore */ }
      }
      destroyPeer();
      S.role = null;
      S.code = null;
      S.players = 1;
      S.ready = [false, false];
      clearGameOnline();
      setStatus('ready', 'Ready — no server setup needed');
      syncRoomUI();
    },
    _alert(msg) { showToast(msg); },
    _disconnect() { api.leave(); },
  };

  global.NetOnline = api;
})(window);
