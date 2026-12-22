// Kart Racer: input, HUD and select screen on the page's 2D canvas; the 3D view (three.js, rendered off screen
// and copied onto it) lives in world.js and the rules in logic.js. Text comes from data-strings on #game.
import { createGame, choose, startRace, step, isPaused, setPaused, feedbackEvents, driftLevel, formatTime, LAPS, MODES } from './logic.js';
import { TRACKS, trackById } from './tracks.js';
import { createAudio, soundsFor, readMuted, writeMuted } from './audio.js';
import { racers } from './racers.js';
import { createWorld } from './world.js';
import { vehicles } from './vehicles.js';
import { getStorage } from '../look.js';
import { bindPause } from '../pause.js';
import { addTrauma, decayTrauma, shakeOffset, reducedMotion } from '../feel.js';
import { createInputMode } from '../input-mode.js';
import { readGamepad, mergeInputs, edgePressed, touchLayout, touchAction } from './input.js';

const W = 960;
const H = 540;
const MAX_DT = 0.05;
const BEST_KEY = 'kart-racer-best';
const INK = '#2b1b25';
const PINK = '#e0218a';
const HINT_KEYS = ['pickHint', 'resumeHint', 'againHint'];
const shownStrings = (strings, input, keys) => ({ ...strings, ...Object.fromEntries(keys.map((k) => [k, input.hint(strings, k)])) });
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const lang = () => (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es');

// Best times by mode and track ({race: {meadow, beach, night}, trial: {...}}, seconds); anything unreadable counts as
// "no time yet". The old flat shape ({race, trial}) belonged to the only track then, the meadow.
export function readBest(storage) {
  const ok = (v) => (Number.isFinite(v) && v > 0 ? v : null);
  let raw = null;
  try {
    raw = JSON.parse(storage?.getItem(BEST_KEY) ?? 'null');
  } catch {
    raw = null;
  }
  const times = (mode) => {
    const v = raw?.[mode];
    return Object.fromEntries(TRACKS.map((t) => [t.id, ok(v !== null && typeof v === 'object' ? v[t.id] : t.id === 'meadow' ? v : null)]));
  };
  return { race: times('race'), trial: times('trial') };
}
export function writeBest(storage, best) {
  try {
    storage?.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage may be blocked; the best time then lasts for this visit only.
  }
}

// Select screen hit boxes: two racer cards, the vehicle cards, the track cards, the mode toggle and the start button.
const RACER_CARDS = [0, 1].map((i) => ({ x: 60 + i * 450, y: 74, w: 390, h: 106 }));
const VEHICLE_CARDS = [0, 1, 2].map((i) => ({ x: 60 + i * 285, y: 192, w: 270, h: 108 }));
const TRACK_CARDS = [0, 1, 2].map((i) => ({ x: 60 + i * 285, y: 312, w: 270, h: 96 }));
const MODE_BTN = { x: 60, y: 450, w: 330, h: 52 };
const START_BTN = { x: 570, y: 444, w: 330, h: 64 };
const MUTE_BTN = { x: W - 190, y: 16, w: 44, h: 44 }; // left of the page pause/fullscreen buttons, clear of the title
const DRIFT_COLORS = ['#ffffff', '#35c2ff', '#ff9a1f'];
const LAYOUT = touchLayout();
const inside = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

function text(ctx, str, x, y, size, fill = INK, align = 'center', maxW = W - 80) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y, maxW);
}
function panel(ctx, b, fill = 'rgba(255,255,255,0.85)', stroke = null) {
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 18);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.lineWidth = 5; ctx.strokeStyle = stroke; ctx.stroke(); }
}
const bar = (ctx, x, y, w, frac, fill) => {
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(x, y, w, 8);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.min(1, frac), 8);
};

function drawRacerIcon(ctx, pal, x, y, r, ponytail) {
  ctx.fillStyle = hex(pal.main);
  ctx.beginPath(); ctx.roundRect(x - r * 0.8, y + r * 0.5, r * 1.6, r * 1.1, r * 0.3); ctx.fill();
  if (ponytail) { ctx.fillStyle = hex(pal.hair); ctx.beginPath(); ctx.arc(x - r * 0.85, y + r * 0.35, r * 0.4, 0, 7); ctx.fill(); }
  ctx.fillStyle = hex(pal.skin);
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.fillStyle = hex(pal.hair);
  ctx.beginPath(); ctx.arc(x, y - r * 0.15, r * 1.05, Math.PI, 0); ctx.fill();
}

// A loop drawn small into a box, fitted to its bounds.
function drawOutline(ctx, track, box, color) {
  const xs = track.points.map((p) => p.x);
  const zs = track.points.map((p) => p.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const sc = Math.min(box.w / (x1 - x0), box.h / (z1 - z0));
  const ox = box.x + (box.w - (x1 - x0) * sc) / 2;
  const oy = box.y + (box.h - (z1 - z0) * sc) / 2;
  ctx.beginPath();
  track.points.forEach((p, i) => { const x = ox + (p.x - x0) * sc; const y = oy + (p.z - z0) * sc; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.closePath();
  ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = color; ctx.stroke();
}

function drawSelect(ctx, s, strings, lg) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#ffd0e6'); g.addColorStop(1, '#bfe3ff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  text(ctx, strings.pickTitle, W / 2, 62, 40, PINK);
  racers.list().forEach((r, i) => {
    const b = RACER_CARDS[i];
    const on = r.id === s.racerId;
    panel(ctx, b, 'rgba(255,255,255,0.9)', on ? PINK : null);
    drawRacerIcon(ctx, r.palette, b.x + 90, b.y + 46, 30, r.id === 'lumi');
    text(ctx, r.name[lg], b.x + 160, b.y + 58, 36, INK, 'left', 210);
    text(ctx, strings.racer, b.x + 160, b.y + 88, 20, '#7a5a6e', 'left', 210);
  });
  vehicles.list().forEach((v, i) => {
    const b = VEHICLE_CARDS[i];
    const on = v.id === s.vehicleId;
    panel(ctx, b, 'rgba(255,255,255,0.9)', on ? PINK : null);
    ctx.fillStyle = hex(v.model.body);
    ctx.beginPath(); ctx.roundRect(b.x + 20, b.y + 14, 90, 40, 12); ctx.fill();
    text(ctx, v.name[lg], b.x + 125, b.y + 44, 28, INK, 'left', 130);
    const rows = [[v.stats.topSpeed / 40, '#ff4fa3'], [v.stats.accel / 26, '#35c2ff'], [v.stats.grip / 8, '#7bd66b']];
    rows.forEach(([f, c], j) => bar(ctx, b.x + 20, b.y + 68 + j * 12, b.w - 40, f, c));
  });
  TRACKS.forEach((t, i) => {
    const b = TRACK_CARDS[i];
    panel(ctx, b, 'rgba(255,255,255,0.9)', t.id === s.trackId ? PINK : null);
    drawOutline(ctx, t.track, { x: b.x + 14, y: b.y + 12, w: 104, h: 72 }, hex(t.look.curbA));
    text(ctx, t.name[lg], b.x + 130, b.y + 52, 30, INK, 'left', 130);
    text(ctx, strings.track, b.x + 130, b.y + 78, 18, '#7a5a6e', 'left', 130);
  });
  panel(ctx, MODE_BTN, 'rgba(255,255,255,0.9)');
  text(ctx, `${strings.mode}: ${strings.modes[s.mode]}`, MODE_BTN.x + MODE_BTN.w / 2, MODE_BTN.y + 34, 24);
  panel(ctx, START_BTN, PINK);
  text(ctx, strings.go, START_BTN.x + START_BTN.w / 2, START_BTN.y + 44, 34, '#fff');
  const best = s.best[s.mode][s.trackId];
  if (best) text(ctx, `${strings.best}: ${formatTime(best)}`, 225, 530, 18, '#7a5a6e');
  text(ctx, strings.pickHint, W / 2, 436, 20, '#7a5a6e');
}

function drawMinimap(ctx, s) {
  const box = { x: 20, y: 96, w: 150, h: 120 };
  const track = trackById(s.race.trackId).track;
  const xs = track.points.map((p) => p.x);
  const zs = track.points.map((p) => p.z);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const sc = Math.min((box.w - 16) / (x1 - x0), (box.h - 16) / (z1 - z0));
  const at = (x, z) => [box.x + box.w / 2 + (x - (x0 + x1) / 2) * sc, box.y + box.h / 2 + (z - (z0 + z1) / 2) * sc];
  panel(ctx, box, 'rgba(255,255,255,0.7)');
  ctx.beginPath();
  track.points.forEach((p, i) => { const [x, y] = at(p.x, p.z); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.closePath();
  ctx.lineWidth = 5; ctx.strokeStyle = '#8a8aa0'; ctx.stroke();
  [...s.race.karts].reverse().forEach((k) => {
    const [x, y] = at(k.x, k.z);
    ctx.fillStyle = k.player ? '#fff' : hex(k.vehicle.model.body);
    ctx.beginPath(); ctx.arc(x, y, k.player ? 5 : 4, 0, 7); ctx.fill();
    if (k.player) { ctx.lineWidth = 2; ctx.strokeStyle = PINK; ctx.stroke(); }
  });
}

function drawHud(ctx, s, strings, touch) {
  const r = s.race;
  const me = r.karts[0];
  const hudPanel = { x: 20, y: 16, w: 300, h: 70 };
  panel(ctx, hudPanel, 'rgba(255,255,255,0.8)');
  text(ctx, `${strings.lap} ${Math.min(me.lap + 1, LAPS)}/${LAPS}`, 36, 48, 28, INK, 'left', 130);
  if (r.karts.length > 1) text(ctx, `${strings.place} ${me.place}/${r.karts.length}`, 36, 76, 22, PINK, 'left', 150);
  text(ctx, formatTime(r.time), 304, 58, 28, INK, 'right', 130);
  drawMinimap(ctx, s);
  if (me.drift) text(ctx, strings.drift, W / 2, H - 60, 30, DRIFT_COLORS[driftLevel(me)], 'center', 220);
  bar(ctx, 20, H - 56, 180, me.speed / (me.vehicle.stats.topSpeed * 1.5), me.boost > 0 ? '#ffb000' : '#ff4fa3');
  if (r.boxes.length) {
    const b = touch ? LAYOUT.item : { x: W - 120, y: H - 150, w: 96, h: 96 };
    panel(ctx, b, 'rgba(255,255,255,0.85)', me.item ? PINK : null);
    text(ctx, me.item ? strings.items[me.item] : strings.noItem, b.x + b.w / 2, b.y + b.h / 2 + 7, me.item ? 18 : 14, INK, 'center', b.w - 8);
  }
  if (touch && s.status === 'racing') {
    for (const [name, label] of [['drift', strings.touchDrift], ['brake', strings.touchBrake]]) {
      const b = LAYOUT[name];
      panel(ctx, b, 'rgba(255,255,255,0.45)', 'rgba(224,33,138,0.6)');
      text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 7, 18, INK, 'center', b.w - 8);
    }
  }
  if (r.countdown > 0) text(ctx, Math.ceil(r.countdown) > 0 ? String(Math.ceil(r.countdown)) : strings.goNow, W / 2, H / 2, 120, '#fff', 'center', 300);
  else if (r.time < 0.8) text(ctx, strings.goNow, W / 2, H / 2, 110, '#ffe14a', 'center', 500);
}

function drawMute(ctx, muted) {
  panel(ctx, MUTE_BTN, 'rgba(255,255,255,0.8)');
  text(ctx, muted ? '🔇' : '🔊', MUTE_BTN.x + MUTE_BTN.w / 2, MUTE_BTN.y + 31, 24, INK, 'center', 36);
}

// The karts ordered by place, as plain rows for the results table; a time only exists for karts that finished.
export function standings(race) {
  return [...race.karts].sort((a, b) => a.place - b.place).map((k) => ({
    place: k.place, id: k.id, racerId: k.racerId, vehicleType: k.vehicle.type, player: Boolean(k.player), finished: k.finished, time: k.finished ? k.finishTime : null,
  }));
}

// previousBest is the best time of this mode and track before the race began (null: none yet). As in logic.js, a race
// only records a first place.
export function resultFlags(state, previousBest) {
  const { place, time } = state.race.result;
  const eligible = state.mode === 'trial' || place === 1;
  return { newRecord: eligible && (previousBest === null || time < previousBest), mode: state.mode, place };
}

const PODIUM = [{ place: 2, x: 650, h: 70, fill: '#c9d3e0' }, { place: 1, x: 750, h: 110, fill: '#ffd75e' }, { place: 3, x: 850, h: 50, fill: '#e0a070' }];

function drawBadge(ctx, strings, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.06);
  panel(ctx, { x: -130, y: -26, w: 260, h: 52 }, '#ffe14a', PINK);
  text(ctx, `★ ${strings.newRecord} ★`, 0, 9, 26, INK, 'center', 240);
  ctx.restore();
}

function drawResults(ctx, s, strings, lg, bestAtStart) {
  const r = s.race;
  const flags = resultFlags(s, bestAtStart);
  ctx.fillStyle = 'rgba(30,15,30,0.78)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, strings.finished, W / 2, 56, 40, '#fff');
  if (s.mode === 'race') {
    const rows = standings(r);
    text(ctx, strings.standingsTitle, 60, 100, 22, '#ffb6dc', 'left', 300);
    rows.forEach((row, i) => {
      const b = { x: 40, y: 114 + i * 68, w: 540, h: 58 };
      const racer = racers.get(row.racerId);
      panel(ctx, b, row.player ? '#ffe9f4' : 'rgba(255,255,255,0.8)', row.player ? PINK : null);
      text(ctx, String(row.place), b.x + 30, b.y + 40, 32, row.player ? PINK : INK, 'center', 40);
      drawRacerIcon(ctx, racer.palette, b.x + 84, b.y + 24, 15, row.racerId === 'lumi');
      text(ctx, racer.name[lg], b.x + 112, b.y + 26, 22, INK, 'left', 170);
      text(ctx, vehicles.get(row.vehicleType).name[lg], b.x + 112, b.y + 48, 16, '#7a5a6e', 'left', 170);
      text(ctx, row.finished ? formatTime(row.time) : '—', b.x + b.w - 20, b.y + 38, 28, INK, 'right', 200);
    });
    text(ctx, strings.podiumTitle, 750, 100, 22, '#ffb6dc', 'center', 300);
    const base = 400;
    const top3 = Object.fromEntries(rows.slice(0, 3).map((row) => [row.place, row]));
    for (const blk of PODIUM) {
      ctx.fillStyle = blk.fill;
      ctx.fillRect(blk.x - 44, base - blk.h, 88, blk.h);
      text(ctx, String(blk.place), blk.x, base - 12, 30, INK, 'center', 60);
      const row = top3[blk.place];
      if (row) drawRacerIcon(ctx, racers.get(row.racerId).palette, blk.x, base - blk.h - 40, 24, row.racerId === 'lumi');
    }
    if (flags.newRecord) drawBadge(ctx, strings, 750, 450);
    else if (bestAtStart !== null) text(ctx, `${strings.best}: ${formatTime(s.best.race[r.trackId])}`, 750, 460, 22, '#ffe9f4');
  } else {
    const best = s.best.trial[r.trackId];
    panel(ctx, { x: 250, y: 110, w: 460, h: 250 }, 'rgba(255,255,255,0.9)', flags.newRecord ? '#ffe14a' : null);
    text(ctx, strings.time, W / 2, 170, 24, '#7a5a6e');
    text(ctx, formatTime(r.result.time), W / 2, 240, 64, PINK);
    text(ctx, `${strings.best}: ${formatTime(best)}`, W / 2, 300, 30);
    if (flags.newRecord) drawBadge(ctx, strings, W / 2, 346);
  }
  text(ctx, strings.againHint, W / 2, 510, 22, '#fff');
}

function overlay(ctx, title, lines, hint) {
  ctx.fillStyle = 'rgba(30,15,30,0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, title, W / 2, 200, 54, '#fff');
  lines.forEach((l, i) => text(ctx, l, W / 2, 260 + i * 40, 28, '#ffe9f4'));
  text(ctx, hint, W / 2, 400, 22, '#fff');
}

function drawFrame(ctx, s, strings, lg, touch, bestAtStart = null) {
  if (s.status === 'select') return drawSelect(ctx, s, strings, lg);
  if (s.status !== 'finished') drawHud(ctx, s, strings, touch); // the results screen replaces the HUD
  if (s.status === 'paused') overlay(ctx, strings.paused, [strings.pausedHint], strings.resumeHint);
  else if (s.status === 'finished') drawResults(ctx, s, strings, lg, bestAtStart);
}

async function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const ctx = canvas.getContext('2d');
  const input = createInputMode(document);
  const storage = getStorage();
  const lg = lang();
  let state = createGame({ seed: Math.floor(Math.random() * 2 ** 31), best: readBest(storage) });
  let world = null;
  let muted = readMuted(storage);
  const audio = createAudio(globalThis.AudioContext ?? globalThis.webkitAudioContext);
  audio.setMuted(muted);
  audio.resume(); // start() runs after the Play click, a user gesture
  const toggleMute = () => { muted = !muted; audio.setMuted(muted); writeMuted(storage, muted); };
  let lastBeep = null;
  let lastStatus = 'select';
  const keys = new Set();
  const touches = new Map(); // pointerId -> 'left' | 'right' (steer zones), 'drift' | 'brake' (held buttons)
  let prevPad = null;
  let pausePressed = false;
  let itemPressed = false;

  const binding = bindPause({
    container: root,
    isPaused: () => isPaused(state),
    pause: () => { state = setPaused(state, true); binding.sync(); },
    resume: () => { state = setPaused(state, false); binding.sync(); },
  });
  let reported = false;
  let bestAtStart = null; // best time of this mode and track when the race began, so the new-record mark can compare
  let bestCaptured = false;

  try {
    const T = await import('../vendor/three/three.module.js'); // loaded on Play: it is the heaviest part of the game
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    world = createWorld(T, off);
    world.canvas = off;
  } catch {
    ctx.fillStyle = '#ffd0e6';
    ctx.fillRect(0, 0, W, H);
    text(ctx, strings.noWebgl, W / 2, H / 2, 30);
    return;
  }

  const begin = () => { state = startRace(state); };
  const confirm = () => {
    if (state.status === 'select') begin();
    else if (state.status === 'finished') state = choose(state, {});
  };
  const cycle = (list, current, d) => list[(list.findIndex((x) => x === current) + d + list.length) % list.length];
  const ids = { racer: racers.list().map((r) => r.id), vehicle: vehicles.list().map((v) => v.id), track: TRACKS.map((t) => t.id) };
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    if (!['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', 'm', 't', 'n', 'x', 'shift', 'p', 'escape', 'enter', ' '].includes(k)) return;
    e.preventDefault();
    if (e.repeat) return;
    const live = state.status === 'racing' || state.status === 'paused';
    if (k === 'n') toggleMute();
    else if (k === 'p' || k === 'escape') { if (live) pausePressed = true; }
    else if (state.status === 'paused') pausePressed = true;
    else if (state.status === 'select') {
      if (k === 'arrowleft' || k === 'a') state = choose(state, { racerId: cycle(ids.racer, state.racerId, -1) });
      else if (k === 'arrowright' || k === 'd') state = choose(state, { racerId: cycle(ids.racer, state.racerId, 1) });
      else if (k === 'arrowup' || k === 'w') state = choose(state, { vehicleId: cycle(ids.vehicle, state.vehicleId, -1) });
      else if (k === 'arrowdown' || k === 's') state = choose(state, { vehicleId: cycle(ids.vehicle, state.vehicleId, 1) });
      else if (k === 't') state = choose(state, { trackId: cycle(ids.track, state.trackId, 1) });
      else if (k === 'm') state = choose(state, { mode: cycle(MODES, state.mode, 1) });
      else if (k === 'enter' || k === ' ') confirm();
    } else if (state.status === 'finished') { if (k === 'enter' || k === ' ') confirm(); }
    else if (k === ' ') itemPressed = true;
    else keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  const releaseInput = () => { keys.clear(); touches.clear(); };
  window.addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', releaseInput);

  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    audio.resume();
    if (inside(MUTE_BTN, p)) { toggleMute(); return; }
    if (state.status === 'select') {
      const ri = RACER_CARDS.findIndex((b) => inside(b, p));
      const vi = VEHICLE_CARDS.findIndex((b) => inside(b, p));
      const ti = TRACK_CARDS.findIndex((b) => inside(b, p));
      if (ri >= 0) state = choose(state, { racerId: ids.racer[ri] });
      else if (vi >= 0) state = choose(state, { vehicleId: ids.vehicle[vi] });
      else if (ti >= 0) state = choose(state, { trackId: ids.track[ti] });
      else if (inside(MODE_BTN, p)) state = choose(state, { mode: cycle(MODES, state.mode, 1) });
      else if (inside(START_BTN, p)) confirm();
    } else if (state.status === 'racing') {
      const action = touchAction(p, LAYOUT);
      if (action === 'item') { if (state.race.boxes.length) itemPressed = true; }
      else if (action) { touches.set(e.pointerId, action); canvas.setPointerCapture?.(e.pointerId); }
    } else if (state.status === 'paused') pausePressed = true;
    else confirm();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, (e) => touches.delete(e.pointerId));

  let trauma = 0;
  const reduced = () => reducedMotion();
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    const held = new Set(touches.values());
    const right = keys.has('arrowright') || keys.has('d') || held.has('right');
    const left = keys.has('arrowleft') || keys.has('a') || held.has('left');
    const pad = [...(navigator.getGamepads?.() ?? [])].find((g) => g?.connected);
    const padNow = readGamepad(pad);
    const edge = edgePressed(prevPad, padNow);
    prevPad = padNow;
    if (edge.item) itemPressed = true;
    if (edge.pause && (state.status === 'racing' || state.status === 'paused')) pausePressed = true;
    if (edge.confirm) confirm();
    const typed = {
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      throttle: keys.has('arrowup') || keys.has('w') || input.touch() ? 1 : 0,
      brake: keys.has('arrowdown') || keys.has('s') || held.has('brake'),
      drift: keys.has('shift') || keys.has('x') || held.has('drift'),
    };
    const drive = { ...mergeInputs(typed, { ...padNow, item: false, pause: false, confirm: false }), item: itemPressed, pause: pausePressed };
    if (state.status === 'select') bestCaptured = false;
    else if (!bestCaptured && state.race) { bestAtStart = state.best[state.mode][state.race.trackId]; bestCaptured = true; }
    const before = state;
    state = step(state, drive, dt);
    pausePressed = false;
    itemPressed = false;
    if (state !== before && state.race) {
      const fx = feedbackEvents(before, state);
      if (fx.hit && !reduced()) trauma = addTrauma(trauma, 0.5);
      for (const name of soundsFor(fx)) audio.play(name);
    }
    if (state.race) {
      const me = state.race.karts[0];
      const cd = Math.ceil(state.race.countdown);
      if (state.status === 'racing' && state.race.countdown > 0 && cd !== lastBeep) { lastBeep = cd; audio.play('beep'); }
      else if (state.status === 'racing' && state.race.countdown === 0 && lastBeep !== 0) { lastBeep = 0; audio.play('go'); audio.startMusic(); }
      audio.engine(state.status === 'racing' ? Math.max(0, me.speed) / (me.vehicle.stats.topSpeed * 1.5) : 0, me.boost > 0);
    }
    if (state.status !== lastStatus) {
      if (state.status === 'finished') { audio.play('finish'); audio.stopMusic(); audio.engine(0, false); }
      else if (state.status === 'paused' || state.status === 'select') { audio.stopMusic(); audio.engine(0, false); lastBeep = null; }
      else if (state.status === 'racing' && lastStatus === 'paused') audio.startMusic();
      lastStatus = state.status;
    }
    trauma = decayTrauma(trauma, dt, 2);
    if (isPaused(state) !== reported) { reported = isPaused(state); binding.sync(); }
    if (state.status === 'finished' && state.race.result) {
      const saved = readBest(storage);
      const { mode } = state;
      const { trackId } = state.race;
      if (state.best[mode][trackId] !== saved[mode][trackId]) writeBest(storage, { ...saved, [mode]: { ...saved[mode], [trackId]: state.best[mode][trackId] } });
    }
    ctx.clearRect(0, 0, W, H);
    if (state.status !== 'select') {
      world.render(state, now / 1000, dt, reduced());
      const sh = shakeOffset(trauma, now / 1000, 8);
      ctx.drawImage(world.canvas, sh.x, sh.y);
    }
    drawFrame(ctx, state, shownStrings(strings, input, HINT_KEYS), lg, input.touch(), bestAtStart);
    drawMute(ctx, muted);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
