// Paw Valley: drawing and input. Rules live in logic.js; text comes from data-strings on #game.
import { circle, ellipse, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { getStorage, loadLooks, loadDog, saveDog } from '../look.js';
import {
  CREATURES, ITEMS, QUEST_IDS,
  createGame, update, talk, findPath, nearbyCreature, visibleItems,
  questsDone, litLanterns, seedsFound, canPause,
  newlyDone, helpHop, burstPoint, stepInteractBuffer, tapRadius, HELP_FX_TIME, promptPill, hitPrompt,
  soundEvents, tickTime, formatTime, submitRun,
} from './logic.js';
import { createSound } from '../sound.js';
import { createRecords } from '../records.js';
import { createEndGuard } from '../end-guard.js';
import { bindPause } from '../pause.js';
import { easeOutCubic, easeOutBack, reducedMotion } from '../feel.js';
import { createGameRuntime } from '../runtime.js';
import { createInputMode, hintFor } from '../input-mode.js';
import { createBaker, fitLabel, drawTitle, drawHint, drawPickCard, drawMotes, paintVignette, roundRect, DISPLAY_FONT } from '../art.js';
import { drawGround, scenery, drawWater, drawAtmosphere, drawGlow, paintParchment } from './map-art.js';

const W = 960;
const H = 540;
const MAX_DT = 0.05;
const INK = '#43214f';
const PINK = '#b0146c'; // dark enough for small text on parchment
const DONE = '#146238';
let reserve = 0; // canvas units at the top-right kept free for the page's pause and fullscreen buttons
let scale = 1; // backing pixels per canvas unit
const baker = createBaker();
const ALL_COLOURED = Object.fromEntries(QUEST_IDS.map((id) => [id, 1]));

const panel = (ctx, x, y, w, h, radius, fill, stroke, line = 2) => {
  roundRect(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = line;
    ctx.stroke();
  }
};

// Plain bold text; maxWidth shrinks the font until the line fits.
const text = (ctx, str, x, y, size, align = 'center', fill = INK, maxWidth = 0) => fitLabel(ctx, str, x, y, size, fill, { align, maxWidth });

function wrap(ctx, str, maxWidth, size) {
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  const lines = [];
  let line = '';
  for (const word of str.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const parchment = (ctx, x, y, w, h, opts) => baker.draw(ctx, `parchment:${Math.round(w)}x${Math.round(h)}`, x, y, w, h, (g) => paintParchment(g, w, h, opts), 20);

// ---- creatures: drawn by the character factory; ground ring, quest bubble and check mark are the game's own ----
function drawCreature(ctx, id, x, y, time, state, hop = 0, still = false) {
  const t = still ? 0 : time;
  ellipse(ctx, x + 3, y + 12, 17, 7, 'rgba(12,30,24,0.35)');
  ctx.strokeStyle = state === 'done' ? 'rgba(170,255,190,0.85)' : 'rgba(255,240,150,0.95)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(x, y + 11, 18, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  drawGlow(ctx, baker, x, y, 34, 0.55);
  characters.draw(ctx, id, x, y - hop, 20, time);
  if (state === 'done') {
    const by = y - hop + Math.sin(t * 2.4 + x) * 1.5;
    circle(ctx, x + 15, by - 24, 10, '#ffffff');
    circle(ctx, x + 15, by - 24, 8.5, '#1d7a44');
    text(ctx, '✓', x + 15, by - 23, 13, 'center', '#fff');
  } else if (state === 'idle') {
    const by = y - 29 + Math.sin(t * 4) * 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x - 5, by + 8);
    ctx.lineTo(x, by + 15);
    ctx.lineTo(x + 5, by + 8);
    ctx.fill();
    circle(ctx, x, by, 11.5, '#ffffff');
    circle(ctx, x, by, 9.5, PINK);
    text(ctx, '!', x, by + 1, 16, 'center', '#fff');
  }
}

function drawItem(ctx, it, time, lit) {
  const x = it.x;
  const y = it.y + (it.kind === 'lantern' ? 0 : Math.sin(time * 3 + x) * 2);
  ellipse(ctx, it.x + 2, it.y + 11, 9, 3.5, 'rgba(12,30,24,0.35)');
  if (it.kind !== 'lantern') drawGlow(ctx, baker, x, y, 30, 1);
  if (it.kind === 'spoon') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.7);
    panel(ctx, -2.5, -4, 5, 17, 2.5, '#c48a4e', '#5a3416', 1.5);
    ellipse(ctx, 0, -8, 7, 8.5, '#5a3416');
    ellipse(ctx, 0, -8, 5.5, 7, '#e0a862');
    ellipse(ctx, -1, -9, 2.5, 3.5, '#f6cd8e');
    ctx.restore();
  } else if (it.kind === 'book') {
    panel(ctx, x - 10, y - 12, 20, 24, 3, '#c22c6c', '#ffffff', 1.8);
    ctx.fillStyle = '#fff6dc';
    ctx.fillRect(x - 7, y - 10, 3, 20);
    ctx.fillRect(x - 1, y - 5, 8, 2);
    ctx.fillRect(x - 1, y, 8, 2);
  } else if (it.kind === 'lantern') {
    drawGlow(ctx, baker, x, y - 2, 62, lit ? 1 : 0);
    ctx.fillStyle = '#3d3550';
    ctx.fillRect(x - 1.5, y - 17, 3, 7);
    panel(ctx, x - 8, y - 10, 16, 19, 5, lit ? '#ffe46a' : '#4d5578', lit ? '#7a4a14' : '#dfe6ff', 1.8);
    ctx.fillStyle = lit ? '#fffbe0' : '#8a92b4';
    ctx.fillRect(x - 3, y - 6, 3, 11);
    ctx.fillStyle = '#3d3550';
    ctx.fillRect(x - 9, y - 11, 18, 3);
    ctx.fillRect(x - 9, y + 8, 18, 3);
    if (lit) sparkle(ctx, x + 10, y - 13, 4 + Math.sin(time * 5), '#fff7c0');
  } else if (it.kind === 'seed') {
    ellipse(ctx, x, y, 7, 9, '#4f2f16', 0.5);
    ellipse(ctx, x, y, 5.5, 7.5, '#c48a4a', 0.5);
    ellipse(ctx, x - 1.5, y - 2, 1.6, 2.8, 'rgba(255,255,255,0.75)', 0.5);
    ellipse(ctx, x + 6, y - 9, 5, 2.6, '#8fe060', -0.6);
    sparkle(ctx, x - 9, y - 8, 4, '#fff7c0');
  }
}

function drawItems(ctx, gs, time) {
  const done = (id) => gs.quests[id] === 'done';
  if (gs.quests.lumi !== 'idle') ITEMS.lanterns.forEach((p, i) => drawItem(ctx, { kind: 'lantern', ...p }, time, gs.got.lanterns[i] || done('lumi')));
  for (const it of visibleItems(gs)) if (it.kind !== 'lantern') drawItem(ctx, it, time, false);
}

// ---- HUD and panels ----
function hud(ctx, gs, strings) {
  const w = Math.min(480, Math.round(W - reserve) - 12); // the bar stops left of the page buttons and clear of the creatures' prompts
  parchment(ctx, 6, 3, w, 120, { r: 16, rim: 5 });
  text(ctx, `${strings.hudQuests} ${questsDone(gs)}/5`, 22, 25, 20, 'left', PINK, 128);
  const carried = gs.carrying ? strings.items[gs.carrying] : strings.nothing;
  text(ctx, `${strings.hudCarrying}: ${carried}`, 156, 25, 18, 'left', INK, w - 156 - 16);
  ctx.fillStyle = 'rgba(120,75,30,0.35)';
  ctx.fillRect(18, 40, w - 30, 2);
  const col = (w - 24) / 2;
  QUEST_IDS.forEach((id, i) => {
    const x = 18 + Math.floor(i / 3) * col;
    const y = 55 + (i % 3) * 23; // the last row stays clear of the rim
    const done = gs.quests[id] === 'done';
    const active = gs.quests[id] === 'active';
    if (active) panel(ctx, x - 3, y - 11, col - 6, 22, 11, 'rgba(255,196,70,0.4)', 'rgba(150,95,10,0.6)', 1.2);
    circle(ctx, x + 8, y, 7.5, done ? DONE : active ? '#a86400' : '#fffdf4');
    ctx.strokeStyle = done ? DONE : active ? '#a86400' : '#8a6a44';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (done) text(ctx, '✓', x + 8, y + 1, 11, 'center', '#fff');
    else if (active) circle(ctx, x + 8, y, 2.8, '#ffffff'); // a shape as well as the colour
    let label = strings.quests[id];
    if (id === 'lumi' && gs.quests.lumi === 'active') label += ` ${litLanterns(gs)}/3`;
    if (id === 'coco' && gs.quests.coco === 'active') label += ` ${seedsFound(gs)}/3`;
    text(ctx, label, x + 22, y + 1, 18, 'left', done ? DONE : INK, col - 32);
  });
}

function dialoguePanel(ctx, gs, strings, lang, touch, time) {
  const d = gs.dialogue;
  const y = H - 160;
  parchment(ctx, 40, y, W - 80, 134, { r: 22, rim: 7 });
  // the speaker's medallion
  circle(ctx, 108, y + 62, 48, '#8a5a30');
  circle(ctx, 108, y + 62, 43, '#bfe6ff');
  circle(ctx, 108, y + 84, 24, 'rgba(70,140,60,0.55)');
  characters.draw(ctx, d.who, 108, y + 68, 40, time);
  const who = characters.get(d.who);
  text(ctx, `${who.name[lang]} · ${who.description[lang]}`, 176, y + 29, 19, 'left', PINK, W - 250);
  const lines = wrap(ctx, strings.dialogue[d.lines[d.index]], W - 250, 21);
  lines.slice(0, 2).forEach((ln, i) => text(ctx, ln, 176, y + 60 + i * 27, 21, 'left', INK, W - 250));
  text(ctx, hintFor(strings, 'next', touch), W - 66, y + 114, 18, 'right', '#6d4a2a', 260);
}

function dim(ctx) {
  ctx.fillStyle = 'rgba(14,10,34,0.62)';
  ctx.fillRect(0, 0, W, H);
}

// The valley is saved: the dog with its five friends under the card.
function winCard(ctx, strings, kind, look, lang, touch, time, result) {
  dim(ctx);
  drawGlow(ctx, baker, W / 2, 250, 420, 0.8);
  parchment(ctx, W / 2 - 320, 60, 640, 420, { r: 30, rim: 11 });
  drawTitle(ctx, strings.winTitle, W / 2, 118, 38, { top: '#fff7c2', bottom: '#ffc94a', rim: '#b0146c', maxWidth: 570 });
  text(ctx, strings.winText.replace('{dog}', characters.get(kind).name[lang]), W / 2, 176, 22, 'center', INK, 580);
  ellipse(ctx, W / 2, 356, 270, 34, '#9ad46a');
  ellipse(ctx, W / 2, 362, 230, 24, '#7dbb46');
  QUEST_IDS.forEach((id, i) => characters.draw(ctx, id, W / 2 + [-232, -138, 94, 170, 242][i], 326, 36, time));
  characters.draw(ctx, kind, W / 2 - 24, 278 + Math.sin(time * 3) * 3, 46, time, look);
  if (result) {
    if (result.isNew) text(ctx, strings.newRecord, W / 2, 147, 22, 'center', PINK, 560);
    text(ctx, strings.winTime.replace('{time}', formatTime(result.seconds)), W / 2, 402, 22, 'center', INK, 580);
    text(ctx, strings.winBest.replace('{time}', formatTime(result.best)), W / 2, 426, 20, 'center', INK, 580);
  }
  text(ctx, hintFor(strings, 'again', touch), W / 2, 456, 19, 'center', PINK, 560);
  for (const [dx, y, s] of [[-280, 214, 10], [274, 222, 8], [-262, 392, 6]]) sparkle(ctx, W / 2 + dx, y, s + Math.sin(time * 4 + dx) * 2, '#e8a81c');
  heart(ctx, W / 2 + 278, 392, 16, '#e8468f');
}

// Pick-a-dog cards: one per player, laid out by pickLayout so the biggest dog fits.
const PLAYERS = characters.list({ role: 'player' });
const CARD_TEXT = 50; // card height below the character area (the name)
const PICK_AREA = { x: 24, y: 134, w: 912, h: 260, gap: 16 };
export const CARDS = pickLayout(PLAYERS, PICK_AREA).map((c) => ({ ...c, h: c.h + CARD_TEXT }));

// The select screen looks out over the whole valley in colour, at dusk.
function paintSelectBack(g) {
  drawGround(g, ALL_COLOURED, scale);
  for (const t of scenery(baker, ALL_COLOURED, 0, true).sort((a, b) => a.y - b.y)) t.draw(g);
  g.fillStyle = 'rgba(34,16,70,0.42)';
  g.fillRect(0, 0, W, H);
  paintVignette(g, W, H, '18,6,44', 0.66);
}

function drawSelect(ctx, strings, chosen, looks, time, lang, touch, reduced) {
  baker.draw(ctx, 'select', 0, 0, W, H, paintSelectBack);
  drawMotes(ctx, time, { count: 26, color: '#ffe9a0', reduced });
  const tx = W / 2 + 280 + 8 <= W - reserve ? W / 2 : (W - reserve) / 2; // moves left only when it would reach the buttons
  drawTitle(ctx, strings.title, tx, 54, 52, { bottom: '#d9ffb0', rim: '#2f8a45', maxWidth: 540 });
  drawHint(ctx, strings.pickTitle, tx, 106, { size: 19, maxWidth: 520 });
  CARDS.forEach((card, i) => {
    const def = characters.get(card.id);
    drawPickCard(ctx, baker, { x: card.x, y: card.y, w: card.w, h: card.h }, { id: card.id, name: def.name[lang], description: def.description[lang], on: i === chosen, time, look: looks[card.id], reduced });
  });
  drawHint(ctx, hintFor(strings, 'pickHint', touch), W / 2, 488, { size: 19 });
}

// "Press E" pill above the creature in reach; pops in with a little overshoot unless motion is reduced.
function drawPrompt(ctx, id, label, age, reduced) {
  const r = promptPill(id); // the same rectangle the tap test uses
  const k = reduced ? 1 : Math.max(0.01, easeOutBack(age / 0.2));
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.scale(k, k);
  panel(ctx, -r.w / 2, -r.h / 2, r.w, r.h, 15, '#fff8e6', '#8a5a30', 3);
  text(ctx, label, 0, 1, 18, 'center', INK, r.w - 16);
  ctx.restore();
}

// Glow, ring and sparkles around a creature that was just helped. Nothing under reduced motion.
function drawCelebration(ctx, { id, age }) {
  const c = CREATURES[id];
  const t = age / HELP_FX_TIME;
  if (t >= 1) return;
  const e = easeOutCubic(t);
  glow(ctx, c.x, c.y - 8, 30 + 90 * e, '255,240,170', 0.5 * (1 - t));
  ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - t)})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c.x, c.y - 8, 20 + 110 * e, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 10; i++) {
    const p = burstPoint(i, 10, age, HELP_FX_TIME, 56);
    sparkle(ctx, c.x + p.x, c.y - 10 + p.y, 2 + 5 * (1 - t), `rgba(255,247,192,${p.alpha})`);
  }
}

// view: { screen: 'select'|'play', chosen, kind, gs, fades, paused, flash, looks, path, moving, moveAmt, stepPhase, result ({ seconds, best, isNew } of a won run),
//         touch (true: show touch wording), nearAge, cele: [{ id, age }], puffs: [{ x, y, age }], reduced }
export function render(ctx, view, strings, time) {
  const lang = view.lang ?? 'es';
  const reduced = view.reduced === true;
  if (Number.isFinite(view.reserve)) reserve = view.reserve; // the page buttons' strip, set by the runtime or a test
  if (view.screen === 'select') { drawSelect(ctx, strings, view.chosen, view.looks, time, lang, view.touch, reduced); return; }
  const { gs, fades } = view;
  drawGround(ctx, fades, scale);
  drawWater(ctx, fades, time, reduced);
  for (const p of view.puffs ?? []) circle(ctx, p.x, p.y - p.age * 14, 3 + p.age * 8, `rgba(255,244,214,${0.6 * (1 - p.age / 0.4)})`);
  drawItems(ctx, gs, reduced ? 0 : time); // no bobbing under reduced motion
  const near = gs.dialogue ? null : nearbyCreature(gs);
  // Scenery, creatures and the dog are depth-sorted by their feet.
  const things = scenery(baker, fades, time, reduced);
  for (const id of QUEST_IDS) {
    const c = CREATURES[id];
    things.push({ y: c.y + 12, draw: () => {
      const cele = view.cele?.find((e) => e.id === id);
      drawCreature(ctx, id, c.x, c.y, time, gs.quests[id], cele && !reduced ? helpHop(cele.age) : 0, reduced);
    } });
  }
  things.push({ y: gs.dog.y + 14, draw: () => {
    const moving = Math.abs(Math.sin(view.stepPhase ?? 0)) * 2.2 * (view.moveAmt ?? 0); // walk bob, eased in and out
    // Drawn at 20 x scale (the factory applies the scale), consistent with the hitbox radius 9 x scale.
    const size = characters.get(view.kind).scale;
    ellipse(ctx, gs.dog.x + 3, gs.dog.y + 11 * size, 15 * size, 6 * size, 'rgba(12,30,24,0.38)');
    drawGlow(ctx, baker, gs.dog.x, gs.dog.y - 8 * size, 36 * size, 0.5);
    // a pale ring at the paws: the black pup must not sink into the shade
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(gs.dog.x, gs.dog.y + 11 * size, 15 * size, 6.5 * size, 0, 0, Math.PI * 2);
    ctx.stroke();
    characters.draw(ctx, view.kind, gs.dog.x, gs.dog.y - (10 + moving) * size, 20, time, view.looks[view.kind]);
  } });
  things.sort((a, b) => a.y - b.y).forEach((t) => t.draw(ctx));
  drawAtmosphere(ctx, baker, fades, time, reduced);
  if (!reduced) view.cele?.forEach((e) => drawCelebration(ctx, e));
  if (near) drawPrompt(ctx, near, hintFor(strings, 'talk', view.touch), view.nearAge ?? 1, reduced);
  if (view.path?.length) {
    const end = view.path[view.path.length - 1];
    circle(ctx, end.x, end.y, 6 + (reduced ? 0 : Math.sin(time * 6) * 1.5), 'rgba(255,255,255,0.85)');
    circle(ctx, end.x, end.y, 3.5, PINK);
  }
  hud(ctx, gs, strings);
  if (view.flash) {
    parchment(ctx, W / 2 - 190, 128, 380, 38, { r: 14, rim: 4 });
    text(ctx, strings.notices[view.flash.key] ?? '', W / 2, 148, 18, 'center', PINK, 350);
  }
  if (gs.dialogue) dialoguePanel(ctx, gs, strings, lang, view.touch, time);
  if (gs.status === 'won') winCard(ctx, strings, view.kind, view.looks[view.kind], lang, view.touch, reduced ? 0 : time, view.result);
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const lang = document.documentElement.lang === 'en' ? 'en' : 'es';
  const looks = loadLooks(storage);
  const sound = createSound({ storage });
  const records = createRecords(storage, 'paw-valley');
  const guard = createEndGuard(); // the press that wins never skips the win card
  const view = {
    screen: 'select',
    chosen: Math.max(0, CARDS.findIndex((c) => c.id === loadDog(storage))),
    lang,
    kind: loadDog(storage),
    gs: createGame(),
    fades: Object.fromEntries(QUEST_IDS.map((id) => [id, 0])),
    paused: false,
    flash: null,
    looks,
    path: [],
    moving: false,
    moveAmt: 0, // 0..1, eases the walk bob in and out
    stepPhase: 0,
    nearAge: 0,
    cele: [], // creatures just helped: { id, age }
    puffs: [], // footstep dust: { x, y, age }
    result: null, // { seconds, best, isNew } of the run just won
    reduced: reducedMotion(),
  };
  window.matchMedia?.('(prefers-reduced-motion: reduce)')?.addEventListener?.('change', () => { view.reduced = reducedMotion(); });
  const mode = createInputMode(document);
  const keys = new Set();
  let flashTime = 0;
  let lastSeq = 0;
  let pressed = false; // E / Enter waiting for the next frame
  let buffer = 0; // seconds a too-early press is still remembered
  let nearId = null;
  let seenQuests = { ...view.gs.quests };

  // Page pause button: drives view.paused, only while a run is in progress (canPause); on the dog select
  // screen and the won screen pause() is a no-op and isPaused() is false.
  // DOM wiring only, no test harness: the pause decision itself is covered in test/paw-valley.test.js.
  const binding = bindPause({
    container: root,
    isPaused: () => view.paused && canPause(view.screen, view.gs),
    pause: () => { if (canPause(view.screen, view.gs)) { view.paused = true; binding.sync(); } },
    resume: () => { view.paused = false; binding.sync(); },
    restart: () => begin(view.chosen),
    menu: () => { view.paused = false; view.path = []; view.screen = 'select'; },
    sound,
  });

  const begin = (i) => {
    view.chosen = i;
    view.kind = CARDS[i].id;
    saveDog(storage, view.kind);
    view.gs = createGame(characters.get(view.kind).scale);
    view.fades = Object.fromEntries(QUEST_IDS.map((id) => [id, 0]));
    view.path = [];
    view.paused = false;
    lastSeq = 0;
    view.cele = [];
    view.puffs = [];
    view.result = null;
    seenQuests = { ...view.gs.quests };
    view.screen = 'play';
    binding.sync();
  };
  // Sounds follow what the rules report; a won run is saved once and starts the end guard at once.
  const settle = (prev) => {
    if (view.gs.status === 'won' && prev.status !== 'won') {
      view.result = submitRun(records, view.gs);
      guard.update(true, 0);
    }
    for (const e of soundEvents(prev, view.gs)) sound.play(e.name === 'win' && view.result?.isNew ? 'record' : e.name, { streak: e.streak }); // one sound ends the run
  };
  const interact = () => {
    view.path = [];
    const prev = view.gs;
    view.gs = talk(prev);
    settle(prev);
  };
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };
  const MOVE_KEYS = ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'];

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    const handled = [...MOVE_KEYS, 'e', 'enter', 'p', 'escape'];
    if (!handled.includes(k)) return;
    e.preventDefault();
    if (view.screen === 'select') {
      if (e.repeat) return;
      if (k === 'arrowleft' || k === 'a') view.chosen = Math.max(0, view.chosen - 1);
      else if (k === 'arrowright' || k === 'd') view.chosen = Math.min(CARDS.length - 1, view.chosen + 1);
      else if (k === 'enter' || k === 'e') { sound.play('pick'); begin(view.chosen); }
      return;
    }
    if (view.gs.status === 'won') { if (!e.repeat && k === 'enter' && guard.ready()) begin(view.chosen); return; }
    if (k === 'p' || k === 'escape') { if (!e.repeat) { view.paused = !view.paused; binding.sync(); } return; }
    if (view.paused) return;
    if (k === 'e' || k === 'enter') { if (!e.repeat) pressed = true; return; }
    keys.add(k);
    view.path = [];
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  // No stuck key or stale press when the window loses focus; a hidden tab also pauses a run in progress.
  const releaseInput = () => { keys.clear(); pressed = false; buffer = 0; };
  window.addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', () => {
    releaseInput();
    if (document.hidden && canPause(view.screen, view.gs)) { view.paused = true; binding.sync(); }
  });

  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    if (view.screen === 'select') {
      const i = CARDS.findIndex((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h);
      if (i >= 0) { sound.play('pick'); begin(i); }
      return;
    }
    if (view.gs.status === 'won') { if (guard.ready()) begin(view.chosen); return; }
    if (view.paused) { view.paused = false; binding.sync(); return; }
    if (view.gs.dialogue) { interact(); return; }
    const near = nearbyCreature(view.gs);
    if (near && hitPrompt(near, p, canvas.getBoundingClientRect().width)) { interact(); return; } // the pill is a tap target too
    const reach = tapRadius(canvas.getBoundingClientRect().width); // at least a 44 CSS px target
    const id = QUEST_IDS.find((q) => Math.hypot(p.x - CREATURES[q].x, p.y - CREATURES[q].y) < reach);
    if (id) {
      if (nearbyCreature(view.gs) === id) interact();
      else view.path = findPath(view.gs.dog, CREATURES[id]);
    } else view.path = findPath(view.gs.dog, p);
  });

  let clock = performance.now() / 1000; // animation time in seconds, held while paused so waking up never jumps
  const fadeTarget = (id) => (view.gs.quests[id] === 'done' ? 1 : 0);
  const step = (dt, now, page) => {
    if (!view.paused) clock += dt;
    view.touch = mode.touch();
    scale = page.scale;
    baker.setScale(scale);
    reserve = page.reserveRight;
    view.reserve = page.reserveRight;
    if (view.screen === 'play' && !view.paused) {
      for (const e of view.cele) e.age += dt;
      for (const p of view.puffs) p.age += dt;
      view.cele = view.cele.filter((e) => e.age < HELP_FX_TIME);
      view.puffs = view.puffs.filter((p) => p.age < 0.4);
    }
    if (view.screen === 'play' && !view.paused && view.gs.status === 'playing') {
      view.gs = tickTime(view.gs, dt);
      const act = stepInteractBuffer(buffer, pressed, !!view.gs.dialogue || nearbyCreature(view.gs) !== null, dt);
      buffer = act.left;
      pressed = false;
      if (act.fire) interact();
      let dx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      let dy = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      if (!dx && !dy && view.path.length && !view.gs.dialogue) {
        const t = view.path[0];
        const d = Math.hypot(t.x - view.gs.dog.x, t.y - view.gs.dog.y);
        if (d < 4) view.path.shift();
        else { dx = (t.x - view.gs.dog.x) / d; dy = (t.y - view.gs.dog.y) / d; }
      }
      const before = view.gs.dog;
      const prev = view.gs;
      view.gs = update(prev, { dx, dy }, dt);
      settle(prev);
      view.moving = Math.hypot(view.gs.dog.x - before.x, view.gs.dog.y - before.y) > 0.01;
      view.moveAmt += ((view.moving ? 1 : 0) - view.moveAmt) * (1 - Math.exp(-14 * dt));
      if (view.moveAmt > 0.05) {
        const prev = view.stepPhase;
        view.stepPhase += dt * 12;
        if (view.moving && !view.reduced && Math.floor(view.stepPhase / Math.PI) !== Math.floor(prev / Math.PI) && view.puffs.length < 8) {
          view.puffs.push({ x: view.gs.dog.x, y: view.gs.dog.y + 4, age: 0 });
        }
      }
      const nearNow = nearbyCreature(view.gs);
      if (nearNow !== nearId) { nearId = nearNow; view.nearAge = 0; } else view.nearAge += dt;
      if ((dx || dy) && !view.moving) view.path = [];
      const seq = view.gs.notice?.seq ?? 0;
      if (seq !== lastSeq) { lastSeq = seq; view.flash = view.gs.notice; flashTime = 2; }
      if (view.gs.dialogue) view.path = [];
      for (const id of newlyDone({ quests: seenQuests }, view.gs)) view.cele.push({ id, age: 0 });
      seenQuests = { ...view.gs.quests };
    }
    if (flashTime > 0) { flashTime -= dt; if (flashTime <= 0) view.flash = null; }
    for (const id of QUEST_IDS) view.fades[id] += (fadeTarget(id) - view.fades[id]) * Math.min(1, dt * 2.5);
    guard.update(view.screen === 'play' && view.gs.status === 'won', dt); // once a frame, after the step
  };
  // The notice and the colour coming back to the map still finish behind the pause card.
  const idle = () => view.paused && flashTime <= 0 && QUEST_IDS.every((id) => Math.abs(fadeTarget(id) - view.fades[id]) < 0.002);
  createGameRuntime({ canvas, ctx, container: root, update: step, render: () => render(ctx, view, strings, clock), idle, maxDt: MAX_DT }).start();
}

if (typeof document !== 'undefined') start();
