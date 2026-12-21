// Style Chests: drawing and input. Rules live in logic.js, layout/timing in view.js; strings come from data-strings on #game.
// Static art (backdrop, shelf, chests, slot frames, dog portraits, glows) is painted once into small canvases and blitted:
// the frame loop creates no gradients. Nothing here is exported: the page imports the module and `start()` runs.
import { circle, sparkle, stops } from '../dog.js';
import { characters } from '../characters/index.js';
import { bindPause, drawPauseOverlay } from '../pause.js';
import { getStorage, loadLooks, saveLook, DOGS } from '../look.js';
import { easeOutBack, easeOutCubic, addTrauma, decayTrauma, shakeOffset, reducedMotion } from '../feel.js';
import { measureReserve, measureReserveBottom } from '../safe-area.js';
import { createInputMode } from '../input-mode.js';
import { SLOTS, DEFAULTS, DEFAULT_BACKDROP, PIECE_BY_ID, THEMES, TIERS, TIER_ORDER, PITY, BRILLOS_PER_TICKET } from './data.js';
import { canOpen, rollChest, tierValueHint, refill, nextFreeIn, ownedBySlot, collectionByKind, performShow, nextTheme, isComplete, breakdown, sceneFor } from './logic.js';
import { createSceneCache } from './scenes.js';
import { createSave } from './save.js';
import { voicesFor, busOf, masterGain, dbToGain, canStartVoice, activeAt, resultCues, meterCross } from './sound.js';
import {
  W, H, VIEWS, controlUnits, fill, buildControls, hitControl, moveFocus, cycleOption, stepCounter, approach, pityLeft, tapReset,
  floatAt, countersGeometry, REVEAL, revealAt, revealReady, formatClock, chestsLayout, collectionLayout, runwayLayout, meterFill, slotBadge, juryText, juryLines, revealLayout, resultLayout, selectLayout, frame, oddsLine,
  revealKind, themeForScene, sceneTag, progressLine, sceneFade, juryLook, ticketsTone, resultLines,
} from './view.js';

const MAX_DT = 0.05;
const PINK = '#e0218a';
const INK = '#5a2a6a';
const FONT = 'system-ui, sans-serif';
const lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es';
const RARITY_COLOR = { common: '#4aa8e8', rare: '#9a5cf0', magic: '#f5a800' };
const SPARK_COLORS = { common: ['#ffffff', '#9fd8ff', '#ffd23f'], rare: ['#ffffff', '#d9b8ff', '#ff7cc4', '#7fd6ff'], magic: ['#ffffff', '#ffe27a', '#ffc400', '#ffb3e0', '#c8f0ff'] };
const PALETTES = {
  neutral: { body: '#ff9ad0', lid: '#ff6fb5', band: '#ffd23f', edge: '#b2276f' },
  silver: { body: '#c4d0e0', lid: '#8fa3bf', band: '#f4f8ff', edge: '#3f4f6b' },
  gold: { body: '#ffd84a', lid: '#f2a900', band: '#fff2a8', edge: '#6b3d00' },
  common: { body: '#8fd3ff', lid: '#5ab8f0', band: '#ffffff', edge: '#2a74a8' },
  rare: { body: '#c79bff', lid: '#a06bff', band: '#ffe0f5', edge: '#5f2fb0' },
  magic: { body: '#ffd23f', lid: '#ffb300', band: '#fff6c2', edge: '#a86a00' },
};

// ---- Canvas helpers ----
function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'center', maxWidth) {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (maxWidth) ctx.fillText(str, x, y, maxWidth);
  else ctx.fillText(str, x, y);
}

function panel(ctx, x, y, w, h, fillStyle = 'rgba(255,255,255,0.78)', stroke = 'rgba(224,33,138,0.35)') {
  roundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// A translucent plate behind text drawn over a scene, so every scene (the night too) stays readable.
function plate(ctx, r, alpha = 0.66) {
  roundRect(ctx, r.x, r.y, r.w, r.h, Math.min(14, r.h / 2));
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.fill();
}

// A padlock drawn with primitives (no emoji): shackle, body and keyhole; `u` scales it (1 = about 12 units wide).
function padlock(ctx, cx, cy, u, color) {
  ctx.beginPath();
  ctx.arc(cx, cy - 2 * u, 4.5 * u, Math.PI, 0);
  ctx.lineWidth = 2.5 * u;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.stroke();
  roundRect(ctx, cx - 6.5 * u, cy - 2 * u, 13 * u, 10.5 * u, 2.5 * u);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy + 2.6 * u, 1.7 * u, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

function star(ctx, cx, cy, size, on) {
  ctx.beginPath();
  for (let k = 0; k < 10; k += 1) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const r = (k % 2 ? 0.22 : 0.5) * size;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = on ? '#ffc400' : 'rgba(120,90,160,0.25)';
  ctx.fill();
  ctx.strokeStyle = on ? '#b57f00' : 'rgba(120,90,160,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

// ---- Cached sprites: painted once, blitted every frame (no per-frame gradients) ----
const sprites = new Map(); // the fixed art: backdrop, chests, glows, shelf, frames. Never evicted.
const portraits = new Map(); // dog portraits (one per look and size): least recently used goes first
const PORTRAIT_CAP = 80;
function sprite(key, w, h, paint, cache = sprites) {
  let c = cache.get(key);
  if (c) {
    if (cache === portraits) { cache.delete(key); cache.set(key, c); }
    return c;
  }
  c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  paint(c.getContext('2d'), c.width, c.height);
  if (cache === portraits && cache.size >= PORTRAIT_CAP) cache.delete(cache.keys().next().value);
  cache.set(key, c);
  return c;
}

function backdrop() {
  return sprite('backdrop', W, H, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, H);
    stops(sky, [[0, '#c9ecff'], [0.55, '#f1ddff'], [1, '#ffe3f3']]);
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    const bands = ['#ff9fc4', '#ffd0a0', '#fff3a0', '#b4f2c0', '#a8dcff', '#d0b4ff'];
    g.lineWidth = 14;
    bands.forEach((c, i) => {
      g.strokeStyle = c;
      g.globalAlpha = 0.35;
      g.beginPath();
      g.arc(W / 2, H + 120, 560 - i * 14, Math.PI, 0);
      g.stroke();
    });
    g.globalAlpha = 1;
    for (let i = 0; i < 16; i += 1) sparkle(g, (i * 211) % W, (i * 97) % H, 5 + (i % 3) * 3, 'rgba(255,255,255,0.7)');
  });
}

// The six scenes: each is baked LAZILY the first time it is needed, at most one per frame (sceneCache.beginFrame in the loop), then reused.
// `sceneImage` is null while a scene waits for its bake slot; callers fall back to the default stage for that frame.
const sceneCache = createSceneCache({ makeCanvas: () => document.createElement('canvas') });
const sceneImage = (id) => (id === DEFAULT_BACKDROP ? backdrop() : sceneCache.get(id));
// A mini picture of a baked scene (cover-cropped to w x h), painted once per size.
function sceneThumb(id, w, h) {
  const full = sceneCache.get(id);
  if (!full) return null;
  return sprite(`scene-thumb:${id}:${Math.round(w)}x${Math.round(h)}`, w, h, (g, cw, ch) => {
    const srcH = Math.min(full.height, (full.width * ch) / cw);
    const srcW = (srcH * cw) / ch;
    g.imageSmoothingQuality = 'high';
    g.drawImage(full, (full.width - srcW) / 2, (full.height - srcH) / 2, srcW, srcH, 0, 0, cw, ch);
  });
}

function glowSprite(rgb) {
  return sprite(`glow:${rgb}`, 256, 256, (g) => {
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    stops(grad, [[0, `rgba(${rgb},0.9)`], [0.5, `rgba(${rgb},0.35)`], [1, `rgba(${rgb},0)`]]);
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
  });
}
const TIER_PALETTE = { wood: 'neutral', silver: 'silver', gold: 'gold' };
const TIER_ACCENT = { wood: '#e0218a', silver: '#6f86a8', gold: '#d99a00' };
const GLOW_RGB = { common: '120,200,255', rare: '190,140,255', magic: '255,205,60' };

// A chest is two sprites: a base (200x110, body top at y=20) and a lid (200x80, flat bottom) per palette.
function chestSprites(name) {
  const p = PALETTES[name];
  const base = sprite(`chest-base:${name}`, 200, 110, (g) => {
    const grad = g.createLinearGradient(0, 20, 0, 110);
    stops(grad, [[0, p.body], [1, p.lid]]);
    roundRect(g, 10, 20, 180, 88, 12);
    g.fillStyle = grad;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = p.edge;
    g.stroke();
    g.fillStyle = p.band;
    g.fillRect(36, 20, 14, 88);
    g.fillRect(150, 20, 14, 88);
    g.strokeStyle = p.edge;
    g.lineWidth = 2;
    g.strokeRect(36, 20, 14, 88);
    g.strokeRect(150, 20, 14, 88);
  });
  const lid = sprite(`chest-lid:${name}`, 200, 80, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 80);
    stops(grad, [[0, p.body], [1, p.lid]]);
    g.beginPath();
    g.moveTo(10, 80);
    g.lineTo(10, 46);
    g.quadraticCurveTo(10, 6, 100, 6);
    g.quadraticCurveTo(190, 6, 190, 46);
    g.lineTo(190, 80);
    g.closePath();
    g.fillStyle = grad;
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = p.edge;
    g.stroke();
    g.fillStyle = p.band;
    g.fillRect(36, 14, 14, 66);
    g.fillRect(150, 14, 14, 66);
    circle(g, 100, 74, 14, '#ffd23f'); // the lock
    g.lineWidth = 3;
    g.strokeStyle = '#a86a00';
    g.beginPath();
    g.arc(100, 74, 14, 0, Math.PI * 2);
    g.stroke();
    sparkle(g, 94, 68, 5, '#ffffff');
  });
  return { base, lid };
}

// lid 0 = shut, 1 = open (it may overshoot); squash < 1 presses the chest down. `open` lights the inside.
function drawChest(ctx, paletteName, cx, bottom, scale, lid = 0, squash = 1, open = false) {
  const { base, lid: lidSprite } = chestSprites(paletteName);
  ctx.save();
  ctx.translate(cx, bottom);
  ctx.scale(scale * (1 + (1 - squash) * 0.8), scale * squash);
  ctx.drawImage(base, -100, -110);
  if (open && lid > 0.05) {
    ctx.globalAlpha = Math.min(1, lid);
    ctx.drawImage(glowSprite(GLOW_RGB[paletteName] ?? '255,255,255'), -90, -190, 180, 120);
    ctx.globalAlpha = 1;
  }
  ctx.translate(-90, -90 - lid * 8);
  ctx.rotate(-lid * 0.62);
  ctx.drawImage(lidSprite, -10, -80);
  ctx.restore();
}

function shelfSprite(w, h) {
  return sprite(`shelf:${Math.round(w)}x${Math.round(h)}`, w, h, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    stops(grad, [[0, '#e8b98a'], [1, '#b87f52']]);
    roundRect(g, 0, 0, w, h, 8);
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = '#8a5a34';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(8, 4, w - 16, 3);
  });
}

// The cost plate under a chest (pre-rendered once per tier and size; the text is drawn on top each frame).
function plateSprite(tier, w, h) {
  return sprite(`plate:${tier}:${Math.round(w)}x${Math.round(h)}`, w + 4, h + 4, (g) => {
    g.translate(2, 2);
    roundRect(g, 0, 0, w, h, h / 2);
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = TIER_ACCENT[tier];
    g.stroke();
  });
}

// The dog wearing `look`, painted once per (dog, look, radius). Not animated: callers bob and scale it.
function dogSprite(dog, look, r) {
  const radius = Math.max(4, Math.round(r));
  const key = `dog:${dog}:${SLOTS.map((s) => look[s]).join('/')}:${radius}`;
  const size = radius * 2.9;
  return sprite(key, size, size, (g) => characters.drawFitted(g, dog, size / 2, size / 2 + radius * 0.05, radius, 0, look), portraits);
}
function silhouetteSprite(dog, look, r) {
  const radius = Math.max(4, Math.round(r));
  const key = `sil:${dog}:${SLOTS.map((s) => look[s]).join('/')}:${radius}`;
  const size = radius * 2.9;
  return sprite(key, size, size, (g) => {
    g.drawImage(dogSprite(dog, look, radius), 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#8b72ad';
    g.fillRect(0, 0, size, size);
  }, portraits);
}
function drawDog(ctx, dog, look, cx, cy, r, scale = 1, dy = 0) {
  const s = dogSprite(dog, look, r);
  ctx.drawImage(s, cx - (s.width * scale) / 2, cy + dy - (s.height * scale) / 2, s.width * scale, s.height * scale);
}
const withPiece = (slot, option) => ({ ...DEFAULTS, [slot]: option });

// Rarity border of a collection cell or picker (a pre-rendered slot frame).
function slotFrame(w, h, color, owned) {
  return sprite(`frame:${Math.round(w)}x${Math.round(h)}:${color}:${owned}`, w + 8, h + 8, (g) => {
    g.translate(4, 4);
    roundRect(g, 0, 0, w, h, 14);
    g.fillStyle = owned ? 'rgba(255,255,255,0.92)' : 'rgba(235,225,248,0.75)';
    g.fill();
    g.lineWidth = owned ? 4 : 2;
    g.strokeStyle = color;
    g.stroke();
  });
}

// The jury meter's empty track (pre-rendered once per size; the fill and ticks are plain fills each frame).
function meterTrack(w, h) {
  return sprite(`meter:${Math.round(w)}x${Math.round(h)}`, w + 4, h + 4, (g) => {
    g.translate(2, 2);
    roundRect(g, 0, 0, w, h, h / 2);
    g.fillStyle = 'rgba(120,90,160,0.18)';
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(120,90,160,0.55)';
    g.stroke();
  });
}

function drawFocus(ctx, c, time) {
  const pad = 5 + Math.sin(time * 6) * 1.2;
  ctx.save();
  roundRect(ctx, c.x - pad, c.y - pad, c.w + pad * 2, c.h + pad * 2, 18);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 6]);
  ctx.strokeStyle = '#2b1a6b';
  ctx.stroke();
  ctx.restore();
}

function button(ctx, c, label, ui, opts = {}) {
  const down = ui.pressed === c.id;
  const cx = c.x + c.w / 2;
  const cy = c.y + c.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  const s = down ? 0.96 : 1;
  ctx.scale(s, s);
  ctx.translate(-cx, -cy);
  roundRect(ctx, c.x, c.y, c.w, c.h, Math.min(18, c.h / 2));
  ctx.fillStyle = opts.primary ? PINK : opts.active ? '#ffe3f3' : 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = opts.primary ? '#a8135f' : PINK;
  ctx.stroke();
  text(ctx, label, cx, cy, opts.size ?? 20, opts.primary ? '#ffffff' : opts.warn ? '#b3261e' : INK, 'center', c.w - 16);
  ctx.restore();
  if (ui.showFocus && ui.focus === c.id) drawFocus(ctx, c, ui.clock);
}

// ---- Sound: the Web Audio graph. The voices (pitch, length, level) are data in sound.js. ----
// Created on the first tap or key: voice -> bus (sfx or ui) -> master gain (the mute) -> limiter at -6 dB -> speakers.
function createAudio(muted) {
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = masterGain(muted);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    const buses = { sfx: ctx.createGain(), ui: ctx.createGain() };
    buses.sfx.gain.value = 1;
    buses.ui.gain.value = dbToGain(-2); // small interface sounds sit a little under the rewards
    buses.sfx.connect(master);
    buses.ui.connect(master);
    return { ctx, master, buses, live: [] };
  } catch {
    return null;
  }
}

// One oscillator with a quick attack and an exponential release (no clicks).
function playVoice(audio, bus, v, at) {
  const { ctx } = audio;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = v.wave;
  osc.frequency.setValueAtTime(v.freq, at);
  if (v.slideTo) osc.frequency.exponentialRampToValueAtTime(v.slideTo, at + v.dur * 0.9);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(dbToGain(v.gainDb), at + Math.min(0.01, v.dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, at + v.dur);
  osc.connect(g);
  g.connect(bus);
  osc.start(at);
  osc.stop(at + v.dur + 0.03);
}

// Schedules every voice of an event; a voice that would be the 7th sounding at its start is dropped.
function playEvent(audio, bus, event, opts) {
  const { ctx } = audio;
  const now = ctx.currentTime;
  audio.live = audio.live.filter((v) => v.start + v.dur > now);
  const base = now + 0.01 + (opts.delay ?? 0);
  for (const v of voicesFor(event, opts)) {
    const at = base + v.start;
    if (!canStartVoice(activeAt(audio.live, at))) continue;
    audio.live.push({ start: at, dur: v.dur });
    playVoice(audio, audio.buses[bus], v, at);
  }
}

// The mute button: a speaker with sound waves, or with a slash when muted (drawn, no emoji fonts).
function drawSpeaker(ctx, c, muted) {
  const u = Math.min(c.w, c.h) / 44;
  ctx.save();
  ctx.translate(c.x + c.w / 2 - 3 * u, c.y + c.h / 2);
  ctx.scale(u, u);
  ctx.beginPath();
  ctx.moveTo(-11, -5);
  ctx.lineTo(-5, -5);
  ctx.lineTo(3, -12);
  ctx.lineTo(3, 12);
  ctx.lineTo(-5, 5);
  ctx.lineTo(-11, 5);
  ctx.closePath();
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  if (!muted) {
    for (const r of [7, 13]) {
      ctx.beginPath();
      ctx.arc(3, 0, r, -0.85, 0.85);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(16, 14);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#b3261e';
    ctx.stroke();
  }
  ctx.restore();
}

// ---- Particles and floating text ----
function spawn(fx, x, y, count, speed, rarity, random = Math.random, gravity = 260) {
  const colors = SPARK_COLORS[rarity] ?? SPARK_COLORS.common;
  for (let i = 0; i < count && fx.particles.length < 140; i += 1) {
    const a = random() * Math.PI * 2;
    const v = speed * (0.35 + random() * 0.65);
    fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25, age: 0, life: 0.7 + random() * 0.5, size: 5 + random() * 6, color: colors[i % colors.length], gravity });
  }
}
function stepFx(fx, dt) {
  for (const p of fx.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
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
    const { alpha, rise } = floatAt(f.age, f.life, reduced);
    ctx.globalAlpha = alpha;
    text(ctx, f.text, f.x, f.y - rise, 26, f.color ?? PINK, 'center', 320);
  }
  ctx.globalAlpha = 1;
}

// ---- The game ----
function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const inputMode = createInputMode(document);
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const save = createSave(storage);
  const looks = loadLooks(storage); // the shared look of each dog, only for the select portraits
  let state = refill(save.load(), Date.now()); // time away counts
  let reduced = reducedMotion();

  const ui = {
    screen: 'select', view: 'chests', focus: null, showFocus: false, pressed: null, clock: 0, paused: false,
    chosen: Math.max(0, DOGS.indexOf(state.dog)), look: { ...DEFAULTS }, themeId: nextTheme(state),
    reveal: null, result: null, armedUntil: 0, toast: null, reserve: 0, reserveBottom: 0, ts: 44,
  };
  let fx = { particles: [], floats: [] };
  const shown = { meter: 0, tickets: state.tickets, brillos: state.brillos, pity: pityLeft(state).fraction, ticketPulse: 0, brilloPulse: 0 };
  const pop = { slots: Object.fromEntries(SLOTS.map((s) => [s, 0])), chests: [0, 0, 0] }; // 1 -> 0
  let trauma = 0;
  let controls = [];
  let audio = null; // created on the first gesture (browsers keep audio locked until then)
  let tapCount = 0;
  let meterPrev = { theme: null, score: 0 };
  let fade = { id: DEFAULT_BACKDROP, from: DEFAULT_BACKDROP, k: 1 }; // the Runway background: the scene shown and the one fading out
  const liveLook = () => juryLook(ui.look, sceneFor(state, ui.themeId)); // the look the jury scores: with the theme's own scene when owned
  const baseLabel = canvas.getAttribute('aria-label') ?? '';

  const say = (message, seconds = 3) => { ui.toast = { text: message, until: ui.clock + seconds }; };
  const persist = () => { if (!save.save(state) && !save.persistent) say(strings.storageOff, 5); };
  const pieceName = (id) => strings.pieces[id] ?? id;
  const modal = () => (ui.reveal && revealAt(ui.reveal.roll.rarity, ui.reveal.t, reduced).phase !== 'anticipate' ? 'reveal' : ui.result ? 'result' : null);
  const locked = () => ui.reveal !== null && !revealReady(ui.reveal.roll.rarity, ui.reveal.t, reduced);
  const isPaused = () => ui.screen === 'game' && ui.paused;
  // Audio follows the pause and the hidden tab: suspended while frozen, resumed only when nothing holds it.
  const suspendAudio = () => { try { audio?.ctx.suspend?.()?.catch?.(() => {}); } catch { /* already closed */ } };
  const wakeAudio = () => {
    if (!audio || audio.ctx.state !== 'suspended' || isPaused() || document.visibilityState === 'hidden') return;
    try { audio.ctx.resume?.()?.catch?.(() => {}); } catch { /* blocked until a gesture */ }
  };
  const unlockAudio = () => { // called from a pointer or key gesture
    if (!audio) audio = createAudio(state.muted);
    wakeAudio();
  };
  const play = (event, opts = {}) => { // silent while muted, paused or before the first gesture
    if (!audio || state.muted || isPaused()) return;
    wakeAudio();
    playEvent(audio, busOf(event), event, opts);
  };
  const tapSound = () => { play('tap', { variant: tapCount % 3 }); tapCount += 1; };
  const soundLabel = () => (state.muted ? strings.soundOff : strings.soundOn);
  const describeSound = () => canvas.setAttribute('aria-label', `${baseLabel}. ${soundLabel()}`);
  const setMuted = (muted) => {
    state = { ...state, muted };
    persist();
    if (audio) {
      const gain = audio.master.gain;
      if (gain.setTargetAtTime) gain.setTargetAtTime(masterGain(muted), audio.ctx.currentTime, 0.015);
      else gain.value = masterGain(muted);
    }
    describeSound();
    say(soundLabel(), 1.6);
  };
  const toggleMute = () => {
    unlockAudio();
    setMuted(!state.muted);
    tapSound(); // heard only when the sound is now on
  };
  describeSound();
  const pause = () => { if (ui.screen === 'game') { ui.paused = true; ui.pressed = null; suspendAudio(); pauseBinding.sync(); } };
  const resume = () => { ui.paused = false; wakeAudio(); pauseBinding.sync(); };
  const pauseBinding = bindPause({ container: root, isPaused, pause, resume });

  const setView = (view) => {
    if (!VIEWS.includes(view) || ui.reveal || ui.result) return;
    if (ui.view !== view) play('tab');
    ui.view = view;
    ui.focus = `tab:${view}`;
  };
  const resetCounters = () => {
    shown.tickets = state.tickets;
    shown.brillos = state.brillos;
    shown.pity = pityLeft(state).fraction;
  };

  const openChest = (i) => {
    const tier = TIER_ORDER[i];
    if (!canOpen(state, tier)) {
      pop.chests[i] = 1;
      const missing = TIERS[tier].cost - state.tickets;
      say(missing === 1 ? strings.needTicket : fill(strings.needTickets, { n: missing }), 2.5);
      play('error');
      return;
    }
    const prev = { brillos: state.brillos, pity: pityLeft(state).fraction };
    const roll = rollChest(state, Math.random, tier);
    state = roll.state;
    persist();
    ui.reveal = { chest: i, roll, t: 0, popped: false, prev };
    ui.focus = null;
    if (!reduced) play('shake'); // the wobble belongs to the anticipation, which reduced motion skips
  };
  const afterPop = (layout) => {
    const { roll } = ui.reveal;
    ui.reveal.popped = true;
    const spec = REVEAL.rarity[roll.rarity];
    trauma = reduced ? 0 : addTrauma(trauma, spec.trauma);
    const spot = revealKind(roll.piece) === 'scene' ? layout.scene.dog : layout.dog;
    if (!reduced) spawn(fx, spot.cx, spot.cy - spot.r * 0.3, spec.burst, 330, roll.rarity);
    play(`reveal_${roll.rarity}`);
    if (roll.duplicate) play('duplicate', { delay: 0.3 });
    if (roll.ticketsFromBrillos > 0) play('brillos_ticket', { delay: 0.6 });
    const c = frame({ ts: ui.ts, right: W - Math.max(20, ui.reserve) }).counters;
    if (roll.brillosGained > 0) {
      fx.floats.push({ x: layout.text.x, y: layout.text.top + 118, age: 0, life: 1.4, text: fill(strings.brillosPlus, { n: roll.brillosGained }), color: RARITY_COLOR[roll.rarity] });
      fx.floats.push({ x: c.x + c.w - 70, y: c.y + c.h / 2 + 18, age: 0, life: 1.2, text: fill(strings.brillosPlus, { n: roll.brillosGained }) });
    }
    if (roll.ticketsFromBrillos > 0) fx.floats.push({ x: c.x + 70, y: c.y + c.h / 2 + 18, age: 0, life: 1.4, text: `+${roll.ticketsFromBrillos}`, color: '#2e8b3d' });
  };

  const activate = (id) => {
    if (id === 'mute') return toggleMute();
    if (ui.screen === 'select') {
      const dog = id.slice(4);
      ui.chosen = DOGS.indexOf(dog);
      state = { ...state, dog };
      persist();
      ui.screen = 'game';
      ui.view = 'chests';
      ui.focus = null;
      ui.look = { ...DEFAULTS };
      ui.themeId = nextTheme(state);
      resetCounters();
      return;
    }
    if (id.startsWith('tab:')) return setView(id.slice(4));
    if (id.startsWith('chest:')) return openChest(Number(id.slice(6)));
    if (id === 'goRunway') return setView('runway');
    if (id === 'continue') { ui.reveal = null; ui.focus = null; return; }
    if (id === 'equip') {
      const piece = ui.reveal.roll.piece;
      if (revealKind(piece) === 'scene') ui.themeId = themeForScene(piece.option) ?? ui.themeId; // 'Ver en la pasarela': that theme's runway
      else {
        ui.look = { ...ui.look, [piece.slot]: piece.option };
        pop.slots[piece.slot] = 1;
      }
      play('equip');
      ui.reveal = null;
      ui.view = 'runway';
      ui.focus = null;
      return;
    }
    if (id === 'changeDog') { ui.screen = 'select'; ui.paused = false; ui.focus = null; ui.armedUntil = 0; return; }
    if (id === 'reset') {
      const r = tapReset(ui.armedUntil, ui.clock * 1000);
      ui.armedUntil = r.armedUntil;
      if (r.fire) {
        state = save.reset();
        ui.look = { ...DEFAULTS };
        ui.themeId = nextTheme(state);
        resetCounters();
      }
      return;
    }
    if (id.startsWith('prev:') || id.startsWith('next:')) {
      const slot = id.slice(5);
      ui.look = { ...ui.look, [slot]: cycleOption(ownedBySlot(state)[slot], ui.look[slot], id.startsWith('prev:') ? -1 : 1) };
      pop.slots[slot] = 1;
      return;
    }
    if (id === 'show') {
      const r = performShow(state, ui.themeId, ui.look);
      if (r.error) return;
      state = r.state;
      persist();
      ui.result = { ...r, theme: ui.themeId, t: 0, saved: false, counted: 0, cues: resultCues(r.stars), cued: 0 };
      ui.focus = null;
      if (!reduced) spawn(fx, 480, 200, r.stars * 10, 300, r.stars === 3 ? 'magic' : 'rare');
      return;
    }
    if (id === 'useLook') {
      if (saveLook(storage, state.dog, ui.look)) { ui.result.saved = true; play('equip'); }
      else say(strings.storageOff, 4);
      return;
    }
    if (id === 'nextTheme') { ui.themeId = nextTheme(state, ui.themeId); ui.result = null; ui.focus = null; }
  };

  const defaultFocus = () => (controls.find((c) => !c.id.startsWith('tab:')) ?? controls[0])?.id ?? null;
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    unlockAudio();
    if (k === 'm') {
      toggleMute();
      return;
    }
    if (k === 'p') {
      if (isPaused()) resume();
      else pause();
      return;
    }
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    const dirs = { arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down' };
    const numberView = ui.screen === 'game' && !modal() && !ui.reveal ? VIEWS[Number(k) - 1] : undefined;
    if (!(k in dirs) && k !== 'enter' && k !== ' ' && !numberView) return;
    e.preventDefault();
    if (isPaused()) { resume(); return; }
    if (locked()) return;
    ui.showFocus = true;
    if (numberView) { setView(numberView); return; }
    if (!controls.some((c) => c.id === ui.focus)) ui.focus = defaultFocus();
    if (k in dirs) ui.focus = moveFocus(controls, ui.focus, dirs[k]);
    else if (ui.focus) {
      if (ui.focus !== 'mute' && !ui.focus.startsWith('tab:')) tapSound();
      activate(ui.focus);
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    unlockAudio();
    if (isPaused()) { resume(); return; }
    const id = hitControl(controls, toCanvas(e));
    if (locked() && id !== 'mute') return; // the sound button answers even while a chest opens
    ui.showFocus = false;
    ui.pressed = id;
    if (id) ui.focus = id;
    if (id && id !== 'mute' && !id.startsWith('tab:')) tapSound();
  });
  canvas.addEventListener('pointerup', (e) => {
    const down = ui.pressed;
    ui.pressed = null;
    if (down && (!locked() || down === 'mute') && hitControl(controls, toCanvas(e)) === down) activate(down);
  });
  canvas.addEventListener('pointercancel', () => { ui.pressed = null; });
  // Nothing is held down here, but a press that started before the window lost focus must not fire later.
  const release = () => { ui.pressed = null; };
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { release(); suspendAudio(); } else wakeAudio();
  });

  // ---- Per-frame update ----
  const step = (dt) => {
    ui.clock += dt;
    if (ui.toast && ui.clock > ui.toast.until) ui.toast = null;
    if (ui.armedUntil && ui.clock * 1000 > ui.armedUntil) ui.armedUntil = 0;
    trauma = decayTrauma(trauma, dt, 1.8);
    for (const s of SLOTS) pop.slots[s] = Math.max(0, pop.slots[s] - dt * 4);
    pop.chests = pop.chests.map((v) => Math.max(0, v - dt * 2.5));
    shown.ticketPulse = Math.max(0, shown.ticketPulse - dt * 3);
    shown.brilloPulse = Math.max(0, shown.brilloPulse - dt * 3);
    const rv = ui.reveal;
    let targetTickets = state.tickets;
    let targetBrillos = state.brillos;
    let targetPity = pityLeft(state).fraction;
    if (rv) {
      rv.t += dt;
      const at = revealAt(rv.roll.rarity, rv.t, reduced);
      if (!rv.popped && at.phase !== 'anticipate') afterPop(revealLayout({ ts: ui.ts, right: W - Math.max(20, ui.reserve), bottom: ui.reserveBottom }));
      if (!rv.popped) {
        targetTickets -= rv.roll.ticketsFromBrillos;
        targetBrillos = rv.prev.brillos;
        targetPity = rv.prev.pity;
      }
      if (at.showerRate > 0) {
        const l = revealLayout({ ts: ui.ts, right: W - Math.max(20, ui.reserve), bottom: ui.reserveBottom });
        const n = Math.round(at.showerRate * dt + Math.random() * 0.5);
        for (let i = 0; i < n; i += 1) spawn(fx, l.panel.x + 20 + Math.random() * 400, l.panel.y + 6, 1, 40, rv.roll.rarity, Math.random, 190);
      }
    }
    if (ui.result) {
      ui.result.t += dt;
      ui.result.counted = reduced ? ui.result.ticketsEarned : stepCounter(ui.result.counted, ui.result.ticketsEarned, dt, 3);
      const rs = ui.result;
      while (rs.cued < rs.cues.length && rs.t >= rs.cues[rs.cued].t) { // one star at a time, then the jingle
        const { event, variant, stars } = rs.cues[rs.cued];
        rs.cued += 1;
        play(event, { variant, stars });
      }
    }
    const before = [Math.round(shown.tickets), Math.round(shown.brillos)];
    shown.tickets = reduced ? targetTickets : stepCounter(shown.tickets, targetTickets, dt, 6);
    shown.brillos = reduced ? targetBrillos : stepCounter(shown.brillos, targetBrillos, dt, 6);
    shown.pity = reduced ? targetPity : approach(shown.pity, targetPity, dt, 5);
    const liveScore = breakdown(liveLook(), ui.themeId).score;
    shown.meter = reduced ? liveScore : approach(shown.meter, liveScore, dt, 9);
    if (ui.screen === 'game' && meterPrev.theme === ui.themeId) {
      const cross = meterCross(meterPrev.score, liveScore); // the live jury score passed the 2- or 3-star mark
      if (cross !== null) play('meter_tick', { variant: cross });
    }
    meterPrev = { theme: ui.themeId, score: liveScore };
    if (!reduced && Math.round(shown.tickets) > before[0]) shown.ticketPulse = 1;
    if (!reduced && Math.round(shown.brillos) > before[1]) shown.brilloPulse = 1;
    // The Runway shows the theme's own scene when owned (the default stage otherwise); a scene waiting for its bake slot is not switched to yet.
    if (ui.screen === 'game' && ui.view === 'runway') {
      let target = sceneFor(state, ui.themeId);
      if (target !== DEFAULT_BACKDROP && !sceneCache.get(target)) target = fade.id;
      fade = sceneFade(fade, target, dt, reduced);
    } else if (fade.id !== DEFAULT_BACKDROP || fade.k < 1) fade = { id: DEFAULT_BACKDROP, from: DEFAULT_BACKDROP, k: 1 };
    stepFx(fx, dt);
  };

  // ---- Drawing ----
  const drawCounters = (c) => {
    // The geometry is built from the widest text (99 tickets, 4/5 sparkles) so the layout never jumps while counting.
    const g = countersGeometry({ counters: c, ticketsText: `${strings.tickets} 99`, brillosText: `${strings.brillos} ${BRILLOS_PER_TICKET - 1}/${BRILLOS_PER_TICKET}` });
    const number = (n) => (g.compact ? String(n) : null);
    const tickets = Math.round(shown.tickets);
    const sc = 1 + 0.25 * easeOutBack(shown.ticketPulse) * shown.ticketPulse;
    const midY = c.y + c.h / 2;
    ctx.save();
    ctx.translate(g.ticket.iconX, midY);
    ctx.rotate(-0.2);
    roundRect(ctx, -16, -10, 32, 20, 5);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    ctx.strokeStyle = '#b57f00';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(g.ticket.textX, midY);
    ctx.scale(sc, sc);
    text(ctx, number(tickets) ?? `${strings.tickets} ${tickets}`, 0, 0, g.fontSize, INK, 'left', g.ticket.w / 1.25);
    ctx.restore();
    sparkle(ctx, g.brillos.iconX, midY, 11 + shown.brilloPulse * 4, '#ffb300');
    const brillos = `${Math.round(shown.brillos)}/${BRILLOS_PER_TICKET}`;
    text(ctx, g.compact ? brillos : `${strings.brillos} ${brillos}`, g.brillos.textX, midY, g.fontSize, INK, 'left', g.brillos.w);
  };

  const drawTabs = (f) => {
    for (const tab of f.tabs) {
      const on = ui.view === tab.view;
      button(ctx, tab, strings.tabs[tab.view], ui, { active: on, primary: on, size: 20 });
    }
  };

  const drawChests = (right) => {
    const needGo = !canOpen(state);
    const l = chestsLayout({ ts: ui.ts, right, bottom: ui.reserveBottom, needGo });
    // pity bar
    const { pity } = l;
    const pl = pityLeft(state);
    roundRect(ctx, pity.x, pity.y, pity.w, pity.h, pity.h / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fill();
    if (shown.pity > 0.005) {
      roundRect(ctx, pity.x, pity.y, Math.max(pity.h, pity.w * shown.pity), pity.h, pity.h / 2);
      ctx.fillStyle = pl.next ? '#ffb300' : '#c79bff';
      ctx.fill();
    }
    roundRect(ctx, pity.x, pity.y, pity.w, pity.h, pity.h / 2);
    ctx.strokeStyle = 'rgba(224,33,138,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, pl.next ? strings.pityNext : fill(strings.pityLabel, { n: pl.left }), pity.x + pity.w / 2, pity.y + pity.h / 2 + 1, 15, INK, 'center', pity.w - 16);
    // the shelf and the three chests
    const first = l.chests[0];
    const plankY = first.plankY;
    ctx.drawImage(shelfSprite(l.chests[2].x + l.chests[2].w - first.x + 40, 26), first.x - 20, plankY);
    const rv = ui.reveal;
    l.chests.forEach((c, i) => {
      const scale = Math.min(c.w / 220, (c.sprite.h - 20) / 170);
      const affordable = canOpen(state, c.tier);
      let squash = 1;
      let dx = 0;
      if (rv && rv.chest === i) squash = revealAt(rv.roll.rarity, rv.t, reduced).squash;
      else if (pop.chests[i] > 0 && !reduced) dx = shakeOffset(pop.chests[i], ui.clock, 8).x;
      const bob = reduced || (rv && rv.chest === i) ? 0 : Math.sin(ui.clock * 2 + i * 1.7) * 3;
      ctx.globalAlpha = affordable ? 1 : 0.55;
      if (rv && rv.chest === i && squash < 1 && !reduced) dx = Math.sin(rv.t * 60) * 3 * (1 - squash) * 7;
      drawChest(ctx, TIER_PALETTE[c.tier], c.x + c.w / 2 + dx, plankY + 6 + bob, scale, 0, squash);
      ctx.drawImage(plateSprite(c.tier, c.plate.w, c.plate.h), c.plate.x - 2, c.plate.y - 2);
      const midY = c.plate.y + c.plate.h / 2 + 1;
      text(ctx, strings.tiers[c.tier], c.plate.x + 16, midY, 16, INK, 'left', c.plate.w * 0.45);
      const cost = TIERS[c.tier].cost;
      text(ctx, cost === 1 ? strings.costOne : fill(strings.costMany, { n: cost }), c.plate.x + c.plate.w - 16, midY, 16, INK, 'right', c.plate.w * 0.45);
      const pct = Math.round(tierValueHint(state, c.tier).chanceNew * 100);
      text(ctx, fill(strings.newChance, { pct }), c.chance.x + c.chance.w / 2, c.chance.y + c.chance.h / 2, 15, INK, 'center', c.chance.w);
      ctx.globalAlpha = 1;
      if (!rv && affordable) sparkle(ctx, c.x + c.w / 2 + 52 * scale, plankY - 150 * scale + Math.sin(ui.clock * 3 + i) * (reduced ? 0 : 3), 8, 'rgba(255,255,255,0.9)');
      if (ui.showFocus && ui.focus === c.id && !rv) drawFocus(ctx, c, ui.clock);
      if (ui.pressed === c.id) {
        roundRect(ctx, c.x, c.y, c.w, c.h, 18);
        ctx.fillStyle = 'rgba(224,33,138,0.12)';
        ctx.fill();
      }
    });
    if (l.go) button(ctx, l.go, strings.goRunway, ui, { primary: true });
    const wait = nextFreeIn(state, Date.now());
    if (wait !== null) text(ctx, fill(strings.freeIn, { time: formatClock(wait) }), l.free.x + l.free.w, l.free.y + l.free.h / 2 + 1, 15, INK, 'right', l.free.w);
    const hint = isComplete(state) ? strings.complete : needGo ? fill(strings.noTickets, { time: formatClock(wait ?? 0) }) : inputMode.hint(strings, 'openHint');
    text(ctx, hint, l.hint.x, l.hint.y, 17, isComplete(state) ? '#a86a00' : INK, 'center', W - 60);
  };

  // A scene cell of the Collection (not a control): the baked picture scaled down with its name, or a locked silhouette with '?' and the rarity.
  const drawSceneCell = (cell, piece, owned, color) => {
    const { thumb, strip } = cell;
    const img = owned ? sceneThumb(piece.option, thumb.w, thumb.h) : null;
    if (img) ctx.drawImage(img, thumb.x, thumb.y);
    else {
      roundRect(ctx, thumb.x, thumb.y, thumb.w, thumb.h, 8);
      ctx.fillStyle = owned ? 'rgba(200,185,225,0.7)' : 'rgba(139,114,173,0.75)';
      ctx.fill();
      if (!owned) text(ctx, '?', thumb.x + thumb.w / 2, thumb.y + thumb.h * 0.38, Math.max(16, Math.min(30, thumb.h * 0.6)), '#ffffff', 'center');
    }
    plate(ctx, strip, 0.86);
    const label = owned ? strings.scenes[piece.option] : strings.rarity[piece.rarity];
    text(ctx, label, strip.x + strip.w / 2, strip.y + strip.h / 2 + 1, Math.min(13, strip.h - 3), owned ? INK : color, 'center', strip.w - 6);
  };

  const drawCollection = (right) => {
    const l = collectionLayout({ ts: ui.ts, right, bottom: ui.reserveBottom });
    text(ctx, progressLine(strings, collectionByKind(state)), l.progress.x + 4, l.progress.y + 11, 20, PINK, 'left', l.progress.w);
    if (!save.persistent) text(ctx, strings.storageOff, right, l.progress.y + 11, 13, '#b3261e', 'right', l.storage.w);
    for (const row of l.rows) {
      text(ctx, strings.slots[row.slot], 24, row.y + row.h / 2, Math.min(20, Math.max(13, row.h * 0.4)), INK, 'left', 140);
      for (const cell of row.cells) {
        const piece = cell.piece;
        const owned = state.owned.includes(piece.id);
        const color = RARITY_COLOR[piece.rarity];
        ctx.drawImage(slotFrame(cell.w, cell.h, owned ? color : 'rgba(120,90,160,0.45)', owned), cell.x - 4, cell.y - 4);
        if (piece.slot === 'backdrop') { drawSceneCell(cell, piece, owned, color); continue; }
        const r = Math.min(cell.h * 0.4, 46);
        const px = cell.x + r * 1.25;
        const py = cell.y + cell.h / 2;
        const look = withPiece(piece.slot, piece.option);
        if (owned) drawDog(ctx, state.dog, look, px, py, r);
        else {
          const s = silhouetteSprite(state.dog, look, r);
          ctx.drawImage(s, px - s.width / 2, py - s.height / 2);
          text(ctx, '?', px, py + 1, Math.max(16, r * 0.9), '#ffffff', 'center');
        }
        const tx = cell.x + r * 2.5 + 4;
        text(ctx, owned ? pieceName(piece.id) : '???', tx, py - (cell.h > 56 ? 9 : 0), 14, owned ? INK : 'rgba(90,42,106,0.7)', 'left', cell.x + cell.w - tx - 6);
        if (cell.h > 56) text(ctx, strings.rarity[piece.rarity], tx, py + 11, 13, color, 'left', cell.x + cell.w - tx - 6);
      }
    }
    text(ctx, oddsLine(strings), l.odds.x + 4, l.odds.y + 9, 14, INK, 'left', l.odds.w - 8);
    text(ctx, fill(strings.oddsGuarantee, PITY), l.odds.x + 4, l.odds.y + 29, 13, INK, 'left', l.odds.w - 8);
    button(ctx, l.changeDog, strings.changeDog, ui, { size: 18 });
    button(ctx, l.reset, ui.armedUntil ? inputMode.hint(strings, 'resetConfirm') : strings.reset, ui, { size: 18, warn: true });
  };

  // The live jury meter: how many points the look has now, where the 2- and 3-star ticks are, what is missing.
  const drawMeter = (m, live) => {
    juryLines(strings, live, m.lines).forEach((line, i) => {
      const box = m.textLines[i];
      text(ctx, line, m.x + m.w / 2, box.y + box.h / 2, 14, INK, 'center', m.w);
    });
    const { bar } = m;
    ctx.drawImage(meterTrack(bar.w, bar.h), bar.x - 2, bar.y - 2);
    const fillW = Math.max(0, (bar.w - 4) * meterFill(shown.meter));
    if (fillW > 0) {
      roundRect(ctx, bar.x + 2, bar.y + 2, Math.max(bar.h - 4, fillW), bar.h - 4, (bar.h - 4) / 2);
      ctx.fillStyle = live.stars === 3 ? '#ffb300' : live.stars === 2 ? '#f06bb0' : '#b07be0';
      ctx.fill();
    }
    for (const t of m.ticks) {
      const lit = live.score >= t.points;
      ctx.fillStyle = 'rgba(90,42,106,0.7)';
      ctx.fillRect(t.x - 1, t.lineY, 2, t.lineH);
      star(ctx, t.x, t.y, 22, lit);
      text(ctx, String(t.stars), t.labelX, t.y + 1, 12, lit ? '#8a5d00' : INK, 'left');
    }
  };

  // The longest jury text decides once how many lines the meter reserves, so the layout never jumps with the score.
  const juryChars = Math.max(juryText(strings, { score: 88, nextStars: 3, pointsToNext: 88 }).length, juryText(strings, { score: 88, nextStars: null }).length);

  // The scene tag under the theme stars: lit with the bonus when the scene is owned, dim with a padlock (and what it would give) when not.
  const drawSceneTag = (t, theme) => {
    const tag = sceneTag({ strings, themeId: theme.id, owned: state.owned.includes(`backdrop:${theme.backdrop}`), compact: t.compact });
    const midY = t.y + t.h / 2;
    roundRect(ctx, t.x, t.y, t.w, t.h, t.h / 2);
    ctx.fillStyle = tag.lit ? 'rgba(255,248,205,0.97)' : 'rgba(232,225,244,0.78)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = tag.lit ? '#d99a00' : 'rgba(120,90,160,0.6)';
    ctx.stroke();
    const color = tag.lit ? INK : 'rgba(90,42,106,0.92)';
    if (t.compact) {
      if (tag.lit) text(ctx, tag.text, t.x + t.w / 2, midY + 1, 13, INK, 'center', t.w - 4);
      else padlock(ctx, t.x + t.w / 2, midY, 1, '#7a5a96');
      return;
    }
    if (tag.lit) sparkle(ctx, t.x + 15, midY, 8, '#ffb300');
    else padlock(ctx, t.x + 15, midY, 0.9, '#7a5a96');
    text(ctx, tag.text, t.x + 30, midY + 1, 13, color, 'left', t.w - 36);
  };

  const drawRunway = (right) => {
    const l = runwayLayout({ ts: ui.ts, right, bottom: ui.reserveBottom, chars: juryChars });
    const theme = THEMES.find((t) => t.id === ui.themeId);
    plate(ctx, l.heading); // the title, the stars and the tag sit on a plate: readable over any scene
    text(ctx, strings.themes[theme.id], l.theme.cx, l.theme.y, 24, PINK, 'center', l.heading.w - 16);
    for (let i = 0; i < 3; i += 1) star(ctx, l.theme.cx + (i - 1) * 30, l.theme.starsY, 24, i < (state.stars[theme.id] ?? 0));
    drawSceneTag(l.tag, theme);
    const live = breakdown(liveLook(), ui.themeId);
    plate(ctx, { x: l.meter.x - 6, y: l.meter.y - 4, w: l.meter.w + 12, h: l.meter.h + 8 });
    drawMeter(l.meter, live);
    const bob = reduced ? 0 : Math.sin(ui.clock * 2) * 4;
    ctx.drawImage(glowSprite('255,255,255'), l.dog.cx - l.dog.r * 1.3, l.dog.cy - l.dog.r * 1.3, l.dog.r * 2.6, l.dog.r * 2.6);
    drawDog(ctx, state.dog, ui.look, l.dog.cx, l.dog.cy, l.dog.r, 1, bob);
    for (const s of l.slots) {
      const option = ui.look[s.slot];
      const id = `${s.slot}:${option}`;
      const piece = PIECE_BY_ID[id];
      const color = piece ? RARITY_COLOR[piece.rarity] : 'rgba(120,90,160,0.45)';
      const p = pop.slots[s.slot];
      ctx.save();
      const cx = s.x + s.w / 2;
      const cy = s.y + s.h / 2;
      const sc = 1 + 0.06 * Math.sin(Math.PI * (1 - p)) * (p > 0 && !reduced ? 1 : 0);
      ctx.translate(cx, cy);
      ctx.scale(sc, sc);
      ctx.translate(-cx, -cy);
      ctx.drawImage(slotFrame(s.w, s.h, color, true), s.x - 4, s.y - 4);
      const tight = s.h < 70;
      text(ctx, strings.slots[s.slot], s.x + s.w / 2, s.y + (tight ? 11 : 16), tight ? 11 : 13, 'rgba(90,42,106,0.75)', 'center', s.w - 2 * ui.ts);
      text(ctx, pieceName(id), s.x + s.w / 2, s.y + s.h / 2 + (tight ? 2 : 0), tight ? 16 : 19, INK, 'center', s.w - 2 * ui.ts - 10);
      const likes = theme.likes[s.slot].map((o) => strings.pieces[`${s.slot}:${o}`]).join(', ');
      text(ctx, `${strings.likes}: ${likes}`, s.x + s.w / 2, s.y + s.h - (tight ? 9 : 14), tight ? 10 : 12, 'rgba(90,42,106,0.8)', 'center', s.w - 2 * ui.ts + 20);
      const badge = slotBadge(live.slots[s.slot]);
      if (badge) {
        const bw = badge.check ? 48 : 30;
        const bx = s.x + s.w - 8 - bw;
        const by = s.y + 5;
        roundRect(ctx, bx, by, bw, 18, 9);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = badge.check ? '#2e8b3d' : color;
        ctx.stroke();
        if (badge.check) {
          ctx.beginPath();
          ctx.moveTo(bx + 7, by + 9.5);
          ctx.lineTo(bx + 11, by + 13.5);
          ctx.lineTo(bx + 18, by + 5.5);
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = '#2e8b3d';
          ctx.stroke();
        }
        text(ctx, badge.label, bx + (badge.check ? 33 : 15), by + 9.5, 12, badge.check ? '#2e8b3d' : INK, 'center');
      }
      for (const c of [s.prev, s.next]) {
        const isPrev = c === s.prev;
        const ax = isPrev ? c.x + c.w / 2 : c.x + c.w - 16;
        const ay = c.y + c.h / 2;
        ctx.beginPath();
        ctx.moveTo(ax + (isPrev ? 7 : -7), ay - 11);
        ctx.lineTo(ax + (isPrev ? -7 : 7), ay);
        ctx.lineTo(ax + (isPrev ? 7 : -7), ay + 11);
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = PINK;
        ctx.stroke();
        if (ui.pressed === c.id) {
          roundRect(ctx, c.x + 2, c.y + 2, c.w - 4, c.h - 4, 12);
          ctx.fillStyle = 'rgba(224,33,138,0.14)';
          ctx.fill();
        }
        if (ui.showFocus && ui.focus === c.id) drawFocus(ctx, c, ui.clock);
      }
      ctx.restore();
    }
    button(ctx, l.show, strings.show, ui, { primary: true, size: 22 });
  };

  const drawReveal = (right) => {
    const rv = ui.reveal;
    const { rarity, piece } = rv.roll;
    const at = revealAt(rarity, rv.t, reduced);
    const l = revealLayout({ ts: ui.ts, right, bottom: ui.reserveBottom });
    const color = RARITY_COLOR[rarity];
    ctx.fillStyle = 'rgba(60,20,90,0.3)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, l.panel.x, l.panel.y, l.panel.w, l.panel.h, 'rgba(255,255,255,0.96)', color);
    const sh = reduced ? { x: 0, y: 0 } : shakeOffset(trauma, ui.clock, 7);
    const { dog } = l;
    const since = Math.max(0, rv.t - REVEAL.anticipate - REVEAL.pop);
    // halo: steady for rare and magic, brighter during a glow; always local to the panel (never full-screen)
    const halo = (rarity === 'common' ? 0.18 : 0.35) + at.flash;
    const scene = revealKind(piece) === 'scene';
    const grow = Math.max(0.05, easeOutBack(reduced ? 1 : since / 0.45));
    const rise = reduced ? 1 : easeOutCubic(since / 0.5);
    if (scene) {
      // a rolled scene: a framed picture of it, the dog (unchanged) standing in front, the chest under it
      const { picture: pic, dog: sd, chest } = l.scene;
      const pcx = pic.x + pic.w / 2 + sh.x;
      const pcy = pic.y + pic.h / 2 + sh.y;
      ctx.globalAlpha = Math.min(0.9, halo);
      ctx.drawImage(glowSprite(GLOW_RGB[rarity]), pcx - pic.w * 0.62, pcy - pic.h * 0.75, pic.w * 1.24, pic.h * 1.5);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(pcx, pcy);
      ctx.scale(grow, grow);
      ctx.translate(-pcx, -pcy);
      roundRect(ctx, pic.x - 6 + sh.x, pic.y - 6 + sh.y, pic.w + 12, pic.h + 12, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.save();
      roundRect(ctx, pic.x + sh.x, pic.y + sh.y, pic.w, pic.h, 8);
      ctx.clip();
      ctx.drawImage(sceneImage(piece.option) ?? backdrop(), pic.x + sh.x, pic.y + sh.y, pic.w, pic.h);
      ctx.restore();
      ctx.restore();
      drawDog(ctx, state.dog, DEFAULTS, sd.cx + sh.x, sd.cy + sh.y, sd.r, grow, (1 - rise) * sd.r * 0.5);
      drawChest(ctx, rarity, chest.cx + sh.x, chest.bottom + sh.y, chest.scale, at.lid, at.squash, true);
    } else {
      ctx.globalAlpha = Math.min(0.9, halo);
      ctx.drawImage(glowSprite(GLOW_RGB[rarity]), dog.cx - dog.r * 1.6 + sh.x, dog.cy - dog.r * 1.6 + sh.y, dog.r * 3.2, dog.r * 3.2);
      ctx.globalAlpha = 1;
      const chestScale = Math.min(1, dog.r / 150) * 0.6;
      const chestBottom = dog.cy + dog.r * 1.05 + sh.y;
      drawDog(ctx, state.dog, withPiece(piece.slot, piece.option), dog.cx + sh.x, dog.cy - dog.r * 0.15 + sh.y, dog.r, grow, (1 - rise) * dog.r * 0.5);
      drawChest(ctx, rarity, dog.cx + sh.x, chestBottom, chestScale, at.lid, at.squash, true);
    }
    // text column
    const tx = l.text.x;
    text(ctx, strings.tierChest[rv.roll.tier], l.panel.x + 215, l.panel.y + 20, 20, INK, 'center', 400);
    text(ctx, strings.rarity[rarity], tx, l.text.top + 22, 34, color, 'center', 340);
    text(ctx, scene ? fill(strings.sceneTitle, { name: strings.scenes[piece.option] }) : pieceName(piece.id), tx, l.text.top + 58, 22, INK, 'center', 340);
    text(ctx, rv.roll.duplicate ? strings.duplicate : strings.isNew, tx, l.text.top + 86, 18, rv.roll.duplicate ? 'rgba(90,42,106,0.8)' : '#2e8b3d', 'center', 340);
    if (rv.roll.ticketsFromBrillos > 0) text(ctx, fill(strings.converted, { n: rv.roll.ticketsFromBrillos }), tx, l.text.top + 140, 16, '#2e8b3d', 'center', 340);
    const ready = revealReady(rarity, rv.t, reduced);
    ctx.globalAlpha = ready ? 1 : 0.4;
    button(ctx, l.equip, scene ? strings.seeOnRunway : strings.equip, ui, { primary: true });
    button(ctx, l.next, strings.continue, ui);
    ctx.globalAlpha = 1;
  };

  const drawResult = (right) => {
    const rs = ui.result;
    const l = resultLayout({ ts: ui.ts, right, bottom: ui.reserveBottom });
    ctx.fillStyle = 'rgba(60,20,90,0.3)';
    ctx.fillRect(0, 0, W, H);
    panel(ctx, l.panel.x, l.panel.y, l.panel.w, l.panel.h, 'rgba(255,255,255,0.96)');
    ctx.drawImage(glowSprite('255,255,255'), l.dog.cx - l.dog.r * 1.4, l.dog.cy - l.dog.r * 1.4, l.dog.r * 2.8, l.dog.r * 2.8);
    drawDog(ctx, state.dog, ui.look, l.dog.cx, l.dog.cy, l.dog.r, 1, reduced ? 0 : Math.sin(ui.clock * 3) * 5);
    const x = l.text.x;
    text(ctx, fill(strings.resultTitle, { theme: strings.themes[rs.theme] }), x, l.text.y, 28, PINK, 'center', 380);
    for (let i = 0; i < 3; i += 1) {
      const appear = reduced ? 1 : Math.min(1, Math.max(0, (rs.t - 0.25 - i * 0.3) / 0.3));
      const s = 48 * (i < rs.stars ? Math.max(0.01, easeOutBack(appear)) : 1);
      star(ctx, x + (i - 1) * 66, l.text.y + 66, s, i < rs.stars);
    }
    const rows = resultLines(rs.sceneBonus > 0);
    text(ctx, fill(strings.resultScore, { score: rs.score }), x, l.text.y + rows.score, 16, INK, 'center', 380);
    if (rows.scene !== null) text(ctx, fill(strings.sceneBonusLine, { n: rs.sceneBonus }), x, l.text.y + rows.scene, 16, '#8a4fc0', 'center', 380);
    const count = Math.round(rs.counted);
    text(ctx, fill(strings.ticketsEarned, { n: count }), x, l.text.y + rows.tickets, 30, ticketsTone(rs.ticketsEarned) === 'gain' ? '#2e8b3d' : INK, 'center', 380);
    let tipEnd = l.text.y + rows.tickets + 22;
    if (rs.ticketsEarned === 0) {
      const words = strings.noMilestone.split(' ');
      const mid = Math.ceil(words.length / 2); // two short lines instead of one squeezed one
      [words.slice(0, mid).join(' '), words.slice(mid).join(' ')].forEach((line, i) => text(ctx, line, x, l.text.y + rows.tip + i * 18, 15, INK, 'center', 380));
      tipEnd = l.text.y + rows.tip + 36;
    }
    if (isComplete(state)) text(ctx, strings.complete, x, tipEnd + 18, 15, '#a86a00', 'center', 380);
    button(ctx, l.useLook, rs.saved ? strings.lookSaved : strings.useLook, ui, { size: 17, active: rs.saved });
    button(ctx, l.next, strings.nextTheme, ui, { primary: true });
  };

  const drawSelect = () => {
    const reserve = ui.reserve;
    const half = strings.title.length * 40 * 0.3;
    const cx = W / 2 + half + 12 <= W - reserve ? W / 2 : (W - reserve) / 2;
    text(ctx, strings.title, cx, 54, 40, PINK, 'center', W - reserve - 24);
    text(ctx, strings.pickTitle, cx, 100, 22, INK);
    selectLayout().forEach((c, i) => {
      const on = ui.chosen === i;
      panel(ctx, c.x, c.y, c.w, c.h, on ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.6)');
      if (on) {
        roundRect(ctx, c.x - 5, c.y - 5, c.w + 10, c.h + 10, 22);
        ctx.strokeStyle = PINK;
        ctx.lineWidth = 5;
        ctx.stroke();
      }
      const def = characters.get(c.id);
      const r = on ? c.r : c.r * 0.85;
      drawDog(ctx, c.id, looks[c.id], c.cx, c.y + c.h * 0.4, r, 1, reduced ? 0 : Math.sin(ui.clock * 2 + i) * 3);
      text(ctx, def.name[lang], c.cx, c.y + c.h - 48, 28, on ? PINK : INK, 'center', c.w - 20);
      text(ctx, def.description[lang], c.cx, c.y + c.h - 22, 14, INK, 'center', c.w - 20);
      if (ui.showFocus && ui.focus === `dog:${c.id}`) drawFocus(ctx, c, ui.clock);
    });
    text(ctx, inputMode.hint(strings, 'pickHint'), W / 2, 482, 18, INK, 'center', W - 60);
  };

  const render = () => {
    if (ui.screen === 'game' && ui.view === 'runway') {
      if (fade.k < 1 && fade.from !== fade.id) {
        ctx.drawImage(sceneImage(fade.from) ?? backdrop(), 0, 0);
        ctx.globalAlpha = fade.k;
        ctx.drawImage(sceneImage(fade.id) ?? backdrop(), 0, 0);
        ctx.globalAlpha = 1;
      } else ctx.drawImage(sceneImage(fade.id) ?? backdrop(), 0, 0);
    } else ctx.drawImage(backdrop(), 0, 0);
    if (!reduced) for (let i = 0; i < 5; i += 1) sparkle(ctx, 120 + i * 190, 40 + ((i * 83) % 60) + Math.sin(ui.clock * 2 + i) * 4, 6 + (i % 2) * 3, 'rgba(255,255,255,0.8)');
    if (ui.screen === 'select') {
      drawSelect();
    } else {
      const right = W - Math.max(20, ui.reserve);
      const f = frame({ ts: ui.ts, right });
      drawCounters(f.counters);
      button(ctx, f.mute, '', ui, { active: state.muted });
      drawSpeaker(ctx, f.mute, state.muted);
      if (!ui.reveal && !ui.result) drawTabs(f);
      else for (const tab of f.tabs) button(ctx, tab, strings.tabs[tab.view], { ...ui, focus: null }, { active: ui.view === tab.view, size: 20 });
      if (ui.view === 'chests') drawChests(right);
      else if (ui.view === 'collection') drawCollection(right);
      else drawRunway(right);
      if (modal() === 'reveal') drawReveal(right);
      else if (ui.result) drawResult(right);
      drawFx(ctx, fx, reduced);
    }
    if (ui.toast) text(ctx, ui.toast.text, W / 2, ui.screen === 'select' ? 446 : H - ui.reserveBottom - 6 - ui.ts - 10, 18, '#b3261e', 'center', W - 80);
    if (isPaused()) {
      drawPauseOverlay(ctx, W, H, strings.paused);
      text(ctx, inputMode.hint(strings, 'resume'), W / 2, H / 2 + H / 10, 22, '#ffffff', 'center', W - 60);
      text(ctx, inputMode.hint(strings, 'soundHint'), W / 2, H / 2 + H / 10 + 34, 18, '#ffffff', 'center', W - 60);
    }
  };

  let last = performance.now();
  const frameLoop = (now) => {
    reduced = reducedMotion();
    sceneCache.beginFrame(); // at most one scene is baked per frame
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    ui.ts = controlUnits(canvas.clientWidth);
    ui.reserveBottom = measureReserveBottom(root, canvas);
    ui.reserve = measureReserve(root, canvas); // stays right on resize, rotation and fullscreen
    if (!isPaused()) step(dt);
    const refilled = refill(state, Date.now());
    if (refilled !== state) { state = refilled; persist(); } // a free ticket arrived, or the timer started
    controls = buildControls({ screen: ui.screen, view: ui.view, ts: ui.ts, right: W - Math.max(20, ui.reserve), bottom: ui.reserveBottom, modal: modal(), needGo: !canOpen(state) });
    if (!controls.some((c) => c.id === ui.focus)) ui.focus = ui.screen === 'select' ? `dog:${DOGS[ui.chosen]}` : defaultFocus();
    if (ui.screen === 'select' && ui.focus?.startsWith('dog:')) ui.chosen = Math.max(0, DOGS.indexOf(ui.focus.slice(4)));
    render();
    requestAnimationFrame(frameLoop);
  };
  requestAnimationFrame(frameLoop);
}

if (typeof document !== 'undefined') start();
