// The night treasure boutique behind Style Chests: rooms, stage, chests and light. Every painter here is meant to run
// inside a baker (see art.js createBaker), so gradients and shadows are free at frame time. Original canvas art only.
import { mix, circle, ellipse, stops, glow, sparkle } from '../dog.js';
import { polygon, roundRect, vertical, paintVignette, pseudo, withShadow } from '../art.js';

const TAU = Math.PI * 2;

export const RARITY_LIGHT = { common: '#8fd3ff', rare: '#d9b8ff', magic: '#ffd23f' };
export const RARITY_RGB = { common: '120,200,255', rare: '190,140,255', magic: '255,205,60' };

// Colour is never the only signal: a circle is common, a diamond rare, a star magic.
export function rarityEmblem(ctx, rarity, cx, cy, r) {
  ctx.beginPath();
  if (rarity === 'magic') {
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const k = i % 2 ? r * 0.48 : r * 1.15;
      ctx.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k);
    }
  } else if (rarity === 'rare') {
    ctx.moveTo(cx, cy - r * 1.15);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r * 1.15);
    ctx.lineTo(cx - r, cy);
  } else ctx.arc(cx, cy, r * 0.85, 0, TAU);
  ctx.closePath();
  ctx.fillStyle = RARITY_LIGHT[rarity] ?? RARITY_LIGHT.common;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.2);
  ctx.strokeStyle = '#3a1450';
  ctx.stroke();
}

// ---- Small pieces ----

function coin(g, x, y, r, tilt = 0.45) {
  ellipse(g, x, y + r * 0.18, r, r * tilt, '#8a5200');
  ellipse(g, x, y, r, r * tilt, '#ffc629');
  ellipse(g, x, y, r * 0.62, r * tilt * 0.6, '#ffe27a');
  ellipse(g, x - r * 0.35, y - r * tilt * 0.35, r * 0.2, r * 0.08, '#fffbe0');
}

export function paintCoinPile(g, x, y, w, seed = 1, count = 26) {
  ellipse(g, x, y + 4, w * 0.62, w * 0.09, 'rgba(10,2,20,0.45)');
  for (let i = 0; i < count; i += 1) {
    const u = pseudo(seed + i) * 2 - 1;
    const lift = (1 - Math.abs(u)) * w * 0.22 * pseudo(seed + i * 7);
    coin(g, x + u * w * 0.5, y - lift, 7 + pseudo(seed + i * 3) * 4);
  }
  sparkle(g, x - w * 0.2, y - w * 0.2, 7, '#fffbe0');
}

// A velvet drape hanging from the top: `w` wide at x, tied back toward `side` (-1 left wall, 1 right wall).
function curtain(g, x, w, h, side) {
  const hem = (u) => {
    const k = side < 0 ? u : 1 - u; // 0 at the wall
    return h * (1 - 0.34 * Math.sin(Math.PI * Math.min(1, k * 1.1)) * (k > 0.12 ? 1 : k / 0.12) * k);
  };
  const folds = 7;
  for (let i = 0; i < folds; i += 1) {
    const u0 = i / folds;
    const u1 = (i + 1) / folds;
    const f = g.createLinearGradient(x + u0 * w, 0, x + u1 * w, 0);
    stops(f, [[0, '#4a0b2e'], [0.45, '#b01f5f'], [0.62, '#d5457f'], [1, '#56103a']]);
    polygon(g, [[x + u0 * w, -4], [x + u1 * w, -4], [x + u1 * w, hem(u1)], [x + (u0 + u1) * 0.5 * w, hem((u0 + u1) / 2) + 8], [x + u0 * w, hem(u0)]], f);
  }
  // the gold tie-back
  const tx = side < 0 ? x : x + w;
  g.strokeStyle = '#ffd566';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(tx, h * 0.55);
  g.quadraticCurveTo(tx - side * w * 0.5, h * 0.66, tx - side * w * 0.9, h * 0.6);
  g.stroke();
  circle(g, tx - side * w * 0.9, h * 0.6, 6, '#ffd566');
  polygon(g, [[tx - side * w * 0.9 - 6, h * 0.6], [tx - side * w * 0.9 + 6, h * 0.6], [tx - side * w * 0.9 + 9, h * 0.6 + 26], [tx - side * w * 0.9 - 9, h * 0.6 + 26]], '#e8a93a');
}

function valance(g, w, y = 0, depth = 22) {
  const n = 12;
  const step = w / n;
  g.beginPath();
  g.moveTo(0, y - 6);
  g.lineTo(w, y - 6);
  g.lineTo(w, y + depth * 0.5);
  for (let i = n - 1; i >= 0; i -= 1) g.quadraticCurveTo(i * step + step / 2, y + depth * 1.7, i * step, y + depth * 0.5);
  g.closePath();
  g.fillStyle = vertical(g, y, y + depth * 1.4, [[0, '#4a0b2e'], [1, '#a81d5a']]);
  g.fill();
  g.strokeStyle = '#ffd566';
  g.lineWidth = 2.5;
  g.stroke();
}

function sconce(g, x, y) {
  glow(g, x, y - 12, 110, '255,190,90', 0.5);
  roundRect(g, x - 5, y, 10, 30, 4);
  g.fillStyle = '#c98f2e';
  g.fill();
  g.strokeStyle = '#ffd566';
  g.lineWidth = 3;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(x, y + 16);
    g.quadraticCurveTo(x + s * 22, y + 20, x + s * 20, y - 2);
    g.stroke();
    g.fillStyle = '#fff6da';
    g.fillRect(x + s * 20 - 3, y - 16, 6, 14);
    ellipse(g, x + s * 20, y - 21, 3.5, 7, '#ffd23f');
    ellipse(g, x + s * 20, y - 19, 1.8, 4, '#ffffff');
  }
}

function bottle(g, x, y, color, tall) {
  const h = tall ? 26 : 18;
  roundRect(g, x - 8, y - h, 16, h, tall ? 5 : 9);
  g.fillStyle = vertical(g, y - h, y, [[0, mix(color, 0.45)], [1, mix(color, -0.3)]]);
  g.fill();
  g.fillStyle = '#ffd566';
  g.fillRect(x - 3, y - h - 6, 6, 6);
  circle(g, x, y - h - 8, 3.5, '#fff2b0');
  g.fillStyle = 'rgba(255,255,255,0.65)';
  g.fillRect(x - 5, y - h + 4, 2.5, h - 8);
}

function hatBox(g, x, y, color) {
  roundRect(g, x - 17, y - 20, 34, 20, 4);
  g.fillStyle = color;
  g.fill();
  g.fillStyle = mix(color, 0.3);
  g.fillRect(x - 20, y - 24, 40, 7);
  g.fillStyle = '#ffd566';
  g.fillRect(x - 2.5, y - 24, 5, 24);
}

function displayShelf(g, x, y, w, seed) {
  for (let i = 0; i < 3; i += 1) {
    const cx = x + 22 + i * ((w - 44) / 2);
    const pick = Math.floor(pseudo(seed + i) * 3);
    const color = ['#5fc8e8', '#b47bff', '#ff7cc4', '#7af0c8'][(seed + i) % 4];
    if (pick === 0) hatBox(g, cx, y, color);
    else bottle(g, cx, y, color, pick === 1);
  }
  g.fillStyle = '#c98f2e';
  g.fillRect(x, y, w, 5);
  g.fillStyle = '#ffe7a3';
  g.fillRect(x, y, w, 1.5);
  g.fillStyle = 'rgba(10,2,20,0.35)';
  g.fillRect(x + 4, y + 5, w - 8, 6);
}

function archPath(g, x, y, w, h) {
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x, y + w / 2);
  g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  g.lineTo(x + w, y + h);
  g.closePath();
}

// Wall of the shop: dark damask with a warm centre.
function wall(g, w, h, top, bottom) {
  g.fillStyle = vertical(g, 0, h, [[0, top], [1, bottom]]);
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,200,240,0.07)';
  for (let row = 0; row < 12; row += 1) {
    for (let col = 0; col < 18; col += 1) {
      const x = col * 58 + (row % 2) * 29;
      const y = row * 48;
      polygon(g, [[x, y - 9], [x + 5, y], [x, y + 9], [x - 5, y]], 'rgba(255,200,240,0.09)');
    }
  }
}

export function paintBoutique(g, w, h) {
  wall(g, w, h, '#1c0a3a', '#4a1650');
  glow(g, w / 2, h * 0.34, w * 0.55, '255,150,110', 0.3);
  // side windows onto the night, with shelves under them
  for (const [x, seed] of [[84, 2], [808, 5]]) {
    archPath(g, x, 76, 68, 170);
    g.fillStyle = vertical(g, 76, 246, [[0, '#101a5c'], [1, '#5a3a9c']]);
    g.fill();
    for (let i = 0; i < 9; i += 1) sparkle(g, x + 8 + pseudo(seed + i) * 52, 90 + pseudo(seed + i * 4) * 120, 2 + pseudo(i) * 2.5, '#eaf0ff');
    g.lineWidth = 5;
    g.strokeStyle = '#c98f2e';
    archPath(g, x, 76, 68, 170);
    g.stroke();
    g.fillStyle = '#c98f2e';
    g.fillRect(x + 32, 78, 4, 168);
    displayShelf(g, x - 14, 282, 96, seed);
    displayShelf(g, x - 14, 338, 96, seed + 3);
  }
  // the floor: dark polished boards running to the far wall
  const floorY = 362;
  g.fillStyle = vertical(g, floorY, h, [[0, '#4a1f3a'], [1, '#1d0a22']]);
  g.fillRect(0, floorY, w, h - floorY);
  g.strokeStyle = 'rgba(255,190,150,0.16)';
  g.lineWidth = 2;
  for (let i = -9; i <= 9; i += 1) {
    g.beginPath();
    g.moveTo(w / 2 + i * 62, floorY);
    g.lineTo(w / 2 + i * 190, h);
    g.stroke();
  }
  g.fillStyle = '#c98f2e';
  g.fillRect(0, floorY - 5, w, 5);
  g.fillStyle = 'rgba(255,235,170,0.8)';
  g.fillRect(0, floorY - 5, w, 1.5);
  // a long red carpet and pools of lamp light on it
  polygon(g, [[250, floorY], [710, floorY], [850, h], [110, h]], 'rgba(176,31,95,0.55)');
  g.strokeStyle = 'rgba(255,213,102,0.55)';
  g.lineWidth = 3;
  for (const [a, b] of [[262, 134], [698, 826]]) {
    g.beginPath();
    g.moveTo(a, floorY);
    g.lineTo(b, h);
    g.stroke();
  }
  for (const x of [216, 480, 744]) {
    g.save();
    g.translate(x, floorY + 46);
    g.scale(1, 0.3);
    glow(g, 0, 0, 150, '255,200,120', 0.45);
    g.restore();
  }
  curtain(g, -4, 92, 420, -1);
  curtain(g, w - 88, 92, 420, 1);
  sconce(g, 118, 150 + 210);
  sconce(g, w - 118, 150 + 210);
  valance(g, w);
  paintCoinPile(g, 70, 468, 130, 3, 34);
  paintCoinPile(g, w - 72, 468, 130, 9, 34);
  paintCoinPile(g, 168, 492, 70, 17, 14);
  paintCoinPile(g, w - 172, 492, 70, 29, 14);
  for (let i = 0; i < 26; i += 1) sparkle(g, pseudo(i + 3) * w, 40 + pseudo(i + 71) * 420, 1.5 + pseudo(i + 9) * 3, 'rgba(255,230,180,0.5)');
  paintVignette(g, w, h, '8,0,18', 0.55);
}

// The niche behind one chest: arch, velvet per tier, a lamp cone and a stone plinth at `plank` (from the sprite's top).
export function paintAlcove(g, w, h, plank, tier) {
  const velvet = { wood: ['#7a1b52', '#3a0a2e'], silver: ['#1d4a86', '#0d1f45'], gold: ['#6a2aa0', '#2a0c4e'] }[tier];
  archPath(g, 8, 0, w - 16, plank + 4);
  g.fillStyle = vertical(g, 0, plank, [[0, velvet[1]], [1, velvet[0]]]);
  g.fill();
  g.save();
  g.clip();
  for (let i = 0; i < 9; i += 1) {
    g.fillStyle = 'rgba(0,0,0,0.14)';
    g.fillRect(14 + i * ((w - 28) / 9), 0, (w - 28) / 22, plank);
  }
  polygon(g, [[w / 2 - 18, 0], [w / 2 + 18, 0], [w - 24, plank], [24, plank]], 'rgba(255,240,200,0.13)');
  glow(g, w / 2, 14, 70, '255,240,200', 0.55);
  g.restore();
  g.lineWidth = 7;
  g.strokeStyle = '#a86e1c';
  archPath(g, 8, 0, w - 16, plank + 4);
  g.stroke();
  g.lineWidth = 2;
  g.strokeStyle = '#ffe7a3';
  archPath(g, 8, 0, w - 16, plank + 4);
  g.stroke();
  for (let i = 0; i <= 8; i += 1) {
    const a = Math.PI + (i * Math.PI) / 8;
    circle(g, w / 2 + Math.cos(a) * (w / 2 - 8), w / 2 - 8 + Math.sin(a) * (w / 2 - 8), 2.6, '#fff2b0');
  }
  // the plinth
  withShadow(g, { blur: 14, dy: 8, color: 'rgba(8,0,20,0.6)' }, () => {
    roundRect(g, 2, plank, w - 4, 26, 6);
    g.fillStyle = vertical(g, plank, plank + 26, [[0, '#f6e4ee'], [1, '#a98bb0']]);
    g.fill();
  });
  g.fillStyle = '#ffffff';
  g.fillRect(8, plank + 2, w - 16, 3);
  g.fillStyle = '#c98f2e';
  g.fillRect(2, plank + 9, w - 4, 4);
  ellipse(g, w / 2, plank + 4, w * 0.36, 6, 'rgba(30,0,40,0.35)');
}

// ---- Chests: base 200 x 110 (rim at y = 20), lid 200 x 80 (flat bottom at y = 80) ----

export const CHEST_METAL = {
  wood: { light: '#e9a45e', mid: '#b0672f', dark: '#5c2c12', trim: '#565a70', trimLight: '#b9c0d6', gem: '#ffd23f' },
  silver: { light: '#ffffff', mid: '#aebfd8', dark: '#4a5a7c', trim: '#3f5b8c', trimLight: '#e8f2ff', gem: '#35b6ff' },
  gold: { light: '#fff4ad', mid: '#f5b21c', dark: '#8a4d00', trim: '#c97c00', trimLight: '#fff8c8', gem: '#ff3d77' },
};

const rivet = (g, x, y, m) => {
  circle(g, x, y + 1, 3.6, 'rgba(20,5,10,0.5)');
  circle(g, x, y, 3.2, m.trimLight);
  circle(g, x - 1, y - 1, 1.2, '#ffffff');
};

function metalFill(g, y0, y1, m) {
  return vertical(g, y0, y1, [[0, m.light], [0.45, m.mid], [0.55, mix(m.mid, 0.25)], [1, m.dark]]);
}

function gem(g, x, y, r, color) {
  polygon(g, [[x, y - r], [x + r, y], [x, y + r], [x - r, y]], mix(color, -0.3));
  polygon(g, [[x, y - r], [x, y], [x - r, y]], mix(color, 0.5));
  polygon(g, [[x, y - r], [x + r, y], [x, y]], color);
  sparkle(g, x - r * 0.3, y - r * 0.35, r * 0.6, '#ffffff');
}

function lockPlate(g, x, y, m, tier) {
  if (tier === 'wood') {
    roundRect(g, x - 17, y - 4, 34, 40, 7);
    g.fillStyle = metalFill(g, y - 4, y + 36, { light: '#ffe08a', mid: '#d99a1c', dark: '#7a4a00' });
    g.fill();
    g.strokeStyle = '#5c3600';
    g.lineWidth = 2;
    g.stroke();
    for (const [dx, dy] of [[-11, 2], [11, 2], [-11, 30], [11, 30]]) rivet(g, x + dx, y + dy, { trimLight: '#fff2b0' });
    circle(g, x, y + 13, 6, '#2c1400');
    polygon(g, [[x - 3, y + 14], [x + 3, y + 14], [x + 5, y + 27], [x - 5, y + 27]], '#2c1400');
  } else if (tier === 'silver') {
    polygon(g, [[x, y - 10], [x + 22, y + 14], [x, y + 40], [x - 22, y + 14]], metalFill(g, y - 10, y + 40, m));
    g.strokeStyle = m.dark;
    g.lineWidth = 2;
    g.stroke();
    gem(g, x, y + 14, 12, m.gem);
  } else {
    g.beginPath();
    g.moveTo(x, y + 38);
    g.bezierCurveTo(x - 34, y + 16, x - 24, y - 12, x, y + 2);
    g.bezierCurveTo(x + 24, y - 12, x + 34, y + 16, x, y + 38);
    g.fillStyle = metalFill(g, y - 6, y + 38, m);
    g.fill();
    g.strokeStyle = m.dark;
    g.lineWidth = 2.5;
    g.stroke();
    gem(g, x, y + 16, 12, m.gem);
  }
}

function woodBase(g, m) {
  for (const x of [24, 158]) {
    roundRect(g, x, 98, 18, 14, 3);
    g.fillStyle = '#3a1a0a';
    g.fill();
  }
  roundRect(g, 14, 20, 172, 84, 8);
  g.fillStyle = vertical(g, 20, 104, [[0, m.light], [0.4, m.mid], [1, m.dark]]);
  g.fill();
  g.save();
  g.clip();
  for (let i = 0; i < 4; i += 1) {
    const y = 20 + i * 21;
    g.fillStyle = 'rgba(50,20,5,0.55)';
    g.fillRect(14, y + 19, 172, 2.5);
    g.fillStyle = 'rgba(255,220,170,0.35)';
    g.fillRect(14, y + 1, 172, 1.5);
    g.strokeStyle = 'rgba(70,30,8,0.35)';
    g.lineWidth = 1.4;
    for (let k = 0; k < 3; k += 1) {
      const x = 18 + pseudo(i * 7 + k) * 130;
      g.beginPath();
      g.moveTo(x, y + 8 + k * 3);
      g.quadraticCurveTo(x + 20, y + 4 + k * 4, x + 42, y + 9 + k * 3);
      g.stroke();
    }
  }
  g.restore();
  g.strokeStyle = '#3a1a0a';
  g.lineWidth = 3;
  roundRect(g, 14, 20, 172, 84, 8);
  g.stroke();
}

function ironBand(g, x, y, h, m) {
  g.fillStyle = 'rgba(20,5,10,0.35)';
  g.fillRect(x + 14, y, 4, h);
  g.fillStyle = vertical(g, y, y + h, [[0, m.trimLight], [0.35, m.trim], [1, mix(m.trim, -0.45)]]);
  g.fillRect(x, y, 15, h);
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.fillRect(x + 2, y, 2, h);
  for (let k = y + 9; k < y + h - 4; k += 22) rivet(g, x + 7.5, k, m);
}

export function paintChestBase(g, tier) {
  const m = CHEST_METAL[tier];
  if (tier === 'wood') {
    woodBase(g, m);
    ironBand(g, 36, 20, 84, m);
    ironBand(g, 149, 20, 84, m);
    for (const [x, s] of [[14, 1], [186, -1]]) {
      polygon(g, [[x, 104], [x, 80], [x + s * 8, 80], [x + s * 10, 94], [x + s * 24, 96], [x + s * 24, 104]], m.trim);
      rivet(g, x + s * 6, 98, m);
    }
  } else if (tier === 'silver') {
    for (const x of [36, 164]) {
      circle(g, x, 104, 9, m.dark);
      circle(g, x - 2, 102, 6, m.mid);
      circle(g, x - 4, 100, 2, '#ffffff');
    }
    polygon(g, [[10, 20], [190, 20], [180, 88], [162, 102], [38, 102], [20, 88]], metalFill(g, 20, 102, m));
    g.strokeStyle = m.dark;
    g.lineWidth = 3;
    g.stroke();
    // bevelled facets and engraving
    polygon(g, [[10, 20], [42, 28], [46, 92], [20, 88]], 'rgba(255,255,255,0.35)');
    polygon(g, [[190, 20], [158, 28], [154, 92], [180, 88]], 'rgba(30,40,80,0.3)');
    for (const x of [72, 128]) {
      g.strokeStyle = m.dark;
      g.lineWidth = 2;
      polygon(g, [[x, 34], [x + 19, 60], [x, 88], [x - 19, 60]]);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 1.2;
      polygon(g, [[x, 41], [x + 13, 60], [x, 80], [x - 13, 60]]);
      g.stroke();
      circle(g, x, 60, 4, m.gem);
      circle(g, x - 1.5, 58.5, 1.4, '#ffffff');
    }
    g.fillStyle = vertical(g, 20, 32, [[0, m.trimLight], [1, m.trim]]);
    g.fillRect(10, 20, 180, 10);
    for (let x = 22; x < 190; x += 24) rivet(g, x, 25, m);
  } else {
    for (const [x, s] of [[30, -1], [170, 1]]) {
      g.strokeStyle = m.trim;
      g.lineWidth = 10;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - s * 8, 92);
      g.quadraticCurveTo(x + s * 14, 98, x + s * 6, 108);
      g.stroke();
      circle(g, x + s * 6, 107, 5, m.light);
    }
    g.beginPath();
    g.moveTo(10, 20);
    g.lineTo(190, 20);
    g.bezierCurveTo(176, 40, 200, 70, 174, 92);
    g.quadraticCurveTo(100, 112, 26, 92);
    g.bezierCurveTo(0, 70, 24, 40, 10, 20);
    g.closePath();
    g.fillStyle = metalFill(g, 20, 104, m);
    g.fill();
    g.strokeStyle = m.dark;
    g.lineWidth = 3;
    g.stroke();
    g.save();
    g.clip();
    for (let x = 40; x <= 164; x += 31) {
      g.strokeStyle = 'rgba(140,70,0,0.55)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x, 30);
      g.quadraticCurveTo(x + (x - 100) * 0.3, 62, x + (x - 100) * 0.08, 104);
      g.stroke();
      g.strokeStyle = 'rgba(255,250,200,0.8)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x + 3, 30);
      g.quadraticCurveTo(x + 3 + (x - 100) * 0.3, 62, x + 3 + (x - 100) * 0.08, 104);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.4)';
    g.fillRect(24, 34, 8, 46);
    g.restore();
    g.fillStyle = vertical(g, 20, 34, [[0, m.trimLight], [1, m.trim]]);
    g.fillRect(8, 18, 184, 13);
    for (let x = 18; x <= 182; x += 13.6) {
      circle(g, x, 24.5, 3.6, '#fff6ef');
      circle(g, x - 1, 23.5, 1.2, '#ffffff');
    }
    for (const x of [48, 152]) gem(g, x, 68, 10, '#35d7c0');
  }
}

export function paintChestLid(g, tier) {
  const m = CHEST_METAL[tier];
  if (tier === 'wood') {
    const dome = () => {
      g.beginPath();
      g.moveTo(12, 80);
      g.lineTo(12, 46);
      g.bezierCurveTo(16, 0, 184, 0, 188, 46);
      g.lineTo(188, 80);
      g.closePath();
    };
    dome();
    g.fillStyle = vertical(g, 8, 80, [[0, m.light], [0.5, m.mid], [1, m.dark]]);
    g.fill();
    g.save();
    g.clip();
    for (const y of [28, 46, 63]) {
      g.strokeStyle = 'rgba(50,20,5,0.6)';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(8, y + 8);
      g.quadraticCurveTo(100, y - 10, 192, y + 8);
      g.stroke();
      g.strokeStyle = 'rgba(255,220,170,0.4)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(8, y + 11);
      g.quadraticCurveTo(100, y - 7, 192, y + 11);
      g.stroke();
    }
    ellipse(g, 70, 24, 44, 8, 'rgba(255,240,200,0.4)', -0.08);
    ironBand(g, 36, 0, 82, m);
    ironBand(g, 149, 0, 82, m);
    g.restore();
    g.strokeStyle = '#3a1a0a';
    g.lineWidth = 3;
    dome();
    g.stroke();
    g.fillStyle = vertical(g, 70, 80, [[0, m.trimLight], [1, m.trim]]);
    g.fillRect(12, 70, 176, 10);
  } else if (tier === 'silver') {
    polygon(g, [[8, 80], [8, 62], [44, 18], [156, 18], [192, 62], [192, 80]], metalFill(g, 18, 80, m));
    g.strokeStyle = m.dark;
    g.lineWidth = 3;
    g.stroke();
    polygon(g, [[8, 62], [44, 18], [62, 24], [34, 62]], 'rgba(255,255,255,0.55)');
    polygon(g, [[192, 62], [156, 18], [138, 24], [166, 62]], 'rgba(30,40,80,0.35)');
    polygon(g, [[62, 24], [138, 24], [166, 62], [34, 62]]);
    g.strokeStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 2;
    g.stroke();
    g.strokeStyle = m.dark;
    g.lineWidth = 1.5;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(100 + s * 18, 44);
      g.bezierCurveTo(100 + s * 34, 24, 100 + s * 56, 60, 100 + s * 34, 52);
      g.stroke();
    }
    gem(g, 100, 40, 13, m.gem);
    g.fillStyle = vertical(g, 66, 80, [[0, m.trimLight], [1, m.trim]]);
    g.fillRect(8, 68, 184, 12);
    for (let x = 20; x < 192; x += 23) rivet(g, x, 74, m);
  } else {
    const dome = () => {
      g.beginPath();
      g.moveTo(8, 80);
      g.bezierCurveTo(2, 52, 30, 56, 34, 40);
      g.bezierCurveTo(52, 6, 148, 6, 166, 40);
      g.bezierCurveTo(170, 56, 198, 52, 192, 80);
      g.closePath();
    };
    dome();
    g.fillStyle = metalFill(g, 12, 80, m);
    g.fill();
    g.save();
    g.clip();
    for (let i = -3; i <= 3; i += 1) {
      g.strokeStyle = 'rgba(140,70,0,0.55)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(100 + i * 6, 16);
      g.quadraticCurveTo(100 + i * 24, 40, 100 + i * 28, 82);
      g.stroke();
    }
    ellipse(g, 66, 34, 26, 8, 'rgba(255,255,255,0.6)', -0.45);
    g.restore();
    g.strokeStyle = m.dark;
    g.lineWidth = 3;
    dome();
    g.stroke();
    // the crown
    polygon(g, [[80, 22], [76, -2], [89, 9], [100, -8], [111, 9], [124, -2], [120, 22]], metalFill(g, -8, 22, m));
    g.strokeStyle = m.dark;
    g.lineWidth = 2;
    g.stroke();
    for (const [x, y] of [[76, -3], [100, -9], [124, -3]]) circle(g, x, y, 4, '#fff6ef');
    gem(g, 100, 14, 8, m.gem);
    g.fillStyle = vertical(g, 66, 80, [[0, m.trimLight], [1, m.trim]]);
    g.fillRect(8, 68, 184, 12);
    for (let x = 22; x < 190; x += 26) gem(g, x, 74, 4.5, x % 52 > 26 ? '#35d7c0' : m.gem);
  }
}

// The lock straddles the seam, so it is painted on the lid (it swings away with it).
export function paintChestLock(g, tier) {
  lockPlate(g, 30, 12, CHEST_METAL[tier], tier);
}

// What an open chest shows: a dark mouth heaped with coins and jewels. 200 x 56, the rim at y = 44.
export function paintChestInside(g) {
  ellipse(g, 100, 40, 86, 16, '#24081a');
  for (let i = 0; i < 46; i += 1) {
    const u = pseudo(i + 5) * 2 - 1;
    coin(g, 100 + u * 74, 44 - (1 - u * u) * 22 * pseudo(i + 50), 8, 0.55);
  }
  gem(g, 70, 30, 9, '#ff3d77');
  gem(g, 128, 34, 8, '#35b6ff');
  gem(g, 100, 22, 10, '#7af0c8');
  sparkle(g, 88, 18, 9, '#ffffff');
}

// Sunburst behind a reveal, 2R x 2R.
export function paintRays(g, R, rarity) {
  const rgb = RARITY_RGB[rarity] ?? RARITY_RGB.common;
  const n = rarity === 'magic' ? 18 : rarity === 'rare' ? 14 : 10;
  const f = g.createRadialGradient(R, R, R * 0.1, R, R, R);
  stops(f, [[0, `rgba(${rgb},0.95)`], [0.55, `rgba(${rgb},0.45)`], [1, `rgba(${rgb},0)`]]);
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    const half = (Math.PI / n) * (i % 2 ? 0.35 : 0.6);
    polygon(g, [[R, R], [R + Math.cos(a - half) * R, R + Math.sin(a - half) * R], [R + Math.cos(a + half) * R, R + Math.sin(a + half) * R]], f);
  }
  glow(g, R, R, R * 0.55, rgb, 0.8);
  glow(g, R, R, R * 0.25, '255,255,255', 0.85);
}

// ---- The jewelled cabinet of the collection ----
export function paintCabinet(g, w, h) {
  g.fillStyle = vertical(g, 0, h, [[0, '#2a0f30'], [1, '#160818']]);
  g.fillRect(0, 0, w, h);
  // the velvet back with quilting
  g.fillStyle = vertical(g, 56, h, [[0, '#46165c'], [0.5, '#35104a'], [1, '#22093a']]);
  g.fillRect(12, 58, w - 24, h - 68);
  g.strokeStyle = 'rgba(255,190,240,0.08)';
  g.lineWidth = 1.5;
  for (let i = -14; i < 30; i += 1) {
    g.beginPath();
    g.moveTo(i * 54, 58);
    g.lineTo(i * 54 + 480, h - 10);
    g.moveTo(i * 54 + 480, 58);
    g.lineTo(i * 54, h - 10);
    g.stroke();
  }
  glow(g, w / 2, 70, 520, '255,210,150', 0.22);
  // the carved frame
  for (const [lw, color, inset] of [[14, '#7a3f22', 6], [5, '#c98f2e', 13], [1.5, '#ffe7a3', 15]]) {
    g.lineWidth = lw;
    g.strokeStyle = color;
    roundRect(g, inset, 52 + inset, w - inset * 2, h - 52 - inset * 2, 14);
    g.stroke();
  }
  for (const [x, y] of [[13, 65], [w - 13, 65], [13, h - 13], [w - 13, h - 13]]) gem(g, x, y, 10, '#ff3d77');
  for (let x = 90; x < w - 60; x += 130) circle(g, x, 65, 3, '#fff2b0');
}

export function paintShelfBoard(g, w) {
  g.fillStyle = 'rgba(8,0,16,0.45)';
  g.fillRect(4, 6, w - 8, 6);
  g.fillStyle = vertical(g, 0, 7, [[0, '#ffe7a3'], [1, '#8a5a1c']]);
  g.fillRect(0, 0, w, 6);
}

// ---- The runway ----
export function paintStage(g, w, h) {
  wall(g, w, h, '#16073a', '#53185c');
  glow(g, w / 2, 250, 420, '255,130,190', 0.45);
  // a marquee arch of bulbs
  g.lineWidth = 22;
  g.strokeStyle = '#8a3f8f';
  archPath(g, 246, 58, 468, 330);
  g.stroke();
  g.lineWidth = 3;
  g.strokeStyle = '#ffd566';
  archPath(g, 234, 46, 492, 342);
  g.stroke();
  for (let i = 0; i <= 26; i += 1) {
    const a = Math.PI + (i * Math.PI) / 26;
    const x = 480 + Math.cos(a) * 234;
    const y = 292 + Math.sin(a) * 234;
    glow(g, x, y, 12, '255,230,160', 0.8);
    circle(g, x, y, 3.5, '#fff6d0');
  }
  // the catwalk
  g.fillStyle = vertical(g, 360, h, [[0, '#3a1148'], [1, '#14061e']]);
  g.fillRect(0, 366, w, h - 366);
  polygon(g, [[320, 366], [640, 366], [760, h], [200, h]], vertical(g, 366, h, [[0, '#ff9fd0'], [0.35, '#d5457f'], [1, '#6a1650']]));
  polygon(g, [[455, 366], [505, 366], [560, h], [400, h]], 'rgba(255,255,255,0.16)');
  g.fillStyle = '#ffd566';
  g.fillRect(0, 362, w, 5);
  for (let i = 0; i < 9; i += 1) {
    const u = i / 8;
    const y = 372 + u * u * 160;
    for (const x of [320 - (y - 366) * 0.69, 640 + (y - 366) * 0.69]) {
      glow(g, x, y, 10 + u * 8, '255,230,160', 0.9);
      circle(g, x, y, 2 + u * 3, '#fff6d0');
    }
  }
  curtain(g, -4, 190, 440, -1);
  curtain(g, w - 186, 190, 440, 1);
  valance(g, w, 0, 26);
}

// Spotlights and the front row, laid over any runway background.
export function paintAudience(g, w, h) {
  for (const [x, s] of [[120, 1], [w - 120, -1]]) {
    const f = g.createLinearGradient(x, 0, x + s * 300, 420);
    stops(f, [[0, 'rgba(255,250,225,0.34)'], [1, 'rgba(255,250,225,0)']]);
    polygon(g, [[x - 12, -4], [x + 12, -4], [x + s * 420, 420], [x + s * 250, 440]], f);
    roundRect(g, x - 20, -8, 40, 22, 6);
    g.fillStyle = '#1a0a28';
    g.fill();
    ellipse(g, x + s * 4, 14, 14, 6, '#fff6d0');
  }
  for (const [row, base, color] of [[0, h - 34, '#2a0f40'], [1, h - 4, '#14061f']]) {
    for (let i = 0; i < 20; i += 1) {
      const x = i * 52 + row * 24 + pseudo(i + row * 40) * 14;
      if (x > 236 && x < 724 && row === 0) continue; // the catwalk stays clear
      const y = base + pseudo(i * 3 + row) * 10 + (x > 236 && x < 724 ? 18 : 0);
      ellipse(g, x, y + 26, 26, 24, color);
      circle(g, x, y, 15, color);
      if (i % 3 === 0) circle(g, x + 11, y - 9, 7, color); // a bun
      if (i % 4 === 1) polygon(g, [[x - 14, y - 6], [x - 18, y - 24], [x - 4, y - 14]], color);
      g.strokeStyle = 'rgba(255,150,210,0.45)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 14, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    }
  }
}

// The round podium the model stands on, 2.6r x 0.7r.
export function paintPodium(g, w, h) {
  const cx = w / 2;
  ellipse(g, cx, h * 0.72, w * 0.48, h * 0.26, 'rgba(8,0,20,0.45)');
  ellipse(g, cx, h * 0.56, w * 0.45, h * 0.3, '#8a5a1c');
  ellipse(g, cx, h * 0.42, w * 0.45, h * 0.3, '#ffd566');
  ellipse(g, cx, h * 0.42, w * 0.39, h * 0.23, '#7a1b52');
  glow(g, cx, h * 0.4, w * 0.34, '255,230,240', 0.6);
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU;
    circle(g, cx + Math.cos(a) * w * 0.42, h * 0.43 + Math.sin(a) * h * 0.265, 2.4, '#fff6d0');
  }
}
