// PIXEL KOMBAT 3 — Premium Multi-Platform Edition Selector bootstrap.
import { LauncherNav } from './launcherNav.js?v=2';

const RENDER_HEALTH_URL = 'https://pixel-kombat-3-txte.onrender.com/health';
const cards = Array.from(document.querySelectorAll('.edition-card[data-href]'));
const hintEl = document.getElementById('detected-hint');
const mpStatusEl = document.getElementById('mp-status');
const padStatusEl = document.getElementById('pad-status');
const toastEl = document.getElementById('launcher-toast');
let toastTimer = null;

function showToast(msg, dur = 2.4) {
  if (!toastEl) return;
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), dur * 1000);
}

// Detect viewport + input capabilities (not solely user-agent sniffing).
function detectProfile() {
  const ua = navigator.userAgent || '';
  const vw = window.innerWidth || 960;
  const vh = window.innerHeight || 540;
  const isTVUA = /TV|SmartTV|AndroidTV|GoogleTV|BRAVIA|Tizen|Web0S|AFT|CrKey/i.test(ua);
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const touchCapable = (navigator.maxTouchPoints || 0) > 0 || coarse;

  if (isTVUA) return { edition: 'tv', layout: 'tv' };
  if (touchCapable && Math.min(vw, vh) <= 820) {
    return { edition: 'mobile', layout: vh > vw ? 'mobile-portrait' : 'mobile-landscape' };
  }
  return { edition: 'pc', layout: 'pc' };
}

function applyLayout() {
  const profile = detectProfile();
  document.body.dataset.layout = profile.layout;
  if (hintEl) {
    const names = { mobile: 'MOBILE', pc: 'PC', tv: 'TV' };
    hintEl.textContent = 'Recommended: ' + (names[profile.edition] || 'PC');
  }
  return profile;
}

function launchEdition(card) {
  const base = card.dataset.href;
  if (!base) return;
  const label = card.dataset.edition ? card.dataset.edition.toUpperCase() : 'EDITION';
  showToast('Opening ' + label + ' Edition…', 2.0);
  const target = base + (window.location.search || '') + (window.location.hash || '');
  setTimeout(() => { window.location.href = target; }, 140);
}

async function checkMultiplayerStatus() {
  if (!mpStatusEl || typeof fetch !== 'function') return;
  try {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctrl ? setTimeout(() => ctrl.abort(), 9000) : null;
    const res = await fetch(RENDER_HEALTH_URL, { mode: 'cors', cache: 'no-store', signal: ctrl?.signal });
    if (t) clearTimeout(t);
    if (res.ok) {
      mpStatusEl.textContent = 'Multiplayer Server: Online';
      mpStatusEl.dataset.status = 'online';
    } else {
      mpStatusEl.textContent = 'Multiplayer Server: Waking…';
      mpStatusEl.dataset.status = 'checking';
    }
  } catch (e) {
    mpStatusEl.textContent = 'Multiplayer Server: Offline / Waking';
    mpStatusEl.dataset.status = 'offline';
  }
}

const initialProfile = applyLayout();
window.addEventListener('resize', applyLayout);

const nav = new LauncherNav(cards, {
  onLaunch: launchEdition,
  onBack: () => {
    if (document.referrer && document.referrer.startsWith(window.location.origin)) {
      window.history.back();
    } else {
      showToast('Select an edition to start playing');
    }
  },
  onPadChange: (pads) => {
    if (!padStatusEl) return;
    if (pads.length > 0) {
      padStatusEl.textContent = `Gamepad Ready (${pads.length})`;
      padStatusEl.classList.remove('hidden');
      padStatusEl.dataset.status = 'online';
    } else {
      padStatusEl.classList.add('hidden');
    }
  },
});

nav.start(initialProfile.edition);
checkMultiplayerStatus();
