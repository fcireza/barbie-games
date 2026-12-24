// Kart Racer's 2D layer: select screen, race HUD, pause and results, drawn on the page canvas in logical 960x540
// units. Static art is baked at the current backing scale; drawing only, the rules live in logic.js.
import { createBaker, fitLabel, drawTitle, drawPanel, drawButton, drawHint, roundRect, vertical, polygon, withShadow, paintSky, paintSun, paintRidge, paintCloud, pseudo, DISPLAY_FONT } from '../art.js';
import { drawPet, driverKey, FRONT, VIEWS } from './drivers.js';
import { formatTime, driftLevel, timesOf, LAPS } from './logic.js';
import { TRACKS, trackById } from './tracks.js';
import { racers } from './racers.js';
import { vehicles } from './vehicles.js';
import { RESULT, STEPS, TRIAL_RESULT, boxesOf } from './select.js';
import { CUPS, RACES, cupById, cupOf } from './cups.js';

const W = 960;
const H = 540;
const TAU = Math.PI * 2;
const INK = '#2b1542';
const SOFT = '#6a4a80';
const GOLD = '#ffd23f';
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const baker = createBaker();

export const setHudScale = (scale) => baker.setScale(scale);

// ---- Small shapes ----

const disc = (ctx, x, y, r, fill, stroke, line = 2) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = line; ctx.strokeStyle = stroke; ctx.stroke(); }
};
const glass = (ctx, x, y, w, h, r = 18) => {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = 'rgba(28,12,54,0.74)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.stroke();
};
const star = (ctx, x, y, r, fill) => {
  polygon(ctx, Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const k = i % 2 ? r * 0.45 : r;
    return [x + Math.cos(a) * k, y + Math.sin(a) * k];
  }), fill);
};

// Item art, about `s` wide.
const ITEM_ART = {
  triple(ctx) {
    for (const [x, y] of [[0, -14], [-15, 12], [15, 12]]) itemIcon(ctx, 'turbo', x, y, 32);
  },
  star(ctx) {
    star(ctx, 0, 2, 28, '#ffd92e');
    ctx.stroke();
    for (const x of [-6, 6]) { ctx.beginPath(); ctx.ellipse(x, 0, 2.6, 5, 0, 0, TAU); ctx.fillStyle = INK; ctx.fill(); }
  },
  bubble(ctx) {
    disc(ctx, 0, 0, 26, 'rgba(120,214,255,0.55)', INK, 3);
    ctx.beginPath();
    ctx.arc(0, 0, 18, Math.PI * 1.05, Math.PI * 1.45);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    disc(ctx, 11, 11, 3.5, '#ffffff');
  },
  bolt(ctx) {
    polygon(ctx, [[6, -29], [-18, 5], [-3, 5], [-8, 29], [18, -7], [3, -7]], '#ffe14a');
    ctx.stroke();
  },
  paint(ctx) {
    ctx.beginPath();
    for (let i = 0; i <= 40; i += 1) {
      const a = (i / 40) * TAU;
      const r = 19 + Math.sin(a * 5 + 0.6) * 6 + Math.sin(a * 3) * 3;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = '#a24bff';
    ctx.fill();
    ctx.stroke();
    disc(ctx, -6, -6, 5, '#d9b0ff');
    disc(ctx, 22, -20, 4, '#a24bff', INK, 2);
  },
  winged(ctx) {
    for (const s of [-1, 1]) {
      polygon(ctx, [[s * 14, 2], [s * 31, -20], [s * 29, -8], [s * 33, -4], [s * 28, 3], [s * 27, 10], [s * 14, 14]], '#ffffff');
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0, 12, 21, 8, 0, 0, TAU);
    ctx.fillStyle = '#fff1cf';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 10, 18, 25, 0, Math.PI, TAU);
    ctx.closePath();
    ctx.fillStyle = '#3f7fff';
    ctx.fill();
    ctx.stroke();
    star(ctx, 0, -3, 8, '#ffffff');
  },
};

function itemIcon(ctx, item, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 60, s / 60);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  if (ITEM_ART[item]) ITEM_ART[item](ctx);
  else if (item === 'turbo') {
    for (const [dx, k, outer, inner] of [[-10, 0.85, '#ff5a2a', '#ffd23f'], [10, 1.1, '#ff3d7f', '#ffe66b']]) {
      ctx.save();
      ctx.translate(dx, 4);
      ctx.scale(k, k);
      ctx.beginPath();
      ctx.moveTo(2, -28);
      ctx.bezierCurveTo(4, -12, 18, -8, 14, 8);
      ctx.bezierCurveTo(12, 24, -12, 24, -14, 8);
      ctx.bezierCurveTo(-15, -4, -4, -8, 2, -28);
      ctx.fillStyle = outer;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(1, -6);
      ctx.bezierCurveTo(12, 6, 8, 18, 0, 18);
      ctx.bezierCurveTo(-9, 18, -10, 6, 1, -6);
      ctx.fillStyle = inner;
      ctx.fill();
      ctx.restore();
    }
  } else if (item === 'shell') {
    ctx.beginPath();
    ctx.ellipse(0, 12, 28, 10, 0, 0, TAU);
    ctx.fillStyle = '#fff1cf';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 9, 25, 27, 0, Math.PI, TAU);
    ctx.closePath();
    ctx.fillStyle = '#2fcf74';
    ctx.fill();
    ctx.stroke();
    polygon(ctx, [[-8, -12], [8, -12], [13, -1], [0, 8], [-13, -1]], '#8dffb4');
    ctx.stroke();
    for (const [a, b] of [[[-8, -12], [-15, -15]], [[8, -12], [15, -15]], [[13, -1], [24, 2]], [[-13, -1], [-24, 2]]]) {
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-6, -22);
    ctx.bezierCurveTo(-4, 4, 8, 14, 27, 12);
    ctx.bezierCurveTo(16, 32, -20, 28, -18, -4);
    ctx.bezierCurveTo(-17, -12, -13, -20, -6, -22);
    ctx.fillStyle = '#ffd92e';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-11, -8);
    ctx.bezierCurveTo(-8, 10, 4, 20, 18, 17);
    ctx.strokeStyle = '#d89a00';
    ctx.stroke();
    polygon(ctx, [[-10, -20], [-8, -28], [-2, -27], [-4, -21]], '#7a4a1a');
  }
  ctx.restore();
}

// Stat pictograms: a dial (top speed), a bolt (acceleration), a tyre (grip).
function statIcon(ctx, kind, x, y, color) {
  if (kind === 0) {
    ctx.beginPath();
    ctx.arc(x, y + 2, 6.5, Math.PI * 0.85, Math.PI * 2.15);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = color;
    ctx.stroke();
    polygon(ctx, [[x - 1.6, y + 2], [x + 4.5, y - 3.5], [x + 1, y + 4]], color);
  } else if (kind === 1) {
    polygon(ctx, [[x + 2, y - 8], [x - 5, y + 1], [x - 0.5, y + 1], [x - 2.5, y + 8], [x + 5, y - 2], [x + 0.5, y - 2]], color);
  } else {
    disc(ctx, x, y, 6, null, color, 3.5);
    disc(ctx, x, y, 1.6, color);
  }
}

// ---- Select screen ----

function paintSelectBack(g) {
  paintSky(g, W, H, [[0, '#4a2a9a'], [0.45, '#d558a8'], [0.75, '#ff9a7a'], [1, '#ffd27a']]);
  paintSun(g, 812, 148, 46, '255,220,140');
  for (const [x, y, s, k] of [[90, 120, 60, 2], [430, 60, 46, 5], [900, 250, 40, 9]]) paintCloud(g, x, y, s, { light: '#fff0f6', shade: '#d98ad0', seed: k, alpha: 0.75 });
  paintRidge(g, W, H, { base: 420, height: 120, seed: 2.1, rough: 0.35, top: '#8a4aa8', bottom: '#5a2a80', rim: 'rgba(255,220,240,0.6)' });
  paintRidge(g, W, H, { base: 462, height: 70, seed: 5.2, top: '#3f8f7a', bottom: '#245a5a', rim: 'rgba(220,255,230,0.45)' });
  paintRidge(g, W, H, { base: 500, height: 34, seed: 1.4, top: '#58b84e', bottom: '#2e7a3c', rim: '#c8f58a' });
  polygon(g, [[410, 438], [446, 438], [760, H], [200, H]], '#55506e');
  for (let i = 0; i < 6; i += 1) {
    const t = i / 6;
    const y = 440 + t * t * 100 + t * 8;
    polygon(g, [[427 + t * 38, y], [430 + t * 40, y], [434 + t * 52, y + 6 + t * 12], [426 + t * 46, y + 6 + t * 12]], '#fff4d0');
  }
}

function selectFrame(ctx, b, on) {
  roundRect(ctx, b.x, b.y, b.w, b.h, 18);
  if (on) {
    ctx.lineWidth = 5;
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    // a tick badge as well as the gold edge: the choice must read without hue
    disc(ctx, b.x + b.w - 8, b.y + 8, 12, GOLD, '#6a3a00', 2);
    ctx.beginPath();
    ctx.moveTo(b.x + b.w - 14, b.y + 8);
    ctx.lineTo(b.x + b.w - 10, b.y + 12);
    ctx.lineTo(b.x + b.w - 2, b.y + 3);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#3a1a00';
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(30,8,60,0.05)';
    ctx.fill();
  }
}

// A pet on these screens: painted once per picture and look, then copied. The drawn art moves, so it is painted every time.
function petAt(ctx, id, x, y, r, { sheets = {}, ...opts }) {
  if (!sheets[id]) { drawPet(ctx, id, x, y, r, opts); return; }
  const side = r * 3.6;
  baker.draw(ctx, `pet:${driverKey(id, opts.look)}:${opts.view ?? FRONT}:${r}`, x - side / 2, y - side * 0.62, side, side, (g) => drawPet(g, id, side / 2, side * 0.62, r, { ...opts, sheets }));
}

const topStat = (key) => Math.max(...vehicles.list().map((v) => v.stats[key]));
const BARS = [['topSpeed', '#e0218a'], ['accel', '#1272c4'], ['grip', '#1f8a3c']].map(([key, color]) => ({ key, color, top: topStat(key) }));

// A card for a car: the model on the left, its name and its three stats on the right.
function vehicleCard(ctx, b, v, { on, name, art }) {
  baker.draw(ctx, `vcard:${v.id}`, b.x, b.y, b.w, b.h, (g) => {
    drawPanel(g, 0, 0, b.w, b.h, { top: '#ffffff', bottom: '#eadcff' });
    g.fillStyle = vertical(g, 8, b.h - 46, [[0, '#8fd4ff'], [1, '#e6f6ff']]);
    roundRect(g, 8, 8, b.w - 16, b.h - 54, 13);
    g.fill();
    g.fillStyle = 'rgba(60,30,90,0.2)';
    g.beginPath();
    g.ellipse(82, 90, 62, 9, 0, 0, TAU);
    g.fill();
  }, 22);
  if (art) ctx.drawImage(art, b.x + 2, b.y + 4, 164, 100);
  fitLabel(ctx, name, b.x + b.w / 2, b.y + b.h - 22, 27, INK, { maxWidth: b.w - 20, weight: 900, font: DISPLAY_FONT });
  BARS.forEach(({ key, color, top }, j) => {
    const y = b.y + 30 + j * 26;
    ctx.save();
    ctx.translate(b.x + 180, y);
    statIcon(ctx, j, 0, 0, color);
    ctx.restore();
    const w = 60;
    roundRect(ctx, b.x + 196, y - 5, w, 10, 5);
    ctx.fillStyle = 'rgba(60,30,90,0.18)';
    ctx.fill();
    roundRect(ctx, b.x + 196, y - 5, w * (v.stats[key] / top), 10, 5);
    ctx.fillStyle = color;
    ctx.fill();
  });
  selectFrame(ctx, b, on);
}

function outline(g, track, box) {
  const xs = track.points.map((p) => p.x);
  const zs = track.points.map((p) => p.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const sc = Math.min(box.w / (x1 - x0), box.h / (z1 - z0));
  const at = (p) => [box.x + box.w / 2 + (p.x - (x0 + x1) / 2) * sc, box.y + box.h / 2 + (p.z - (z0 + z1) / 2) * sc];
  g.beginPath();
  track.points.forEach((p, i) => (i ? g.lineTo(...at(p)) : g.moveTo(...at(p))));
  g.closePath();
  g.lineJoin = 'round';
  return at;
}

const DIORAMA = {
  trees: { sky: '#8fd0ff', ground: '#62bd4c', road: '#5d5a74' },
  palms: { sky: '#9fe4ff', ground: '#2aa6e0', road: '#e2bd7c' },
  lamps: { sky: '#1c2260', ground: '#24565a', road: '#6a67a0', tree: '#3a7a80', night: true },
  snow: { sky: '#a8d8ff', ground: '#eef6ff', road: '#8fb6da', tree: '#3f8f86' },
  candy: { sky: '#ffc4ea', ground: '#ff9fd0', road: '#8a5138', tree: '#ff4fa3' },
  stars: { sky: '#120a3a', ground: '#1c1150', road: 'rainbow', tree: '#ffd23f', night: true },
  desert: { sky: '#8fd4f4', ground: '#f0c070', road: '#a8603c', tree: '#3f9a50' },
  lava: { sky: '#3a1238', ground: '#4a3040', road: '#8a7a94', tree: '#ff7a1f', night: true },
  reef: { sky: '#1690cc', ground: '#4fc4d8', road: '#f4e6b4', tree: '#ff6fa8' },
};

function paintTrackArt(g, def, w, h) {
  const look = DIORAMA[def.scenery] ?? DIORAMA.trees;
  g.save();
  roundRect(g, 0, 0, w, h, 12);
  g.clip();
  g.fillStyle = look.ground;
  g.fillRect(0, 0, w, h);
  g.fillStyle = look.sky;
  g.fillRect(0, 0, w, 18);
  if (def.scenery === 'palms') {
    g.fillStyle = '#f4dc9c';
    g.beginPath();
    g.ellipse(w / 2, h * 0.6, w * 0.46, h * 0.38, 0, 0, TAU);
    g.fill();
  }
  outline(g, def.track, { x: 14, y: 22, w: w - 28, h: h - 32 });
  g.lineWidth = 11;
  g.strokeStyle = hex(def.look.curbA);
  g.stroke();
  g.lineWidth = 7;
  if (look.road === 'rainbow') {
    g.strokeStyle = g.createLinearGradient(0, 0, w, h);
    ['#ff4d6d', '#ffa53d', '#ffe14a', '#5ad17a', '#3fa7ff', '#a66bff'].forEach((c, i) => g.strokeStyle.addColorStop(i / 5, c));
  } else g.strokeStyle = look.road;
  g.stroke();
  if (look.night) {
    disc(g, w - 18, 14, 8, '#fdf3cf');
    disc(g, w - 14, 11, 7, look.sky);
    for (let i = 0; i < 14; i += 1) disc(g, pseudo(i) * (w - 34), pseudo(i + 9) * 16, 1, '#ffffff');
  } else {
    disc(g, w - 16, 12, 8, '#ffe15a');
  }
  for (const [x, y] of [[14, 24], [w - 16, h - 12]]) {
    g.fillStyle = '#7a4a2a';
    g.fillRect(x - 1.5, y - 3, 3, 10);
    if (def.scenery === 'palms') for (let i = 0; i < 5; i += 1) polygon(g, [[x, y - 5], [x + Math.cos((i / 5) * TAU) * 12, y - 5 + Math.sin((i / 5) * TAU) * 7], [x + Math.cos((i / 5) * TAU + 0.6) * 7, y - 5 + Math.sin((i / 5) * TAU + 0.6) * 4]], '#1f8a3c');
    else disc(g, x, y - 6, 8, look.tree ?? '#2f8a3a');
  }
  g.restore();
}

// A card for a track: its map on the left; its name and the best time of the mode in force on the right.
function trackCard(ctx, b, def, { on, name, best }) {
  baker.draw(ctx, `tcard:${def.id}`, b.x, b.y, b.w, b.h, (g) => {
    drawPanel(g, 0, 0, b.w, b.h, { top: '#ffffff', bottom: '#eadcff' });
    g.translate(6, 6);
    paintTrackArt(g, def, 132, b.h - 12);
  }, 22);
  const x = b.x + 206;
  const words = name.length > 9 && name.includes(' ') ? [name.slice(0, name.lastIndexOf(' ')), name.slice(name.lastIndexOf(' ') + 1)] : [name];
  const mid = b.y + b.h / 2 - (best ? 12 : 0);
  words.forEach((word, i) => fitLabel(ctx, word, x, mid + (i - (words.length - 1) / 2) * 25, words.length > 1 ? 22 : 25, INK, { maxWidth: 118, weight: 900, font: DISPLAY_FONT }));
  if (best) fitLabel(ctx, `★ ${formatTime(best)}`, x, b.y + b.h - 18, 17, '#8a3f00', { maxWidth: 116, weight: 800 });
  selectFrame(ctx, b, on);
}

// The bar of steps: the ones already done carry a tick and what was chosen, the present one is gold.
function stepBar(ctx, boxes, now, labels) {
  boxes.forEach((b, i) => {
    const on = i === now;
    roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
    ctx.fillStyle = on ? GOLD : i < now ? '#ffffff' : 'rgba(30,8,60,0.62)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = on ? '#6a3a00' : 'rgba(255,255,255,0.75)';
    ctx.stroke();
    const ink = on ? '#3a1a00' : i < now ? INK : '#ffffff';
    disc(ctx, b.x + 22, b.y + b.h / 2, 14, on ? '#6a3a00' : i < now ? '#1f8a3c' : 'rgba(255,255,255,0.25)');
    fitLabel(ctx, i < now ? '✓' : String(i + 1), b.x + 22, b.y + b.h / 2 + 1, 18, '#ffffff', { maxWidth: 24, weight: 900 });
    fitLabel(ctx, labels[i], b.x + 42 + (b.w - 54) / 2, b.y + b.h / 2 + 1, 20, ink, { maxWidth: b.w - 58, weight: 800, font: DISPLAY_FONT });
  });
}

// A medal: gold, silver or bronze by place.
function medalAt(ctx, x, y, r, place) {
  const [light, dark] = PLACE_FILL[place - 1];
  polygon(ctx, [[x - r * 0.7, y - r * 1.7], [x - r * 0.1, y - r * 1.7], [x + r * 0.25, y - r * 0.5], [x - r * 0.35, y - r * 0.5]], '#e0218a');
  polygon(ctx, [[x + r * 0.7, y - r * 1.7], [x + r * 0.1, y - r * 1.7], [x - r * 0.25, y - r * 0.5], [x + r * 0.35, y - r * 0.5]], '#4a8af0');
  disc(ctx, x, y, r, dark, INK, Math.max(1.5, r * 0.12));
  disc(ctx, x, y, r * 0.72, light);
  fitLabel(ctx, String(place), x, y + 1, r * 1.15, INK, { weight: 900, font: DISPLAY_FONT });
}

// In cup mode each row of cards is one: the name of the cup, the maps of its three tracks and the medal won at this level.
function cupCard(ctx, cards, cup, { on, lg, medal }) {
  const [a, , c] = cards;
  const b = { x: a.x, y: a.y, w: c.x + c.w - a.x, h: a.h };
  baker.draw(ctx, `cup:${cup.id}`, b.x, b.y, b.w, b.h, (g) => {
    drawPanel(g, 0, 0, b.w, b.h, { top: '#ffffff', bottom: '#eadcff' });
    cup.tracks.forEach((id, i) => {
      const def = trackById(id);
      g.save();
      g.translate(272 + i * 188, 7);
      paintTrackArt(g, def, 178, b.h - 32);
      g.restore();
      fitLabel(g, def.name[lg], 361 + i * 188, b.h - 12, 16, INK, { maxWidth: 172, weight: 800 });
    });
  }, 22);
  fitLabel(ctx, cup.name[lg], b.x + (medal ? 158 : 134), b.y + b.h / 2 + 1, 28, '#8a1258', { maxWidth: medal ? 190 : 236, weight: 900, font: DISPLAY_FONT });
  if (medal) medalAt(ctx, b.x + 36, b.y + b.h / 2 + 8, 21, medal);
  selectFrame(ctx, b, on);
}

// view: { step (a place in STEPS), strings, lg, portrait, medals }. The first step only paints its back: the shared picker shows the pets over it.
export function drawSelect(ctx, s, { step, strings, lg, portrait, medals }) {
  const kind = STEPS[step];
  const boxes = boxesOf(kind);
  baker.draw(ctx, 'select', 0, 0, W, H, paintSelectBack);
  drawTitle(ctx, [strings.pickRacer, strings.pickVehicle, s.mode === 'cup' ? strings.pickCup : strings.pickTrack][step], W / 2, 38, 40, { maxWidth: 520 });
  const driver = racers.get(s.racerId);
  const chosen = [driver.name[lg], vehicles.get(s.vehicleId).name[lg], ''];
  stepBar(ctx, boxes.steps, step, [strings.racer, strings.vehicle, strings.track].map((label, i) => (i < step ? chosen[i] : label)));
  if (kind === 'racer') { drawHint(ctx, strings.racerHint, W / 2, 492, { size: 18 }); return; }
  if (kind === 'vehicle') vehicles.list().forEach((v, i) => vehicleCard(ctx, boxes.cards[i], v, { on: v.id === s.vehicleId, name: v.name[lg], art: portrait(v.model.shape, v.model.body, driver.palette.main) }));
  else {
    const cup = s.mode === 'cup';
    if (!cup) TRACKS.forEach((t, i) => trackCard(ctx, boxes.cards[i], t, { on: t.id === s.trackId, name: t.name[lg], best: s.best[timesOf(s.mode)][t.id] }));
    else CUPS.forEach((c, i) => cupCard(ctx, boxes.cards.slice(i * RACES, (i + 1) * RACES), c, { on: c === cupOf(s.trackId), lg, medal: medals?.[c.id]?.[s.level] }));
  }
  const button = (b, label, color, size) => drawButton(ctx, b.x, b.y, b.w, b.h, label, { color, size });
  button(boxes.back, `◀ ${strings.back}`, '#5b3fc4', 22);
  if (boxes.level) button(boxes.level, strings.levels[s.level], { easy: '#1f8a3c', normal: '#a85a00', hard: '#b3261e' }[s.level], 25);
  if (boxes.mode) button(boxes.mode, strings.modes[s.mode], '#1272c4', 25);
  button(boxes.next, kind === 'track' ? `${strings.go}  ▶` : `${strings.next}  ▶`, '#d11a80', kind === 'track' ? 32 : 28);
}

// ---- Race HUD ----

const MAP = { x: 20, y: 98, w: 150, h: 122 };

function drawMinimap(ctx, s) {
  const def = trackById(s.race.trackId);
  const inner = { x: 14, y: 14, w: MAP.w - 28, h: MAP.h - 28 };
  baker.draw(ctx, `map:${def.id}`, MAP.x, MAP.y, MAP.w, MAP.h, (g) => {
    glass(g, 0, 0, MAP.w, MAP.h);
    const at = outline(g, def.track, inner);
    g.lineWidth = 9;
    g.strokeStyle = hex(def.look.curbA);
    g.stroke();
    g.lineWidth = 5;
    g.strokeStyle = '#f4efff';
    g.stroke();
    const p = def.track.points[0];
    const [x, y] = at(p);
    g.translate(x, y);
    g.rotate(Math.atan2(p.tz, p.tx));
    for (let i = 0; i < 2; i += 1) for (let j = -3; j < 3; j += 1) { g.fillStyle = (i + j) & 1 ? '#111111' : '#ffffff'; g.fillRect(-3 + i * 3, j * 2.5, 3, 2.5); }
  });
  const xs = def.track.points.map((p) => p.x);
  const zs = def.track.points.map((p) => p.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const sc = Math.min(inner.w / (x1 - x0), inner.h / (z1 - z0));
  const at = (x, z) => [MAP.x + MAP.w / 2 + (x - (x0 + x1) / 2) * sc, MAP.y + MAP.h / 2 + (z - (z0 + z1) / 2) * sc];
  [...s.race.karts].reverse().forEach((k) => {
    const [x, y] = at(k.x, k.z);
    if (!k.player) { disc(ctx, x, y, 4.5, hex(k.vehicle.model.body), INK, 1.5); return; }
    // the player is an arrow pointing where the kart heads
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(Math.cos(k.heading), Math.sin(k.heading)));
    polygon(ctx, [[9, 0], [-6, -6.5], [-3, 0], [-6, 6.5]], GOLD);
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  });
}

const PLACE_FILL = [['#fff6b0', '#ffb300'], ['#ffffff', '#b9cbe6'], ['#ffdcb8', '#e08a4a'], ['#ffffff', '#ff9ad0']];

function drawPosition(ctx, strings, place, total, floor) {
  const [top, bottom] = PLACE_FILL[Math.min(3, place - 1)] ?? PLACE_FILL[3];
  drawTitle(ctx, String(place), 62, floor - 52, 104, { top, bottom, rim: '#2b1055' });
  drawTitle(ctx, `/${total}`, 106, floor - 34, 36, { align: 'left', rim: '#2b1055' });
  drawHint(ctx, strings.place, 70, floor - 113, { size: 14 });
}

function drawBoost(ctx, strings, me, floor, x, time, reduced) {
  const y = floor - 34;
  const w = 180;
  const frac = Math.min(1, Math.max(0, me.speed / (me.vehicle.stats.topSpeed * 1.5)));
  const boosting = me.boost > 0;
  glass(ctx, x, y, w + 16, 26, 13);
  const fill = Math.max(12, w * frac);
  roundRect(ctx, x + 8, y + 6, fill, 14, 7);
  ctx.fillStyle = boosting ? '#ffb300' : '#ff5fb0';
  ctx.fill();
  ctx.save();
  roundRect(ctx, x + 8, y + 6, fill, 14, 7);
  ctx.clip();
  // stripes mark the boost without relying on the colour
  if (boosting) for (let i = -1; i < 12; i += 1) {
    const sx = x + 8 + i * 18 + (reduced ? 0 : (time * 60) % 18);
    polygon(ctx, [[sx, y + 20], [sx + 8, y + 20], [sx + 16, y + 6], [sx + 8, y + 6]], 'rgba(255,255,255,0.65)');
  }
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(x + 8, y + 7, fill, 4);
  ctx.restore();
  if (boosting) itemIcon(ctx, 'turbo', x + w + 34, y + 11, 34);
  if (me.drift) {
    const level = driftLevel(me);
    const color = ['#ffffff', '#4fd2ff', '#ffae3a'][level];
    glass(ctx, x, y - 34, w + 16, 28, 14);
    fitLabel(ctx, strings.drift, x + 14, y - 20, 17, color, { align: 'left', maxWidth: 100, weight: 800 });
    for (let i = 0; i < 3; i += 1) {
      const cx = x + 130 + i * 20;
      polygon(ctx, [[cx - 6, y - 28], [cx + 2, y - 28], [cx + 10, y - 20], [cx + 2, y - 12], [cx - 6, y - 12], [cx + 2, y - 20]], i <= level ? color : 'rgba(255,255,255,0.2)');
    }
  }
}

function drawItemSlot(ctx, strings, { item, uses }, usable, b) {
  const round = b.w <= 90;
  roundRect(ctx, b.x, b.y, b.w, b.h, 22);
  ctx.fillStyle = item ? 'rgba(255,255,255,0.94)' : 'rgba(28,12,54,0.55)';
  ctx.fill();
  ctx.lineWidth = item ? 5 : 2;
  ctx.strokeStyle = item ? GOLD : 'rgba(255,255,255,0.55)';
  ctx.stroke();
  const cx = b.x + b.w / 2;
  if (item) {
    ctx.save();
    ctx.globalAlpha *= usable ? 1 : 0.35; // nobody ahead to throw it at yet
    itemIcon(ctx, item, cx, b.y + b.h * 0.4, b.w * 0.58);
    ctx.restore();
    if (uses > 1) {
      disc(ctx, b.x + b.w - 10, b.y + 10, 15, '#d11a80', '#ffffff', 3);
      fitLabel(ctx, `×${uses}`, b.x + b.w - 10, b.y + 11, 17, '#ffffff', { weight: 900 });
    }
  }
  else fitLabel(ctx, '?', cx, b.y + b.h * 0.4, b.w * 0.45, 'rgba(255,255,255,0.75)', { weight: 900, font: DISPLAY_FONT });
  fitLabel(ctx, item ? strings.items[item] : strings.noItem, cx, b.y + b.h * 0.82, round ? 13 : 15, item ? INK : '#ffffff', { maxWidth: b.w - 10, weight: 800 });
}

function drawTouchButton(ctx, b, label, kind) {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  disc(ctx, cx, cy, b.w / 2, 'rgba(28,12,54,0.66)', 'rgba(255,255,255,0.7)', 3);
  if (kind === 'brake') {
    ctx.fillStyle = '#ff7a9a';
    ctx.fillRect(cx - 8, cy - 18, 6, 16);
    ctx.fillRect(cx + 2, cy - 18, 6, 16);
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 12, Math.PI, Math.PI * 1.9);
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#4fd2ff';
    ctx.stroke();
    polygon(ctx, [[cx + 5, cy - 8], [cx + 17, cy - 8], [cx + 11, cy + 2]], '#4fd2ff');
  }
  fitLabel(ctx, label, cx, cy + b.h * 0.22, 14, '#ffffff', { maxWidth: b.w - 10, weight: 800 });
}

// Thin streaks at the edges while boosting: a sense of speed that leaves the road in the middle alone.
export function drawSpeedLines(ctx, time) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 28; i += 1) {
    const a = pseudo(i) * TAU;
    const t = (pseudo(i + 50) + time * 1.6) % 1;
    const r = 340 + t * 220;
    const cos = Math.cos(a);
    const sin = Math.sin(a) * 0.62;
    ctx.lineWidth = 1 + t * 2.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 + cos * r, H / 2 + sin * r);
    ctx.lineTo(W / 2 + cos * (r + 30 + t * 60), H / 2 + sin * (r + 30 + t * 60));
    ctx.stroke();
  }
  ctx.restore();
}

function drawLights(ctx, lit, color) {
  glass(ctx, W / 2 - 84, 66, 168, 50, 25);
  for (let i = 0; i < 3; i += 1) disc(ctx, W / 2 - 48 + i * 48, 91, 15, i < lit ? color : 'rgba(255,255,255,0.18)', i < lit ? '#ffffff' : 'rgba(255,255,255,0.4)', 3);
}

function drawCountdown(ctx, strings, race) {
  if (race.countdown > 0) {
    const n = Math.ceil(race.countdown);
    drawLights(ctx, 4 - n, '#ff4d5e');
    drawTitle(ctx, String(n), W / 2, 178, 100, { bottom: '#ffd23f', rim: '#2b1055' });
    drawHint(ctx, strings.ready, W / 2, 36, { size: 18 });
  } else if (race.time < 0.9) {
    drawLights(ctx, 3, '#2fb356');
    drawTitle(ctx, strings.goNow, W / 2, 180, 96, { top: '#f4ffb0', bottom: '#46e06a', rim: '#0f4a2a', maxWidth: 520 });
  }
}

// Paint on the screen: blots that slide down and fade. The middle, where the road is, gets the small ones.
const BLOTS = [[180, 150, 92], [770, 170, 100], [330, 330, 74], [640, 350, 78], [480, 130, 66], [90, 400, 80], [880, 390, 84], [500, 270, 34]];
const BLOT_COLORS = ['#a24bff', '#ff4fa8', '#37c8ff'];
function drawPaint(ctx, left) {
  ctx.save();
  ctx.globalAlpha *= Math.min(1, left / 1.5) * 0.9;
  BLOTS.forEach(([x, y, r], i) => {
    const color = BLOT_COLORS[i % 3];
    const slide = (5 - left) * (6 + (i % 3) * 5);
    ctx.beginPath();
    for (let k = 0; k <= 48; k += 1) {
      const a = (k / 48) * TAU;
      const q = r * (1 + Math.sin(a * 7 + i) * 0.13 + Math.sin(a * 4 + i * 2) * 0.1);
      ctx.lineTo(x + Math.cos(a) * q, y + slide + Math.sin(a) * q);
    }
    ctx.fillStyle = color;
    ctx.fill();
    for (const dx of [-0.4, 0.15, 0.5]) { // drips
      roundRect(ctx, x + dx * r - 6, y + slide, 12, r + slide * (1.2 + dx), 6);
      ctx.fill();
    }
    disc(ctx, x - r * 0.35, y + slide - r * 0.4, r * 0.14, 'rgba(255,255,255,0.55)');
  });
  ctx.restore();
}

// The effects on the player's kart, each with a ring that empties as its time runs out.
const EFFECTS = [['star', 'star', 6], ['bubble', 'bubble', 12], ['shrink', 'bolt', 4], ['paint', 'paint', 5]];
function drawEffects(ctx, me) {
  EFFECTS.filter(([key]) => me[key] > 0).forEach(([key, icon, full], i) => {
    const x = 344 + i * 54;
    disc(ctx, x, 40, 22, 'rgba(28,12,54,0.74)', 'rgba(255,255,255,0.3)', 4);
    ctx.beginPath();
    ctx.arc(x, 40, 22, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, me[key] / full));
    ctx.lineWidth = 4;
    ctx.strokeStyle = key === 'star' || key === 'bubble' ? '#7be06a' : '#ff7a9a';
    ctx.stroke();
    itemIcon(ctx, icon, x, 40, 28);
  });
}

function drawDanger(ctx, strings, time, reduced) {
  const y = 96 + (reduced ? 0 : Math.sin(time * 8) * 3);
  roundRect(ctx, W / 2 - 110, y, 220, 48, 24);
  ctx.fillStyle = '#c5167a';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  itemIcon(ctx, 'winged', W / 2 - 78, y + 23, 36);
  fitLabel(ctx, strings.danger, W / 2 + 22, y + 25, 24, '#ffffff', { maxWidth: 150, weight: 900 });
}

// view: { strings, touch, layout, floor, best, usable, time, reduced }
export function drawHud(ctx, s, { strings, touch, layout, floor, best, usable, time, reduced }) {
  const r = s.race;
  const me = r.karts[0];
  if (me.paint > 0) drawPaint(ctx, me.paint);
  baker.draw(ctx, 'lapPanel', 20, 14, 296, 76, (g) => glass(g, 0, 0, 296, 76));
  fitLabel(ctx, strings.lap, 36, 33, 15, '#ffc4e6', { align: 'left', maxWidth: 110 });
  drawTitle(ctx, `${Math.min(Math.max(me.lap, 0) + 1, LAPS)}/${LAPS}`, 36, 64, 36, { align: 'left', rim: '#2b1055' });
  for (let i = 0; i < LAPS; i += 1) {
    roundRect(ctx, 110 + i * 16, 58, 12, 14, 4);
    ctx.fillStyle = i <= Math.max(me.lap, 0) ? GOLD : 'rgba(255,255,255,0.22)';
    ctx.fill();
  }
  fitLabel(ctx, formatTime(r.time), 302, 40, 30, '#ffffff', { align: 'right', maxWidth: 130, weight: 800 });
  if (best) fitLabel(ctx, `${strings.best} ${formatTime(best)}`, 302, 72, 14, '#ffe08a', { align: 'right', maxWidth: 130 });
  drawMinimap(ctx, s);
  if (r.karts.length > 1) drawPosition(ctx, strings, me.place, r.karts.length, floor);
  drawBoost(ctx, strings, me, floor, r.karts.length > 1 ? 144 : 24, time, reduced);
  if (r.boxes.length) drawItemSlot(ctx, strings, me, usable, touch ? layout.item : { x: W - 130, y: floor - 118, w: 106, h: 106 });
  if (touch && s.status === 'racing') {
    drawTouchButton(ctx, layout.drift, strings.touchDrift, 'drift');
    drawTouchButton(ctx, layout.brake, strings.touchBrake, 'brake');
    // steering chevrons at the edges show where to press
    for (const [x, d] of [[34, -1], [W - 34, 1]]) polygon(ctx, [[x + d * 18, 300], [x - d * 12, 270], [x - d * 12, 330]], 'rgba(255,255,255,0.45)');
  }
  drawEffects(ctx, me);
  if (r.shells.some((sh) => sh.kind === 'winged' && sh.target === 'player')) drawDanger(ctx, strings, time, reduced);
  drawCountdown(ctx, strings, r);
}

export function drawMute(ctx, b, muted) {
  glass(ctx, b.x, b.y, b.w, b.h, 14);
  const x = b.x + b.w / 2 - 7;
  const y = b.y + b.h / 2;
  polygon(ctx, [[x - 6, y - 5], [x, y - 5], [x + 8, y - 12], [x + 8, y + 12], [x, y + 5], [x - 6, y + 5]], '#ffffff');
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = muted ? '#ff8fa8' : '#ffffff';
  ctx.beginPath();
  if (muted) {
    ctx.moveTo(x + 13, y - 6); ctx.lineTo(x + 23, y + 6);
    ctx.moveTo(x + 23, y - 6); ctx.lineTo(x + 13, y + 6);
  } else {
    ctx.arc(x + 9, y, 7, -0.9, 0.9);
    ctx.moveTo(x + 9 + Math.cos(-0.9) * 13, y + Math.sin(-0.9) * 13);
    ctx.arc(x + 9, y, 13, -0.9, 0.9);
  }
  ctx.stroke();
}

// ---- Overlays ----

const PODIUM = [{ place: 2, x: 662, h: 72, fill: '#c9d6ea' }, { place: 1, x: 764, h: 118, fill: '#ffd23f' }, { place: 3, x: 866, h: 48, fill: '#e59a5c' }];
const CONFETTI = ['#ff5fa8', '#ffd23f', '#4fd2ff', '#7be06a', '#c08aff'];

function drawConfetti(ctx, time, reduced) {
  for (let i = 0; i < 70; i += 1) {
    const x = pseudo(i) * W + (reduced ? 0 : Math.sin(time * 1.5 + i) * 10);
    const y = reduced ? pseudo(i + 100) * H : (pseudo(i + 100) * H + time * (30 + pseudo(i + 7) * 40)) % H;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(i + (reduced ? 0 : time * (1 + pseudo(i + 3))));
    ctx.fillStyle = CONFETTI[i % CONFETTI.length];
    ctx.fillRect(-5, -2.5, 10, 5);
    ctx.restore();
  }
}

function drawBadge(ctx, strings, x, y) {
  baker.draw(ctx, 'badge', x - 130, y - 26, 260, 52, (g) => drawPanel(g, 0, 0, 260, 52, { r: 26, top: '#fff3a0', bottom: '#ffbf1f', stroke: '#8a4a00', line: 3 }), 22);
  star(ctx, x - 106, y, 13, '#c5167a');
  star(ctx, x + 106, y, 13, '#c5167a');
  fitLabel(ctx, strings.newRecord, x, y + 1, 25, INK, { maxWidth: 178, weight: 900, font: DISPLAY_FONT });
}

// view: { strings, lg, looks, time, reduced, rows (the table: of the race, or of the cup when it is over), flags, bestAtStart }
export function drawResults(ctx, s, { strings, lg, looks, sheets, time, reduced, rows, flags, bestAtStart }) {
  const r = s.race;
  baker.draw(ctx, `results:${s.mode}`, 0, 0, W, H, (g) => {
    g.fillStyle = vertical(g, 0, H, [[0, 'rgba(52,20,104,0.9)'], [1, 'rgba(120,24,104,0.82)']]);
    g.fillRect(0, 0, W, H);
    const cx = s.mode !== 'trial' ? 764 : W / 2;
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * TAU;
      polygon(g, [[cx, 250], [cx + Math.cos(a) * 900, 250 + Math.sin(a) * 900], [cx + Math.cos(a + 0.17) * 900, 250 + Math.sin(a + 0.17) * 900]], 'rgba(255,220,240,0.07)');
    }
  });
  drawConfetti(ctx, time, reduced);
  const won = s.cup?.done && rows[0].player;
  const title = s.cup?.done ? (won ? strings.cupWon : strings.cupDone).replace('{cup}', cupById(s.cup.id).name[lg]) : strings.finished;
  drawTitle(ctx, title, W / 2, 46, 42, { bottom: '#ffd23f', maxWidth: 560 });
  const { cup } = s;
  if (s.mode !== 'trial') {
    fitLabel(ctx, cup ? `${cupById(cup.id).name[lg]}${cup.done ? '' : ` · ${strings.race} ${cup.race + 1}/${RACES}`}` : strings.standingsTitle, 46, 96, 21, '#ffd0ea', { align: 'left', maxWidth: 420, weight: 800 });
    rows.forEach((row, i) => {
      const y = 114 + i * 68;
      const racer = racers.get(row.racerId);
      baker.draw(ctx, `row:${row.player}`, 40, y, 540, 58, (g) => drawPanel(g, 0, 0, 540, 58, row.player ? { r: 16, top: '#fff6c8', bottom: '#ffdf70', stroke: '#c5167a', line: 4 } : { r: 16, top: '#ffffff', bottom: '#e8dcff' }), 22);
      const [, medal] = PLACE_FILL[Math.min(3, row.place - 1)];
      disc(ctx, 74, y + 29, 20, medal, INK, 2);
      fitLabel(ctx, String(row.place), 74, y + 30, 25, INK, { weight: 900, font: DISPLAY_FONT });
      petAt(ctx, racer.characterId, 126, y + 29, 22, { look: looks[racer.characterId], sheets });
      fitLabel(ctx, racer.name[lg], 156, y + 21, 22, INK, { align: 'left', maxWidth: 170, weight: 900, font: DISPLAY_FONT });
      fitLabel(ctx, vehicles.get(row.vehicleType).name[lg], 156, y + 43, 15, SOFT, { align: 'left', maxWidth: 170 });
      const total = cup && `${cup.points[row.id] ?? 0} ${strings.points}`;
      if (!cup) fitLabel(ctx, row.finished ? formatTime(row.time) : '—', 560, y + 30, 27, INK, { align: 'right', maxWidth: 200, weight: 800 });
      else if (cup.done) fitLabel(ctx, total, 560, y + 30, 27, INK, { align: 'right', maxWidth: 200, weight: 900 });
      else {
        fitLabel(ctx, `+${cup.gained[row.id] ?? 0}`, 420, y + 30, 27, '#1f7a3c', { align: 'right', maxWidth: 70, weight: 900 });
        fitLabel(ctx, total, 560, y + 30, 21, INK, { align: 'right', maxWidth: 124, weight: 800 });
      }
    });
    fitLabel(ctx, strings.podiumTitle, 764, 96, 22, '#ffd0ea', { maxWidth: 300, weight: 800 });
    const base = 392;
    const top3 = Object.fromEntries(rows.slice(0, 3).map((row) => [row.place, row]));
    baker.draw(ctx, 'podium', 610, base - 140, 308, 156, (g) => {
      for (const blk of PODIUM) {
        const x = blk.x - 610;
        const top = 140 - blk.h;
        g.fillStyle = 'rgba(10,0,30,0.35)';
        g.fillRect(x - 46, 138, 104, 12);
        g.fillStyle = vertical(g, top, 140, [[0, blk.fill], [1, '#8a5a8a']]);
        g.fillRect(x - 46, top, 92, blk.h);
        polygon(g, [[x - 46, top], [x - 34, top - 11], [x + 58, top - 11], [x + 46, top]], '#fff6e0');
        polygon(g, [[x + 46, top], [x + 58, top - 11], [x + 58, 129], [x + 46, 140]], 'rgba(60,20,70,0.55)');
        drawTitle(g, String(blk.place), x, 140 - blk.h / 2 + 2, Math.min(34, blk.h * 0.6), { rim: '#4a2060' });
      }
    });
    for (const blk of PODIUM) {
      const row = top3[blk.place];
      if (!row) continue;
      const hop = !reduced && blk.place === 1 ? Math.abs(Math.sin(time * 4)) * 8 : 0;
      const id = racers.get(row.racerId).characterId;
      const twirl = !reduced && blk.place === 1 && time % 4 < 1.2 ? Math.floor(((time % 4) / 1.2) * VIEWS) : 0; // the winner turns round for joy
      petAt(ctx, id, blk.x + 6, base - blk.h - 40 - hop, 36, { look: looks[id], sheets, view: (FRONT + twirl) % VIEWS, time: reduced ? 0 : time });
    }
    const mine = cup?.done ? rows.find((row) => row.player).place : 0;
    if (mine >= 1 && mine <= 3) medalAt(ctx, 764, 456, 32, mine);
    else if (cup?.done) { /* no medal this time: the button offers another go */ } else if (flags.newRecord) drawBadge(ctx, strings, 764, 436);
    else if (bestAtStart !== null) drawHint(ctx, `${strings.best}: ${formatTime(s.best.race[r.trackId])}`, 764, 436, { size: 18 });
  } else {
    baker.draw(ctx, 'trial', 250, 100, 460, 320, (g) => drawPanel(g, 0, 0, 460, 320, { r: 26, top: '#ffffff', bottom: '#eadcff', stroke: GOLD, line: 5 }), 24);
    fitLabel(ctx, strings.time, W / 2, 138, 24, SOFT);
    drawTitle(ctx, formatTime(r.result.time), W / 2, 202, 74, { top: '#ff6ab4', bottom: '#c5167a', rim: '#ffffff', maxWidth: 400 });
    fitLabel(ctx, `${strings.best}: ${formatTime(s.best.trial[r.trackId])}`, W / 2, 272, 28, INK, { weight: 800 });
    petAt(ctx, racers.get(s.racerId).characterId, W / 2, 350, 42, { look: looks[racers.get(s.racerId).characterId], sheets, time: reduced ? 0 : time });
    if (flags.newRecord) drawBadge(ctx, strings, W / 2, 440);
  }
  const at = s.mode === 'trial' ? TRIAL_RESULT : RESULT;
  const main = !cup ? strings.again : cup.done ? strings.otherCup : cup.race === RACES - 1 ? strings.seeCup : strings.nextRace;
  if (!cup?.done) drawButton(ctx, at.choose.x, at.choose.y, at.choose.w, at.choose.h, strings.chooseAgain, { color: '#5b3fc4', size: 24 });
  drawButton(ctx, at.again.x, at.again.y, at.again.w, at.again.h, `${main}  ▶`, { color: '#d11a80', size: 27 });
}
