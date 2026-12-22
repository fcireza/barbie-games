// Cloud Glide scenery, stone pillars, stars and panels. Canvas code only, no DOM at import time.
// Everything with gradients is painted once through the art.js baker and blitted every frame.
import { mix, circle, ellipse, glow, sparkle } from '../dog.js';
import { pseudo, roundRect, vertical, polygon, drawPanel, drawMotes, paintSky, paintSun, paintCloud, paintShafts, paintRidge, paintVignette } from '../art.js';
import { W, H, COL_W } from './logic.js';

const TAU = Math.PI * 2;
const BLEED = 20; // the shaken view never shows an edge
const CAP = 30;

function line(g, pts, color, width) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}

// ---- Far things ----

// A floating island about 2 * s wide with its grass top at y; `tone` is [lit rock, shaded rock, grass, grass light, water].
function island(g, x, y, s, [rock, shade, grass, lit, water], fall = true) {
  polygon(g, [[x - s, y], [x - s * 0.7, y + s * 0.46], [x - s * 0.26, y + s * 0.44], [x - s * 0.02, y + s * 1.05], [x + s * 0.28, y + s * 0.5], [x + s * 0.74, y + s * 0.5], [x + s, y]], rock);
  polygon(g, [[x, y], [x + s, y], [x + s * 0.74, y + s * 0.5], [x + s * 0.28, y + s * 0.5], [x - s * 0.02, y + s * 1.05], [x + s * 0.06, y + s * 0.4]], shade);
  for (let i = 0; i < 6; i++) line(g, [[x - s * 0.7 + i * s * 0.27, y + s * 0.12], [x - s * 0.62 + i * s * 0.25, y + s * 0.34]], shade, 2);
  ellipse(g, x, y, s, s * 0.17, grass);
  ellipse(g, x - s * 0.12, y - s * 0.03, s * 0.76, s * 0.11, lit);
  if (!fall) return;
  g.fillStyle = vertical(g, y, y + s * 1.7, [[0, water], [1, 'rgba(255,255,255,0)']]);
  g.fillRect(x + s * 0.5, y + s * 0.05, s * 0.14, s * 1.65);
  g.fillStyle = 'rgba(255,255,255,0.8)';
  g.fillRect(x + s * 0.54, y + s * 0.05, s * 0.03, s * 1.1);
  ellipse(g, x + s * 0.57, y + s * 0.07, s * 0.14, s * 0.05, '#ffffff');
}

function castle(g, x, y, k, wall, shade, roof, window) {
  for (const [dx, w, h] of [[-34, 18, 46], [-13, 26, 70], [18, 18, 52]]) {
    g.fillStyle = wall;
    g.fillRect(x + dx * k, y - h * k, w * k * 0.6, h * k);
    g.fillStyle = shade;
    g.fillRect(x + (dx + w * 0.6) * k, y - h * k, w * k * 0.4, h * k);
    polygon(g, [[x + (dx - 3) * k, y - h * k], [x + (dx + w / 2) * k, y - (h + 30) * k], [x + (dx + w + 3) * k, y - h * k]], roof);
    g.fillStyle = window;
    g.fillRect(x + (dx + w * 0.3) * k, y - (h - 12) * k, 4 * k, 8 * k);
    g.fillRect(x + (dx + w * 0.3) * k, y - (h - 30) * k, 4 * k, 8 * k);
  }
  g.fillStyle = wall;
  g.fillRect(x - 24 * k, y - 26 * k, 52 * k, 26 * k);
  roundRect(g, x - 6 * k, y - 18 * k, 14 * k, 20 * k, 7 * k);
  g.fillStyle = window;
  g.fill();
}

function tree(g, x, y, s, dark, light) {
  g.fillStyle = '#6a4636';
  g.fillRect(x - s * 0.08, y - s * 0.7, s * 0.16, s * 0.7);
  for (const [dx, dy, r] of [[0, -1.1, 0.5], [-0.35, -0.8, 0.36], [0.36, -0.82, 0.38]]) circle(g, x + dx * s, y + dy * s, r * s, dark);
  for (const [dx, dy, r] of [[-0.1, -1.24, 0.3], [-0.42, -0.9, 0.2], [0.26, -0.94, 0.2]]) circle(g, x + dx * s, y + dy * s, r * s, light);
}

function balloon(g, x, y, r, a, b) {
  ellipse(g, x, y, r, r * 1.12, a);
  ellipse(g, x, y, r * 0.55, r * 1.12, b);
  ellipse(g, x, y, r * 0.16, r * 1.12, a);
  circle(g, x - r * 0.36, y - r * 0.46, r * 0.28, 'rgba(255,255,255,0.5)');
  line(g, [[x - r * 0.58, y + r * 0.9], [x - r * 0.2, y + r * 1.6]], '#6a4a68', 1.2);
  line(g, [[x + r * 0.58, y + r * 0.9], [x + r * 0.2, y + r * 1.6]], '#6a4a68', 1.2);
  roundRect(g, x - r * 0.28, y + r * 1.56, r * 0.56, r * 0.42, 3);
  g.fillStyle = '#8a5433';
  g.fill();
}

// A row of cumulus across one screen width; puffs that cross a side are repeated so the strip tiles.
function cloudBank(g, { y, size, n, light, shade, seed, base }) {
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * (W / n) + (pseudo(seed + i) - 0.5) * 40;
    const cy = y + (pseudo(seed + i * 3) - 0.5) * size * 0.8;
    const s = size * (0.75 + pseudo(seed + i * 5) * 0.5);
    for (const dx of [-W, 0, W]) paintCloud(g, x + dx, cy, s, { light, shade, seed: seed + i });
  }
  if (base) {
    g.fillStyle = vertical(g, y, y + size, [[0, 'rgba(255,255,255,0)'], [0.45, shade], [1, base]]);
    g.fillRect(0, y, W, H - y + BLEED);
  }
}

// ---- The three skies ----
const STAGE_ART = {
  dawn: {
    sky(g) {
      paintSky(g, W, H, [[0, '#4d5fb8'], [0.35, '#b07ecb'], [0.62, '#ff9fae'], [0.82, '#ffcf96'], [1, '#ffe8bd']]);
      for (let i = 0; i < 40; i++) circle(g, pseudo(i) * W, pseudo(i + 50) * 140, 0.6 + pseudo(i + 9), 'rgba(255,255,255,0.6)');
      for (let i = 0; i < 13; i++) {
        const a = -Math.PI + (i / 12) * Math.PI;
        polygon(g, [[250, 420], [250 + Math.cos(a) * 520, 420 + Math.sin(a) * 520], [250 + Math.cos(a + 0.09) * 520, 420 + Math.sin(a + 0.09) * 520]], 'rgba(255,236,180,0.11)');
      }
      paintSun(g, 250, 408, 66, '255,200,130', '#fff3c4');
      paintCloud(g, 140, 120, 56, { light: '#ffd2cc', shade: '#9a6ab8', seed: 2 });
      paintCloud(g, 660, 190, 72, { light: '#ffc9bd', shade: '#a768b4', seed: 9 });
      paintRidge(g, W, H, { base: 470, height: 70, seed: 3, rough: 0.3, top: '#b374b8', bottom: '#e39ab4', rim: '#ffe0a8' });
    },
    far(g) {
      const tone = ['#9a6ca8', '#75508c', '#86b07a', '#c4d98a', 'rgba(230,240,255,0.95)'];
      island(g, 150, 262, 62, tone);
      tree(g, 124, 262, 34, '#5f8a68', '#d8d884');
      tree(g, 170, 258, 24, '#5f8a68', '#d8d884');
      island(g, 720, 320, 92, tone);
      castle(g, 710, 316, 1.05, '#ffe0c4', '#c896b4', '#d8577f', '#fff2a0');
      island(g, 440, 212, 30, tone, false);
      balloon(g, 530, 170, 27, '#ff5f9e', '#ffd23f');
      balloon(g, 882, 132, 17, '#7b5cff', '#8fe6ff');
    },
    mid: { y: 462, size: 46, n: 8, light: '#eeb6c4', shade: '#a96aad', seed: 11 },
    near: { y: 512, size: 46, n: 9, light: '#dba6c4', shade: '#96619f', seed: 23, base: '#6e4488' },
    motes: '#fff0c0',
  },
  afternoon: {
    sky(g) {
      paintSky(g, W, H, [[0, '#1f68c4'], [0.45, '#53a9ea'], [0.78, '#a9e0fa'], [1, '#e8fbff']]);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        polygon(g, [[812, 132], [812 + Math.cos(a) * 150, 132 + Math.sin(a) * 150], [812 + Math.cos(a + 0.14) * 150, 132 + Math.sin(a + 0.14) * 150]], 'rgba(255,238,140,0.2)');
      }
      paintSun(g, 812, 132, 38, '255,226,110', '#ffe97a');
      paintShafts(g, W, H, { rgb: '255,250,220', alpha: 0.08, count: 4, lean: -0.2, seed: 6 });
      // a towering cumulus on the horizon
      for (const [x, y, s] of [[250, 408, 96], [276, 340, 70], [300, 284, 46], [640, 440, 82], [672, 394, 52]]) paintCloud(g, x, y, s, { light: '#ffffff', shade: '#a8cdf0', seed: x });
    },
    far(g) {
      const tone = ['#8b7a66', '#665748', '#4fa84e', '#8ed85c', 'rgba(150,224,255,0.95)'];
      island(g, 560, 248, 104, tone);
      castle(g, 548, 244, 1, '#fff4e0', '#b9a8c4', '#3f7fd0', '#4a3a6a');
      tree(g, 622, 244, 34, '#2f7d46', '#8ed85c');
      tree(g, 488, 246, 28, '#2f7d46', '#8ed85c');
      island(g, 130, 330, 70, tone);
      tree(g, 104, 330, 46, '#2f7d46', '#8ed85c');
      tree(g, 152, 326, 30, '#2f7d46', '#8ed85c');
      island(g, 852, 340, 46, tone);
      tree(g, 846, 340, 34, '#2f7d46', '#8ed85c');
      island(g, 340, 170, 28, tone, false);
      balloon(g, 780, 214, 18, '#ff6b4a', '#fff3d0');
    },
    mid: { y: 464, size: 46, n: 8, light: '#cfe6fb', shade: '#72a0d8', seed: 31 },
    near: { y: 514, size: 46, n: 9, light: '#b8d6f6', shade: '#6d98d2', seed: 43, base: '#4a74b8' },
    motes: '#ffffff',
  },
  night: {
    sky(g) {
      paintSky(g, W, H, [[0, '#05072a'], [0.45, '#151a5a'], [0.78, '#35307c'], [1, '#6a4a98']]);
      for (let i = 0; i < 200; i++) circle(g, pseudo(i + 1) * W, pseudo(i + 301) * 430, 0.5 + pseudo(i + 601) * 1.3, `rgba(255,248,230,${(0.3 + pseudo(i + 7) * 0.6).toFixed(2)})`);
      g.save();
      g.translate(400, 200);
      g.rotate(-0.36);
      g.scale(1, 0.22);
      glow(g, 0, 0, 500, '180,140,255', 0.4);
      g.restore();
      paintSun(g, 772, 144, 56, '180,200,255', '#fff9e2');
      for (const [x, y, r] of [[752, 128, 13], [790, 164, 9], [788, 120, 5], [756, 168, 5]]) circle(g, x, y, r, 'rgba(188,180,176,0.5)');
      paintRidge(g, W, H, { base: 478, height: 78, seed: 8, rough: 0.2, top: '#2a2a72', bottom: '#443a8a', rim: 'rgba(170,180,255,0.4)' });
    },
    far(g) {
      const tone = ['#39387c', '#25255a', '#27607a', '#3f8c9a', 'rgba(150,210,255,0.8)'];
      island(g, 190, 252, 76, tone);
      castle(g, 180, 248, 0.95, '#4d4c94', '#2f2e68', '#7a54b0', '#ffe27a');
      glow(g, 182, 226, 70, '255,215,120', 0.28);
      island(g, 650, 322, 66, tone);
      for (const [x, s] of [[622, 40], [672, 30]]) tree(g, x, 322, s, '#1d4a62', '#3f8c9a');
      glow(g, 646, 306, 26, '255,230,130', 0.8);
      island(g, 890, 262, 36, tone, false);
      island(g, 420, 176, 26, tone, false);
    },
    mid: { y: 464, size: 44, n: 8, light: '#8078bc', shade: '#3c3784', seed: 51 },
    near: { y: 514, size: 46, n: 9, light: '#9a8ed0', shade: '#4a4196', seed: 67, base: '#231f5c' },
    motes: '#ffe98a',
  },
};

// Draws a one-screen strip twice so it scrolls for ever.
function strip(ctx, baker, key, offset, paint) {
  const x = -(((offset % W) + W) % W);
  for (const dx of [x - W, x, x + W]) {
    if (dx + W > -BLEED && dx < W + BLEED) baker.draw(ctx, key, dx, 0, W, H + BLEED, paint);
  }
}

export function drawWorld(ctx, baker, stageId, distance, time, reduced) {
  const art = STAGE_ART[stageId] || STAGE_ART.dawn;
  const d = reduced ? 0 : distance;
  baker.draw(ctx, `sky:${stageId}`, -BLEED, -BLEED, W + 2 * BLEED, H + 2 * BLEED, (g) => {
    g.translate(BLEED, BLEED);
    g.save();
    g.translate(-BLEED, -BLEED);
    g.scale((W + 2 * BLEED) / W, (H + 2 * BLEED) / H);
    art.sky(g);
    g.restore();
  });
  if (stageId === 'night') {
    const t = reduced ? 0 : time;
    for (let i = 0; i < 14; i++) {
      const tw = 0.5 + 0.5 * Math.sin(t * 1.5 + i * 2.3);
      sparkle(ctx, pseudo(i + 91) * W, 90 + pseudo(i + 92) * 260, 2 + tw * 4, `rgba(255,255,255,${0.3 + tw * 0.55})`);
    }
  }
  strip(ctx, baker, `far:${stageId}`, d * 0.1, art.far);
  strip(ctx, baker, `mid:${stageId}`, d * 0.22, (g) => cloudBank(g, art.mid));
  strip(ctx, baker, `near:${stageId}`, d * 0.5, (g) => cloudBank(g, art.near));
  drawMotes(ctx, time, { color: art.motes, count: 18, size: 2, speed: 8, reduced, seed: 29 });
  baker.draw(ctx, 'vignette', 0, 0, W, H, (g) => paintVignette(g, W, H, '20,8,50', 0.28));
}

// ---- Stone pillars ----
// Each pillar fills its collision rectangle exactly: all the detail stays inside x..x+COL_W and behind the gap edge.
const STONE = {
  dawn: { base: '#8c5276', rim: '#ffd2a6', joint: '#512a52', moss: '#5f8a4e', tip: '#b6cc6a', rune: '' },
  afternoon: { base: '#5b6478', rim: '#f4fbff', joint: '#333a4e', moss: '#2f8a45', tip: '#8fda55', rune: '' },
  night: { base: '#6b65a0', rim: '#c9d4ff', joint: '#322d5e', moss: '#236a78', tip: '#52b4b0', rune: '#7ff4ff' },
};

function paintShaft(g, h, stone, variant) {
  const w = COL_W;
  const f = g.createLinearGradient(0, 0, w, 0);
  [[0, mix(stone.base, 0.35)], [0.3, mix(stone.base, 0.08)], [0.72, mix(stone.base, -0.18)], [1, mix(stone.base, -0.45)]].forEach(([o, c]) => f.addColorStop(o, c));
  g.fillStyle = f;
  g.fillRect(0, 0, w, h);
  // courses of rough blocks
  let y = 0;
  for (let row = 0; y < h; row++) {
    const rowH = 34 + pseudo(variant * 31 + row) * 22;
    const split = w * (0.3 + pseudo(variant * 17 + row * 3) * 0.4);
    if (pseudo(variant + row * 7) > 0.55) {
      g.fillStyle = pseudo(row + variant) > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(20,8,40,0.14)';
      g.fillRect(0, y, split, rowH);
    }
    line(g, [[0, y], [w * 0.4, y + 2], [w * 0.7, y - 1], [w, y + 1]], stone.joint, 3);
    line(g, [[0, y + 3], [w * 0.4, y + 5], [w * 0.7, y + 2], [w, y + 4]], 'rgba(255,255,255,0.22)', 1.4);
    line(g, [[split, y], [split - 2, y + rowH]], stone.joint, 2.4);
    if (pseudo(variant * 5 + row) > 0.66) {
      const x = 14 + pseudo(row * 11 + variant) * 44;
      line(g, [[x, y + 6], [x + 7, y + 16], [x + 2, y + 24], [x + 9, y + rowH - 4]], stone.joint, 1.8);
    }
    y += rowH;
  }
  // moss clinging to the faces
  for (let i = 0; i < 16; i++) {
    const x = pseudo(variant * 13 + i) > 0.5 ? 6 + pseudo(i) * 12 : w - 8 - pseudo(i + 2) * 14;
    const my = pseudo(variant * 7 + i * 3) * h;
    ellipse(g, x, my, 6 + pseudo(i + 4) * 6, 4 + pseudo(i + 5) * 4, stone.moss);
    ellipse(g, x - 2, my - 2, 4, 2.5, stone.tip);
    line(g, [[x, my], [x + 1, my + 12 + pseudo(i + 8) * 16]], stone.moss, 2);
  }
  if (stone.rune) {
    for (let ry = 70; ry < h; ry += 132) {
      const cx = w / 2 + (variant - 1) * 5;
      glow(g, cx, ry, 24, '110,240,255', 0.55);
      line(g, [[cx, ry - 13], [cx + 9, ry], [cx, ry + 13], [cx - 9, ry], [cx, ry - 13]], stone.rune, 2.6);
      line(g, [[cx, ry - 5], [cx, ry + 5]], stone.rune, 2.6);
      circle(g, cx - 14, ry, 2, stone.rune);
      circle(g, cx + 14, ry, 2, stone.rune);
    }
  }
  g.fillStyle = stone.rim;
  g.fillRect(2, 0, 3, h);
  g.fillStyle = 'rgba(30,10,50,0.7)';
  g.fillRect(0, 0, 2, h);
  g.fillRect(w - 2, 0, 2, h);
}

// The capstone at the gap edge. `up` true: the top face of a lower pillar (grassy); false: the underside of an upper one.
function paintCap(g, stone, up) {
  const w = COL_W;
  if (!up) {
    g.translate(0, CAP);
    g.scale(1, -1);
  }
  g.fillStyle = vertical(g, 0, CAP, [[0, mix(stone.base, up ? 0.5 : 0.28)], [1, mix(stone.base, -0.12)]]);
  g.fillRect(0, 0, w, CAP);
  g.fillStyle = 'rgba(20,6,40,0.3)';
  g.fillRect(0, CAP - 6, w, 6);
  for (const x of [w * 0.34, w * 0.68]) line(g, [[x, 4], [x - 2, CAP - 4]], stone.joint, 2);
  if (up) {
    g.fillStyle = stone.moss;
    g.fillRect(0, 0, w, 9);
    for (let i = 0; i < 8; i++) circle(g, 5 + i * 9.4, 8, 3.4 + pseudo(i) * 2.6, stone.moss);
    for (let i = 0; i < 9; i++) circle(g, 5 + i * 8.4, 4 + pseudo(i + 3) * 2, 3, stone.tip);
    for (let i = 0; i < 3; i++) circle(g, 14 + i * 24, 6, 2.2, ['#ffd6ec', '#fff0a0', '#ffffff'][i]);
  } else {
    for (let i = 0; i < 6; i++) circle(g, 8 + i * 12, CAP - 2 - pseudo(i + 6) * 4, 3 + pseudo(i + 7) * 2, stone.moss);
  }
  // a bright lip marks exactly where the stone ends
  g.fillStyle = '#1c0a30';
  g.fillRect(0, 0, w, 2.5);
  g.fillStyle = stone.rim;
  g.fillRect(0, 2.5, w, 2.5);
  g.fillStyle = 'rgba(30,10,50,0.7)';
  g.fillRect(0, 0, 2, CAP);
  g.fillRect(w - 2, 0, 2, CAP);
}

export function drawPillars(ctx, baker, col, stageId) {
  const stone = STONE[stageId] || STONE.dawn;
  const top = col.gapY - col.gapH / 2;
  const bottom = col.gapY + col.gapH / 2;
  const variant = (Number(col.id) || 0) % 3;
  const h = H + BLEED;
  for (const up of [false, true]) {
    const y0 = up ? bottom : -BLEED;
    const height = up ? H + BLEED - bottom : top + BLEED;
    ctx.save();
    ctx.beginPath();
    ctx.rect(col.x, y0, COL_W, height);
    ctx.clip();
    baker.draw(ctx, `shaft:${stageId}:${variant}`, col.x, up ? bottom : top - h, COL_W, h, (g) => paintShaft(g, h, stone, variant));
    baker.draw(ctx, `cap:${stageId}:${up}`, col.x, up ? bottom : top - CAP, COL_W, CAP, (g) => paintCap(g, stone, up));
    ctx.restore();
  }
}

// ---- Pickups, pup effects and panels ----
function starPath(g, x, y, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r * 0.48 : r;
    g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  g.closePath();
}

export function paintStar(g, x, y, r) {
  starPath(g, x, y, r);
  g.lineJoin = 'round';
  g.lineWidth = r * 0.42;
  g.strokeStyle = '#7a3b00';
  g.stroke();
  g.lineWidth = r * 0.18;
  g.strokeStyle = '#fff6c0';
  g.stroke();
  g.fillStyle = vertical(g, y - r, y + r, [[0, '#fff08a'], [1, '#ffae18']]);
  g.fill();
  polygon(g, [[x, y - r], [x + r * 0.28, y - r * 0.38], [x, y], [x - r * 0.28, y - r * 0.38]], 'rgba(255,255,255,0.65)');
  sparkle(g, x - r * 0.24, y - r * 0.16, r * 0.3, '#ffffff');
}

export function drawStar(ctx, baker, x, y, time, reduced) {
  const t = reduced ? 0 : time;
  baker.draw(ctx, 'star-glow', x - 40, y - 40, 80, 80, (g) => glow(g, 40, 40, 40, '255,224,90', 0.95));
  const k = 1 + Math.sin(t * 4) * 0.07;
  baker.draw(ctx, 'star', x - 24 * k, y - 24 * k, 48 * k, 48 * k, (g) => {
    g.scale(k, k);
    paintStar(g, 24, 24, 18);
  });
  for (let i = 0; i < 3; i++) {
    const a = t * 2 + (i * TAU) / 3;
    sparkle(ctx, x + Math.cos(a) * 27, y + Math.sin(a) * 27, 4.5, '#ffffff');
  }
}

// A light behind black Lula and a soft shade behind the pale pups, so the pup stands out from any sky.
export function drawHalo(ctx, baker, id, x, y, r) {
  const light = id === 'lula';
  baker.draw(ctx, `halo:${id}:${r}`, x - r, y - r, r * 2, r * 2, (g) => glow(g, r, r, r, light ? '255,240,255' : '48,18,86', light ? 0.85 : 0.55));
}

// Sparkles streaming behind the pup, following its climb or dive. Stateless: derived from the time.
export function drawTrail(ctx, x, y, vy, time) {
  for (let i = 0; i < 12; i++) {
    const phase = (time * 1.5 + i / 12) % 1;
    const tx = x - 34 - phase * 120;
    const ty = y + 8 + Math.sin(i * 2.4) * 16 * phase - vy * phase * 0.2;
    ctx.globalAlpha = 1 - phase;
    sparkle(ctx, tx, ty, 9 * (1 - phase) + 2, i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffe36a' : '#ff9ad2');
  }
  ctx.globalAlpha = 1;
}

// Dizzy stars circling a bumped pup.
export function drawDizzy(ctx, baker, x, y, time) {
  for (let i = 0; i < 3; i++) {
    const a = time * 5 + (i * TAU) / 3;
    baker.draw(ctx, 'dizzy', x + Math.cos(a) * 34 - 10, y + Math.sin(a) * 11 - 10, 20, 20, (g) => paintStar(g, 10, 10, 7));
  }
}

// Red at the edges only: the sky and the pillar that was hit stay readable.
export function drawHurt(ctx, baker, alpha) {
  ctx.globalAlpha = alpha;
  baker.draw(ctx, 'hurt', 0, 0, W, H, (g) => {
    const f = g.createRadialGradient(W / 2, H / 2, H * 0.55, W / 2, H / 2, W * 0.6);
    f.addColorStop(0, 'rgba(230,30,80,0)');
    f.addColorStop(1, 'rgba(230,30,80,0.7)');
    g.fillStyle = f;
    g.fillRect(0, 0, W, H);
  });
  ctx.globalAlpha = 1;
}

export function drawPlaque(ctx, baker, x, y, w, h, key = 'hud') {
  const width = Math.round(w);
  baker.draw(ctx, `${key}:${width}:${h}`, x, y, width, h, (g) => {
    drawPanel(g, 0, 0, width, h, { r: 24, top: '#5a3a94', bottom: '#24164e', stroke: '#ffd46b', line: 3, sheen: 'rgba(255,230,255,0.35)' });
  }, 22);
}
