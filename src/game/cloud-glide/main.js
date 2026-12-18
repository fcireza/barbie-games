// Cloud Glide: drawing and input. Rules live in logic.js; text comes from data-strings on #game.
import { mix, circle, stops, glow, sparkle, heart } from '../dog.js';
import { getStorage, loadLooks, loadDog, saveDog, DOGS } from '../look.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import {
  W, H, DOG_X, COL_W, STAGES, STAGE_LENGTH, MAX_HEARTS, createGame, startGame, nextStage, step, isPaused, setPaused,
} from './logic.js';
import { bindPause } from '../pause.js';

const MAX_DT = 0.05;
const BEST_KEY = 'cloud-glide-best';
const INK = '#2b1b25';
const PINK = '#e0218a';
const SKIES = {
  dawn: ['#ffd0e6', '#ffe9c9', '#bfe3ff'],
  afternoon: ['#7ccbff', '#bfe9ff', '#fff3d6'],
  night: ['#1d1b4d', '#4a3a86', '#a56cc1'],
};
// One card per player (S6): the characters fill the top of each card, their name and description sit below.
const CARD_TEXT = 90; // card height below the character area
const CARDS = pickLayout(characters.list({ role: 'player' }), { x: 60, y: 150, w: 840, h: 210, gap: 24 }).map((c) => ({ ...c, h: c.h + CARD_TEXT }));
const lang = () => (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es');

export function readBest(storage) {
  try {
    const raw = storage?.getItem(BEST_KEY);
    return /^\d+$/.test(raw ?? '') ? Number(raw) : 0;
  } catch {
    return 0;
  }
}

export function writeBest(storage, best) {
  try {
    storage?.setItem(BEST_KEY, String(best));
  } catch {
    // Storage may be blocked; the best score then lasts for this visit only.
  }
}

function panel(ctx, x, y, w, h, fill = 'rgba(255,255,255,0.82)') {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 22);
  ctx.fillStyle = fill;
  ctx.fill();
}

function text(ctx, str, x, y, size, fill = INK, align = 'center', maxW = W - 80) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y, maxW);
}

function puff(ctx, x, y, r, fill) {
  circle(ctx, x, y, r, fill);
  circle(ctx, x - r * 0.9, y + r * 0.25, r * 0.7, fill);
  circle(ctx, x + r * 0.9, y + r * 0.25, r * 0.7, fill);
}

function drawSky(ctx, stageId, distance, time) {
  const [a, b, c] = SKIES[stageId];
  ctx.fillStyle = stops(ctx.createLinearGradient(0, 0, 0, H), [[0, a], [0.6, b], [1, c]]);
  ctx.fillRect(0, 0, W, H);
  if (stageId === 'night') {
    for (let i = 0; i < 40; i++) {
      const tw = 0.5 + 0.5 * Math.sin(time * 1.5 + i);
      sparkle(ctx, (i * 197) % W, (i * 71) % (H - 120), 2 + tw * 2, `rgba(255,255,255,${0.4 + tw * 0.4})`);
    }
    glow(ctx, 500, 130, 90, '255,245,200', 0.7);
    circle(ctx, 500, 130, 32, '#fff6cf');
  } else {
    glow(ctx, stageId === 'dawn' ? 140 : 780, stageId === 'dawn' ? 420 : 90, 150, '255,240,190', 0.8);
  }
  const tint = stageId === 'night' ? 'rgba(210,190,255,0.35)' : 'rgba(255,255,255,0.7)';
  const span = W + 300;
  for (let i = 0; i < 6; i++) {
    const x = ((((i * 260 - distance * (0.15 + (i % 3) * 0.08)) % span) + span) % span) - 150;
    puff(ctx, x, 70 + ((i * 83) % 360), 30 + (i % 3) * 12, tint);
  }
}

function drawColumn(ctx, c, night) {
  const top = c.gapY - c.gapH / 2;
  const bottom = c.gapY + c.gapH / 2;
  const base = night ? '#4b4466' : '#6c6b8c';
  const fill = stops(ctx.createLinearGradient(c.x, 0, c.x + COL_W, 0), [[0, mix(base, 0.15)], [0.5, base], [1, mix(base, -0.25)]]);
  ctx.fillStyle = fill;
  ctx.fillRect(c.x, 0, COL_W, top);
  ctx.fillRect(c.x, bottom, COL_W, H - bottom);
  const cx = c.x + COL_W / 2;
  puff(ctx, cx, top - 6, 28, fill);
  puff(ctx, cx, bottom + 6, 28, fill);
  // Rain streaks hint at the storm; nothing flashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const x = c.x + 12 + i * 17;
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.lineTo(x - 5, Math.max(20, top - 30));
    ctx.stroke();
  }
}

function drawStar(ctx, x, y, time) {
  glow(ctx, x, y, 34, '255,230,120', 0.8);
  sparkle(ctx, x, y, 18 + Math.sin(time * 4) * 2, '#ffd23f');
  sparkle(ctx, x, y, 8, '#fff6c2');
}

function drawHud(ctx, s, strings) {
  panel(ctx, 16, 14, 330, 66, 'rgba(255,255,255,0.72)');
  for (let i = 0; i < MAX_HEARTS; i++) heart(ctx, 50 + i * 44, 46, 17, i < s.hearts ? PINK : 'rgba(120,100,115,0.35)');
  text(ctx, `${strings.score}: ${s.score}`, 180, 40, 22, INK, 'left', 160);
  text(ctx, `${strings.best}: ${s.best}`, 180, 66, 18, '#7a4f68', 'left', 160);
  panel(ctx, W - 296, 14, 280, 66, 'rgba(255,255,255,0.72)');
  text(ctx, `${strings.stage} ${s.stage + 1}/${STAGES.length} · ${strings.stageNames[STAGES[s.stage].id]}`, W - 156, 40, 20, INK, 'center', 250);
  ctx.beginPath();
  ctx.roundRect(W - 280, 54, 248, 10, 5);
  ctx.fillStyle = 'rgba(43,27,37,0.15)';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(W - 280, 54, Math.max(10, 248 * Math.min(1, s.distance / STAGE_LENGTH)), 10, 5);
  ctx.fillStyle = PINK;
  ctx.fill();
}

function overlay(ctx, title, lines, hint) {
  ctx.fillStyle = 'rgba(30,15,40,0.35)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 180, 130, 600, 280, 'rgba(255,255,255,0.92)');
  text(ctx, title, W / 2, 205, 46, PINK, 'center', 540);
  lines.forEach((l, i) => text(ctx, l, W / 2, 262 + i * 38, 26, INK, 'center', 540));
  text(ctx, hint, W / 2, 380, 20, '#7a4f68', 'center', 540);
}

function drawSelect(ctx, strings, chosen, time, looks) {
  drawSky(ctx, 'dawn', time * 60, time);
  text(ctx, strings.title, W / 2, 80, 52, PINK);
  text(ctx, strings.pickTitle, W / 2, 124, 24, INK);
  CARDS.forEach((card, i) => {
    const on = i === chosen;
    panel(ctx, card.x, card.y, card.w, card.h, on ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.6)');
    if (on) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = PINK;
      ctx.beginPath();
      ctx.roundRect(card.x, card.y, card.w, card.h, 22);
      ctx.stroke();
    }
    const player = characters.get(card.id);
    characters.draw(ctx, card.id, card.cx, card.cy, card.base, time + i, looks[card.id]);
    text(ctx, player.name[lang()], card.cx, card.y + card.h - 56, 30, on ? PINK : INK, 'center', card.w - 30);
    text(ctx, player.description[lang()], card.cx, card.y + card.h - 26, 16, INK, 'center', card.w - 30);
  });
  text(ctx, strings.pickHint, W / 2, 500, 22, INK);
}

export function render(ctx, s, strings, chosen, time, looks) {
  if (s.status === 'select') return drawSelect(ctx, strings, chosen, time, looks);
  const stage = STAGES[s.stage];
  drawSky(ctx, stage.id, s.distance, time);
  for (const c of s.columns) {
    drawColumn(ctx, c, stage.id === 'night');
    if (!c.star.taken) drawStar(ctx, c.x + COL_W / 2, c.gapY, time);
  }
  ctx.save();
  ctx.globalAlpha = s.invuln > 0 && Math.floor(time * 10) % 2 === 0 ? 0.45 : 1;
  glow(ctx, DOG_X, s.y, 80, '255,255,255', 0.45);
  characters.draw(ctx, s.dog, DOG_X, s.y, 36, time, looks[s.dog]);
  ctx.restore();
  drawHud(ctx, s, strings);
  if (s.status === 'paused') overlay(ctx, strings.paused, [strings.pausedHint], strings.resumeHint);
  else if (s.status === 'stageComplete') overlay(ctx, strings.stageComplete, [`${strings.score}: ${s.score}`], strings.nextHint);
  else if (s.status === 'won') overlay(ctx, strings.won, [`${strings.score}: ${s.score}`, `${strings.best}: ${s.best}`], strings.againHint);
  else if (s.status === 'gameover') overlay(ctx, strings.gameOver, [`${strings.score}: ${s.score}`, `${strings.best}: ${s.best}`], strings.againHint);
  else if (s.distance < 400 && s.stage === 0) text(ctx, strings.riseHint, W / 2, H - 28, 22, INK);
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const looks = loadLooks(storage);
  let savedBest = readBest(storage);
  let state = createGame({ random: Math.random, best: savedBest });
  let chosen = Math.max(0, DOGS.indexOf(loadDog(storage)));
  const keys = new Set();
  let pointerDown = false;
  let pausePressed = false;
  const RISE_KEYS = ['arrowup', 'w', ' '];

  // Page pause button: drives the game's own pause (logic.setPaused is a no-op unless a run is in progress,
  // so select, stage complete, won and game over screens never pause and report isPaused() === false).
  // DOM wiring only, no test harness: the pause decision itself is covered in test/cloud-glide.test.js.
  const binding = bindPause({
    container: root,
    isPaused: () => isPaused(state),
    pause: () => { state = setPaused(state, true); binding.sync(); },
    resume: () => { state = setPaused(state, false); binding.sync(); },
  });
  let reported = false;

  const begin = () => {
    saveDog(storage, CARDS[chosen].id);
    state = startGame(state, CARDS[chosen].id);
  };
  const confirm = () => {
    if (state.status === 'select' || state.status === 'won' || state.status === 'gameover') begin();
    else if (state.status === 'stageComplete') state = nextStage(state);
  };
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    if (!['arrowleft', 'arrowright', 'a', 'd', 'p', 'escape', 'enter', ...RISE_KEYS].includes(k)) return;
    e.preventDefault();
    const live = state.status === 'playing' || state.status === 'paused';
    if (k === 'p' || k === 'escape') {
      if (live) pausePressed = true;
    } else if (state.status === 'select' && (k === 'arrowleft' || k === 'a')) chosen = (chosen + CARDS.length - 1) % CARDS.length;
    else if (state.status === 'select' && (k === 'arrowright' || k === 'd')) chosen = (chosen + 1) % CARDS.length;
    else if (k === 'enter' || (k === ' ' && !live)) confirm();
    else if (state.status === 'paused') pausePressed = true;
    else if (RISE_KEYS.includes(k)) keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); pointerDown = false; });

  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    if (state.status === 'select') {
      const i = CARDS.findIndex((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h);
      if (i >= 0) { chosen = i; confirm(); }
    } else if (state.status === 'playing') {
      pointerDown = true;
      canvas.setPointerCapture?.(e.pointerId);
    } else if (state.status === 'paused') pausePressed = true;
    else confirm();
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { pointerDown = false; });

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    state = step(state, { rise: pointerDown || RISE_KEYS.some((k) => keys.has(k)), pause: pausePressed }, dt);
    pausePressed = false;
    if (isPaused(state) !== reported) { reported = isPaused(state); binding.sync(); } // P/Esc/tap, game over, restart
    if (state.best > savedBest) {
      savedBest = state.best;
      writeBest(storage, savedBest);
    }
    render(ctx, state, strings, chosen, now / 1000, looks);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
