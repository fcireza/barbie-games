// Fairy-dog art shared by every original game (Rainbow Paws and the six mini-games).
// All art is original canvas code: no image files, no web fonts, no network.
// drawDog(ctx, kind, x, y, r, time, look): without `look` it draws the classic Rainbow Paws dog;
// `look` is a look.js look ({ bow, wings, collar, accessory } ids).

import { characters } from './characters/definitions.js';

// Lighten (t > 0) or darken (t < 0) a #rrggbb colour; returns an rgba() string.
export function mix(hex, t, a = 1) {
  const n = parseInt(hex.slice(1), 16);
  const target = t >= 0 ? 255 : 0;
  const p = Math.abs(t);
  const ch = (v) => Math.round(v + (target - v) * p);
  return `rgba(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)},${a})`;
}

export function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function ellipse(ctx, x, y, rx, ry, fill, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function stops(g, list) {
  for (const [o, col] of list) g.addColorStop(o, col);
  return g;
}

export function glow(ctx, x, y, r, rgb, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  stops(g, [[0, `rgba(${rgb},${alpha})`], [1, `rgba(${rgb},0)`]]);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function sparkle(ctx, x, y, size, fill) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fillStyle = fill;
  ctx.fill();
}

// ---- Dogs (original fluffy fairy pups, drawn with canvas paths; palettes and parts come from the character) ----
// Drawing colours for the ids in look.js (LOOK_OPTIONS).
const BOW = { pink: '#ff5fa8', violet: '#b45ae8', sky: '#4aa8ff', mint: '#3fd6a0', gold: '#ffc83a' };
const WINGS = {
  rainbow: [[0, 'rgba(255,255,255,0.7)'], [0.4, 'rgba(255,170,230,0.45)'], [0.7, 'rgba(150,220,255,0.42)'], [1, 'rgba(190,150,255,0.45)']],
  sky: [[0, 'rgba(255,255,255,0.75)'], [0.4, 'rgba(160,220,255,0.55)'], [0.7, 'rgba(110,180,255,0.5)'], [1, 'rgba(150,170,255,0.5)']],
  rose: [[0, 'rgba(255,255,255,0.75)'], [0.4, 'rgba(255,190,215,0.55)'], [0.7, 'rgba(255,140,185,0.5)'], [1, 'rgba(230,130,220,0.5)']],
  gold: [[0, 'rgba(255,255,255,0.75)'], [0.4, 'rgba(255,240,170,0.58)'], [0.7, 'rgba(255,205,110,0.52)'], [1, 'rgba(255,170,120,0.5)']],
};
const COLLAR_BAND = { pearls: '#f3d9ee', hearts: '#ff8fb8', stars: '#7a6ad8', bell: '#e0407a' };

function fluff(ctx, x, y, rad, c) {
  const g = ctx.createRadialGradient(x - rad * 0.3, y - rad * 0.35, rad * 0.1, x, y, rad);
  stops(g, [[0, c.hi], [0.55, c.fur], [1, c.shade]]);
  ctx.beginPath();
  ctx.arc(x, y, rad, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
}

function drawWing(ctx, x, y, len, wid, side, angle, lw, palette) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side, 1);
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(0, 0, len, -wid);
  stops(g, palette);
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

function drawBowTie(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createLinearGradient(-r * 0.3, -r * 0.1, r * 0.3, r * 0.1);
  stops(g, [[0, mix(color, 0.4)], [0.5, color], [1, mix(color, -0.25)]]);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.04, 0);
    ctx.quadraticCurveTo(side * r * 0.16, -r * 0.16, side * r * 0.3, -r * 0.12);
    ctx.quadraticCurveTo(side * r * 0.35, 0, side * r * 0.3, r * 0.12);
    ctx.quadraticCurveTo(side * r * 0.16, r * 0.16, side * r * 0.04, 0);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = mix(color, -0.3, 0.8);
    ctx.lineWidth = Math.max(1, r * 0.015);
    ctx.stroke();
  }
  circle(ctx, 0, 0, r * 0.07, mix(color, -0.15));
  circle(ctx, -r * 0.02, -r * 0.02, r * 0.025, 'rgba(255,255,255,0.6)');
  ctx.restore();
}

// The wardrobe alone, for a dog that is painted elsewhere (pet-home/rig.js): around the origin, at radius r, where the drawn dog has it.
export function drawWings(ctx, r, look) {
  const lw = Math.max(1, r * 0.025);
  const wings = WINGS[look?.wings] || WINGS.rainbow;
  for (const side of [-1, 1]) {
    drawWing(ctx, side * r * 0.22, r * 0.12, r * 0.8, r * 0.34, side, 0.35, lw, wings);
    drawWing(ctx, side * r * 0.2, -r * 0.02, r * 1.15, r * 0.5, side, -0.75, lw, wings);
  }
}
export function drawHeadWear(ctx, r, look) {
  if (look?.accessory === 'glasses') drawGlasses(ctx, r, Math.max(1, r * 0.025));
  if (look?.accessory === 'flowerCrown') drawFlowerCrown(ctx, r);
  if (look?.accessory === 'starClip') drawStarClip(ctx, r);
}
export function drawNeckWear(ctx, r, look) {
  if (look?.collar) drawCollar(ctx, r, look.collar);
  if (look?.accessory === 'scarf') drawScarf(ctx, r, 0);
}

// Draws the dog `character` (palette and parts come from its definition) at radius r.
export function drawDogCharacter(ctx, character, x, y, r, time = 0, look) {
  const c = character.palette;
  const bow = look ? BOW[look.bow] || c.bow : c.bow;
  const wings = WINGS[look?.wings] || WINGS.rainbow;
  const flap = Math.sin(time * 10);
  const bob = Math.sin(time * 4) * r * 0.05;
  const lw = Math.max(1, r * 0.025);
  ctx.save();
  ctx.translate(x, y + bob);
  // soft glow
  glow(ctx, 0, r * 0.1, r * 1.5, c.glow, 0.38);
  // two pairs of translucent iridescent wings
  for (const side of [-1, 1]) {
    drawWing(ctx, side * r * 0.22, r * 0.12, r * 0.8, r * 0.34, side, 0.35 - flap * 0.22, lw, wings);
    drawWing(ctx, side * r * 0.2, -r * 0.02, r * 1.15, r * 0.5, side, -0.75 + flap * 0.3, lw, wings);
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
  if (look?.accessory === 'glasses') drawGlasses(ctx, r, lw);
  if (look?.accessory === 'flowerCrown') drawFlowerCrown(ctx, r);
  if (character.parts.bow === 'tie') {
    // fluffy quiff on top; the bow tie sits at the neck
    fluff(ctx, -r * 0.12, -r * 0.86, r * 0.2, c);
    fluff(ctx, r * 0.1, -r * 0.92, r * 0.17, c);
    fluff(ctx, -r * 0.02, -r * 0.94, r * 0.14, c);
  } else {
    // top-knot with a bow
    fluff(ctx, -r * 0.04, -r * 0.88, r * 0.2, c);
    fluff(ctx, r * 0.08, -r * 0.96, r * 0.15, c);
    drawBow(ctx, r * 0.14, -r * 0.86, r, bow);
  }
  if (look?.accessory === 'starClip') drawStarClip(ctx, r);
  if (look?.collar) drawCollar(ctx, r, look.collar);
  if (character.parts.bow === 'tie') drawBowTie(ctx, 0, r * 0.4, r, bow);
  if (look?.accessory === 'scarf') drawScarf(ctx, r, time);
  ctx.restore();
}

// The classic entry point: `kind` is a player id; an unknown kind draws Barbie. Draws at radius r as given
// (use characters.draw to apply the character's scale).
export function drawDog(ctx, kind, x, y, r, time = 0, look) {
  let character = characters.list({ role: 'player' }).find((c) => c.id === kind);
  character ??= characters.get('barbie');
  drawDogCharacter(ctx, character, x, y, r, time, look);
}

function drawGlasses(ctx, r, lw) {
  ctx.strokeStyle = '#3a2a4a';
  ctx.lineWidth = Math.max(1.5, r * 0.035);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.24, -r * 0.3, r * 0.17, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190,230,255,0.25)';
    ctx.fill();
    ctx.stroke();
  }
  ctx.lineWidth = lw * 1.2;
  ctx.beginPath();
  ctx.moveTo(-r * 0.07, -r * 0.32);
  ctx.quadraticCurveTo(0, -r * 0.38, r * 0.07, -r * 0.32);
  ctx.stroke();
}

function drawFlowerCrown(ctx, r) {
  const petals = ['#ff7eb6', '#ffd23f', '#ffffff', '#b45ae8', '#7fd6ff'];
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (1.12 + (i / 6) * 0.76);
    const fx = Math.cos(a) * r * 0.6;
    const fy = -r * 0.28 + Math.sin(a) * r * 0.6;
    const pc = petals[i % petals.length];
    for (let k = 0; k < 5; k++) circle(ctx, fx + Math.cos((k / 5) * 6.28) * r * 0.05, fy + Math.sin((k / 5) * 6.28) * r * 0.05, r * 0.04, pc);
    circle(ctx, fx, fy, r * 0.035, '#ffb400');
  }
}

function drawStarClip(ctx, r) {
  sparkle(ctx, -r * 0.42, -r * 0.78, r * 0.2, '#ffd23f');
  sparkle(ctx, -r * 0.42, -r * 0.78, r * 0.09, '#fffbe0');
  circle(ctx, -r * 0.42, -r * 0.78, r * 0.025, '#fff');
}

function drawCollar(ctx, r, id) {
  if (id === 'none' || !COLLAR_BAND[id]) return;
  const band = COLLAR_BAND[id];
  const pts = (n) => Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n; // along the curve from left to right
    return [(t - 0.5) * r * 0.62, r * 0.3 + Math.sin(t * Math.PI) * r * 0.12];
  });
  ctx.lineCap = 'round';
  ctx.strokeStyle = band;
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.beginPath();
  ctx.moveTo(-r * 0.31, r * 0.3);
  ctx.quadraticCurveTo(0, r * 0.54, r * 0.31, r * 0.3);
  ctx.stroke();
  if (id === 'pearls') for (const [x, y] of pts(7)) { circle(ctx, x, y, r * 0.05, '#fffafc'); circle(ctx, x - r * 0.015, y - r * 0.015, r * 0.015, '#fff'); }
  if (id === 'hearts') for (const [x, y] of pts(3)) heart(ctx, x, y, r * 0.075, '#ff3b7f');
  if (id === 'stars') for (const [x, y] of pts(3)) sparkle(ctx, x, y, r * 0.09, '#ffd23f');
  if (id === 'bell') {
    const y = r * 0.43;
    circle(ctx, 0, y, r * 0.07, '#ffc83a');
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = Math.max(1, r * 0.012);
    ctx.beginPath();
    ctx.moveTo(-r * 0.06, y + r * 0.015);
    ctx.lineTo(r * 0.06, y + r * 0.015);
    ctx.stroke();
    circle(ctx, 0, y + r * 0.04, r * 0.015, '#8a5a00');
  }
}

export function heart(ctx, x, y, size, fill) {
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

function drawScarf(ctx, r, time) {
  const sway = Math.sin(time * 4) * r * 0.03;
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, r * 0.26);
  ctx.quadraticCurveTo(0, r * 0.6, r * 0.34, r * 0.26);
  ctx.lineTo(r * 0.32, r * 0.38);
  ctx.quadraticCurveTo(0, r * 0.7, -r * 0.32, r * 0.38);
  ctx.closePath();
  ctx.fillStyle = '#ff6f91';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(r * 0.14, r * 0.52);
  ctx.lineTo(r * 0.3 + sway, r * 0.9);
  ctx.lineTo(r * 0.14 + sway, r * 0.93);
  ctx.lineTo(r * 0.04, r * 0.56);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffe3ec';
  ctx.lineWidth = Math.max(1, r * 0.025);
  ctx.beginPath();
  for (const t of [0.25, 0.5, 0.75]) {
    ctx.moveTo((t - 0.5) * r * 0.62, r * 0.32 + Math.sin(t * Math.PI) * r * 0.1);
    ctx.lineTo((t - 0.5) * r * 0.62, r * 0.44 + Math.sin(t * Math.PI) * r * 0.12);
  }
  ctx.stroke();
}

