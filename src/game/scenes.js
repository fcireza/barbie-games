// Rainbow Paws scenery, gems, storm clouds, jewel bar and celebration screens. Canvas code only, no DOM at import time.
// Anything with gradients or shadows is painted once through the art.js baker and blitted every frame.
import { mix, circle, ellipse, stops, glow, sparkle, heart } from './dog.js';
import {
  pseudo, roundRect, vertical, polygon, fitLabel, drawTitle, drawPanel, drawHint, drawMotes,
  paintSky, paintSun, paintRidge, paintCloud, paintShafts, paintVignette, DISPLAY_FONT,
} from './art.js';

const W = 960;
const H = 540;
const TAU = Math.PI * 2;
const PAD = 60; // extra width of the swaying layers

export const GEM_HEX = { red: '#ef3b4b', orange: '#ff8a1f', yellow: '#ffd11f', green: '#2fc456', blue: '#2f86ff', indigo: '#5a3fd0', violet: '#c45ae8' };

const smooth = (g, pts, fill) => {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
};

function line(g, pts, color, width) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}

// ---- Scenery pieces ----

// A leafy tree: dark mass, lit crown from `side` (-1 light on the left).
function tree(g, x, y, s, { dark, mid, light, trunk = '#5b3a2a' }, seed = 1, side = -1) {
  polygon(g, [[x - s * 0.1, y], [x - s * 0.05, y - s * 0.7], [x + s * 0.05, y - s * 0.7], [x + s * 0.12, y]], trunk);
  const puffs = [[0, -1.15, 0.5], [-0.36, -0.82, 0.38], [0.38, -0.85, 0.4], [0.02, -0.75, 0.42], [-0.12, -1.45, 0.32]];
  for (const [dx, dy, r] of puffs) circle(g, x + dx * s, y + dy * s, r * s, dark);
  for (const [dx, dy, r] of puffs) circle(g, x + (dx + side * 0.07) * s, y + (dy - 0.06) * s, r * s * 0.8, mid);
  for (const [dx, dy, r] of puffs) circle(g, x + (dx + side * 0.16) * s, y + (dy - 0.14) * s, r * s * 0.42, light);
  for (let i = 0; i < 8; i++) circle(g, x + (pseudo(seed + i) - 0.5) * s * 1.1, y - s * (0.7 + pseudo(seed + i * 3) * 0.8), s * 0.04, light);
}

function pine(g, x, y, s, fill, edge) {
  for (let i = 0; i < 3; i++) {
    const top = y - s * (1.5 - i * 0.36);
    const half = s * (0.26 + i * 0.14);
    polygon(g, [[x, top], [x + half, top + s * 0.62], [x - half, top + s * 0.62]], fill);
    line(g, [[x, top], [x - half, top + s * 0.62]], edge, 1.6);
  }
  g.fillStyle = fill;
  g.fillRect(x - s * 0.06, y - s * 0.2, s * 0.12, s * 0.26);
}

// The far castle of level 1: lit on the sun side, shaded on the other.
function castle(g, x, y, k) {
  const tower = (tx, w, h, roof) => {
    const l = x + tx * k;
    const tw = w * k;
    const th = h * k;
    g.fillStyle = '#f7cfa6';
    g.fillRect(l, y - th, tw * 0.55, th);
    g.fillStyle = '#b98aa8';
    g.fillRect(l + tw * 0.55, y - th, tw * 0.45, th);
    g.fillStyle = '#c7a0b6';
    for (let i = 0; i < 3; i++) g.fillRect(l - 2 * k + i * (tw / 2.4), y - th - 6 * k, tw / 4.5, 7 * k);
    polygon(g, [[l - 4 * k, y - th - 4 * k], [l + tw / 2, y - th - roof * k], [l + tw / 2, y - th - 4 * k]], '#e2688f');
    polygon(g, [[l + tw / 2, y - th - 4 * k], [l + tw / 2, y - th - roof * k], [l + tw + 4 * k, y - th - 4 * k]], '#9d3f78');
    line(g, [[l + tw / 2, y - th - roof * k], [l + tw / 2, y - th - (roof + 16) * k]], '#7a4a5a', 1.5);
    polygon(g, [[l + tw / 2, y - th - (roof + 16) * k], [l + tw / 2 + 16 * k, y - th - (roof + 11) * k], [l + tw / 2, y - th - (roof + 7) * k]], '#ffd23f');
    for (let i = 0; i < 2; i++) {
      roundRect(g, l + tw * 0.35, y - th + (12 + i * 22) * k, 6 * k, 11 * k, 3 * k);
      g.fillStyle = '#fff0a0';
      g.fill();
    }
  };
  glow(g, x + 70 * k, y - 80 * k, 130 * k, '255,236,190', 0.55);
  g.fillStyle = '#e9bd9f';
  g.fillRect(x, y - 52 * k, 140 * k, 52 * k);
  for (let i = 0; i < 12; i++) g.fillRect(x + i * 12 * k, y - 59 * k, 7 * k, 8 * k);
  tower(-14, 30, 78, 40);
  tower(36, 26, 98, 46);
  tower(64, 36, 126, 56);
  tower(108, 24, 92, 42);
  tower(132, 28, 70, 36);
  roundRect(g, x + 66 * k, y - 34 * k, 26 * k, 38 * k, 13 * k);
  g.fillStyle = '#6b3355';
  g.fill();
}

// Grass blades, clover and flowers along the bottom; the layer is (W + 2 * PAD) x 120 with the soil line at its bottom.
function flora(g, h, { soil, blades, petals, clover, seed = 9, count = 520 }) {
  const w = W + PAD * 2;
  smooth(g, Array.from({ length: 17 }, (_, i) => [(i / 16) * w, h - 42 + Math.sin(i * 1.7 + seed) * 9]).concat([[w, h], [0, h]]), soil);
  for (let i = 0; i < count; i++) {
    const x = pseudo(seed + i) * w;
    const y = h - 40 + pseudo(seed + i * 3) * 44;
    const tall = 10 + pseudo(seed + i * 5) * 26;
    const lean = (pseudo(seed + i * 7) - 0.5) * 18;
    g.beginPath();
    g.moveTo(x - 2.6, y);
    g.quadraticCurveTo(x - 1 + lean * 0.3, y - tall * 0.65, x + lean, y - tall);
    g.quadraticCurveTo(x + 2 + lean * 0.3, y - tall * 0.55, x + 2.6, y);
    g.fillStyle = blades[i % blades.length];
    g.fill();
  }
  if (clover) {
    for (let i = 0; i < 70; i++) {
      const x = pseudo(seed + 300 + i) * w;
      const y = h - 34 + pseudo(seed + 500 + i) * 30;
      const r = 3.4 + pseudo(i) * 2.6;
      for (let k = 0; k < 3; k++) {
        const a = -Math.PI / 2 + (k * TAU) / 3;
        circle(g, x + Math.cos(a) * r, y + Math.sin(a) * r, r, clover[0]);
        circle(g, x + Math.cos(a) * r - 1, y + Math.sin(a) * r - 1, r * 0.55, clover[1]);
      }
    }
  }
  for (let i = 0; petals && i < 46; i++) {
    const x = pseudo(seed + 700 + i) * w;
    const y = h - 44 + pseudo(seed + 800 + i) * 38;
    const r = 3 + pseudo(seed + 900 + i) * 3.5;
    line(g, [[x, y + 14], [x, y]], blades[0], 2);
    for (let k = 0; k < 5; k++) circle(g, x + Math.cos((k / 5) * TAU + i) * r, y + Math.sin((k / 5) * TAU + i) * r, r * 0.82, petals[i % petals.length]);
    circle(g, x, y, r * 0.7, '#ffb400');
    circle(g, x - 1, y - 1, r * 0.3, '#fff3b0');
  }
}

function balloon(g, x, y, r, a, b) {
  ellipse(g, x, y, r, r * 1.1, a);
  ellipse(g, x, y, r * 0.55, r * 1.1, b);
  ellipse(g, x, y, r * 0.16, r * 1.1, a);
  circle(g, x - r * 0.35, y - r * 0.45, r * 0.3, 'rgba(255,255,255,0.45)');
  line(g, [[x - r * 0.6, y + r * 0.85], [x - r * 0.2, y + r * 1.6]], '#6a4a68', 1.2);
  line(g, [[x + r * 0.6, y + r * 0.85], [x + r * 0.2, y + r * 1.6]], '#6a4a68', 1.2);
  roundRect(g, x - r * 0.28, y + r * 1.55, r * 0.56, r * 0.42, 3);
  g.fillStyle = '#8a5433';
  g.fill();
}

function island(g, x, y, s) {
  polygon(g, [[x - s, y], [x - s * 0.66, y + s * 0.5], [x - s * 0.2, y + s * 0.42], [x, y + s], [x + s * 0.3, y + s * 0.45], [x + s * 0.75, y + s * 0.55], [x + s, y]], '#7b5f94');
  polygon(g, [[x, y], [x + s, y], [x + s * 0.75, y + s * 0.55], [x + s * 0.3, y + s * 0.45], [x, y + s]], '#5d4580');
  ellipse(g, x, y, s, s * 0.2, '#63b866');
  ellipse(g, x - s * 0.14, y - 3, s * 0.72, s * 0.13, '#93dc7a');
  g.fillStyle = 'rgba(220,245,255,0.85)';
  g.fillRect(x + s * 0.42, y + 2, s * 0.13, s * 1.15);
  g.fillStyle = 'rgba(255,255,255,0.9)';
  g.fillRect(x + s * 0.46, y + 2, s * 0.04, s * 1.15);
  glow(g, x + s * 0.48, y + s * 1.15, s * 0.3, '255,255,255', 0.9);
  const leaves = { dark: '#3d8a5c', mid: '#55ab66', light: '#a5e07f' };
  tree(g, x - s * 0.55, y, s * 0.34, leaves, 3);
  tree(g, x - s * 0.22, y - 2, s * 0.24, leaves, 8);
  g.fillStyle = '#fff1dc';
  g.fillRect(x + s * 0.02, y - s * 0.32, s * 0.34, s * 0.32);
  polygon(g, [[x - s * 0.04, y - s * 0.3], [x + s * 0.19, y - s * 0.6], [x + s * 0.42, y - s * 0.3]], '#d8577f');
  g.fillStyle = '#7a3f62';
  g.fillRect(x + s * 0.15, y - s * 0.16, s * 0.08, s * 0.16);
}

function lollipop(g, x, y, r, a, b) {
  line(g, [[x, y], [x, y - r * 2.1]], '#ffe9f4', r * 0.18);
  const cy = y - r * 2.4;
  circle(g, x, cy, r, a);
  g.beginPath();
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    const ang = t * TAU * 3;
    const px = x + Math.cos(ang) * r * 0.86 * t;
    const py = cy + Math.sin(ang) * r * 0.86 * t;
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.strokeStyle = b;
  g.lineWidth = r * 0.22;
  g.stroke();
  circle(g, x - r * 0.4, cy - r * 0.45, r * 0.18, 'rgba(255,255,255,0.7)');
}

function windmill(g, x, y, s) {
  polygon(g, [[x - s * 0.24, y], [x - s * 0.13, y - s], [x + s * 0.13, y - s], [x + s * 0.24, y]], '#232f66');
  polygon(g, [[x - s * 0.17, y - s], [x, y - s * 1.24], [x + s * 0.17, y - s]], '#3b2c66');
  for (let i = 0; i < 4; i++) {
    const a = 0.5 + (i * TAU) / 4;
    const ex = x + Math.cos(a) * s * 0.75;
    const ey = y - s + Math.sin(a) * s * 0.75;
    line(g, [[x, y - s], [ex, ey]], '#7d8ad0', 2.5);
    polygon(g, [[x + Math.cos(a) * s * 0.2, y - s + Math.sin(a) * s * 0.2], [ex, ey], [ex - Math.sin(a) * s * 0.17, ey + Math.cos(a) * s * 0.17]], 'rgba(170,185,240,0.65)');
  }
  glow(g, x, y - s * 0.5, s * 0.3, '255,210,120', 0.9);
  g.fillStyle = '#ffe089';
  g.fillRect(x - 4, y - s * 0.55, 8, 10);
}

function cottage(g, x, y, s) {
  g.fillStyle = '#27356e';
  g.fillRect(x, y - s * 0.6, s, s * 0.6);
  polygon(g, [[x - s * 0.12, y - s * 0.56], [x + s * 0.5, y - s], [x + s * 1.12, y - s * 0.56]], '#4a3274');
  line(g, [[x - s * 0.12, y - s * 0.56], [x + s * 0.5, y - s], [x + s * 1.12, y - s * 0.56]], '#aebcff', 1.5);
  glow(g, x + s * 0.35, y - s * 0.3, s * 0.6, '255,200,100', 0.55);
  g.fillStyle = '#ffd873';
  g.fillRect(x + s * 0.2, y - s * 0.42, s * 0.2, s * 0.22);
  g.fillRect(x + s * 0.62, y - s * 0.42, s * 0.2, s * 0.22);
}

function peak(g, x, base, w, h) {
  polygon(g, [[x - w, base], [x, base - h], [x, base]], '#547aa6');
  polygon(g, [[x, base - h], [x + w, base], [x, base]], '#2c4a74');
  polygon(g, [[x, base - h], [x - w * 0.36, base - h * 0.64], [x - w * 0.18, base - h * 0.68], [x - w * 0.06, base - h * 0.54], [x, base - h * 0.66]], '#f4fbff');
  polygon(g, [[x, base - h], [x + w * 0.36, base - h * 0.64], [x + w * 0.16, base - h * 0.66], [x + w * 0.07, base - h * 0.5], [x, base - h * 0.66]], '#b9d3f0');
}

function iceSpire(g, x, y, h, w) {
  polygon(g, [[x - w, y], [x - w * 0.5, y - h * 0.8], [x, y - h], [x - w * 0.1, y]], '#c9f4ff');
  polygon(g, [[x - w * 0.1, y], [x, y - h], [x + w * 0.6, y - h * 0.7], [x + w, y]], '#5aa6d8');
  line(g, [[x - w * 0.1, y], [x, y - h]], '#ffffff', 1.4);
}

// ---- The five worlds ----
// sky: full screen, opaque. near: the ground the pups fly over (y 300 to the bottom). front: the foreground strip.
const WORLDS = {
  meadow: {
    sky(g) {
      paintSky(g, W, H, [[0, '#4f8fe0'], [0.35, '#8fc4f2'], [0.62, '#ffd9a0'], [1, '#ffb27a']]);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + 0.2;
        polygon(g, [[150, 244], [150 + Math.cos(a) * 190, 244 + Math.sin(a) * 190], [150 + Math.cos(a + 0.13) * 190, 244 + Math.sin(a + 0.13) * 190]], 'rgba(255,236,170,0.12)');
      }
      paintSun(g, 150, 244, 40, '255,214,120', '#fff6cf');
      paintCloud(g, 90, 140, 62, { light: '#fff2d8', shade: '#e8a7a8', seed: 4, alpha: 0.95 });
      paintCloud(g, 560, 180, 50, { light: '#fff0da', shade: '#dba6bc', seed: 17, alpha: 0.9 });
      paintRidge(g, W, H, { base: 372, height: 112, seed: 2, rough: 0.55, top: '#a995cc', bottom: '#d9a7b4', rim: '#ffe3b0' });
      paintRidge(g, W, H, { base: 400, height: 62, seed: 5, top: '#8fb08f', bottom: '#c9b98a', rim: '#ffefb5' });
      castle(g, 660, 362, 1.12);
      const crest = paintRidge(g, W, H, { base: 418, height: 52, seed: 8.4, top: '#85a862', bottom: '#5f8a50', rim: '#ffe79a' });
      // groves rather than an orchard row: clumps of uneven trees with open meadow between them
      for (const [gx, n] of [[60, 5], [330, 3], [500, 6], [900, 4]]) {
        for (let i = 0; i < n; i++) {
          const x = gx + (i - n / 2) * 17 + pseudo(gx + i) * 12;
          tree(g, x, crest(x) + 8 + pseudo(i + gx) * 10, 10 + pseudo(gx + i * 3) * 17, { dark: '#4f7a48', mid: '#76a254', light: '#ffe08a', trunk: '#6a4a38' }, i);
        }
      }
      paintShafts(g, W, H, { rgb: '255,230,160', alpha: 0.09, count: 4, lean: 0.6, seed: 21 });
    },
    near(g, w, h) {
      const crest = paintRidge(g, w, h, { base: 132, height: 40, seed: 3.2, top: '#6cae4c', bottom: '#2c6b42', rim: '#ffe68a' });
      // a sandy path winding from the castle hill to the foreground
      g.beginPath();
      g.moveTo(w * 0.73, 118);
      g.bezierCurveTo(w * 0.66, 140, w * 0.8, 160, w * 0.6, 186);
      g.bezierCurveTo(w * 0.46, 204, w * 0.5, 226, w * 0.4, h);
      g.lineTo(w * 0.54, h);
      g.bezierCurveTo(w * 0.6, 220, w * 0.55, 210, w * 0.67, 190);
      g.bezierCurveTo(w * 0.86, 162, w * 0.7, 142, w * 0.745, 118);
      g.fillStyle = vertical(g, 118, h, [[0, 'rgba(255,222,150,0.85)'], [1, 'rgba(196,150,92,0.85)']]);
      g.fill();
      const leaves = { dark: '#24603c', mid: '#3f8a45', light: '#d9d860' };
      for (const [x, s] of [[38, 74], [112, 52], [w - 62, 84], [w - 148, 48]]) tree(g, x, crest(x) + 16, s, leaves, x);
      for (let i = 0; i < 90; i++) circle(g, pseudo(i + 3) * w, 140 + pseudo(i + 50) * 80, 1.6 + pseudo(i) * 1.6, ['#fff6d0', '#ffc2e0', '#ffe25a'][i % 3]);
    },
    front: (g, h) => flora(g, h, { soil: '#1f5a36', blades: ['#1f6b38', '#2f8a42', '#56a94a', '#9ccb55'], petals: ['#ff6fae', '#ffffff', '#ffd23f', '#c873f0'], clover: ['#2b7a3e', '#62b552'] }),
    cloud: { light: '#fff4dc', shade: '#efb0a8' },
    motes: { color: '#fff3b0', count: 26, size: 2.2, speed: 10 },
    halo: '255,236,170',
  },

  clouds: {
    sky(g) {
      paintSky(g, W, H, [[0, '#2457b8'], [0.45, '#5ea8ee'], [0.75, '#b9dcff'], [1, '#e9d8ff']]);
      paintSun(g, 118, 160, 30, '255,252,220', '#ffffff');
      // a wide faint rainbow ties this level to the game's name
      g.save();
      g.globalAlpha = 0.34;
      ['#ff5f7a', '#ffa64d', '#ffe45c', '#63d67a', '#55b4ff', '#7d6bff', '#c56be8'].forEach((c, i) => {
        g.beginPath();
        g.arc(420, 640, 480 - i * 11, Math.PI, TAU);
        g.strokeStyle = c;
        g.lineWidth = 11;
        g.stroke();
      });
      g.restore();
      island(g, 752, 268, 88);
      island(g, 236, 318, 46);
      balloon(g, 566, 170, 30, '#ff5f9e', '#ffd23f');
      balloon(g, 344, 210, 18, '#7b5cff', '#7fe3ff');
      for (let i = 0; i < 9; i++) paintCloud(g, i * 118 + 10, 432 + pseudo(i) * 26, 48, { light: '#c4d6fa', shade: '#7f9ade', seed: i + 2 });
    },
    near(g, w) {
      for (let i = 0; i < 10; i++) paintCloud(g, i * 112 - 6, 178 + pseudo(i + 8) * 26, 62, { light: '#d3dcff', shade: '#8591d4', seed: i + 31 });
      g.fillStyle = vertical(g, 175, 240, [[0, 'rgba(133,145,212,0)'], [0.4, '#8591d4'], [1, '#565fa8']]);
      g.fillRect(0, 175, w, 65);
    },
    front(g, h) {
      for (let i = 0; i < 13; i++) paintCloud(g, i * 92 - 20, h - 4 + pseudo(i + 60) * 14, 34, { light: '#ffffff', shade: '#9ba8e6', seed: i + 71 });
    },
    cloud: { light: '#ffffff', shade: '#a9c0f2' },
    motes: { color: '#ffffff', count: 20, size: 2, speed: 8 },
    halo: '255,255,255',
  },

  sunset: {
    sky(g) {
      paintSky(g, W, H, [[0, '#35206e'], [0.3, '#8b318e'], [0.55, '#ea5b84'], [0.75, '#ff9a5c'], [1, '#ffd27a']]);
      paintSun(g, 318, 352, 92, '255,190,110', '#ffe9a0');
      for (let i = 0; i < 5; i++) {
        g.fillStyle = `rgba(234,91,132,${0.75 - i * 0.08})`;
        g.fillRect(222, 344 + i * 17, 192, 3 + i * 1.6);
      }
      paintCloud(g, 130, 160, 64, { light: '#ffc0a8', shade: '#8d3f92', seed: 3 });
      paintCloud(g, 690, 130, 78, { light: '#ffb3c4', shade: '#73358c', seed: 12 });
      paintCloud(g, 500, 240, 40, { light: '#ffd9a8', shade: '#c2548e', seed: 22 });
      paintRidge(g, W, H, { base: 394, height: 92, seed: 9, top: '#a63b8c', bottom: '#cf5a86', rim: '#ffc46a' });
      lollipop(g, 640, 362, 20, '#ff8fc4', '#ffffff');
      lollipop(g, 700, 368, 48, '#ffe06a', '#ff5f8f');
      lollipop(g, 788, 366, 30, '#8ee6d6', '#ffffff');
      lollipop(g, 856, 372, 38, '#c78bff', '#ffe9ff');
      paintRidge(g, W, H, { base: 430, height: 56, seed: 4.4, top: '#83306f', bottom: '#a33d74', rim: '#ffab72' });
      paintShafts(g, W, H, { rgb: '255,200,140', alpha: 0.07, count: 4, lean: 0.3, seed: 8 });
    },
    near(g, w, h) {
      const crest = paintRidge(g, w, h, { base: 134, height: 38, seed: 6.1, top: '#c2497f', bottom: '#5d2160', rim: '#ffd08a' });
      // candy stripes wound over the hills
      g.save();
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, crest(x) + 4);
      g.lineTo(w, h);
      g.clip();
      g.strokeStyle = 'rgba(255,205,230,0.14)';
      g.lineWidth = 16;
      for (let x = -h; x < w; x += 56) line(g, [[x, h], [x + h, 0]], 'rgba(255,205,230,0.14)', 16);
      g.restore();
      for (const [x, r, a, b] of [[48, 30, '#ff6fa8', '#ffffff'], [118, 19, '#ffd25c', '#e0456f'], [w - 56, 36, '#7fd8ff', '#ffffff'], [w - 140, 21, '#ff8fd0', '#fff0a0']]) lollipop(g, x, crest(x) + 22, r, a, b);
    },
    front: (g, h) => flora(g, h, { soil: '#3c1347', blades: ['#4d1a58', '#6f2468', '#96316f', '#d6577c'], petals: ['#ffd25c', '#ff8fc4', '#ffffff', '#8ee6d6'], seed: 41 }),
    cloud: { light: '#ffc6b0', shade: '#9a4394' },
    motes: { color: '#ffe0a8', count: 30, size: 2.4, speed: 14 },
    halo: '255,214,170',
  },

  night: {
    sky(g) {
      paintSky(g, W, H, [[0, '#040826'], [0.45, '#121d5c'], [0.75, '#2c3388'], [1, '#54469a']]);
      for (let i = 0; i < 170; i++) circle(g, pseudo(i) * W, pseudo(i + 400) * 340, 0.5 + pseudo(i + 800) * 1.3, `rgba(255,250,225,${(0.3 + pseudo(i + 9) * 0.6).toFixed(2)})`);
      g.save();
      g.translate(470, 190);
      g.rotate(-0.32);
      g.scale(1, 0.2);
      glow(g, 0, 0, 460, '170,150,255', 0.34);
      g.restore();
      paintSun(g, 760, 178, 54, '190,205,255', '#fff8dc');
      for (const [x, y, r] of [[742, 164, 12], [778, 196, 8], [772, 152, 5], [746, 198, 4]]) circle(g, x, y, r, 'rgba(190,182,170,0.5)');
      paintCloud(g, 846, 214, 44, { light: '#8d9be0', shade: '#343f8e', seed: 6, alpha: 0.9 });
      paintRidge(g, W, H, { base: 390, height: 108, seed: 6, rough: 0.28, top: '#2b2f77', bottom: '#3b3a86', rim: 'rgba(159,176,255,0.45)' });
      const crest = paintRidge(g, W, H, { base: 426, height: 62, seed: 1.6, top: '#1b2560', bottom: '#222a68', rim: '#8b9cf0' });
      windmill(g, 214, crest(214) + 6, 86);
      for (let i = 0; i < 7; i++) cottage(g, 560 + i * 46 + pseudo(i) * 12, crest(575 + i * 46) + 12 + pseudo(i + 5) * 10, 24 + pseudo(i + 2) * 10);
      for (let i = 0; i < 26; i++) {
        const x = i * 38 + pseudo(i + 77) * 20;
        if ((x > 150 && x < 280) || (x > 540 && x < 900)) continue;
        pine(g, x, crest(x) + 8, 20 + pseudo(i) * 12, '#111a4a', '#6c7fd8');
      }
      paintShafts(g, W, H, { rgb: '180,200,255', alpha: 0.045, count: 3, lean: 0.2, seed: 15 });
    },
    near(g, w, h) {
      const crest = paintRidge(g, w, h, { base: 134, height: 36, seed: 7.7, top: '#314a92', bottom: '#111c50', rim: '#b9c8ff' });
      for (const [x, s] of [[24, 74], [72, 54], [118, 38], [w - 30, 80], [w - 92, 58], [w - 150, 36]]) pine(g, x, crest(x) + 18, s, '#0d1540', '#8ea4f0');
      for (let i = 0; i < 40; i++) glow(g, pseudo(i + 11) * w, 130 + pseudo(i + 31) * 80, 7, '255,230,130', 0.75);
    },
    front: (g, h) => flora(g, h, { soil: '#0a1138', blades: ['#111b4e', '#1d2c6a', '#2f4590', '#5570c0'], petals: ['#8fd8ff', '#c9b4ff', '#ffffff'], seed: 63, count: 420 }),
    cloud: { light: '#7482cc', shade: '#2a3380' },
    motes: { color: '#ffe47a', count: 28, size: 2.4, speed: 7 },
    halo: '190,210,255',
  },

  aurora: {
    sky(g) {
      paintSky(g, W, H, [[0, '#010a18'], [0.45, '#07283a'], [0.75, '#12485a'], [1, '#2a5578']]);
      for (let i = 0; i < 110; i++) circle(g, pseudo(i + 5) * W, pseudo(i + 205) * 300, 0.5 + pseudo(i + 605) * 1.1, `rgba(225,250,255,${(0.25 + pseudo(i + 19) * 0.55).toFixed(2)})`);
      for (const [x, pw, ph] of [[70, 150, 158], [280, 180, 122], [520, 170, 170], [745, 160, 132], [930, 170, 176]]) peak(g, x, 408, pw, ph);
      // frozen lake with the mountains' glow lying on it
      g.fillStyle = vertical(g, 405, H, [[0, '#6fb8c8'], [0.3, '#2f7090'], [1, '#14365a']]);
      g.fillRect(0, 405, W, H - 405);
      for (let i = 0; i < 60; i++) line(g, [[pseudo(i) * W, 412 + pseudo(i + 3) * 60], [pseudo(i) * W + 20 + pseudo(i + 9) * 50, 412 + pseudo(i + 3) * 60]], i % 2 ? 'rgba(150,255,210,0.45)' : 'rgba(200,170,255,0.4)', 1.6);
      glow(g, 180, 388, 90, '120,255,220', 0.45);
      for (const [x, ih, iw] of [[148, 78, 14], [176, 132, 21], [208, 92, 16], [232, 52, 11]]) iceSpire(g, x, 420, ih, iw);
    },
    near(g, w, h) {
      const crest = paintRidge(g, w, h, { base: 144, height: 30, seed: 2.9, top: '#7fa4d0', bottom: '#27406e', rim: '#e8fbff' });
      for (const [x, s] of [[34, 66], [88, 46], [w - 44, 72], [w - 110, 44]]) {
        pine(g, x, crest(x) + 18, s, '#14324e', '#d8f4ff');
      }
      for (const [x, ih, iw] of [[150, 44, 10], [164, 26, 8], [w - 172, 52, 11], [w - 190, 28, 8]]) iceSpire(g, x, crest(x) + 20, ih, iw);
    },
    front(g, h) {
      const w = W + PAD * 2;
      smooth(g, Array.from({ length: 17 }, (_, i) => [(i / 16) * w, h - 40 + Math.sin(i * 2.3) * 11]).concat([[w, h], [0, h]]), vertical(g, h - 50, h, [[0, '#a9c8ea'], [1, '#36548c']]));
      for (let i = 0; i < 46; i++) iceSpire(g, pseudo(i + 90) * w, h - 12 + pseudo(i + 91) * 14, 10 + pseudo(i + 92) * 30, 4 + pseudo(i + 93) * 6);
      for (let i = 0; i < 60; i++) sparkle(g, pseudo(i + 94) * w, h - 36 + pseudo(i + 95) * 34, 1.5 + pseudo(i + 96) * 3, 'rgba(255,255,255,0.85)');
    },
    cloud: { light: '#5f93ac', shade: '#153a54' },
    motes: { color: '#e8fbff', count: 36, size: 2.2, speed: -16 },
    halo: '170,255,230',
  },
};

function auroraCurtain(g, k) {
  const tone = [['90,255,170', '150,110,255'], ['80,220,255', '120,255,190'], ['190,120,255', '255,130,210']][k];
  const top = (x) => 70 + Math.sin(x * 0.009 + k * 2.4) * 36 + Math.sin(x * 0.023 + k) * 12;
  g.globalCompositeOperation = 'lighter';
  for (let x = 0; x < W + PAD * 2; x += 6) {
    const y = top(x);
    const len = 100 + 60 * pseudo(x * 0.13 + k) + 30 * Math.sin(x * 0.03 + k);
    const f = g.createLinearGradient(0, y - 40, 0, y + len);
    stops(f, [[0, `rgba(${tone[1]},0)`], [0.35, `rgba(${tone[1]},0.14)`], [0.72, `rgba(${tone[0]},0.3)`], [0.8, `rgba(${tone[0]},0.18)`], [1, `rgba(${tone[0]},0)`]]);
    g.fillStyle = f;
    g.fillRect(x, y - 40, 7, len + 40);
  }
}

export function drawWorld(ctx, baker, theme, time, reduced) {
  const id = WORLDS[theme] ? theme : 'meadow';
  const world = WORLDS[id];
  const t = reduced ? 0 : time;
  baker.draw(ctx, `sky:${id}`, 0, 0, W, H, (g) => world.sky(g));
  if (id === 'aurora') {
    for (let k = 0; k < 3; k++) {
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 0.5 + k * 2);
      baker.draw(ctx, `aurora:${k}`, -PAD + Math.sin(t * 0.17 + k * 2.1) * PAD, 66 + k * 34, W + PAD * 2, 300, (g) => auroraCurtain(g, k));
    }
    ctx.globalAlpha = 1;
  }
  // twinkles, then drifting clouds
  if (id === 'night' || id === 'aurora') {
    for (let i = 0; i < 12; i++) {
      const tw = 0.5 + 0.5 * Math.sin(t * 1.4 + i * 1.9);
      sparkle(ctx, pseudo(i + 71) * W, 96 + pseudo(i + 72) * 180, 2 + tw * 4, `rgba(255,255,255,${0.35 + tw * 0.5})`);
    }
  }
  const span = W + 320;
  for (let i = 0; i < 3; i++) {
    const x = ((((i * span) / 3 + t * (9 + i * 3) + 80) % span) + span) % span - 260;
    ctx.globalAlpha = id === 'night' || id === 'aurora' ? 0.5 : 0.7;
    baker.draw(ctx, `drift:${id}:${i}`, x, 84 + i * 30, 240, 120, (g) => paintCloud(g, 120, 78, 46 + i * 9, { ...world.cloud, seed: 40 + i * 7 }));
  }
  ctx.globalAlpha = 1;
  baker.draw(ctx, `near:${id}`, -PAD + Math.sin(t * 0.14) * 16, 300, W + PAD * 2, 240, (g) => world.near(g, W + PAD * 2, 240));
  baker.draw(ctx, `front:${id}`, -PAD + Math.sin(t * 0.22 + 2) * 8, 420, W + PAD * 2, 120, (g) => world.front(g, 120));
  drawMotes(ctx, time, { ...world.motes, reduced, seed: 13 });
  baker.draw(ctx, 'vignette', 0, 0, W, H, (g) => paintVignette(g, W, H, '24,8,44', 0.3));
}

// A soft pool behind the pup so its fur never melts into the scene: light behind black Lula, dark behind the pale pups.
export function drawHalo(ctx, baker, id, x, y, r) {
  const dark = id !== 'lula';
  baker.draw(ctx, `halo:${id}:${r}`, x - r, y - r, r * 2, r * 2, (g) => glow(g, r, r, r, dark ? '40,14,66' : '255,240,255', dark ? 0.42 : 0.8));
}

// ---- Gems ----
// Each colour has its own cut, so a gem is told apart by shape as well as hue. Unit outlines, clockwise.
const ring = (n, rx = 1, ry = 1, turn = 0) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * TAU + turn) * rx, -Math.cos((i / n) * TAU + turn) * ry]);
const CUTS = {
  red: [[0, -0.55], [0.45, -0.98], [0.98, -0.82], [1.12, -0.2], [0.66, 0.5], [0, 1.12], [-0.66, 0.5], [-1.12, -0.2], [-0.98, -0.82], [-0.45, -0.98]],
  orange: [[0, -1.2], [0.6, -0.2], [1.15, 0.8], [0, 0.82], [-1.15, 0.8], [-0.6, -0.2]],
  yellow: ring(10, 1.3, 1.3).map(([x, y], i) => (i % 2 ? [x * 0.54, y * 0.54] : [x, y])),
  green: [[-0.5, -1.15], [0.5, -1.15], [0.9, -0.72], [0.9, 0.72], [0.5, 1.15], [-0.5, 1.15], [-0.9, 0.72], [-0.9, -0.72]],
  blue: [[0, -1.3], [0.5, -0.55], [0.92, 0.2], [0.72, 0.85], [0, 1.15], [-0.72, 0.85], [-0.92, 0.2], [-0.5, -0.55]],
  indigo: [[0, -1.3], [0.92, 0], [0, 1.3], [-0.92, 0]],
  violet: ring(6, 1.16, 1.16),
};

function paintGem(g, color, cx, cy, r) {
  const hex = GEM_HEX[color];
  const outer = CUTS[color].map(([x, y]) => [cx + x * r, cy + y * r]);
  const inner = CUTS[color].map(([x, y]) => [cx + x * r * 0.5, cy + y * r * 0.5 - r * 0.04]);
  polygon(g, outer);
  g.lineJoin = 'round';
  g.lineWidth = r * 0.44;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.lineWidth = r * 0.24;
  g.strokeStyle = mix(hex, -0.65);
  g.stroke();
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const nx = outer[j][1] - outer[i][1];
    const ny = outer[i][0] - outer[j][0];
    const light = (-nx * 0.6 - ny * 0.8) / (Math.hypot(nx, ny) || 1); // lit from the top left
    polygon(g, [outer[i], outer[j], inner[j], inner[i]], mix(hex, light > 0 ? light * 0.6 : light * 0.5));
    line(g, [outer[i], inner[i]], 'rgba(255,255,255,0.45)', 0.8);
  }
  polygon(g, inner, vertical(g, cy - r * 0.6, cy + r * 0.6, [[0, mix(hex, 0.7)], [1, mix(hex, 0.05)]]));
  line(g, [...inner, inner[0]], 'rgba(255,255,255,0.7)', 1);
  sparkle(g, cx - r * 0.3, cy - r * 0.38, r * 0.36, '#ffffff');
}

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');

export function drawGem(ctx, baker, color, x, y, r, time, id, reduced) {
  const name = GEM_HEX[color] ? color : 'violet';
  const hex = GEM_HEX[name];
  baker.draw(ctx, `gemglow:${name}:${r}`, x - r * 2.6, y - r * 2.6, r * 5.2, r * 5.2, (g) => {
    glow(g, r * 2.6, r * 2.6, r * 2.6, rgbOf(hex), 0.7);
    glow(g, r * 2.6, r * 2.6, r * 1.6, '255,255,255', 0.6);
  });
  ctx.save();
  ctx.translate(x, y);
  if (!reduced) ctx.rotate(Math.sin(time * 3 + id) * 0.16);
  baker.draw(ctx, `gem:${name}:${r}`, -r * 1.7, -r * 1.7, r * 3.4, r * 3.4, (g) => paintGem(g, name, r * 1.7, r * 1.7, r));
  const tw = reduced ? 0.5 : Math.max(0, Math.sin(time * 4 + id * 1.7));
  if (tw > 0.05) sparkle(ctx, r * 0.62, -r * 0.72, r * (0.25 + 0.65 * tw), `rgba(255,255,255,${0.35 + 0.65 * tw})`);
  ctx.restore();
}

// ---- Storm clouds: a scowling thunderhead with a hard silhouette ----
function paintStorm(g, r, lit) {
  const cx = r * 1.7;
  const cy = r * 1.5;
  const body = () => {
    g.beginPath();
    for (const [dx, dy, k] of [[-0.72, 0.16, 0.5], [0.74, 0.16, 0.5], [-0.34, -0.36, 0.56], [0.36, -0.4, 0.6], [0, 0.04, 0.72], [-0.36, 0.3, 0.46], [0.38, 0.3, 0.46]]) {
      g.moveTo(cx + (dx + k) * r, cy + dy * r);
      g.arc(cx + dx * r, cy + dy * r, k * r, 0, TAU);
    }
    // jagged underside
    g.moveTo(cx - r, cy + r * 0.4);
    for (const [dx, dy] of [[-0.82, 1.0], [-0.52, 0.64], [-0.3, 1.08], [0, 0.7], [0.3, 1.04], [0.52, 0.64], [0.84, 0.98], [1, 0.4]]) g.lineTo(cx + dx * r, cy + dy * r);
    g.closePath();
  };
  glow(g, cx, cy, r * 1.65, lit ? '255,236,150' : '96,40,140', lit ? 0.75 : 0.5);
  body();
  g.lineJoin = 'round';
  g.lineWidth = 7;
  g.strokeStyle = lit ? '#fff3b0' : '#e3d2ff';
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#140a26';
  g.stroke();
  g.fillStyle = vertical(g, cy - r, cy + r, [[0, lit ? '#a99bd0' : '#6b5a92'], [0.5, '#3a2b5c'], [1, '#1c1134']]);
  g.fill();
  for (const [dx, dy, k] of [[-0.36, -0.5, 0.26], [0.3, -0.6, 0.3], [-0.78, 0, 0.2]]) {
    g.beginPath();
    g.arc(cx + dx * r, cy + dy * r, k * r, Math.PI * 0.9, Math.PI * 1.8);
    g.strokeStyle = 'rgba(214,196,255,0.6)';
    g.lineWidth = 3;
    g.stroke();
  }
  // face: glowing eyes under heavy brows, a jagged snarl
  for (const s of [-1, 1]) {
    const ex = cx + s * r * 0.33;
    const ey = cy - r * 0.02;
    glow(g, ex, ey, r * 0.36, '255,210,60', 0.8);
    ellipse(g, ex, ey, r * 0.17, r * 0.14, '#ffe65c');
    circle(g, ex - s * r * 0.04, ey + r * 0.02, r * 0.065, '#3a0a20');
    line(g, [[ex - s * r * 0.24, ey - r * 0.02], [ex + s * r * 0.22, ey - r * 0.27]], '#140a26', r * 0.13);
  }
  polygon(g, [[cx - r * 0.3, cy + r * 0.45], [cx - r * 0.16, cy + r * 0.27], [cx, cy + r * 0.37], [cx + r * 0.16, cy + r * 0.27], [cx + r * 0.3, cy + r * 0.45], [cx + r * 0.15, cy + r * 0.41], [cx, cy + r * 0.52], [cx - r * 0.15, cy + r * 0.41]], '#140a26');
}

function paintBolt(g, r) {
  const pts = [[r * 0.55, 0], [r * 0.95, 0], [r * 0.68, r * 0.4], [r * 0.92, r * 0.4], [r * 0.28, r * 1.05], [r * 0.5, r * 0.55], [r * 0.24, r * 0.55]];
  glow(g, r * 0.6, r * 0.5, r * 0.7, '255,230,90', 0.6);
  polygon(g, pts);
  g.lineJoin = 'round';
  g.lineWidth = 4;
  g.strokeStyle = '#3a1a4a';
  g.stroke();
  polygon(g, pts, '#ffe23f');
}

// `flash` in [0, 1] is the lightning flicker; main.js keeps it under three per second and zero with reduced motion.
export function drawThunderhead(ctx, baker, x, y, r, flash, bob) {
  const box = [x - r * 1.7, y - r * 1.5 + bob, r * 3.4, r * 3];
  ctx.globalAlpha = 0.75 + 0.25 * flash;
  baker.draw(ctx, `bolt:${r}`, x - r * 0.6, y + r * 0.72 + bob, r * 1.3, r * 1.2, (g) => paintBolt(g, r));
  ctx.globalAlpha = 1;
  baker.draw(ctx, `storm:${r}`, ...box, (g) => paintStorm(g, r, false));
  if (flash > 0) {
    ctx.globalAlpha = flash;
    baker.draw(ctx, `storm:${r}:lit`, ...box, (g) => paintStorm(g, r, true));
    ctx.globalAlpha = 1;
  }
}

// ---- Jewel bar ----
function paintSlot(g, color, got) {
  circle(g, 17, 17, 16, '#ffd46b');
  circle(g, 17, 17, 13.5, got ? '#fff6d8' : '#1a0b38');
  if (got) {
    glow(g, 17, 17, 17, rgbOf(GEM_HEX[color]), 0.6);
    paintGem(g, color, 17, 17, 10);
    return;
  }
  // empty: a dim, dashed outline of the cut still to be found
  polygon(g, CUTS[color].map(([x, y]) => [17 + x * 8, 17 + y * 8]));
  g.setLineDash([3, 2.5]);
  g.lineWidth = 1.4;
  g.strokeStyle = 'rgba(226,214,255,0.8)';
  g.stroke();
  g.setLineDash([]);
}

// `opts`: { colors, collected, hearts, maxHearts, title, score, reserve, hurt, pop }
export function drawJewelBar(ctx, baker, { colors, collected, hearts, maxHearts, title, score, reserve, hurt, pop }) {
  const right = W - 12 - reserve;
  const cx = (12 + right) / 2;
  const w = Math.round(right - 12);
  baker.draw(ctx, `bar:${w}`, 12, 8, w, 82, (g) => {
    drawPanel(g, 0, 0, w, 82, { r: 28, top: '#6a2f9e', bottom: '#2c1256', stroke: '#ffd46b', line: 3, sheen: 'rgba(255,230,255,0.35)' });
    roundRect(g, 7, 6, w - 14, 70, 22);
    g.strokeStyle = 'rgba(255,212,107,0.35)';
    g.lineWidth = 1.5;
    g.stroke();
  }, 20);
  const beat = (i) => (hurt > 0 && i === hearts ? 1 + 0.7 * Math.sin(hurt * Math.PI) : 1);
  for (let i = 0; i < maxHearts; i++) {
    const x = 54 + i * 38;
    heart(ctx, x, 48, 17, i < hearts ? '#ffffff' : 'rgba(226,214,255,0.4)');
    heart(ctx, x, 48, 14, i < hearts ? '#ff3b7f' : '#2c1256');
    if (i < hearts) circle(ctx, x - 5, 44, 2.6, 'rgba(255,255,255,0.85)');
    else if (hurt > 0 && i === hearts) {
      ctx.globalAlpha = hurt;
      heart(ctx, x, 48, 17 * beat(i), '#ff3b7f');
      ctx.globalAlpha = 1;
    }
  }
  fitLabel(ctx, title, cx, 29, 20, '#ffffff', { maxWidth: Math.max(150, Math.min(380, right - 350)), font: DISPLAY_FONT, weight: 800 });
  colors.forEach((color, i) => {
    const got = collected.includes(color);
    const x = cx - 111 + i * 37;
    const k = got && pop?.color === color ? 1 + 0.35 * pop.t : 1;
    const s = 34 * k;
    baker.draw(ctx, `slot:${color}:${got}`, x - 17, 45, 34, 34, (g) => paintSlot(g, color, got), 8);
    if (k > 1) sparkle(ctx, x, 62, s * 0.6, 'rgba(255,255,255,0.85)');
  });
  fitLabel(ctx, score, right - 34, 49, 24, '#ffe9a0', { align: 'right', maxWidth: 170, font: DISPLAY_FONT, weight: 800 });
}

// ---- Screens ----
const CONFETTI = ['#ff5f9e', '#ffd23f', '#5fd4ff', '#8ef08a', '#c78bff', '#ffffff'];

export function drawConfetti(ctx, time, reduced) {
  const t = reduced ? 0 : time;
  for (let i = 0; i < 70; i++) {
    const y = (pseudo(i + 2) * H + t * (30 + pseudo(i + 3) * 40)) % H;
    const x = pseudo(i + 4) * W + Math.sin(t * 1.4 + i) * 16;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(pseudo(i + 5) * TAU + t * (1 + pseudo(i)));
    ctx.fillStyle = CONFETTI[i % CONFETTI.length];
    if (i % 4) ctx.fillRect(-4, -2.5, 9, 5);
    else sparkle(ctx, 0, 0, 7, CONFETTI[i % CONFETTI.length]);
    ctx.restore();
  }
}

// `kind`: 'party' (level complete, won), 'sorry' (game over) or 'pause'. `lines` = [title, ...rest]; the last one is the prompt.
export function drawScreen(ctx, baker, kind, lines, { time, reduced, colors, hero }) {
  const party = kind === 'party';
  ctx.fillStyle = kind === 'sorry' ? 'rgba(10,8,34,0.66)' : 'rgba(30,10,54,0.55)';
  ctx.fillRect(0, 0, W, H);
  if (party) {
    ctx.save();
    ctx.translate(W / 2, 290);
    if (!reduced) ctx.rotate(time * 0.08);
    baker.draw(ctx, 'rays', -520, -520, 1040, 1040, (g) => {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU;
        polygon(g, [[520, 520], [520 + Math.cos(a) * 520, 520 + Math.sin(a) * 520], [520 + Math.cos(a + 0.18) * 520, 520 + Math.sin(a + 0.18) * 520]], 'rgba(255,226,150,0.14)');
      }
      glow(g, 520, 520, 420, '255,214,150', 0.45);
    });
    ctx.restore();
    drawConfetti(ctx, time, reduced);
  }
  const pause = kind === 'pause';
  const h = pause ? 170 : 340;
  const x = 170;
  const y = pause ? 185 : 112;
  const sorry = kind === 'sorry';
  baker.draw(ctx, `screen:${kind}`, x, y, 620, h, (g) => {
    drawPanel(g, 0, 0, 620, h, { r: 34, top: sorry ? '#4a447e' : '#7b3ab4', bottom: sorry ? '#1f1c48' : '#35146a', stroke: sorry ? '#b9b4f0' : '#ffd46b', line: 5, sheen: 'rgba(255,255,255,0.3)' });
    roundRect(g, 12, 12, 596, h - 24, 24);
    g.strokeStyle = sorry ? 'rgba(185,180,240,0.4)' : 'rgba(255,212,107,0.45)';
    g.lineWidth = 2;
    g.stroke();
    for (const px of [34, 586]) paintGem(g, px < 310 ? 'red' : 'blue', px, 36, 11);
  }, 30);
  const [title, ...rest] = lines;
  const prompt = rest.pop() ?? '';
  if (pause) {
    drawTitle(ctx, title, W / 2, y + 62, 54, { maxWidth: 520 });
    drawHint(ctx, prompt, W / 2, y + 128, { size: 20, maxWidth: 520 });
    return;
  }
  hero?.(W / 2, y - 16);
  drawTitle(ctx, title, W / 2, y + 74, 46, { maxWidth: 540, rim: sorry ? '#5a4fb0' : '#c5167a', bottom: sorry ? '#d4d0ff' : '#ffe39a' });
  rest.forEach((str, i) => fitLabel(ctx, str, W / 2, y + 132 + i * 36, i ? 19 : 30, i ? '#f3e6ff' : '#ffe9a0', { maxWidth: 540, font: DISPLAY_FONT }));
  // the seven gems of the level: all of them shine in a party, the found ones when the hearts run out
  colors.forEach(({ color, got }, i) => {
    const gx = W / 2 - 150 + i * 50;
    const bob = party && !reduced ? Math.sin(time * 3 + i * 0.7) * 3 : 0;
    baker.draw(ctx, `slot:${color}:${got}`, gx - 17, y + 214 + bob - Math.sin((i / 6) * Math.PI) * 12, 34, 34, (g) => paintSlot(g, color, got), 8);
  });
  drawHint(ctx, prompt, W / 2, y + 298, { size: 20, maxWidth: 520 });
}
