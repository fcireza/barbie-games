// The Paw Valley map art. The ground is painted twice (misty and in colour) at the backing scale and composed only
// when a fade step changes; trees, the bakery and the landmarks are baked sprites. One light: from the upper left.
import { mix, circle, ellipse, glow, sparkle } from '../dog.js';
import { pseudo, polygon, roundRect, vertical } from '../art.js';
import { TILE, COLS, ROWS, MAP, QUEST_IDS, CREATURES, areaAt } from './logic.js';

const W = 960;
const H = 540;
const TAU = Math.PI * 2;
const STEPS = 24; // ground recomposition steps of a colour fade

// ---- tones: every paint function asks for its colours through `c`, so one painter gives both worlds ----
const vivid = (hex) => hex;
const mistCache = new Map();
// The spellbound look: cool and desaturated but with the whole value range, never flat grey.
function misty(hex) {
  let out = mistCache.get(hex);
  if (!out) {
    const n = parseInt(hex.slice(1), 16);
    const src = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    const lum = (src[0] * 0.3 + src[1] * 0.59 + src[2] * 0.11) / 255;
    const ramp = [[18, 20, 52], [72, 104, 138], [206, 228, 240]];
    const t = Math.min(1, Math.max(0, lum * 1.04 - 0.02)) * 2;
    const i = t < 1 ? 0 : 1;
    out = `#${src.map((v, k) => Math.round((ramp[i][k] + (ramp[i + 1][k] - ramp[i][k]) * (t - i)) * 0.84 + v * 0.16).toString(16).padStart(2, '0')).join('')}`;
    mistCache.set(hex, out);
  }
  return out;
}

// ---- where things are ----
const LANDMARKS = {
  '6,2': 'barrels', '29,3': 'library', '10,6': 'well', '4,13': 'lamp', '24,12': 'cart', '21,4': 'lamp', '11,11': 'lamp', '27,10': 'lamp',
};
const TREES = [];
const PROPS = [];
MAP.forEach((row, r) => [...row].forEach((t, c) => {
  if (t !== 'T') return;
  const kind = LANDMARKS[`${c},${r}`];
  if (kind) PROPS.push({ kind, c, r, area: areaAt(c, r) });
  else TREES.push({ c, r, v: Math.floor(pseudo(c * 17 + r * 5) * 3), edge: c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1 });
}));
const BAKERY = { x: 3 * TILE, y: 3 * TILE, w: 5 * TILE, h: 2 * TILE };
const RIVER = { x: 15 * TILE, w: 2 * TILE };
const BRIDGE = { y: 9 * TILE, h: 2 * TILE };

// Dirt paths over walkable ground only (decoration: collisions come from the map).
const PATHS = [
  [[165, 152], [168, 182], [195, 195], [240, 232], [300, 278], [345, 290], [396, 300], [444, 300]],
  [[516, 300], [570, 296], [606, 262], [636, 210], [690, 186], [750, 178], [795, 172]],
  [[570, 296], [612, 350], [660, 380], [700, 420], [735, 438]],
  [[300, 278], [252, 326], [222, 372], [186, 405], [165, 408]],
  [[165, 182], [195, 195]],
];

// ---- ground ----
function path(g, points) {
  g.beginPath();
  g.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i += 1) {
    const [x, y] = points[i];
    g.quadraticCurveTo(x, y, (x + points[i + 1][0]) / 2, (y + points[i + 1][1]) / 2);
  }
  g.lineTo(...points[points.length - 1]);
}

function paintPaths(g, c) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [width, color] of [[34, mix(c('#6f8f34'), 0, 0.45)], [28, c('#b78d55')], [22, c('#dcb57a')], [10, mix(c('#f1d5a0'), 0, 0.7)]]) {
    g.lineWidth = width;
    g.strokeStyle = color;
    for (const p of PATHS) { path(g, p); g.stroke(); }
  }
  // the three path tiles of the map
  for (const [col, row] of [[6, 5], [5, 6], [6, 6]]) ellipse(g, (col + 0.5) * TILE, (row + 0.5) * TILE, 17, 14, c('#dcb57a'));
  // pebbles and crumbly edges
  let n = 0;
  for (const p of PATHS) {
    for (let i = 0; i < p.length - 1; i += 1) {
      for (let k = 0; k < 8; k += 1) {
        n += 1;
        const t = (k + pseudo(n)) / 8;
        const x = p[i][0] + (p[i + 1][0] - p[i][0]) * t + (pseudo(n + 9) - 0.5) * 30;
        const y = p[i][1] + (p[i + 1][1] - p[i][1]) * t + (pseudo(n + 31) - 0.5) * 30;
        const s = 1 + pseudo(n + 3) * 2.2;
        ellipse(g, x + 0.8, y + 1, s, s * 0.7, mix(c('#7a5a34'), 0, 0.55));
        ellipse(g, x, y, s, s * 0.7, c(k % 3 ? '#efd9ac' : '#c4a06c'));
      }
    }
  }
}

function tuft(g, x, y, s, dark, light) {
  g.lineCap = 'round';
  g.lineWidth = 1.6;
  [[-0.9, 0.7], [0, 1.1], [0.85, 0.8]].forEach(([dx, len], i) => {
    g.strokeStyle = i === 1 ? light : dark;
    g.beginPath();
    g.moveTo(x + dx * s * 0.3, y);
    g.quadraticCurveTo(x + dx * s * 0.6, y - s * len * 0.6, x + dx * s, y - s * len);
    g.stroke();
  });
}

function flower(g, x, y, r, petal, heart) {
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * TAU;
    circle(g, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.78, petal);
  }
  circle(g, x, y, r * 0.62, heart);
}

function paintMeadow(g, c) {
  g.fillStyle = c('#7dbb46');
  g.fillRect(0, 0, W, H);
  // large soft patches: light and shade without any grid
  const patches = ['#98cf52', '#5fa23e', '#a9d65c', '#6fb04a', '#4f9444'];
  for (let i = 0; i < 260; i += 1) {
    const x = pseudo(i + 1) * W;
    const y = pseudo(i + 500) * H;
    const r = 18 + pseudo(i + 900) * 46;
    ellipse(g, x, y, r, r * (0.45 + pseudo(i + 77) * 0.3), mix(c(patches[i % patches.length]), 0, 0.3), pseudo(i + 40) * 3);
  }
  for (let i = 0; i < 2600; i += 1) {
    const x = pseudo(i + 2000) * W;
    const y = pseudo(i + 5000) * H;
    ellipse(g, x, y, 1.4, 0.9, mix(c(i % 2 ? '#c6ea72' : '#3f7d34'), 0, 0.6));
  }
  for (let i = 0; i < 620; i += 1) tuft(g, pseudo(i + 8000) * W, pseudo(i + 8700) * H, 4 + pseudo(i + 9400) * 4.5, c('#3d7c33'), c('#bfe56a'));
}

const PETALS = ['#ff6fae', '#ffffff', '#ffd23f', '#b58cff', '#ff8a5c', '#7ec8ff'];
function paintFlowers(g, c) {
  for (let i = 0; i < 120; i += 1) {
    const x = 36 + pseudo(i + 300) * (W - 72);
    const y = 36 + pseudo(i + 640) * (H - 72);
    if (x > RIVER.x - 16 && x < RIVER.x + RIVER.w + 16) continue;
    const color = PETALS[Math.floor(pseudo(i + 11) * PETALS.length)];
    for (let k = 0; k < 2 + (i % 3); k += 1) {
      const fx = x + (pseudo(i * 7 + k) - 0.5) * 22;
      const fy = y + (pseudo(i * 13 + k) - 0.5) * 16;
      ellipse(g, fx + 1.5, fy + 2.5, 3.4, 1.8, mix(c('#1f4a22'), 0, 0.35));
      flower(g, fx, fy, 2.1 + pseudo(i + k) * 0.9, c(color), c(color === '#ffd23f' ? '#c2571c' : '#ffc928'));
    }
  }
}

// Flat things on walkable ground: a garden for Coco, a rug for Olmo, a picnic cloth for Rufo, stones for Lumi.
function paintFlatProps(g, c) {
  // Coco's garden beds
  for (const [x, y] of [[660, 454], [762, 448]]) {
    roundRect(g, x, y, 66, 42, 9);
    g.fillStyle = c('#6e4527');
    g.fill();
    for (let i = 0; i < 3; i += 1) {
      roundRect(g, x + 5, y + 6 + i * 12, 56, 6, 3);
      g.fillStyle = c('#8d5c35');
      g.fill();
      for (let k = 0; k < 5; k += 1) {
        tuft(g, x + 11 + k * 11, y + 10 + i * 12, 6, c('#2f7d2c'), c('#a6e257'));
        if ((i + k) % 2) circle(g, x + 11 + k * 11, y + 10 + i * 12, 2.2, c('#ff8a3c'));
      }
    }
  }
  // Olmo's reading rug
  ellipse(g, 795, 168, 42, 25, c('#7a2f6b'));
  ellipse(g, 795, 168, 36, 20, c('#c9508e'));
  ellipse(g, 795, 168, 24, 13, c('#f3c969'));
  // Rufo's picnic cloth
  g.save();
  g.translate(228, 190);
  g.rotate(-0.14);
  g.fillStyle = c('#f7efe2');
  g.fillRect(-26, -17, 52, 34);
  g.fillStyle = mix(c('#d8436f'), 0, 0.55);
  for (let i = 0; i < 4; i += 1) g.fillRect(-26 + i * 13 + 3, -17, 6, 34);
  for (let i = 0; i < 3; i += 1) g.fillRect(-26, -17 + i * 12 + 3, 52, 6);
  g.restore();
  // stepping stones around Lumi
  for (const [x, y] of [[132, 420], [118, 446], [138, 468], [170, 476], [198, 462], [196, 390]]) {
    ellipse(g, x + 2, y + 3, 11, 7, mix(c('#27422a'), 0, 0.45));
    ellipse(g, x, y, 11, 7, c('#a9a7b4'));
    ellipse(g, x - 2, y - 2, 6, 3, c('#d3d1dc'));
  }
  // mushrooms and small rocks
  for (let i = 0; i < 24; i += 1) {
    const x = 40 + pseudo(i + 1300) * (W - 80);
    const y = 70 + pseudo(i + 1500) * (H - 110);
    if (x > RIVER.x - 14 && x < RIVER.x + RIVER.w + 14) continue;
    ellipse(g, x + 2, y + 3, 6, 2.6, mix(c('#1f4a22'), 0, 0.35));
    if (i % 2) {
      g.fillStyle = c('#f3ead6');
      g.fillRect(x - 1.5, y - 3, 3, 6);
      g.beginPath();
      g.ellipse(x, y - 3, 5.5, 4.5, 0, Math.PI, TAU);
      g.fillStyle = c('#e2483d');
      g.fill();
      circle(g, x - 2, y - 5, 1, c('#ffffff'));
    } else {
      ellipse(g, x, y, 5.5, 4, c('#96929f'));
      ellipse(g, x - 1.5, y - 1.5, 2.5, 1.6, c('#cbc8d4'));
    }
  }
}

// The dense foot of every tree: a solid tile must look solid.
function paintUndergrowth(g, c) {
  for (const t of TREES) {
    const x = (t.c + 0.5) * TILE;
    const y = (t.r + 0.5) * TILE;
    if (t.edge) {
      g.fillStyle = c('#24583a');
      g.fillRect(t.c * TILE, t.r * TILE, TILE, TILE);
      for (let i = 0; i < 6; i += 1) {
        const px = t.c * TILE + pseudo(t.c * 31 + t.r * 7 + i) * TILE;
        const py = t.r * TILE + pseudo(t.c * 3 + t.r * 41 + i) * TILE;
        circle(g, px, py, 7 + pseudo(i + t.c) * 4, c(i % 2 ? '#2f6e3f' : '#1c4a33'));
      }
    }
    // cast shadow, down and to the right
    ellipse(g, x + 9, y + 11, 19, 9, mix(c('#123423'), 0, 0.42));
    ellipse(g, x, y + 9, 15, 8, mix(c('#1a4028'), 0, 0.85));
    for (let i = 0; i < 5; i += 1) circle(g, x - 11 + i * 5.5, y + 8 + pseudo(t.c + i * t.r) * 4, 4.5, c(i % 2 ? '#3d8240' : '#2a6237'));
  }
  for (const p of PROPS) ellipse(g, (p.c + 0.5) * TILE + 7, (p.r + 1) * TILE - 4, 19, 8, mix(c('#123423'), 0, 0.42));
  // the bakery's shadow and stone footing
  polygon(g, [[BAKERY.x + BAKERY.w, BAKERY.y + 8], [BAKERY.x + BAKERY.w + 20, BAKERY.y + 24], [BAKERY.x + BAKERY.w + 20, BAKERY.y + BAKERY.h + 9], [BAKERY.x + 14, BAKERY.y + BAKERY.h + 9], [BAKERY.x, BAKERY.y + BAKERY.h]], mix(c('#123423'), 0, 0.4));
}

// A bank: earth wall with a wavy lip that stays inside the water tile.
function paintBank(g, c, x, side) {
  const edge = (base, amp, seed) => {
    const pts = [[x - side * 5, 0]];
    for (let y = 0; y <= H; y += 12) pts.push([x + side * (base + pseudo(seed + y) * amp), y]);
    pts.push([x - side * 5, H]);
    return pts;
  };
  polygon(g, edge(5, 5, 3), mix(c('#d9f4ff'), 0, 0.55)); // foam
  polygon(g, edge(3, 4, 3), c('#8a6038'));
  polygon(g, edge(1, 3, 3), c('#b98d57'));
  polygon(g, edge(-3, 3, 3), c('#5f9f3c'));
  for (let y = 8; y < H; y += 23) {
    if (y > BRIDGE.y - 14 && y < BRIDGE.y + BRIDGE.h + 8) continue;
    const r = 3 + pseudo(y + side) * 3;
    ellipse(g, x + side * 5, y + pseudo(y) * 9, r, r * 0.75, c('#8d8a99'));
    ellipse(g, x + side * 5 - 1, y + pseudo(y) * 9 - 1, r * 0.5, r * 0.35, c('#d0cdd9'));
    if (pseudo(y * 3 + side) > 0.45) tuft(g, x - side * 1, y + 14, 11, c('#2f6e2c'), c('#a6d857'));
  }
}

function paintRiver(g, c) {
  const { x, w } = RIVER;
  const f = g.createLinearGradient(x, 0, x + w, 0);
  f.addColorStop(0, c('#2a8fc4'));
  f.addColorStop(0.5, c('#185f9e'));
  f.addColorStop(1, c('#3aa5d0'));
  g.fillStyle = f;
  g.fillRect(x, 0, w, H);
  for (let i = 0; i < 90; i += 1) {
    ellipse(g, x + 8 + pseudo(i + 50) * (w - 16), pseudo(i + 90) * H, 2 + pseudo(i) * 5, 1.4, mix(c(i % 3 ? '#63c3e8' : '#0e4a80'), 0, 0.55));
  }
  paintBank(g, c, x, 1);
  paintBank(g, c, x + w, -1);
  for (const [px, py, s] of [[465, 120, 8], [496, 190, 6], [470, 410, 9], [492, 452, 6]]) {
    ellipse(g, px + 2, py + 3, s, s * 0.6, mix(c('#062a4a'), 0, 0.5));
    g.beginPath();
    g.moveTo(px, py);
    g.ellipse(px, py, s, s * 0.65, 0, 0.5, TAU);
    g.closePath();
    g.fillStyle = c('#4cae4a');
    g.fill();
    if (s > 7) flower(g, px - 2, py - 1, 2.6, c('#ff9fce'), c('#ffd23f'));
  }
}

function paintBridge(g, c) {
  const x = RIVER.x - 9;
  const w = RIVER.w + 18;
  const { y, h } = BRIDGE;
  g.fillStyle = mix(c('#04233c'), 0, 0.5);
  g.fillRect(RIVER.x + 4, y + h, RIVER.w - 4, 12); // shadow on the water
  g.fillStyle = c('#5c3a22');
  g.fillRect(x, y - 1, w, h + 4);
  const n = 11;
  for (let i = 0; i < n; i += 1) {
    const px = x + (i * w) / n;
    g.fillStyle = c(['#c9925a', '#b98049', '#d6a069'][i % 3]);
    g.fillRect(px + 0.8, y + 1, w / n - 1.6, h - 2);
    g.fillStyle = mix(c('#ffe3b0'), 0, 0.6);
    g.fillRect(px + 0.8, y + 1, 1.6, h - 2);
    circle(g, px + w / n / 2, y + 8, 1.2, c('#4a2d18'));
    circle(g, px + w / n / 2, y + h - 8, 1.2, c('#4a2d18'));
  }
  rail(g, c, y + 3);
}

// One handrail with its posts, centred on the line `y` (canvas units).
function rail(g, c, y) {
  const x = RIVER.x - 9;
  const w = RIVER.w + 18;
  g.fillStyle = c('#7a4c2a');
  g.fillRect(x, y - 7, w, 4);
  g.fillStyle = c('#e0ac72');
  g.fillRect(x, y - 7, w, 1.5);
  for (let i = 0; i <= 3; i += 1) {
    const px = x + (i * (w - 6)) / 3;
    g.fillStyle = c('#6b4022');
    g.fillRect(px, y - 11, 6, 13);
    ellipse(g, px + 3, y - 11, 4, 2.6, c('#e0ac72'));
  }
}

export function paintGround(g, c) {
  paintMeadow(g, c);
  paintPaths(g, c);
  paintFlowers(g, c);
  paintFlatProps(g, c);
  paintUndergrowth(g, c);
  paintRiver(g, c);
  paintBridge(g, c);
}

// ---- composed ground ----
const makeCanvas = (scale) => {
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * scale);
  cv.height = Math.round(H * scale);
  const g = cv.getContext('2d');
  g.scale(scale, scale);
  return { cv, g };
};

function areaMask(scale, id) {
  const { cv, g } = makeCanvas(scale);
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      if (areaAt(c, r) !== id) continue;
      const x = (c + 0.5) * TILE;
      const y = (r + 0.5) * TILE;
      g.fillStyle = '#000000';
      g.fillRect(x - TILE / 2, y - TILE / 2, TILE, TILE);
      // on the border of the area, ragged blobs of colour creep into the neighbouring mist
      const inside = (dc, dr) => c + dc < 0 || c + dc >= COLS || r + dr < 0 || r + dr >= ROWS || areaAt(c + dc, r + dr) === id;
      if (inside(-1, 0) && inside(1, 0) && inside(0, -1) && inside(0, 1)) continue;
      for (let i = 0; i < 4; i += 1) {
        const seed = c * 53 + r * 7 + i * 131;
        glow(g, x + (pseudo(seed) - 0.5) * 46, y + (pseudo(seed + 1) - 0.5) * 46, 18 + pseudo(seed + 2) * 30, '0,0,0', 0.85);
      }
    }
  }
  return cv;
}

let layers = null;
function buildLayers(scale) {
  const mist = makeCanvas(scale);
  paintGround(mist.g, misty);
  const colour = makeCanvas(scale);
  paintGround(colour.g, vivid);
  const areas = {};
  for (const id of QUEST_IDS) {
    const part = makeCanvas(scale);
    part.g.drawImage(colour.cv, 0, 0, W, H);
    part.g.globalCompositeOperation = 'destination-in';
    part.g.drawImage(areaMask(scale, id), 0, 0, W, H);
    areas[id] = part.cv;
  }
  return { scale, mist: mist.cv, areas, colour: colour.cv, out: makeCanvas(scale), key: '' };
}

// Draws the ground for these fades (0..1 per quest). Without a DOM (tests) it paints straight into ctx.
export function drawGround(ctx, fades, scale) {
  if (typeof document === 'undefined') { paintGround(ctx, vivid); return; }
  if (layers?.scale !== scale) layers = buildLayers(scale);
  const steps = QUEST_IDS.map((id) => Math.round(fades[id] * STEPS));
  const key = steps.join(',');
  if (key !== layers.key) {
    const { g } = layers.out;
    if (steps.every((s) => s === STEPS)) g.drawImage(layers.colour, 0, 0, W, H);
    else {
      g.drawImage(layers.mist, 0, 0, W, H);
      QUEST_IDS.forEach((id, i) => {
        if (!steps[i]) return;
        g.globalAlpha = steps[i] / STEPS;
        g.drawImage(layers.areas[id], 0, 0, W, H);
        g.globalAlpha = 1;
      });
    }
    layers.key = key;
  }
  ctx.drawImage(layers.out.cv, 0, 0, W, H);
}

// Draws a baked sprite in the misty tone, the vivid one, or both while the colour returns.
function toned(ctx, baker, key, fade, x, y, w, h, paint, pad = 4) {
  if (fade < 0.99) baker.draw(ctx, `${key}:m`, x, y, w, h, (g) => paint(g, misty), pad);
  if (fade <= 0.01) return;
  ctx.save();
  if (fade < 0.99) ctx.globalAlpha *= fade;
  baker.draw(ctx, `${key}:c`, x, y, w, h, (g) => paint(g, vivid), pad);
  ctx.restore();
}

// ---- trees ----
const CROWNS = [
  ['#1f5c3a', '#2f8a45', '#63b84a', '#a9de5c'], // oak
  ['#154a44', '#1f7356', '#35a064', '#7fd184'], // fir
  ['#8c3567', '#cc5a92', '#f08cbc', '#ffd0e4'], // blossom
];
const TW = 46;
const TH = 56;

function paintTree(g, c, v, seed) {
  const [deep, dark, mid, light] = CROWNS[v].map(c);
  const x = TW / 2;
  polygon(g, [[x - 6, TH - 3], [x - 3, TH - 22], [x + 3, TH - 22], [x + 6, TH - 3], [x + 2, TH - 6], [x, TH - 3], [x - 2, TH - 6]], c('#6e4527'));
  g.fillStyle = c('#a06a3c');
  g.fillRect(x - 3, TH - 21, 2.5, 16);
  if (v === 1) {
    for (const [y, half, top] of [[TH - 13, 19, 24], [TH - 23, 16, 14], [TH - 33, 12, 2]]) {
      polygon(g, [[x - half, y], [x, top], [x + half, y], [x + half * 0.45, y - 3], [x, y + 2], [x - half * 0.45, y - 3]], deep);
      polygon(g, [[x - half + 3, y - 2], [x, top], [x + 2, y - 2], [x - half * 0.45, y - 5]], mid);
      polygon(g, [[x - half + 7, y - 4], [x - 1, top + 4], [x - 4, y - 6]], light);
      polygon(g, [[x + 2, top + 4], [x + half - 3, y - 2], [x + 2, y - 2]], dark);
    }
    return;
  }
  const clumps = [[-9, 30, 11], [10, 31, 11], [0, 33, 12], [-7, 19, 11], [8, 20, 11], [0, 12, 11]];
  for (const [dx, y, r] of clumps) circle(g, x + dx + 1, y + 2, r + 1.5, deep);
  clumps.forEach(([dx, y, r], i) => {
    circle(g, x + dx, y, r, dark);
    circle(g, x + dx - 2, y - 2.5, r * 0.72, mid);
    circle(g, x + dx - 3.5, y - 4.5, r * 0.34, light);
    for (let k = 0; k < 5; k += 1) {
      const px = x + dx + (pseudo(seed + i * 7 + k) - 0.65) * r * 1.5;
      const py = y + (pseudo(seed + i * 11 + k * 3) - 0.6) * r * 1.4;
      ellipse(g, px, py, 2.4, 1.5, k % 2 ? light : mid, -0.6);
    }
  });
  if (v === 0 && seed % 2) for (const [dx, y] of [[-10, 27], [7, 16], [10, 32]]) circle(g, x + dx, y, 2.3, c('#ff5a5f'));
}

function drawTree(ctx, baker, t, fades) {
  const x = (t.c + 0.5) * TILE - TW / 2;
  const y = (t.r + 1) * TILE - TH + 1;
  const seed = (t.c + t.r) % 2;
  toned(ctx, baker, `tree:${t.v}:${seed}`, fades[areaAt(t.c, t.r)], x, y, TW, TH, (g, c) => paintTree(g, c, t.v, seed + t.v * 10));
}

// ---- landmarks: each sits on one solid tile; the box is 48 x 60 with the tile's bottom at y = 58 ----
const PAINT_PROP = {
  barrels(g, c) {
    for (const [x, y] of [[17, 44], [33, 46]]) {
      roundRect(g, x - 10, y - 14, 20, 27, 6);
      g.fillStyle = c('#a86b37');
      g.fill();
      g.fillStyle = c('#d79a5a');
      g.fillRect(x - 7, y - 13, 4, 25);
      g.fillStyle = c('#4f4a5c');
      g.fillRect(x - 10, y - 8, 20, 3);
      g.fillRect(x - 10, y + 5, 20, 3);
      ellipse(g, x, y - 14, 9, 3.5, c('#e8b878'));
    }
    ellipse(g, 24, 24, 11, 8, c('#f4ecd8'));
    polygon(g, [[20, 17], [28, 17], [24, 21]], c('#d8ccb0'));
  },
  library(g, c) {
    g.fillStyle = c('#6b4022');
    g.fillRect(21, 40, 6, 18);
    g.fillStyle = c('#c98a50');
    g.fillRect(8, 18, 32, 26);
    g.fillStyle = c('#4a2d3a');
    g.fillRect(11, 21, 26, 20);
    ['#e2483d', '#4a90e2', '#ffd23f', '#58b368', '#b47bff', '#ff8a5c'].forEach((col, i) => {
      g.fillStyle = c(col);
      g.fillRect(12 + i * 4.2, 23 + (i % 2) * 2, 3.4, 8 - (i % 2) * 2);
      g.fillRect(12 + i * 4.2, 33 + ((i + 1) % 2) * 2, 3.4, 7 - ((i + 1) % 2) * 2);
    });
    polygon(g, [[3, 20], [24, 4], [45, 20]], c('#8c3f9e'));
    polygon(g, [[3, 20], [24, 4], [24, 20]], c('#b25fc4'));
    circle(g, 24, 4, 2.5, c('#ffd23f'));
  },
  well(g, c) {
    ellipse(g, 24, 50, 17, 8, c('#6f6b80'));
    g.fillStyle = c('#a7a3b6');
    g.fillRect(7, 38, 34, 12);
    g.fillStyle = c('#6f6b80');
    for (let i = 0; i < 4; i += 1) g.fillRect(10 + i * 9, 38 + (i % 2) * 6, 1.5, 6);
    ellipse(g, 24, 38, 17, 7, c('#c9c5d6'));
    ellipse(g, 24, 38, 12, 4.5, c('#14324f'));
    g.fillStyle = c('#6b4022');
    g.fillRect(9, 16, 4, 24);
    g.fillRect(35, 16, 4, 24);
    g.fillRect(23, 18, 1.5, 12);
    g.fillRect(19, 29, 9, 7);
    polygon(g, [[2, 20], [24, 3], [46, 20]], c('#c8433c'));
    polygon(g, [[2, 20], [24, 3], [24, 20]], c('#e86a55'));
  },
  cart(g, c) {
    roundRect(g, 6, 32, 36, 18, 4);
    g.fillStyle = c('#b9773f');
    g.fill();
    g.fillStyle = c('#e2a566');
    g.fillRect(6, 32, 36, 4);
    for (const [x, col] of [[11, '#ff6fae'], [19, '#ffd23f'], [27, '#b58cff'], [36, '#ff8a5c'], [23, '#ffffff']]) {
      tuft(g, x, 34, 9, c('#2f7d2c'), c('#8fd14f'));
      flower(g, x, 24 + (x % 3) * 2, 3, c(col), c('#c2571c'));
    }
    for (const x of [13, 35]) {
      circle(g, x, 50, 7.5, c('#5a361d'));
      circle(g, x, 50, 4.5, c('#d79a5a'));
      circle(g, x, 50, 1.8, c('#5a361d'));
    }
  },
  lamp(g, c) {
    ellipse(g, 24, 54, 12, 5, c('#6f6b80'));
    g.fillStyle = c('#3d3550');
    g.fillRect(21.5, 20, 5, 34);
    g.fillStyle = c('#8b80a8');
    g.fillRect(21.5, 20, 1.6, 34);
    roundRect(g, 15, 6, 18, 17, 4);
    g.fillStyle = c('#3d3550');
    g.fill();
    g.fillStyle = c('#ffe89a');
    g.fillRect(18, 9, 12, 11);
    g.fillStyle = c('#3d3550');
    g.fillRect(23.2, 9, 1.6, 11);
    polygon(g, [[12, 8], [24, 0], [36, 8]], c('#2a2440'));
    for (const [x, col] of [[13, '#ff6fae'], [35, '#ffd23f']]) {
      tuft(g, x, 55, 8, c('#2f7d2c'), c('#8fd14f'));
      flower(g, x, 49, 2.6, c(col), c('#c2571c'));
    }
  },
};

// Warm pool of light, added over the scene (baked once).
export function drawGlow(ctx, baker, x, y, r, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= Math.min(1, alpha);
  baker.draw(ctx, 'glow:warm', x - r, y - r, r * 2, r * 2, (g) => glow(g, r, r, r, '255,190,90', 0.6));
  ctx.restore();
}

function drawProp(ctx, baker, p, fades) {
  const x = (p.c + 0.5) * TILE - 24;
  const y = (p.r + 1) * TILE - 58;
  toned(ctx, baker, `prop:${p.kind}`, fades[p.area], x, y, 48, 60, PAINT_PROP[p.kind]);
  if (p.kind === 'lamp') drawGlow(ctx, baker, x + 24, y + 14, 50, fades[p.area]);
}

// ---- the bakery: the 5 x 2 tiles of '#' walls; the roof rises a little above them ----
const BX = 10; // box padding left of the walls
const BY = 26; // and above them
function paintBakery(g, c, lit) {
  const { w, h } = BAKERY;
  g.save();
  g.translate(BX, BY);
  // chimney
  g.fillStyle = c('#a4503f');
  g.fillRect(112, -22, 18, 30);
  g.fillStyle = c('#7d3a30');
  g.fillRect(124, -22, 6, 30);
  g.fillStyle = c('#5a2a24');
  g.fillRect(109, -25, 24, 6);
  // walls with timber
  g.fillStyle = vertical(g, 24, h, [[0, c('#e9cfa9')], [0.3, c('#fff0d2')], [1, c('#f4dab0')]]);
  g.fillRect(2, 24, w - 4, h - 24);
  g.fillStyle = c('#8a5530');
  for (const x of [2, 46, 100, w - 7]) g.fillRect(x, 24, 5, h - 24);
  g.fillStyle = c('#8d8798');
  g.fillRect(0, h - 5, w, 5);
  // windows with flower boxes
  for (const x of [12, 112]) {
    roundRect(g, x, 32, 27, 19, 3);
    g.fillStyle = c('#7a4a2a');
    g.fill();
    g.fillStyle = lit ? '#ffd968' : c('#8fc6e8');
    g.fillRect(x + 3, 35, 21, 13);
    g.fillStyle = c('#7a4a2a');
    g.fillRect(x + 12.5, 35, 2, 13);
    g.fillStyle = c('#a8632f');
    g.fillRect(x - 1, 50, 29, 4);
    for (let i = 0; i < 5; i += 1) {
      circle(g, x + 2 + i * 6, 49, 3, c('#3d9a3a'));
      circle(g, x + 2 + i * 6, 47.5, 2, c(i % 2 ? '#ff6fae' : '#ff5a5f'));
    }
  }
  // door
  roundRect(g, 62, 31, 24, h - 31, 11);
  g.fillStyle = c('#6b3c22');
  g.fill();
  roundRect(g, 65, 34, 18, h - 36, 9);
  g.fillStyle = c('#b5703c');
  g.fill();
  circle(g, 78, 48, 2, c('#ffd23f'));
  circle(g, 74, 40, 3.5, lit ? '#ffd968' : c('#8fc6e8'));
  // roof with scalloped tiles
  const roof = [[-8, 30], [14, -6], [w - 14, -6], [w + 8, 30]];
  polygon(g, roof, c('#b8306f'));
  g.save();
  polygon(g, roof);
  g.clip();
  for (let row = 0; row < 4; row += 1) {
    for (let i = -1; i < 13; i += 1) {
      const px = i * 14 + (row % 2) * 7;
      circle(g, px, -5 + row * 9, 8.6, c('#8f2257'));
      circle(g, px, -7 + row * 9, 8, c(row < 2 ? '#e8569a' : '#d5468a'));
    }
  }
  polygon(g, [[w * 0.62, -6], [w, -6], [w + 8, 30], [w * 0.55, 30]], mix(c('#3a0b2c'), 0, 0.22));
  g.restore();
  roundRect(g, 10, -11, w - 20, 7, 3.5);
  g.fillStyle = c('#f7b0d0');
  g.fill();
  g.fillStyle = c('#8f2257');
  g.fillRect(-8, 28, w + 16, 4);
  // striped awning over the door
  for (let i = 0; i < 6; i += 1) {
    g.fillStyle = c(i % 2 ? '#ffffff' : '#ff6f91');
    g.fillRect(56 + i * 6, 29, 6, 7);
    circle(g, 59 + i * 6, 36, 3, c(i % 2 ? '#ffffff' : '#ff6f91'));
  }
  // bread sign
  ellipse(g, 74, 12, 19, 14, c('#6b3c22'));
  ellipse(g, 74, 12, 16, 11, c('#fff3da'));
  ellipse(g, 74, 13, 11, 6.5, c('#d98b3a'));
  g.strokeStyle = c('#fbd08a');
  g.lineWidth = 2;
  for (const x of [69, 74, 79]) {
    g.beginPath();
    g.moveTo(x - 1.5, 9);
    g.lineTo(x + 1.5, 13);
    g.stroke();
  }
  g.restore();
}

function drawBakery(ctx, baker, fades, time, reduced) {
  const f = fades.rufo;
  const { x, y, w, h } = BAKERY;
  toned(ctx, baker, 'bakery', f, x - BX, y - BY, w + BX * 2, h + BY + 2, (g, c) => paintBakery(g, c, c === vivid));
  drawGlow(ctx, baker, x + 25, y + 42, 34, f * 0.7);
  drawGlow(ctx, baker, x + 125, y + 42, 34, f * 0.7);
  if (f < 0.5) return;
  for (let i = 0; i < 3; i += 1) {
    const u = reduced ? i / 3 : (time * 0.22 + i / 3) % 1;
    circle(ctx, x + 121 + Math.sin(u * 5) * 4 + u * 10, y - 27 - u * 18, 3 + u * 5, `rgba(255,255,255,${(0.6 * (1 - u)).toFixed(2)})`);
  }
}

// Everything that stands up, for depth sorting by its foot line.
export function scenery(baker, fades, time, reduced) {
  const things = TREES.map((t) => ({ y: (t.r + 1) * TILE, draw: (ctx) => drawTree(ctx, baker, t, fades) }));
  for (const p of PROPS) things.push({ y: (p.r + 1) * TILE, draw: (ctx) => drawProp(ctx, baker, p, fades) });
  things.push({ y: BAKERY.y + BAKERY.h, draw: (ctx) => drawBakery(ctx, baker, fades, time, reduced) });
  // the near handrail of the bridge passes in front of the dog's paws
  things.push({ y: BRIDGE.y + BRIDGE.h + 3, draw: (ctx) => {
    toned(ctx, baker, 'rail', fades.tina, RIVER.x - 12, BRIDGE.y + BRIDGE.h - 14, RIVER.w + 24, 18, (g, c) => {
      g.translate(12 - RIVER.x, 14 - BRIDGE.y - BRIDGE.h);
      rail(g, c, BRIDGE.y + BRIDGE.h + 2);
    });
  } });
  return things;
}

// ---- live layers ----
// Current of the river: glints that drift downstream and foam that breathes at the banks.
export function drawWater(ctx, fades, time, reduced) {
  const t = reduced ? 0 : time;
  for (let i = 0; i < 34; i += 1) {
    const y = (pseudo(i + 4) * H + t * (14 + pseudo(i) * 12)) % H;
    if (y > BRIDGE.y - 12 && y < BRIDGE.y + BRIDGE.h + 8) continue;
    const x = RIVER.x + 11 + pseudo(i + 70) * (RIVER.w - 30);
    const len = 5 + pseudo(i + 8) * 9;
    ctx.fillStyle = `rgba(215,244,255,${(0.35 + 0.35 * Math.sin(t * 2 + i)).toFixed(2)})`;
    ctx.fillRect(x, y, len, 1.8);
  }
  for (let i = 0; i < 6; i += 1) {
    const y = (pseudo(i + 30) * H + t * 20) % H;
    if (y > BRIDGE.y - 12 && y < BRIDGE.y + BRIDGE.h + 8) continue;
    const tina = y > 240 && y < 360 ? fades.tina : 0;
    sparkle(ctx, RIVER.x + 14 + pseudo(i + 5) * 30, y, 3 + tina * 2, `rgba(255,255,255,${(0.45 + 0.4 * Math.sin(t * 3 + i * 2)).toFixed(2)})`);
  }
}

// Mist wisps over the spellbound areas, and butterflies, petals and bloom sparks where the colour is back.
export function drawAtmosphere(ctx, baker, fades, time, reduced) {
  const t = reduced ? 0 : time;
  for (let i = 0; i < 20; i += 1) {
    const x = (pseudo(i + 3) * W + t * (5 + pseudo(i) * 7)) % (W + 160) - 80;
    const y = 60 + pseudo(i + 21) * (H - 90);
    const area = areaAt(Math.max(0, Math.min(COLS - 1, Math.floor(x / TILE))), Math.floor(y / TILE));
    const amount = 1 - fades[area];
    if (amount <= 0.02) continue;
    ctx.save();
    ctx.globalAlpha = amount * (0.55 + 0.25 * Math.sin(t * 0.6 + i));
    baker.draw(ctx, 'wisp', x - 90, y - 22, 180, 44, (g) => {
      for (const [dx, dy, rx] of [[60, 24, 52], [100, 18, 46], [128, 26, 40]]) {
        g.save();
        g.translate(dx, dy);
        g.scale(1, 0.3);
        glow(g, 0, 0, rx, '206,226,255', 0.42);
        g.restore();
      }
    });
    ctx.restore();
  }
  QUEST_IDS.forEach((id, n) => {
    const f = fades[id];
    if (f <= 0.02) return;
    const home = CREATURES[id];
    // the moment the colour returns: sparks over the whole corner
    if (!reduced && f < 0.96) {
      for (let i = 0; i < 26; i += 1) {
        const x = home.x + (pseudo(n * 90 + i) - 0.5) * 420 * f;
        const y = home.y + (pseudo(n * 90 + i + 40) - 0.5) * 280 * f;
        sparkle(ctx, x, y, 3 + pseudo(i) * 6 * (1 - f), `rgba(255,244,170,${(1 - f).toFixed(2)})`);
      }
    }
    for (let i = 0; i < 3; i += 1) {
      const seed = n * 10 + i;
      const x = home.x + (pseudo(seed + 1) - 0.5) * 220 + Math.sin(t * 0.7 + seed) * 26;
      const y = home.y - 24 + (pseudo(seed + 2) - 0.5) * 120 + Math.sin(t * 1.3 + seed * 2) * 12;
      const flap = reduced ? 1 : 0.35 + 0.65 * Math.abs(Math.sin(t * 9 + seed));
      const color = ['#ff8fc7', '#ffd23f', '#9fd8ff'][i];
      ctx.save();
      ctx.globalAlpha = f;
      for (const side of [-1, 1]) {
        ellipse(ctx, x + side * 3.5 * flap, y - 1.5, 4 * flap, 3.6, color, side * 0.5);
        ellipse(ctx, x + side * 2.5 * flap, y + 2.5, 2.6 * flap, 2.2, color, -side * 0.5);
      }
      ctx.fillStyle = '#4a2a5e';
      ctx.fillRect(x - 0.7, y - 3, 1.4, 7);
      ctx.restore();
    }
  });
}

// ---- parchment on wood: HUD, dialogue and end cards. Paint inside a baker. ----
export function paintParchment(g, w, h, { r = 16, rim = 6 } = {}) {
  g.save();
  g.shadowColor = 'rgba(20,8,30,0.45)';
  g.shadowBlur = 12;
  g.shadowOffsetY = 4;
  roundRect(g, 0, 0, w, h, r);
  g.fillStyle = vertical(g, 0, h, [[0, '#b57a45'], [1, '#6e4224']]);
  g.fill();
  g.restore();
  roundRect(g, 1.5, 1.5, w - 3, h - 3, r - 1.5);
  g.strokeStyle = 'rgba(255,222,170,0.65)';
  g.lineWidth = 1.5;
  g.stroke();
  roundRect(g, rim, rim, w - rim * 2, h - rim * 2, r - rim * 0.6);
  g.fillStyle = vertical(g, rim, h - rim, [[0, '#fff8e6'], [1, '#f6e3b8']]);
  g.fill();
  g.strokeStyle = '#e8c887';
  g.lineWidth = 1.5;
  g.stroke();
  for (let i = 0; i < (w * h) / 700; i += 1) {
    ellipse(g, rim + 4 + pseudo(i) * (w - rim * 2 - 8), rim + 3 + pseudo(i + 99) * (h - rim * 2 - 6), 1 + pseudo(i + 7), 0.8, 'rgba(160,115,55,0.16)');
  }
  for (const [x, y] of [[rim + 5, rim + 5], [w - rim - 5, rim + 5], [rim + 5, h - rim - 5], [w - rim - 5, h - rim - 5]]) {
    circle(g, x, y, 2.6, '#c99a4e');
    circle(g, x - 0.8, y - 0.8, 1, '#fff0c4');
  }
}
