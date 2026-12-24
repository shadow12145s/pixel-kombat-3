// PIXEL KOMBAT 3 — Socket.IO multiplayer client (uses locally bundled js/vendor/socket.io.min.js).
// Zero external CDN dependency. Supports Create Room, Join Room, unique room codes,
// shareable ?room=CODE links, Ready + Fight buttons, real-time state/input sync,
// automatic reconnection (clientId rejoin), connection status indicators, and offline errors.
(function (global) {
  // Production Render backend URL (automatic zero-config multiplayer).
  const SERVER_URL = 'https://pixel-kombat-3-txte.onrender.com';
  const CLIENT_ID_KEY = 'pk3-client-id-v1';
  const INPUT_KEYS = ['left', 'right', 'up', 'down', 'punch', 'kick', 'block', 'special'];

  function emptyInput() {
    return { left: false, right: false, up: false, down: false, punch: false, kick: false, block: false, special: false };
  }

  function sanitizeInput(raw) {
    const out = emptyInput();
    if (!raw || typeof raw !== 'object') return out;
    for (const k of INPUT_KEYS) out[k] = !!raw[k];
    return out;
  }

  function resolveServerUrl() {
    return SERVER_URL;
  }

  function extractRoomCode(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const m = s.match(/[?&]room=([A-Za-z0-9]{4,10})/i);
    if (m) return m[1].toUpperCase();
    return s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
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

  function getClientId() {
    try {
      const store = global.sessionStorage || global.localStorage;
      if (store) {
        let id = store.getItem(CLIENT_ID_KEY);
        if (!id) {
          id = (global.crypto && global.crypto.randomUUID)
            ? global.crypto.randomUUID()
            : ('pk3-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10));
          store.setItem(CLIENT_ID_KEY, id);
        }
        return id;
      }
    } catch (e) { /* storage unavailable */ }
    return 'pk3-' + Math.random().toString(36).slice(2, 12);
  }

  const S = {
    socket: null,
    url: resolveServerUrl(),
    clientId: getClientId(),
    status: 'connecting', // connecting | connected | disconnected | reconnecting | error
    statusMsg: 'Connecting…',
    coldStartTimer: null,
    code: null,
    playerIndex: 0,
    players: 0,
    connected: [false, false],
    ready: [false, false],
    chars: ['kaito', 'rina'],
    stage: 'dojo',
    started: false,
    pendingAction: null,
    remoteInputs: [emptyInput(), emptyInput()],
    handlers: Object.create(null),
  };

  function emitLocal(evt, payload) {
    const set = S.handlers[evt];
    if (set) for (const cb of set) {
      try { cb(payload); } catch (e) { /* ignore */ }
    }
  }

  function showToast(msg, dur) {
    const ui = global.__pk3 && global.__pk3.ui;
    if (ui && typeof ui.toast === 'function') {
      ui.toast(msg, dur || 3.0);
      return;
    }
    const d = global.document;
    if (d && d.getElementById) {
      const t = d.getElementById('toast');
      if (t) {
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(S._toastTimer);
        S._toastTimer = setTimeout(() => t.classList.remove('show'), (dur || 3.0) * 1000);
      }
    }
  }

  function setStatus(status, message) {
    S.status = status;
    S.statusMsg = message || status.toUpperCase();
    const doc = global.document;
    if (doc) {
      for (const id of ['online-status', 'room-conn-status']) {
        const el = doc.getElementById(id);
        if (el) {
          el.textContent = S.statusMsg;
          el.dataset.status = status;
        }
      }
      const retryBtn = doc.getElementById('online-retry-btn');
      if (retryBtn) retryBtn.classList.toggle('hidden', status === 'connected' || status === 'connecting');
    }
    if (global.NetOnline && global.NetOnline.onStatus) {
      try { global.NetOnline.onStatus(status, S.statusMsg); } catch (e) { /* ignore */ }
    }
  }

  function clearColdStartTimer() {
    if (S.coldStartTimer) { clearTimeout(S.coldStartTimer); S.coldStartTimer = null; }
  }

  function startColdStartHint() {
    clearColdStartTimer();
    S.coldStartTimer = setTimeout(() => {
      if (S.status === 'connecting' || S.status === 'reconnecting') {
        setStatus('connecting', 'Waking server (Render cold start)…');
      }
    }, 3500);
  }

  function syncRoomUI(extraMsg) {
    const doc = global.document;
    if (!doc) return;
    const codeEl = doc.getElementById('room-code');
    if (codeEl) codeEl.textContent = S.code || '------';

    const myReady = !!S.ready[S.playerIndex];
    const oppReady = !!S.ready[1 - S.playerIndex];
    const bothPresent = S.players >= 2 && S.connected[0] && S.connected[1];
    const bothReady = bothPresent && S.ready[0] && S.ready[1];

    const readyBtn = doc.querySelector('[data-action="room-ready"]');
    if (readyBtn) {
      readyBtn.classList.toggle('active', myReady);
      readyBtn.textContent = myReady ? 'READY ✓' : 'READY';
      readyBtn.disabled = !bothPresent;
    }

    const fightBtn = doc.querySelector('[data-action="room-fight"]');
    if (fightBtn) {
      const isHost = S.playerIndex === 0;
      fightBtn.classList.toggle('hidden', !isHost);
      fightBtn.disabled = !bothReady;
    }

    const myCharEl = doc.getElementById('room-my-char');
    if (myCharEl) myCharEl.textContent = String(S.chars[S.playerIndex] || 'kaito').toUpperCase();
    const oppCharEl = doc.getElementById('room-opp-char');
    if (oppCharEl) {
      oppCharEl.textContent = S.players >= 2
        ? String(S.chars[1 - S.playerIndex] || 'rina').toUpperCase()
        : '—';
    }

    const waitEl = doc.getElementById('room-waiting');
    if (waitEl) {
      if (extraMsg) waitEl.textContent = extraMsg;
      else if (S.players < 2) waitEl.textContent = 'Share the room code or link with your friend…';
      else if (!bothPresent) waitEl.textContent = 'Opponent disconnected — waiting to reconnect…';
      else if (bothReady) {
        waitEl.textContent = S.playerIndex === 0
          ? 'Both READY! Tap FIGHT! to begin.'
          : 'Both READY! Waiting for host to tap FIGHT!…';
      } else if (oppReady && !myReady) waitEl.textContent = 'Friend is READY! Tap READY.';
      else if (myReady && !oppReady) waitEl.textContent = 'Waiting for friend to tap READY…';
      else waitEl.textContent = 'Friend joined! Pick fighters & both tap READY.';
    }
  }

  function clearGameOnline() {
    const g = global.__pk3 && global.__pk3.game;
    if (g) g.online = null;
    S.started = false;
    S.remoteInputs = [emptyInput(), emptyInput()];
  }

  function openRoomScreen() {
    const ui = global.__pk3 && global.__pk3.ui;
    if (ui && ui.go && ui.currentScreen !== 'room') ui.go('room');
    else if (ui && ui.showScreen) ui.showScreen('room');
    syncRoomUI();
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
    if (!snap || !snap.p1 || !snap.p2) return;
    const g = global.__pk3 && global.__pk3.game;
    if (!g || !g.fighters) return;
    if (typeof g.applyOnlineSnapshot === 'function') {
      g.applyOnlineSnapshot(snap);
    } else {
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
    }
    if (global.NetOnline.onState) global.NetOnline.onState(snap);
    emitLocal('state', snap);
  }

  function flushPendingAction(socket) {
    const act = S.pendingAction;
    if (!act) return;
    S.pendingAction = null;
    socket.emit(act.event, act.payload);
  }

  function ensureSocket() {
    if (typeof global.io === 'undefined') {
      setStatus('error', 'Disconnected — Socket.IO bundle missing');
      showToast('Socket.IO client bundle missing — refresh page', 3.5);
      return null;
    }
    if (S.socket) {
      if (!S.socket.connected) {
        setStatus('connecting', 'Connecting…');
        startColdStartHint();
        S.socket.connect();
      }
      return S.socket;
    }

    setStatus('connecting', 'Connecting…');
    startColdStartHint();
    // Warm up Render free-tier service in parallel with Socket.IO handshake.
    if (typeof global.fetch === 'function') {
      try { global.fetch(S.url + '/health', { mode: 'cors', cache: 'no-store' }).catch(() => {}); } catch (e) { /* ignore */ }
    }

    const socket = global.io(S.url, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 4000,
      timeout: 20000,
    });
    S.socket = socket;

    socket.on('connect', () => {
      clearColdStartTimer();
      setStatus('connected', 'Connected');
      if (S.code) {
        socket.emit('rejoin', { code: S.code, clientId: S.clientId });
      }
      flushPendingAction(socket);
    });

    socket.on('connect_error', () => {
      if (S.status === 'connecting') {
        setStatus('reconnecting', 'Waking server — retrying…');
      } else {
        setStatus('disconnected', 'Disconnected — retrying…');
      }
    });

    socket.io.on('reconnect_attempt', (attempt) => {
      setStatus('reconnecting', 'Connecting… (retry ' + attempt + ')');
    });

    socket.io.on('reconnect_failed', () => {
      clearColdStartTimer();
      setStatus('disconnected', 'Disconnected — tap Retry');
      showToast('Server is waking up or unreachable. Tap RETRY.', 3.6);
    });

    socket.io.on('reconnect', () => {
      clearColdStartTimer();
      setStatus('connected', 'Connected');
      if (S.code) socket.emit('rejoin', { code: S.code, clientId: S.clientId });
    });

    socket.on('disconnect', (reason) => {
      clearColdStartTimer();
      if (reason === 'io client disconnect') {
        setStatus('disconnected', 'Disconnected');
      } else {
        setStatus('reconnecting', 'Disconnected — reconnecting…');
        startColdStartHint();
      }
    });

    socket.on('room', (d) => {
      if (!d) return;
      if (d.kind === 'error') {
        showToast(d.message || 'Room error', 3.0);
        syncRoomUI(d.message);
        return;
      }
      if (d.kind === 'full') {
        showToast('Room ' + (d.code || '') + ' is full', 3.0);
        syncRoomUI('Room is full.');
        return;
      }
      if (d.kind === 'notfound') {
        showToast('Room not found: ' + (d.code || ''), 3.2);
        S.code = null;
        S.players = 0;
        syncRoomUI('Room not found — double-check the code.');
        return;
      }
      S.code = d.code || S.code;
      if (typeof d.player === 'number') S.playerIndex = d.player;
      if (typeof d.players === 'number') S.players = d.players;
      if (Array.isArray(d.connected)) S.connected = [!!d.connected[0], !!d.connected[1]];
      if (Array.isArray(d.ready)) S.ready = [!!d.ready[0], !!d.ready[1]];
      if (Array.isArray(d.chars)) S.chars = [d.chars[0] || 'kaito', d.chars[1] || 'rina'];
      if (typeof d.stage === 'string') S.stage = d.stage;
      if (d.kind === 'created' || d.kind === 'joined' || d.kind === 'rejoined') {
        openRoomScreen();
        if (d.kind === 'rejoined') showToast('Reconnected to room ' + S.code, 2.2);
      } else {
        syncRoomUI();
      }
      emitLocal('room', d);
    });

    socket.on('match', (d) => mirrorMatch(d));

    socket.on('input', (d) => {
      if (!d || typeof d.p !== 'number') return;
      const idx = d.p === 1 ? 1 : 0;
      const clean = sanitizeInput(d.input);
      S.remoteInputs[idx] = clean;
      if (global.NetOnline.onInput) global.NetOnline.onInput(idx, clean);
      emitLocal('input', { p: idx, input: clean });
    });

    socket.on('state', (snap) => applyOnlineState(snap));

    socket.on('opponentLeft', (d) => {
      if (d && d.reconnecting) {
        showToast('Opponent connection lost — waiting…', 2.8);
        syncRoomUI('Opponent reconnecting…');
      } else {
        clearGameOnline();
        showToast('Opponent left the room', 3.0);
        syncRoomUI('Opponent left. Share code to invite a friend.');
      }
    });

    socket.on('matchOver', (d) => {
      const g = global.__pk3 && global.__pk3.game;
      if (g && typeof g.finishOnlineMatch === 'function') {
        try { g.finishOnlineMatch(d); } catch (e) { /* ignore */ }
      }
      clearGameOnline();
      S.ready = [false, false];
      syncRoomUI();
      if (global.NetOnline.onMatchOver) global.NetOnline.onMatchOver(d);
      emitLocal('matchOver', d);
      showToast('MATCH OVER — ' + (d && d.winner !== undefined ? d.winner : '?'), 3.4);
    });

    return socket;
  }

  function emitOrQueue(event, payload) {
    const s = ensureSocket();
    if (!s) return false;
    if (s.connected) s.emit(event, payload);
    else S.pendingAction = { event, payload };
    return true;
  }

  const api = {
    get defaultUrl() { return SERVER_URL; },
    getUrl() { return S.url; },
    getStatus() { return S.status; },
    getStatusMessage() { return S.statusMsg; },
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
    connect() {
      return !!ensureSocket();
    },
    create() {
      return emitOrQueue('create', {
        clientId: S.clientId,
        char: getMyFavoriteChar(),
        stage: getSelectedArena(),
      });
    },
    join(rawCode) {
      const code = extractRoomCode(rawCode);
      if (!code || code.length < 4) {
        showToast('Enter a valid 6-character code or invite link');
        return null;
      }
      if (!emitOrQueue('join', { code, clientId: S.clientId, char: getMyFavoriteChar() })) return null;
      return code;
    },
    selectChar(char, stage) {
      if (!S.socket || !S.socket.connected) {
        showToast('Not connected to server', 2.4);
        return false;
      }
      if (typeof char === 'string') S.chars[S.playerIndex] = char;
      if (S.playerIndex === 0 && typeof stage === 'string') S.stage = stage;
      syncRoomUI();
      S.socket.emit('select', { char: S.chars[S.playerIndex], stage: S.stage });
      return true;
    },
    setReady(v) {
      if (!S.socket || !S.socket.connected) {
        showToast('Not connected to server', 2.4);
        return false;
      }
      const flag = v !== false;
      S.socket.emit('ready', flag);
      return true;
    },
    toggleReady() {
      return api.setReady(!S.ready[S.playerIndex]);
    },
    fight() {
      if (S.playerIndex !== 0) return false;
      if (!S.socket || !S.socket.connected) {
        showToast('Not connected to server', 2.8);
        return false;
      }
      S.socket.emit('fight');
      return true;
    },
    sendInput(p, input) {
      if (!S.socket || !S.socket.connected) return false;
      S.socket.emit('input', { p: p === undefined ? S.playerIndex : p, input: sanitizeInput(input) });
      return true;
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
      if (S.socket && S.socket.connected && S.code) {
        try { S.socket.emit('leave'); } catch (e) { /* ignore */ }
      }
      S.code = null;
      S.players = 0;
      S.connected = [false, false];
      S.ready = [false, false];
      S.pendingAction = null;
      clearGameOnline();
      syncRoomUI();
    },
    _alert(msg) { showToast(msg); },
    _disconnect() {
      S.pendingAction = null;
      if (S.socket) {
        try { S.socket.disconnect(); } catch (e) { /* ignore */ }
        S.socket = null;
      }
      S.code = null;
      S.players = 0;
      S.connected = [false, false];
      S.ready = [false, false];
      S.status = 'offline';
      clearGameOnline();
      syncRoomUI();
    },
  };

  global.NetOnline = api;
})(window);
