// Shared multiplayer adapter wrapping the existing window.NetOnline Socket.IO client.
// Reuses the exact same hardcoded Render backend URL, room protocol, and authoritative sync
// so Mobile vs Mobile, Mobile vs PC, Mobile vs TV, PC vs PC, PC vs TV, and TV vs TV all share rooms.
export function getNet() {
  return (typeof window !== 'undefined' && window.NetOnline) ? window.NetOnline : null;
}

export function extractInviteCode() {
  try {
    const params = new URLSearchParams(window.location.search || '');
    return (params.get('room') || '').trim().toUpperCase();
  } catch (e) {
    return '';
  }
}

export function createMPAdapter(onUpdate) {
  const net = getNet();
  const unsubs = [];

  const notify = (evt, data) => {
    if (typeof onUpdate === 'function') onUpdate(evt, data);
  };

  if (net) {
    const prevStatus = net.onStatus;
    net.onStatus = (status, msg) => {
      if (typeof prevStatus === 'function') {
        try { prevStatus(status, msg); } catch (e) { /* ignore */ }
      }
      notify('status', { status, msg });
    };
    unsubs.push(net.on('room', (d) => notify('room', d)));
    unsubs.push(net.on('match', (d) => notify('match', d)));
    unsubs.push(net.on('matchOver', (d) => notify('matchOver', d)));
    unsubs.push(net.on('state', (d) => notify('state', d)));
  }

  return {
    available: () => !!getNet(),
    getUrl: () => getNet()?.getUrl() || '',
    getStatus: () => getNet()?.getStatus() || 'offline',
    getStatusMessage: () => getNet()?.getStatusMessage() || 'Disconnected',
    getCode: () => getNet()?.getCode() || null,
    getPlayerIndex: () => getNet()?.getPlayerIndex() ?? 0,
    getChars: () => getNet()?.getChars() || ['kaito', 'rina'],
    isReady: () => !!getNet()?.isReady(),
    getShareUrl: () => getNet()?.getShareUrl() || '',
    connect: () => !!getNet()?.connect(),
    create: () => !!getNet()?.create(),
    join: (code) => getNet()?.join(code) || null,
    selectChar: (char, stage) => !!getNet()?.selectChar(char, stage),
    toggleReady: () => !!getNet()?.toggleReady(),
    fight: () => !!getNet()?.fight(),
    leave: () => getNet()?.leave(),
    destroy: () => { while (unsubs.length) unsubs.pop()?.(); },
  };
}
