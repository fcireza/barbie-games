// Rainbow Beat: drawing, input and the Web Audio synthesizer. Rules live in logic.js.
// Strings come from data-strings on #game (strings.js, `game`). All art and music are original.
import { mix, circle, ellipse, stops, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { getStorage, loadLooks, loadDog, saveDog, DOGS } from '../look.js';
import { LANES, SONGS, createRun, pressLane, advance, isFinished, meter, summary, laneForKey, PASS_RATIO, pausedScreen, resumedScreen, dbToGain, comboMilestone, cueFor, beatPulse, missedLanes, touchSize, laneAt } from './logic.js';
import { bindPause } from '../pause.js';
import { easeOutBack, easeOutCubic, addTrauma, decayTrauma, shakeOffset, reducedMotion } from '../feel.js';
import { measureReserve } from '../safe-area.js';
import { createInputMode } from '../input-mode.js';

const W = 960;
const H = 540;
const LANE_X0 = 290;
const LANE_W = 90;
const HIT_Y = 450;
const SPEED = 280; // px per second of song time
const COUNTDOWN = 3;
const RESULT_DELAY = 0.8;
const LANE_COLORS = ['#ff5fa8', '#ffb03b', '#38c995', '#4aa8ff'];
const RAINBOW = ['#ff4d6d', '#ff9f43', '#ffd93d', '#4cd48b', '#4aa8ff', '#7b6cf6', '#c26cf0'];
const JUDGE_COLORS = { perfect: '#e0218a', good: '#1c9a6b', miss: '#6b5b7b' };

// Feedback state (game-feel): effects live here, never in the run, so the rules stay pure.
const fx = { reduced: false, trauma: 0, parts: [], laneAt: [-9, -9, -9, -9], missAt: [-9, -9, -9, -9], milestone: null };
let reserve = 0; // canvas units kept free at the top right: the page's pause and fullscreen buttons float over it
const MAX_PARTS = 80;
let clientW = W; // CSS width of the canvas, updated every frame: a 44 CSS px target is touchSize(W, clientW) units
const LANE_SLACK = 40; // a tap this far outside the board still counts for the nearest lane

const PLAYERS = characters.list({ role: 'player' });
const lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es';
const CARD_TEXT = 90; // card height below the character area
const DOG_CARDS = pickLayout(PLAYERS, { x: 60, y: 145, w: 840, h: 250, gap: 30 }).map((c) => ({ ...c, h: c.h + CARD_TEXT }));

// Base radius (before scale, as characters.draw takes it) for a character drawn alone in a `cell`: every
// player shares one base radius that fits Milo (the largest) in the cell, so Milo is drawn bigger.
const DANCER_CELL = { w: 270, h: 300 };
const RESULT_CELL = { w: 200, h: 300 };
const SONG_CELL = { w: 300, h: 120 };
const dogRadius = (id, cell) => pickLayout(PLAYERS, { x: 0, y: 0, w: cell.w * PLAYERS.length, h: cell.h, gap: 0 }).find((c) => c.id === id).base;
const SONG_CARDS = [0, 1, 2].map((i) => ({ x: 70 + i * 290, y: 170, w: 260, h: 230 }));
// Canvas buttons: never under 44 CSS px tall at the current scale (clientW). Mute sits top left on every screen
// (the page buttons float top right), Back bottom left on the songs screen, result buttons keep their row.
const MUTE_BTN = { x: 12, y: 12, w: 136, h: 38 };
const BACK_BTN = { x: 12, y: 490, w: 150, h: 38 };
const RESULT_BTNS = [{ x: 250, y: 420, w: 220, h: 56 }, { x: 490, y: 420, w: 220, h: 56 }];
function layoutButtons() {
  const t = touchSize(W, clientW);
  MUTE_BTN.h = Math.max(38, t);
  BACK_BTN.h = Math.max(38, t);
  BACK_BTN.y = H - 12 - BACK_BTN.h;
  const h = Math.max(56, t);
  const y = Math.min(420, H - 34 - h);
  RESULT_BTNS.forEach((b) => { b.h = h; b.y = y; });
}

export function createUi(dog = 0) {
  return { screen: 'dog', dog, song: 0, run: null, time: 0, muted: false, hold: [-9, -9, -9, -9], popup: null, finishedAt: null, result: null };
}

const inside = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

function panel(ctx, x, y, w, h, radius, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function text(ctx, str, x, y, size, align = 'center', color = '#5b2a5b', maxWidth = W - 40) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y, maxWidth);
}

// Gradients and glows are painted once per size and colour into a canvas, then blitted (performance).
const layers = new Map();
function layer(key, w, h, paint) {
  let c = layers.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    paint(c.getContext('2d'));
    layers.set(key, c);
  }
  return c;
}

function glowSprite(ctx, x, y, r, rgb, alpha) {
  const pad = Math.ceil(r);
  ctx.globalAlpha = alpha;
  ctx.drawImage(layer(`glow${pad}-${rgb}`, pad * 2, pad * 2, (g) => glow(g, pad, pad, pad, rgb, 1)), x - pad, y - pad);
  ctx.globalAlpha = 1;
}

function background(ctx, time) {
  ctx.drawImage(layer('sky', W, H, (g) => {
    g.fillStyle = stops(g.createLinearGradient(0, 0, 0, H), [[0, '#bfe9ff'], [0.65, '#f3dcff'], [1, '#ffe3f3']]);
    g.fillRect(0, 0, W, H);
  }), 0, 0);
  for (let i = 0; i < 5; i++) {
    const x = ((i * 230 + time * 12) % (W + 240)) - 120;
    const y = 50 + ((i * 97) % 160);
    ellipse(ctx, x, y, 70, 22, 'rgba(255,255,255,0.55)');
    ellipse(ctx, x + 36, y - 14, 40, 20, 'rgba(255,255,255,0.55)');
  }
}

const dogKind = (ui) => DOGS[ui.dog];

function drawTitleBar(ctx, strings, heading, hint) {
  const w = Math.min(660, W - reserve - 24); // stays left of the page buttons, narrower only on small screens
  const cx = W / 2 + w / 2 + 12 <= W - reserve ? W / 2 : (W - reserve) / 2;
  panel(ctx, cx - w / 2, 20, w, 112, 30, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.9)');
  text(ctx, strings.title, cx, 66, 40, 'center', '#e0218a', w - 40);
  text(ctx, heading, cx, 98, 24, 'center', '#5b2a5b', w - 40);
  if (hint) text(ctx, hint, cx, 124, 16, 'center', '#6b4a6b', w - 40);
}

function drawDogPick(ctx, ui, strings, looks, time) {
  drawTitleBar(ctx, strings, strings.pickDog, strings.pickHint);
  DOG_CARDS.forEach((card, i) => {
    const on = i === ui.dog;
    if (on) glowSprite(ctx, card.x + card.w / 2, card.y + card.h / 2, 230, '255,120,190', 0.45);
    panel(ctx, card.x, card.y, card.w, card.h, 28, stops(ctx.createLinearGradient(0, card.y, 0, card.y + card.h), [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,230,246,0.9)']]), on ? '#e0218a' : 'rgba(224,33,138,0.25)');
    if (on) {
      ctx.strokeStyle = '#e0218a';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    const c = characters.get(card.id);
    characters.draw(ctx, card.id, card.cx, card.cy, card.base, time + i, looks[card.id]);
    text(ctx, c.name[lang], card.cx, card.y + card.h - 56, 30, 'center', on ? '#e0218a' : '#5b2a5b', card.w - 30);
    text(ctx, c.description[lang], card.cx, card.y + card.h - 26, 14, 'center', '#6b4a6b', card.w - 30);
  });
}

function drawSongs(ctx, ui, strings, looks, time) {
  drawTitleBar(ctx, strings, strings.songsTitle, strings.songsHint);
  SONG_CARDS.forEach((card, i) => {
    const on = i === ui.song;
    const song = SONGS[i];
    if (on) glowSprite(ctx, card.x + card.w / 2, card.y + card.h / 2, 200, '255,120,190', 0.4);
    panel(ctx, card.x, card.y, card.w, card.h, 26, 'rgba(255,255,255,0.88)', on ? '#e0218a' : 'rgba(224,33,138,0.25)');
    if (on) {
      ctx.strokeStyle = '#e0218a';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    RAINBOW.forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(card.x + 40 + k * 26, card.y + 24, 22, 8 + i * 6); });
    text(ctx, strings.songNames[i], card.x + card.w / 2, card.y + 100, 26, 'center', on ? '#e0218a' : '#5b2a5b', card.w - 24);
    text(ctx, strings.songLevels[i], card.x + card.w / 2, card.y + 138, 22, 'center', '#5b2a5b', card.w - 24);
    text(ctx, `${song.notes.length} ${strings.notes} · ${song.bpm} BPM`, card.x + card.w / 2, card.y + 176, 18, 'center', '#6b4a6b', card.w - 24);
    for (let k = 0; k <= i; k++) heart(ctx, card.x + card.w / 2 + (k - i / 2) * 34, card.y + 204, 12, '#ff5fa8');
  });
  characters.draw(ctx, dogKind(ui), 480, 480, dogRadius(dogKind(ui), SONG_CELL), time, looks[dogKind(ui)]);
  panel(ctx, BACK_BTN.x, BACK_BTN.y, BACK_BTN.w, BACK_BTN.h, 19, 'rgba(255,255,255,0.9)', '#e0218a');
  text(ctx, strings.backToPick, BACK_BTN.x + BACK_BTN.w / 2, BACK_BTN.y + BACK_BTN.h / 2 + 7, 20, 'center', '#e0218a', BACK_BTN.w - 16);
}

// Lane board, hit line, receptors and key labels never change: one canvas per set of key labels.
function board(strings) {
  return layer(`board${strings.laneKeys.join('')}`, W, H, (g) => {
    const x1 = LANE_X0 + LANES * LANE_W;
    panel(g, LANE_X0 - 10, 10, LANES * LANE_W + 20, H - 20, 24, 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0.85)');
    for (let l = 0; l < LANES; l++) {
      g.fillStyle = stops(g.createLinearGradient(0, 0, 0, H), [[0, mix(LANE_COLORS[l], 0.8, 0.12)], [1, mix(LANE_COLORS[l], 0.5, 0.3)]]);
      g.fillRect(LANE_X0 + l * LANE_W + 3, 14, LANE_W - 6, H - 28);
    }
    g.fillStyle = 'rgba(224,33,138,0.55)';
    g.fillRect(LANE_X0, HIT_Y - 3, x1 - LANE_X0, 6);
    for (let l = 0; l < LANES; l++) {
      const cx = LANE_X0 + l * LANE_W + LANE_W / 2;
      circle(g, cx, HIT_Y, 30, 'rgba(255,255,255,0.6)');
      g.beginPath();
      g.arc(cx, HIT_Y, 30, 0, Math.PI * 2);
      g.strokeStyle = LANE_COLORS[l];
      g.lineWidth = 4;
      g.stroke();
      text(g, strings.laneKeys[l], cx, HIT_Y + 56, 22, 'center', '#5b2a5b', 40);
    }
  });
}

function noteSprite(lane, key) {
  return layer(`note${lane}${key}`, 100, 100, (g) => {
    glow(g, 50, 50, 44, '255,255,255', 0.5);
    circle(g, 50, 50, 27, mix(LANE_COLORS[lane], -0.2));
    circle(g, 50, 50, 23, stops(g.createRadialGradient(44, 42, 3, 50, 50, 24), [[0, mix(LANE_COLORS[lane], 0.6)], [1, LANE_COLORS[lane]]]));
    text(g, key, 50, 57, 20, 'center', '#ffffff', 30);
  });
}

// A pop that settles with a little overshoot (easeOutBack); reduced motion keeps the size still.
const pop = (age, span) => (fx.reduced ? 1 : 0.5 + 0.5 * easeOutBack(age / span));

function drawLanes(ctx, ui, strings, now) {
  const mid = LANE_X0 + (LANES * LANE_W) / 2;
  ctx.drawImage(board(strings), 0, 0);
  const pulse = ui.screen === 'play' ? beatPulse(ui.time, SONGS[ui.song].bpm) : 0;
  for (let l = 0; l < LANES; l++) {
    const x = LANE_X0 + l * LANE_W;
    const cx = x + LANE_W / 2;
    const hit = (now - fx.laneAt[l]) / 0.25;
    const miss = (now - fx.missAt[l]) / 0.3;
    if (!fx.reduced && hit >= 0 && hit < 1) { ctx.globalAlpha = 0.4 * (1 - hit); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 3, 14, LANE_W - 6, HIT_Y + 20); ctx.globalAlpha = 1; }
    if (!fx.reduced && miss >= 0 && miss < 1) { ctx.globalAlpha = 0.3 * (1 - miss); ctx.fillStyle = JUDGE_COLORS.miss; ctx.fillRect(x + 3, 14, LANE_W - 6, H - 28); ctx.globalAlpha = 1; }
    const age = now - ui.hold[l];
    if (age >= 0 && age < 0.3) glowSprite(ctx, cx, HIT_Y, 90, '255,255,255', (fx.reduced ? 0.25 : 0.7) * (1 - age / 0.3));
    if (pulse > 0.01) { // the receptor ring breathes with the beat; reduced motion only softens its colour
      ctx.beginPath();
      ctx.arc(cx, HIT_Y, fx.reduced ? 34 : 31 + 6 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${(fx.reduced ? 0.3 : 0.8) * pulse})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  if (ui.run) {
    for (const n of ui.run.notes) {
      if (n.result !== null) continue;
      const y = HIT_Y - (n.time - ui.time) * SPEED;
      if (y < -40 || y > H + 40) continue;
      ctx.drawImage(noteSprite(n.lane, strings.laneKeys[n.lane]), LANE_X0 + n.lane * LANE_W + LANE_W / 2 - 50, y - 50);
    }
  }
  for (const p of fx.parts) { ctx.globalAlpha = Math.max(0, p.life / 0.6); circle(ctx, p.x, p.y, 3.5, p.color); }
  ctx.globalAlpha = 1;
  // judgement word: pops in, floats up and fades
  const p = ui.popup;
  if (p && now - p.at < 0.7) {
    const age = now - p.at;
    const k = age / 0.7;
    const y = HIT_Y - 90 - (fx.reduced ? 0 : easeOutCubic(k) * 30);
    ctx.save();
    ctx.translate(mid, y);
    ctx.scale(pop(age, 0.18), pop(age, 0.18));
    ctx.globalAlpha = 1 - k * k;
    text(ctx, strings[p.kind], 0, 0, p.kind === 'perfect' ? 38 : 32, 'center', JUDGE_COLORS[p.kind], LANES * LANE_W - 20);
    if (p.kind === 'perfect') sparkle(ctx, 105, -10, 10, '#ffd93d');
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  const m = fx.milestone;
  if (m && now - m.at < 1) {
    const age = now - m.at;
    ctx.save();
    ctx.translate(mid, HIT_Y - 170);
    ctx.scale(pop(age, 0.25), pop(age, 0.25));
    ctx.globalAlpha = Math.min(1, 2.5 * (1 - age));
    text(ctx, `${strings.combo} ${m.n}`, 0, 0, 44, 'center', RAINBOW[m.n / 10 % RAINBOW.length], LANES * LANE_W - 10);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

function drawSidePanel(ctx, ui, strings, now) {
  const x = 700;
  panel(ctx, x, 64, 240, 396, 28, 'rgba(255,255,255,0.72)', 'rgba(255,255,255,0.9)');
  text(ctx, strings.songNames[ui.song], x + 120, 98, 20, 'center', '#e0218a', 210);
  text(ctx, strings.score, x + 120, 126, 16, 'center', '#6b4a6b', 210);
  text(ctx, String(ui.run.score), x + 120, 162, 34, 'center', '#5b2a5b', 210);
  text(ctx, `${strings.combo} ${ui.run.combo}`, x + 120, 192, 24, 'center', '#e0218a', 210);
  // rainbow meter
  const mx = x + 30;
  const my = 214;
  const mh = 200;
  const mw = 44;
  panel(ctx, mx, my, mw, mh, 18, 'rgba(255,255,255,0.8)', 'rgba(224,33,138,0.4)');
  const fill = meter(ui.run) * mh;
  if (fill > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18);
    ctx.clip();
    RAINBOW.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(mx, my + mh - ((i + 1) * mh) / RAINBOW.length, mw, mh / RAINBOW.length + 1); });
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(mx, my, mw, mh - fill);
    ctx.restore();
  }
  const ty = my + mh * (1 - PASS_RATIO);
  ctx.fillStyle = '#e0218a';
  ctx.fillRect(mx - 6, ty - 1.5, mw + 12, 3);
  text(ctx, '70%', mx + mw + 12, ty + 6, 16, 'left', '#e0218a', 70);
  text(ctx, strings.meter, mx + mw / 2, my + mh + 20, 15, 'center', '#6b4a6b', 90);
}

function drawMuteButton(ctx, ui, strings) {
  panel(ctx, MUTE_BTN.x, MUTE_BTN.y, MUTE_BTN.w, MUTE_BTN.h, 19, 'rgba(255,255,255,0.8)', 'rgba(224,33,138,0.4)');
  text(ctx, ui.muted ? strings.soundOff : strings.soundOn, MUTE_BTN.x + MUTE_BTN.w / 2, MUTE_BTN.y + MUTE_BTN.h / 2 + 6, 17, 'center', '#5b2a5b', MUTE_BTN.w - 16);
}

function drawPlay(ctx, ui, strings, looks, now) {
  ctx.save();
  const shake = fx.reduced ? { x: 0, y: 0 } : shakeOffset(fx.trauma, now, 7);
  ctx.translate(shake.x, shake.y);
  drawLanes(ctx, ui, strings, now);
  ctx.restore();
  drawSidePanel(ctx, ui, strings, now);
  const bpm = SONGS[ui.song].bpm;
  const beat = Math.max(0, ui.time) * (bpm / 60);
  const bounce = ui.screen === 'paused' ? 0 : Math.abs(Math.sin(Math.PI * beat)) * 16;
  const kind = dogKind(ui);
  const r = dogRadius(kind, DANCER_CELL);
  glowSprite(ctx, 140, 380, 130, '255,255,255', 0.5);
  characters.draw(ctx, kind, 140, 360 - bounce, r, now * (ui.screen === 'paused' ? 0.2 : 1.4 + bpm / 120), looks[kind]);
  for (let i = 0; i < ui.run.combo && i < 3; i++) heart(ctx, 90 + i * 50, 360 - r * characters.get(kind).scale * 1.25 - 20 - bounce * 0.5, 14, '#ff5fa8');
  if (ui.time < 0 && ui.screen === 'play') {
    text(ctx, String(Math.ceil(-ui.time)), LANE_X0 + (LANES * LANE_W) / 2, 250, 120, 'center', '#e0218a', 150);
  } else if (ui.time >= 0 && ui.time < 0.7 && ui.screen === 'play') {
    text(ctx, strings.go, LANE_X0 + (LANES * LANE_W) / 2, 250, 80, 'center', '#e0218a', LANES * LANE_W);
  }
}

function drawPaused(ctx, strings) {
  ctx.fillStyle = 'rgba(255,240,250,0.6)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 230, 190, 460, 150, 30, 'rgba(255,255,255,0.92)', '#e0218a');
  text(ctx, strings.paused, W / 2, 248, 48, 'center', '#e0218a', 420);
  text(ctx, strings.pausedHint, W / 2, 300, 22, 'center', '#5b2a5b', 420);
}

function drawResults(ctx, ui, strings, looks, now) {
  const r = ui.result;
  const bottom = RESULT_BTNS[0].y + RESULT_BTNS[0].h;
  panel(ctx, 200, 40, 560, Math.max(460, bottom + 16 - 40), 34, 'rgba(255,255,255,0.88)', r.passed ? '#e0218a' : 'rgba(224,33,138,0.4)');
  text(ctx, strings.songNames[ui.song], W / 2, 90, 26, 'center', '#6b4a6b', 500);
  text(ctx, r.passed ? strings.passed : strings.failed, W / 2, 140, r.passed ? 38 : 26, 'center', '#e0218a', 520);
  for (let i = 0; i < 3; i++) heart(ctx, W / 2 + (i - 1) * 54, 190, 22, i < r.stars ? '#ff5fa8' : 'rgba(150,120,150,0.3)');
  text(ctx, `${strings.score}: ${r.score}`, W / 2, 250, 30, 'center', '#5b2a5b', 500);
  text(ctx, `${strings.hits}: ${r.hits}/${r.total} (${Math.round(r.ratio * 100)}%)`, W / 2, 292, 24, 'center', '#5b2a5b', 500);
  text(ctx, `${strings.bestCombo}: ${r.maxCombo}`, W / 2, 328, 24, 'center', '#5b2a5b', 500);
  text(ctx, `${strings.perfect} ${ui.run.perfect} · ${strings.good} ${ui.run.good} · ${strings.miss} ${ui.run.miss}`, W / 2, 364, 20, 'center', '#6b4a6b', 520);
  const primary = r.passed && ui.song < SONGS.length - 1 ? strings.next : strings.retry;
  [strings.back, primary].forEach((label, i) => {
    const b = RESULT_BTNS[i];
    panel(ctx, b.x, b.y, b.w, b.h, 28, i === 1 ? '#e0218a' : 'rgba(255,255,255,0.9)', '#e0218a');
    text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 8, 22, 'center', i === 1 ? '#ffffff' : '#e0218a', b.w - 20);
  });
  if (bottom + 16 <= 500) text(ctx, strings.resultsHint, W / 2, bottom + 16, 15, 'center', '#6b4a6b', 500);
  const kind = dogKind(ui);
  characters.draw(ctx, kind, 100, 360 - Math.abs(Math.sin(now * 4)) * (r.passed ? 18 : 0), dogRadius(kind, RESULT_CELL), now, looks[kind]);
}

export function render(ctx, ui, strings, looks, now) {
  background(ctx, now);
  if (ui.screen === 'dog') drawDogPick(ctx, ui, strings, looks, now);
  else if (ui.screen === 'songs') drawSongs(ctx, ui, strings, looks, now);
  else if (ui.screen === 'results') drawResults(ctx, ui, strings, looks, now);
  else {
    drawPlay(ctx, ui, strings, looks, now);
    if (ui.screen === 'paused') drawPaused(ctx, strings);
  }
  drawMuteButton(ctx, ui, strings);
}

// --- Web Audio synthesizer (oscillators and gains only) ------------------------
const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

function createAudio() {
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    // music and sfx buses -> master gain (mute) -> limiter (safety net against clipping when cues pile up)
    const master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    const music = ctx.createGain();
    const sfx = ctx.createGain();
    music.connect(master);
    sfx.connect(master);
    return { ctx, master, music, sfx, nodes: [] };
  } catch {
    return null;
  }
}

function tone(audio, bus, type, midi, at, dur, vol) {
  const { ctx } = audio;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq(midi);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g);
  g.connect(bus);
  osc.start(at);
  osc.stop(at + dur + 0.05);
  audio.nodes.push(osc);
  osc.onended = () => { audio.nodes = audio.nodes.filter((o) => o !== osc); };
  return osc;
}

// Schedules the melody plus a soft bass pulse; song time 0 is audio time `t0`.
function scheduleSong(audio, song, t0) {
  const beat = 60 / song.bpm;
  const notes = song.notes;
  notes.forEach((n, i) => {
    const next = notes[i + 1] ? notes[i + 1].time - n.time : 0.6;
    tone(audio, audio.music, 'triangle', n.pitch, t0 + n.time, Math.min(0.5, Math.max(0.12, next * 0.95)), 0.28);
  });
  const roots = [48, 45, 43, 43];
  const end = notes[notes.length - 1].time;
  for (let t = 2, i = 0; t <= end + 0.01; t += beat * 2, i++) tone(audio, audio.music, 'sine', roots[i % roots.length], t0 + t, beat * 1.8, 0.22);
}

// One cue per judgement on the sfx bus (levels and pitches are data in logic.js).
function cue(audio, kind, combo) {
  const c = cueFor(kind, combo);
  if (!audio || !c) return;
  const at = audio.ctx.currentTime;
  const vol = dbToGain(c.db);
  if (kind === 'miss') {
    tone(audio, audio.sfx, 'triangle', c.midi, at, 0.2, vol).frequency.exponentialRampToValueAtTime(freq(c.midi - 7), at + 0.18); // soft falling thud
    return;
  }
  tone(audio, audio.sfx, 'sine', c.midi, at, kind === 'good' ? 0.1 : 0.14, vol);
  if (kind !== 'good') tone(audio, audio.sfx, 'triangle', c.midi + 12, at, 0.08, vol * 0.5);
  if (kind === 'milestone') tone(audio, audio.sfx, 'sine', c.midi + 7, at + 0.07, 0.2, vol);
}

// Music dips under a big cue and comes back (its own bus, so mute and the master level are untouched).
function duck(audio, db, seconds) {
  if (!audio) return;
  const g = audio.music.gain;
  const at = audio.ctx.currentTime;
  g.cancelScheduledValues(at);
  g.setValueAtTime(dbToGain(db), at);
  g.linearRampToValueAtTime(1, at + seconds);
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const plain = JSON.parse(root.dataset.strings);
  const input = createInputMode(document);
  // The strings the game draws: each key reads its `<key>Touch` variant while the player is on touch.
  const strings = {};
  for (const k of Object.keys(plain)) if (!k.endsWith('Touch')) Object.defineProperty(strings, k, { get: () => input.hint(plain, k), enumerable: true });
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const looks = loadLooks(storage);
  const ui = createUi(Math.max(0, DOGS.indexOf(loadDog(storage))));
  let audio = null;

  const ensureAudio = () => {
    if (!audio) audio = createAudio();
    if (audio) {
      audio.master.gain.value = ui.muted ? 0 : 0.5;
      if (audio.ctx.state === 'suspended' && ui.screen !== 'paused') audio.ctx.resume?.();
    }
  };
  const setMuted = (m) => {
    ui.muted = m;
    if (audio) audio.master.gain.value = m ? 0 : 0.5;
  };
  const stopSong = () => {
    if (!audio) return;
    for (const o of audio.nodes) { try { o.stop(); } catch { /* already stopped */ } }
    audio.nodes = [];
  };
  const startSong = () => {
    stopSong();
    ui.run = createRun(SONGS[ui.song]);
    ui.finishedAt = null;
    ui.popup = null;
    fx.reduced = reducedMotion();
    fx.trauma = 0;
    fx.parts.length = 0;
    fx.milestone = null;
    fx.laneAt.fill(-9);
    fx.missAt.fill(-9);
    ui.time = -COUNTDOWN;
    ui.screen = 'play';
    if (audio) {
      audio.ctx.resume?.();
      audio.t0 = audio.ctx.currentTime + COUNTDOWN;
      scheduleSong(audio, SONGS[ui.song], audio.t0);
    }
  };
  // pause()/resume() are no-ops unless a song is in progress / paused (dog, songs and results screens have
  // nothing to pause), so the blur handler, the page button and the tab-hidden auto-pause never double-pause.
  // Every change reports to the page button through binding.sync() (DOM wiring only, no test harness: the
  // screen decision is covered in test/rainbow-beat.test.js).
  let binding = null;
  const pause = () => {
    if (ui.screen !== 'play') return;
    ui.screen = pausedScreen(ui.screen);
    audio?.ctx.suspend?.();
    binding?.sync();
  };
  const resume = () => {
    if (ui.screen !== 'paused') return;
    ui.screen = resumedScreen(ui.screen);
    audio?.ctx.resume?.();
    binding?.sync();
  };
  binding = bindPause({ container: root, isPaused: () => ui.screen === 'paused', pause, resume });
  const chooseDog = (i) => { ui.dog = i; saveDog(storage, DOGS[i]); ui.screen = 'songs'; };
  const finishPrimary = () => {
    if (ui.result.passed && ui.song < SONGS.length - 1) ui.song += 1;
    startSong();
  };
  // Burst of confetti from a lane's receptor; reduced motion gets none.
  const burst = (lane, n, colors) => {
    if (fx.reduced) return;
    for (let i = 0; i < n && fx.parts.length < MAX_PARTS; i++) {
      const a = (i / n) * Math.PI * 2 + lane;
      const v = 110 + (i % 3) * 45;
      fx.parts.push({ x: LANE_X0 + lane * LANE_W + LANE_W / 2, y: HIT_Y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 0.6, color: colors[i % colors.length] });
    }
  };
  // The press is judged at the moment it happened (audio clock), not at the last frame's time.
  const songTime = () => (audio && audio.ctx.state === 'running' ? audio.ctx.currentTime - audio.t0 : ui.time);
  const press = (lane, now) => {
    ui.hold[lane] = now;
    if (ui.time < 0) return;
    const out = pressLane(ui.run, lane, songTime());
    if (!out.judgement) return;
    ui.run = out.run;
    ui.popup = { kind: out.judgement, at: now };
    fx.laneAt[lane] = now;
    cue(audio, out.judgement, out.run.combo);
    burst(lane, out.judgement === 'perfect' ? 9 : 4, [LANE_COLORS[lane], '#ffd93d', '#ffffff']);
    const milestone = comboMilestone(out.run.combo);
    if (milestone) {
      fx.milestone = { n: milestone, at: now };
      if (!fx.reduced) fx.trauma = addTrauma(fx.trauma, 0.3);
      burst(lane, 28, RAINBOW);
      cue(audio, 'milestone');
      duck(audio, -4, 0.35);
    }
  };
  // Nothing is held between events (lanes are taps), so "no stuck input" means dropping the key-flash state.
  const release = () => { ui.hold = [-9, -9, -9, -9]; };
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  const confirm = () => {
    if (ui.screen === 'dog') chooseDog(ui.dog);
    else if (ui.screen === 'songs') startSong();
    else if (ui.screen === 'results') finishPrimary();
    else if (ui.screen === 'paused') resume();
  };

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    const lane = laneForKey(k);
    const handled = lane !== null || ['p', 'escape', 'enter', ' ', 'm'].includes(k);
    if (!handled) return;
    e.preventDefault();
    if (e.repeat && lane !== null) return;
    if (e.repeat) return;
    ensureAudio();
    const now = performance.now() / 1000;
    if (k === 'm') setMuted(!ui.muted);
    else if (k === 'p' || k === 'escape') {
      if (ui.screen === 'play') pause();
      else if (ui.screen === 'paused') resume();
      else if (k === 'escape' && ui.screen === 'songs') ui.screen = 'dog';
      else if (k === 'escape' && ui.screen === 'results') ui.screen = 'songs';
    } else if (k === 'enter' || k === ' ') confirm();
    else if (ui.screen === 'dog' && (k === 'arrowleft' || k === 'arrowright')) ui.dog = Math.max(0, Math.min(DOG_CARDS.length - 1, ui.dog + (k === 'arrowleft' ? -1 : 1)));
    else if (ui.screen === 'songs' && (k === 'arrowleft' || k === 'arrowright')) ui.song = Math.max(0, Math.min(SONGS.length - 1, ui.song + (k === 'arrowleft' ? -1 : 1)));
    else if (ui.screen === 'play' && lane !== null) press(lane, now);
  });
  window.addEventListener('blur', () => { release(); pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    const p = toCanvas(e);
    const now = performance.now() / 1000;
    if (inside(MUTE_BTN, p)) { setMuted(!ui.muted); return; }
    if (ui.screen === 'dog') {
      const i = DOG_CARDS.findIndex((c) => inside(c, p));
      if (i >= 0) chooseDog(i);
    } else if (ui.screen === 'songs') {
      const i = SONG_CARDS.findIndex((c) => inside(c, p));
      if (i >= 0) { ui.song = i; startSong(); } else if (inside(BACK_BTN, p)) ui.screen = 'dog';
    } else if (ui.screen === 'play') {
      const lane = laneAt(p.x, LANE_X0, LANE_W, LANES, LANE_SLACK);
      if (lane !== null) press(lane, now);
    } else if (ui.screen === 'paused') resume();
    else if (ui.screen === 'results') {
      if (inside(RESULT_BTNS[0], p)) ui.screen = 'songs';
      else if (inside(RESULT_BTNS[1], p)) finishPrimary();
    }
  });

  let last = performance.now();
  const frame = (nowMs) => {
    const dt = Math.min(0.1, (nowMs - last) / 1000);
    last = nowMs;
    const now = nowMs / 1000;
    if (ui.screen === 'play') {
      if (audio) { if (audio.ctx.state === 'running') ui.time = audio.ctx.currentTime - audio.t0; } else ui.time += dt;
      const prev = ui.run;
      ui.run = advance(prev, ui.time);
      if (ui.run !== prev) {
        for (const lane of missedLanes(prev, ui.run)) fx.missAt[lane] = now;
        ui.popup = { kind: 'miss', at: now };
        cue(audio, 'miss');
      }
      fx.trauma = decayTrauma(fx.trauma, dt, 1.8);
      for (const p of fx.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 520 * dt; p.life -= dt; }
      fx.parts = fx.parts.filter((p) => p.life > 0);
      if (isFinished(ui.run)) {
        if (ui.finishedAt === null) ui.finishedAt = ui.time;
        else if (ui.time - ui.finishedAt > RESULT_DELAY) {
          ui.result = summary(ui.run);
          ui.screen = 'results';
          stopSong();
        }
      }
    }
    clientW = canvas.clientWidth || W;
    layoutButtons();
    reserve = measureReserve(root, canvas); // two rect reads per frame: stays right on resize, rotation and fullscreen
    render(ctx, ui, strings, looks, now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
