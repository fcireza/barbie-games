// Style Chests runway scenes (pass 5, step B). The six backdrops drawn with canvas 2D primitives only, at a 960x540 logical size.
// No DOM, no clock, no Math.random: each scene is a fixed picture (confetti, stars and flakes come from a seeded generator), so a bake
// is deterministic and bounded (well under 1500 ctx calls, a handful of gradients created ONCE at bake time).
//   SCENE_IDS, SCENE_W, SCENE_H   the six ids (BACKDROPS order) and the logical size
//   drawScene(ctx, id, w, h)      paints scene `id` scaled to a w x h canvas; false (and nothing drawn) for an unknown id
//   createSceneCache({ makeCanvas, draw?, w?, h?, perFrame? })
//                                 { get(id), has(id), beginFrame() }: bakes a scene the first time it is asked for, at most `perFrame`
//                                 (1) bakes between two beginFrame() calls (get returns null when the budget is spent: ask again next
//                                 frame), and reuses the canvas for ever. Unknown ids (the default 'stage' too) are never baked.
export const SCENE_W = 960;
export const SCENE_H = 540;
export const SCENE_IDS = ['party', 'beach', 'snow', 'garden', 'night', 'rainbow'];

const W = SCENE_W;
const H = SCENE_H;
const TAU = Math.PI * 2;

// Small deterministic generator (mulberry32): the same seed always gives the same confetti and stars.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Primitives (each one is a few ctx calls) ----
const lin = (g, x0, y0, x1, y1, list) => {
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of list) grad.addColorStop(o, c);
  return grad;
};
const rad = (g, x, y, r0, r1, list) => {
  const grad = g.createRadialGradient(x, y, r0, x, y, r1);
  for (const [o, c] of list) grad.addColorStop(o, c);
  return grad;
};
const sky = (g, list, y1 = H) => { g.fillStyle = lin(g, 0, 0, 0, y1, list); g.fillRect(0, 0, W, H); };
const box = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const disc = (g, x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = c; g.fill(); };
const oval = (g, x, y, rx, ry, c) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fillStyle = c; g.fill(); };
const poly = (g, pts, c) => {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
  g.fillStyle = c;
  g.fill();
};
const line = (g, x0, y0, x1, y1, w, c) => {
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.lineWidth = w;
  g.strokeStyle = c;
  g.stroke();
};
const glint = (g, x, y, s, c) => { // a four-point sparkle
  g.beginPath();
  g.moveTo(x, y - s);
  g.quadraticCurveTo(x, y, x + s, y);
  g.quadraticCurveTo(x, y, x, y + s);
  g.quadraticCurveTo(x, y, x - s, y);
  g.quadraticCurveTo(x, y, x, y - s);
  g.fillStyle = c;
  g.fill();
};
const cloud = (g, x, y, s, c) => { // a soft puffy cloud about 120s wide
  oval(g, x, y + 10 * s, 60 * s, 16 * s, c);
  disc(g, x - 26 * s, y, 20 * s, c);
  disc(g, x + 4 * s, y - 10 * s, 26 * s, c);
  disc(g, x + 32 * s, y + 2 * s, 18 * s, c);
};
// A rolling hill: fills from a wavy ridge down to the bottom of the canvas.
const hill = (g, base, amp, phase, freq, c) => {
  g.beginPath();
  g.moveTo(-10, H + 10);
  for (let x = -10; x <= W + 10; x += 30) g.lineTo(x, base + amp * Math.sin(x * freq + phase));
  g.lineTo(W + 10, H + 10);
  g.closePath();
  g.fillStyle = c;
  g.fill();
};
const pine = (g, x, y, s, body, cap) => { // y is the foot of the trunk
  box(g, x - 3 * s, y - 10 * s, 6 * s, 10 * s, '#7a5a48');
  for (let i = 0; i < 3; i += 1) {
    const w = (26 - i * 6) * s;
    const top = y - (22 + i * 20) * s;
    poly(g, [[x, top - 26 * s], [x + w, top + 8 * s], [x - w, top + 8 * s]], body);
    if (cap) poly(g, [[x, top - 26 * s], [x + w * 0.45, top - 8 * s], [x - w * 0.45, top - 8 * s]], cap);
  }
};
// A point on the quadratic curve p0-c-p2.
const along = (p0, c, p2, t) => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p2[1]];

// ---- The six scenes ----
function party(g) {
  const r = rng(11);
  sky(g, [[0, '#9a63e6'], [0.55, '#e48be0'], [1, '#ffb3d9']]);
  // the stage floor with a spotlight pool
  g.fillStyle = lin(g, 0, 400, 0, H, [[0, '#8f4fd0'], [1, '#c76ad8']]);
  g.fillRect(0, 400, W, H - 400);
  for (let i = 0; i < 10; i += 1) line(g, i * 110 - 20, 400, i * 110 - 50, H, 2, 'rgba(255,255,255,0.14)');
  // the spotlight: a cone from the top and a bright pool on the floor
  poly(g, [[450, 0], [510, 0], [760, 470], [200, 470]], 'rgba(255,255,255,0.20)');
  poly(g, [[465, 0], [495, 0], [620, 470], [340, 470]], 'rgba(255,255,255,0.16)');
  g.fillStyle = rad(g, 480, 470, 0, 300, [[0, 'rgba(255,255,255,0.75)'], [0.6, 'rgba(255,230,250,0.3)'], [1, 'rgba(255,230,250,0)']]);
  g.fillRect(120, 380, 720, 160);
  // two garlands of bunting
  const flags = ['#ff5fa8', '#ffd23f', '#6fd6ff', '#ffffff', '#b58cff', '#7be0a0'];
  for (const [p0, c, p2] of [[[-10, 24], [480, 150], [W + 10, 24]], [[-10, 70], [480, 190], [W + 10, 70]]]) {
    g.beginPath();
    g.moveTo(p0[0], p0[1]);
    g.quadraticCurveTo(c[0], c[1], p2[0], p2[1]);
    g.lineWidth = 3;
    g.strokeStyle = '#fff4fb';
    g.stroke();
    for (let i = 0; i < 17; i += 1) {
      const [x, y] = along(p0, c, p2, (i + 0.5) / 17);
      poly(g, [[x - 17, y], [x + 17, y], [x, y + 36]], flags[(i + p0[1]) % flags.length]);
    }
  }
  // confetti: little tilted rectangles and dots
  const tints = ['#ffe066', '#7fe3ff', '#ffffff', '#ff7ab8', '#9dffb4', '#c9a6ff'];
  for (let i = 0; i < 70; i += 1) {
    const x = r() * W;
    const y = 110 + r() * 380;
    const a = r() * TAU;
    const c = tints[i % tints.length];
    if (i % 3 === 0) disc(g, x, y, 3 + r() * 3, c);
    else poly(g, [[x + Math.cos(a) * 8, y + Math.sin(a) * 8], [x + Math.cos(a + 1.2) * 4, y + Math.sin(a + 1.2) * 4], [x - Math.cos(a) * 8, y - Math.sin(a) * 8], [x - Math.cos(a + 1.2) * 4, y - Math.sin(a + 1.2) * 4]], c);
  }
  for (let i = 0; i < 14; i += 1) glint(g, 40 + r() * 880, 120 + r() * 300, 5 + r() * 5, 'rgba(255,255,255,0.85)');
}

function beach(g) {
  const r = rng(23);
  sky(g, [[0, '#6fd0ff'], [1, '#d9f5ff']], 310);
  g.fillStyle = rad(g, 790, 100, 0, 170, [[0, 'rgba(255,240,150,0.9)'], [1, 'rgba(255,240,150,0)']]);
  g.fillRect(620, 0, 340, 270);
  disc(g, 790, 100, 46, '#ffd84a');
  disc(g, 790, 100, 34, '#fff1a0');
  cloud(g, 170, 90, 1, 'rgba(255,255,255,0.95)');
  cloud(g, 420, 140, 0.7, 'rgba(255,255,255,0.9)');
  cloud(g, 600, 60, 0.6, 'rgba(255,255,255,0.85)');
  // the sea: a gradient band with rows of soft waves
  g.fillStyle = lin(g, 0, 300, 0, 420, [[0, '#35bfe6'], [1, '#8ae6ee']]);
  g.fillRect(0, 300, W, 120);
  for (let row = 0; row < 4; row += 1) {
    for (let i = 0; i < 9; i += 1) {
      const x = ((i * 130 + row * 55 + r() * 20) % 820) + 20;
      const y = 318 + row * 24;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 22, y - 9, x + 44, y);
      g.quadraticCurveTo(x + 66, y + 9, x + 88, y);
      g.lineWidth = 3;
      g.strokeStyle = `rgba(255,255,255,${0.55 - row * 0.08})`;
      g.stroke();
    }
  }
  // the sand with a foamy edge
  g.beginPath();
  g.moveTo(-10, H + 10);
  for (let x = -10; x <= W + 10; x += 30) g.lineTo(x, 404 + 9 * Math.sin(x * 0.02));
  g.lineTo(W + 10, H + 10);
  g.closePath();
  g.fillStyle = lin(g, 0, 400, 0, H, [[0, '#ffeab8'], [1, '#f5cd86']]);
  g.fill();
  g.beginPath();
  for (let x = -10; x <= W + 10; x += 30) g.lineTo(x, 402 + 9 * Math.sin(x * 0.02));
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.stroke();
  // an umbrella with a towel, and a few shells
  line(g, 150, 470, 150, 330, 6, '#8a5a3a');
  const stripes = ['#ff6f91', '#fffaf0'];
  for (let i = 0; i < 6; i += 1) {
    g.beginPath();
    g.moveTo(150, 330);
    g.arc(150, 392, 110, Math.PI * (1 + i / 6), Math.PI * (1 + (i + 1) / 6));
    g.closePath();
    g.fillStyle = stripes[i % 2];
    g.fill();
  }
  disc(g, 150, 326, 6, '#8a5a3a');
  poly(g, [[190, 470], [330, 470], [345, 505], [175, 505]], '#6fd6ff');
  for (let i = 0; i < 4; i += 1) box(g, 195 + i * 36, 470, 14, 35, 'rgba(255,255,255,0.7)');
  for (let i = 0; i < 9; i += 1) oval(g, 420 + r() * 480, 440 + r() * 85, 7, 5, i % 2 ? '#ffc4d6' : '#fff4e0');
}

function snow(g) {
  const r = rng(37);
  sky(g, [[0, '#a9d4ff'], [0.6, '#d3eaff'], [1, '#f2f9ff']]);
  // far mountains with snow caps
  for (const [x, top, w, c] of [[170, 150, 220, '#b7cdf0'], [430, 110, 260, '#aac4ee'], [730, 140, 240, '#b7cdf0']]) {
    poly(g, [[x, top], [x + w, 380], [x - w, 380]], c);
    poly(g, [[x, top], [x + w * 0.32, top + (380 - top) * 0.32], [x - w * 0.32, top + (380 - top) * 0.32]], '#ffffff');
  }
  // snowy hills
  hill(g, 360, 18, 0.5, 0.012, '#e4f1ff');
  hill(g, 410, 22, 2.1, 0.009, '#f4faff');
  pine(g, 90, 430, 1.1, '#3f8f7a', '#ffffff');
  pine(g, 200, 400, 0.8, '#4aa088', '#ffffff');
  pine(g, 790, 410, 0.9, '#3f8f7a', '#ffffff');
  pine(g, 890, 440, 1.2, '#4aa088', '#ffffff');
  pine(g, 720, 380, 0.6, '#5bb199', '#ffffff');
  hill(g, 470, 16, 4.2, 0.011, '#ffffff');
  g.fillStyle = lin(g, 0, 470, 0, H, [[0, 'rgba(190,215,245,0)'], [1, 'rgba(190,215,245,0.6)']]);
  g.fillRect(0, 470, W, H - 470);
  // falling flakes, frozen as dots
  for (let i = 0; i < 130; i += 1) disc(g, r() * W, r() * H, i % 5 === 0 ? 4.5 : 2 + r() * 1.8, `rgba(255,255,255,${0.75 + r() * 0.25})`);
  for (let i = 0; i < 8; i += 1) glint(g, 40 + r() * 880, 30 + r() * 300, 6 + r() * 3, 'rgba(255,255,255,0.95)');
}

function garden(g) {
  const r = rng(51);
  sky(g, [[0, '#9fdcff'], [0.7, '#d8f6ff'], [1, '#f1ffd8']], 380);
  cloud(g, 200, 80, 0.9, 'rgba(255,255,255,0.95)');
  cloud(g, 760, 110, 0.8, 'rgba(255,255,255,0.92)');
  hill(g, 330, 26, 0.3, 0.01, '#9fe08a');
  hill(g, 390, 22, 2.4, 0.013, '#7fd36f');
  hill(g, 450, 14, 4.6, 0.012, '#5fc25e');
  // a trellis arch behind the dog: posts, lattice and a ring of roses
  for (const x of [330, 630]) {
    box(g, x - 9, 215, 18, 250, '#fffaf0');
    line(g, x - 9, 215, x - 9, 465, 2, '#d9cdb8');
    for (let i = 0; i < 6; i += 1) line(g, x - 9, 240 + i * 38, x + 9, 262 + i * 38, 3, '#e9dcc4');
  }
  g.beginPath();
  g.arc(480, 225, 150, Math.PI, 0);
  g.lineWidth = 18;
  g.strokeStyle = '#fffaf0';
  g.stroke();
  g.beginPath();
  g.arc(480, 225, 150, Math.PI, 0);
  g.lineWidth = 2;
  g.strokeStyle = '#d9cdb8';
  g.stroke();
  for (let i = 0; i < 15; i += 1) {
    const a = Math.PI + ((i + 0.5) * Math.PI) / 15;
    const x = 480 + Math.cos(a) * 150;
    const y = 225 + Math.sin(a) * 150;
    disc(g, x, y + 6, 11, '#3fa04a');
    disc(g, x + 3, y, 8, i % 3 === 0 ? '#ffd23f' : i % 3 === 1 ? '#ff7ab8' : '#ffffff');
  }
  // flowers in the foreground
  const petals = ['#ff6fa8', '#ffd23f', '#ffffff', '#b58cff', '#ff9a6a'];
  for (let i = 0; i < 26; i += 1) {
    const x = 20 + r() * 920;
    const y = 440 + r() * 90;
    const s = 0.8 + r() * 0.7;
    line(g, x, y, x, y + 26 * s, 3, '#3fa04a');
    for (let k = 0; k < 5; k += 1) disc(g, x + Math.cos((k * TAU) / 5) * 6 * s, y + Math.sin((k * TAU) / 5) * 6 * s, 5 * s, petals[i % petals.length]);
    disc(g, x, y, 4 * s, '#ffe27a');
  }
  // butterflies
  for (const [x, y, c] of [[150, 250, '#ff8ac4'], [250, 330, '#ffd23f'], [740, 270, '#8ad0ff'], [840, 190, '#c79bff']]) {
    oval(g, x - 8, y - 4, 9, 6, c);
    oval(g, x + 8, y - 4, 9, 6, c);
    oval(g, x - 6, y + 5, 6, 5, 'rgba(255,255,255,0.8)');
    oval(g, x + 6, y + 5, 6, 5, 'rgba(255,255,255,0.8)');
    line(g, x, y - 8, x, y + 9, 2.5, '#5a2a6a');
  }
}

function night(g) {
  const r = rng(67);
  sky(g, [[0, '#4650b8'], [0.55, '#8668d2'], [1, '#f0a0cc']]);
  for (let i = 0; i < 60; i += 1) {
    const x = r() * W;
    const y = r() * 320;
    if (i % 4 === 0) glint(g, x, y, 5 + r() * 4, '#fffbe0');
    else disc(g, x, y, 1.2 + r() * 1.6, 'rgba(255,255,255,0.9)');
  }
  // the moon, with a halo
  g.fillStyle = rad(g, 770, 120, 30, 170, [[0, 'rgba(255,250,200,0.55)'], [1, 'rgba(255,250,200,0)']]);
  g.fillRect(600, 0, 340, 300);
  disc(g, 770, 120, 50, '#fff6c8');
  disc(g, 752, 108, 9, '#f0e2a4');
  disc(g, 788, 136, 12, '#f0e2a4');
  disc(g, 790, 96, 6, '#f0e2a4');
  // hill silhouettes in indigo, with a few lit windows and fireflies
  hill(g, 360, 24, 0.9, 0.01, '#5a55b0');
  hill(g, 420, 20, 3.0, 0.012, '#47439c');
  for (const [x, y] of [[120, 400], [260, 420], [820, 410]]) {
    box(g, x - 16, y, 32, 28, '#383488');
    poly(g, [[x - 20, y], [x + 20, y], [x, y - 20]], '#2f2b7a');
    box(g, x - 4, y + 8, 8, 10, '#ffe27a');
  }
  pine(g, 60, 470, 1.2, '#2f2b7a', null);
  pine(g, 900, 480, 1.3, '#2f2b7a', null);
  pine(g, 330, 450, 0.8, '#3a3589', null);
  hill(g, 480, 14, 5.1, 0.011, '#38347f');
  for (let i = 0; i < 12; i += 1) {
    const x = 30 + r() * 900;
    const y = 380 + r() * 130;
    disc(g, x, y, 5, 'rgba(255,240,150,0.35)');
    disc(g, x, y, 2.2, '#fff4a8');
  }
}

function rainbow(g) {
  const r = rng(83);
  sky(g, [[0, '#3fa9ff'], [0.7, '#9fe0ff'], [1, '#e2f8ff']]);
  g.fillStyle = rad(g, 480, 300, 0, 460, [[0, 'rgba(255,255,255,0.65)'], [1, 'rgba(255,255,255,0)']]);
  g.fillRect(0, 0, W, 540);
  // seven saturated bands
  const bands = ['#ff2d4a', '#ff8a14', '#ffe014', '#2fd64a', '#1f8dff', '#4b3fe0', '#b03cf0'];
  g.lineWidth = 30;
  bands.forEach((c, i) => {
    g.beginPath();
    g.arc(480, 540, 440 - i * 29, Math.PI, TAU);
    g.strokeStyle = c;
    g.stroke();
  });
  // clouds at both feet of the arc
  for (const [x, y, s] of [[70, 470, 1.5], [180, 500, 1.1], [890, 470, 1.5], [780, 500, 1.1], [480, 120, 0.6]]) cloud(g, x, y, s, 'rgba(255,255,255,0.97)');
  // rolling green hills
  hill(g, 470, 12, 0.5, 0.012, '#4fd96a');
  hill(g, 505, 10, 2.5, 0.015, '#2fc457');
  // glitter
  const glitter = ['#ffffff', '#fff29a', '#ffb3ec', '#a8f0ff'];
  for (let i = 0; i < 46; i += 1) glint(g, r() * W, r() * 430, 4 + r() * 8, glitter[i % glitter.length]);
  for (let i = 0; i < 40; i += 1) disc(g, r() * W, r() * 480, 1.5 + r() * 1.5, 'rgba(255,255,255,0.9)');
}

const PAINT = { party, beach, snow, garden, night, rainbow };

// Paints scene `id` into `ctx`, scaled from the 960x540 logical size to w x h. Returns false (drawing nothing) for an unknown id.
export function drawScene(ctx, id, w = W, h = H) {
  const paint = Object.hasOwn(PAINT, id) ? PAINT[id] : null;
  if (!paint) return false;
  ctx.save();
  ctx.scale(w / W, h / H);
  paint(ctx);
  ctx.restore();
  return true;
}

// Lazy, budgeted cache of baked scenes. `makeCanvas(w, h)` returns a canvas-like ({ width, height, getContext('2d') }).
export function createSceneCache({ makeCanvas, draw = drawScene, w = W, h = H, perFrame = 1 }) {
  const baked = new Map();
  let budget = perFrame;
  return {
    has: (id) => baked.has(id),
    beginFrame() { budget = perFrame; },
    get(id) {
      if (baked.has(id)) return baked.get(id);
      if (!SCENE_IDS.includes(id) || budget <= 0) return null;
      budget -= 1;
      const canvas = makeCanvas(w, h);
      canvas.width = w;
      canvas.height = h;
      draw(canvas.getContext('2d'), id, w, h);
      baked.set(id, canvas);
      return canvas;
    },
  };
}
