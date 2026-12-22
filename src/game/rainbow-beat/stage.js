// The neon concert behind Rainbow Beat: one palette per song, skyline, rig, speakers, crowd, board and note gems.
// The `paint*` pieces are static and meant for a baker (see art.js); the `draw*` ones are cheap enough per frame.
import { mix, circle, ellipse, stops, glow, sparkle } from '../dog.js';
import { roundRect, polygon, pseudo, vertical, withShadow, paintVignette, fitLabel, BODY_FONT } from '../art.js';

const TAU = Math.PI * 2;

// One per song, in SONGS order: cotton dusk, sea breeze, aurora.
export const STAGES = [
  { sky: ['#160a3a', '#4a1a6e', '#a23a86'], far: '#2b1052', near: '#1a0836', beams: ['255,120,200', '170,130,255', '255,190,120'], neon: '#ff6fc4', alt: '#b98cff', floor: '#33104f' },
  { sky: ['#04163a', '#0c4a6e', '#148a86'], far: '#082a4c', near: '#04182f', beams: ['90,230,255', '120,255,190', '150,170,255'], neon: '#4fe8ff', alt: '#7dffb8', floor: '#0a2c48' },
  { sky: ['#03041c', '#141a52', '#2a1c6a'], far: '#10123c', near: '#080a24', beams: ['110,255,170', '190,120,255', '80,200,255'], neon: '#6dffb0', alt: '#d08cff', floor: '#14123e', aurora: true },
];

// ---- Backdrop ----

function skyline(g, w, base, color, seed, minH, maxH, windows) {
  for (let x = -10, i = 0; x < w; i += 1) {
    const bw = 34 + pseudo(seed + i) * 46;
    const bh = minH + pseudo(seed + i * 3 + 1) * (maxH - minH);
    g.fillStyle = color;
    g.fillRect(x, base - bh, bw, bh + 200);
    if (pseudo(seed + i * 5) > 0.7) g.fillRect(x + bw / 2 - 1.5, base - bh - 22, 3, 22);
    for (let wy = base - bh + 8; wy < base - 8; wy += 13) {
      for (let wx = x + 6; wx < x + bw - 8; wx += 11) {
        if (pseudo(seed + wx * 0.37 + wy * 1.3) > 0.8) {
          g.fillStyle = windows;
          g.fillRect(wx, wy, 4, 6);
        }
      }
    }
    x += bw + 3;
  }
}

function truss(g, w, y, p) {
  g.strokeStyle = '#5b5578';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, y);
  g.lineTo(w, y);
  g.moveTo(0, y + 18);
  g.lineTo(w, y + 18);
  for (let x = 0; x < w; x += 24) {
    g.moveTo(x, y);
    g.lineTo(x + 12, y + 18);
    g.lineTo(x + 24, y);
  }
  g.stroke();
  for (let i = 0; i < 9; i += 1) {
    const x = 40 + i * 110;
    g.fillStyle = '#16122a';
    g.fillRect(x - 11, y + 18, 22, 14);
    glow(g, x, y + 34, 26, p.beams[i % 3], 0.8);
    ellipse(g, x, y + 33, 9, 4, '#fff6ff');
  }
}

// A speaker stack standing on the floor, `w` wide, two cabinets tall.
function speakers(g, x, base, w, p) {
  for (let k = 0; k < 2; k += 1) {
    const h = w * 1.3;
    const y = base - h * (k + 1) - k * 3;
    withShadow(g, { blur: 14, dy: 4 }, () => {
      roundRect(g, x, y, w, h, 7);
      g.fillStyle = vertical(g, y, y + h, [[0, '#2b2540'], [1, '#110d20']]);
      g.fill();
    });
    g.strokeStyle = mix(p.neon, 0, 0.55);
    g.lineWidth = 2;
    roundRect(g, x + 2, y + 2, w - 4, h - 4, 6);
    g.stroke();
    for (const [cy, r] of [[y + h * 0.27, w * 0.17], [y + h * 0.68, w * 0.32]]) {
      circle(g, x + w / 2, cy, r + 3, '#4c4468');
      circle(g, x + w / 2, cy, r, '#0b0814');
      circle(g, x + w / 2, cy, r * 0.62, '#241d3a');
      circle(g, x + w / 2, cy, r * 0.24, mix(p.alt, -0.2));
      ellipse(g, x + w / 2 - r * 0.3, cy - r * 0.42, r * 0.3, r * 0.12, 'rgba(255,255,255,0.3)', -0.5);
    }
  }
}

function ribbons(g, w) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const [y, rgb, seed] of [[150, '90,255,170', 1], [200, '150,110,255', 3], [120, '80,210,255', 6]]) {
    for (let x = 0; x < w; x += 6) {
      const wave = y + Math.sin(x * 0.011 + seed) * 34 + Math.sin(x * 0.031 + seed * 2) * 12;
      const tall = 46 + pseudo(seed + x) * 44;
      const f = g.createLinearGradient(0, wave - tall, 0, wave + 10);
      stops(f, [[0, `rgba(${rgb},0)`], [0.85, `rgba(${rgb},0.11)`], [1, `rgba(${rgb},0)`]]);
      g.fillStyle = f;
      g.fillRect(x, wave - tall, 6, tall + 10);
    }
  }
  g.restore();
}

export function paintStage(g, w, h, index) {
  const p = STAGES[index];
  const horizon = 392;
  g.fillStyle = vertical(g, 0, horizon, [[0, p.sky[0]], [0.62, p.sky[1]], [1, p.sky[2]]]);
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 80; i += 1) sparkle(g, pseudo(i + index) * w, pseudo(i + 90) * 230, 1 + pseudo(i + 200) * 3, `rgba(255,255,255,${(0.25 + pseudo(i + 7) * 0.55).toFixed(2)})`);
  if (p.aurora) ribbons(g, w);
  if (index === 0) {
    glow(g, 820, 120, 90, '255,210,240', 0.5);
    circle(g, 820, 120, 30, '#ffeaf8');
    circle(g, 832, 112, 27, p.sky[1]);
  }
  skyline(g, w, horizon - 20, p.far, 11, 40, 150, 'rgba(255,225,160,0.55)');
  skyline(g, w, horizon, p.near, 47, 20, 90, mix(p.alt, 0.3, 0.6));
  glow(g, w / 2, horizon, 420, p.beams[0], 0.35);
  // glossy stage floor running back to the horizon
  g.fillStyle = vertical(g, horizon, h, [[0, p.floor], [1, '#07030f']]);
  g.fillRect(0, horizon, w, h - horizon);
  g.strokeStyle = mix(p.neon, 0, 0.3);
  g.lineWidth = 1.5;
  g.beginPath();
  for (let i = -9; i <= 9; i += 1) {
    g.moveTo(w / 2 + i * 70, horizon);
    g.lineTo(w / 2 + i * 210, h);
  }
  for (const dy of [14, 36, 70, 118]) {
    g.moveTo(0, horizon + dy);
    g.lineTo(w, horizon + dy);
  }
  g.stroke();
  g.fillStyle = p.neon;
  g.fillRect(0, horizon - 2, w, 3);
  truss(g, w, 2, p);
  paintVignette(g, w, h, '4,1,14', 0.55);
}

export function paintSpeakers(g, p, list) {
  for (const [x, base, w] of list) speakers(g, x, base, w, p);
}

// ---- Light beams ----

export function paintBeam(g, rgb) {
  const f = g.createLinearGradient(0, 0, 0, 520);
  stops(f, [[0, `rgba(${rgb},0.85)`], [1, `rgba(${rgb},0)`]]);
  polygon(g, [[62, 0], [78, 0], [140, 520], [0, 520]], f);
  polygon(g, [[66, 0], [74, 0], [96, 520], [44, 520]], f);
}

// ---- Crowd ----

// Heads with puppy ears along the bottom edge between x0 and x1.
export function paintCrowd(g, x0, x1, y, p, seed) {
  for (let row = 0; row < 2; row += 1) {
    const color = row ? '#070310' : mix(p.near, -0.15);
    for (let x = x0 + row * 19, i = 0; x < x1; i += 1, x += 38 + pseudo(seed + i) * 10) {
      const r = 15 + pseudo(seed + i * 3 + row) * 7;
      const hy = y + row * 22 + pseudo(seed + i * 5 + row) * 10;
      circle(g, x, hy, r, color);
      ellipse(g, x - r * 0.85, hy - r * 0.45, r * 0.38, r * 0.62, color, -0.6);
      ellipse(g, x + r * 0.85, hy - r * 0.45, r * 0.38, r * 0.62, color, 0.6);
      ellipse(g, x, hy + r * 2, r * 1.5, r * 1.6, color);
      g.strokeStyle = mix(p.neon, 0, 0.45);
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x, hy, r - 0.5, Math.PI * 1.2, Math.PI * 1.75);
      g.stroke();
    }
  }
}

// Raised paws swaying with the beat; `sway` is 0 under reduced motion.
export function drawPaws(ctx, x0, x1, y, p, sway, seed) {
  ctx.lineCap = 'round';
  for (let x = x0 + 22, i = 0; x < x1 - 6; i += 1, x += 62 + pseudo(seed + i) * 26) {
    const lean = Math.sin(sway * Math.PI + i * 1.9) * (sway ? 0.28 : 0) + (i % 2 ? 0.12 : -0.12);
    const len = 34 + pseudo(seed + i * 9) * 20;
    const px = x + Math.sin(lean) * len;
    const py = y - Math.cos(lean) * len;
    ctx.beginPath();
    ctx.moveTo(x, y + 26);
    ctx.lineTo(px, py);
    ctx.strokeStyle = '#0d0719';
    ctx.lineWidth = 11;
    ctx.stroke();
    circle(ctx, px, py, 10, '#0d0719');
    for (const [dx, dy] of [[-8, -8], [0, -12], [8, -8]]) circle(ctx, px + dx, py + dy, 4.4, '#0d0719');
    circle(ctx, px, py + 1, 3.6, i % 2 ? p.neon : p.alt); // pad with a glow stick colour
  }
}

// ---- Podium ----

// A lit drum seen slightly from above; the top ellipse is centred on (cx, y).
export function paintPodium(g, cx, y, rx, p, floor) {
  const h = Math.max(14, floor - y);
  ellipse(g, cx, y + h + 6, rx * 1.3, 18, mix(p.neon, 0, 0.22));
  g.fillStyle = stops(g.createLinearGradient(cx - rx, 0, cx + rx, 0), [[0, '#140c28'], [0.35, '#4a3a78'], [1, '#100a20']]);
  g.fillRect(cx - rx, y, rx * 2, h);
  ellipse(g, cx, y + h, rx, 15, '#1c1136');
  for (let i = 0; i < 9; i += 1) {
    const x = cx - rx + 9 + i * ((rx * 2 - 18) / 8);
    circle(g, x, y + Math.min(h - 3, 24), 3, i % 2 ? p.neon : p.alt);
  }
  ellipse(g, cx, y, rx, 17, p.neon);
  ellipse(g, cx, y, rx - 4, 13.5, '#2a1a4e');
  glow(g, cx, y, rx * 0.8, '255,255,255', 0.35);
  ellipse(g, cx - rx * 0.25, y - 4, rx * 0.4, 3, 'rgba(255,255,255,0.35)');
}

// ---- Lane board ----

// Dark glass board: `lanes` of width `laneW` from x0, receptors on hitY, key letters below.
export function paintBoard(g, { x0, laneW, lanes, hitY, h, colors, keys, p }) {
  const width = lanes * laneW;
  const x1 = x0 + width;
  withShadow(g, { blur: 30, dy: 0, color: mix(p.neon, 0, 0.7) }, () => {
    roundRect(g, x0 - 12, 8, width + 24, h - 16, 22);
    g.fillStyle = 'rgba(10,6,24,0.94)';
    g.fill();
  });
  for (let l = 0; l < lanes; l += 1) {
    const x = x0 + l * laneW;
    g.fillStyle = vertical(g, 0, h, [[0, mix(colors[l], -0.3, 0.04)], [0.75, mix(colors[l], -0.2, 0.2)], [1, mix(colors[l], -0.4, 0.34)]]);
    g.fillRect(x + 4, 14, laneW - 8, h - 28);
    g.fillStyle = mix(colors[l], 0.1, 0.5);
    g.fillRect(x + 4, 14, 1.5, h - 28);
    g.fillRect(x + laneW - 5.5, 14, 1.5, h - 28);
  }
  polygon(g, [[x0 + 30, 14], [x0 + 110, 14], [x0 + 20, h - 14], [x0 - 2, h - 14], [x0 - 2, 90]], 'rgba(255,255,255,0.035)');
  // hit line
  g.fillStyle = 'rgba(255,255,255,0.2)';
  g.fillRect(x0, hitY - 5, width, 10);
  g.fillStyle = '#ffffff';
  g.fillRect(x0, hitY - 1.5, width, 3);
  for (let l = 0; l < lanes; l += 1) {
    const cx = x0 + l * laneW + laneW / 2;
    glow(g, cx, hitY, 48, '255,255,255', 0.12);
    circle(g, cx, hitY, 33, '#0d0820');
    g.beginPath();
    g.arc(cx, hitY, 31, 0, TAU);
    g.strokeStyle = colors[l];
    g.lineWidth = 6;
    g.stroke();
    g.beginPath();
    g.arc(cx, hitY, 23, 0, TAU);
    g.strokeStyle = 'rgba(255,255,255,0.4)';
    g.lineWidth = 2;
    g.stroke();
    if (keys[l]) {
      roundRect(g, cx - 17, hitY + 41, 34, 30, 8);
      g.fillStyle = '#1d1438';
      g.fill();
      g.strokeStyle = colors[l];
      g.lineWidth = 2;
      g.stroke();
      fitLabel(g, keys[l], cx, hitY + 57, 20, '#ffffff', { font: BODY_FONT, weight: 800 });
    }
  }
  // side rails with lamps
  for (const x of [x0 - 8, x1 + 8]) {
    g.fillStyle = p.neon;
    g.fillRect(x - 1.5, 24, 3, h - 48);
    for (let y = 40; y < h - 30; y += 34) {
      glow(g, x, y, 10, '255,255,255', 0.7);
      circle(g, x, y, 2.6, '#ffffff');
    }
  }
}

// ---- Notes ----

// Each lane has its own gem outline, so the lane reads by shape as well as colour.
const GEMS = [
  [[0, -32], [30, 0], [0, 32], [-30, 0]],
  [[-16, -27], [16, -27], [31, 0], [16, 27], [-16, 27], [-31, 0]],
  [[0, -32], [30, -10], [19, 27], [-19, 27], [-30, -10]],
  [[-14, -30], [14, -30], [30, -14], [30, 14], [14, 30], [-14, 30], [-30, 14], [-30, -14]],
];

export const NOTE_BOX = { w: 100, h: 180, x: 50, y: 126 }; // sprite size and where the gem's centre sits in it

// A luminous gem with its tail trailing upward (it falls), and the key letter on its face.
export function paintNote(g, lane, color, key) {
  const { x, y } = NOTE_BOX;
  const tail = g.createLinearGradient(0, 0, 0, y);
  stops(tail, [[0, mix(color, 0.2, 0)], [1, mix(color, 0.2, 0.75)]]);
  polygon(g, [[x - 3, 4], [x + 3, 4], [x + 20, y], [x - 20, y]], tail);
  polygon(g, [[x - 1, 30], [x + 1, 30], [x + 6, y], [x - 6, y]], 'rgba(255,255,255,0.45)');
  g.save();
  g.translate(x, y);
  glow(g, 0, 0, 48, '255,255,255', 0.4);
  const pts = GEMS[lane];
  withShadow(g, { blur: 14, dy: 0, color }, () => polygon(g, pts, color));
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const light = -(a[1] + b[1]) / 64 - (a[0] + b[0]) / 160;
    polygon(g, [a, b, [b[0] * 0.62, b[1] * 0.62], [a[0] * 0.62, a[1] * 0.62]], mix(color, light * 0.6));
  });
  polygon(g, pts.map(([px, py]) => [px * 0.62, py * 0.62]), mix(color, -0.12));
  polygon(g, pts);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.5;
  g.stroke();
  if (key) fitLabel(g, key, 0, 1, 21, '#ffffff', { weight: 900, outline: mix(color, -0.7), outlineWidth: 4 });
  else circle(g, 0, 0, 7, '#ffffff');
  sparkle(g, -12, -14, 8, '#ffffff');
  g.restore();
}
