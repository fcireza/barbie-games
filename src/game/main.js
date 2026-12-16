// Browser side of Rainbow Paws: canvas rendering and input. The rules live in logic.js.
// UI text comes from the data-strings attribute of #game (filled by the page, no inline script).
// All art is original canvas code: no image files, no web fonts, no network.
import { createGame, step, selectCharacter, nextLevel, COLORS, MAX_HEARTS, LEVELS } from './logic.js';

const W = 960;
const H = 540;
const MAX_DT = 0.05; // clamp so a background tab does not teleport objects
const HEX = { red: '#ef3b4b', orange: '#ff9330', yellow: '#ffd92e', green: '#3fc95a', blue: '#3a8bff', indigo: '#5a3fd0', violet: '#b45ae8' };
const CARDS = [
  { id: 'barbie', x: 150, y: 150, w: 300, h: 300 },
  { id: 'lula', x: 510, y: 150, w: 300, h: 300 },
];
const INK = '#2b1b25';
const FLASH_PERIOD = 2.2; // seconds between lightning flickers: well under 3 per second
const FLASH_LENGTH = 0.14;

// ---- Small helpers ----
const mod = (a, n) => ((a % n) + n) % n;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Lighten (t > 0) or darken (t < 0) a #rrggbb colour; returns an rgba() string.
function mix(hex, t, a = 1) {
  const n = parseInt(hex.slice(1), 16);
  const target = t >= 0 ? 255 : 0;
  const p = Math.abs(t);
  const ch = (v) => Math.round(v + (target - v) * p);
  return `rgba(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)},${a})`;
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function ellipse(ctx, x, y, rx, ry, fill, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function stops(g, list) {
  for (const [o, col] of list) g.addColorStop(o, col);
  return g;
}

function glow(ctx, x, y, r, rgb, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  stops(g, [[0, `rgba(${rgb},${alpha})`], [1, `rgba(${rgb},0)`]]);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function sparkle(ctx, x, y, size, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fillStyle = fill;
  ctx.fill();
}

function panel(ctx, x, y, w, h, radius, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

// Offscreen cache for static layers, so a frame only blits them.
const layers = new Map();
function layer(key, w, h, paint) {
  let c = layers.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d'));
    layers.set(key, c);
  }
  return c;
}

// ---- Dogs (original fluffy Maltese fairies, drawn with canvas paths) ----
const FUR = {
  barbie: { fur: '#fffdfa', hi: '#ffffff', shade: '#e6dff0', ear: '#f6f0fb', earShade: '#d9cfe8', bow: '#ff5fa8', eye: '#6a4a3a', blush: '255,130,175', glow: '255,190,230', rim: 'rgba(210,195,235,0.7)' },
  lula: { fur: '#2c2933', hi: '#5b6288', shade: '#16141b', ear: '#1d1b24', earShade: '#0f0e13', bow: '#b45ae8', eye: '#5a4a86', blush: '255,130,190', glow: '190,150,255', rim: 'rgba(120,130,190,0.6)' },
};

function fluff(ctx, x, y, rad, c) {
  const g = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.35, rad * 0.1, x, y, rad);
  stops(g, [[0, c.hi], [0.55, c.fur], [1, c.shade]]);
  ctx.beginPath();
  ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
}

function drawWing(ctx, x, y, len, wid, side, angle, lw) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side, 1);
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(0, 0, len, -wid);
  stops(g, [[0, 'rgba(255,255,255,0.7)'], [0.4, 'rgba(255,170,230,0.45)'], [0.7, 'rgba(150,220,255,0.42)'], [1, 'rgba(190,150,255,0.45)']]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(len * 0.2, -wid * 1.1, len * 0.9, -wid * 1.0, len, -wid * 0.1);
  ctx.bezierCurveTo(len * 0.85, wid * 0.7, len * 0.3, wid * 0.6, 0, 0);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = lw * 0.6;
  ctx.beginPath();
  for (const [ex, ey] of [[0.7, -0.75], [0.8, -0.3], [0.65, 0.2]]) {
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * ex * 0.5, wid * ey * 0.9, len * ex, wid * ey * 0.8);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBow(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createLinearGradient(-r * 0.3, -r * 0.15, r * 0.3, r * 0.15);
  stops(g, [[0, mix(color, 0.45)], [0.5, color], [1, mix(color, -0.25)]]);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.rotate(-0.3);
    ellipse(ctx, r * 0.17, 0, r * 0.19, r * 0.11, g);
    ctx.strokeStyle = mix(color, -0.3, 0.8);
    ctx.lineWidth = Math.max(1, r * 0.015);
    ctx.stroke();
    ellipse(ctx, r * 0.2, -r * 0.03, r * 0.1, r * 0.04, 'rgba(255,255,255,0.45)');
    ctx.restore();
  }
  circle(ctx, 0, 0, r * 0.075, mix(color, -0.15));
  circle(ctx, -r * 0.02, -r * 0.02, r * 0.03, 'rgba(255,255,255,0.6)');
  ctx.restore();
}

export function drawDog(ctx, kind, x, y, r, time = 0) {
  const c = FUR[kind] || FUR.barbie;
  const flap = Math.sin(time * 10);
  const bob = Math.sin(time * 4) * r * 0.05;
  const lw = Math.max(1, r * 0.025);
  ctx.save();
  ctx.translate(x, y + bob);
  // soft glow
  glow(ctx, 0, r * 0.1, r * 1.5, c.glow, 0.38);
  // two pairs of translucent iridescent wings
  for (const side of [-1, 1]) {
    drawWing(ctx, side * r * 0.22, r * 0.12, r * 0.8, r * 0.34, side, 0.35 - flap * 0.22, lw);
    drawWing(ctx, side * r * 0.2, -r * 0.02, r * 1.15, r * 0.5, side, -0.75 + flap * 0.3, lw);
  }
  // plume tail curling over the back
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const wag = Math.sin(time * 5 - t * 2) * r * 0.04 * t;
    fluff(ctx, r * (0.38 + 0.5 * Math.sin(t * 1.8)) + wag, r * (0.85 - 1.0 * t), r * (0.2 + 0.1 * Math.sin(t * 3.1)), c);
  }
  // fluffy layered body
  fluff(ctx, 0, r * 0.62, r * 0.5, c);
  fluff(ctx, -r * 0.3, r * 0.68, r * 0.3, c);
  fluff(ctx, r * 0.3, r * 0.68, r * 0.3, c);
  fluff(ctx, 0, r * 0.88, r * 0.28, c);
  fluff(ctx, 0, r * 0.42, r * 0.3, c);
  // tiny paws
  for (const side of [-1, 1]) {
    ellipse(ctx, side * r * 0.2, r * 1.04, r * 0.15, r * 0.1, c.fur);
    ctx.strokeStyle = c.rim;
    ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    ctx.arc(side * r * 0.2, r * 1.04, r * 0.15, 0.1, Math.PI - 0.1);
    ctx.moveTo(side * r * 0.2 - r * 0.04, r * 1.06);
    ctx.lineTo(side * r * 0.2 - r * 0.04, r * 1.13);
    ctx.moveTo(side * r * 0.2 + r * 0.04, r * 1.06);
    ctx.lineTo(side * r * 0.2 + r * 0.04, r * 1.13);
    ctx.stroke();
  }
  // long silky ears
  for (const side of [-1, 1]) {
    const sway = Math.sin(time * 3 + side) * r * 0.04;
    const g = ctx.createLinearGradient(side * r * 0.4, -r * 0.6, side * r * 0.8, r * 0.4);
    stops(g, [[0, c.ear], [1, c.earShade]]);
    ctx.beginPath();
    ctx.moveTo(side * r * 0.4, -r * 0.7);
    ctx.bezierCurveTo(side * r * 0.95, -r * 0.55, side * r * 0.95 + sway, r * 0.1, side * r * 0.72 + sway, r * 0.5);
    ctx.bezierCurveTo(side * r * 0.5 + sway, r * 0.3, side * r * 0.4, -r * 0.1, side * r * 0.35, -r * 0.3);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = c.rim;
    ctx.lineWidth = lw * 0.7;
    ctx.beginPath();
    for (const k of [0.1, 0.3, 0.5]) {
      ctx.moveTo(side * r * (0.5 + k * 0.4), -r * 0.45);
      ctx.quadraticCurveTo(side * r * (0.8 + k * 0.1) + sway, r * 0.0, side * r * (0.62 + k * 0.1) + sway, r * 0.4);
    }
    ctx.stroke();
  }
  // head: big fluffy circle with cheek tufts and chin
  fluff(ctx, -r * 0.5, -r * 0.1, r * 0.27, c);
  fluff(ctx, r * 0.5, -r * 0.1, r * 0.27, c);
  fluff(ctx, 0, r * 0.08, r * 0.3, c);
  fluff(ctx, 0, -r * 0.28, r * 0.62, c);
  fluff(ctx, 0, -r * 0.06, r * 0.22, c);
  // blush
  ellipse(ctx, -r * 0.38, -r * 0.12, r * 0.11, r * 0.065, `rgba(${c.blush},0.4)`);
  ellipse(ctx, r * 0.38, -r * 0.12, r * 0.11, r * 0.065, `rgba(${c.blush},0.4)`);
  // big glossy eyes
  for (const side of [-1, 1]) {
    const ex = side * r * 0.24;
    const ey = -r * 0.3;
    ellipse(ctx, ex, ey, r * 0.11, r * 0.14, '#100c16');
    const ig = ctx.createRadialGradient(ex, ey + r * 0.03, 0, ex, ey + r * 0.03, r * 0.11);
    stops(ig, [[0, mix(c.eye, 0.25)], [1, 'rgba(16,12,22,0)']]);
    ctx.fillStyle = ig;
    ctx.fillRect(ex - r * 0.12, ey - r * 0.1, r * 0.24, r * 0.26);
    circle(ctx, ex - r * 0.035, ey - r * 0.05, r * 0.045, 'rgba(255,255,255,0.95)');
    circle(ctx, ex + r * 0.04, ey + r * 0.05, r * 0.022, 'rgba(255,255,255,0.8)');
  }
  // nose and mouth
  ellipse(ctx, 0, -r * 0.14, r * 0.085, r * 0.06, '#0c0a10');
  ellipse(ctx, -r * 0.025, -r * 0.16, r * 0.03, r * 0.015, 'rgba(255,255,255,0.7)');
  ctx.strokeStyle = '#2a1a24';
  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.08);
  ctx.lineTo(0, -r * 0.04);
  ctx.arc(-r * 0.05, -r * 0.04, r * 0.05, 0, Math.PI * 0.8);
  ctx.moveTo(0, -r * 0.04);
  ctx.arc(r * 0.05, -r * 0.04, r * 0.05, Math.PI * 0.2, Math.PI);
  ctx.stroke();
  // top-knot with a bow
  fluff(ctx, -r * 0.04, -r * 0.88, r * 0.2, c);
  fluff(ctx, r * 0.08, -r * 0.96, r * 0.15, c);
  drawBow(ctx, r * 0.14, -r * 0.86, r, c.bow);
  ctx.restore();
}

// ---- Crystals ----
function drawCrystal(ctx, c, time) {
  const hex = HEX[c.color] || '#ffffff';
  const r = c.r;
  const id = Number(c.id) || 0;
  if (c.vx) {
    const dir = Math.sign(c.vx);
    for (let i = 4; i >= 1; i--) {
      ctx.globalAlpha = 0.07 * (5 - i);
      ellipse(ctx, c.x - dir * i * r * 0.55, c.y, r * (0.8 - i * 0.1), r * (0.55 - i * 0.07), hex);
    }
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(Math.sin(time * 3 + id) * 0.2);
  glow(ctx, 0, 0, r * 2.4, rgbOf(hex), 0.5);
  const pts = { tl: [-0.42, -1.0], tr: [0.42, -1.0], l: [-0.9, -0.3], rt: [0.9, -0.3], b: [0, 1.2], m: [0, -0.3] };
  const facet = (names, fill) => {
    ctx.beginPath();
    names.forEach((n, i) => ctx[i ? 'lineTo' : 'moveTo'](pts[n][0] * r, pts[n][1] * r));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  facet(['l', 'b', 'm'], mix(hex, -0.3));
  facet(['rt', 'b', 'm'], mix(hex, -0.5));
  facet(['tl', 'l', 'm'], mix(hex, 0.15));
  facet(['tr', 'rt', 'm'], mix(hex, 0.35));
  facet(['tl', 'tr', 'm'], mix(hex, 0.6));
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ['tl', 'tr', 'rt', 'b', 'l'].forEach((n, i) => ctx[i ? 'lineTo' : 'moveTo'](pts[n][0] * r, pts[n][1] * r));
  ctx.closePath();
  ctx.moveTo(pts.l[0] * r, pts.l[1] * r);
  ctx.lineTo(pts.rt[0] * r, pts.rt[1] * r);
  ctx.stroke();
  const tw = Math.max(0, Math.sin(time * 5 + id * 1.7));
  if (tw > 0.05) sparkle(ctx, -r * 0.35, -r * 0.65, r * (0.2 + 0.5 * tw), `rgba(255,255,255,${0.4 + 0.6 * tw})`);
  ctx.restore();
}

function rgbOf(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

// ---- Storm clouds ----
function drawStorm(ctx, c, time) {
  const r = c.r;
  const seed = (Number(c.id) || 0) * 0.77;
  const phase = mod(time + seed, FLASH_PERIOD);
  const flash = phase < FLASH_LENGTH ? 1 - phase / FLASH_LENGTH : 0;
  glow(ctx, c.x, c.y + r * 0.2, r * 2, '120,90,170', 0.25);
  const puff = (dx, dy, k, light, dark) => {
    const px = c.x + dx * r;
    const py = c.y + dy * r;
    const pr = k * r;
    const g = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.4, pr * 0.1, px, py, pr);
    stops(g, [[0, light], [1, dark]]);
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  };
  for (const [dx, dy, k] of [[-0.7, 0.2, 0.55], [0.75, 0.2, 0.55], [0, -0.35, 0.7]]) puff(dx, dy, k, '#4c4666', '#26213a');
  for (const [dx, dy, k] of [[-0.5, 0.1, 0.62], [0.55, 0.1, 0.6], [0.05, -0.2, 0.75], [0, 0.35, 0.6]]) puff(dx, dy, k, flash ? mix('#7a7396', flash * 0.5) : '#7a7396', '#38314f');
  const bx = c.x;
  const by = c.y + r * 0.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bx + 5, by);
  ctx.lineTo(bx - 6, by + r * 0.4);
  ctx.lineTo(bx + 2, by + r * 0.4);
  ctx.lineTo(bx - 9, by + r * 0.85);
  ctx.strokeStyle = `rgba(255,224,90,${0.35 + 0.65 * flash})`;
  ctx.lineWidth = 3;
  ctx.stroke();
  if (flash) glow(ctx, bx - 3, by + r * 0.4, r * 1.2, '255,240,160', 0.5 * flash);
}

// ---- Backgrounds ----
function hillsLayer(key, base, amp, freq, phase, c1, c2) {
  return layer(key, W + 120, H, (g) => {
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W + 120; x += 8) g.lineTo(x, base + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3 + phase * 1.7) * amp * 0.4);
    g.lineTo(W + 120, H);
    g.closePath();
    g.fillStyle = stops(g.createLinearGradient(0, base - amp, 0, H), [[0, c1], [1, c2]]);
    g.fill();
  });
}

function skyLayer(key, list, extra) {
  return layer(key, W, H, (g) => {
    g.fillStyle = stops(g.createLinearGradient(0, 0, 0, H), list);
    g.fillRect(0, 0, W, H);
    if (extra) extra(g);
  });
}

function cloudSprite(hex) {
  return layer(`cloud${hex}`, 240, 110, (g) => {
    for (const [px, py, pr] of [[0.2, 0.68, 0.2], [0.4, 0.45, 0.27], [0.62, 0.5, 0.28], [0.82, 0.68, 0.2], [0.5, 0.72, 0.26]]) {
      const x = px * 240;
      const y = py * 110;
      const rad = pr * 240 * 0.6;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fillStyle = stops(g.createRadialGradient(x - rad * 0.2, y - rad * 0.4, rad * 0.1, x, y, rad), [[0, mix(hex, 0.7)], [1, hex]]);
      g.fill();
    }
  });
}

function cloudRow(ctx, time, hex, y, scale, speed, n, alpha) {
  const span = W + 300;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < n; i++) {
    const x = mod((i * span) / n + time * speed, span) - 270;
    ctx.drawImage(cloudSprite(hex), x, y + Math.sin(time * 0.3 + i * 2) * 4 + (i % 2) * 22 * scale, 240 * scale, 110 * scale);
  }
  ctx.globalAlpha = 1;
}

function drawHillSet(ctx, time, sets) {
  sets.forEach(([key, base, amp, freq, phase, c1, c2, sway]) => {
    ctx.drawImage(hillsLayer(key, base, amp, freq, phase, c1, c2), -60 + Math.sin(time * 0.12 + phase) * sway, 0);
  });
}

function starField(n, seed, maxY) {
  const rnd = rng(seed);
  return Array.from({ length: n }, () => ({ x: rnd() * W, y: rnd() * maxY, s: 0.6 + rnd() * 1.6, p: rnd() * 6.28 }));
}
const starCache = {};
function drawStars(ctx, time, name, n, seed, maxY, drift) {
  const stars = (starCache[name] ||= starField(n, seed, maxY));
  for (const s of stars) {
    const a = 0.45 + 0.45 * Math.sin(time * 1.3 + s.p); // slow twinkle
    const x = mod(s.x + time * drift, W);
    circle(ctx, x, s.y, s.s, `rgba(255,252,235,${a})`);
    if (s.s > 1.8) sparkle(ctx, x, s.y, s.s * 3.2, `rgba(255,255,255,${a * 0.6})`);
  }
}

function drawMeadow(ctx, time) {
  ctx.drawImage(skyLayer('meadow-sky', [[0, '#6ec6ff'], [0.6, '#bfe9ff'], [1, '#fff3d4']], (g) => {
    glow(g, 800, 90, 190, '255,236,150', 0.7);
    circle(g, 800, 90, 46, '#fff4b0');
    circle(g, 800, 90, 36, '#ffe46a');
  }), 0, 0);
  cloudRow(ctx, time, '#ffffff', 40, 0.7, 10, 4, 0.8);
  drawHillSet(ctx, time, [
    ['meadow-h1', 380, 26, 0.006, 0.5, '#8fdc8a', '#5cb86a', 18],
    ['meadow-h2', 430, 22, 0.009, 2.1, '#62c46a', '#3d9a52', 30],
    ['meadow-h3', 485, 14, 0.012, 4.0, '#46ae58', '#2d8645', 44],
  ]);
  ctx.drawImage(layer('meadow-front', W + 120, H, (g) => {
    const rnd = rng(11);
    g.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x = rnd() * (W + 120);
      const y = 470 + rnd() * 70;
      g.strokeStyle = rnd() < 0.5 ? '#2f8a47' : '#4cb35c';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (rnd() - 0.5) * 8, y - 9, x + (rnd() - 0.5) * 12, y - 16 - rnd() * 8);
      g.stroke();
    }
    const petals = ['#ff7eb6', '#ffd23f', '#ffffff', '#b45ae8'];
    for (let i = 0; i < 38; i++) {
      const x = rnd() * (W + 120);
      const y = 480 + rnd() * 55;
      const pc = petals[i % petals.length];
      g.strokeStyle = '#2f8a47';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y + 12);
      g.lineTo(x, y);
      g.stroke();
      for (let k = 0; k < 5; k++) circle(g, x + Math.cos((k / 5) * 6.28) * 5, y + Math.sin((k / 5) * 6.28) * 5, 3.6, pc);
      circle(g, x, y, 3, '#ffb400');
    }
  }), -60 + Math.sin(time * 0.12 + 5) * 52, 0);
}

function drawCloudsLevel(ctx, time) {
  ctx.drawImage(skyLayer('clouds-sky', [[0, '#9ad8ff'], [0.55, '#d5e6ff'], [1, '#ffe3f3']], (g) => glow(g, 480, 80, 330, '255,255,255', 0.45)), 0, 0);
  cloudRow(ctx, time, '#f1e6ff', 60, 1.5, 6, 3, 0.7);
  cloudRow(ctx, time, '#ffffff', 190, 1.1, 14, 4, 0.85);
  cloudRow(ctx, time, '#ffe8f6', 330, 1.7, 24, 3, 0.9);
  cloudRow(ctx, time, '#ffffff', 440, 2.2, 36, 3, 0.95);
}

function drawSunset(ctx, time) {
  ctx.drawImage(skyLayer('sunset-sky', [[0, '#d65fb0'], [0.45, '#ff8fa6'], [0.8, '#ffb878'], [1, '#ffe2a0']], (g) => {
    glow(g, 650, 340, 300, '255,230,160', 0.7);
    circle(g, 650, 340, 78, '#fff0b8');
    circle(g, 650, 340, 66, '#ffcf6a');
  }), 0, 0);
  cloudRow(ctx, time, '#ff9ccf', 70, 1.1, 8, 3, 0.85);
  cloudRow(ctx, time, '#ffd0a6', 150, 0.9, 14, 3, 0.85);
  cloudRow(ctx, time, '#c9f2e0', 230, 0.8, 20, 3, 0.8);
  drawHillSet(ctx, time, [
    ['sunset-h1', 380, 30, 0.005, 1.0, '#c0457f', '#8a2f78', 16],
    ['sunset-h2', 430, 26, 0.008, 3.0, '#8a2f78', '#5a2368', 28],
    ['sunset-h3', 485, 16, 0.011, 5.0, '#4d1e5e', '#2f1445', 42],
  ]);
}

function drawNight(ctx, time) {
  ctx.drawImage(skyLayer('night-sky', [[0, '#040a2a'], [0.6, '#16246a'], [1, '#3a3f92']], (g) => {
    glow(g, 790, 100, 170, '200,215,255', 0.4);
    circle(g, 790, 100, 44, '#f6f1d8');
    circle(g, 775, 88, 8, 'rgba(200,196,170,0.5)');
    circle(g, 806, 114, 6, 'rgba(200,196,170,0.5)');
    circle(g, 802, 80, 4, 'rgba(200,196,170,0.5)');
  }), 0, 0);
  drawStars(ctx, time, 'night', 90, 7, 360, 2);
  drawHillSet(ctx, time, [
    ['night-h1', 420, 26, 0.006, 0.8, '#1a2470', '#0e1550', 16],
    ['night-h2', 470, 20, 0.01, 2.6, '#101a58', '#070d38', 34],
  ]);
}

function drawAurora(ctx, time) {
  ctx.drawImage(skyLayer('aurora-sky', [[0, '#020816'], [0.6, '#0a2236'], [1, '#12204a']]), 0, 0);
  drawStars(ctx, time, 'aurora', 60, 21, 300, 1);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 3; k++) {
    const base = 130 + k * 55;
    const top = (x) => base + Math.sin(x * 0.008 + time * 0.35 + k * 2) * 42 + Math.sin(x * 0.02 - time * 0.25 + k) * 14;
    const depth = 130 + 30 * Math.sin(time * 0.4 + k);
    ctx.beginPath();
    for (let x = 0; x <= W; x += 16) ctx[x ? 'lineTo' : 'moveTo'](x, top(x));
    for (let x = W; x >= 0; x -= 16) ctx.lineTo(x, top(x) + depth * (0.7 + 0.3 * Math.sin(x * 0.01 + time * 0.5)));
    ctx.closePath();
    ctx.fillStyle = stops(ctx.createLinearGradient(0, base - 60, 0, base + depth + 40), [
      [0, 'rgba(160,90,255,0)'], [0.3, `rgba(160,90,255,${0.28 - k * 0.04})`], [0.65, `rgba(70,255,170,${0.4 - k * 0.07})`], [1, 'rgba(70,255,170,0)'],
    ]);
    ctx.fill();
  }
  ctx.restore();
  ctx.drawImage(layer('aurora-peaks', W + 120, H, (g) => {
    const rnd = rng(5);
    for (const [base, hgt, shade, snow] of [[420, 150, '#14284a', '#9fb8d8'], [480, 120, '#0b1a38', '#e8f2ff']]) {
      const xs = [];
      for (let x = -40; x < W + 160; x += 70 + rnd() * 50) xs.push([x, base - hgt * (0.5 + rnd() * 0.5)]);
      g.beginPath();
      g.moveTo(-40, H);
      xs.forEach(([x, y], i) => {
        g.lineTo(x, y);
        g.lineTo(x + 35, base + 10 - (i % 2) * 14);
      });
      g.lineTo(W + 160, H);
      g.closePath();
      g.fillStyle = shade;
      g.fill();
      for (const [x, y] of xs) {
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - 16, y + 26);
        g.lineTo(x - 5, y + 21);
        g.lineTo(x + 2, y + 30);
        g.lineTo(x + 10, y + 21);
        g.lineTo(x + 18, y + 26);
        g.closePath();
        g.fillStyle = snow;
        g.fill();
      }
    }
  }), -60 + Math.sin(time * 0.1) * 30, 0);
}

const SCENES = { meadow: drawMeadow, clouds: drawCloudsLevel, sunset: drawSunset, night: drawNight, aurora: drawAurora };

function drawBackground(ctx, theme, time) {
  (SCENES[theme] || drawMeadow)(ctx, time);
}

// Wind streaks travel in the wind's direction; the offset accumulates so a sign flip never teleports them.
let windShift = 0;
let lastTime = null;
function drawWind(ctx, wind, time) {
  const dt = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
  lastTime = time;
  if (!wind) return;
  windShift += wind * dt * 2;
  const dir = Math.sign(wind);
  const alpha = Math.min(1, Math.abs(wind) / 150) * 0.55;
  const rnd = rng(3);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const y = 40 + rnd() * (H - 80);
    const len = 40 + rnd() * 60;
    const x = mod(rnd() * (W + 200) + windShift * (0.7 + rnd() * 0.6), W + 200) - 100;
    ctx.strokeStyle = `rgba(255,255,255,${alpha * (0.5 + rnd() * 0.5)})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - dir * len * 0.5, y + Math.sin(i + time) * 5, x - dir * len, y);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- HUD, text and overlays ----
function heart(ctx, x, y, size, fill) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.35);
  ctx.bezierCurveTo(-size, -size * 0.3, -size * 0.4, -size, 0, -size * 0.4);
  ctx.bezierCurveTo(size * 0.4, -size, size, -size * 0.3, 0, size * 0.35);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

// maxWidth shrinks the font until the line fits, so long or translated strings stay inside their panel.
function text(ctx, str, x, y, size, align = 'center', fill = INK, maxWidth = Infinity) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  while (size > 10 && ctx.measureText(str).width > maxWidth) {
    size -= 1;
    ctx.font = `bold ${size}px system-ui, sans-serif`;
  }
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
}

const levelName = (strings, theme) => strings.levels?.[theme] ?? '';
const levelHint = (strings, theme) => strings.hints?.[theme] ?? '';

function overlay(ctx, lines) {
  ctx.fillStyle = 'rgba(30,16,50,0.55)';
  ctx.fillRect(0, 0, W, H);
  const h = 70 + lines.length * 46;
  const y = H / 2 - h / 2;
  panel(ctx, W / 2 - 320, y, 640, h, 32, stops(ctx.createLinearGradient(0, y, 0, y + h), [[0, 'rgba(120,70,170,0.92)'], [1, 'rgba(60,30,100,0.92)']]), 'rgba(255,255,255,0.55)');
  lines.forEach(([str, size], i) => text(ctx, str, W / 2, y + 64 + i * 46, size, 'center', '#fff', 640 - 64));
}

function drawHud(ctx, s, strings, theme) {
  panel(ctx, 12, 10, W - 24, 78, 26, 'rgba(255,255,255,0.86)', 'rgba(255,255,255,0.95)');
  for (let i = 0; i < MAX_HEARTS; i++) heart(ctx, 46 + i * 40, 46, 16, i < s.hearts ? '#ff3b7f' : 'rgba(120,90,130,0.3)');
  const name = levelName(strings, theme);
  text(ctx, `${strings.level} ${s.level}/${LEVELS.length}${name ? ` · ${name}` : ''}`, W / 2, 40, 22);
  text(ctx, `${strings.score}: ${s.score}`, W - 36, 46, 24, 'right');
  COLORS.forEach((color, i) => {
    const x = W / 2 - 105 + i * 35;
    const got = s.collected.includes(color);
    const g = ctx.createRadialGradient(x - 3, 64, 1, x, 68, 11);
    stops(g, [[0, mix(HEX[color], 0.6)], [1, HEX[color]]]);
    ctx.beginPath();
    ctx.arc(x, 68, 10, 0, Math.PI * 2);
    ctx.fillStyle = got ? g : 'rgba(255,255,255,0.45)';
    ctx.fill();
    ctx.strokeStyle = HEX[color];
    ctx.lineWidth = 2;
    ctx.stroke();
  });
}

function drawSelect(ctx, strings, chosen, time) {
  drawBackground(ctx, 'meadow', time);
  panel(ctx, W / 2 - 250, 22, 500, 108, 30, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.9)');
  text(ctx, strings.title, W / 2, 76, 44, 'center', '#e0218a');
  text(ctx, strings.choose, W / 2, 112, 22);
  CARDS.forEach((card, i) => {
    const on = i === chosen;
    if (on) glow(ctx, card.x + card.w / 2, card.y + card.h / 2, 230, '255,120,190', 0.45);
    panel(ctx, card.x, card.y, card.w, card.h, 28, stops(ctx.createLinearGradient(0, card.y, 0, card.y + card.h), [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,230,246,0.9)']]), on ? '#e0218a' : 'rgba(224,33,138,0.25)');
    if (on) {
      ctx.strokeStyle = '#e0218a';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    drawDog(ctx, card.id, card.x + card.w / 2, card.y + 120, 85, time + i);
    text(ctx, strings[card.id], card.x + card.w / 2, card.y + 250, 30);
    text(ctx, strings[`${card.id}Desc`], card.x + card.w / 2, card.y + 282, 16, 'center', INK, card.w - 32);
  });
}

export function render(ctx, s, strings, chosen, time) {
  if (s.status === 'select') return drawSelect(ctx, strings, chosen, time);
  const theme = LEVELS[s.level - 1]?.theme ?? 'meadow';
  drawBackground(ctx, theme, time);
  drawWind(ctx, s.wind || 0, time);
  s.clouds.forEach((c) => drawStorm(ctx, c, time));
  s.crystals.forEach((c) => drawCrystal(ctx, c, time));
  if (s.invulnerable <= 0 || Math.floor(time * 12) % 2 === 0) drawDog(ctx, s.character, s.dog.x, s.dog.y - 20, 40, time);
  drawHud(ctx, s, strings, theme);
  if (s.status === 'paused') overlay(ctx, [[strings.paused, 48], [strings.resume, 22]]);
  if (s.status === 'levelComplete') {
    const nextTheme = LEVELS[s.level]?.theme;
    const lines = [[strings.levelComplete, 48]];
    if (nextTheme && levelName(strings, nextTheme)) lines.push([levelName(strings, nextTheme), 30]);
    if (nextTheme && levelHint(strings, nextTheme)) lines.push([levelHint(strings, nextTheme), 20]);
    lines.push([strings.next, 22]);
    overlay(ctx, lines);
  }
  if (s.status === 'won') overlay(ctx, [[strings.won, 40], [`${strings.score}: ${s.score}`, 28], [strings.restart, 22]]);
  if (s.status === 'gameover') overlay(ctx, [[strings.gameover, 48], [`${strings.score}: ${s.score}`, 28], [strings.restart, 22]]);
}

// ---- Boot ----
function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const ctx = canvas.getContext('2d');
  let state = createGame({ random: Math.random, width: W, height: H });
  let chosen = 0;
  const keys = new Set();
  let pointerSide = 0; // -1 left, 1 right, 0 none
  let pausePressed = false;

  const confirm = () => {
    if (state.status === 'select') state = selectCharacter(state, CARDS[chosen].id);
    else if (state.status === 'levelComplete') state = nextLevel(state);
    else if (state.status === 'won' || state.status === 'gameover') state = selectCharacter(state, state.character);
  };
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    if (['arrowleft', 'arrowright', 'a', 'd', 'p', 'escape', 'enter', ' '].includes(k)) e.preventDefault();
    if (k === 'p' || k === 'escape') pausePressed = true;
    else if (k === 'enter') confirm();
    else if (state.status === 'select' && (k === 'arrowleft' || k === 'a')) chosen = 0;
    else if (state.status === 'select' && (k === 'arrowright' || k === 'd')) chosen = 1;
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); pointerSide = 0; });

  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    if (state.status === 'select') {
      const i = CARDS.findIndex((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h);
      if (i >= 0) { chosen = i; confirm(); }
    } else if (state.status === 'playing') {
      pointerSide = p.x < W / 2 ? -1 : 1;
      canvas.setPointerCapture?.(e.pointerId);
    } else if (state.status === 'paused') pausePressed = true;
    else confirm();
  });
  canvas.addEventListener('pointermove', (e) => { if (pointerSide) pointerSide = toCanvas(e).x < W / 2 ? -1 : 1; });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { pointerSide = 0; });

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    const input = {
      left: keys.has('arrowleft') || keys.has('a') || pointerSide < 0,
      right: keys.has('arrowright') || keys.has('d') || pointerSide > 0,
      pause: pausePressed,
    };
    pausePressed = false;
    state = step(state, input, dt);
    render(ctx, state, strings, chosen, now / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
