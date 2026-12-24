// Fairy-dog art shared by every original game (Rainbow Paws and the six mini-games).
// All art is original canvas code: no image files, no web fonts, no network.
// drawDog(ctx, kind, x, y, r, time, look): without `look` it draws the classic Rainbow Paws dog;
// `look` is a look.js look ({ bow, wings, collar, accessory } ids).

import { characters } from './characters/definitions.js';
import { reducedMotion } from './feel.js';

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

// A tuft of fur: an ellipse whose edge ends in `n` soft points that lean down, with a few hairs inside.
function furry(ctx, x, y, rx, ry, n, depth, c, hairs = true) {
  const size = Math.max(rx, ry);
  const g = ctx.createRadialGradient(x - rx * 0.3, y - ry * 0.4, size * 0.1, x, y, size * 1.05);
  stops(g, [[0, c.hi], [0.6, c.fur], [1, c.shade]]);
  ctx.beginPath();
  for (let i = 0; i <= n; i += 1) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const m = a - Math.PI / n;
    const px = x + Math.cos(a) * rx;
    const py = y + Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(px, py);
    else {
      const out = 1 + depth * 2;
      ctx.quadraticCurveTo(x + Math.cos(m) * rx * out, y + Math.sin(m) * ry * out + size * depth * 0.5, px, py);
    }
  }
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  if (!hairs) return;
  ctx.strokeStyle = c.rim;
  ctx.lineWidth = Math.max(0.8, size * 0.035);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [hx, hy] of [[-0.55, 0.3], [-0.25, 0.62], [0.3, 0.6], [0.6, 0.25]]) {
    ctx.moveTo(x + hx * rx, y + hy * ry);
    ctx.quadraticCurveTo(x + hx * rx * 1.12, y + (hy + 0.12) * ry, x + hx * rx * 1.08, y + (hy + 0.24) * ry);
  }
  ctx.stroke();
}

// The tails: 'tuft' (short), 'plume' (long, thin-haired) and 'curl' (thin, over the back, with a tuft at the end) and 'long' (a cat's, ringed and bushy).
function drawTail(ctx, r, time, kind, c) {
  if (kind === 'long') { drawCatTail(ctx, r, time, c); return; }
  ctx.save();
  ctx.translate(r * 0.36, r * 0.86);
  ctx.rotate(Math.sin(time * 5) * 0.12);
  if (kind === 'tuft') {
    furry(ctx, r * 0.24, -r * 0.18, r * 0.17, r * 0.2, 9, 0.13, c);
  } else {
    const curl = kind === 'curl';
    const at = curl
      ? (t) => [r * (0.46 * Math.sin(t * 2.5)), -r * (0.92 * t - 0.12 * t * t)]
      : (t) => [r * (0.56 * t + 0.02), -r * (0.18 * t + 0.42 * t * t)];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [color, width, shift] of [[c.shade, curl ? 0.17 : 0.25, 0], [c.fur, curl ? 0.125 : 0.2, -0.012], [c.hi, curl ? 0.035 : 0.06, -0.035]]) { // edge, fur and light
      ctx.strokeStyle = color;
      ctx.lineWidth = r * width;
      ctx.beginPath();
      for (let i = 0; i <= 10; i += 1) {
        const [x, y] = at(i / 10);
        if (i === 0) ctx.moveTo(x + r * shift, y + r * shift);
        else ctx.lineTo(x + r * shift, y + r * shift);
      }
      ctx.stroke();
    }
    const [x, y] = at(1);
    if (curl) furry(ctx, x - r * 0.05, y + r * 0.05, r * 0.13, r * 0.15, 9, 0.14, c);
    else furry(ctx, x, y - r * 0.02, r * 0.12, r * 0.14, 9, 0.13, c.saddle ? { ...c, hi: c.saddleHi, fur: c.saddle, shade: c.saddleShade } : c);
  }
  ctx.restore();
}

function drawCatTail(ctx, r, time, c) {
  const at = (t) => [r * (0.1 + 0.5 * Math.sin(t * 2.2)), r * (0.06 - 0.95 * t * t)];
  const along = (from, to) => {
    ctx.beginPath();
    for (let i = 0; i <= 12; i += 1) ctx.lineTo(...at(from + ((to - from) * i) / 12));
    ctx.stroke();
  };
  ctx.save();
  ctx.translate(r * 0.36, r * 0.86);
  ctx.rotate(Math.sin(time * 2.5) * 0.1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const [color, width] of [[c.shade, 0.24], [c.fur, 0.2]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = r * width;
    along(0, 0.9);
  }
  ctx.lineCap = 'butt';
  ctx.strokeStyle = c.stripe;
  ctx.lineWidth = r * 0.21;
  for (const t of [0.42, 0.55, 0.68]) along(t, t + 0.05);
  const dark = { ...c, hi: mix(c.stripe, 0.18), fur: c.stripe, shade: mix(c.stripe, -0.2) };
  for (const [t, k] of [[0.8, 0.15], [0.9, 0.17], [1, 0.14]]) furry(ctx, ...at(t), r * k * 1.15, r * k * 1.25, 9, 0.2, dark, false); // bushy, with a dark tip
  ctx.restore();
}

// The ears: 'windy' (short and fluffy, lifted by the wind, pink inside), 'silky' (to the jaw), 'long' (past it, wavy), 'folded' (small, they stand up and the tip falls) and 'pointed' (Michi's and Chapó's, they stand).
function drawEar(ctx, r, side, time, kind, c) {
  const sway = Math.sin(time * 3 + side) * r * 0.03;
  ctx.save();
  ctx.scale(side, 1);
  const w = sway * side;
  if (kind === 'windy') {
    ctx.translate(r * 0.4, -r * 0.58);
    ctx.rotate(-0.5 + w / r * 2.5);
    furry(ctx, r * 0.24, r * 0.12, r * 0.31, r * 0.21, 13, 0.09, { ...c, hi: c.ear, fur: c.ear, shade: c.earShade });
    ellipse(ctx, r * 0.24, r * 0.22, r * 0.19, r * 0.075, c.earInner, 0.12);
    furry(ctx, r * 0.23, r * 0.1, r * 0.25, r * 0.12, 11, 0.1, { ...c, hi: c.ear, fur: c.ear, shade: c.ear }, false); // the hair over the opening
    ctx.restore();
    return;
  }
  if (kind === 'pointed') {
    const ear = (k, fill) => { // k shrinks it towards its base
      const at = (x, y) => [r * (0.36 + (x - 0.36) * k), -r * (0.6 + (y - 0.6) * k)];
      const [tx, ty] = at(0.5, 1.1);
      ctx.beginPath();
      ctx.moveTo(...at(0.1, 0.66));
      ctx.quadraticCurveTo(...at(0.26, 0.98), tx + w * 0.4, ty);
      ctx.quadraticCurveTo(...at(0.62, 0.8), ...at(0.58, 0.42));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const g = ctx.createLinearGradient(0, -r * 1.1, 0, -r * 0.5);
    stops(g, [[0, c.earShade], [1, c.ear]]);
    ear(1, g);
    ear(0.62, c.earInner);
    if (c.stripe) for (const [x, turn] of [[0.26, -1.1], [0.34, -1.35], [0.42, -1.6]]) tuft(ctx, 1, r * x, -r * 0.66, r * 0.24, turn, c.faceHi); // hair in the ear
    ctx.restore();
    return;
  }
  ctx.beginPath();
  if (kind === 'folded') {
    ctx.moveTo(r * 0.2, -r * 0.7);
    ctx.bezierCurveTo(r * 0.26, -r * 0.98, r * 0.52, -r * 0.98, r * 0.6, -r * 0.78);
    ctx.bezierCurveTo(r * 0.68, -r * 0.62, r * 0.72 + w, -r * 0.46, r * 0.7 + w, -r * 0.34);
    ctx.bezierCurveTo(r * 0.56 + w, -r * 0.36, r * 0.42, -r * 0.5, r * 0.2, -r * 0.7);
  } else {
    const down = kind === 'long' ? 0.36 : 0.1;
    const out = kind === 'long' ? 0.88 : 0.8;
    ctx.moveTo(r * 0.34, -r * 0.68);
    ctx.bezierCurveTo(r * 0.62, -r * 0.82, r * out, -r * 0.6, r * out + w, -r * 0.2);
    ctx.quadraticCurveTo(r * (out + 0.03) + w, r * (down - 0.12), r * (out - 0.06) + w, r * down);
    ctx.lineTo(r * (out - 0.12) + w, r * (down - 0.07));
    ctx.lineTo(r * (out - 0.18) + w, r * (down + 0.05));
    ctx.lineTo(r * (out - 0.24) + w, r * (down - 0.05));
    ctx.lineTo(r * (out - 0.3) + w, r * (down + 0.01));
    ctx.bezierCurveTo(r * 0.44 + w, -r * 0.1, r * 0.4, -r * 0.35, r * 0.34, -r * 0.68);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(r * 0.4, -r * 0.8, r * 0.7, kind === 'folded' ? -r * 0.35 : r * 0.3);
  stops(g, [[0, c.ear], [1, c.earShade]]);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = c.rim;
  ctx.lineWidth = Math.max(0.8, r * 0.018);
  if (kind === 'folded') ctx.stroke(); // on a black head the ear needs its edge
  else {
    ctx.beginPath();
    for (const k of [0, 0.12, 0.24]) {
      ctx.moveTo(r * (0.5 + k * 0.6), -r * 0.56);
      ctx.quadraticCurveTo(r * (0.62 + k) + w, -r * 0.25, r * (0.56 + k) + w, kind === 'long' ? r * 0.18 : -r * 0.04);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// A lock of long hair, from (x, y) on a side: `turn` 0 points out, more points down.
function tuft(ctx, side, x, y, len, turn, fill) {
  ctx.save();
  ctx.translate(side * x, y);
  ctx.scale(side, 1);
  ctx.rotate(turn);
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.26);
  ctx.quadraticCurveTo(len * 0.6, -len * 0.24, len, len * 0.06);
  ctx.quadraticCurveTo(len * 0.5, len * 0.22, 0, len * 0.26);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function strokes(ctx, color, width, curves) { // each curve: start, control and end point
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [x0, y0, cx, cy, x1, y1] of curves) {
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
  }
  ctx.stroke();
}
const bothSides = (r, curves) => [-1, 1].flatMap((side) => curves.map((p) => p.map((v, i) => v * r * (i % 2 ? 1 : side))));

// What each face has besides eyes, nose and mouth.
function drawFace(ctx, r, kind, c, lw) {
  if (kind === 'clipped') { // gold down the middle, soft shade around the eyes
    const g = ctx.createRadialGradient(0, -r * 0.3, 0, 0, -r * 0.3, r * 0.3);
    stops(g, [[0, mix(c.fur, -0.05, 0.75)], [1, mix(c.fur, 0, 0)]]);
    ctx.fillStyle = g;
    ctx.fillRect(-r * 0.3, -r * 0.6, r * 0.6, r * 0.6);
    for (const side of [-1, 1]) {
      const e = ctx.createRadialGradient(side * r * 0.25, -r * 0.3, r * 0.08, side * r * 0.25, -r * 0.3, r * 0.2);
      stops(e, [[0, 'rgba(92,58,32,0.5)'], [1, 'rgba(92,58,32,0)']]);
      ctx.fillStyle = e;
      ctx.fillRect(side * r * 0.25 - r * 0.2, -r * 0.5, r * 0.4, r * 0.4);
    }
  }
  if (kind === 'bearded') { // brown around the mouth, a silver beard and brows
    furry(ctx, 0, -r * 0.03, r * 0.27, r * 0.17, 13, 0.08, { ...c, hi: c.muzzle, fur: c.muzzle, shade: c.fur }, false);
    furry(ctx, 0, r * 0.1, r * 0.2, r * 0.13, 9, 0.16, { ...c, hi: mix(c.beard, 0.25), fur: c.beard, shade: mix(c.beard, -0.25) }, false);
    ctx.strokeStyle = c.muzzle;
    ctx.lineWidth = lw * 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * r * 0.14, -r * 0.475);
      ctx.quadraticCurveTo(side * r * 0.24, -r * 0.535, side * r * 0.34, -r * 0.47);
    }
    ctx.stroke();
    return;
  }
  if (kind === 'masked') { // a black mask over the muzzle and the eyes, with a line up the forehead
    const mask = { ...c, hi: c.saddleHi, fur: c.saddle, shade: c.saddle };
    for (const side of [-1, 1]) furry(ctx, side * r * 0.22, -r * 0.3, r * 0.19, r * 0.2, 11, 0.06, mask, false);
    furry(ctx, 0, -r * 0.55, r * 0.07, r * 0.17, 9, 0.08, mask, false);
    furry(ctx, 0, -r * 0.12, r * 0.29, r * 0.25, 13, 0.07, mask, false);
    return;
  }
  if (kind === 'tabby') { // the M of the forehead and the stripes of the cheeks
    strokes(ctx, c.stripe, r * 0.045, [[0, -r * 0.73, 0, -r * 0.64, 0, -r * 0.55], ...bothSides(r, [
      [0.12, -0.71, 0.09, -0.61, 0.14, -0.52], [0.24, -0.66, 0.22, -0.58, 0.27, -0.51],
      [0.54, -0.27, 0.46, -0.25, 0.41, -0.26], [0.52, -0.12, 0.46, -0.13, 0.41, -0.16],
    ])]);
  }
  furry(ctx, 0, -r * 0.05, r * 0.24, r * 0.16, 13, 0.07, { ...c, hi: c.faceHi ?? c.hi, fur: c.faceHi ?? c.hi, shade: c.face ?? c.fur }, false);
  if (kind === 'stained') for (const side of [-1, 1]) ellipse(ctx, side * r * 0.12, r * 0.02, r * 0.1, r * 0.06, 'rgba(196,130,90,0.32)'); // Barbie's reddish hair
}

// Barbie's own pink collar with its oval tag, when the wardrobe puts no other.
function drawOwnCollar(ctx, r, color) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.075);
  ctx.beginPath();
  ctx.moveTo(-r * 0.33, r * 0.2);
  ctx.quadraticCurveTo(0, r * 0.42, r * 0.33, r * 0.2);
  ctx.stroke();
  ellipse(ctx, 0, r * 0.45, r * 0.065, r * 0.09, '#c3c7d1');
  ellipse(ctx, -r * 0.015, r * 0.425, r * 0.025, r * 0.035, '#f4f6fa');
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
  if (look?.wings === 'none') return;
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

// A pet with the part `wink` winks its left eye now and then, never under reduced motion.
export const WINK_EVERY = 5; // seconds
export const WINK_FOR = 0.5;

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
  if (look?.wings !== 'none') {
    for (const side of [-1, 1]) {
      drawWing(ctx, side * r * 0.22, r * 0.12, r * 0.8, r * 0.34, side, 0.35 - flap * 0.22, lw, wings);
      drawWing(ctx, side * r * 0.2, -r * 0.02, r * 1.15, r * 0.5, side, -0.75 + flap * 0.3, lw, wings);
    }
  }
  const back = c.saddle ? { ...c, hi: c.saddleHi, fur: c.saddle, shade: c.saddleShade } : c; // a shepherd's black back
  drawTail(ctx, r, time, character.parts.tail, c);
  // sitting: haunches, trunk, front legs and paws
  for (const side of [-1, 1]) furry(ctx, side * r * 0.32, r * 0.84, r * 0.24, r * 0.25, 11, 0.09, c);
  if (c.saddle) furry(ctx, 0, r * 0.6, r * 0.45, r * 0.44, 17, 0.07, back); // it shows behind the chest
  furry(ctx, 0, r * 0.6, r * (c.saddle ? 0.33 : 0.41), r * 0.46, 17, 0.07, c);
  const sweater = look?.accessory === 'sweater';
  if (sweater) drawFleece(ctx, r);
  for (const side of [-1, 1]) {
    furry(ctx, side * r * 0.17, r * 0.8, r * 0.145, r * 0.3, 11, 0.08, c);
    ellipse(ctx, side * r * 0.19, r * 1.04, r * 0.17, r * 0.1, c.paw ?? c.fur);
    ctx.strokeStyle = c.rim;
    ctx.lineWidth = lw * 0.8;
    ctx.beginPath();
    for (const d of [-0.05, 0.05]) {
      ctx.moveTo(side * r * 0.19 + r * d, r * 1.05);
      ctx.lineTo(side * r * 0.19 + r * d, r * 1.12);
    }
    ctx.stroke();
    if (sweater) drawSleeve(ctx, r, side);
  }
  if (c.saddle && !sweater) furry(ctx, 0, r * 0.62, r * 0.07, r * 0.09, 7, 0.16, { ...c, hi: '#fff6e8', fur: '#f3dfc4', shade: '#e2bd90' }, false); // the white spot of the chest
  if (c.stripe) strokes(ctx, c.stripe, r * 0.04, bothSides(r, [0.8, 0.9].map((y) => [0.29, y, 0.18, y + 0.05, 0.09, y]))); // bars across the front legs
  if (c.stripe && !sweater) strokes(ctx, c.stripe, r * 0.045, bothSides(r, [0.5, 0.63, 0.76].map((y) => [0.35 + (y - 0.5) * 0.4, y, 0.33, y + 0.05, 0.28, y + 0.03])));
  if (character.parts.face === 'tabby' && !sweater) for (const side of [-1, 1]) for (const [x, y, turn] of [[0.14, 0.42, 0.75], [0.09, 0.5, 1.1], [0.02, 0.54, 1.45]]) tuft(ctx, side, r * x, r * y, r * 0.32, turn, c.chest);
  if (c.chest && !sweater) furry(ctx, 0, r * 0.44, r * 0.25, r * 0.22, 11, 0.12, { ...c, hi: c.chest, fur: c.chest, shade: c.fur });
  const folded = character.parts.ears === 'folded';
  if (!folded) for (const side of [-1, 1]) drawEar(ctx, r, side, time, character.parts.ears, c);
  // head: wide and fluffy, the face in its own colour
  const tabby = character.parts.face === 'tabby'; // only the muzzle is pale
  const face = c.face && !tabby ? { ...c, hi: c.faceHi, fur: c.face, shade: c.faceShade } : c;
  furry(ctx, 0, -r * 0.27, r * 0.57, r * 0.52, 23, 0.055, face);
  if (tabby) for (const side of [-1, 1]) for (const [x, y, turn] of [[0.46, -0.14, 0.15], [0.44, 0.0, 0.5], [0.34, 0.13, 0.95]]) tuft(ctx, side, r * x, r * y, r * 0.3, turn, c.fur); // long hair at the cheeks
  for (const side of [-1, 1]) furry(ctx, side * r * 0.3, -r * 0.04, r * 0.24, r * 0.2, 11, 0.08, face, false);
  drawFace(ctx, r, character.parts.face, c, lw);
  if (folded) for (const side of [-1, 1]) drawEar(ctx, r, side, time, 'folded', c);
  // blush
  ellipse(ctx, -r * 0.4, -r * 0.1, r * 0.1, r * 0.06, `rgba(${c.blush},0.4)`);
  ellipse(ctx, r * 0.4, -r * 0.1, r * 0.1, r * 0.06, `rgba(${c.blush},0.4)`);
  // big glossy eyes
  for (const side of [-1, 1]) {
    const ex = side * r * 0.24;
    const ey = -r * 0.3;
    if (side > 0 && character.parts.wink && time % WINK_EVERY > WINK_EVERY - WINK_FOR && !reducedMotion()) { // her left eye
      strokes(ctx, '#2a1a24', r * 0.045, [[ex - r * 0.11, ey + r * 0.03, ex, ey - r * 0.1, ex + r * 0.11, ey + r * 0.03]]);
      continue;
    }
    ellipse(ctx, ex, ey, r * 0.11, r * 0.13, '#100c16');
    if (tabby) { // a coloured iris and an upright pupil
      ellipse(ctx, ex, ey, r * 0.093, r * 0.113, c.eye);
      ellipse(ctx, ex, ey, r * 0.05, r * 0.1, '#100c16');
    } else {
      const ig = ctx.createRadialGradient(ex, ey + r * 0.03, 0, ex, ey + r * 0.03, r * 0.11);
      stops(ig, [[0, mix(c.eye, 0.25)], [1, 'rgba(16,12,22,0)']]);
      ctx.fillStyle = ig;
      ctx.fillRect(ex - r * 0.12, ey - r * 0.1, r * 0.24, r * 0.26);
    }
    circle(ctx, ex - r * 0.035, ey - r * 0.05, r * 0.045, 'rgba(255,255,255,0.95)');
    circle(ctx, ex + r * 0.04, ey + r * 0.05, r * 0.022, 'rgba(255,255,255,0.8)');
  }
  // nose and mouth
  const nose = c.nose ?? '#17110f';
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, -r * 0.17);
  ctx.bezierCurveTo(-r * 0.08, -r * 0.235, r * 0.08, -r * 0.235, r * 0.1, -r * 0.17);
  ctx.bezierCurveTo(r * 0.1, -r * 0.11, r * 0.03, -r * 0.085, 0, -r * 0.08);
  ctx.bezierCurveTo(-r * 0.03, -r * 0.085, -r * 0.1, -r * 0.11, -r * 0.1, -r * 0.17);
  ctx.fillStyle = nose;
  ctx.fill();
  ellipse(ctx, -r * 0.02, -r * 0.19, r * 0.045, r * 0.018, mix(nose, 0.62, 0.85));
  ctx.strokeStyle = { bearded: '#0d0a0c', masked: '#c08a6a' }[character.parts.face] ?? '#2a1a24'; // the mouth of a black muzzle is light
  ctx.lineWidth = Math.max(1, r * 0.026);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.08);
  ctx.lineTo(0, -r * 0.03);
  ctx.quadraticCurveTo(-r * 0.05, r * 0.035, -r * 0.13, -r * 0.015);
  ctx.moveTo(0, -r * 0.03);
  ctx.quadraticCurveTo(r * 0.05, r * 0.035, r * 0.13, -r * 0.015);
  ctx.stroke();
  if (tabby) strokes(ctx, 'rgba(255,255,255,0.9)', Math.max(0.8, r * 0.014), bothSides(r, [[0.17, -0.08, 0.42, -0.16, 0.7, -0.16], [0.17, -0.05, 0.42, -0.07, 0.72, -0.02], [0.17, -0.02, 0.42, 0.01, 0.68, 0.11]])); // whiskers
  if (sweater) drawRolledNeck(ctx, r);
  if (look?.accessory === 'glasses') drawGlasses(ctx, r, lw);
  if (look?.accessory === 'flowerCrown') drawFlowerCrown(ctx, r);
  if (character.parts.bow !== 'tie') drawBow(ctx, r * 0.2, -r * 0.8, r, bow);
  if (look?.accessory === 'starClip') drawStarClip(ctx, r);
  if (look?.collar && look.collar !== 'none') drawCollar(ctx, r, look.collar);
  else if (character.parts.collar) drawOwnCollar(ctx, r, character.parts.collar);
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

// The fleece sweater of the drawn dog (a dog drawn from its 3D model has it in the picture, pets/sheet.js).
const FLEECE = { hi: '#ffd6ea', fur: '#ff9fcb', shade: '#e56fa8', rim: 'rgba(170,30,100,0.4)' };
const RIB = '#d8247a';

function drawFleece(ctx, r) {
  furry(ctx, 0, r * 0.6, r * 0.44, r * 0.45, 21, 0.045, FLEECE);
  for (const [x, y] of [[-0.27, 0.45], [0.02, 0.72], [0.3, 0.55]]) ellipse(ctx, x * r, y * r, r * 0.09, r * 0.11, 'rgba(120,215,212,0.55)');
}

function drawSleeve(ctx, r, side) {
  const x = side * r * 0.172;
  furry(ctx, x, r * 0.6, r * 0.15, r * 0.13, 11, 0.06, { ...FLEECE, hi: FLEECE.fur }, false);
  ctx.strokeStyle = RIB;
  ctx.lineWidth = Math.max(1.5, r * 0.06);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.125, r * 0.69);
  ctx.quadraticCurveTo(x, r * 0.75, x + r * 0.125, r * 0.69);
  ctx.stroke();
}

function drawRolledNeck(ctx, r) {
  ctx.lineCap = 'round';
  for (const [color, width] of [[RIB, 0.16], [FLEECE.fur, 0.1], [FLEECE.hi, 0.03]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, r * width);
    ctx.beginPath();
    ctx.moveTo(-r * 0.32, r * 0.2);
    ctx.quadraticCurveTo(0, r * 0.44, r * 0.32, r * 0.2);
    ctx.stroke();
  }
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

