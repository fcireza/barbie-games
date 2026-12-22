// The painter's atelier behind Color Workshop: room, easel, pots, glass bowl and paint strokes.
// The `paint*` pieces are static and meant for a baker (see art.js); the `draw*` ones are cheap enough per frame.
import { mix, circle, ellipse, stops, glow, sparkle } from '../dog.js';
import { roundRect, polygon, pseudo, vertical, withShadow, paintShafts, paintVignette, paintCloud } from '../art.js';

const TAU = Math.PI * 2;
const PAINTS = ['#e63946', '#ff8c1a', '#ffd23f', '#3cc46a', '#2f6fe0', '#a24bd6', '#ff5fa8'];

// ---- Room ----

function planks(g, w, h) {
  g.fillStyle = vertical(g, 0, h, [[0, '#7a4528'], [0.55, '#9c5f36'], [1, '#6d3d24']]);
  g.fillRect(0, 0, w, h);
  for (let i = 0, x = 0; x < w; i += 1) {
    const pw = 52 + pseudo(i) * 26;
    g.fillStyle = `rgba(${pseudo(i + 9) > 0.5 ? '255,214,160' : '40,15,5'},${0.05 + pseudo(i + 4) * 0.08})`;
    g.fillRect(x, 0, pw, h);
    g.fillStyle = 'rgba(40,14,4,0.55)';
    g.fillRect(x, 0, 2.5, h);
    g.fillStyle = 'rgba(255,220,170,0.18)';
    g.fillRect(x + 2.5, 0, 1.5, h);
    g.strokeStyle = 'rgba(52,20,6,0.22)';
    g.lineWidth = 1.2;
    for (let k = 0; k < 4; k += 1) {
      const gx = x + 8 + pseudo(i * 7 + k) * (pw - 16);
      g.beginPath();
      g.moveTo(gx, 0);
      g.bezierCurveTo(gx + 7, h * 0.3, gx - 8, h * 0.62, gx + 3, h);
      g.stroke();
    }
    const ky = 40 + pseudo(i + 33) * (h - 80);
    ellipse(g, x + pw * 0.55, ky, 5, 9, 'rgba(52,20,6,0.35)');
    x += pw;
  }
}

// A tall arched window with a garden beyond.
function windowPane(g, x, y, w, h) {
  const arch = (inset) => {
    const r = w / 2 - inset;
    g.beginPath();
    g.moveTo(x + inset, y + h - inset);
    g.lineTo(x + inset, y + w / 2);
    g.arc(x + w / 2, y + w / 2, r, Math.PI, TAU);
    g.lineTo(x + w - inset, y + h - inset);
    g.closePath();
  };
  withShadow(g, { blur: 18, dy: 6, color: 'rgba(30,10,0,0.55)' }, () => {
    arch(-14);
    g.fillStyle = '#f4dcb4';
    g.fill();
  });
  g.save();
  arch(0);
  g.clip();
  g.fillStyle = vertical(g, y, y + h, [[0, '#57a9e8'], [0.6, '#a8def5'], [1, '#ffe9c4']]);
  g.fillRect(x, y, w, h);
  glow(g, x + w * 0.2, y + h * 0.2, w * 0.5, '255,240,190', 0.9);
  paintCloud(g, x + w * 0.72, y + h * 0.3, 34, { seed: 4, alpha: 0.92 });
  paintCloud(g, x + w * 0.3, y + h * 0.5, 24, { seed: 9, alpha: 0.8 });
  for (const [dy, col, seed] of [[56, '#7cc48a', 1], [32, '#4f9f62', 5]]) {
    for (let i = 0; i < 12; i += 1) circle(g, x + (i / 11) * w, y + h - dy + pseudo(seed + i) * 22 + 14, 24 + pseudo(seed + i * 3) * 18, col);
    g.fillStyle = col;
    g.fillRect(x, y + h - dy + 26, w, dy);
  }
  for (let i = 0; i < 26; i += 1) circle(g, x + pseudo(i + 2) * w, y + h - 6 - pseudo(i + 50) * 32, 2.6, ['#ff7cc4', '#fff2a8', '#ffffff'][i % 3]);
  polygon(g, [[x + w * 0.56, y], [x + w * 0.7, y], [x + w * 0.3, y + h], [x + w * 0.16, y + h]], 'rgba(255,255,255,0.14)');
  g.restore();
  // frame and glazing bars
  g.strokeStyle = '#f4dcb4';
  g.lineWidth = 7;
  g.beginPath();
  for (const fx of [1 / 3, 2 / 3]) {
    g.moveTo(x + w * fx, y + 12);
    g.lineTo(x + w * fx, y + h);
  }
  g.moveTo(x, y + h * 0.56);
  g.lineTo(x + w, y + h * 0.56);
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#a9743f';
  arch(0);
  g.stroke();
}

export function splat(g, x, y, r, color, seed) {
  circle(g, x, y, r, color);
  for (let i = 0; i < 9; i += 1) {
    const a = pseudo(seed + i) * TAU;
    const d = r * (0.85 + pseudo(seed + i * 5) * 1.1);
    circle(g, x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.1 + pseudo(seed + i * 11) * 0.22), color);
  }
  for (let i = 0; i < 3; i += 1) circle(g, x + (i - 1) * r * 0.5, y + r * 0.4, r * 0.42, color);
}

function jar(g, x, base, w, h, color, brushes = 0) {
  for (let i = 0; i < brushes; i += 1) {
    const a = (i - (brushes - 1) / 2) * 0.24;
    const tx = x + Math.sin(a) * (h + 34);
    const ty = base - Math.cos(a) * (h + 34);
    g.lineCap = 'round';
    g.strokeStyle = ['#d98b3a', '#c25b7c', '#4d86b8', '#e8c07a'][i % 4];
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(x, base - h * 0.5);
    g.lineTo(tx, ty);
    g.stroke();
    ellipse(g, tx + Math.sin(a) * 8, ty - Math.cos(a) * 8, 4.5, 11, PAINTS[(i * 2 + brushes) % PAINTS.length], a);
  }
  ellipse(g, x, base + 1, w * 0.62, 4, 'rgba(30,10,0,0.4)');
  roundRect(g, x - w / 2, base - h, w, h, 7);
  g.fillStyle = 'rgba(214,240,255,0.35)';
  g.fill();
  if (color) {
    roundRect(g, x - w / 2 + 2, base - h * 0.62, w - 4, h * 0.62 - 2, 5);
    g.fillStyle = color;
    g.fill();
  }
  g.strokeStyle = 'rgba(240,252,255,0.8)';
  g.lineWidth = 1.5;
  roundRect(g, x - w / 2, base - h, w, h, 7);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.5)';
  g.fillRect(x - w / 2 + 4, base - h + 6, 3, h - 14);
  g.fillStyle = '#c9a06a';
  g.fillRect(x - w / 2 - 1, base - h - 4, w + 2, 6);
}

function shelf(g, x, y, w, depth = 12) {
  withShadow(g, { blur: 10, dy: 8, color: 'rgba(30,10,0,0.55)' }, () => {
    g.fillStyle = vertical(g, y, y + depth, [[0, '#d99a58'], [0.35, '#b3743c'], [1, '#7c4a24']]);
    g.fillRect(x, y, w, depth);
  });
  g.fillStyle = 'rgba(255,232,190,0.7)';
  g.fillRect(x, y, w, 2);
  for (const bx of [x + 16, x + w - 24]) polygon(g, [[bx, y + depth], [bx + 8, y + depth], [bx + 8, y + depth + 18]], '#5f371b');
}

// The workbench: a lit top surface from `y` and its front down to the bottom edge.
function bench(g, w, h, y) {
  g.fillStyle = 'rgba(30,10,0,0.3)';
  g.fillRect(0, y - 8, w, 8);
  g.fillStyle = vertical(g, y, y + 44, [[0, '#c98a4c'], [1, '#e8ae68']]);
  g.fillRect(0, y, w, 44);
  g.fillStyle = vertical(g, y + 44, h, [[0, '#8d5229'], [1, '#4e2a15']]);
  g.fillRect(0, y + 44, w, h - y - 44);
  g.fillStyle = '#ffdca6';
  g.fillRect(0, y + 43, w, 3);
  g.strokeStyle = 'rgba(70,32,8,0.28)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 26; i += 1) {
    const x = pseudo(i + 3) * w;
    const py = y + 4 + pseudo(i + 30) * (h - y - 8);
    g.beginPath();
    g.moveTo(x, py);
    g.quadraticCurveTo(x + 40, py - 3, x + 60 + pseudo(i) * 90, py + 1);
    g.stroke();
  }
}

function hangingPalette(g, x, y) {
  withShadow(g, { blur: 10, dy: 6, color: 'rgba(30,10,0,0.5)' }, () => ellipse(g, x, y, 52, 38, '#e2b276', -0.25));
  circle(g, x + 22, y + 10, 9, '#8d5a32');
  [[-30, -6], [-16, -22], [6, -25], [28, -16], [-28, 14], [-8, 22]].forEach(([dx, dy], i) => {
    circle(g, x + dx, y + dy, 8, PAINTS[i]);
    circle(g, x + dx - 2.5, y + dy - 2.5, 2.4, 'rgba(255,255,255,0.7)');
  });
  circle(g, x, y - 44, 3, '#3d2110');
}

// Wooden easel holding a linen canvas in `r`; its legs reach down to `floor`.
export function paintEasel(g, r, floor) {
  const cx = r.x + r.w / 2;
  g.lineCap = 'round';
  for (const [x0, x1] of [[cx - 70, r.x + 20], [cx + 70, r.x + r.w - 20], [cx, cx]]) {
    g.strokeStyle = '#5c3218';
    g.lineWidth = 15;
    g.beginPath();
    g.moveTo(x0, r.y + 30);
    g.lineTo(x1, floor);
    g.stroke();
    g.strokeStyle = '#b87a42';
    g.lineWidth = 8;
    g.stroke();
  }
  withShadow(g, { blur: 22, dy: 10, color: 'rgba(30,10,0,0.55)' }, () => {
    roundRect(g, r.x, r.y, r.w, r.h, 8);
    g.fillStyle = '#c98d50';
    g.fill();
  });
  g.fillStyle = vertical(g, r.y, r.y + r.h, [[0, '#fffaf0'], [1, '#f6e7cd']]);
  g.fillRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16);
  g.fillStyle = 'rgba(150,110,60,0.07)';
  for (let x = r.x + 9; x < r.x + r.w - 9; x += 5) g.fillRect(x, r.y + 8, 1, r.h - 16);
  for (let y = r.y + 9; y < r.y + r.h - 9; y += 5) g.fillRect(r.x + 8, y, r.w - 16, 1);
  g.strokeStyle = '#7c4a24';
  g.lineWidth = 2;
  g.strokeRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16);
  // ledge
  g.fillStyle = vertical(g, r.y + r.h - 4, r.y + r.h + 10, [[0, '#d99a58'], [1, '#7c4a24']]);
  g.fillRect(r.x - 8, r.y + r.h - 4, r.w + 16, 14);
  for (const [dx, col, sd] of [[26, '#e63946', 1], [r.w - 30, '#2f6fe0', 7]]) splat(g, r.x + dx, r.y + r.h + 2, 4, col, sd);
}

const SHELF_Y = 256; // the pot shelf: pots rest their base here

// kind: 'play' (window, pot shelf, bench), 'select' and 'won' (window and bench only, calmer).
export function paintAtelier(g, w, h, kind) {
  planks(g, w, h);
  if (kind === 'play') {
    windowPane(g, 62, -40, 456, 300);
    bench(g, w, h, 396);
    shelf(g, 36, SHELF_Y, 512, 34);
    shelf(g, -6, 366, 132);
    jar(g, 28, 366, 34, 46, '#3cc46a');
    jar(g, 78, 366, 40, 40, null, 4);
    hangingPalette(g, 498, 346);
    for (const [x, y, r, c, s] of [[150, 380, 8, '#ff5fa8', 2], [446, 312, 6, '#3cc46a', 8], [556, 118, 9, '#ffd23f', 13], [40, 232, 10, '#2f6fe0', 21]]) splat(g, x, y, r, c, s);
    jar(g, 40, 500, 30, 60, '#ff8c1a', 3);
    jar(g, 548, 438, 34, 44, '#a24bd6', 3);
    for (const [x, y, r, c, s] of [[150, 428, 7, '#2f6fe0', 31], [446, 428, 9, '#e63946', 41], [530, 510, 8, '#ffd23f', 5], [60, 522, 6, '#ff5fa8', 17], [920, 520, 10, '#3cc46a', 23]]) {
      g.save();
      g.translate(x, y);
      g.scale(1.5, 0.55);
      splat(g, 0, 0, r, c, s);
      g.restore();
    }
  } else {
    windowPane(g, 250, -60, 460, 440);
    shelf(g, 18, 190, 170);
    shelf(g, w - 188, 190, 170);
    jar(g, 56, 190, 40, 56, '#ff5fa8');
    jar(g, 118, 190, 46, 50, null, 5);
    jar(g, w - 130, 190, 46, 50, null, 4);
    jar(g, w - 60, 190, 38, 60, '#2f6fe0');
    hangingPalette(g, 110, 300);
    for (const [x, y, r, c, s] of [[858, 290, 16, '#ffd23f', 2], [906, 340, 9, '#e63946', 8], [210, 90, 10, '#3cc46a', 3]]) splat(g, x, y, r, c, s);
    bench(g, w, h, 448);
  }
  paintShafts(g, w, h, { rgb: '255,232,180', alpha: 0.17, count: 4, lean: 0.55, seed: 8 });
  paintVignette(g, w, h, '40,14,4', 0.5);
}

// ---- Pots ----

// A glazed ceramic pot of paint centred on (x, y): body from y-20 to y+46, about 100 wide.
export function paintPot(g, x, y, color) {
  const r = 46;
  const body = () => {
    g.beginPath();
    g.moveTo(x - r, y - 18);
    g.bezierCurveTo(x - r - 7, y + 6, x - r + 2, y + 40, x - r + 18, y + 46);
    g.quadraticCurveTo(x, y + 52, x + r - 18, y + 46);
    g.bezierCurveTo(x + r - 2, y + 40, x + r + 7, y + 6, x + r, y - 18);
    g.closePath();
  };
  ellipse(g, x, y + 48, r + 2, 7, 'rgba(30,10,0,0.45)');
  body();
  g.fillStyle = stops(g.createLinearGradient(x - r, 0, x + r, 0), [[0, '#b9a593'], [0.28, '#fffaf1'], [0.6, '#f1e4d4'], [1, '#9c8674']]);
  g.fill();
  g.save();
  body();
  g.clip();
  // paint running over the lip, and a dab of it on the belly
  g.beginPath();
  g.moveTo(x - r - 8, y - 22);
  g.lineTo(x + r + 8, y - 22);
  g.lineTo(x + r + 8, y - 2);
  g.bezierCurveTo(x + 40, y + 6, x + 38, y - 10, x + 30, y - 2);
  g.bezierCurveTo(x + 27, y + 30, x + 14, y + 30, x + 14, y - 2);
  g.bezierCurveTo(x + 8, y - 10, x, y + 2, x - 8, y - 4);
  g.bezierCurveTo(x - 12, y + 12, x - 23, y + 12, x - 24, y - 3);
  g.bezierCurveTo(x - 32, y - 10, x - 38, y + 8, x - r - 8, y);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  splat(g, x - 4, y + 29, 9, color, x);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  roundRect(g, x - r + 12, y - 2, 7, 38, 3.5);
  g.fill();
  g.restore();
  body();
  g.strokeStyle = 'rgba(52,22,10,0.65)';
  g.lineWidth = 2;
  g.stroke();
  // lip and the paint inside
  ellipse(g, x, y - 19, r + 3, 15, '#fffaf1');
  ellipse(g, x, y - 19, r - 4, 11, mix(color, -0.3));
  ellipse(g, x, y - 17, r - 7, 9, color);
  ellipse(g, x - 14, y - 19, 13, 3.4, 'rgba(255,255,255,0.65)', -0.12);
  circle(g, x + 14, y - 16, 2.4, 'rgba(255,255,255,0.7)');
  g.beginPath();
  g.ellipse(x, y - 19, r + 3, 15, 0, 0, TAU);
  g.stroke();
}

// ---- Glass bowl ----

function bowlShape(g, b) {
  g.beginPath();
  g.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI);
  g.closePath();
}

// Behind the liquid: foot, back of the rim and a faint tint.
export function paintBowlBack(g, b) {
  ellipse(g, b.x, b.y + b.ry + 4, b.rx * 0.78, 11, 'rgba(30,10,0,0.4)');
  ellipse(g, b.x, b.y + b.ry - 1, 50, 9, 'rgba(225,246,255,0.65)');
  bowlShape(g, b);
  g.fillStyle = vertical(g, b.y, b.y + b.ry, [[0, 'rgba(230,248,255,0.2)'], [1, 'rgba(190,226,250,0.34)']]);
  g.fill();
  g.beginPath();
  g.ellipse(b.x, b.y, b.rx, 20, 0, Math.PI, TAU);
  g.strokeStyle = 'rgba(235,250,255,0.75)';
  g.lineWidth = 3;
  g.stroke();
}

// In front of the liquid: glass thickness, rim and reflections.
export function paintBowlFront(g, b) {
  g.lineCap = 'round';
  g.beginPath();
  g.ellipse(b.x, b.y, b.rx - 2, b.ry - 2, 0, 0, Math.PI);
  g.strokeStyle = 'rgba(200,235,255,0.5)';
  g.lineWidth = 7;
  g.stroke();
  g.beginPath();
  g.ellipse(b.x, b.y, b.rx, b.ry, 0, 0, Math.PI);
  g.strokeStyle = 'rgba(245,253,255,0.95)';
  g.lineWidth = 2.5;
  g.stroke();
  for (const [scale, from, to, width, alpha] of [[0.86, 0.6, 0.92, 9, 0.6], [0.86, 0.5, 0.54, 9, 0.6], [0.9, 0.1, 0.24, 5, 0.45]]) {
    g.beginPath();
    g.ellipse(b.x, b.y - 2, b.rx * scale, b.ry * scale, 0, Math.PI * from, Math.PI * to);
    g.strokeStyle = `rgba(255,255,255,${alpha})`;
    g.lineWidth = width;
    g.stroke();
  }
  g.beginPath();
  g.ellipse(b.x, b.y, b.rx, 20, 0, 0, Math.PI);
  g.strokeStyle = 'rgba(245,253,255,0.95)';
  g.lineWidth = 4;
  g.stroke();
  sparkle(g, b.x - b.rx + 30, b.y + 14, 9, '#ffffff');
}

// The liquid at `level` units above the bowl's floor. `swirl` is its turning angle, `ripple` 0..1 rings the surface.
export function drawLiquid(ctx, b, level, color, swirl, ripple) {
  const top = b.y + b.ry - level;
  const k = (top - b.y) / b.ry;
  const half = b.rx * Math.sqrt(Math.max(0, 1 - k * k)) - 3;
  if (half <= 0) return;
  const tall = 20 * (half / b.rx) + ripple * 4;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(b.x, b.y, b.rx - 4, b.ry - 4, 0, 0, Math.PI);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(b.x - b.rx, top, b.rx * 2, level);
  ctx.fillStyle = 'rgba(40,10,60,0.2)';
  ctx.fillRect(b.x - b.rx, top + level * 0.55, b.rx * 2, level * 0.45);
  ctx.restore();
  ellipse(ctx, b.x, top, half, tall, mix(color, 0.3));
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    const r = 0.72 - i * 0.22;
    const a = swirl + i * 2.2;
    ctx.beginPath();
    ctx.ellipse(b.x, top, half * r, tall * r, 0, a, a + 2.4);
    ctx.strokeStyle = i === 1 ? mix(color, -0.25, 0.7) : 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  if (ripple > 0) {
    ctx.beginPath();
    ctx.ellipse(b.x, top, half * (0.2 + (1 - ripple) * 0.8), tall * (0.2 + (1 - ripple) * 0.8), 0, 0, TAU);
    ctx.strokeStyle = `rgba(255,255,255,${ripple * 0.9})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

// A falling or flying drop of paint, pointed end away from where it is heading.
export function drawDrop(ctx, x, y, r, color, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -r * 2.2);
  ctx.quadraticCurveTo(r * 1.1, -r * 0.4, r, r * 0.1);
  ctx.arc(0, r * 0.1, r, 0, Math.PI);
  ctx.quadraticCurveTo(-r * 1.1, -r * 0.4, 0, -r * 2.2);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(52,22,10,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  circle(ctx, -r * 0.35, -r * 0.15, r * 0.28, 'rgba(255,255,255,0.8)');
  ctx.restore();
}

// One rainbow arc as a thick wet brush stroke; `seed` keeps its end drips where they are.
export function drawStroke(ctx, cx, cy, r, width, color, seed) {
  const arc = (radius, w, style, from = Math.PI, to = TAU) => {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, from, to);
    ctx.lineWidth = w;
    ctx.strokeStyle = style;
    ctx.stroke();
  };
  ctx.lineCap = 'butt';
  arc(r, width + 0.6, color);
  arc(r - width * 0.34, width * 0.26, mix(color, -0.28, 0.75));
  arc(r + width * 0.18, width * 0.16, 'rgba(255,255,255,0.55)', Math.PI * (1.08 + pseudo(seed) * 0.1), Math.PI * (1.45 + pseudo(seed + 3) * 0.1));
  arc(r + width * 0.18, width * 0.16, 'rgba(255,255,255,0.45)', Math.PI * 1.6, Math.PI * (1.82 + pseudo(seed + 5) * 0.1));
  for (const dir of [-1, 1]) {
    const x = cx + dir * r;
    circle(ctx, x, cy, width / 2, color);
    if (pseudo(seed + dir * 7) > 0.45) drawDrop(ctx, x + dir, cy + width * 0.7, width * 0.2, color);
  }
}
