// PIXEL KOMBAT 3 — online multiplayer client helper.
// Uses the Socket.IO client global (`io`), which index.html loads from CDN.
// Exposes window.NetOnline with: create(), join(code), quick(), setReady(v),
// sendInput(p, input), on(event, cb) and DOM hooks (onMatch, onState, onMatchOver).
// When the game is booted (window.__pk3), a started online match is mirrored
// into the local game: the existing versus flow is started with the chosen
// fighters and every server 'state' snapshot is applied to the local fighters
// (position, health, state, meter, combo). The server stays authoritative.
(function (global) {
  const URL = global.NetOnline && global.NetOnline.url ? global.NetOnline.url : ((global.location && global.location.hostname || 'localhost') + ':8081');
  const S = { socket: null, room: null, code: null, match: null, handlers: {} };

  function ensureSocket() {
    if (S.socket) return S.socket;
    if (typeof global.io === 'undefined') return null;
    S.socket = global.io(URL, { transports: ['websocket', 'polling'] });
    S.socket.on('room', (d) => {
      if (d.kind === 'created' || d.kind === 'joined') {
        S.code = d.code;
        const ui = global.__pk3 && global.__pk3.ui;
        if (ui && ui.showScreen) ui.showScreen('room');
        const codeEl = global.document && global.document.getElementById('room-code');
        if (codeEl) codeEl.textContent = d.code;
      } else if (d.kind === 'full') {
        global.NetOnline._alert('ROOM FULL');
      } else if (d.kind === 'notfound') {
        global.NetOnline._alert('ROOM NOT FOUND: ' + d.code);
      }
    });
    S.socket.on('match', (d) => {
      S.match = d;
      mirrorMatch(d);
      if (global.NetOnline.onMatch) global.NetOnline.onMatch(d);
    });
    S.socket.on('state', (snap) => {
      applyOnlineState(snap);
      if (global.NetOnline.onState) global.NetOnline.onState(snap);
    });
    S.socket.on('matchOver', (d) => {
      if (global.NetOnline.onMatchOver) global.NetOnline.onMatchOver(d);
      global.NetOnline._alert('MATCH OVER — ' + (d && d.winner !== undefined ? d.winner : '?'));
    });
    S.socket.on('disconnect', () => { global.NetOnline._alert('DISCONNECTED'); });
    return S.socket;
  }

  // Start the existing versus flow with the match's chosen fighters (stage dojo).
  function mirrorMatch(d) {
    const g = global.__pk3 && global.__pk3.game;
    if (!g || !d || !d.p1 || !d.p2) return;
    try {
      g.startVersus(d.p1.char, d.p2.char, 'dojo');
      if (g.phase === 'vs') g.skipVS();
    } catch (e) { /* offline flow unavailable (tests) */ }
  }

  // Apply a server state snapshot to the local game fighters.
  function applyOnlineState(snap) {
    if (!snap || !snap.p1 || !snap.p2) return;
    const g = global.__pk3 && global.__pk3.game;
    if (!g || !g.fighters) return;
    for (const f of g.fighters) {
      const s = snap['p' + (f.playerIndex + 1)];
      if (!s) continue;
      if (typeof s.x === 'number') f.x = s.x;
      if (typeof s.y === 'number') f.y = s.y;
      if (typeof s.health === 'number') f.health = s.health;
      if (typeof s.state === 'string') f.state = s.state;
      if (typeof s.meter === 'number') f.meter = s.meter;
      if (typeof s.combo === 'number') f.comboHits = s.combo;
      if (typeof s.maxCombo === 'number') f.maxCombo = s.maxCombo;
      if (typeof s.blocking === 'boolean') f.blocking = s.blocking;
    }
  }

  const api = {
    create() {
      const s = ensureSocket();
      if (!s) { global.NetOnline._alert('Socket.IO client not loaded (check CDN)'); return null; }
      s.emit('create');
      return S.code || null;
    },
    join(code) {
      const s = ensureSocket();
      if (!s) { global.NetOnline._alert('Socket.IO client not loaded (check CDN)'); return null; }
      s.emit('join', { code });
      return code;
    },
    quick() {
      const s = ensureSocket();
      if (!s) { global.NetOnline._alert('Socket.IO client not loaded (check CDN)'); return null; }
      s.emit('quick');
    },
    setReady(v) {
      emit('ready', v !== false);
    },
    sendInput(p, input) {
      emit('input', { p, input });
    },
    on(event, cb) { S.handlers[event] = cb; if (S.socket) S.socket.on(event, cb); return () => { delete S.handlers[event]; }; },
    _alert(msg) { const d = global.document; if (d && d.getElementById) { const t = d.getElementById('toast'); if (t) t.textContent = msg; } },
    _disconnect() { if (S.socket) { S.socket.disconnect(); S.socket = null; } },
  };
  global.NetOnline = api;
})(window);
