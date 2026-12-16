// Browser side of Rainbow Paws: canvas rendering and input. The rules live in logic.js.
// UI text comes from the data-strings attribute of #game (filled by the page, no inline script).
import { createGame, step, selectCharacter, nextLevel, COLORS, MAX_HEARTS, MAX_LEVEL } from './logic.js';

const W = 960;
const H = 540;
const MAX_DT = 0.05; // clamp so a background tab does not teleport objects
const HEX = { red: '#ef3b4b', orange: '#ff9330', yellow: '#ffd92e', green: '#3fc95a', blue: '#3a8bff', indigo: '#5a3fd0', violet: '#b45ae8' };
const CARDS = [
  { id: 'barbie', x: 150, y: 150, w: 300, h: 300 },
  { id: 'lula', x: 510, y: 150, w: 300, h: 300 },
];

// ---- Dogs (drawn with canvas paths, no image files) ----
const FUR = {
  barbie: { fur: '#ffffff', shade: '#e8e4f2', ear: '#f1ecf8', bow: '#ff5fa8' },
  lula: { fur: '#26232b', shade: '#38343f', ear: '#16141a', bow: '#b45ae8' },
};

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawWing(ctx, x, y, r, side, flap) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side, 1);
  ctx.rotate(-0.5 + flap * 0.25);
  const g = ctx.createLinearGradient(0, 0, r, -r);
  g.addColorStop(0, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(190,150,255,0.35)');
  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(r * 0.55, -r * 0.1, r * 0.7, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(r * 0.35, r * 0.3, r * 0.45, r * 0.2, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawDog(ctx, kind, x, y, r, time = 0) {
  const c = FUR[kind];
  const flap = Math.sin(time * 10);
  const bob = Math.sin(time * 4) * r * 0.05;
  ctx.save();
  ctx.translate(x, y + bob);
  drawWing(ctx, -r * 0.2, -r * 0.1, r, -1, flap);
  drawWing(ctx, r * 0.2, -r * 0.1, r, 1, flap);
  // fluffy body: a cluster of round tufts
  for (const [dx, dy, rr] of [[0, r * 0.45, r * 0.62], [-r * 0.35, r * 0.5, r * 0.4], [r * 0.35, r * 0.5, r * 0.4], [-r * 0.2, r * 0.8, r * 0.28], [r * 0.2, r * 0.8, r * 0.28]]) circle(ctx, dx, dy, rr, c.shade);
  circle(ctx, 0, r * 0.4, r * 0.55, c.fur);
  // floppy ears
  ctx.save();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * r * 0.62, -r * 0.1, r * 0.26, r * 0.52, side * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = c.ear;
    ctx.fill();
  }
  ctx.restore();
  // round fluffy head
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    circle(ctx, Math.cos(a) * r * 0.5, -r * 0.2 + Math.sin(a) * r * 0.45, r * 0.22, c.fur);
  }
  circle(ctx, 0, -r * 0.2, r * 0.55, c.fur);
  // eyes, nose, mouth
  circle(ctx, -r * 0.2, -r * 0.28, r * 0.08, '#14101a');
  circle(ctx, r * 0.2, -r * 0.28, r * 0.08, '#14101a');
  circle(ctx, -r * 0.17, -r * 0.31, r * 0.025, '#fff');
  circle(ctx, r * 0.23, -r * 0.31, r * 0.025, '#fff');
  circle(ctx, 0, -r * 0.12, r * 0.09, '#0c0a10');
  ctx.strokeStyle = '#0c0a10';
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.beginPath();
  ctx.arc(-r * 0.06, -r * 0.06, r * 0.07, 0.2, Math.PI * 0.8);
  ctx.arc(r * 0.06, -r * 0.06, r * 0.07, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
  // bow
  circle(ctx, r * 0.3, -r * 0.62, r * 0.1, c.bow);
  circle(ctx, r * 0.5, -r * 0.62, r * 0.1, c.bow);
  circle(ctx, r * 0.4, -r * 0.62, r * 0.05, '#fff');
  ctx.restore();
}

// ---- Scene pieces ----
function drawSky(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#8fd3ff');
  g.addColorStop(0.7, '#d9b8ff');
  g.addColorStop(1, '#ffd6ec');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 5; i++) {
    const x = ((i * 260 + time * 12 * (1 + (i % 3) * 0.4)) % (W + 240)) - 120;
    const y = 60 + i * 70;
    for (const [dx, dy, r] of [[0, 0, 34], [38, -10, 42], [80, 0, 32], [40, 12, 34]]) circle(ctx, x + dx, y + dy, r, 'rgba(255,255,255,0.55)');
  }
}

function drawCrystal(ctx, c, time) {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(Math.sin(time * 3 + c.id) * 0.2);
  ctx.shadowColor = HEX[c.color];
  ctx.shadowBlur = 14;
  ctx.fillStyle = HEX[c.color];
  ctx.beginPath();
  ctx.moveTo(0, -c.r * 1.2);
  ctx.lineTo(c.r * 0.85, 0);
  ctx.lineTo(0, c.r * 1.2);
  ctx.lineTo(-c.r * 0.85, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, -c.r * 1.2);
  ctx.lineTo(c.r * 0.3, -c.r * 0.1);
  ctx.lineTo(0, 0);
  ctx.lineTo(-c.r * 0.85, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStorm(ctx, c) {
  for (const [dx, dy, r] of [[-0.55, 0.1, 0.65], [0.1, -0.25, 0.8], [0.6, 0.1, 0.6], [0, 0.3, 0.7]]) circle(ctx, c.x + dx * c.r, c.y + dy * c.r, r * c.r, '#3b3552');
  ctx.strokeStyle = '#ffd92e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(c.x + 4, c.y + c.r * 0.5);
  ctx.lineTo(c.x - 6, c.y + c.r * 0.9);
  ctx.lineTo(c.x + 2, c.y + c.r * 0.9);
  ctx.lineTo(c.x - 8, c.y + c.r * 1.3);
  ctx.stroke();
}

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

function text(ctx, str, x, y, size, align = 'center', fill = '#2b1b25') {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
}

function overlay(ctx, lines) {
  ctx.fillStyle = 'rgba(43,27,37,0.6)';
  ctx.fillRect(0, 0, W, H);
  lines.forEach(([str, size], i) => text(ctx, str, W / 2, H / 2 - 20 + i * 50, size, 'center', '#fff'));
}

function drawHud(ctx, s, strings) {
  for (let i = 0; i < MAX_HEARTS; i++) heart(ctx, 36 + i * 40, 36, 16, i < s.hearts ? '#ff3b7f' : 'rgba(255,255,255,0.5)');
  text(ctx, `${strings.level} ${s.level}/${MAX_LEVEL}`, W / 2, 40, 24);
  text(ctx, `${strings.score}: ${s.score}`, W - 20, 40, 24, 'right');
  COLORS.forEach((color, i) => {
    const x = W / 2 - 105 + i * 35;
    const got = s.collected.includes(color);
    ctx.fillStyle = got ? HEX[color] : 'rgba(255,255,255,0.45)';
    ctx.strokeStyle = HEX[color];
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, 70, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
}

function drawSelect(ctx, strings, chosen, time) {
  drawSky(ctx, time);
  text(ctx, strings.title, W / 2, 70, 44, 'center', '#e0218a');
  text(ctx, strings.choose, W / 2, 115, 24);
  CARDS.forEach((card, i) => {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.strokeStyle = i === chosen ? '#e0218a' : 'rgba(224,33,138,0.25)';
    ctx.lineWidth = i === chosen ? 6 : 2;
    ctx.beginPath();
    ctx.roundRect(card.x, card.y, card.w, card.h, 24);
    ctx.fill();
    ctx.stroke();
    drawDog(ctx, card.id, card.x + card.w / 2, card.y + 120, 85, time + i);
    text(ctx, strings[card.id], card.x + card.w / 2, card.y + 250, 30);
    text(ctx, strings[`${card.id}Desc`], card.x + card.w / 2, card.y + 282, 16);
  });
}

function render(ctx, s, strings, chosen, time) {
  if (s.status === 'select') return drawSelect(ctx, strings, chosen, time);
  drawSky(ctx, time);
  s.clouds.forEach((c) => drawStorm(ctx, c));
  s.crystals.forEach((c) => drawCrystal(ctx, c, time));
  if (s.invulnerable <= 0 || Math.floor(time * 12) % 2 === 0) drawDog(ctx, s.character, s.dog.x, s.dog.y - 20, 40, time);
  drawHud(ctx, s, strings);
  if (s.status === 'paused') overlay(ctx, [[strings.paused, 48], [strings.resume, 22]]);
  if (s.status === 'levelComplete') overlay(ctx, [[strings.levelComplete, 48], [strings.next, 22]]);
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
