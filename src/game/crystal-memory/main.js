// Crystal Memory: drawing and input. Rules live in logic.js; strings come from data-strings on #game.
import { mix, circle, stops, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { bindPause } from '../pause.js';
import { getStorage, loadLooks, loadDog, saveDog, DOGS } from '../look.js';
import { easeInOutQuad, easeOutBack, addTrauma, decayTrauma, shakeOffset, reducedMotion } from '../feel.js';
import { createGameRuntime } from '../runtime.js';
import { createInputMode } from '../input-mode.js';
import { createEndGuard } from '../end-guard.js';
import { createRecords } from '../records.js';
import { createSound } from '../sound.js';
import { createBaker, fitLabel, drawHint, drawTitle, drawPanel, drawPickCard, drawMotes, vertical, DISPLAY_FONT } from '../art.js';
import { paintCave, paintBack } from './cave.js';
import { BOARDS, STREAK_MIN, createGame, flip, tick, nextBoard, moveCursor, pauseGame, resumeGame, flipResult, nextStreak, fitCard, burst, hitCard, cueOf, totalMoves, totalStars } from './logic.js';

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

const baker = createBaker(); // cave, card and gem sprites at the current backing scale

function background(ctx, time, reduced) {
  baker.draw(ctx, 'cave', 0, 0, W, H, (g) => paintCave(g, W, H));
  drawMotes(ctx, time, { color: '#cfe6ff', count: 26, reduced });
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

function paintCardBody(g, w, h, up, matched) {
  g.save();
  g.shadowColor = matched ? 'rgba(120,255,190,0.9)' : 'rgba(5,0,30,0.6)';
  g.shadowBlur = matched ? 16 : 9;
  g.shadowOffsetY = matched ? 0 : 4;
  roundRect(g, 0, 0, w, h, 14);
  g.fillStyle = '#ffe08a';
  g.fill();
  g.restore();
  g.save();
  roundRect(g, 3, 3, w - 6, h - 6, 11);
  g.clip();
  if (up) {
    g.fillStyle = vertical(g, 0, h, [[0, '#ffffff'], [1, matched ? '#c9f7dc' : '#e6dbff']]);
    g.fillRect(0, 0, w, h);
  } else paintBack(g, w, h);
  g.restore();
  roundRect(g, 1.5, 1.5, w - 3, h - 3, 13);
  g.lineWidth = 3;
  g.strokeStyle = matched ? '#1f9d5f' : '#c98a1b';
  g.stroke();
  if (matched) { // a tick as well as the green edge
    circle(g, w - 16, 16, 10, '#1f9d5f');
    g.beginPath();
    g.moveTo(w - 21, 16);
    g.lineTo(w - 17, 20);
    g.lineTo(w - 11, 12);
    g.strokeStyle = '#ffffff';
    g.stroke();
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
  baker.draw(ctx, `card:${up}:${matched}:${rect.w}:${rect.h}`, rect.x, rect.y, rect.w, rect.h, (g) => paintCardBody(g, rect.w, rect.h, up, matched), 20);
  if (up) {
    const label = faceName(card.face, strings);
    if (isPlayer(card.face)) {
      ctx.save();
      roundRect(ctx, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, 12);
      ctx.clip();
      glow(ctx, cx, cy - rect.h * 0.06, rect.w * 0.6, card.face === 'lula' ? '200,170,255' : '120,70,200', 0.55);
      characters.drawFitted(ctx, card.face, cx, cy - rect.h * 0.06, rect.w * 0.34, time, looks[card.face]);
      ctx.restore();
    } else {
      const s = Math.min(rect.w * 0.72, rect.h * 0.56);
      const box = s * 1.9;
      baker.draw(ctx, `face:${card.face}:${s}`, cx - box / 2, cy - rect.h * 0.1 - box / 2, box, box, (g) => drawFace(g, card.face, box / 2, box / 2, s));
    }
    text(ctx, label, cx, rect.y + rect.h - 15, 13, '#3a1a5a', 'center', rect.w - 8);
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
  ctx.strokeStyle = '#d81b7f';
  ctx.stroke();
  ctx.restore();
  const cx = rect.x + rect.w / 2;
  ctx.beginPath();
  ctx.moveTo(cx, rect.y - pad - 3);
  ctx.lineTo(cx - 8, rect.y - pad - 14);
  ctx.lineTo(cx + 8, rect.y - pad - 14);
  ctx.closePath();
  ctx.fillStyle = '#ffd23f';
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

function renderSelect(ctx, strings, chosen, time, looks, reserve = 0, reduced = false) {
  // the title stays centred and shrinks to clear the page buttons on both sides
  drawTitle(ctx, strings.title, W / 2, 46, 44, { maxWidth: W - Math.max(60, reserve * 2), bottom: '#bfe6ff', rim: '#7a3cff' });
  fitLabel(ctx, strings.pickTitle, W / 2, 92, 20, '#efe4ff', { maxWidth: W - 200 });
  SELECT_CARDS.forEach((c, i) => {
    const def = characters.get(c.id);
    drawPickCard(ctx, baker, c, { id: c.id, name: def.name[lang], description: def.description[lang], on: chosen === i, time, look: looks[c.id], reduced });
  });
  drawHint(ctx, strings.pickHint, W / 2, 488);
}

function renderBoard(ctx, view, strings, time) {
  const { state, kind, looks, reserve = 0 } = view;
  const right = W - Math.max(20, reserve); // the page buttons float over the top-right: the HUD panel stops before them
  baker.draw(ctx, `hud:${Math.round(right)}`, 20, 8, right - 20, 46, (g) => drawPanel(g, 0, 0, right - 20, 46, { r: 23, top: '#4b2f9e', bottom: '#2a1768', stroke: '#c9a6ff', sheen: 'rgba(255,255,255,0.25)' }), 20);
  const y = 32;
  if (right - 370 - 65 > 40 + strings.title.length * 20 * 0.62 + 10) fitLabel(ctx, strings.title, 42, y, 20, '#ffd9f0', { align: 'left', font: DISPLAY_FONT, maxWidth: right - 490 });
  const stat = (str, x) => fitLabel(ctx, str, x, y, 18, '#ffffff', { maxWidth: 118 });
  stat(`${strings.board} ${state.boardIndex + 1}/${BOARDS.length}`, right - 370);
  stat(`${strings.moves}: ${state.moves}`, right - 246);
  stat(`${strings.pairs}: ${state.cards.filter((c) => c.state === 'matched').length / 2}/${state.cards.length / 2}`, right - 122);
  circle(ctx, right - 30, y - 1, 23, kind === 'lula' ? '#dcc6ff' : '#d63c98');
  characters.drawFitted(ctx, kind, right - 30, y - 2, 18, view.reduced ? 0 : time, looks[kind]);
  const rects = layout(state.cols, state.rows);
  state.cards.forEach((card, i) => drawCard(ctx, rects[i], card, view.anims[i], strings, time, looks, view.cardFx?.[i]));
  if (view.showCursor && state.status === 'playing') drawCursor(ctx, rects[state.cursor], time);
}

function renderOverlay(ctx, state, strings, record) {
  ctx.fillStyle = 'rgba(12,4,40,0.62)';
  ctx.fillRect(0, 0, W, H);
  baker.draw(ctx, 'result', 220, 112, 520, 316, (g) => {
    drawPanel(g, 0, 0, 520, 316, { r: 26, top: '#ffffff', bottom: '#e8dcff', stroke: '#ffd23f', line: 5 });
    glow(g, 260, 120, 170, '255,214,64', 0.45);
  }, 24);
  const won = state.status === 'won';
  drawTitle(ctx, won ? strings.won : strings.boardDone, W / 2, 164, 36, { maxWidth: 450 });
  const last = state.stars[state.stars.length - 1];
  drawStars(ctx, won ? Math.round(state.stars.reduce((a, b) => a + b, 0) / state.stars.length) : last, W / 2, 238, 54);
  const total = won ? totalMoves(state) : state.moves;
  fitLabel(ctx, `${strings.moves}: ${total}${won && record ? ` · ${strings.best}: ${record.moves.best}` : ''}`, W / 2, 290, 22, '#3a1a5a', { maxWidth: 460 });
  if (won) fitLabel(ctx, state.stars.map((s, i) => `${strings.board} ${i + 1}: ${'★'.repeat(s)}`).join('   '), W / 2, 322, 18, '#3a1a5a', { maxWidth: 460 });
  if (won && record && (record.moves.isNew || record.stars.isNew)) fitLabel(ctx, strings.newRecord, W / 2, 354, 22, '#a3146f', { maxWidth: 460 });
  fitLabel(ctx, won ? strings.again : strings.next, W / 2, 392, 19, '#a3146f', { maxWidth: 460 });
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
    fitLabel(ctx, f.text, f.x, f.y - rise, 30, '#ffffff', { maxWidth: 300, weight: 900, font: DISPLAY_FONT, outline: '#a3146f', outlineWidth: 7 });
  }
  ctx.globalAlpha = 1;
}

export function render(ctx, view, strings, time) {
  background(ctx, time, view.reduced);
  if (view.screen === 'select') {
    renderSelect(ctx, strings, view.chosen, time, view.looks, view.reserve, view.reduced);
    return;
  }
  renderBoard(ctx, view, strings, time);
  if (view.state.status !== 'playing') renderOverlay(ctx, view.state, strings, view.record);
  if (view.fx) drawFx(ctx, view.fx, view.reduced);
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
  const sound = createSound({ storage });
  const records = createRecords(storage, 'crystal-memory');
  const guard = createEndGuard();
  let record = null; // { stars, moves } of the finished run
  let screen = 'select';
  let chosen = Math.max(0, DOGS.indexOf(loadDog(storage)));
  let state = createGame({ random });
  let anims = state.cards.map(() => 0);
  let showCursor = false;
  let reduced = reducedMotion();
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
    const cue = cueOf(state, next);
    state = next;
    streak = nextStreak(streak, r.kind);
    if (r.kind === 'first') pending = null; // a tap that closed an unfinished wait leaves no feedback behind
    if (r.kind === 'match' || r.kind === 'mismatch') pending = { ...r, streak };
    if (cue === 'win') {
      record = { stars: records.submit('stars', totalStars(state)), moves: records.submit('moves', totalMoves(state), { lower: true }) };
      sound.play(record.stars.isNew || record.moves.isNew ? 'record' : 'win'); // one sound ends the run
    } else if (cue === 'match') sound.play('match', { streak: streak - 1 });
    else if (cue) sound.play(cue); // step, miss, stage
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
    sound.play('pick');
    record = null;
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
  const pauseBinding = bindPause({ container: root, isPaused, pause, resume, restart: () => begin(), menu: () => { screen = 'select'; }, sound });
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
      if ((k === 'enter' || k === ' ') && guard.ready()) advance();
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
    } else if (state.status !== 'playing') {
      if (guard.ready()) advance();
    } else {
      const i = hitCard(layout(state.cols, state.rows), p, CARD_GAP);
      if (i >= 0) {
        showCursor = false;
        state = { ...state, cursor: i }; // so a tap the rules ignore reports no change
        play(flip(state, i));
      }
    }
  });

  let clock = 0; // animation time: stands still while paused
  const update = (dt) => {
    reduced = reducedMotion();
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
    guard.update(screen === 'game' && state.status !== 'playing', isPaused() ? 0 : dt);
  };
  const draw = (now, view) => {
    const cardFx = screen === 'game' ? state.cards.map((_, i) => ({
      reduced,
      dx: shakeOffset(trauma[i], clock, 7).x,
      scale: pop[i] > 0 ? 1 + 0.12 * Math.sin(Math.PI * (1 - pop[i])) : 1,
      ring: pop[i],
    })) : null;
    baker.setScale(view.scale);
    render(ctx, { screen, chosen, state, anims, kind: DOGS[chosen], looks, showCursor, record, reserve: view.reserveRight, cardFx, fx: screen === 'game' ? fx : null, reduced }, shownStrings(strings, input, HINT_KEYS), clock);
  };
  // Every effect runs on the game clock, so a paused board is a still picture.
  createGameRuntime({ canvas, ctx, container: root, update, render: draw, idle: isPaused, maxDt: MAX_DT }).start();
}

if (typeof document !== 'undefined') start();
