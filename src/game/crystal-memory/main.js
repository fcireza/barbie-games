// Crystal Memory: drawing and input. Rules live in logic.js; strings come from data-strings on #game.
import { mix, circle, stops, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { bindPause, drawPauseOverlay } from '../pause.js';
import { getStorage, loadLooks, loadDog, saveDog, DOGS } from '../look.js';
import { BOARDS, createGame, flip, tick, nextBoard, moveCursor, pauseGame, resumeGame } from './logic.js';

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

// Board layout: card rectangles for a board of cols x rows.
export function layout(cols, rows) {
  const gap = 12;
  const top = 78;
  const availH = H - top - 24;
  const h = Math.min(150, (availH - gap * (rows - 1)) / rows);
  const w = Math.min(h * 0.9, (W - 80 - gap * (cols - 1)) / cols);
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

function drawCard(ctx, rect, card, t, strings, time, looks) {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const scale = Math.max(0.04, Math.abs(Math.cos(Math.PI * t)));
  const up = t > 0.5;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, 1);
  ctx.translate(-cx, -cy);
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
  if (up) {
    const g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
    stops(g, [[0, '#ffffff'], [1, card.state === 'matched' ? '#e9ffe9' : '#fff3fb']]);
    ctx.fillStyle = g;
  } else {
    const g = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
    stops(g, [[0, '#b47bff'], [1, '#ff7cc4']]);
    ctx.fillStyle = g;
  }
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = card.state === 'matched' ? '#43a047' : up ? PINK : 'rgba(255,255,255,0.85)';
  ctx.stroke();
  if (up) {
    const label = faceName(card.face, strings);
    if (isPlayer(card.face)) {
      ctx.save();
      roundRect(ctx, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, 12);
      ctx.clip();
      characters.drawFitted(ctx, card.face, cx, cy - rect.h * 0.06, rect.w * 0.34, time, looks[card.face]);
      ctx.restore();
    } else {
      drawFace(ctx, card.face, cx, cy - rect.h * 0.1, Math.min(rect.w * 0.72, rect.h * 0.56));
    }
    text(ctx, label, cx, rect.y + rect.h - 15, 13, '#5a2a6a', 'center', rect.w - 8);
  } else {
    sparkle(ctx, cx, cy, rect.w * 0.2, 'rgba(255,255,255,0.85)');
    sparkle(ctx, cx + rect.w * 0.2, cy - rect.h * 0.2, rect.w * 0.08, 'rgba(255,255,255,0.7)');
  }
  ctx.restore();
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

function renderSelect(ctx, strings, chosen, time, looks) {
  text(ctx, strings.title, W / 2, 54, 40, PINK);
  text(ctx, strings.pickTitle, W / 2, 100, 22, '#5a2a6a');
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

function renderBoard(ctx, state, anims, strings, kind, time, looks, showCursor) {
  panel(ctx, 20, 12, W - 40, 54, 'rgba(255,255,255,0.7)');
  text(ctx, strings.title, 40, 39, 22, PINK, 'left');
  text(ctx, `${strings.board} ${state.boardIndex + 1}/${BOARDS.length}`, 390, 39, 20, '#5a2a6a');
  text(ctx, `${strings.moves}: ${state.moves}`, 560, 39, 20, '#5a2a6a');
  text(ctx, `${strings.pairs}: ${state.cards.filter((c) => c.state === 'matched').length / 2}/${state.cards.length / 2}`, 720, 39, 20, '#5a2a6a');
  characters.drawFitted(ctx, kind, 905, 46, 20, time, looks[kind]);
  const rects = layout(state.cols, state.rows);
  state.cards.forEach((card, i) => drawCard(ctx, rects[i], card, anims[i], strings, time, looks));
  if (showCursor && state.status === 'playing') drawCursor(ctx, rects[state.cursor], time);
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

export function render(ctx, view, strings, time) {
  background(ctx, time);
  if (view.screen === 'select') {
    renderSelect(ctx, strings, view.chosen, time, view.looks);
    return;
  }
  renderBoard(ctx, view.state, view.anims, strings, view.kind, time, view.looks, view.showCursor);
  if (view.state.status !== 'playing') renderOverlay(ctx, view.state, strings, view.kind, time, view.looks);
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
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const looks = loadLooks(storage);
  const random = Math.random;
  let screen = 'select';
  let chosen = Math.max(0, DOGS.indexOf(loadDog(storage)));
  let state = createGame({ random });
  let anims = state.cards.map(() => 0);
  let showCursor = false;

  const begin = () => {
    saveDog(storage, DOGS[chosen]);
    state = createGame({ random });
    anims = state.cards.map(() => 0);
    screen = 'game';
  };
  const advance = () => {
    if (state.status === 'boardDone') {
      state = nextBoard(state, random);
      anims = state.cards.map(() => 0);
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
      state = flip(state, state.cursor);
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
      const i = layout(state.cols, state.rows).findIndex(inside);
      if (i >= 0) {
        showCursor = false;
        state = flip({ ...state, cursor: i }, i);
      }
    }
  });

  let last = performance.now();
  let clock = 0; // animation time: stands still while paused
  const frame = (now) => {
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    if (!isPaused()) clock += dt;
    if (screen === 'game' && !isPaused()) {
      state = tick(state, dt);
      anims = anims.map((t, i) => {
        const target = state.cards[i].state === 'down' ? 0 : 1;
        return t < target ? Math.min(target, t + dt * 5) : Math.max(target, t - dt * 5);
      });
    }
    render(ctx, { screen, chosen, state, anims, kind: DOGS[chosen], looks, showCursor }, strings, clock);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
