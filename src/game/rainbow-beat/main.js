// Rainbow Beat: drawing, input and the Web Audio synthesizer. Rules live in logic.js.
// Strings come from data-strings on #game (strings.js, `game`). All art and music are original.
import { mix, circle, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { getStorage, loadLooks, loadDog, saveDog, DOGS } from '../look.js';
import { LANES, SONGS, createRun, pressLane, advance, isFinished, meter, summary, laneForKey, PASS_RATIO, pausedScreen, resumedScreen, dbToGain, comboMilestone, cueFor, beatPulse, missedLanes, touchSize, laneAt, submitRecords, recordFields, readMuted, writeMuted } from './logic.js';
import { createRecords } from '../records.js';
import { createEndGuard } from '../end-guard.js';
import { bindPause } from '../pause.js';
import { easeOutBack, easeOutCubic, addTrauma, decayTrauma, shakeOffset, reducedMotion } from '../feel.js';
import { createGameRuntime } from '../runtime.js';
import { createBaker, fitLabel, drawTitle, drawPickCard, drawPanel, drawButton, drawHint, drawMotes, roundRect, vertical, pseudo, DISPLAY_FONT } from '../art.js';
import { STAGES, NOTE_BOX, paintStage, paintSpeakers, paintBeam, paintCrowd, drawPaws, paintPodium, paintBoard, paintNote } from './stage.js';
import { createInputMode } from '../input-mode.js';

const W = 960;
const H = 540;
const LANE_X0 = 290;
const LANE_W = 90;
const HIT_Y = 450;
const SPEED = 280; // px per second of song time
const COUNTDOWN = 3;
const MAX_DT = 0.1;
const EFFECT_SECONDS = 1; // the longest judgement effect: they keep fading after a pause
const RESULT_DELAY = 0.8;
const LANE_COLORS = ['#ff5fa8', '#ffb03b', '#38c995', '#4aa8ff'];
const RAINBOW = ['#ff4d6d', '#ff9f43', '#ffd93d', '#4cd48b', '#4aa8ff', '#7b6cf6', '#c26cf0'];
// Judgement lettering: fill colours and rim. The word itself carries the meaning.
const JUDGE_LOOKS = {
  perfect: { top: '#fffbe0', bottom: '#ffc933', rim: '#b5177a' },
  good: { top: '#eafff4', bottom: '#5cf0ad', rim: '#0f6f4c' },
  miss: { top: '#ffffff', bottom: '#c3b8d8', rim: '#4a3a6a' },
};
const FLOOR_Y = 505; // where the podium and speakers stand

// Feedback state (game-feel): effects live here, never in the run, so the rules stay pure.
const fx = { reduced: false, trauma: 0, parts: [], laneAt: [-9, -9, -9, -9], missAt: [-9, -9, -9, -9], extraAt: [-9, -9, -9, -9], milestone: null };
let reserve = 0; // canvas units kept free at the top right: the page's pause and fullscreen buttons float over it
const MAX_PARTS = 80;
let clientW = W; // CSS width of the canvas, from the runtime: a 44 CSS px target is touchSize(W, clientW) units
let foot = 0; // canvas units the page's controls strip covers at the bottom
const baker = createBaker(); // stage, board and note gems at the current backing scale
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
  BACK_BTN.y = H - Math.max(12, foot + 4) - BACK_BTN.h;
  const h = Math.max(56, t);
  const y = Math.min(420, H - 34 - h);
  RESULT_BTNS.forEach((b) => { b.h = h; b.y = y; });
}

export function createUi(dog = 0) {
  return { screen: 'dog', dog, song: 0, run: null, time: 0, muted: false, hold: [-9, -9, -9, -9], popup: null, finishedAt: null, result: null, bests: {}, isNew: false };
}

const inside = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

// A dark glass plate, baked per size.
function plate(ctx, x, y, w, h, { r = 20, stroke = 'rgba(255,255,255,0.35)', top = 'rgba(44,26,82,0.94)', bottom = 'rgba(16,8,38,0.94)', line = 2 } = {}) {
  baker.draw(ctx, `plate:${w}:${h}:${r}:${stroke}:${top}:${line}`, x, y, w, h, (g) => drawPanel(g, 0, 0, w, h, { r, top, bottom, stroke, line, sheen: 'rgba(255,255,255,0.14)' }), 24);
}

function text(ctx, str, x, y, size, align = 'center', color = '#ffffff', maxWidth = W - 40) {
  fitLabel(ctx, str, x, y - size * 0.34, size, color, { align, maxWidth });
}

// The concert of one song. Beams sway and breathe with the beat (never more than about twice a second)
// and stay dim behind the lane board; under reduced motion they stand still.
function background(ctx, index, time, pulse) {
  const p = STAGES[index];
  baker.draw(ctx, `stage:${index}`, 0, 0, W, H, (g) => paintStage(g, W, H, index));
  const t = fx.reduced ? 0 : time;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  [[70, 0.35], [300, -0.2], [660, 0.2], [890, -0.35]].forEach(([x, lean], i) => {
    ctx.save();
    ctx.translate(x, 30);
    ctx.rotate(lean + Math.sin(t * 0.5 + i * 1.7) * 0.12);
    ctx.globalAlpha = 0.15 + (fx.reduced ? 0 : pulse * 0.08);
    baker.draw(ctx, `beam:${index}:${i % 3}`, -70, 0, 140, 520, (g) => paintBeam(g, p.beams[i % 3]));
    ctx.restore();
  });
  ctx.restore();
  drawMotes(ctx, time, { h: 390, count: 18, color: p.neon, size: 1.6, speed: 12, reduced: fx.reduced });
}

function crowd(ctx, index, x0, x1, sway, seed, drop = 0) {
  const p = STAGES[index];
  drawPaws(ctx, x0, x1, 500 + drop, p, fx.reduced ? 0 : sway, seed);
  baker.draw(ctx, `crowd:${index}:${x0}`, x0, 470 + drop, x1 - x0, 70, (g) => paintCrowd(g, 0, x1 - x0, 28, p, seed), 30);
}

// The dog on its lit podium, paws resting on the top whatever its size.
function dancer(ctx, index, kind, cx, cy, r, time, bounce, look) {
  const top = cy + r * characters.get(kind).scale * 1.08;
  const rx = Math.min(104, 40 + r * characters.get(kind).scale * 0.6);
  baker.draw(ctx, `podium:${index}:${kind}:${cx}:${Math.round(top)}`, cx - 130, top - 30, 260, 110, (g) => paintPodium(g, 130, 30, rx, STAGES[index], Math.max(46, FLOOR_Y - top + 30)), 10);
  baker.draw(ctx, 'halo', cx - 130, cy - 130, 260, 260, (g) => glow(g, 130, 130, 130, '255,225,250', 0.55));
  characters.draw(ctx, kind, cx, cy - bounce, r, time, look);
}

const dogKind = (ui) => DOGS[ui.dog];

function drawTitleBar(ctx, strings, heading, hint) {
  const half = Math.max(reserve, MUTE_BTN.x + MUTE_BTN.w + 12);
  drawTitle(ctx, strings.title, W / 2, 40, 42, { maxWidth: W - half * 2, bottom: '#ffc4ec', rim: '#c5167a' });
  fitLabel(ctx, heading, W / 2, 81, 22, '#ffffff', { maxWidth: W - 200, weight: 800, font: DISPLAY_FONT, outline: 'rgba(20,5,45,0.85)', outlineWidth: 5 });
  if (hint) drawHint(ctx, hint, W / 2, 111, { size: 14 });
}

function drawDogPick(ctx, ui, strings, looks, time) {
  background(ctx, ui.song, time, 0);
  drawTitleBar(ctx, strings, strings.pickDog, strings.pickHint);
  crowd(ctx, ui.song, -10, W + 10, time * 1.2, 3); // behind the cards: their names stay clear
  DOG_CARDS.forEach((card, i) => {
    const c = characters.get(card.id);
    drawPickCard(ctx, baker, card, { id: card.id, name: c.name[lang], description: c.description[lang], on: i === ui.dog, time, look: looks[card.id], reduced: fx.reduced });
  });
}

// A record sleeve showing the song's own night.
function paintSleeve(g, w, h, i, on) {
  const p = STAGES[i];
  drawPanel(g, 0, 0, w, h, { r: 22, top: '#2e1b56', bottom: '#140a30', stroke: on ? '#ffd23f' : mix(p.neon, 0, 0.6), line: on ? 5 : 2, sheen: 'rgba(255,255,255,0.18)' });
  g.save();
  roundRect(g, 14, 14, w - 28, 66, 12);
  g.clip();
  g.fillStyle = vertical(g, 14, 80, [[0, p.sky[0]], [1, p.sky[2]]]);
  g.fillRect(14, 14, w - 28, 66);
  for (let k = 0; k < 16; k += 1) {
    const bh = 10 + pseudo(k + i * 20) * (14 + i * 14);
    g.fillStyle = p.near;
    g.fillRect(14 + k * 15, 80 - bh, 13, bh);
    g.fillStyle = k % 3 ? p.neon : p.alt;
    g.fillRect(14 + k * 15, 80 - bh, 13, 3);
  }
  for (const [x, rgb] of [[50, p.beams[0]], [w - 60, p.beams[1]]]) glow(g, x, 20, 44, rgb, 0.8);
  g.restore();
}

function drawSongs(ctx, ui, strings, looks, time) {
  background(ctx, ui.song, time, 0);
  drawTitleBar(ctx, strings, strings.songsTitle, strings.songsHint);
  crowd(ctx, ui.song, -10, W + 10, time * 1.2, 7);
  SONG_CARDS.forEach((card, i) => {
    const on = i === ui.song;
    const song = SONGS[i];
    const p = STAGES[i];
    const y = card.y - (on ? 6 : 0);
    baker.draw(ctx, `sleeve:${i}:${on}`, card.x, y, card.w, card.h, (g) => paintSleeve(g, card.w, card.h, i, on), 24);
    const cx = card.x + card.w / 2;
    text(ctx, strings.songNames[i], cx, y + 106, 25, 'center', '#ffffff', card.w - 24);
    text(ctx, strings.songLevels[i], cx, y + 133, 21, 'center', p.neon, card.w - 24);
    text(ctx, `${song.notes.length} ${strings.notes} · ${song.bpm} BPM`, cx, y + 159, 18, 'center', '#d9cdf5', card.w - 24);
    const best = ui.bests[song.id];
    text(ctx, best ? `${strings.best}: ${best.score}` : `${strings.best}: —`, cx, y + 185, 18, 'center', best ? '#ffd23f' : '#d9cdf5', card.w - 24);
    for (let k = 0; k < 3; k++) heart(ctx, cx + (k - 1) * 34, y + 210, 11, best && k < best.stars ? '#ff5fa8' : 'rgba(255,255,255,0.22)'); // best stars
    if (on) { // a pointer as well as the gold frame
      ctx.beginPath();
      ctx.moveTo(cx - 13, y - 14);
      ctx.lineTo(cx + 13, y - 14);
      ctx.lineTo(cx, y + 3);
      ctx.closePath();
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
    }
  });
  const kind = dogKind(ui);
  dancer(ctx, ui.song, kind, 480, 462, dogRadius(kind, SONG_CELL), fx.reduced ? 0 : time, 0, looks[kind]);
  plate(ctx, BACK_BTN.x, BACK_BTN.y, BACK_BTN.w, BACK_BTN.h, { r: 19, stroke: '#ff6fc4' });
  text(ctx, strings.backToPick, BACK_BTN.x + BACK_BTN.w / 2, BACK_BTN.y + BACK_BTN.h / 2 + 7, 20, 'center', '#ffffff', BACK_BTN.w - 16);
}

// Lane board, receptors and key letters never change: one sprite per song and set of key labels.
function board(ctx, ui, strings) {
  baker.draw(ctx, `board:${ui.song}:${strings.laneKeys.join('')}`, LANE_X0 - 40, 0, LANES * LANE_W + 80, H, (g) => {
    paintBoard(g, { x0: 40, laneW: LANE_W, lanes: LANES, hitY: HIT_Y, h: H, colors: LANE_COLORS, keys: strings.laneKeys, p: STAGES[ui.song] });
  });
}

function note(ctx, lane, key, x, y) {
  baker.draw(ctx, `note:${lane}:${key}`, x - NOTE_BOX.x, y - NOTE_BOX.y, NOTE_BOX.w, NOTE_BOX.h, (g) => paintNote(g, lane, LANE_COLORS[lane], key));
}

// A pop that settles with a little overshoot (easeOutBack); reduced motion keeps the size still.
const pop = (age, span) => (fx.reduced ? 1 : 0.5 + 0.5 * easeOutBack(age / span));

// Light thrown up a lane, and a soft flash, as cached sprites.
function lightUp(ctx, lane, x, alpha) {
  ctx.globalAlpha = alpha;
  baker.draw(ctx, `lane-flare:${lane}`, x + 4, 190, LANE_W - 8, HIT_Y - 190, (g) => {
    g.fillStyle = vertical(g, 0, HIT_Y - 190, [[0, 'rgba(255,255,255,0)'], [1, LANE_COLORS[lane]]]);
    g.fillRect(0, 0, LANE_W - 8, HIT_Y - 190);
  });
  ctx.globalAlpha = 1;
}

function flash(ctx, cx, alpha) {
  ctx.globalAlpha = alpha;
  baker.draw(ctx, 'flash', cx - 80, HIT_Y - 80, 160, 160, (g) => glow(g, 80, 80, 80, '255,255,255', 1));
  ctx.globalAlpha = 1;
}

function drawLanes(ctx, ui, strings, now, pulse) {
  const mid = LANE_X0 + (LANES * LANE_W) / 2;
  const bpm = SONGS[ui.song].bpm;
  board(ctx, ui, strings);
  if (!fx.reduced && ui.time >= 0) { // faint beat lines travelling with the music
    const spacing = (60 / bpm) * SPEED;
    ctx.fillStyle = 'rgba(255,255,255,0.11)';
    for (let y = HIT_Y - spacing + ((ui.time * SPEED) % spacing); y > 14; y -= spacing) ctx.fillRect(LANE_X0, y, LANES * LANE_W, 2);
  }
  for (let l = 0; l < LANES; l++) {
    const x = LANE_X0 + l * LANE_W;
    const cx = x + LANE_W / 2;
    const hit = (now - fx.laneAt[l]) / 0.25;
    const miss = (now - fx.missAt[l]) / 0.3;
    const extra = (now - fx.extraAt[l]) / 0.35;
    if (extra >= 0 && extra < 1) { // a soft cue for a press with nothing to hit: a pale lane glow, steady under reduced motion
      ctx.globalAlpha = (fx.reduced ? 0.12 : 0.22) * (1 - extra);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 4, HIT_Y - 120, LANE_W - 8, 160);
      ctx.globalAlpha = 1;
    }
    if (!fx.reduced && hit >= 0 && hit < 1) lightUp(ctx, l, x, 0.6 * (1 - hit));
    if (!fx.reduced && miss >= 0 && miss < 1) { ctx.globalAlpha = 0.3 * (1 - miss); ctx.fillStyle = '#6b5b7b'; ctx.fillRect(x + 4, 14, LANE_W - 8, H - 28); ctx.globalAlpha = 1; }
    const age = now - ui.hold[l];
    if (age >= 0 && age < 0.3) {
      flash(ctx, cx, (fx.reduced ? 0.25 : 0.7) * (1 - age / 0.3));
      circle(ctx, cx, HIT_Y, 24, LANE_COLORS[l]);
    }
    if (pulse > 0.01) { // the receptor ring breathes with the beat; reduced motion only softens its colour
      ctx.beginPath();
      ctx.arc(cx, HIT_Y, fx.reduced ? 37 : 35 + 6 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${(fx.reduced ? 0.3 : 0.8) * pulse})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (!fx.reduced && hit >= 0 && hit < 1) {
      ctx.beginPath();
      ctx.arc(cx, HIT_Y, 34 + easeOutCubic(hit) * 26, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${1 - hit})`;
      ctx.lineWidth = 4 * (1 - hit) + 1;
      ctx.stroke();
    }
  }
  for (const p of fx.parts) { ctx.globalAlpha = Math.max(0, p.life / 0.6); sparkle(ctx, p.x, p.y, 7, p.color); }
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
    drawTitle(ctx, strings[p.kind], 0, 0, p.kind === 'perfect' ? 46 : 38, { ...JUDGE_LOOKS[p.kind], maxWidth: LANES * LANE_W - 20 });
    if (p.kind === 'perfect') { sparkle(ctx, 118, -16, 13, '#ffd93d'); sparkle(ctx, -116, 12, 9, '#ffffff'); }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  const m = fx.milestone;
  if (m && now - m.at < 1) {
    const age = now - m.at;
    ctx.save();
    ctx.translate(mid, HIT_Y - 180);
    ctx.scale(pop(age, 0.25), pop(age, 0.25));
    ctx.globalAlpha = Math.min(1, 2.5 * (1 - age));
    drawTitle(ctx, `${strings.combo} ${m.n}`, 0, 0, 54, { bottom: RAINBOW[m.n / 10 % RAINBOW.length], rim: '#5a1a8e', maxWidth: LANES * LANE_W - 10 });
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  // notes go last: lettering must never hide the next note
  if (ui.run) {
    for (const n of ui.run.notes) {
      if (n.result !== null) continue;
      const y = HIT_Y - (n.time - ui.time) * SPEED;
      if (y < -40 || y > H + 40) continue;
      note(ctx, n.lane, strings.laneKeys[n.lane], LANE_X0 + n.lane * LANE_W + LANE_W / 2, y);
    }
  }
}

function drawSidePanel(ctx, ui, strings) {
  const x = 700;
  const neon = STAGES[ui.song].neon;
  plate(ctx, x, 64, 240, 396, { r: 26, stroke: neon });
  text(ctx, strings.songNames[ui.song], x + 120, 96, 20, 'center', neon, 210);
  text(ctx, strings.score, x + 120, 124, 15, 'center', '#d9cdf5', 210);
  fitLabel(ctx, String(ui.run.score), x + 120, 150, 40, '#ffffff', { maxWidth: 210, weight: 900, font: DISPLAY_FONT });
  text(ctx, `${strings.combo} ${ui.run.combo}`, x + 120, 198, 23, 'center', '#ffd23f', 210);
  // rainbow meter
  const mx = x + 98;
  const my = 214;
  const mh = 200;
  const mw = 44;
  plate(ctx, mx, my, mw, mh, { r: 18, top: '#0a0620', bottom: '#181038' });
  const fill = meter(ui.run) * mh;
  if (fill > 0) {
    ctx.save();
    roundRect(ctx, mx + 4, my + 4, mw - 8, mh - 8, 14);
    ctx.clip();
    RAINBOW.forEach((c, i) => {
      const top = my + mh - ((i + 1) * mh) / RAINBOW.length;
      const y = Math.max(top, my + mh - fill);
      const h = top + mh / RAINBOW.length + 1 - y;
      if (h > 0) { ctx.fillStyle = c; ctx.fillRect(mx, y, mw, h); }
    });
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fillRect(mx + 9, my + mh - fill, 6, fill);
    ctx.restore();
  }
  const ty = my + mh * (1 - PASS_RATIO);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mx - 8, ty - 1.5, mw + 16, 3);
  text(ctx, '70%', mx + mw + 14, ty + 6, 16, 'left', '#ffffff', 60);
  text(ctx, strings.meter, mx + mw / 2, my + mh + 24, 15, 'center', '#d9cdf5', 110);
}

function drawMuteButton(ctx, ui, strings) {
  const { x, y, w, h } = MUTE_BTN;
  plate(ctx, x, y, w, h, { r: 19 });
  text(ctx, ui.muted ? strings.soundOff : strings.soundOn, x + w / 2, y + h / 2 + 6, 16, 'center', '#ffffff', w - 16);
}

function drawPlay(ctx, ui, strings, looks, now) {
  const bpm = SONGS[ui.song].bpm;
  const pulse = ui.screen === 'play' ? beatPulse(ui.time, bpm) : 0;
  const beat = Math.max(0, ui.time) * (bpm / 60);
  background(ctx, ui.song, now, pulse);
  baker.draw(ctx, `speakers:${ui.song}`, 0, 0, W, H, (g) => paintSpeakers(g, STAGES[ui.song], [[-14, FLOOR_Y, 62], [234, FLOOR_Y, 40], [670, FLOOR_Y, 40], [912, FLOOR_Y, 62]]));
  const kind = dogKind(ui);
  const bounce = ui.screen === 'paused' || fx.reduced ? 0 : Math.abs(Math.sin(Math.PI * beat)) * 16;
  const r = dogRadius(kind, DANCER_CELL);
  dancer(ctx, ui.song, kind, 140, 360, r, fx.reduced ? 0 : now * (ui.screen === 'paused' ? 0.2 : 1.4 + bpm / 120), bounce, looks[kind]);
  for (let i = 0; i < ui.run.combo && i < 3; i++) heart(ctx, 90 + i * 50, 360 - r * characters.get(kind).scale * 1.25 - 20 - bounce * 0.5, 14, '#ff5fa8');
  crowd(ctx, ui.song, -10, 270, beat, 11, 14);
  crowd(ctx, ui.song, 690, W + 10, beat, 23, 14);
  ctx.save();
  const shake = fx.reduced ? { x: 0, y: 0 } : shakeOffset(fx.trauma, now, 7);
  ctx.translate(shake.x, shake.y);
  drawLanes(ctx, ui, strings, now, pulse);
  ctx.restore();
  drawSidePanel(ctx, ui, strings);
  const mid = LANE_X0 + (LANES * LANE_W) / 2;
  if (ui.time < 0 && ui.screen === 'play') {
    drawTitle(ctx, String(Math.ceil(-ui.time)), mid, 220, 130, { bottom: '#ffc4ec' });
  } else if (ui.time >= 0 && ui.time < 0.7 && ui.screen === 'play') {
    drawTitle(ctx, strings.go, mid, 220, 90, { bottom: '#ffd23f', maxWidth: LANES * LANE_W });
  }
}

function drawResults(ctx, ui, strings, looks, now) {
  const r = ui.result;
  const bottom = RESULT_BTNS[0].y + RESULT_BTNS[0].h;
  background(ctx, ui.song, now, 0);
  baker.draw(ctx, `speakers-end:${ui.song}`, 0, 0, W, H, (g) => paintSpeakers(g, STAGES[ui.song], [[772, FLOOR_Y, 70], [868, FLOOR_Y, 80]]));
  crowd(ctx, ui.song, -10, W + 10, r.passed ? now * 2 : 0, 31);
  plate(ctx, 200, 30, 560, Math.max(474, bottom + 30 - 30), { r: 34, stroke: r.passed ? '#ffd23f' : 'rgba(255,255,255,0.4)', line: 3 });
  text(ctx, strings.songNames[ui.song], W / 2, 76, 24, 'center', STAGES[ui.song].neon, 500);
  drawTitle(ctx, r.passed ? strings.passed : strings.failed, W / 2, 122, r.passed ? 42 : 27, { maxWidth: 520, bottom: r.passed ? '#ffd23f' : '#ffc4ec' });
  for (let i = 0; i < 3; i++) { // earned hearts are filled and bigger, the others only outlined shadows
    const earned = i < r.stars;
    if (earned) flashAt(ctx, W / 2 + (i - 1) * 60, 188);
    heart(ctx, W / 2 + (i - 1) * 60, 190, earned ? 25 : 18, earned ? '#ff5fa8' : 'rgba(255,255,255,0.18)');
  }
  text(ctx, `${strings.score}: ${r.score}`, W / 2, 250, 32, 'center', '#ffd23f', 500);
  text(ctx, `${strings.hits}: ${r.hits}/${r.total} (${Math.round(r.ratio * 100)}%)`, W / 2, 292, 23, 'center', '#ffffff', 500);
  text(ctx, `${strings.bestCombo}: ${r.maxCombo} · ${strings.extra}: ${r.extra}`, W / 2, 328, 23, 'center', '#ffffff', 500);
  text(ctx, `${strings.perfect} ${ui.run.perfect} · ${strings.good} ${ui.run.good} · ${strings.miss} ${ui.run.miss}`, W / 2, 362, 19, 'center', '#d9cdf5', 520);
  const top = ui.bests[SONGS[ui.song].id];
  if (top) text(ctx, ui.isNew ? `${strings.newRecord} ${top.score} · ${top.stars}/3` : `${strings.best}: ${top.score} · ${top.stars}/3`, W / 2, 394, 20, 'center', ui.isNew ? '#ffd23f' : '#d9cdf5', 500);
  const primary = r.passed && ui.song < SONGS.length - 1 ? strings.next : strings.retry;
  [strings.back, primary].forEach((label, i) => {
    const b = RESULT_BTNS[i];
    drawButton(ctx, b.x, b.y, b.w, b.h, label, { color: i === 1 ? '#e0218a' : '#5a2f9e', size: 22 });
  });
  if (bottom + 16 <= 500) text(ctx, strings.resultsHint, W / 2, bottom + 18, 14, 'center', '#d9cdf5', 500);
  const kind = dogKind(ui);
  dancer(ctx, ui.song, kind, 100, 360, dogRadius(kind, RESULT_CELL), fx.reduced ? 0 : now, r.passed && !fx.reduced ? Math.abs(Math.sin(now * 4)) * 18 : 0, looks[kind]);
}

function flashAt(ctx, x, y) {
  baker.draw(ctx, 'star-glow', x - 40, y - 40, 80, 80, (g) => glow(g, 40, 40, 40, '255,200,120', 0.7));
}

export function render(ctx, ui, strings, looks, now) {
  if (ui.screen === 'dog') drawDogPick(ctx, ui, strings, looks, now);
  else if (ui.screen === 'songs') drawSongs(ctx, ui, strings, looks, now);
  else if (ui.screen === 'results') drawResults(ctx, ui, strings, looks, now);
  else drawPlay(ctx, ui, strings, looks, now);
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
  const records = createRecords(storage, 'rainbow-beat');
  const guard = createEndGuard(); // the press that ended the song must not skip the result
  const refreshBests = () => {
    for (const song of SONGS) {
      const f = recordFields(song.id);
      const score = records.best(f.score);
      ui.bests[song.id] = score === null ? null : { score, stars: records.best(f.stars) ?? 0 };
    }
  };
  refreshBests();
  ui.muted = readMuted(storage);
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
    writeMuted(storage, m);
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
    fx.extraAt.fill(-9);
    ui.isNew = false;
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
  binding = bindPause({ container: root, isPaused: () => ui.screen === 'paused', pause, resume, restart: () => startSong(), menu: () => { stopSong(); audio?.ctx.resume?.(); ui.screen = 'songs'; } });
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
    if (out.extra) { ui.run = out.run; fx.extraAt[lane] = now; return; }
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
    else if (ui.screen === 'results') { if (guard.ready()) finishPrimary(); }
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
      else if (k === 'escape' && ui.screen === 'results' && guard.ready()) ui.screen = 'songs';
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
      if (!guard.ready()) return;
      if (inside(RESULT_BTNS[0], p)) ui.screen = 'songs';
      else if (inside(RESULT_BTNS[1], p)) finishPrimary();
    }
  });

  let pausedFor = 0; // seconds on the pause screen
  const update = (dt, nowMs) => {
    pausedFor = ui.screen === 'paused' ? pausedFor + dt : 0;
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
          ui.isNew = submitRecords(records, SONGS[ui.song].id, ui.result).isNew;
          refreshBests();
          ui.screen = 'results';
          stopSong();
        }
      }
    }
    guard.update(ui.screen === 'results', dt);
  };
  const draw = (nowMs, view) => {
    clientW = view.clientWidth || W;
    baker.setScale(view.scale);
    fx.reduced = reducedMotion();
    foot = view.reserveBottom;
    layoutButtons();
    reserve = view.reserveRight;
    render(ctx, ui, strings, looks, nowMs / 1000);
  };
  const idle = () => ui.screen === 'paused' && pausedFor >= EFFECT_SECONDS;
  createGameRuntime({ canvas, ctx, container: root, update, render: draw, idle, maxDt: MAX_DT }).start();
}

if (typeof document !== 'undefined') start();
