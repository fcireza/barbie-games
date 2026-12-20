// Crystal Memory: drawing and input. Rules live in logic.js; strings come from data-strings on #game.
import { mix, circle, stops, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { bindPause, drawPauseOverlay } from '../pause.js';
import { getStorage, loadLooks, loadDog, saveDog, DOGS } from '../look.js';
import { easeInOutQuad, easeOutBack, addTrauma, decayTrauma, shakeOffset, reducedMotion } from '../feel.js';
import { measureReserve } from '../safe-area.js';
import { createInputMode } from '../input-mode.js';
import { BOARDS, STREAK_MIN, createGame, flip, tick, nextBoard, moveCursor, pauseGame, resumeGame, flipResult, nextStreak, fitCard, burst, hitCard } from './logic.js';

export const W = 960;
const H = 540;
const MAX_DT = 0.05;
const GEM_COLORS = {
  red: '#e53935', orange: '#fb8c00', yellow: '#fdd835', green: '#43a047',
  blue: '#1e88e5', indigo: '#3949ab', violet: '#8e24aa',
};
const PINK = '#e0218a';
const lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es';
const FONT = 'system-ui, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, fill, align = 'center', maxWidth) {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  if (maxWidth) ctx.fillText(str, x, y, maxWidth);
  else ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, fill = 'rgba(255,255,255,0.78)') {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(224,33,138,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function background(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  stops(g, [[0, '#c9ecff'], [0.55, '#f1ddff'], [1, '#ffe3f3']]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 14; i += 1) {
    const x = (i * 211) % W;
    const y = (i * 97) % H;
    sparkle(ctx, x, y, 5 + (i % 3) * 3 + Math.sin(time * 2 + i) * 1.5, 'rgba(255,255,255,0.7)');
  }
}

// A faceted gem (or charm) centred on (x, y), about `s` wide.
export function drawFace(ctx, face, x, y, s) {
  const color = GEM_COLORS[face];
  if (color) {
    const top = y - s * 0.5;
    const mid = y - s * 0.12;
    const bot = y + s * 0.5;
    const pts = [[x - s * 0.5, mid], [x - s * 0.28, top], [x + s * 0.28, top], [x + s * 0.5, mid], [x, bot]];
    const poly = (list, fill) => {
      ctx.beginPath();
      list.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    glow(ctx, x, y, s * 0.9, '255,255,255', 0.5);
    poly(pts, mix(color, -0.1));
    poly([pts[0], pts[1], [x, mid]], mix(color, 0.35));
    poly([pts[1], pts[2], [x, mid]], mix(color, 0.6));
    poly([pts[2], pts[3], [x, mid]], mix(color, 0.2));
    poly([pts[0], [x, mid], pts[4]], mix(color, -0.05));
    poly([[x, mid], pts[3], pts[4]], mix(color, -0.3));
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.strokeStyle = mix(color, -0.5, 0.9);
    ctx.lineWidth = 2;
    ctx.stroke();
    sparkle(ctx, x - s * 0.18, top + s * 0.14, s * 0.1, 'rgba(255,255,255,0.9)');
  } else if (face === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = (i % 2 ? 0.22 : 0.52) * s;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    ctx.strokeStyle = '#c98a00';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (face === 'heart') {
    heart(ctx, x, y + s * 0.05, s * 0.7, '#ff5fa8');
    sparkle(ctx, x - s * 0.2, y - s * 0.2, s * 0.09, 'rgba(255,255,255,0.9)');
  } else if (face === 'moon') {
    circle(ctx, x, y, s * 0.45, '#ffe9a8');
    circle(ctx, x + s * 0.2, y - s * 0.08, s * 0.4, '#f6e7ff');
    ctx.strokeStyle = '#d9b44a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, s * 0.45, Math.PI * 0.62, Math.PI * 1.45);
    ctx.stroke();
  }
}

const CARD_GAP = 12;
const HINT_KEYS = ['pickHint', 'next', 'again', 'resume']; // prompts that name keys: each has a `<key>Touch` twin
// The string table as the player should read it right now: touch wording on touch, the plain text otherwise.
const shownStrings = (strings, input, keys) => ({ ...strings, ...Object.fromEntries(keys.map((k) => [k, input.hint(strings, k)])) });

// Board layout: card rectangles for a board of cols x rows.
// With half the gap around them the cards are at least 44 CSS px tall at phone scale (358 px canvas): see hitCard.
export function layout(cols, rows) {
  const gap = CARD_GAP;
  const top = 64;
  const availH = H - top - 14;
  const { w, h } = fitCard({ cols, rows, availW: W - 80, availH, gap });
  const x0 = (W - (cols * w + (cols - 1) * gap)) / 2;
  const y0 = top + (availH - (rows * h + (rows - 1) * gap)) / 2;
  return Array.from({ length: cols * rows }, (_, i) => ({
    x: x0 + (i % cols) * (w + gap),
    y: y0 + Math.floor(i / cols) * (h + gap),
    w,
    h,
  }));
}

const isPlayer = (face) => DOGS.includes(face);
const faceName = (face, strings) => (isPlayer(face) ? characters.get(face).name[lang] : strings[face] || face);

// Card backs, card faces and gems hold gradients: paint each once into a small canvas and blit it (falls back to direct drawing without a DOM).
const sprites = new Map();
function blit(ctx, key, x, y, w, h, pad, paint) {
  let c = sprites.get(key);
  if (!c && typeof document !== 'undefined') {
    c = document.createElement('canvas');
    c.width = Math.ceil(w + pad * 2);
    c.height = Math.ceil(h + pad * 2);
    const g = c.getContext('2d');
    g.translate(pad, pad);
    paint(g);
    sprites.set(key, c);
  }
  if (c) {
    ctx.drawImage(c, x - pad, y - pad);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  paint(ctx);
  ctx.restore();
}

function paintCardBody(g, w, h, up, matched) {
  roundRect(g, 0, 0, w, h, 14);
  const grad = up ? g.createLinearGradient(0, 0, 0, h) : g.createLinearGradient(0, 0, w, h);
  stops(grad, up ? [[0, '#ffffff'], [1, matched ? '#e9ffe9' : '#fff3fb']] : [[0, '#b47bff'], [1, '#ff7cc4']]);
  g.fillStyle = grad;
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = matched ? '#43a047' : up ? PINK : 'rgba(255,255,255,0.85)';
  g.stroke();
  if (!up) {
    sparkle(g, w / 2, h / 2, w * 0.2, 'rgba(255,255,255,0.85)');
    sparkle(g, w / 2 + w * 0.2, h / 2 - h * 0.2, w * 0.08, 'rgba(255,255,255,0.7)');
  }
}

// fx = { dx, scale, ring } from the feedback layer: sideways shake, match pop and the fading match ring.
function drawCard(ctx, rect, card, t, strings, time, looks, fx = {}) {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const e = easeInOutQuad(t);
  const mid = Math.sin(Math.PI * e);
  const squash = fx.reduced ? 0 : 1;
  const pop = fx.scale || 1;
  const up = e > 0.5;
  const matched = card.state === 'matched';
  ctx.save();
  ctx.translate(cx + (fx.dx || 0), cy - squash * 7 * mid);
  ctx.scale(Math.max(0.04, Math.abs(Math.cos(Math.PI * e))) * pop, (1 + squash * 0.1 * mid) * pop);
  ctx.translate(-cx, -cy);
  blit(ctx, `card:${up}:${matched}:${rect.w}:${rect.h}`, rect.x, rect.y, rect.w, rect.h, 4, (g) => paintCardBody(g, rect.w, rect.h, up, matched));
  if (up) {
    const label = faceName(card.face, strings);
    if (isPlayer(card.face)) {
      ctx.save();
      roundRect(ctx, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, 12);
      ctx.clip();
      characters.drawFitted(ctx, card.face, cx, cy - rect.h * 0.06, rect.w * 0.34, time, looks[card.face]);
      ctx.restore();
    } else {
      const s = Math.min(rect.w * 0.72, rect.h * 0.56);
      const box = s * 1.9;
      blit(ctx, `face:${card.face}:${s}`, cx - box / 2, cy - rect.h * 0.1 - box / 2, box, box, 0, (g) => drawFace(g, card.face, box / 2, box / 2, s));
    }
    text(ctx, label, cx, rect.y + rect.h - 15, 13, '#5a2a6a', 'center', rect.w - 8);
  }
  ctx.restore();
  if (fx.ring > 0) {
    const grow = (1 - fx.ring) * 10 + 3;
    roundRect(ctx, rect.x - grow, rect.y - grow, rect.w + grow * 2, rect.h + grow * 2, 14 + grow);
    ctx.strokeStyle = `rgba(255,214,64,${(fx.ring * 0.9).toFixed(3)})`;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
}

function drawCursor(ctx, rect, time) {
  const pad = 6 + Math.sin(time * 6) * 1.5;
  ctx.save();
  roundRect(ctx, rect.x - pad, rect.y - pad, rect.w + pad * 2, rect.h + pad * 2, 18);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 6]);
  ctx.strokeStyle = '#2b1a6b';
  ctx.stroke();
  ctx.restore();
  const cx = rect.x + rect.w / 2;
  ctx.beginPath();
  ctx.moveTo(cx, rect.y - pad - 3);
  ctx.lineTo(cx - 8, rect.y - pad - 14);
  ctx.lineTo(cx + 8, rect.y - pad - 14);
  ctx.closePath();
  ctx.fillStyle = '#2b1a6b';
  ctx.fill();
}

function drawStars(ctx, count, x, y, size) {
  for (let i = 0; i < 3; i += 1) {
    const cx = x + (i - 1) * size * 1.5;
    ctx.beginPath();
    for (let k = 0; k < 10; k += 1) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = (k % 2 ? 0.22 : 0.5) * size;
      ctx.lineTo(cx + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = i < count ? '#ffc400' : 'rgba(120,90,160,0.25)';
    ctx.fill();
    ctx.strokeStyle = i < count ? '#b57f00' : 'rgba(120,90,160,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export const SELECT_CARDS = pickLayout(characters.list({ role: 'player' }), { x: 60, y: 120, w: 840, h: 340, gap: 30 });

function renderSelect(ctx, strings, chosen, time, looks, reserve = 0) {
  const half = strings.title.length * 40 * 0.3; // rough half width of the title: keeps it left of the page buttons
  const cx = W / 2 + half + 12 <= W - reserve ? W / 2 : (W - reserve) / 2;
  text(ctx, strings.title, cx, 54, 40, PINK, 'center', W - reserve - 24);
  text(ctx, strings.pickTitle, cx, 100, 22, '#5a2a6a');
  SELECT_CARDS.forEach((c, i) => {
    const kind = c.id;
    const on = chosen === i;
    panel(ctx, c.x, c.y, c.w, c.h, on ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.6)');
    if (on) {
      roundRect(ctx, c.x - 5, c.y - 5, c.w + 10, c.h + 10, 22);
      ctx.strokeStyle = PINK;
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    const def = characters.get(kind);
    characters.draw(ctx, kind, c.cx, c.y + c.h * 0.4, on ? c.base : c.base * 0.85, time, looks[kind]);
    text(ctx, def.name[lang], c.cx, c.y + c.h - 48, 28, on ? PINK : '#5a2a6a', 'center', c.w - 20);
    text(ctx, def.description[lang], c.cx, c.y + c.h - 22, 14, '#5a2a6a', 'center', c.w - 20);
  });
  text(ctx, strings.pickHint, W / 2, 482, 18, '#5a2a6a', 'center', W - 60);
}

function renderBoard(ctx, view, strings, time) {
  const { state, kind, looks, reserve = 0 } = view;
  const right = W - Math.max(20, reserve); // the page buttons float over the top-right: the HUD panel stops before them
  panel(ctx, 20, 12, right - 20, 54, 'rgba(255,255,255,0.7)');
  if (right - 370 - 65 > 40 + strings.title.length * 22 * 0.58 + 10) text(ctx, strings.title, 40, 39, 22, PINK, 'left');
  text(ctx, `${strings.board} ${state.boardIndex + 1}/${BOARDS.length}`, right - 370, 39, 20, '#5a2a6a', 'center', 120);
  text(ctx, `${strings.moves}: ${state.moves}`, right - 250, 39, 20, '#5a2a6a', 'center', 120);
  text(ctx, `${strings.pairs}: ${state.cards.filter((c) => c.state === 'matched').length / 2}/${state.cards.length / 2}`, right - 120, 39, 20, '#5a2a6a', 'center', 120);
  characters.drawFitted(ctx, kind, right - 30, 46, 20, time, looks[kind]);
  const rects = layout(state.cols, state.rows);
  state.cards.forEach((card, i) => drawCard(ctx, rects[i], card, view.anims[i], strings, time, looks, view.cardFx?.[i]));
  if (view.showCursor && state.status === 'playing') drawCursor(ctx, rects[state.cursor], time);
}

function renderOverlay(ctx, state, strings, kind, time, looks) {
  ctx.fillStyle = 'rgba(60,20,90,0.35)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 230, 120, 500, 300, 'rgba(255,255,255,0.95)');
  const won = state.status === 'won';
  text(ctx, won ? strings.won : strings.boardDone, W / 2, 168, 32, PINK, 'center', 460);
  const last = state.stars[state.stars.length - 1];
  drawStars(ctx, won ? Math.round(state.stars.reduce((a, b) => a + b, 0) / state.stars.length) : last, W / 2, 232, 44);
  text(ctx, `${strings.moves}: ${state.moves}`, W / 2, 290, 22, '#5a2a6a');
  if (won) text(ctx, state.stars.map((s, i) => `${strings.board} ${i + 1}: ${'★'.repeat(s)}`).join('   '), W / 2, 328, 18, '#5a2a6a', 'center', 460);
  text(ctx, won ? strings.again : strings.next, W / 2, 380, 19, '#5a2a6a', 'center', 460);
}

// Sparkle bursts and floating cheers. `fx` = { particles, floats }; under reduced motion text stays put and there are no particles.
const SPARK_COLORS = ['#ffd23f', '#ff7cc4', '#7fd6ff', '#b47bff', '#ffffff'];
function spawn(fx, x, y, count, speed, random = Math.random) {
  burst(count, speed, random).forEach((v, i) => {
    if (fx.particles.length < 90) fx.particles.push({ x, y, ...v, age: 0, life: 0.6 + random() * 0.3, size: 5 + random() * 5, color: SPARK_COLORS[i % SPARK_COLORS.length] });
  });
}
function stepFx(fx, dt) {
  for (const p of fx.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 260 * dt;
  }
  fx.particles = fx.particles.filter((p) => p.age < p.life);
  for (const f of fx.floats) f.age += dt;
  fx.floats = fx.floats.filter((f) => f.age < f.life);
}
function drawFx(ctx, fx, reduced) {
  for (const p of fx.particles) {
    const k = 1 - p.age / p.life;
    ctx.globalAlpha = k;
    sparkle(ctx, p.x, p.y, p.size * (0.4 + k * 0.6), p.color);
  }
  ctx.globalAlpha = 1;
  for (const f of fx.floats) {
    const k = f.age / f.life;
    ctx.globalAlpha = 1 - k * k;
    const rise = reduced ? 0 : easeOutBack(Math.min(1, k * 2)) * 26;
    text(ctx, f.text, f.x, f.y - rise, 28, '#e0218a', 'center', 300);
  }
  ctx.globalAlpha = 1;
}

export function render(ctx, view, strings, time) {
  background(ctx, time);
  if (view.screen === 'select') {
    renderSelect(ctx, strings, view.chosen, time, view.looks, view.reserve);
    return;
  }
  renderBoard(ctx, view, strings, time);
  if (view.state.status !== 'playing') renderOverlay(ctx, view.state, strings, view.kind, time, view.looks);
  if (view.fx) drawFx(ctx, view.fx, view.reduced);
  if (view.state.paused) {
    drawPauseOverlay(ctx, W, H, strings.paused);
    text(ctx, strings.resume, W / 2, H / 2 + H / 10, 22, '#ffffff', 'center', W - 60);
  }
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const input = createInputMode(document);
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const looks = loadLooks(storage);
  const random = Math.random;
  let screen = 'select';
  let chosen = Math.max(0, DOGS.indexOf(loadDog(storage)));
  let state = createGame({ random });
  let anims = state.cards.map(() => 0);
  let showCursor = false;
  let reduced = reducedMotion();
  let reserve = 0;
  let streak = 0;
  let trauma = anims; // per card: mismatch shake
  let pop = anims; // per card: match pop and ring, 1 -> 0
  let pending = null; // feedback waiting for both cards to finish turning up
  let fx = { particles: [], floats: [] };
  const resetBoardFx = () => {
    anims = state.cards.map(() => 0);
    trauma = anims.slice();
    pop = anims.slice();
    pending = null;
    fx = { particles: [], floats: [] };
  };
  resetBoardFx();

  // Every flip goes through here so feedback follows what the rules reported.
  const play = (next) => {
    const r = flipResult(state, next);
    state = next;
    streak = nextStreak(streak, r.kind);
    if (r.kind === 'match' || r.kind === 'mismatch') pending = { ...r, streak };
    if (state.status !== 'playing' && !reduced) spawn(fx, W / 2, 190, 36, 320);
  };
  const rects = () => layout(state.cols, state.rows);
  const settle = () => {
    if (!pending || !pending.cards.every((i) => anims[i] >= 1)) return;
    const { kind, cards, streak: n } = pending;
    pending = null;
    const r = rects();
    if (kind === 'mismatch') {
      if (!reduced) for (const i of cards) trauma[i] = addTrauma(trauma[i], 0.7);
      return;
    }
    const mx = cards.reduce((sum, i) => sum + r[i].x + r[i].w / 2, 0) / cards.length;
    const my = cards.reduce((sum, i) => sum + r[i].y + r[i].h / 2, 0) / cards.length;
    if (!reduced) for (const i of cards) { pop[i] = 1; spawn(fx, r[i].x + r[i].w / 2, r[i].y + r[i].h / 2, n >= STREAK_MIN ? 12 : 7, 130); }
    if (n >= STREAK_MIN) fx.floats.push({ x: mx, y: my, age: 0, life: 1.1, text: `${strings.streak} ×${n}` });
  };

  const begin = () => {
    saveDog(storage, DOGS[chosen]);
    state = createGame({ random });
    streak = 0;
    resetBoardFx();
    screen = 'game';
  };
  const advance = () => {
    if (state.status === 'boardDone') {
      state = nextBoard(state, random);
      resetBoardFx();
    } else if (state.status === 'won') screen = 'select';
  };
  // Pause only exists while a board is being played (not in the menu or between boards).
  const isPaused = () => screen === 'game' && state.paused;
  const pause = () => {
    if (screen !== 'game') return;
    state = pauseGame(state);
    pauseBinding.sync();
  };
  const resume = () => {
    state = resumeGame(state);
    pauseBinding.sync();
  };
  const pauseBinding = bindPause({ container: root, isPaused, pause, resume });
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'p') {
      if (isPaused()) resume();
      else pause();
      return;
    }
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    const dirs = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    if (!(k in dirs) && k !== 'enter' && k !== ' ') return;
    e.preventDefault();
    if (screen === 'select') {
      if (k === 'arrowleft') chosen = Math.max(0, chosen - 1);
      else if (k === 'arrowright') chosen = Math.min(SELECT_CARDS.length - 1, chosen + 1);
      else if (k === 'enter' || k === ' ') begin();
    } else if (state.status !== 'playing') {
      if (k === 'enter' || k === ' ') advance();
    } else if (k in dirs) {
      showCursor = true;
      state = moveCursor(state, ...dirs[k]);
    } else {
      showCursor = true;
      play(flip(state, state.cursor));
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (isPaused()) {
      resume();
      return;
    }
    const p = toCanvas(e);
    const inside = (r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    if (screen === 'select') {
      const i = SELECT_CARDS.findIndex(inside);
      if (i >= 0) { chosen = i; begin(); }
    } else if (state.status !== 'playing') advance();
    else {
      const i = hitCard(layout(state.cols, state.rows), p, CARD_GAP);
      if (i >= 0) {
        showCursor = false;
        play(flip({ ...state, cursor: i }, i));
      }
    }
  });

  let last = performance.now();
  let clock = 0; // animation time: stands still while paused
  const frame = (now) => {
    reduced = reducedMotion();
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    if (!isPaused()) clock += dt;
    if (screen === 'game' && !isPaused()) {
      state = tick(state, dt);
      const speed = reduced ? 10 : 5;
      anims = anims.map((t, i) => {
        const target = state.cards[i].state === 'down' ? 0 : 1;
        return t < target ? Math.min(target, t + dt * speed) : Math.max(target, t - dt * speed);
      });
      settle();
      trauma = trauma.map((v) => decayTrauma(v, dt, 1.6));
      pop = pop.map((v) => Math.max(0, v - dt * 2.5));
    }
    if (!isPaused()) stepFx(fx, dt);
    const cardFx = screen === 'game' ? state.cards.map((_, i) => ({
      reduced,
      dx: shakeOffset(trauma[i], clock, 7).x,
      scale: pop[i] > 0 ? 1 + 0.12 * Math.sin(Math.PI * (1 - pop[i])) : 1,
      ring: pop[i],
    })) : null;
    reserve = measureReserve(root, canvas); // stays right on resize, rotation and fullscreen
    render(ctx, { screen, chosen, state, anims, kind: DOGS[chosen], looks, showCursor, reserve, cardFx, fx: screen === 'game' ? fx : null, reduced }, shownStrings(strings, input, HINT_KEYS), clock);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
