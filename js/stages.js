// Eight original pixel-art arenas with cached parallax layers, cached floors, animated ambience and lighting.
import { VIEW_W, VIEW_H, GROUND_Y, makeCanvas, seeded, clamp, lerp } from './engine.js';

const LW = 1120, LH = 540, CX = 560;

export const STAGES = [
  { id: 'dojo', name: 'SHIRANUI DOJO', sub: 'Bamboo Courtyard at Dusk', music: 'dojo', ambient: 'petals', ground: 'wood', floor: '#8a5432', floorDark: '#5f3520', floorLight: '#b97947', dust: '#f5d7a1', seed: 101 },
  { id: 'neon', name: 'NEON DISTRICT', sub: 'Rain-Slick Streets', music: 'neon', ambient: 'rain', ground: 'asphalt', floor: '#191c2e', floorDark: '#0e1020', floorLight: '#2b3152', dust: '#9fb4ff', seed: 202 },
  { id: 'temple', name: 'SUNKEN TEMPLE', sub: 'Ruins of the Jade Serpent', music: 'temple', ambient: 'embers', ground: 'stone', floor: '#5a6b5a', floorDark: '#33443d', floorLight: '#82947a', dust: '#ffcf7a', seed: 303 },
  { id: 'rooftop', name: 'SKYLINE ROOFTOP', sub: 'Above the Clouds', music: 'rooftop', ambient: 'wind', ground: 'roof', floor: '#4a4f68', floorDark: '#2c3048', floorLight: '#6b7190', dust: '#ffe1b0', seed: 404 },
  { id: 'forest', name: 'MOONLIT GROVE', sub: 'The Sacred Forest', music: 'forest', ambient: 'fireflies', ground: 'forest', floor: '#263c32', floorDark: '#13251f', floorLight: '#3b5c46', dust: '#c9ffd9', seed: 505 },
  { id: 'underground', name: 'THE PIT', sub: 'Underground Fight Club', music: 'underground', ambient: 'dust', ground: 'concrete', floor: '#3a3740', floorDark: '#211f28', floorLight: '#56525e', dust: '#ffb066', seed: 606 },
  { id: 'volcano', name: 'CRIMSON VOLCANO', sub: 'Caldera of Fire', music: 'volcano', ambient: 'embers', ground: 'volcano', floor: '#2b2024', floorDark: '#171014', floorLight: '#5a3228', dust: '#ff8a3d', seed: 707 },
  { id: 'glacier', name: 'FROST CITADEL', sub: 'Frozen Mountain Peak', music: 'glacier', ambient: 'snow', ground: 'ice', floor: '#3f627e', floorDark: '#213a52', floorLight: '#8ecae6', dust: '#dff6ff', seed: 808 },
];

export const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.id, s]));
export const getStageDef = (id) => STAGE_MAP[id] || STAGES[0];

function layer(draw) {
  const c = makeCanvas(LW, LH);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  return c;
}
const R = (ctx, x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
function grad(ctx, x, y, w, h, stops) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}
function pxCircle(ctx, x, y, r, col) {
  ctx.fillStyle = col;
  for (let yy = -r; yy <= r; yy += 2) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - yy * yy)));
    ctx.fillRect(Math.round(x - half), Math.round(y + yy), half * 2, 2);
  }
}
function glow(ctx, x, y, r, col, alpha = 0.35) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}

// ============================================================ DOJO
function buildDojo() {
  const layers = [];
  // sky / sun
  layers.push({ factor: 0.02, img: layer((c) => {
    const rng = seeded(11);
    grad(c, 0, 0, LW, LH, [[0, '#17122e'], [0.32, '#45223f'], [0.62, '#b94c42'], [0.82, '#ef8f4f'], [1, '#f8bd68']]);
    for (let i = 0; i < 46; i++) R(c, rng() * LW, rng() * 170, 2, 2, `rgba(255,240,220,${0.25 + rng() * 0.55})`);
    // banded retro sun
    glow(c, 640, 322, 150, '#ffcf7a', 0.5);
    pxCircle(c, 640, 322, 74, '#ffe3a0');
    for (let i = 0; i < 5; i++) R(c, 556, 300 + i * 16, 168, 3 + i, 'rgba(185,76,66,0.85)');
    // cloud streaks
    for (let i = 0; i < 9; i++) {
      const x = rng() * LW, y = 100 + rng() * 210, w = 80 + rng() * 180;
      R(c, x, y, w, 6, 'rgba(255,196,150,0.2)'); R(c, x + 24, y - 7, w * 0.5, 5, 'rgba(255,214,170,0.25)');
    }
  }) });
  // mountains + pagoda
  layers.push({ factor: 0.1, img: layer((c) => {
    const rng = seeded(12);
    for (let k = 0; k < 3; k++) {
      c.fillStyle = ['#3a2145', '#321c3d', '#291733'][k];
      c.beginPath(); c.moveTo(-20, 540);
      let x = -20; let y = 430 + k * 18;
      while (x < LW + 40) {
        const w = 70 + rng() * 90;
        c.lineTo(x + w * 0.5, y - 40 - rng() * (100 - k * 24));
        c.lineTo(x + w, y + rng() * 12);
        x += w; y = 420 + k * 22 + rng() * 26;
      }
      c.lineTo(LW + 40, 540); c.closePath(); c.fill();
    }
    // pagoda silhouette
    const bx = 810, by = 446;
    R(c, bx - 8, by - 120, 16, 120, '#22142d');
    for (let i = 0; i < 4; i++) {
      const w = 92 - i * 16, y = by - 40 - i * 36;
      c.fillStyle = '#22142d'; c.beginPath(); c.moveTo(bx - w, y); c.quadraticCurveTo(bx, y + 12, bx + w, y); c.lineTo(bx + w * 0.6, y - 16); c.lineTo(bx - w * 0.6, y - 16); c.closePath(); c.fill();
      R(c, bx - 22 + i * 3, y - 34, 44 - i * 6, 20, '#2a1838');
      R(c, bx - 4, y - 20, 8, 8, '#ffb85c');
    }
  }) });
  // temple hall, trees, banners
  layers.push({ factor: 0.26, img: layer((c) => {
    const rng = seeded(13);
    // cherry tree left
    R(c, 120, 300, 22, 250, '#3c2030'); R(c, 136, 330, 14, 110, '#3c2030');
    R(c, 72, 344, 52, 10, '#3c2030'); R(c, 144, 320, 46, 9, '#3c2030');
    for (let i = 0; i < 60; i++) {
      const x = 70 + rng() * 190, y = 190 + rng() * 170, s = 8 + rng() * 18;
      if (Math.abs(x - 150) < 120 && y > 200 + Math.abs(x - 150) * 0.5) R(c, x, y, s, s * 0.8, ['#e986a8', '#f4a6c0', '#d96b90', '#ffc2d4'][i % 4]);
    }
    // hall
    R(c, 300, 300, 560, 220, '#3b2230');
    R(c, 320, 330, 520, 170, '#5a2c33');
    // shoji panels
    for (let i = 0; i < 7; i++) {
      const x = 348 + i * 68;
      R(c, x - 4, 340, 62, 132, '#3a2028');
      grad(c, x, 344, 54, 124, [[0, '#ffe7a8'], [0.6, '#f6bf72'], [1, '#c77d47']]);
      for (let gx = 1; gx < 4; gx++) R(c, x + gx * 13.5 - 1, 344, 2, 124, '#6e3e35');
      for (let gy = 1; gy < 5; gy++) R(c, x, 344 + gy * 24.8, 54, 2, '#6e3e35');
      // silhouettes inside
      if (i === 1 || i === 5) { R(c, x + 18, 404, 18, 64, 'rgba(70,35,35,0.45)'); R(c, x + 22, 392, 10, 12, 'rgba(70,35,35,0.45)'); }
    }
    // pillars
    for (const px of [318, 588, 848]) { R(c, px - 10, 310, 20, 180, '#2c1722'); R(c, px - 10, 310, 6, 180, '#4a2530'); R(c, px - 14, 300, 28, 14, '#c9a24b'); }
    // roof sweeping
    c.fillStyle = '#241420';
    c.beginPath(); c.moveTo(232, 322); c.quadraticCurveTo(310, 300, 330, 258); c.lineTo(830, 258); c.quadraticCurveTo(850, 300, 928, 322); c.lineTo(900, 332); c.lineTo(260, 332); c.closePath(); c.fill();
    R(c, 300, 278, 560, 12, '#3a2030');
    for (let i = 0; i < 14; i++) R(c, 320 + i * 40, 290, 5, 34, '#3a2030');
    R(c, 540, 224, 80, 36, '#241420'); R(c, 532, 218, 96, 10, '#3a2030'); R(c, 552, 236, 56, 6, '#c9a24b');
    // banners
    for (const [bx, col] of [[368, '#b52b3b'], [776, '#b52b3b']]) {
      R(c, bx, 344, 44, 112, '#2a1420'); R(c, bx + 3, 346, 38, 104, col); R(c, bx + 3, 346, 38, 8, '#f4d58a');
      R(c, bx + 16, 366, 12, 44, '#f4d58a'); R(c, bx + 10, 376, 24, 8, '#f4d58a'); R(c, bx + 18, 388, 8, 28, '#f4d58a');
    }
    // right tree
    R(c, 1016, 286, 20, 260, '#3c2030'); R(c, 950, 336, 78, 10, '#3c2030');
    for (let i = 0; i < 44; i++) {
      const x = 930 + rng() * 170, y = 160 + rng() * 200, s = 8 + rng() * 16;
      if (x > 960 && y > 170 + Math.abs(x - 1020) * 0.3) R(c, x, y, s, s * 0.8, ['#e986a8', '#f4a6c0', '#d96b90', '#ffc2d4'][i % 4]);
    }
  }) });
  // near pillars, bamboo, lantern posts
  layers.push({ factor: 0.46, img: layer((c) => {
    const rng = seeded(14);
    // wooden frame edges
    R(c, 0, 0, 26, 540, '#1c1018'); R(c, LW - 26, 0, 26, 540, '#1c1018'); R(c, 0, 0, LW, 18, '#1c1018');
    R(c, 26, 18, 8, 420, '#3a2530'); R(c, LW - 34, 18, 8, 420, '#3a2530');
    // bamboo clusters
    for (let i = 0; i < 9; i++) {
      const x = 70 + i * 13 + rng() * 8, top = 80 + rng() * 100, w = 6;
      R(c, x, top, w, 480 - top, i % 2 ? '#2f5a3f' : '#3f7250');
      for (let y = top + 30; y < 480; y += 56) R(c, x, y, w, 3, '#1f3f2c');
      if (i % 3 === 0) { R(c, x + 6, top + 50, 26, 4, '#3f7250'); R(c, x + 30, top + 42, 16, 4, '#4d8a60'); }
    }
    for (let i = 0; i < 7; i++) {
      const x = LW - 150 + i * 14 + rng() * 8, top = 70 + rng() * 120;
      R(c, x, top, 6, 480 - top, i % 2 ? '#2f5a3f' : '#3f7250');
      for (let y = top + 34; y < 480; y += 62) R(c, x, y, 6, 3, '#1f3f2c');
    }
  }) });
  return { layers };
}

// ============================================================ NEON CITY
function buildNeon() {
  const layers = [];
  layers.push({ factor: 0.02, img: layer((c) => {
    const rng = seeded(21);
    grad(c, 0, 0, LW, LH, [[0, '#05061a'], [0.4, '#0e0d2e'], [0.75, '#241347'], [1, '#3b1a58']]);
    for (let i = 0; i < 90; i++) { const a = 0.2 + rng() * 0.7; R(c, rng() * LW, rng() * 290, rng() < 0.15 ? 3 : 2, 2, `rgba(210,225,255,${a})`); }
    glow(c, 840, 112, 130, '#cfe0ff', 0.35);
    pxCircle(c, 840, 112, 50, '#e8f0ff'); pxCircle(c, 858, 100, 44, '#0d0c2b'); pxCircle(c, 840, 112, 48, '#e8f0ff'); // crescent-ish
    pxCircle(c, 828, 122, 44, '#0e0d2e'); // moon re-draw overlay to hide part
    pxCircle(c, 852, 102, 46, '#e8f0ff');
    R(c, 806, 110, 54, 46, '#0e0d2e');
  }) });
  layers.push({ factor: 0.1, img: layer((c) => {
    const rng = seeded(22);
    let x = -20;
    while (x < LW) {
      const w = 44 + rng() * 70, h = 110 + rng() * 190;
      R(c, x, 500 - h, w, h + 40, rng() < 0.5 ? '#100d28' : '#151033');
      for (let wy = 500 - h + 12; wy < 470; wy += 16) for (let wx = x + 6; wx < x + w - 8; wx += 12) if (rng() < 0.3) R(c, wx, wy, 5, 7, rng() < 0.7 ? '#5b4ea8' : '#c95aa8');
      x += w + 4 + rng() * 10;
    }
  }) });
  layers.push({ factor: 0.24, img: layer((c) => {
    const rng = seeded(23);
    const bs = [[10, 150, 226, 290, '#17143a'], [140, 250, 190, 270, '#1c1840'], [320, 200, 170, 300, '#13102e'], [480, 140, 230, 380, '#1c1742'], [700, 220, 200, 300, '#151235'], [890, 170, 210, 310, '#1b163d']];
    for (const [x, y, w, h, col] of bs) {
      R(c, x, 530 - h, w, h, col);
      // edge highlight
      R(c, x, 530 - h, 3, h, '#2f2a66');
      // windows
      for (let wy = 530 - h + 14; wy < 508; wy += 18) for (let wx = x + 10; wx < x + w - 12; wx += 16) {
        if (rng() < 0.42) R(c, wx, wy, 8, 10, ['#ffd166', '#4fd1ff', '#ff6b9d', '#a78bfa', '#ffb86b'][Math.floor(rng() * 5)]);
      }
    }
    // rooftop details
    R(c, 224, 274, 4, 40, '#2a265a'); R(c, 510, 116, 5, 34, '#2a265a'); R(c, 760, 248, 16, 16, '#2a265a'); R(c, 764, 230, 3, 20, '#2a265a');
    // signs
    const sign = (x, y, w, h, col, lines) => {
      R(c, x - 4, y - 4, w + 8, h + 8, '#0b0a1c'); R(c, x, y, w, h, '#100d24');
      c.strokeStyle = col; c.lineWidth = 3; c.strokeRect(x + 2, y + 2, w - 4, h - 4);
      c.fillStyle = col; c.font = 'bold 22px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      lines.forEach((ln, i) => c.fillText(ln, x + w / 2, y + h / 2 - (lines.length - 1) * 13 + i * 26));
    };
    sign(52, 164, 112, 52, '#ff5bd0', ['RAMEN']);
    sign(336, 128, 140, 58, '#4fd1ff', ['ARCADE']);
    sign(742, 250, 132, 54, '#ffe066', ['KOMBAT', '24H']);
    sign(900, 140, 118, 52, '#ff6b6b', ['HOTEL']);
    // vertical sign
    R(c, 180, 250, 34, 128, '#0b0a1c'); c.strokeStyle = '#7bf1a8'; c.lineWidth = 3; c.strokeRect(184, 254, 26, 120); c.fillStyle = '#7bf1a8'; c.font = 'bold 20px monospace'; c.textAlign = 'center';
    'NEO'.split('').forEach((ch, i) => c.fillText(ch, 197, 276 + i * 30));
    // antennas
    R(c, 92, 120, 3, 80, '#343070'); R(c, 84, 130, 20, 3, '#343070');
    R(c, 944, 94, 3, 70, '#343070'); R(c, 936, 106, 20, 3, '#343070');
  }) });
  layers.push({ factor: 0.42, img: layer((c) => {
    // near storefronts/street furniture at edges
    R(c, 0, 368, 170, 172, '#0e0c22'); R(c, 0, 360, 180, 14, '#26224e'); R(c, 20, 392, 130, 98, '#171334'); R(c, 30, 404, 110, 52, '#1f5f77');
    for (let i = 0; i < 5; i++) R(c, 36 + i * 21, 408, 10, 42, '#48c9e8');
    R(c, LW - 190, 352, 190, 188, '#0e0c22'); R(c, LW - 204, 342, 204, 14, '#26224e');
    R(c, LW - 166, 380, 140, 100, '#171334'); R(c, LW - 154, 394, 116, 46, '#7a2144');
    for (let i = 0; i < 6; i++) R(c, LW - 148 + i * 19, 400, 10, 34, '#ffcf5c');
    // lamps
    for (const x of [246, 838]) { R(c, x, 250, 7, 280, '#1a1838'); R(c, x - 26, 246, 60, 7, '#2c2a58'); R(c, x - 30, 238, 26, 16, '#3a3a6e'); R(c, x - 24, 252, 14, 5, '#bff3ff'); }
    R(c, 0, 470, LW, 6, '#24214a');
  }) });
  return { layers };
}

// ============================================================ TEMPLE
function buildTemple() {
  const layers = [];
  layers.push({ factor: 0.02, img: layer((c) => {
    const rng = seeded(31);
    grad(c, 0, 0, LW, LH, [[0, '#071822'], [0.35, '#123540'], [0.68, '#2c615c'], [0.9, '#82a77e'], [1, '#d8c98a']]);
    for (let i = 0; i < 36; i++) R(c, rng() * LW, rng() * 150, 2, 2, `rgba(220,245,240,${0.2 + rng() * 0.5})`);
    glow(c, 560, 210, 190, '#ffe6a3', 0.38);
    pxCircle(c, 560, 208, 72, '#ffe6a3');
    pxCircle(c, 560, 208, 60, '#fff1c2');
    // cloud bands
    for (let i = 0; i < 6; i++) R(c, 280 + rng() * 560, 250 + i * 16, 120 + rng() * 220, 6, 'rgba(210,240,220,0.2)');
  }) });
  layers.push({ factor: 0.1, img: layer((c) => {
    const rng = seeded(32);
    // stepped pyramid temple
    for (let i = 0; i < 7; i++) {
      const w = 440 - i * 54, x = CX - w / 2, y = 476 - i * 34, h = 36;
      R(c, x, y - h, w, h, i % 2 ? '#18383a' : '#1d4241');
      R(c, x, y - h, w, 5, '#3e6a5e'); R(c, x, y - h, 6, h, '#0f2629'); R(c, x + w - 6, y - h, 6, h, '#0f2629');
      for (let k = 0; k < 9; k++) R(c, x + 18 + k * (w - 36) / 8, y - h + 8, 3, h - 12, '#122d30');
    }
    R(c, CX - 44, 212, 88, 62, '#234c49'); R(c, CX - 52, 204, 104, 14, '#3e6a5e'); R(c, CX - 32, 192, 64, 14, '#2b5854'); R(c, CX - 26, 224, 20, 32, '#0e2225'); R(c, CX + 6, 224, 20, 32, '#0e2225');
    R(c, CX - 6, 168, 12, 26, '#d8b25c'); pxCircle(c, CX, 162, 10, '#ffe28a');
    // serpent gate heads
    for (const sx of [250, 870]) {
      const dir = sx < CX ? 1 : -1;
      R(c, sx - 58, 384, 116, 110, '#173536'); R(c, sx - 50, 360, 100, 40, '#1e4341'); R(c, sx - 62, 344, 124, 22, '#2f5e56');
      R(c, sx - 36, 346, 16, 8, '#d9963a'); R(c, sx + 20, 346, 16, 8, '#d9963a');
      R(c, sx - 28, 404, 60, 12, '#0d2224'); R(c, sx - 26, 416, 6, 18, '#dfd3a5'); R(c, sx + 16, 416, 6, 18, '#dfd3a5');
      R(c, sx + dir * 6, 430, 26, 8, '#2f5e56'); R(c, sx - 46, 462, 92, 10, '#0c1f21');
      for (let k = 0; k < 5; k++) R(c, sx - 40 + k * 18, 474, 8, 26, '#173536');
    }
  }) });
  layers.push({ factor: 0.26, img: layer((c) => {
    const rng = seeded(33);
    // jungle foliage mass
    for (let i = 0; i < 130; i++) {
      const x = rng() * LW, y = 290 + rng() * 210, s = 14 + rng() * 26;
      const left = x < 320 || x > 800;
      if (left || rng() < 0.2) R(c, x, y, s, s * 0.7, ['#12332f', '#1a443c', '#0d2727', '#255448'][i % 4]);
    }
    // pillars
    for (const px of [120, 355, 765, 1000]) {
      R(c, px - 24, 220, 48, 310, '#294a44'); R(c, px - 24, 220, 10, 310, '#3c6659'); R(c, px - 30, 212, 60, 18, '#426d5f'); R(c, px - 30, 500, 66, 24, '#1c3733');
      for (let k = 0; k < 4; k++) R(c, px - 14, 250 + k * 58, 28, 4, '#1a3532');
      // vines
      for (let v = 0; v < 3; v++) { let vx = px - 16 + v * 14, vy = 232; while (vy < 460) { const len = 14 + rng() * 26; R(c, vx, vy, 3, len, '#3b7a55'); R(c, vx - 3, vy + len, 9, 4, '#4f9465'); vy += len + 6 + rng() * 12; vx += (rng() - 0.5) * 8; } }
      // torch
      R(c, px - 6, 322, 12, 26, '#2a2118'); R(c, px - 12, 316, 24, 10, '#4c3a22');
    }
    // hanging vines from top
    for (let i = 0; i < 24; i++) { const x = 60 + rng() * (LW - 120), len = 30 + rng() * 110; R(c, x, 0, 4, len, i % 2 ? '#1e4a3c' : '#2b614b'); R(c, x - 4, len - 4, 12, 7, '#377a58'); }
  }) });
  layers.push({ factor: 0.44, img: layer((c) => {
    const rng = seeded(34);
    for (let i = 0; i < 32; i++) {
      const side = rng() < 0.5 ? 0 : 1, x = side ? LW - 20 - rng() * 180 : rng() * 180, y = 430 + rng() * 100, s = 16 + rng() * 26;
      R(c, x, y, s, s * 0.66, ['#0b211f', '#123128', '#0a1b1b'][i % 3]);
      if (i % 3 === 0) { R(c, x + 8, y - 4, 5, 12, '#173d2f'); R(c, x + 20, y - 2, 4, 10, '#1b4c3a'); }
    }
    R(c, 0, 512, LW, 28, '#0c1f1f');
  }) });
  return { layers };
}

// ============================================================ ROOFTOP
function buildRooftop() {
  const layers = [];
  layers.push({ factor: 0.02, img: layer((c) => {
    const rng = seeded(41);
    grad(c, 0, 0, LW, LH, [[0, '#1c2860'], [0.3, '#4c3d7e'], [0.6, '#c45f78'], [0.82, '#f69569'], [1, '#ffd27d']]);
    for (let i = 0; i < 26; i++) R(c, rng() * LW, rng() * 120, 2, 2, `rgba(255,255,255,${0.15 + rng() * 0.3})`);
    glow(c, 730, 330, 240, '#ffdf9e', 0.5);
    pxCircle(c, 730, 332, 84, '#ffe6ac');
    // cloud layers
    for (let k = 0; k < 5; k++) {
      const y = 150 + k * 46, col = ['rgba(255,190,170,0.16)', 'rgba(255,205,180,0.22)', 'rgba(255,170,160,0.28)', 'rgba(255,220,190,0.3)', 'rgba(255,190,160,0.35)'][k];
      for (let i = 0; i < 5; i++) { const x = rng() * LW, w = 100 + rng() * 240; R(c, x, y, w, 12, col); R(c, x + 26, y - 8, w * 0.55, 8, col); R(c, x + 70, y + 12, w * 0.4, 8, col); }
    }
    // birds
    c.strokeStyle = 'rgba(40,25,60,0.6)'; c.lineWidth = 2;
    for (let i = 0; i < 7; i++) { const x = 250 + rng() * 500, y = 100 + rng() * 150, s = 5 + rng() * 4; c.beginPath(); c.moveTo(x - s, y - s * 0.4); c.lineTo(x, y); c.lineTo(x + s, y - s * 0.5); c.stroke(); }
  }) });
  layers.push({ factor: 0.09, img: layer((c) => {
    const rng = seeded(42);
    let x = -30;
    while (x < LW) { const w = 40 + rng() * 90, h = 40 + rng() * 130; R(c, x, 510 - h, w, h, '#3c2f6a'); for (let k = 0; k < 6; k++) if (rng() < 0.5) R(c, x + 6 + rng() * (w - 12), 510 - h + 8 + rng() * (h - 16), 4, 5, '#ffd58a'); x += w + 2; }
    R(c, 0, 500, LW, 40, '#33275c');
  }) });
  layers.push({ factor: 0.22, img: layer((c) => {
    const rng = seeded(43);
    const bs = [[20, 230, 210, '#2a2150'], [200, 300, 170, '#241c48'], [380, 190, 150, '#2e2556'], [540, 260, 200, '#221a45'], [730, 160, 150, '#2a2150'], [920, 280, 200, '#241c48']];
    for (const [x, w, h, col] of bs) {
      R(c, x, 530 - h, w, h, col); R(c, x, 530 - h, w, 4, '#5a4b98');
      for (let wy = 530 - h + 14; wy < 512; wy += 15) for (let wx = x + 8; wx < x + w - 10; wx += 12) if (rng() < 0.34) R(c, wx, wy, 5, 6, rng() < 0.6 ? '#ffcf7a' : '#ff8fa8');
    }
    R(c, 600, 176, 4, 50, '#3b316e'); R(c, 590, 190, 24, 3, '#3b316e');
  }) });
  layers.push({ factor: 0.4, img: layer((c) => {
    // billboard left
    R(c, 64, 300, 10, 210, '#1b1736'); R(c, 250, 300, 10, 210, '#1b1736'); R(c, 80, 320, 164, 8, '#2c2656');
    R(c, 56, 168, 212, 140, '#141129'); R(c, 62, 174, 200, 128, '#1d1738');
    c.fillStyle = '#ffd166'; c.font = 'bold 30px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('PIXEL', 162, 208); c.fillStyle = '#ff6b9d'; c.fillText('KOMBAT', 162, 242); c.fillStyle = '#4fd1ff'; c.font = 'bold 18px monospace'; c.fillText('★ ARCADE ★', 162, 276);
    R(c, 62, 268, 200, 3, '#ff6b9d'); R(c, 62, 174, 200, 3, '#4fd1ff');
    // water tower right
    R(c, 892, 286, 12, 224, '#1c1838'); R(c, 1012, 286, 12, 224, '#1c1838'); R(c, 904, 430, 108, 8, '#1c1838'); R(c, 892, 320, 12, 8, '#312a5e'); R(c, 1012, 320, 12, 8, '#312a5e');
    R(c, 868, 206, 156, 92, '#241e48'); R(c, 868, 206, 156, 10, '#3a316c'); R(c, 868, 262, 156, 6, '#191536'); R(c, 868, 292, 156, 8, '#191536');
    c.fillStyle = '#1a1538'; c.beginPath(); c.moveTo(856, 208); c.lineTo(946, 154); c.lineTo(1036, 208); c.closePath(); c.fill(); R(c, 940, 140, 10, 18, '#1a1538');
    // AC / vents / antennas
    R(c, 330, 382, 90, 70, '#2a2a4c'); R(c, 336, 390, 78, 20, '#191a36'); for (let i = 0; i < 5; i++) R(c, 342 + i * 14, 396, 8, 8, '#4b4d7e'); R(c, 330, 440, 90, 8, '#1a1b38');
    R(c, 700, 408, 70, 46, '#2a2a4c'); R(c, 706, 414, 58, 14, '#191a36'); R(c, 760, 386, 6, 70, '#3a3b62');
    R(c, 356, 250, 5, 120, '#25234a'); R(c, 342, 264, 34, 4, '#25234a'); R(c, 346, 278, 26, 4, '#25234a'); R(c, 364, 286, 10, 8, '#ff5a5a');
    R(c, 1190, 300, 1, 1, '#000');
    // rear roof ledge
    R(c, 0, 462, LW, 78, '#1b1a34'); R(c, 0, 462, LW, 6, '#37345e');
  }) });
  return { layers };
}

// ============================================================ FOREST
function buildForest() {
  const layers = [];
  layers.push({ factor: 0.02, img: layer((c) => {
    const rng = seeded(51);
    grad(c, 0, 0, LW, LH, [[0, '#040a18'], [0.4, '#0b2036'], [0.75, '#153c4c'], [1, '#2c6460']]);
    for (let i = 0; i < 110; i++) R(c, rng() * LW, rng() * 300, rng() < 0.12 ? 3 : 2, 2, `rgba(210,240,255,${0.2 + rng() * 0.65})`);
    glow(c, 565, 138, 180, '#cfe9ff', 0.35);
    pxCircle(c, 565, 138, 72, '#e9f4ff'); pxCircle(c, 565, 138, 62, '#f8fcff');
    for (let i = 0; i < 6; i++) { const x = 500 + rng() * 120, y = 100 + rng() * 70; pxCircle(c, x, y, 5 + rng() * 7, 'rgba(190,214,235,0.5)'); }
    // wisps of clouds
    for (let i = 0; i < 7; i++) R(c, rng() * LW, 180 + rng() * 140, 100 + rng() * 180, 7, 'rgba(190,230,240,0.12)');
  }) });
  layers.push({ factor: 0.1, img: layer((c) => {
    const rng = seeded(52);
    for (let k = 0; k < 3; k++) {
      const col = ['#0a1e2d', '#0c2732', '#0f3138'][k], base = 512 + k * 10;
      for (let i = 0; i < 22; i++) {
        const x = (i / 21) * LW + (rng() - 0.5) * 30, h = 110 + rng() * 110 - k * 10, w = 28 + rng() * 24;
        R(c, x - 3, base - h, 6, h, col);
        for (let t = 0; t < 5; t++) { const ty = base - h + t * h * 0.15, tw = w * (0.35 + t * 0.22); R(c, x - tw / 2, ty, tw, h * 0.14, col); }
      }
      R(c, 0, base - 12, LW, 40, col);
    }
    // mist band
    R(c, 0, 390, LW, 44, 'rgba(170,220,220,0.10)'); R(c, 0, 420, LW, 26, 'rgba(200,240,235,0.12)');
  }) });
  layers.push({ factor: 0.26, img: layer((c) => {
    const rng = seeded(53);
    for (let i = 0; i < 10; i++) {
      const x = rng() * LW, h = 240 + rng() * 150, w = 70 + rng() * 50, base = 500;
      R(c, x - 8, base - h, 16, h, '#0a1f22'); R(c, x - 4, base - h, 5, h, '#143131');
      for (let t = 0; t < 6; t++) { const ty = base - h + t * h * 0.13, tw = w * (0.3 + t * 0.2); R(c, x - tw / 2, ty, tw, h * 0.12, ['#0c2728', '#103130', '#0c2728'][t % 3]); if (t === 2 && i % 2 === 0) R(c, x + 12, ty + 8, 5, 5, '#ffe6a0'); }
    }
    // fireflies resting
    for (let i = 0; i < 26; i++) { const x = rng() * LW, y = 280 + rng() * 200; glow(c, x, y, 16, '#d8ff9a', 0.4); R(c, x - 1, y - 1, 3, 3, '#f2ffca'); }
  }) });
  layers.push({ factor: 0.45, img: layer((c) => {
    const rng = seeded(54);
    // giant trees framing
    for (const side of [0, 1]) {
      const x = side ? LW - 96 : 40, w = 86;
      R(c, x, 0, w, 540, '#081a1d'); R(c, x + (side ? 52 : 8), 0, 22, 540, '#112b2b');
      for (let i = 0; i < 7; i++) R(c, x - 14 + i * 3, 310 + i * 26, w + 30 - i * 4, 9, '#081a1d');
      // canopy
      for (let i = 0; i < 42; i++) { const lx = (side ? LW - 250 : 10) + rng() * 250, ly = rng() * 150, s = 22 + rng() * 34; if ((side && lx > LW - 300) || (!side && lx < 300)) R(c, lx, ly, s, s * 0.7, ['#07191b', '#0c2726', '#0a2020'][i % 3]); }
    }
    // stone lanterns
    for (const lx of [238, 858]) {
      R(c, lx - 26, 492, 52, 22, '#142a2a'); R(c, lx - 9, 436, 18, 58, '#1a3534'); R(c, lx - 22, 410, 44, 12, '#244542');
      R(c, lx - 16, 388, 32, 24, '#162d2c'); R(c, lx - 8, 393, 16, 14, '#ffd27a'); R(c, lx - 26, 374, 52, 14, '#244542'); R(c, lx - 6, 360, 12, 14, '#1a3534');
      glow(c, lx, 398, 70, '#ffc76b', 0.5);
    }
    // ferns / mushrooms
    for (let i = 0; i < 24; i++) { const x = rng() * LW, y = 470 + rng() * 40; if (x > 180 && x < 940) continue; R(c, x, y, 18, 6, '#0d2a26'); R(c, x + 4, y - 8, 4, 10, '#0d2a26'); if (i % 4 === 0) R(c, x + 8, y - 6, 8, 5, '#5cf2b4'); }
  }) });
  return { layers };
}

// ============================================================ UNDERGROUND
function buildUnderground() {
  const layers = [];
  layers.push({ factor: 0.02, img: layer((c) => {
    const rng = seeded(61);
    grad(c, 0, 0, LW, LH, [[0, '#120c12'], [0.5, '#1e1218'], [1, '#2a1a1c']]);
    // brick wall
    for (let y = 20; y < 530; y += 26) {
      const off = ((y / 26) | 0) % 2 ? 24 : 0;
      for (let x = -off; x < LW; x += 56) {
        const col = ['#20141a', '#27181d', '#1c1116', '#2d1a1d'][Math.floor(rng() * 4)];
        R(c, x + 1, y + 1, 54, 24, col); R(c, x + 1, y + 1, 54, 2, 'rgba(255,150,100,0.06)');
      }
    }
    // pipes
    R(c, 0, 74, LW, 16, '#3a2a2a'); R(c, 0, 80, LW, 4, '#5c403a'); for (let x = 80; x < LW; x += 190) R(c, x, 70, 12, 24, '#4c3632');
    R(c, 170, 0, 14, 76, '#3a2a2a'); R(c, 920, 90, 14, 440, '#332424'); R(c, 0, 130, LW, 8, '#2b1c1e');
    // warm spotlights
    glow(c, 320, 160, 340, '#ff8a3d', 0.16); glow(c, 800, 180, 360, '#ff7a3d', 0.14);
  }) });
  layers.push({ factor: 0.1, img: layer((c) => {
    const rng = seeded(62);
    // dark crowd behind cage
    for (let i = 0; i < 40; i++) {
      const x = 20 + i * 27 + rng() * 12, y = 430 + rng() * 34, w = 24 + rng() * 14, h = 46 + rng() * 40;
      const col = ['#0d090e', '#130c12', '#170e14'][i % 3];
      R(c, x, 520 - h, w, h, col); pxCircle(c, x + w / 2, 520 - h - 8, 9, col);
      if (i % 4 === 0) { R(c, x + w / 2 + 8, 520 - h - 22, 5, 28, col); }
    }
  }) });
  // chain-link fence & pillars
  layers.push({ factor: 0.25, img: layer((c) => {
    // mesh over crowd area
    c.strokeStyle = 'rgba(150,140,150,0.22)'; c.lineWidth = 2;
    for (let x = -40; x < LW + 40; x += 34) { c.beginPath(); c.moveTo(x, 300); c.lineTo(x + 70, 540); c.stroke(); c.beginPath(); c.moveTo(x + 70, 300); c.lineTo(x, 540); c.stroke(); }
    R(c, 0, 292, LW, 10, '#3a3238'); R(c, 0, 286, LW, 4, '#5a4e56');
    // brick pillars
    for (const px of [90, 1010]) {
      R(c, px - 36, 150, 72, 390, '#2f1e22'); R(c, px - 36, 150, 12, 390, '#452c2c'); R(c, px - 42, 142, 84, 16, '#4a3330');
      for (let y = 178; y < 520; y += 30) R(c, px - 34, y, 68, 3, '#1c1115');
    }
    // hanging lamps
    for (const lx of [300, 560, 820]) {
      R(c, lx - 2, 0, 4, 128, '#141014'); R(c, lx - 34, 126, 68, 22, '#2b2226'); R(c, lx - 24, 148, 48, 12, '#44383a'); R(c, lx - 20, 160, 40, 8, '#ffe0a3');
      glow(c, lx, 178, 130, '#ffbe6b', 0.3);
    }
    // graffiti
    c.save(); c.translate(430, 380); c.rotate(-0.06); c.fillStyle = '#e04b5a'; c.font = 'bold 74px monospace'; c.textAlign = 'center'; c.fillText('THE PIT', 0, 0); c.strokeStyle = '#ffd166'; c.lineWidth = 2; c.strokeText('THE PIT', 0, 0); c.restore();
    c.save(); c.translate(740, 322); c.fillStyle = '#4fd1ff'; c.font = 'bold 26px monospace'; c.fillText('NO MERCY', 0, 0); c.restore();
    c.save(); c.translate(196, 420); c.fillStyle = '#7bf1a8'; c.font = 'bold 28px monospace'; c.fillText('KO!', 0, 0); c.restore();
    // chains
    for (let i = 0; i < 3; i++) { const x = 90 + i * 14, y = 0; for (let yy = 0; yy < 90 + i * 30; yy += 10) R(c, x + (yy % 20 ? 1 : 0), yy, 5, 8, '#4b4248'); }
  }) });
  layers.push({ factor: 0.42, img: layer((c) => {
    // barrels / crates / speakers edges
    R(c, 0, 400, 120, 140, '#221a20'); R(c, 8, 388, 104, 14, '#3a2c30');
    R(c, 0, 430, 140, 8, '#3d2c2a');
    R(c, LW - 150, 392, 150, 148, '#221a20'); R(c, LW - 160, 380, 160, 14, '#3a2c30');
    // speaker stack
    R(c, LW - 128, 330, 86, 70, '#151014'); R(c, LW - 120, 338, 70, 24, '#2b2228'); pxCircle(c, LW - 85, 326, 12, '#241c20');
    // foreground mesh corners
    c.strokeStyle = 'rgba(170,160,170,0.16)'; c.lineWidth = 3;
    for (let x = -30; x < 150; x += 33) { c.beginPath(); c.moveTo(x, 250); c.lineTo(x + 60, 540); c.stroke(); c.beginPath(); c.moveTo(x + 60, 250); c.lineTo(x, 540); c.stroke(); }
    for (let x = LW - 140; x < LW + 30; x += 33) { c.beginPath(); c.moveTo(x, 250); c.lineTo(x + 60, 540); c.stroke(); c.beginPath(); c.moveTo(x + 60, 250); c.lineTo(x, 540); c.stroke(); }
  }) });
  return { layers };
}

// ============================================================ VOLCANO
function buildVolcano() {
  const layers = [];
  layers.push({ factor: 0.02, img: layer((c) => {
    const rng = seeded(71);
    grad(c, 0, 0, LW, LH, [[0, '#120814'], [0.28, '#38101c'], [0.58, '#8a231c'], [0.84, '#d95b26'], [1, '#ffb347']]);
    glow(c, 580, 390, 260, '#ff8a3d', 0.42);
    for (let i = 0; i < 12; i++) {
      const x = rng() * LW, y = 70 + rng() * 190, w = 90 + rng() * 180;
      R(c, x, y, w, 10, 'rgba(30,12,18,0.45)');
      R(c, x + 22, y + 6, w * 0.65, 4, 'rgba(255,140,60,0.2)');
    }
  }) });
  layers.push({ factor: 0.1, img: layer((c) => {
    const rng = seeded(72);
    c.fillStyle = '#2a0e16';
    c.beginPath(); c.moveTo(-20, 540);
    for (let x = -20; x <= LW + 40; x += 65) {
      const peak = x > 360 && x < 760 ? 150 : 280;
      c.lineTo(x, peak + rng() * 90);
    }
    c.lineTo(LW + 40, 540); c.closePath(); c.fill();
    c.fillStyle = '#ff6d24';
    c.beginPath(); c.moveTo(490, 240); c.lineTo(620, 240); c.lineTo(575, 470); c.lineTo(525, 470); c.closePath(); c.fill();
    glow(c, 555, 250, 140, '#ff9a3d', 0.45);
    c.fillStyle = '#ffe066';
    c.fillRect(542, 242, 24, 220);
  }) });
  layers.push({ factor: 0.28, img: layer((c) => {
    const rng = seeded(73);
    c.fillStyle = '#1b0d14';
    c.beginPath(); c.moveTo(0, 540);
    for (let x = 0; x <= LW; x += 50) c.lineTo(x, 380 + rng() * 54);
    c.lineTo(LW, 540); c.closePath(); c.fill();
    for (const px of [150, 340, 780, 960]) {
      const h = 150 + rng() * 110;
      R(c, px, 460 - h, 42, h, '#221319');
      R(c, px + 4, 460 - h, 8, h, '#402226');
      R(c, px + 28, 460 - h + 24, 4, h - 24, '#ff6d24');
      glow(c, px + 30, 460 - h + 60, 40, '#ff7a2f', 0.25);
    }
    grad(c, 0, 434, LW, 30, [[0, '#ff4d1a'], [0.5, '#ffb703'], [1, '#b82818']]);
  }) });
  layers.push({ factor: 0.46, img: layer((c) => {
    R(c, 0, 340, 62, 200, '#12080d');
    R(c, LW - 68, 326, 68, 214, '#12080d');
    R(c, 60, 408, 42, 132, '#1f1014');
    R(c, LW - 110, 402, 46, 138, '#1f1014');
  }) });
  return { layers };
}

// ============================================================ GLACIER
function buildGlacier() {
  const layers = [];
  layers.push({ factor: 0.02, img: layer((c) => {
    const rng = seeded(81);
    grad(c, 0, 0, LW, LH, [[0, '#071326'], [0.32, '#0f2847'], [0.65, '#1d4d73'], [1, '#68a6c8']]);
    for (let i = 0; i < 65; i++) R(c, rng() * LW, rng() * 190, 2, 2, `rgba(235,250,255,${0.3 + rng() * 0.65})`);
    glow(c, 780, 120, 110, '#c2f0ff', 0.4);
    pxCircle(c, 780, 120, 40, '#eefaff');
    for (let k = 0; k < 3; k++) {
      c.save();
      c.globalAlpha = 0.22;
      c.fillStyle = ['#48f5c7', '#4fd1ff', '#9f86ff'][k];
      for (let x = 0; x < LW; x += 18) {
        const y = 100 + k * 24 + Math.sin(x * 0.008 + k * 1.6) * 28;
        c.fillRect(x, y, 18, 42 + Math.sin(x * 0.02 + k) * 14);
      }
      c.restore();
    }
  }) });
  layers.push({ factor: 0.1, img: layer((c) => {
    const rng = seeded(82);
    for (let k = 0; k < 2; k++) {
      c.fillStyle = k === 0 ? '#274d6e' : '#1b3854';
      c.beginPath(); c.moveTo(-20, 540);
      let x = -20;
      while (x < LW + 40) {
        const w = 90 + rng() * 110;
        const py = 180 + k * 70 + rng() * 90;
        c.lineTo(x + w * 0.5, py);
        c.lineTo(x + w, 390 + k * 20);
        x += w;
      }
      c.lineTo(LW + 40, 540); c.closePath(); c.fill();
    }
  }) });
  layers.push({ factor: 0.28, img: layer((c) => {
    const rng = seeded(83);
    R(c, 420, 260, 42, 220, '#3a6e94'); R(c, 658, 260, 42, 220, '#3a6e94');
    R(c, 398, 240, 324, 34, '#5e9ec7'); R(c, 412, 222, 296, 20, '#9ae6ff');
    glow(c, 560, 350, 120, '#7fe9ff', 0.35);
    for (const px of [120, 240, 860, 990]) {
      const h = 110 + rng() * 90;
      c.fillStyle = '#5da9d6';
      c.beginPath(); c.moveTo(px - 22, 470); c.lineTo(px, 470 - h); c.lineTo(px + 24, 470); c.closePath(); c.fill();
      c.fillStyle = '#b9f0ff';
      c.beginPath(); c.moveTo(px - 10, 470); c.lineTo(px, 470 - h); c.lineTo(px + 4, 470); c.closePath(); c.fill();
    }
  }) });
  layers.push({ factor: 0.45, img: layer((c) => {
    R(c, 0, 240, 44, 300, '#16324a'); R(c, 44, 260, 8, 280, '#7fe9ff');
    R(c, LW - 48, 240, 48, 300, '#16324a'); R(c, LW - 56, 260, 8, 280, '#7fe9ff');
  }) });
  return { layers };
}

const BUILDERS = { dojo: buildDojo, neon: buildNeon, temple: buildTemple, rooftop: buildRooftop, forest: buildForest, underground: buildUnderground, volcano: buildVolcano, glacier: buildGlacier };

// ============================================================ RENDERER
export class StageRenderer {
  constructor(id) {
    this.def = getStageDef(id);
    this.layers = BUILDERS[this.def.id]().layers;
    this.rng = seeded(this.def.seed);
    this.time = 0;
    this._floorCanvas = null;
    this._vignette = null;
    this._buildAmbient();
    this._buildFloorCache();
  }

  _buildAmbient() {
    const r = this.rng;
    this.ambient = [];
    for (let i = 0; i < 96; i++) {
      this.ambient.push({ x: r() * (VIEW_W + 160) - 80, y: r() * VIEW_H, s: 0.3 + r() * 0.8, ph: r() * 6.28, sp: 0.4 + r() * 1.2, size: 1 + r() * 3 });
    }
  }

  renderBackground(ctx, cam, dt, quality) {
    this.time += dt;
    const t = this.time;
    const id = this.def.id;
    const low = quality === 'low';
    // base sky fill
    ctx.fillStyle = '#080711'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const shakeX = cam.shakeX || 0, shakeY = cam.shakeY || 0;
    for (let i = 0; i < this.layers.length; i++) {
      const L = this.layers[i];
      if (low && L.factor > 0.35 && i >= this.layers.length - 1) { /* still draw nearest layer for composition */ }
      const dx = Math.round(-80 - (cam.x - 800) * L.factor * 0.55 + shakeX * 0.22 * (0.3 + L.factor));
      const dy = Math.round(shakeY * 0.18 * (0.3 + L.factor));
      ctx.drawImage(L.img, dx, dy);
    }
    ctx.save();
    switch (id) {
      case 'dojo': this._dojoFx(ctx, t, low, cam); break;
      case 'neon': this._neonFx(ctx, t, low, cam); break;
      case 'temple': this._templeFx(ctx, t, low, cam); break;
      case 'rooftop': this._rooftopFx(ctx, t, low, cam); break;
      case 'forest': this._forestFx(ctx, t, low, cam); break;
      case 'underground': this._undergroundFx(ctx, t, low, cam); break;
      case 'volcano': this._volcanoFx(ctx, t, low); break;
      case 'glacier': this._glacierFx(ctx, t, low); break;
    }
    ctx.restore();
  }

  _dojoFx(ctx, t, low) {
    const A = this.ambient;
    // swaying lanterns hanging from roof
    for (const [lx, ph, col] of [[210, 0, '#ff6b4a'], [910, 1.7, '#ffb347'], [480, 3.1, '#ff6b4a'], [650, 4.6, '#ffb347']]) {
      const sw = Math.sin(t * 1.2 + ph) * 8;
      ctx.strokeStyle = '#1e1320'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lx, 18); ctx.lineTo(lx + sw, 72); ctx.stroke();
      const x = lx + sw;
      ctx.fillStyle = '#2a1620'; ctx.fillRect(x - 13, 72, 26, 6); ctx.fillRect(x - 13, 106, 26, 6);
      ctx.fillStyle = col; ctx.fillRect(x - 10, 78, 20, 28); ctx.fillStyle = '#ffe1a1'; ctx.globalAlpha = 0.5 + 0.25 * Math.sin(t * 5 + ph); ctx.fillRect(x - 5, 82, 10, 20); ctx.globalAlpha = 1;
      ctx.fillStyle = '#2a1620'; ctx.fillRect(x - 21, 74, 6, 28); ctx.fillRect(x + 15, 74, 6, 28);
      ctx.fillStyle = '#ffcf7a'; ctx.fillRect(x - 2, 110, 4, 12);
      if (!low) { glow(ctx, x, 92, 58 + Math.sin(t * 4 + ph) * 5, '#ffb347', 0.22); }
    }
    // falling cherry petals
    const n = low ? 18 : 34;
    for (let i = 0; i < n; i++) {
      const p = A[i];
      const y = (p.y + t * (36 + p.s * 52)) % (VIEW_H + 40) - 20;
      const x = ((p.x + t * (26 + p.s * 40) + Math.sin(t * 2 + p.ph) * 34) % (VIEW_W + 80) + VIEW_W + 80) % (VIEW_W + 80) - 40;
      ctx.fillStyle = i % 3 === 0 ? '#ffd0de' : (i % 3 === 1 ? '#f490b0' : '#ffb3c8');
      const wv = Math.sin(t * 5 + p.ph);
      ctx.fillRect(Math.round(x), Math.round(y), 3 + Math.round(p.size * 0.6), 2 + Math.abs(wv) * 1.5);
      if (i % 5 === 0) ctx.fillRect(Math.round(x) + 3, Math.round(y) + 1, 2, 2);
    }
  }

  _neonFx(ctx, t, low) {
    const A = this.ambient;
    // rain
    const n = low ? 36 : 84;
    ctx.strokeStyle = 'rgba(170,200,255,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = A[i];
      const y = (p.y + t * (520 + p.s * 280)) % (VIEW_H + 60) - 30;
      const x = ((p.x - t * 120 * p.s) % (VIEW_W + 100) + VIEW_W + 100) % (VIEW_W + 100) - 50;
      ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 18 + p.s * 8);
    }
    ctx.stroke();
    // neon flicker bars
    const flick = 0.55 + 0.45 * Math.sin(t * 3.4);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,91,208,${0.06 + 0.05 * flick})`; ctx.fillRect(20, 150, 560, 80);
    ctx.fillStyle = `rgba(79,209,255,${0.06 + 0.05 * (1 - flick)})`; ctx.fillRect(520, 130, 500, 70);
    ctx.fillStyle = `rgba(255,224,102,${0.05 + 0.04 * Math.abs(Math.sin(t * 2.1))})`; ctx.fillRect(260, 400, 160, 60);
    // puddle glints on the street edge
    for (let i = 0; i < 8; i++) {
      const x = 80 + i * 112 + Math.sin(t * 0.7 + i) * 18, w = 26 + (i % 3) * 14;
      ctx.fillStyle = i % 2 ? 'rgba(79,209,255,0.16)' : 'rgba(255,91,208,0.16)'; ctx.fillRect(x, 446 + (i % 2) * 4, w, 3);
    }
    ctx.globalCompositeOperation = 'source-over';
    // occasional lightning
    const lt = t % 9.5;
    if (lt < 0.12) { ctx.fillStyle = `rgba(190,220,255,${0.22 * (1 - lt / 0.12)})`; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
  }

  _templeFx(ctx, t, low, cam) {
    const A = this.ambient;
    // torches on the pillars (parallax positions roughly computed)
    const shift = -(cam.x - 800) * 0.26 * 0.55;
    for (const [px, ph] of [[120, 0], [355, 1.3], [765, 2.6], [1000, 3.9]]) {
      const sx = 480 + (px - CX) + shift, sy = 312;
      const fl = Math.sin(t * 11 + ph) * 0.5 + 0.5;
      glow(ctx, sx, sy, 84 + fl * 14, '#ff9a3d', 0.32);
      ctx.fillStyle = '#ff7a2f'; ctx.fillRect(sx - 5 - fl * 2, sy - 20 - fl * 8, 10 + fl * 4, 20 + fl * 8);
      ctx.fillStyle = '#ffd166'; ctx.fillRect(sx - 3, sy - 10 - fl * 6, 6, 14 + fl * 6);
      if (!low) { ctx.fillStyle = '#fff3b0'; ctx.fillRect(sx - 1, sy - 6 - fl * 3, 2, 7); }
    }
    // floating embers / spores
    const n = low ? 16 : 34;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const p = A[i];
      const y = ((p.y - t * (12 + p.s * 26)) % (VIEW_H + 20) + VIEW_H + 20) % (VIEW_H + 20) - 10;
      const x = (p.x + Math.sin(t * 0.8 + p.ph) * 26 + VIEW_W) % VIEW_W;
      ctx.globalAlpha = 0.35 + 0.45 * Math.sin(t * 3 + p.ph) ** 2;
      ctx.fillStyle = i % 3 === 0 ? '#ffe9a8' : '#ffb24a'; ctx.fillRect(Math.round(x), Math.round(y), 2 + (i % 3), 2 + (i % 3));
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // drifting mist
    const m = (t * 16) % (VIEW_W + 300) - 300;
    ctx.fillStyle = 'rgba(190,230,215,0.07)'; ctx.fillRect(m, 392, 520, 22); ctx.fillRect(m + 460, 412, 620, 18); ctx.fillRect(m - 300, 430, 420, 16);
  }

  _rooftopFx(ctx, t, low, cam) {
    const A = this.ambient;
    // drifting cloud highlights
    const drift = (t * 8) % (VIEW_W + 400) - 200;
    ctx.fillStyle = 'rgba(255,214,190,0.10)';
    for (let i = 0; i < 4; i++) { const x = (drift + i * 310) % (VIEW_W + 400) - 150; ctx.fillRect(x, 250 + i * 28, 210, 10); ctx.fillRect(x + 50, 240 + i * 28, 120, 8); }
    // birds
    ctx.strokeStyle = 'rgba(40,25,60,0.65)'; ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const p = A[i]; const x = (p.x + t * (18 + p.s * 14)) % (VIEW_W + 60) - 30, y = 90 + p.ph * 22 + Math.sin(t * 1.6 + p.ph) * 8, s = 5 + p.s * 3;
      const flap = Math.sin(t * 7 + p.ph) * s * 0.5;
      ctx.beginPath(); ctx.moveTo(x - s, y - flap); ctx.lineTo(x, y); ctx.lineTo(x + s, y - flap - 1); ctx.stroke();
    }
    // blinking antenna light (around x=356+shift)
    const shift = -(cam.x - 800) * 0.4 * 0.55;
    const ax = 480 + (364 - CX) + shift, ay = 292;
    const bl = (Math.sin(t * 4.2) > 0.25) ? 1 : 0.15;
    ctx.globalAlpha = bl; glow(ctx, ax, ay, 28, '#ff5a5a', 0.8); ctx.fillStyle = '#ff8a8a'; ctx.fillRect(ax - 3, ay - 3, 6, 6); ctx.globalAlpha = 1;
    // wind lines
    if (!low) {
      ctx.strokeStyle = 'rgba(255,235,210,0.16)'; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) { const x = ((t * (160 + i * 30) + i * 190) % (VIEW_W + 200)) - 100, y = 70 + i * 38; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 46, y - 4); ctx.stroke(); }
    }
  }

  _forestFx(ctx, t, low) {
    const A = this.ambient;
    // drifting mist
    const m = (t * 12) % (VIEW_W + 360) - 360;
    ctx.fillStyle = 'rgba(190,235,235,0.08)'; ctx.fillRect(m, 380, 520, 26); ctx.fillRect(m + 380, 414, 540, 20); ctx.fillRect(m - 320, 438, 460, 18);
    // fireflies
    const n = low ? 16 : 36;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const p = A[i];
      const x = (p.x + Math.sin(t * 0.5 * p.s + p.ph) * 60 + t * 10) % (VIEW_W + 40);
      const y = 250 + ((p.y * 0.45 + Math.cos(t * 0.7 * p.s + p.ph * 1.7) * 40 + t * 6) % 250 + 250) % 250;
      const pulse = Math.max(0, Math.sin(t * 1.6 + p.ph)) ** 2;
      if (i % 3 === 0) { glow(ctx, x, y, 14 + pulse * 10, '#d8ff9a', 0.34 * pulse + 0.08); }
      ctx.globalAlpha = 0.35 + 0.65 * pulse; ctx.fillStyle = i % 4 === 0 ? '#fff7b0' : '#d9ff8a'; ctx.fillRect(Math.round(x), Math.round(y), 3, 3); ctx.fillRect(Math.round(x) - 2, Math.round(y) + 1, 7, 1);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // falling leaves
    for (let i = 0; i < (low ? 8 : 16); i++) {
      const p = A[i + 40];
      const y = (p.y + t * (26 + p.s * 34)) % (VIEW_H + 30) - 15;
      const x = ((p.x + t * (18 + p.s * 26) + Math.sin(t * 1.7 + p.ph) * 28) % (VIEW_W + 60) + VIEW_W + 60) % (VIEW_W + 60) - 30;
      ctx.fillStyle = i % 2 ? '#2f6e56' : '#4f9465'; ctx.fillRect(Math.round(x), Math.round(y), 5, 3);
    }
    // stars twinkle
    if (!low) { for (let i = 0; i < 10; i++) { const p = A[i + 60]; const a = 0.3 + 0.6 * Math.abs(Math.sin(t * 1.3 + p.ph)); ctx.fillStyle = `rgba(230,245,255,${a})`; ctx.fillRect(Math.round((i * 97 + 40) % VIEW_W), Math.round(20 + (i * 53) % 160), 2, 2); } }
  }

  _undergroundFx(ctx, t, low, cam) {
    const A = this.ambient;
    // swinging lamp cones
    const shift = -(cam.x - 800) * 0.25 * 0.55;
    for (const [lx, ph, col] of [[300, 0, '#ffb066'], [560, 1.9, '#ffbe6b'], [820, 3.4, '#ffb066']]) {
      const sx = 480 + (lx - CX) + shift;
      const sw = Math.sin(t * 1.1 + ph) * 16;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(sx + sw, 168, sx + sw, 470);
      g.addColorStop(0, col + '55'); g.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(sx + sw - 16, 166); ctx.lineTo(sx + sw + 16, 166); ctx.lineTo(sx + sw + 150, 474); ctx.lineTo(sx + sw - 150, 474); ctx.closePath(); ctx.fill();
      ctx.restore();
      // swaying lamp body
      ctx.strokeStyle = '#141014'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lx + shift + 480 - CX, 0); ctx.lineTo(sx + sw, 126); ctx.stroke();
      ctx.fillStyle = '#2b2226'; ctx.fillRect(sx + sw - 32, 126, 64, 20); ctx.fillStyle = '#ffe0a3'; ctx.fillRect(sx + sw - 20, 146, 40, 10);
    }
    ctx.globalCompositeOperation = 'source-over';
    // dust motes
    const n = low ? 10 : 22;
    for (let i = 0; i < n; i++) {
      const p = A[i];
      const x = (p.x + Math.sin(t * 0.4 + p.ph) * 30 + VIEW_W) % VIEW_W, y = 120 + ((p.y * 0.7 - t * (8 + p.s * 8)) % 360 + 360) % 360;
      ctx.globalAlpha = 0.18 + 0.25 * Math.abs(Math.sin(t * 1.2 + p.ph)); ctx.fillStyle = '#ffd9a8'; ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
    ctx.globalAlpha = 1;
    // spark showers near right side
    const cyc = t % 3.2;
    if (cyc < 0.5) {
      for (let i = 0; i < 7; i++) {
        const u = cyc / 0.5, x = 880 + (i * 37) % 40 + Math.sin(i * 3) * 16 * u, y = 230 + i * 5 + u * u * 110 * (0.5 + (i % 3) * 0.25);
        ctx.fillStyle = i % 2 ? '#ffe066' : '#ff9a3d'; ctx.fillRect(x, y, 3, 3);
      }
    }
  }

  _volcanoFx(ctx, t, low) {
    const A = this.ambient;
    const n = low ? 18 : 42;
    for (let i = 0; i < n; i++) {
      const p = A[i];
      const y = (VIEW_H - ((t * (28 + p.s * 36) + p.y) % (VIEW_H + 40)));
      const x = (p.x + Math.sin(t * (1.2 + p.sp * 0.5) + p.ph) * 24 + VIEW_W) % VIEW_W;
      ctx.globalAlpha = 0.45 + 0.45 * Math.abs(Math.sin(t * 3 + p.ph));
      ctx.fillStyle = i % 3 === 0 ? '#ffe066' : '#ff6d24';
      ctx.fillRect(Math.round(x), Math.round(y), p.size > 2 ? 3 : 2, p.size > 2 ? 3 : 2);
    }
    ctx.globalAlpha = 1;
    const pulse = 0.12 + 0.08 * Math.sin(t * 2.4);
    ctx.fillStyle = `rgba(255,120,40,${pulse.toFixed(3)})`;
    ctx.fillRect(0, 412, VIEW_W, 42);
  }

  _glacierFx(ctx, t, low) {
    const A = this.ambient;
    const n = low ? 22 : 54;
    for (let i = 0; i < n; i++) {
      const p = A[i];
      const y = (t * (22 + p.s * 24) + p.y) % (VIEW_H + 20) - 10;
      const x = (p.x + Math.sin(t * 0.9 + p.ph) * 32 + t * 14 + VIEW_W * 2) % VIEW_W;
      ctx.globalAlpha = 0.45 + 0.4 * Math.abs(Math.sin(t * 1.6 + p.ph));
      ctx.fillStyle = i % 4 === 0 ? '#9ae6ff' : '#ffffff';
      const sz = p.size > 2.2 ? 3 : 2;
      ctx.fillRect(Math.round(x), Math.round(y), sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  // Pre-render the static fighting floor onto an offscreen canvas once per stage (big perf win).
  _buildFloorCache() {
    const x0 = -60, x1 = 1660, fw = x1 - x0, fh = 320;
    const c = makeCanvas(fw, fh);
    if (!c || !c.getContext) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.translate(-x0, -GROUND_Y);
    this._drawFloorContents(ctx, x0, x1, GROUND_Y, GROUND_Y + fh);
    this._floorCanvas = c;
    this._floorX0 = x0;
  }

  // Draw the cached fighting surface in world coordinates (called inside the camera transform).
  renderFloor(ctx, cam) {
    if (this._floorCanvas) {
      ctx.drawImage(this._floorCanvas, this._floorX0, GROUND_Y);
      return;
    }
    this._drawFloorContents(ctx, -60, 1660, GROUND_Y, GROUND_Y + 320);
  }

  _drawFloorContents(ctx, x0, x1, y, bottom) {
    const d = this.def;
    ctx.fillStyle = d.floor; ctx.fillRect(x0, y, x1 - x0, bottom - y);
    grad(ctx, x0, y, x1 - x0, 26, [[0, d.floorDark + '00'], [0.4, d.floorDark], [1, d.floor]]); ctx.fillStyle = d.floor; ctx.fillRect(x0, y + 22, x1 - x0, bottom - y);
    // top edge highlight strip
    R(ctx, x0, y, x1 - x0, 4, d.floorLight);
    R(ctx, x0, y + 4, x1 - x0, 3, d.floorDark);
    const rng = seeded(d.seed + 5);
    if (d.ground === 'wood') {
      for (let yy = y + 20; yy < bottom; yy += 26) {
        R(ctx, x0, yy, x1 - x0, 2, 'rgba(45,22,12,0.55)');
        const off = ((yy / 26) | 0) % 2 ? 70 : 0;
        for (let xx = x0 - off; xx < x1; xx += 140) { R(ctx, xx, yy, 2, 24, 'rgba(45,22,12,0.45)'); if (rng() < 0.25) R(ctx, xx + 20 + rng() * 80, yy + 6 + rng() * 10, 30 + rng() * 40, 2, 'rgba(60,30,16,0.35)'); }
      }
      // center tatami-like red mat border
      R(ctx, 700, y + 46, 200, 5, 'rgba(120,30,35,0.5)'); R(ctx, 700, y + 190, 200, 5, 'rgba(120,30,35,0.5)');
      R(ctx, 700, y + 46, 5, 149, 'rgba(120,30,35,0.5)'); R(ctx, 895, y + 46, 5, 149, 'rgba(120,30,35,0.5)');
    } else if (d.ground === 'asphalt') {
      for (let i = 0; i < 90; i++) R(ctx, x0 + rng() * (x1 - x0), y + 14 + rng() * 220, 2 + rng() * 12, 2, rng() < 0.5 ? 'rgba(80,90,140,0.35)' : 'rgba(8,8,20,0.5)');
      // neon reflections
      for (let i = 0; i < 12; i++) { const rx = 160 + i * 120, col = i % 3 === 0 ? 'rgba(255,91,208,0.18)' : i % 3 === 1 ? 'rgba(79,209,255,0.17)' : 'rgba(255,224,102,0.14)'; R(ctx, rx, y + 34 + (i % 3) * 44, 5, 50 + (i % 4) * 12, col); R(ctx, rx + 10, y + 52 + (i % 3) * 44, 3, 30, col); }
      for (let xx = 120; xx < x1; xx += 190) { R(ctx, xx, y + 66, 86, 6, 'rgba(230,225,190,0.35)'); R(ctx, xx, y + 214, 86, 6, 'rgba(230,225,190,0.25)'); }
      R(ctx, x0, y + 132, x1 - x0, 4, 'rgba(235,200,90,0.25)');
    } else if (d.ground === 'stone') {
      for (let yy = y + 22; yy < bottom; yy += 58) {
        const off = ((yy / 58) | 0) % 2 ? 60 : 0;
        R(ctx, x0, yy, x1 - x0, 3, 'rgba(25,42,38,0.7)');
        for (let xx = x0 - off; xx < x1; xx += 120) { R(ctx, xx, yy, 3, 58, 'rgba(25,42,38,0.7)'); if (rng() < 0.5) R(ctx, xx + 8, yy + 6, 20 + rng() * 40, 4, 'rgba(70,110,75,0.55)'); if (rng() < 0.25) R(ctx, xx + 20, yy + 20, 3, 14, 'rgba(22,38,34,0.6)'); }
      }
      // circular sun-stone inlay near center
      ctx.save(); ctx.strokeStyle = 'rgba(200,215,160,0.35)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(800, y + 104, 66, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(800, y + 104, 46, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    } else if (d.ground === 'roof') {
      for (let i = 0; i < 120; i++) R(ctx, x0 + rng() * (x1 - x0), y + 10 + rng() * 230, 2 + rng() * 4, 2 + rng() * 3, rng() < 0.5 ? 'rgba(120,128,160,0.4)' : 'rgba(25,28,50,0.5)');
      for (let xx = 60; xx < x1; xx += 240) R(ctx, xx, y + 6, 3, bottom - y - 6, 'rgba(25,28,50,0.55)');
      R(ctx, x0, y + 120, x1 - x0, 3, 'rgba(25,28,50,0.5)'); R(ctx, x0, y + 250, x1 - x0, 3, 'rgba(25,28,50,0.5)');
      R(ctx, x0, y + 14, x1 - x0, 5, 'rgba(255,208,120,0.45)');
    } else if (d.ground === 'forest') {
      for (let i = 0; i < 150; i++) { const gx = x0 + rng() * (x1 - x0), gy = y + 10 + rng() * 240; R(ctx, gx, gy, 3 + rng() * 8, 2 + rng() * 3, rng() < 0.55 ? 'rgba(60,100,70,0.55)' : 'rgba(10,25,22,0.5)'); if (rng() < 0.07) { R(ctx, gx, gy - 3, 2, 6, '#7bf1a8'); R(ctx, gx - 1, gy - 4, 4, 2, '#b9ffd0'); } }
      // roots
      ctx.strokeStyle = 'rgba(16,36,32,0.8)'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(40, y + 30); ctx.bezierCurveTo(160, y + 60, 220, y + 26, 360, y + 96); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1560, y + 30); ctx.bezierCurveTo(1430, y + 56, 1370, y + 40, 1220, y + 100); ctx.stroke();
    } else if (d.ground === 'volcano') {
      for (let yy = y + 24; yy < bottom; yy += 54) {
        const off = ((yy / 54) | 0) % 2 ? 75 : 0;
        R(ctx, x0, yy, x1 - x0, 3, 'rgba(20,8,10,0.8)');
        for (let xx = x0 - off; xx < x1; xx += 150) {
          R(ctx, xx, yy, 3, 54, 'rgba(20,8,10,0.8)');
          if (rng() < 0.42) {
            R(ctx, xx + 12, yy + 10, 44 + rng() * 50, 3, '#ff6d24');
            R(ctx, xx + 22, yy + 11, 22 + rng() * 24, 1, '#ffe066');
          }
        }
      }
      R(ctx, x0, y + 4, x1 - x0, 3, '#ff7a2f');
    } else if (d.ground === 'ice') {
      for (let yy = y + 20; yy < bottom; yy += 48) {
        const off = ((yy / 48) | 0) % 2 ? 64 : 0;
        R(ctx, x0, yy, x1 - x0, 2, 'rgba(20,52,80,0.55)');
        for (let xx = x0 - off; xx < x1; xx += 128) {
          R(ctx, xx, yy, 2, 48, 'rgba(20,52,80,0.55)');
          if (rng() < 0.5) R(ctx, xx + 10, yy + 8, 36 + rng() * 44, 4, 'rgba(200,245,255,0.28)');
        }
      }
      for (let i = 0; i < 16; i++) R(ctx, 80 + i * 95, y + 26 + (i % 3) * 34, 44, 5, 'rgba(180,235,255,0.2)');
      R(ctx, x0, y + 4, x1 - x0, 4, '#d9f6ff');
    } else {
      // concrete
      for (let yy = y + 34; yy < bottom; yy += 70) {
        R(ctx, x0, yy, x1 - x0, 2, 'rgba(15,13,20,0.6)'); const off = ((yy / 70) | 0) % 2 ? 100 : 0;
        for (let xx = x0 - off; xx < x1; xx += 200) R(ctx, xx, yy, 2, 70, 'rgba(15,13,20,0.6)');
      }
      // cracks & oil stains
      for (let i = 0; i < 8; i++) { const cx = 140 + i * 180 + rng() * 40, cy = y + 40 + rng() * 130; R(ctx, cx, cy, 22, 3, 'rgba(15,13,20,0.5)'); R(ctx, cx + 18, cy + 3, 3, 10, 'rgba(15,13,20,0.5)'); }
      // hazard stripes along the back edge
      for (let xx = x0; xx < x1; xx += 44) { ctx.fillStyle = ((xx / 44) | 0) % 2 ? '#e0b23c' : '#1a171c'; ctx.beginPath(); ctx.moveTo(xx, y + 6); ctx.lineTo(xx + 26, y + 6); ctx.lineTo(xx + 12, y + 22); ctx.lineTo(xx - 14, y + 22); ctx.closePath(); ctx.fill(); }
    }
    // ambient floor darkening toward the bottom
    grad(ctx, x0, y + 70, x1 - x0, 250, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.38)']]);
  }

  // Foreground screen-space overlay (vignette, corner props, color grade).
  renderForeground(ctx, cam, quality) {
    const t = this.time, id = this.def.id;
    // stage-specific foreground silhouette corners
    if (id === 'dojo' || id === 'temple' || id === 'forest') {
      ctx.fillStyle = 'rgba(6,8,14,0.82)';
      // leafy / beam corners
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(120, 0); ctx.lineTo(0, 120); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(VIEW_W, 0); ctx.lineTo(VIEW_W - 120, 0); ctx.lineTo(VIEW_W, 120); ctx.closePath(); ctx.fill();
    } else if (id === 'underground') {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, VIEW_W, 26); ctx.fillRect(0, 0, 26, VIEW_H); ctx.fillRect(VIEW_W - 26, 0, 26, VIEW_H);
    }
    // cached soft vignette
    if (!this._vignette) {
      const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.38, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,3,10,0.55)');
      this._vignette = vg;
    }
    ctx.fillStyle = this._vignette; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // subtle letterbox light bleed at top
    if (quality === 'high') { ctx.fillStyle = 'rgba(255,255,255,0.03)'; ctx.fillRect(0, 0, VIEW_W, 2); }
  }
}
