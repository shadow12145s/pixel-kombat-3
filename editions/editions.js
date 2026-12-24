// PIXEL KOMBAT 3 — Edition Selector navigation (touch, mouse, keyboard, TV remote).
const cards = Array.from(document.querySelectorAll('.edition-card[data-href]'));
const hintEl = document.getElementById('detected-hint');

function detectDevice() {
  const ua = navigator.userAgent || '';
  if (/TV|SmartTV|AndroidTV|GoogleTV|BRAVIA|Tizen|Web0S|AFT|CrKey/i.test(ua)) return 'tv';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.maxTouchPoints || 0) > 1) return 'mobile';
  return 'pc';
}

function launchEdition(card) {
  const base = card.dataset.href;
  if (!base) return;
  const search = window.location.search || '';
  const hash = window.location.hash || '';
  window.location.href = base + search + hash;
}

const recommended = detectDevice();
let focusIndex = Math.max(0, cards.findIndex((c) => c.dataset.edition === recommended));

if (hintEl) {
  const labels = { mobile: 'Recommended: MOBILE', pc: 'Recommended: PC', tv: 'Recommended: TV' };
  hintEl.textContent = '· ' + (labels[recommended] || '');
}

function setFocus(idx) {
  focusIndex = (idx + cards.length) % cards.length;
  cards.forEach((c, i) => c.classList.toggle('selected', i === focusIndex));
  try { cards[focusIndex].focus({ preventScroll: true }); } catch (e) { /* ignore */ }
}

cards.forEach((card, i) => {
  card.addEventListener('click', () => launchEdition(card));
  card.addEventListener('mouseenter', () => {
    focusIndex = i;
    cards.forEach((c, k) => c.classList.toggle('selected', k === i));
  });
});

window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'd' || k === 'D') {
    e.preventDefault();
    setFocus(focusIndex + 1);
  } else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'a' || k === 'A') {
    e.preventDefault();
    setFocus(focusIndex - 1);
  } else if (k === 'Enter' || k === ' ') {
    if (document.activeElement && document.activeElement.classList.contains('edition-card')) {
      return; // native click fires
    }
    e.preventDefault();
    launchEdition(cards[focusIndex]);
  }
});

setFocus(focusIndex);
