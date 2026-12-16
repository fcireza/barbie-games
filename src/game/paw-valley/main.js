// Paw Valley: drawing and input. Rules live in logic.js; text comes from data-strings on #game.
import { drawDog, circle, ellipse, stops, glow, sparkle, heart } from '../dog.js';
import { getStorage, loadLook, loadDog, saveDog, DOGS } from '../look.js';
import {
  TILE, COLS, ROWS, MAP, CREATURES, ITEMS, QUEST_IDS,
  createGame, update, talk, findPath, areaAt, tileAt, nearbyCreature, visibleItems,
  questsDone, litLanterns, seedsFound,
} from './logic.js';

const W = 960;
const H = 540;
const MAX_DT = 0.05;
const INK = '#4a2a5e';
const PINK = '#e0218a';

// ---- colour helpers: areas are grey until their quest is done, then fade into colour ----
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
function tone(hex, f) {
  const c = rgb(hex);
  const g = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const grey = [g * 0.95 + 8, g * 0.97 + 8, g + 14];
  return toHex(grey.map((v, i) => v + (c[i] - v) * f));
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

function drawGround(ctx, fades, time) {
  const col = (hex, c, r) => tone(hex, fades[areaAt(c, r)]);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = tileAt(c, r);
      const x = c * TILE;
      const y = r * TILE;
      if (t === '~') {
        ctx.fillStyle = col(PAL.water, c, r);
        ctx.fillRect(x, y, TILE, TILE);
        const wob = Math.sin(time * 2 + c * 1.3 + r) * 3;
        ctx.fillStyle = col(PAL.waterHi, c, r);
        ctx.fillRect(x + 6 + wob, y + 9, 12, 2);
        ctx.fillRect(x + 12 - wob, y + 20, 10, 2);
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

// ---- creatures (original characters) ----
function drawCreature(ctx, id, x, y, time, done) {
  const bob = Math.sin(time * 2.4 + x) * 1.5;
  y += bob;
  ctx.save();
  ctx.translate(x, y);
  ellipse(ctx, 0, 14, 13, 4, 'rgba(60,30,90,0.18)');
  if (id === 'rufo') {
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 4 - 3, -2);
      ctx.lineTo(i * 4 - 8, -16 - Math.abs(i));
      ctx.lineTo(i * 4 + 2, -4);
      ctx.fillStyle = '#6b4a35';
      ctx.fill();
    }
    ellipse(ctx, 0, 2, 14, 12, '#946a4a');
    ellipse(ctx, 7, 6, 8, 7, '#f2d3b0');
    circle(ctx, 11, 3, 1.8, '#2a1a30');
    circle(ctx, 15, 6, 2.2, '#2a1a30');
    ellipse(ctx, 0, -14, 8, 5, '#fff'); // chef hat
    ctx.fillStyle = '#fff';
    ctx.fillRect(-7, -14, 14, 6);
  } else if (id === 'tina') {
    ellipse(ctx, -2, 4, 15, 11, '#3d9a6a');
    ellipse(ctx, -2, 2, 11, 7, '#58bd88');
    circle(ctx, 14, 6, 6, '#a6dca0');
    circle(ctx, 16, 4, 1.6, '#2a1a30');
    ellipse(ctx, -2, -2, 7, 4, '#e0218a'); // mail bag
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-7, -5, 10, 6);
  } else if (id === 'lumi') {
    ellipse(ctx, -8, -8 + Math.sin(time * 14) * 2, 9, 4, 'rgba(200,235,255,0.8)', -0.6);
    ellipse(ctx, 0, -9 + Math.sin(time * 14 + 1) * 2, 9, 4, 'rgba(200,235,255,0.8)', 0.4);
    glow(ctx, -7, 6, 24, '255,235,120', 0.55 + Math.sin(time * 4) * 0.15);
    ellipse(ctx, -7, 6, 8, 6, '#ffe46a');
    ellipse(ctx, 4, 0, 9, 7, '#5b4a78');
    circle(ctx, 11, -1, 1.6, '#fff');
  } else if (id === 'coco') {
    ellipse(ctx, -5, -20, 3.5, 11, '#f4ece6', -0.15);
    ellipse(ctx, 5, -20, 3.5, 11, '#f4ece6', 0.15);
    ellipse(ctx, -5, -20, 1.6, 8, '#f7b7d2', -0.15);
    ellipse(ctx, 5, -20, 1.6, 8, '#f7b7d2', 0.15);
    ellipse(ctx, 0, 4, 13, 12, '#f4ece6');
    circle(ctx, -4, 0, 1.8, '#2a1a30');
    circle(ctx, 4, 0, 1.8, '#2a1a30');
    circle(ctx, 0, 4, 2, '#f08cb4');
    ellipse(ctx, 0, -9, 13, 3.5, '#e8c46a'); // straw hat brim
    ellipse(ctx, 0, -12, 7, 5, '#f0d27c');
  } else {
    ellipse(ctx, 0, 2, 13, 15, '#8a6a52');
    ellipse(ctx, 0, 6, 8, 9, '#d8bf9f');
    circle(ctx, -5, -4, 6, '#fff');
    circle(ctx, 5, -4, 6, '#fff');
    circle(ctx, -5, -4, 2.6, '#2a1a30');
    circle(ctx, 5, -4, 2.6, '#2a1a30');
    ctx.strokeStyle = '#4a2a5e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-5, -4, 6, 0, Math.PI * 2);
    ctx.arc(5, -4, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(0, 4);
    ctx.lineTo(3, 0);
    ctx.fillStyle = '#f2b44a';
    ctx.fill();
  }
  ctx.restore();
  if (done) {
    circle(ctx, x + 15, y - 24, 9, '#2fae6a');
    text(ctx, '✓', x + 15, y - 19, 13, 'center', '#fff');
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
  panel(ctx, 8, 6, W - 16, 52, 22, 'rgba(255,255,255,0.88)', 'rgba(255,255,255,0.95)');
  text(ctx, `${strings.hudQuests} ${questsDone(gs)}/5`, 26, 25, 15, 'left', PINK, 150);
  const carried = gs.carrying ? strings.items[gs.carrying] : strings.nothing;
  text(ctx, `${strings.hudCarrying}: ${carried}`, W - 26, 25, 15, 'right', INK, 260);
  QUEST_IDS.forEach((id, i) => {
    const x = 22 + i * 186;
    const done = gs.quests[id] === 'done';
    circle(ctx, x + 6, 43, 6, done ? '#2fae6a' : 'rgba(224,33,138,0.18)');
    if (done) text(ctx, '✓', x + 6, 47, 10, 'center', '#fff');
    let label = strings.quests[id];
    if (id === 'lumi' && gs.quests.lumi === 'active') label += ` ${litLanterns(gs)}/3`;
    if (id === 'coco' && gs.quests.coco === 'active') label += ` ${seedsFound(gs)}/3`;
    text(ctx, label, x + 16, 48, 12, 'left', done ? '#1f7a4a' : INK, 166);
  });
}

function dialoguePanel(ctx, gs, strings) {
  const d = gs.dialogue;
  const y = H - 138;
  panel(ctx, 40, y, W - 80, 118, 28, stops(ctx.createLinearGradient(0, y, 0, y + 118), [[0, 'rgba(255,255,255,0.96)'], [1, 'rgba(255,230,246,0.96)']]), PINK);
  text(ctx, `${strings.names[d.who]} · ${strings.roles[d.who]}`, 66, y + 30, 18, 'left', PINK, W - 160);
  const lines = wrap(ctx, strings.dialogue[d.lines[d.index]], W - 150, 19);
  lines.slice(0, 2).forEach((ln, i) => text(ctx, ln, 66, y + 62 + i * 25, 19, 'left', INK, W - 150));
  text(ctx, strings.next, W - 66, y + 104, 13, 'right', 'rgba(74,42,94,0.7)', 200);
}

function overlay(ctx, lines) {
  ctx.fillStyle = 'rgba(30,16,50,0.55)';
  ctx.fillRect(0, 0, W, H);
  const h = 70 + lines.length * 46;
  const y = H / 2 - h / 2;
  panel(ctx, W / 2 - 320, y, 640, h, 32, stops(ctx.createLinearGradient(0, y, 0, y + h), [[0, 'rgba(120,70,170,0.92)'], [1, 'rgba(60,30,100,0.92)']]), 'rgba(255,255,255,0.55)');
  lines.forEach(([str, size], i) => text(ctx, str, W / 2, y + 64 + i * 46, size, 'center', '#fff', 640 - 64));
}

// Pick-a-dog cards, same layout idea as Rainbow Paws.
export const CARDS = [
  { id: 'barbie', x: 170, y: 150, w: 290, h: 280 },
  { id: 'lula', x: 500, y: 150, w: 290, h: 280 },
];

function drawSelect(ctx, strings, chosen, looks, time) {
  const g = stops(ctx.createLinearGradient(0, 0, 0, H), [[0, '#bfe9ff'], [1, '#ffe3f3']]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 280, 22, 560, 100, 30, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.9)');
  text(ctx, strings.title, W / 2, 70, 40, 'center', PINK, 520);
  text(ctx, strings.pickTitle, W / 2, 104, 20, 'center', INK, 520);
  CARDS.forEach((card, i) => {
    const on = i === chosen;
    panel(ctx, card.x, card.y, card.w, card.h, 28, stops(ctx.createLinearGradient(0, card.y, 0, card.y + card.h), [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,230,246,0.9)']]), on ? PINK : 'rgba(224,33,138,0.25)');
    drawDog(ctx, card.id, card.x + card.w / 2, card.y + 130, on ? 64 : 56, time, looks[card.id]);
    text(ctx, strings.dogs[card.id], card.x + card.w / 2, card.y + 250, 28, 'center', on ? PINK : INK, card.w - 30);
  });
  text(ctx, strings.pickHint, W / 2, 480, 20, 'center', INK, W - 80);
}

// view: { screen: 'select'|'play', chosen, kind, gs, fades, paused, flash, looks, path }
export function render(ctx, view, strings, time) {
  if (view.screen === 'select') { drawSelect(ctx, strings, view.chosen, view.looks, time); return; }
  const { gs, fades } = view;
  drawGround(ctx, fades, time);
  drawItems(ctx, gs, time);
  const near = gs.dialogue ? null : nearbyCreature(gs);
  // Trees, creatures and the dog are depth-sorted by their feet.
  const things = TREES.map((t) => ({ y: (t.r + 1) * TILE, draw: () => drawTree(ctx, t.c, t.r, fades) }));
  for (const id of QUEST_IDS) {
    const c = CREATURES[id];
    things.push({ y: c.y + 12, draw: () => {
      drawCreature(ctx, id, c.x, c.y, time, gs.quests[id] === 'done');
      if (gs.quests[id] === 'idle') text(ctx, '!', c.x, c.y - 24 + Math.sin(time * 4) * 2, 20, 'center', PINK);
      if (near === id) text(ctx, strings.talk, c.x, c.y - 34, 13, 'center', INK, 150);
    } });
  }
  things.push({ y: gs.dog.y + 14, draw: () => {
    ctx.save();
    const moving = view.moving ? Math.abs(Math.sin(time * 12)) * 2 : 0;
    drawDog(ctx, view.kind, gs.dog.x, gs.dog.y - 10 - moving, 20, time, view.looks[view.kind]);
    ctx.restore();
  } });
  things.sort((a, b) => a.y - b.y).forEach((t) => t.draw());
  if (view.path?.length) {
    const end = view.path[view.path.length - 1];
    circle(ctx, end.x, end.y, 5 + Math.sin(time * 6) * 1.5, 'rgba(224,33,138,0.5)');
  }
  hud(ctx, gs, strings);
  if (view.flash) {
    panel(ctx, W / 2 - 160, 66, 320, 32, 16, 'rgba(255,255,255,0.9)', 'rgba(224,33,138,0.4)');
    text(ctx, strings.notices[view.flash.key] ?? '', W / 2, 88, 16, 'center', PINK, 300);
  }
  if (gs.dialogue) dialoguePanel(ctx, gs, strings);
  if (gs.status === 'won') {
    overlay(ctx, [[strings.winTitle, 36], [strings.winText.replace('{dog}', strings.dogs[view.kind]), 22], [strings.again, 18]]);
    sparkle(ctx, W / 2 - 280, H / 2 - 90, 10 + Math.sin(time * 4) * 3, '#fff7c0');
    heart(ctx, W / 2 + 280, H / 2 - 80, 14, '#ff8ec4');
  } else if (view.paused) overlay(ctx, [[strings.pause, 44], [strings.resume, 22]]);
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const looks = { barbie: loadLook(storage, 'barbie'), lula: loadLook(storage, 'lula') };
  const view = {
    screen: 'select',
    chosen: Math.max(0, DOGS.indexOf(loadDog(storage))),
    kind: loadDog(storage),
    gs: createGame(),
    fades: Object.fromEntries(QUEST_IDS.map((id) => [id, 0])),
    paused: false,
    flash: null,
    looks,
    path: [],
    moving: false,
  };
  const keys = new Set();
  let flashTime = 0;
  let lastSeq = 0;

  const begin = (i) => {
    view.chosen = i;
    view.kind = CARDS[i].id;
    saveDog(storage, view.kind);
    view.gs = createGame();
    view.fades = Object.fromEntries(QUEST_IDS.map((id) => [id, 0]));
    view.path = [];
    view.paused = false;
    lastSeq = 0;
    view.screen = 'play';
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
      if (k === 'arrowleft' || k === 'a') view.chosen = 0;
      else if (k === 'arrowright' || k === 'd') view.chosen = 1;
      else if (k === 'enter' || k === 'e') begin(view.chosen);
      return;
    }
    if (view.gs.status === 'won') { if (!e.repeat && k === 'enter') begin(view.chosen); return; }
    if (k === 'p' || k === 'escape') { if (!e.repeat) view.paused = !view.paused; return; }
    if (view.paused) return;
    if (k === 'e' || k === 'enter') { if (!e.repeat) interact(); return; }
    keys.add(k);
    view.path = [];
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    if (view.screen === 'select') {
      const i = CARDS.findIndex((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h);
      if (i >= 0) begin(i);
      return;
    }
    if (view.gs.status === 'won') { begin(view.chosen); return; }
    if (view.paused) { view.paused = false; return; }
    if (view.gs.dialogue) { interact(); return; }
    const id = QUEST_IDS.find((q) => Math.hypot(p.x - CREATURES[q].x, p.y - CREATURES[q].y) < 26);
    if (id) {
      if (nearbyCreature(view.gs) === id) interact();
      else view.path = findPath(view.gs.dog, CREATURES[id]);
    } else view.path = findPath(view.gs.dog, p);
  });

  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    if (view.screen === 'play' && !view.paused && view.gs.status === 'playing') {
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
      if ((dx || dy) && !view.moving) view.path = [];
      const seq = view.gs.notice?.seq ?? 0;
      if (seq !== lastSeq) { lastSeq = seq; view.flash = view.gs.notice; flashTime = 2; }
      if (view.gs.dialogue) view.path = [];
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
