// Paw Valley: drawing and input. Rules live in logic.js; text comes from data-strings on #game.
import { circle, ellipse, stops, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { getStorage, loadLooks, loadDog, saveDog } from '../look.js';
import {
  TILE, COLS, ROWS, MAP, CREATURES, ITEMS, QUEST_IDS,
  createGame, update, talk, findPath, areaAt, tileAt, nearbyCreature, visibleItems,
  questsDone, litLanterns, seedsFound, canPause,
  newlyDone, helpHop, burstPoint, stepInteractBuffer, tapRadius, HELP_FX_TIME, promptPill, hitPrompt,
} from './logic.js';
import { bindPause } from '../pause.js';
import { easeOutCubic, easeOutBack, reducedMotion } from '../feel.js';
import { measureReserve } from '../safe-area.js';
import { createInputMode, hintFor } from '../input-mode.js';

const W = 960;
const H = 540;
const MAX_DT = 0.05;
const INK = '#4a2a5e';
const PINK = '#e0218a';
let reserve = 0; // canvas units at the top-right kept free for the page's pause and fullscreen buttons

// ---- colour helpers: areas are grey until their quest is done, then fade into colour ----
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const FADE_STEPS = 24; // colour fades are drawn in 24 steps: the terrain layer is rebuilt per step, not per frame
const toneCache = new Map();
function tone(hex, f) {
  const key = `${hex}${Math.round(f * FADE_STEPS)}`;
  let out = toneCache.get(key);
  if (!out) {
    const c = rgb(hex);
    const g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    const grey = [g * 0.95 + 8, g * 0.97 + 8, g + 14];
    out = toHex(grey.map((v, i) => v + (c[i] - v) * (Math.round(f * FADE_STEPS) / FADE_STEPS)));
    toneCache.set(key, out);
  }
  return out;
}

const PAL = {
  grassA: '#8fd68a', grassB: '#82cc7f', path: '#ecd3a0', bridge: '#c99a62', plank: '#a87a44',
  water: '#6cc4f0', waterHi: '#b8e7fb', canopy: '#3fae6a', canopy2: '#58c47e', trunk: '#8a5a3a',
  wall: '#f6e3d2', roof: '#e0218a', door: '#a87a44',
};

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

// maxWidth shrinks the font until the line fits.
function text(ctx, str, x, y, size, align = 'center', fill = INK, maxWidth = Infinity) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  while (size > 10 && ctx.measureText(str).width > maxWidth) {
    size -= 1;
    ctx.font = `bold ${size}px system-ui, sans-serif`;
  }
  ctx.textAlign = align;
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, maxWidth, size) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  const lines = [];
  let line = '';
  for (const word of str.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

// ---- world drawing ----
const TREES = [];
MAP.forEach((row, r) => [...row].forEach((t, c) => { if (t === 'T') TREES.push({ c, r }); }));

// Static terrain (no water ripples): drawn once per fade step into an offscreen layer, see groundLayer.
function drawGround(ctx, fades) {
  const col = (hex, c, r) => tone(hex, fades[areaAt(c, r)]);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = tileAt(c, r);
      const x = c * TILE;
      const y = r * TILE;
      if (t === '~') {
        ctx.fillStyle = col(PAL.water, c, r);
        ctx.fillRect(x, y, TILE, TILE);
      } else if (t === 'b') {
        ctx.fillStyle = col(PAL.water, c, r);
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = col(PAL.bridge, c, r);
        ctx.fillRect(x, y + 2, TILE, TILE - 4);
        ctx.fillStyle = col(PAL.plank, c, r);
        for (let i = 0; i < 4; i++) ctx.fillRect(x + i * 8 + 5, y + 2, 2, TILE - 4);
      } else {
        ctx.fillStyle = col(t === 'p' ? PAL.path : (c + r) % 2 ? PAL.grassA : PAL.grassB, c, r);
        ctx.fillRect(x, y, TILE, TILE);
      }
      if (t === '#') drawWall(ctx, c, r, fades);
    }
  }
}

const WATER = [];
MAP.forEach((row, r) => [...row].forEach((t, c) => { if (t === '~') WATER.push({ c, r, area: areaAt(c, r) }); }));
let layer = null;
let layerKey = '';
// The ground layer for these fades, or null where there is no DOM (tests): then render draws it directly.
function groundLayer(fades) {
  if (typeof document === 'undefined') return null;
  const key = QUEST_IDS.map((id) => fades[id]).join(',');
  if (key !== layerKey) {
    layer ??= Object.assign(document.createElement('canvas'), { width: W, height: H });
    drawGround(layer.getContext('2d'), fades);
    layerKey = key;
  }
  return layer;
}

// The only animated ground: water glints, one fill colour per area.
function drawRipples(ctx, fades, time) {
  let area = '';
  for (const { c, r, area: a } of WATER) {
    if (a !== area) { area = a; ctx.fillStyle = tone(PAL.waterHi, fades[a]); }
    const wob = Math.sin(time * 2 + c * 1.3 + r) * 3;
    ctx.fillRect(c * TILE + 6 + wob, r * TILE + 9, 12, 2);
    ctx.fillRect(c * TILE + 12 - wob, r * TILE + 20, 10, 2);
  }
}

function drawWall(ctx, c, r, fades) {
  const a = fades[areaAt(c, r)];
  const x = c * TILE;
  const y = r * TILE;
  if (tileAt(c, r - 1) !== '#') {
    ctx.fillStyle = tone(PAL.roof, a);
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(x, y + 4, TILE, 3);
    ctx.fillRect(x, y + 14, TILE, 3);
  } else {
    ctx.fillStyle = tone(PAL.wall, a);
    ctx.fillRect(x, y, TILE, TILE);
    if (c === 5) {
      ctx.fillStyle = tone(PAL.door, a);
      ctx.beginPath();
      ctx.roundRect(x + 5, y + 6, 20, 24, 8);
      ctx.fill();
    } else {
      ctx.fillStyle = tone('#9ad7f5', a);
      ctx.fillRect(x + 7, y + 8, 16, 12);
    }
  }
}

function drawTree(ctx, c, r, fades) {
  const f = fades[areaAt(c, r)];
  const x = c * TILE + TILE / 2;
  const y = r * TILE + TILE;
  ctx.fillStyle = tone(PAL.trunk, f);
  ctx.fillRect(x - 3, y - 12, 6, 12);
  circle(ctx, x, y - 20, 15, tone(PAL.canopy, f));
  circle(ctx, x - 5, y - 24, 8, tone(PAL.canopy2, f));
}

// ---- creatures: drawn by the character factory; only the "done" check mark is the game's own ----
function drawCreature(ctx, id, x, y, time, done, hop = 0) {
  characters.draw(ctx, id, x, y - hop, 20, time);
  if (done) {
    const by = y - hop + Math.sin(time * 2.4 + x) * 1.5;
    circle(ctx, x + 15, by - 24, 9, '#2fae6a');
    text(ctx, '✓', x + 15, by - 19, 13, 'center', '#fff');
  }
}

function drawItem(ctx, it, time, lit) {
  const x = it.x;
  const y = it.y + Math.sin(time * 3 + x) * 1.5;
  if (it.kind === 'spoon') {
    glow(ctx, x, y, 22, '255,235,150', 0.55);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.7);
    ctx.fillStyle = '#b07a44';
    ctx.fillRect(-1.5, -4, 3, 15);
    ellipse(ctx, 0, -8, 5, 6.5, '#c68b50');
    ctx.restore();
  } else if (it.kind === 'book') {
    glow(ctx, x, y, 22, '255,235,150', 0.55);
    panel(ctx, x - 9, y - 11, 18, 22, 3, '#d8407e');
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 6, y - 8, 3, 16);
    ctx.fillRect(x - 1, y - 4, 7, 2);
    ctx.fillRect(x - 1, y + 1, 7, 2);
  } else if (it.kind === 'lantern') {
    if (lit) glow(ctx, x, y, 36, '255,224,120', 0.85);
    ctx.fillStyle = '#6b5a7c';
    ctx.fillRect(x - 1.5, y - 15, 3, 6);
    panel(ctx, x - 7, y - 10, 14, 18, 5, lit ? '#ffe46a' : '#7e7390', '#4a2a5e');
    if (lit) sparkle(ctx, x + 9, y - 12, 4 + Math.sin(time * 5) * 1, '#fff7c0');
  } else if (it.kind === 'seed') {
    glow(ctx, x, y, 20, '255,240,170', 0.5);
    ellipse(ctx, x, y, 5, 7, '#9a6a3a', 0.5);
    ellipse(ctx, x - 1.5, y - 2, 1.5, 2.5, 'rgba(255,255,255,0.6)', 0.5);
  }
}

function drawItems(ctx, gs, time) {
  const done = (id) => gs.quests[id] === 'done';
  if (gs.quests.lumi !== 'idle') ITEMS.lanterns.forEach((p, i) => drawItem(ctx, { kind: 'lantern', ...p }, time, gs.got.lanterns[i] || done('lumi')));
  for (const it of visibleItems(gs)) if (it.kind !== 'lantern') drawItem(ctx, it, time, false);
}

// ---- HUD and panels ----
function hud(ctx, gs, strings) {
  const right = W - reserve; // the HUD stops left of the page buttons
  panel(ctx, 8, 6, right - 16, 52, 22, 'rgba(255,255,255,0.88)', 'rgba(255,255,255,0.95)');
  text(ctx, `${strings.hudQuests} ${questsDone(gs)}/5`, 26, 25, 15, 'left', PINK, 150);
  const carried = gs.carrying ? strings.items[gs.carrying] : strings.nothing;
  text(ctx, `${strings.hudCarrying}: ${carried}`, right - 26, 25, 15, 'right', INK, Math.min(260, right - 26 - 190));
  const step = Math.min(186, (right - 44) / 5);
  QUEST_IDS.forEach((id, i) => {
    const x = 22 + i * step;
    const done = gs.quests[id] === 'done';
    circle(ctx, x + 6, 43, 6, done ? '#2fae6a' : 'rgba(224,33,138,0.18)');
    if (done) text(ctx, '✓', x + 6, 47, 10, 'center', '#fff');
    let label = strings.quests[id];
    if (id === 'lumi' && gs.quests.lumi === 'active') label += ` ${litLanterns(gs)}/3`;
    if (id === 'coco' && gs.quests.coco === 'active') label += ` ${seedsFound(gs)}/3`;
    text(ctx, label, x + 16, 48, 12, 'left', done ? '#1f7a4a' : INK, step - 20);
  });
}

function dialoguePanel(ctx, gs, strings, lang, touch) {
  const d = gs.dialogue;
  const y = H - 138;
  panel(ctx, 40, y, W - 80, 118, 28, stops(ctx.createLinearGradient(0, y, 0, y + 118), [[0, 'rgba(255,255,255,0.96)'], [1, 'rgba(255,230,246,0.96)']]), PINK);
  const who = characters.get(d.who);
  text(ctx, `${who.name[lang]} · ${who.description[lang]}`, 66, y + 30, 18, 'left', PINK, W - 160);
  const lines = wrap(ctx, strings.dialogue[d.lines[d.index]], W - 150, 19);
  lines.slice(0, 2).forEach((ln, i) => text(ctx, ln, 66, y + 62 + i * 25, 19, 'left', INK, W - 150));
  text(ctx, hintFor(strings, 'next', touch), W - 66, y + 104, 13, 'right', 'rgba(74,42,94,0.7)', 200);
}

function overlay(ctx, lines) {
  ctx.fillStyle = 'rgba(30,16,50,0.55)';
  ctx.fillRect(0, 0, W, H);
  const h = 70 + lines.length * 46;
  const y = H / 2 - h / 2;
  panel(ctx, W / 2 - 320, y, 640, h, 32, stops(ctx.createLinearGradient(0, y, 0, y + h), [[0, 'rgba(120,70,170,0.92)'], [1, 'rgba(60,30,100,0.92)']]), 'rgba(255,255,255,0.55)');
  lines.forEach(([str, size], i) => text(ctx, str, W / 2, y + 64 + i * 46, size, 'center', '#fff', 640 - 64));
}

// Pick-a-dog cards: one per player, laid out by pickLayout so the biggest dog fits.
const PLAYERS = characters.list({ role: 'player' });
const CARD_TEXT = 50; // card height below the character area (the name)
const PICK_AREA = { x: 24, y: 134, w: 912, h: 260, gap: 16 };
export const CARDS = pickLayout(PLAYERS, PICK_AREA).map((c) => ({ ...c, h: c.h + CARD_TEXT }));

function drawSelect(ctx, strings, chosen, looks, time, lang, touch) {
  const g = stops(ctx.createLinearGradient(0, 0, 0, H), [[0, '#bfe9ff'], [1, '#ffe3f3']]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const tx = W / 2 + 280 + 8 <= W - reserve ? W / 2 : (W - reserve) / 2; // moves left only when it would reach the buttons
  panel(ctx, tx - 280, 22, 560, 100, 30, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.9)');
  text(ctx, strings.title, tx, 70, 40, 'center', PINK, 520);
  text(ctx, strings.pickTitle, tx, 104, 20, 'center', INK, 520);
  CARDS.forEach((card, i) => {
    const on = i === chosen;
    panel(ctx, card.x, card.y, card.w, card.h, 28, stops(ctx.createLinearGradient(0, card.y, 0, card.y + card.h), [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,230,246,0.9)']]), on ? PINK : 'rgba(224,33,138,0.25)');
    characters.draw(ctx, card.id, card.cx, card.cy, card.base, time, looks[card.id]);
    text(ctx, characters.get(card.id).name[lang], card.cx, card.y + card.h - 24, 24, 'center', on ? PINK : INK, card.w - 20);
  });
  text(ctx, hintFor(strings, 'pickHint', touch), W / 2, 500, 20, 'center', INK, W - 80);
}

// "Press E" pill above the creature in reach; pops in with a little overshoot unless motion is reduced.
function drawPrompt(ctx, id, label, age, reduced) {
  const r = promptPill(id); // the same rectangle the tap test uses
  const k = reduced ? 1 : Math.max(0.01, easeOutBack(age / 0.2));
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  ctx.scale(k, k);
  panel(ctx, -r.w / 2, -r.h / 2, r.w, r.h, 15, 'rgba(255,255,255,0.96)', PINK);
  text(ctx, label, 0, 5, 15, 'center', INK, r.w - 16);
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

// view: { screen: 'select'|'play', chosen, kind, gs, fades, paused, flash, looks, path, moving, moveAmt, stepPhase,
//         touch (true: show touch wording), nearAge, cele: [{ id, age }], puffs: [{ x, y, age }], reduced }
export function render(ctx, view, strings, time) {
  const lang = view.lang ?? 'es';
  if (view.screen === 'select') { drawSelect(ctx, strings, view.chosen, view.looks, time, lang, view.touch); return; }
  const { gs } = view;
  const fades = Object.fromEntries(QUEST_IDS.map((id) => [id, Math.round(view.fades[id] * FADE_STEPS) / FADE_STEPS]));
  const reduced = view.reduced === true;
  const ground = groundLayer(fades);
  if (ground) ctx.drawImage(ground, 0, 0); else drawGround(ctx, fades);
  drawRipples(ctx, fades, time);
  for (const p of view.puffs ?? []) circle(ctx, p.x, p.y - p.age * 14, 3 + p.age * 8, `rgba(255,255,255,${0.5 * (1 - p.age / 0.4)})`);
  drawItems(ctx, gs, time);
  const near = gs.dialogue ? null : nearbyCreature(gs);
  // Trees, creatures and the dog are depth-sorted by their feet.
  const things = TREES.map((t) => ({ y: (t.r + 1) * TILE, draw: () => drawTree(ctx, t.c, t.r, fades) }));
  for (const id of QUEST_IDS) {
    const c = CREATURES[id];
    things.push({ y: c.y + 12, draw: () => {
      const cele = view.cele?.find((e) => e.id === id);
      drawCreature(ctx, id, c.x, c.y, time, gs.quests[id] === 'done', cele && !reduced ? helpHop(cele.age) : 0);
      if (gs.quests[id] === 'idle') text(ctx, '!', c.x, c.y - 24 + Math.sin(time * 4) * 2, 20, 'center', PINK);
    } });
  }
  things.push({ y: gs.dog.y + 14, draw: () => {
    ctx.save();
    const moving = Math.abs(Math.sin(view.stepPhase ?? 0)) * 2.2 * (view.moveAmt ?? 0); // walk bob, eased in and out
    // Drawn at 20 x scale (the factory applies the scale), consistent with the hitbox radius 9 x scale.
    const scale = characters.get(view.kind).scale;
    characters.draw(ctx, view.kind, gs.dog.x, gs.dog.y - (10 + moving) * scale, 20, time, view.looks[view.kind]);
    ctx.restore();
  } });
  things.sort((a, b) => a.y - b.y).forEach((t) => t.draw());
  if (!reduced) view.cele?.forEach((e) => drawCelebration(ctx, e));
  if (near) drawPrompt(ctx, near, hintFor(strings, 'talk', view.touch), view.nearAge ?? 1, reduced);
  if (view.path?.length) {
    const end = view.path[view.path.length - 1];
    circle(ctx, end.x, end.y, 5 + Math.sin(time * 6) * 1.5, 'rgba(224,33,138,0.5)');
  }
  hud(ctx, gs, strings);
  if (view.flash) {
    panel(ctx, W / 2 - 160, 66, 320, 32, 16, 'rgba(255,255,255,0.9)', 'rgba(224,33,138,0.4)');
    text(ctx, strings.notices[view.flash.key] ?? '', W / 2, 88, 16, 'center', PINK, 300);
  }
  if (gs.dialogue) dialoguePanel(ctx, gs, strings, lang, view.touch);
  if (gs.status === 'won') {
    overlay(ctx, [[strings.winTitle, 36], [strings.winText.replace('{dog}', characters.get(view.kind).name[lang]), 22], [hintFor(strings, 'again', view.touch), 18]]);
    sparkle(ctx, W / 2 - 280, H / 2 - 90, 10 + Math.sin(time * 4) * 3, '#fff7c0');
    heart(ctx, W / 2 + 280, H / 2 - 80, 14, '#ff8ec4');
  } else if (view.paused) overlay(ctx, [[strings.pause, 44], [hintFor(strings, 'resume', view.touch), 22]]);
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
    seenQuests = { ...view.gs.quests };
    view.screen = 'play';
    binding.sync();
  };
  const interact = () => {
    view.path = [];
    view.gs = talk(view.gs);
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
      else if (k === 'enter' || k === 'e') begin(view.chosen);
      return;
    }
    if (view.gs.status === 'won') { if (!e.repeat && k === 'enter') begin(view.chosen); return; }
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
      if (i >= 0) begin(i);
      return;
    }
    if (view.gs.status === 'won') { begin(view.chosen); return; }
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

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    view.touch = mode.touch();
    reserve = measureReserve(root, canvas); // stays right on resize, rotation and fullscreen
    if (view.screen === 'play' && !view.paused) {
      for (const e of view.cele) e.age += dt;
      for (const p of view.puffs) p.age += dt;
      view.cele = view.cele.filter((e) => e.age < HELP_FX_TIME);
      view.puffs = view.puffs.filter((p) => p.age < 0.4);
    }
    if (view.screen === 'play' && !view.paused && view.gs.status === 'playing') {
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
      view.gs = update(view.gs, { dx, dy }, dt);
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
    for (const id of QUEST_IDS) {
      const target = view.gs.quests[id] === 'done' ? 1 : 0;
      view.fades[id] += (target - view.fades[id]) * Math.min(1, dt * 2.5);
    }
    render(ctx, view, strings, now / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
