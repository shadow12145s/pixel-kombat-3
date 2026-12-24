// Pooled particle system (hit sparks, dust, flames, lightning, rings). No allocations per frame.
import { rand, clamp } from './engine.js';

const MAX_BY_QUALITY = { low: 90, medium: 190, high: 320 };

export class Particles {
  constructor() {
    this.max = MAX_BY_QUALITY.medium;
    this.pool = Array.from({ length: MAX_BY_QUALITY.high }, () => ({ active: false }));
    this.scale = 1;
    this.cursor = 0;
  }
  setQuality(q) {
    this.max = MAX_BY_QUALITY[q] || MAX_BY_QUALITY.medium;
    this.scale = q === 'low' ? 0.55 : q === 'high' ? 1.25 : 1;
    for (let i = this.max; i < this.pool.length; i++) this.pool[i].active = false;
  }
  clear() { for (const p of this.pool) p.active = false; }
  spawn(o) {
    // find an inactive slot (bounded scan) or reuse the oldest / round-robin
    let p = null;
    const n = this.pool.length;
    for (let i = 0; i < Math.min(this.max, n); i++) {
      const c = this.pool[(this.cursor + i) % this.max];
      if (!c.active) { p = c; this.cursor = (this.cursor + i + 1) % this.max; break; }
    }
    if (!p) { p = this.pool[this.cursor]; this.cursor = (this.cursor + 1) % this.max; }
    p.active = true;
    p.x = o.x; p.y = o.y; p.vx = o.vx || 0; p.vy = o.vy || 0;
    p.life = p.maxLife = o.life || 0.4;
    p.size = o.size || 4; p.endSize = o.endSize ?? p.size;
    p.color = o.color || '#ffffff'; p.color2 = o.color2 || null;
    p.gravity = o.gravity || 0; p.drag = o.drag ?? 0.99;
    p.shape = o.shape || 'rect'; p.rot = o.rot || 0; p.vr = o.vr || 0;
    p.add = o.add !== false; p.fade = o.fade ?? 1; p.floor = o.floor ?? null;
    return p;
  }

  count(n) { return Math.max(1, Math.round(n * this.scale)); }

  // ---------- composed effects ----------
  hit(x, y, dir, power, color = '#ffd166') {
    const n = this.count(4 + power * 1.6);
    this.spawn({ x, y, life: 0.16 + power * 0.012, size: 10 + power, endSize: 44 + power * 2.4, shape: 'ring', color, add: true });
    this.spawn({ x, y, life: 0.2, size: 6 + power * 0.4, endSize: 2, shape: 'glow', color, add: true });
    for (let i = 0; i < n; i++) {
      const a = rand(-1.1, 1.1) + (dir < 0 ? Math.PI : 0);
      const sp = rand(160, 560) * (0.6 + power * 0.04);
      this.spawn({ x: x + rand(-6, 6), y: y + rand(-6, 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - rand(20, 120), life: rand(0.18, 0.42), size: rand(2, 4.5), color: i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? color : '#ff8a3d'), shape: 'spark', gravity: 700, drag: 0.96, add: true });
    }
    for (let i = 0; i < Math.max(1, n * 0.5); i++) {
      const a = rand(0, Math.PI * 2), sp = rand(80, 300);
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: rand(0.35, 0.7), size: rand(3, 6), endSize: 1, color: color, shape: 'shard', gravity: 1000, drag: 0.98, vr: rand(-12, 12), rot: rand(6), add: false });
    }
  }
  block(x, y, dir, color = '#7fdcff') {
    const n = this.count(7);
    this.spawn({ x, y, life: 0.16, size: 10, endSize: 38, shape: 'ring', color, add: true });
    for (let i = 0; i < n; i++) {
      const a = rand(-1.4, 1.4) + (dir < 0 ? Math.PI : 0);
      const sp = rand(150, 420);
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: rand(0.15, 0.3), size: rand(2, 3.5), color: i % 2 ? '#d8f6ff' : color, shape: 'spark', gravity: 400, drag: 0.95, add: true });
    }
  }
  parry(x, y, color = '#ffe066') {
    this.spawn({ x, y, life: 0.3, size: 14, endSize: 90, shape: 'ring', color: '#ffffff', add: true });
    this.spawn({ x, y, life: 0.35, size: 18, endSize: 64, shape: 'ring', color, add: true });
    this.spawn({ x, y, life: 0.25, size: 34, endSize: 10, shape: 'flare', color: '#fff7c2', add: true });
    for (let i = 0; i < this.count(12); i++) {
      const a = (i / 12) * Math.PI * 2;
      this.spawn({ x, y, vx: Math.cos(a) * rand(220, 460), vy: Math.sin(a) * rand(220, 460), life: rand(0.25, 0.45), size: rand(2.5, 4.5), color: i % 2 ? color : '#ffffff', shape: 'spark', gravity: 300, drag: 0.95, add: true });
    }
  }
  dust(x, y, dir = 0, amount = 1, color = '#d8c9a8') {
    const n = this.count(4 * amount);
    for (let i = 0; i < n; i++) {
      this.spawn({ x: x + rand(-14, 14), y: y - rand(0, 6), vx: (dir || (Math.random() < 0.5 ? -1 : 1)) * rand(15, 90), vy: rand(-90, -20), life: rand(0.3, 0.55), size: rand(4, 8), endSize: rand(8, 14), color, shape: 'dust', gravity: -20, drag: 0.93, add: false, fade: 1 });
    }
  }
  land(x, y, strength = 1) { this.dust(x, y, 0, 1.3 * strength); this.spawn({ x, y: y - 3, life: 0.2, size: 8, endSize: 46 * strength, shape: 'ring', color: 'rgba(255,255,255,0.55)', add: false }); }
  fire(x, y, dir, color = '#ff7a2f') {
    for (let i = 0; i < this.count(2); i++) {
      this.spawn({ x: x + rand(-12, 12), y: y + rand(-18, 18), vx: dir * rand(40, 200) + rand(-40, 40), vy: rand(-220, -40), life: rand(0.22, 0.5), size: rand(6, 12), endSize: rand(1, 3), color: Math.random() < 0.4 ? '#ffe066' : (Math.random() < 0.5 ? color : '#ff3b1f'), shape: 'glow', gravity: -120, drag: 0.95, add: true });
    }
  }
  slash(x, y, dir, color = '#ffdf7f', size = 46) {
    this.spawn({ x, y, vx: dir * 40, life: 0.22, size: size, endSize: size * 0.2, shape: 'slash', color, rot: dir > 0 ? 0 : Math.PI, add: true });
    this.spawn({ x, y, life: 0.18, size: size * 0.5, endSize: 8, shape: 'ring', color, add: true });
  }
  sparks(x, y, color, n = 8, speed = 300, gravity = 600) {
    for (let i = 0; i < this.count(n); i++) {
      const a = rand(0, Math.PI * 2), sp = rand(speed * 0.3, speed);
      this.spawn({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.5), size: rand(2, 4), color, shape: 'rect', gravity, drag: 0.96, add: true });
    }
  }
  lightning(x, y, color = '#ffe066', n = 6) {
    for (let i = 0; i < this.count(n); i++) {
      this.spawn({ x: x + rand(-24, 24), y: y + rand(-30, 30), vx: rand(-60, 60), vy: rand(-140, 20), life: rand(0.12, 0.28), size: rand(3, 6), endSize: 1, color: i % 2 ? color : '#ffffff', shape: 'flare', rot: rand(6), vr: rand(-10, 10), add: true });
    }
  }
  confetti(x, y, colors, n = 30) {
    if (!colors || !colors.length) colors = ['#ff4d6d', '#ffd166', '#4fd1ff', '#7bf1a8', '#c77dff'];
    for (let i = 0; i < this.count(n); i++) {
      const a = rand(-Math.PI * 0.85, -Math.PI * 0.15), sp = rand(180, 560);
      this.spawn({ x: x + rand(-60, 60), y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.8, 1.6), size: rand(4, 8), color: colors[i % colors.length], shape: 'shard', gravity: 900, drag: 0.985, vr: rand(-14, 14), rot: rand(6), add: false, floor: y + 180 });
    }
  }
  afterimage(x, y, dir, color) {
    this.spawn({ x, y, vx: -dir * 40, life: 0.24, size: 20, endSize: 4, color, shape: 'glow', drag: 0.9, add: true });
  }

  update(dt) {
    const n = this.max;
    for (let i = 0; i < n; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.vy += p.gravity * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.floor !== null && p.y > p.floor) { p.y = p.floor; p.vy *= -0.25; p.vx *= 0.6; p.vr *= 0.5; }
    }
  }

  draw(ctx) {
    const n = this.max;
    ctx.save();
    for (let i = 0; i < n; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      const t = 1 - p.life / p.maxLife; // progress 0..1
      const k = p.life / p.maxLife;
      const a = clamp(Math.pow(k, p.fade === 2 ? 0.5 : 1), 0, 1);
      ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
      ctx.globalAlpha = a;
      const size = p.size + (p.endSize - p.size) * (p.shape === 'ring' || p.shape === 'dust' || p.shape === 'glow' ? Math.sin(Math.min(1, t * 1.4) * Math.PI / 2) : t);
      if (p.shape === 'spark') {
        const len = clamp(Math.hypot(p.vx, p.vy) * 0.025, 4, 26);
        const nx = p.x - (p.vx / (Math.hypot(p.vx, p.vy) || 1)) * len;
        const ny = p.y - (p.vy / (Math.hypot(p.vx, p.vy) || 1)) * len;
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1, p.size); ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny); ctx.stroke();
      } else if (p.shape === 'ring') {
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1, 3 * k + 1);
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, size), 0, Math.PI * 2); ctx.stroke();
      } else if (p.shape === 'glow') {
        ctx.fillStyle = p.color; ctx.globalAlpha = a * 0.55;
        const s = Math.max(1, size);
        ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = Math.min(1, a * 1.2); ctx.fillRect(Math.round(p.x - s * 0.35), Math.round(p.y - s * 0.35), Math.max(2, Math.round(s * 0.7)), Math.max(2, Math.round(s * 0.7)));
      } else if (p.shape === 'flare') {
        const s = Math.max(1, size);
        ctx.strokeStyle = p.color; ctx.lineWidth = 2.5;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.moveTo(0, -s * 0.6); ctx.lineTo(0, s * 0.6); ctx.stroke();
        ctx.restore();
      } else if (p.shape === 'slash') {
        ctx.strokeStyle = p.color; ctx.lineWidth = 7 * k + 1; ctx.lineCap = 'round';
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.arc(0, 0, size, -1.15, 1.15); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5 * k + 0.5;
        ctx.beginPath(); ctx.arc(0, 0, size, -0.9, 0.9); ctx.stroke();
        ctx.restore();
      } else if (p.shape === 'dust') {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a * 0.45;
        const s = Math.max(1, size);
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), Math.round(s), Math.round(s * 0.75));
      } else if (p.shape === 'shard') {
        const s = Math.max(1, size);
        ctx.fillStyle = p.color;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillRect(-s / 2, -s / 4, s, s / 2);
        ctx.restore();
      } else {
        const s = Math.max(1, size);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), Math.round(s), Math.round(s));
      }
    }
    ctx.restore();
  }
}
