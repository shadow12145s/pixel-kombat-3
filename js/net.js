// PIXEL KOMBAT 3 — online multiplayer client helper.
// Uses the Socket.IO client global (`io`), which index.html loads from CDN.
// Exposes window.NetOnline with: create(), join(code), quick(), selectChar(char, stage),
// setReady(v), toggleReady(), sendInput(p, input), sendState(snap), sendMatchOver(winner),
// getRemoteInput(p), on(event, cb), setUrl(url), getUrl(), getStatus(), getCode(),
// getPlayerIndex(), isReady(), leave(), and DOM hooks (onMatch, onState, onInput, onMatchOver, onStatus).
(function (global) {
  const URL_KEY = 'pk3-net-server-v1';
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

  function normalizeUrl(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s) || /^wss?:\/\//i.test(s)) return s.replace(/\/+$/, '');
    const isLocal = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i.test(s);
    const proto = (global.location && global.location.protocol === 'https:' && !isLocal) ? 'https://' : 'http://';
    return (proto + s).replace(/\/+$/, '');
  }

  function defaultUrl() {
    if (global.NetOnline && global.NetOnline.url) return normalizeUrl(global.NetOnline.url);
    try {
      const saved = global.localStorage && global.localStorage.getItem(URL_KEY);
      if (saved) return normalizeUrl(saved);
    } catch (e) { /* storage unavailable */ }
    const loc = global.location;
    if (loc && (loc.hostname === 'localhost' || loc.hostname === '127.0.0.1')) {
      return 'http://' + loc.hostname + ':8081';
    }
    return '';
  }

  const S = {
    socket: null,
    url: defaultUrl(),
    status: 'offline', // offline | connecting | connected | error
    code: null,
    match: null,
    ready: false,
    playerIndex: 0,
    remoteInputs: [emptyInput(), emptyInput()],
    handlers: Object.create(null), // event -> Set(cb)
  };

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

  function attachSavedHandlers(socket) {
    for (const evt of Object.keys(S.handlers)) {
      for (const cb of S.handlers[evt]) socket.on(evt, cb);
    }
  }

  function syncRoomUI(d) {
    const doc = global.document;
    if (!doc) return;
    const codeEl = doc.getElementById('room-code');
    if (codeEl) codeEl.textContent = S.code || '------';
    const readyBtn = doc.querySelector('[data-action="room-ready"]');
    if (readyBtn) {
      readyBtn.classList.toggle('active', !!S.ready);
      readyBtn.textContent = S.ready ? 'READY ✓' : 'READY';
    }
    const waitEl = doc.getElementById('room-waiting');
    if (waitEl && d) {
      if (d.players === 2) {
        const otherReady = d.ready ? d.ready[1 - S.playerIndex] : false;
        waitEl.textContent = otherReady
          ? 'Opponent is READY! Press READY to start.'
          : 'Opponent joined! Both press READY to fight.';
      } else {
        waitEl.textContent = 'Share this code with your opponent…';
      }
    }
  }

  function clearGameOnline() {
    const g = global.__pk3 && global.__pk3.game;
    if (g) g.online = null;
    S.match = null;
    S.remoteInputs = [emptyInput(), emptyInput()];
  }

  function ensureSocket() {
    if (S.socket) return S.socket;
    if (typeof global.io === 'undefined') {
      setStatus('error', 'Socket.IO client not loaded (offline or CDN blocked)');
      showToast('Socket.IO client not loaded — check internet connection', 3.2);
      return null;
    }
    if (!S.url) {
      setStatus('error', 'No multiplayer server configured');
      showToast('Enter a Socket.IO server URL first', 3.2);
      return null;
    }
    setStatus('connecting', 'Connecting to ' + S.url + '…');
    const socket = global.io(S.url, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 3,
      timeout: 8000,
    });
    S.socket = socket;

    socket.on('connect', () => {
      setStatus('connected', 'Connected to ' + S.url);
    });

    socket.on('connect_error', (err) => {
      const reason = err && err.message ? err.message : 'unreachable';
      setStatus('error', 'Server unreachable (' + reason + ')');
      showToast('Multiplayer server unreachable: ' + S.url, 3.2);
    });

    socket.on('error', (err) => {
      const msg = typeof err === 'string' ? err : (err && err.message) || 'Socket error';
      showToast('Online error: ' + msg, 3.0);
    });

    socket.on('room', (d) => {
      if (!d) return;
      if (d.kind === 'created' || d.kind === 'joined' || d.kind === 'updated') {
        S.code = d.code || S.code;
        if (typeof d.player === 'number') S.playerIndex = d.player;
        if (Array.isArray(d.ready)) S.ready = !!d.ready[S.playerIndex];
        if (d.kind === 'created' || d.kind === 'joined') {
          const ui = global.__pk3 && global.__pk3.ui;
          if (ui && ui.go && ui.currentScreen !== 'room') ui.go('room');
          else if (ui && ui.showScreen) ui.showScreen('room');
        }
        syncRoomUI(d);
      } else if (d.kind === 'queued') {
        setStatus('connected', 'Searching for quick match opponent…');
        showToast('Searching for opponent…', 3.0);
      } else if (d.kind === 'full') {
        showToast('ROOM FULL');
      } else if (d.kind === 'notfound') {
        showToast('ROOM NOT FOUND: ' + (d.code || ''));
      }
    });

    socket.on('match', (d) => {
      S.match = d;
      S.remoteInputs = [emptyInput(), emptyInput()];
      mirrorMatch(d);
      if (global.NetOnline.onMatch) global.NetOnline.onMatch(d);
    });

    socket.on('input', (d) => {
      if (!d || typeof d.p !== 'number') return;
      const idx = d.p === 1 ? 1 : 0;
      const clean = sanitizeInput(d.input);
      S.remoteInputs[idx] = clean;
      if (global.NetOnline.onInput) global.NetOnline.onInput(idx, clean);
    });

    socket.on('state', (snap) => {
      applyOnlineState(snap);
      if (global.NetOnline.onState) global.NetOnline.onState(snap);
    });

    socket.on('opponentLeft', () => {
      clearGameOnline();
      showToast('Opponent left the match', 3.2);
    });

    socket.on('matchOver', (d) => {
      clearGameOnline();
      if (global.NetOnline.onMatchOver) global.NetOnline.onMatchOver(d);
      showToast('MATCH OVER — ' + (d && d.winner !== undefined ? d.winner : '?'), 3.5);
    });

    socket.on('disconnect', (reason) => {
      clearGameOnline();
      setStatus('offline', 'Disconnected' + (reason ? ' (' + reason + ')' : ''));
      showToast('DISCONNECTED');
    });

    attachSavedHandlers(socket);
    return socket;
  }

  function safeEmit(event, payload) {
    const s = ensureSocket();
    if (!s) return false;
    if (payload === undefined) s.emit(event);
    else s.emit(event, payload);
    return true;
  }

  // Start the existing versus flow wired to online sync (host = P1 authoritative, guest = P2).
  function mirrorMatch(d) {
    const g = global.__pk3 && global.__pk3.game;
    if (!g || !d || !d.p1 || !d.p2) return;
    const onlineCfg = {
      active: true,
      playerIndex: S.playerIndex,
      code: d.code || S.code,
      p1: d.p1.char,
      p2: d.p2.char,
      stage: d.stage || 'dojo',
    };
    try {
      if (typeof g.startOnlineMatch === 'function') g.startOnlineMatch(onlineCfg);
      else g.startVersus(d.p1.char, d.p2.char, d.stage || 'dojo');
      if (g.phase === 'vs') g.skipVS();
    } catch (e) { /* offline flow unavailable (tests) */ }
  }

  // Apply an authoritative server/host state snapshot on the guest client.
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
  }

  const api = {
    get url() { return S.url; },
    set url(v) { api.setUrl(v); },
    getUrl() { return S.url; },
    getStatus() { return S.status; },
    getCode() { return S.code; },
    getPlayerIndex() { return S.playerIndex; },
    isReady() { return S.ready; },
    getRemoteInput(p) {
      const idx = p === 1 ? 1 : 0;
      return sanitizeInput(S.remoteInputs[idx]);
    },
    setUrl(raw) {
      const next = normalizeUrl(raw);
      if (next !== S.url) {
        api._disconnect();
        S.url = next;
        try {
          if (global.localStorage) {
            if (next) global.localStorage.setItem(URL_KEY, next);
            else global.localStorage.removeItem(URL_KEY);
          }
        } catch (e) { /* storage unavailable */ }
      }
      setStatus(next ? 'offline' : 'error', next ? 'Server set: ' + next : 'No server configured');
      return S.url;
    },
    create() {
      if (!safeEmit('create')) return null;
      return S.code || null;
    },
    join(code) {
      const clean = String(code || '').trim().toUpperCase();
      if (!clean) { showToast('Enter a room code first'); return null; }
      if (!safeEmit('join', { code: clean })) return null;
      return clean;
    },
    quick() {
      if (!safeEmit('quick')) return null;
      return true;
    },
    selectChar(char, stage) {
      return safeEmit('select', { char, stage });
    },
    setReady(v) {
      S.ready = v !== false;
      syncRoomUI();
      return safeEmit('ready', S.ready);
    },
    toggleReady() {
      return api.setReady(!S.ready);
    },
    sendInput(p, input) {
      if (!S.socket) return false;
      S.socket.emit('input', { p: p === undefined ? S.playerIndex : p, input: sanitizeInput(input) });
      return true;
    },
    sendState(snap) {
      if (!S.socket || S.playerIndex !== 0) return false;
      S.socket.emit('state', snap);
      return true;
    },
    sendMatchOver(winner) {
      if (!S.socket || S.playerIndex !== 0) return false;
      S.socket.emit('matchOver', { winner });
      return true;
    },
    on(event, cb) {
      if (typeof cb !== 'function') return () => {};
      if (!S.handlers[event]) S.handlers[event] = new Set();
      S.handlers[event].add(cb);
      if (S.socket) S.socket.on(event, cb);
      return () => {
        if (S.handlers[event]) {
          S.handlers[event].delete(cb);
          if (!S.handlers[event].size) delete S.handlers[event];
        }
        if (S.socket) S.socket.off(event, cb);
      };
    },
    leave() {
      if (S.socket && S.code) {
        try { S.socket.emit('leave', { code: S.code }); } catch (e) { /* ignore */ }
      }
      S.code = null;
      S.ready = false;
      clearGameOnline();
      syncRoomUI();
    },
    _alert(msg) { showToast(msg); },
    _disconnect() {
      if (S.socket) {
        try { S.socket.disconnect(); } catch (e) { /* ignore */ }
        S.socket = null;
      }
      S.code = null;
      S.ready = false;
      S.status = 'offline';
      clearGameOnline();
      syncRoomUI();
    },
  };

  global.NetOnline = api;
})(window);
