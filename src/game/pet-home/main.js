// Casa de Patitas: drawing and input. Rules live in logic.js, layout/timing in view.js, the pet's art in rig.js (the art slot);
// strings come from data-strings on #game. Static art (the two rooms) is baked once into canvases and the pet is a baked sprite:
// the frame loop creates no gradients. REAL TIME: the pet's clock is Date.now(). `tick` advances the rules once per second (never
// per frame) and the pause overlay only freezes animation and input: the clock keeps running (a paused page does not silently
// age the pet beyond real time, and does not stop it either). Nothing here is exported: the page imports the module.
import { heart, sparkle } from '../dog.js';
import { characters } from '../characters/index.js';
import { bindPause, drawPauseOverlay } from '../pause.js';
import { getStorage, loadLooks, DOGS } from '../look.js';
import { reducedMotion } from '../feel.js';
import { measureReserve, measureReserveBottom } from '../safe-area.js';
import { createInputMode } from '../input-mode.js';
import { NEEDS } from './data.js';
import { newPet, adopt, advance, act, wake, mood, stage, intent, isNight, localHour } from './logic.js';
import { createSave, parseSave, KEY } from './save.js';
import { drawPet, prewarmPet, poseFor, stageScale } from './rig.js';
import {
  W, H, WAKE_WINDOW_S, SHOW_AWAY_MS, controlUnits, fill, needTier, barFill, warnPulse, layout, hitTarget, moveRoom, petStep,
  offlineSummary, nightTint, soonHint, wantsRoom, roomTier, refuseText, wakeTap, tapReset, arcAt, floatAt, approach, stepCounter,
  fitText, selectLayout, hitCard,
} from './view.js';

const MAX_DT = 0.05;
const SAVE_EVERY_MS = 5000;
const PINK = '#e0218a';
const INK = '#5a2a6a';
const FONT = 'system-ui, sans-serif';
const TIER_COLOR = { ok: '#3bb273', pronto: '#f2c230', warn: '#f28b30' };
const WALL_Y = 330; // where the wall ends and the floor starts in both rooms
const lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es';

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
function textBox(ctx, str, r, color, max = 18) {
  const f = fitText(str, r.w - 8, r.h, max);
  const lh = f.size * 1.2;
  const y0 = r.y + r.h / 2 - (f.lines.length * lh) / 2 + lh / 2;
  f.lines.forEach((line, i) => text(ctx, line, r.x + r.w / 2, y0 + i * lh, f.size, color, 'center', r.w - 8));
}
function plate(ctx, r, alpha = 0.8, radius = 14) {
  roundRect(ctx, r.x, r.y, r.w, r.h, Math.min(radius, r.h / 2));
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(224,33,138,0.35)';
  ctx.stroke();
}

// ---- Cached sprites: the two rooms, painted once (gradients live only here) ----
const sprites = new Map();
function sprite(key, w, h, paint) {
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  sprites.set(key, c);
  return c;
}
function windowFrame(g, x, y, w, h, sky) {
  const grad = g.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, sky[0]);
  grad.addColorStop(1, sky[1]);
  roundRect(g, x, y, w, h, 10);
  g.fillStyle = grad;
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = '#ffffff';
  g.fillRect(x + w / 2 - 3, y, 6, h);
  g.fillRect(x, y + h / 2 - 3, w, 6);
}
function roomSprite(room) {
  return sprite(`room:${room}`, W, H, (g) => {
    const kitchen = room === 'cocina';
    const wall = g.createLinearGradient(0, 0, 0, WALL_Y);
    wall.addColorStop(0, kitchen ? '#fff4c9' : '#ffe1f0');
    wall.addColorStop(1, kitchen ? '#ffe3a0' : '#f1d6ff');
    g.fillStyle = wall;
    g.fillRect(0, 0, W, WALL_Y);
    const floor = g.createLinearGradient(0, WALL_Y, 0, H);
    floor.addColorStop(0, kitchen ? '#f6f1ff' : '#eab98a');
    floor.addColorStop(1, kitchen ? '#d9ceee' : '#c98f5c');
    g.fillStyle = floor;
    g.fillRect(0, WALL_Y, W, H - WALL_Y);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.fillRect(0, WALL_Y - 8, W, 8); // baseboard
    if (kitchen) {
      for (let row = 0; row < 7; row += 1) for (let col = 0; col < 16; col += 1) {
        if ((row + col) % 2) { g.fillStyle = 'rgba(160,130,210,0.22)'; g.fillRect(col * 60, WALL_Y + row * 30, 60, 30); }
      }
      g.strokeStyle = 'rgba(200,150,60,0.25)';
      g.lineWidth = 2;
      for (let x = 0; x <= W; x += 40) { g.beginPath(); g.moveTo(x, 190); g.lineTo(x, WALL_Y - 8); g.stroke(); }
      for (let y = 190; y <= WALL_Y - 8; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.fillStyle = '#ffb3d1';
      g.fillRect(340, 40, 560, 90); // cabinets
      g.strokeStyle = '#c4527f';
      g.lineWidth = 3;
      for (let x = 340; x < 900; x += 112) { g.strokeRect(x, 40, 112, 90); g.fillStyle = '#ffffff'; g.fillRect(x + 50, 100, 12, 6); }
      windowFrame(g, 600, 150, 150, 110, ['#bfe7ff', '#eaf7ff']);
    } else {
      windowFrame(g, 690, 70, 170, 150, ['#bfe7ff', '#f7e6ff']);
      g.strokeStyle = '#e0218a';
      g.lineWidth = 6;
      g.strokeRect(520, 80, 100, 80); // a picture
      g.fillStyle = '#ffd23f';
      sparkle(g, 570, 120, 22, '#ffd23f');
      g.strokeStyle = 'rgba(140,80,40,0.22)';
      g.lineWidth = 2;
      for (let y = WALL_Y + 34; y < H; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      g.beginPath();
      g.ellipse(560, 450, 270, 52, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255,150,205,0.55)';
      g.fill();
    }
  });
}

// ---- Objects and need icons (flat fills, canvas primitives, no emoji) ----
function drawBowl(ctx, r, kibble) {
  const cx = r.x + r.w / 2;
  const base = r.y + r.h - 6;
  const w = r.w * 0.8;
  const rimY = base - r.h * 0.34;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, rimY);
  ctx.quadraticCurveTo(cx - w * 0.42, base, cx - w * 0.25, base);
  ctx.lineTo(cx + w * 0.25, base);
  ctx.quadraticCurveTo(cx + w * 0.42, base, cx + w / 2, rimY);
  ctx.closePath();
  ctx.fillStyle = '#ff7eb6';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#b2276f';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, rimY, w / 2, r.h * 0.09, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd0e6';
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < kibble; i += 1) {
    ctx.beginPath();
    ctx.arc(cx + (((i * 37) % 11) - 5) * (w / 24), rimY - 1 - (i % 3) * 3, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#c98a4b';
    ctx.fill();
  }
  heart(ctx, cx, base - r.h * 0.12, r.h * 0.1, '#ffffff');
}
function drawBall(ctx, cx, cy, rad, spin) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(spin);
  ctx.beginPath();
  ctx.arc(0, 0, rad, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d99a00';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, rad * 0.62, -0.9, 0.9);
  ctx.strokeStyle = '#ff6f91';
  ctx.lineWidth = rad * 0.22;
  ctx.stroke();
  ctx.restore();
}
function needIcon(ctx, need, r, color) {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const s = r.w / 2;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (need === 'food') {
    ctx.moveTo(cx - s, cy - s * 0.1);
    ctx.quadraticCurveTo(cx - s * 0.8, cy + s * 0.9, cx, cy + s * 0.9);
    ctx.quadraticCurveTo(cx + s * 0.8, cy + s * 0.9, cx + s, cy - s * 0.1);
    ctx.closePath();
    ctx.fill();
    for (const dx of [-0.4, 0, 0.4]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy - s * 0.35, s * 0.2, 0, Math.PI * 2); ctx.fill(); }
  } else if (need === 'play') {
    ctx.arc(cx, cy, s * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.5, -0.9, 0.9);
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  } else if (need === 'sleep') {
    ctx.arc(cx, cy, s * 0.9, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.45, cy - s * 0.25, s * 0.75, 0, Math.PI * 2, true);
    ctx.fill('evenodd');
  } else if (need === 'clean') {
    for (const [dx, dy, k] of [[-0.35, 0.3, 0.5], [0.35, 0.45, 0.4], [0.05, -0.4, 0.55]]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, s * k, 0, Math.PI * 2); ctx.stroke(); }
  } else heart(ctx, cx, cy, s * 0.95, color);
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
  let looks = loadLooks(storage); // the shared look of each dog (the one 'Use this look in all games' of Style Chests saves)
  let reduced = reducedMotion();
  const baseLabel = canvas.getAttribute('aria-label') ?? '';

  const t0 = Date.now();
  let saved = null;
  try { saved = parseSave(storage?.getItem(KEY), t0); } catch { saved = null; }
  let state = saved ? advance(save.load(t0), t0).state : newPet({ now: t0 });
  const firstSummary = saved ? advance(save.load(t0), t0).summary : null;

  const ui = {
    screen: saved ? 'game' : 'pick', room: 'sala', clock: 0, paused: false, showFocus: false, chosen: Math.max(0, DOGS.indexOf(state.dog)),
    toast: null, armedReset: 0, wakeArmed: 0, anim: null, petX: 0, ts: 44, reserve: 0, reserveBottom: 0, l: null, hour: localHour(t0),
  };
  const pointer = { id: null, x: -1, y: -1, down: false, start: null };
  let acc = { t: 0, done: false };
  let petProgress = 0;
  let heartTimer = 0;
  let fx = { parts: [], floats: [] };
  const shown = { needs: { ...state.needs }, hearts: state.hearts, pulse: 0 };
  let lastTick = t0;
  let lastSave = 0;
  let lastSig = '';
  let warming = true;
  let warmKey = '';
  let statusKey = '';
  let layoutKey = '';

  const say = (message, seconds = 2.6) => { ui.toast = { text: message, until: ui.clock + seconds }; };
  const sig = () => `${NEEDS.map((n) => Math.round(state.needs[n] * 2)).join(',')}|${state.hearts}|${state.asleep}|${state.stats.actions}`;
  const persist = (now = Date.now()) => {
    if (!save.save(state) && !save.persistent) say(strings.storageOff, 5);
    lastSave = now;
    lastSig = sig();
  };
  if (firstSummary) {
    const msg = offlineSummary(firstSummary, strings);
    if (msg) say(msg, 6);
  }

  // The rules advance once per second of REAL time, whether or not the page is paused or was hidden (then the whole gap is applied).
  const tick = (now, force = false) => {
    if (ui.screen !== 'game') return;
    if (!force && now >= lastTick && now - lastTick < 1000) return;
    const r = advance(state, now);
    state = r.state;
    lastTick = now;
    ui.hour = localHour(now);
    if (r.summary.appliedMs >= SHOW_AWAY_MS) {
      const msg = offlineSummary(r.summary, strings);
      if (msg) say(msg, 6);
    }
    if (now - lastSave >= SAVE_EVERY_MS && sig() !== lastSig) persist(now);
  };
  const flush = () => { if (ui.screen === 'game') { tick(Date.now(), true); persist(); } };

  const isPaused = () => ui.screen === 'game' && ui.paused;
  const releasePointer = () => { pointer.id = null; pointer.down = false; pointer.start = null; acc = { t: 0, done: false }; petProgress = 0; };
  const pause = () => { if (ui.screen === 'game') { ui.paused = true; releasePointer(); pauseBinding.sync(); } };
  const resume = () => { ui.paused = false; pauseBinding.sync(); };
  const pauseBinding = bindPause({ container: root, isPaused, pause, resume });

  const popHearts = (x, y, n) => {
    for (let i = 0; i < n && fx.parts.length < 60; i += 1) fx.parts.push({ kind: 'heart', x: x + (i - n / 2) * 14, y, vx: (i - n / 2) * 8, vy: -50 - i * 6, g: -10, age: 0, life: 1.3, size: 9 });
  };
  const spawnPellets = (l) => {
    const o = l.object;
    for (let i = 0; i < 7; i += 1) fx.parts.push({ kind: 'pellet', x: o.x + o.w / 2 + (i - 3) * 6, y: o.y - 60 - i * 12, vx: 0, vy: 0, g: 520, age: 0, life: 0.55 + i * 0.05, size: 4 });
  };
  const reward = (l, kind) => {
    const y = l.pet.feetY - 2.1 * l.pet.r;
    fx.floats.push({ x: ui.petX, y, age: 0, life: 1.2, text: '+1' });
    shown.pulse = 1;
    if (!reduced) popHearts(ui.petX, y + 20, kind === 'pet' ? 5 : 3);
  };

  // A care action: advance to now first, then act. Refusals are soft toasts; success pops a heart.
  const doAction = (kind) => {
    const l = ui.l;
    const now = Date.now();
    tick(now, true);
    if (state.asleep) {
      if (!isNight(now)) { say(strings.refuse.asleep); return; }
      const w = wakeTap(ui.wakeArmed, ui.clock);
      ui.wakeArmed = w.armedUntil;
      if (!w.wake) { say(strings.wakeWarn, WAKE_WINDOW_S); return; }
      const res = wake(state, now);
      if (res.ok) { state = res.state; ui.anim = { kind: 'grumpy', age: 0, dur: 2 }; say(strings.woke, 3); persist(now); }
      return;
    }
    const r = act(state, kind, now);
    if (!r.ok) { const msg = refuseText(strings, kind, r.reason); if (msg) say(msg, 2.2); return; }
    state = r.state;
    persist(now);
    reward(l, kind);
    if (kind === 'feed') { ui.anim = { kind: 'feed', age: 0, dur: 1.8 }; if (!reduced) spawnPellets(l); } else if (kind === 'play') ui.anim = { kind: 'play', age: 0, dur: reduced ? 1 : 2.6 };
    else ui.anim = { kind: 'pet', age: 0, dur: 1.4 };
  };

  const adoptDog = (dog) => {
    const now = Date.now();
    state = adopt(state, dog, now);
    ui.screen = 'game';
    ui.room = 'sala';
    ui.anim = null;
    lastTick = now;
    shown.needs = { ...state.needs };
    shown.hearts = state.hearts;
    warming = true;
    ui.petX = 0;
    persist(now);
  };

  const activate = (id) => {
    if (ui.screen === 'pick') { if (id) adoptDog(id); return; }
    if (id.startsWith('room:')) { ui.room = id.slice(5); return; }
    if (id === 'bowl') doAction('feed');
    else if (id === 'ball') doAction('play');
    else if (id === 'reset') {
      const r = tapReset(ui.armedReset, ui.clock * 1000);
      ui.armedReset = r.armedUntil;
      if (r.fire) { ui.screen = 'pick'; ui.chosen = Math.max(0, DOGS.indexOf(state.dog)); flush(); }
    }
  };

  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };
  const targetAt = (p) => (ui.screen === 'pick' ? hitCard(selectLayout(), p) : ui.l ? hitTarget(ui.l, p, ui.petX) : null);

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'p') { if (isPaused()) resume(); else pause(); return; }
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    if (!['arrowleft', 'arrowright', 'enter', ' '].includes(k)) return;
    e.preventDefault();
    if (isPaused()) { resume(); return; }
    ui.showFocus = true;
    if (ui.screen === 'pick') {
      if (k === 'arrowleft') ui.chosen = Math.max(0, ui.chosen - 1);
      else if (k === 'arrowright') ui.chosen = Math.min(DOGS.length - 1, ui.chosen + 1);
      else activate(DOGS[ui.chosen]);
      return;
    }
    if (k === 'arrowleft') ui.room = moveRoom(ui.room, -1);
    else if (k === 'arrowright') ui.room = moveRoom(ui.room, 1);
    else if (k === 'enter') activate(ui.l.object.id);
    else doAction('pet');
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (isPaused()) { resume(); return; }
    if (pointer.id !== null) return; // one finger at a time
    const p = toCanvas(e);
    pointer.id = e.pointerId;
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.start = targetAt(p);
    ui.showFocus = false;
    if (ui.screen === 'pick' && pointer.start) ui.chosen = Math.max(0, DOGS.indexOf(pointer.start));
    try { canvas.setPointerCapture?.(e.pointerId); } catch { /* not capturable */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointer.id) return;
    const p = toCanvas(e);
    pointer.x = p.x;
    pointer.y = p.y;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pointer.id) return;
    const p = toCanvas(e);
    const start = pointer.start;
    const wasDone = acc.done;
    releasePointer();
    const end = targetAt(p);
    if (!start || end !== start) return;
    if (start === 'pet') {
      if (state.asleep) doAction('pet');
      else if (!wasDone) ui.anim = { kind: 'pet', age: 0, dur: 0.6 }; // a plain tap on her: a little hop, no reward
    } else activate(start);
  });
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('lostpointercapture', releasePointer);
  window.addEventListener('blur', releasePointer);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { releasePointer(); flush(); } else { looks = loadLooks(storage); tick(Date.now(), true); }
  });
  window.addEventListener('pagehide', flush);

  const currentLayout = () => {
    const right = W - Math.max(20, ui.reserve);
    const key = `${ui.ts}|${right}|${ui.reserveBottom}|${ui.room}`;
    if (key !== layoutKey || !ui.l) { layoutKey = key; ui.l = layout({ ts: ui.ts, right, bottom: ui.reserveBottom, room: ui.room }); }
    return ui.l;
  };

  // ---- Per-frame update (frozen while paused) ----
  const step = (dt) => {
    ui.clock += dt;
    if (ui.toast && ui.clock > ui.toast.until) ui.toast = null;
    if (ui.armedReset && ui.clock * 1000 > ui.armedReset) ui.armedReset = 0;
    if (ui.screen !== 'game') return;
    const l = currentLayout();
    if (ui.anim) { ui.anim.age += dt; if (ui.anim.age >= ui.anim.dur) ui.anim = null; }
    // drag over the pet: 0.9 s of continuous drag is one pet
    const over = pointer.down && (pointer.start === null || pointer.start === 'pet') && hitTarget(l, pointer, ui.petX) === 'pet' && !state.asleep;
    const r = petStep(acc, { down: pointer.down, over }, dt);
    acc = r.acc;
    petProgress = r.progress;
    if (over && !r.acc.done && !reduced) {
      heartTimer -= dt;
      if (heartTimer <= 0) { heartTimer = 0.35; popHearts(ui.petX, l.pet.feetY - 2 * l.pet.r, 1); }
    }
    if (r.fire) doAction('pet');
    for (const n of NEEDS) shown.needs[n] = reduced ? state.needs[n] : approach(shown.needs[n], state.needs[n], dt, 5);
    shown.hearts = reduced ? state.hearts : stepCounter(shown.hearts, state.hearts, dt, 6);
    shown.pulse = Math.max(0, shown.pulse - dt * 3);
    // where the pet stands: next to the bowl while eating or when hungry in the kitchen, chasing the ball
    let target = l.pet.home;
    if (!state.asleep) {
      if (ui.anim?.kind === 'feed' || wantsRoom(intent(state)) === ui.room) target = l.pet.near;
      if (ui.anim?.kind === 'play' && !reduced) target = ballSpot(l).x;
    }
    ui.petX = ui.petX === 0 || reduced ? target : approach(ui.petX, target, dt, 5);
    for (const p of fx.parts) { p.age += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    fx.parts = fx.parts.filter((p) => p.age < p.life);
    for (const f of fx.floats) f.age += dt;
    fx.floats = fx.floats.filter((f) => f.age < f.life);
  };

  // The ball: at rest on its slot, or thrown to a spot on the pet's side, bounced and brought back (the play animation).
  const ballHome = (l) => ({ x: l.object.x + l.object.w / 2, y: l.object.y + l.object.h - l.object.w * 0.3 });
  const ballSpot = (l) => ({ x: l.stage.x + l.pet.r * 1.0, y: l.pet.feetY - l.pet.r * 0.2 });
  const ballAtNow = (l) => {
    const home = ballHome(l);
    if (ui.anim?.kind !== 'play' || reduced) return { ...home, air: 0 };
    const a = ui.anim.age;
    const spot = ballSpot(l);
    if (a < 0.9) return { ...arcAt(a, 0.9, home, spot, 140), air: 1 };
    if (a < 1.8) return { x: spot.x, y: spot.y - Math.abs(Math.sin((a - 0.9) * 7)) * 14, air: 0 };
    return { ...arcAt(a - 1.8, 0.8, spot, home, 90), air: 1 };
  };

  // ---- Drawing ----
  const drawFx = () => {
    for (const p of fx.parts) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      if (p.kind === 'heart') heart(ctx, p.x, p.y, p.size, PINK);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fillStyle = '#c98a4b'; ctx.fill(); }
    }
    for (const f of fx.floats) {
      const { alpha, rise } = floatAt(f.age, f.life, reduced);
      ctx.globalAlpha = alpha;
      text(ctx, f.text, f.x, f.y - rise, 28, PINK);
    }
    ctx.globalAlpha = 1;
  };

  const drawPetScene = (l) => {
    const m = mood(state);
    const kind = ui.anim?.kind;
    let pose = poseFor({ mood: m, asleep: state.asleep, action: petProgress > 0 ? 'pet' : kind }, ui.clock, { calm: reduced });
    if (!state.asleep && kind === 'grumpy') pose = 'sad';
    const st = stage(state);
    const shadowW = l.pet.r * 0.95 * stageScale(st);
    ctx.beginPath();
    ctx.ellipse(ui.petX, l.pet.feetY + 2, shadowW, shadowW * 0.22, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(60,20,90,0.2)';
    ctx.fill();
    drawPet(ctx, { dog: state.dog, look: looks[state.dog], pose, t: ui.clock, stage: st, mood: m, reduced }, ui.petX, l.pet.feetY, l.pet.r);
    if (petProgress > 0 && petProgress < 1 && !state.asleep) {
      ctx.beginPath();
      ctx.arc(ui.petX, l.pet.feetY - 1.1 * l.pet.r, l.pet.r * 1.15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * petProgress);
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.strokeStyle = PINK;
      ctx.stroke();
    }
  };

  const drawHud = (l) => {
    for (const r of l.rooms) {
      const on = ui.room === r.room;
      roundRect(ctx, r.x, r.y, r.w, r.h, Math.min(18, r.h / 2));
      ctx.fillStyle = on ? PINK : 'rgba(255,255,255,0.92)';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = on ? '#a8135f' : PINK;
      ctx.stroke();
      text(ctx, strings.rooms[r.room], r.x + r.w / 2, r.y + r.h / 2, 20, on ? '#ffffff' : INK, 'center', r.w - 16);
      const tier = roomTier(r.room, state.needs);
      if (tier !== 'ok' && !state.asleep) {
        ctx.beginPath();
        ctx.arc(r.x + r.w - 12, r.y + 12, 8, 0, Math.PI * 2);
        ctx.fillStyle = TIER_COLOR[tier];
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    }
    const h = l.hearts;
    plate(ctx, h, 0.92, 22);
    const sc = 1 + 0.2 * shown.pulse;
    heart(ctx, h.x + 26, h.y + h.h / 2, 13 * sc, PINK);
    text(ctx, `${Math.round(shown.hearts)}`, h.x + 50, h.y + h.h / 2, 22, INK, 'left', h.w - 62);
    plate(ctx, l.panel, 0.86, 16);
    for (const row of l.rows) {
      const value = state.needs[row.need];
      const tier = needTier(value);
      const color = TIER_COLOR[tier];
      needIcon(ctx, row.need, row.icon, INK);
      text(ctx, strings.needs[row.need], row.label.x, row.y + row.h / 2, 14, INK, 'left', row.label.w);
      const b = row.bar;
      roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
      ctx.fillStyle = 'rgba(120,90,160,0.18)';
      ctx.fill();
      ctx.globalAlpha = tier === 'warn' ? warnPulse(ui.clock, reduced) : 1;
      roundRect(ctx, b.x, b.y, Math.max(b.h, b.w * barFill(shown.needs[row.need])), b.h, b.h / 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = tier === 'warn' ? 3 : 1.5;
      roundRect(ctx, b.x, b.y, b.w, b.h, b.h / 2);
      ctx.strokeStyle = tier === 'warn' ? '#b85a00' : 'rgba(120,90,160,0.55)';
      ctx.stroke();
      if (tier !== 'ok') { // a shape as well as a colour: a dot when she will need it soon, a '!' when she needs it now
        const mx = b.x + b.w - b.h * 0.9;
        ctx.beginPath();
        ctx.arc(mx, b.y + b.h / 2, b.h * (tier === 'warn' ? 0.85 : 0.45), 0, Math.PI * 2);
        ctx.fillStyle = tier === 'warn' ? '#ffffff' : INK;
        ctx.fill();
        if (tier === 'warn') text(ctx, '!', mx, b.y + b.h / 2 + 1, Math.max(10, b.h), '#b85a00');
      }
    }
    const hint = soonHint(state.needs, strings, state.asleep);
    const hintText = state.asleep ? strings.refuse.asleep : hint?.text ?? inputMode.hint(strings, ui.room === 'cocina' ? 'hintCocina' : 'hintSala');
    textBox(ctx, hintText, l.hint, hint?.tier === 'warn' ? '#b85a00' : INK, 15);
    const st = fill(strings.status, { name: state.name, stage: strings.stages[stage(state)], mood: strings.moods[mood(state)] });
    plate(ctx, l.status, 0.8, 14);
    text(ctx, st, l.status.x + l.status.w / 2, l.status.y + l.status.h / 2, 18, INK, 'center', l.status.w - 12);
    const rs = l.reset;
    roundRect(ctx, rs.x, rs.y, rs.w, rs.h, Math.min(16, rs.h / 2));
    ctx.fillStyle = ui.armedReset ? '#ffe3e0' : 'rgba(255,255,255,0.9)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = ui.armedReset ? '#b3261e' : PINK;
    ctx.stroke();
    textBox(ctx, ui.armedReset ? strings.resetConfirm : strings.reset, rs, ui.armedReset ? '#b3261e' : INK, 16);
    if (ui.toast) { plate(ctx, l.toast, 0.92, 14); textBox(ctx, ui.toast.text, l.toast, '#7a2a6a', 18); }
  };

  const drawGame = () => {
    const l = currentLayout();
    ctx.drawImage(roomSprite(ui.room), 0, 0);
    const o = l.object;
    if (o.id === 'bowl') drawBowl(ctx, o, Math.ceil(state.needs.food / 14));
    else {
      const b = ballAtNow(l);
      if (b.air) { ctx.beginPath(); ctx.ellipse(b.x, l.pet.feetY, 16, 5, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(60,20,90,0.2)'; ctx.fill(); }
      drawBall(ctx, b.x, b.y, o.w * 0.28, reduced ? 0 : b.x * 0.05);
    }
    if (ui.showFocus) {
      roundRect(ctx, o.x - 4, o.y - 4, o.w + 8, o.h + 8, 16);
      ctx.lineWidth = 4;
      ctx.setLineDash([9, 6]);
      ctx.strokeStyle = '#2b1a6b';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawPetScene(l);
    drawFx();
    const dark = nightTint(ui.hour, reduced);
    if (dark > 0) { ctx.fillStyle = `rgba(15,10,70,${dark})`; ctx.fillRect(0, 0, W, H); }
    drawHud(l);
  };

  const drawPick = () => {
    ctx.fillStyle = '#f6e6ff';
    ctx.fillRect(0, 0, W, H);
    const cx = (W - ui.reserve) / 2;
    text(ctx, strings.title, cx, 54, 40, PINK, 'center', W - ui.reserve - 24);
    text(ctx, strings.pickTitle, cx, 100, 22, INK);
    selectLayout().forEach((c, i) => {
      const on = ui.chosen === i;
      plate(ctx, c, on ? 0.95 : 0.6, 18);
      if (on) { roundRect(ctx, c.x - 5, c.y - 5, c.w + 10, c.h + 10, 22); ctx.strokeStyle = PINK; ctx.lineWidth = 5; ctx.stroke(); }
      const r = on ? c.r : c.r * 0.85;
      drawPet(ctx, { dog: c.id, look: looks[c.id], pose: 'idle', t: ui.clock + i, stage: 'adulta', reduced }, c.cx, c.y + c.h * 0.4 + r * 1.1, r);
      const def = characters.get(c.id);
      text(ctx, def.name[lang], c.cx, c.y + c.h - 48, 28, on ? PINK : INK, 'center', c.w - 20);
      text(ctx, def.description[lang], c.cx, c.y + c.h - 22, 14, INK, 'center', c.w - 20);
    });
    text(ctx, inputMode.hint(strings, 'pickHint'), W / 2, 482, 18, INK, 'center', W - 60);
  };

  const render = () => {
    if (ui.screen === 'pick') drawPick();
    else drawGame();
    if (isPaused()) {
      drawPauseOverlay(ctx, W, H, strings.paused);
      text(ctx, inputMode.hint(strings, 'resume'), W / 2, H / 2 + H / 10, 22, '#ffffff', 'center', W - 60);
    }
  };

  let last = performance.now();
  const frameLoop = (now) => {
    reduced = reducedMotion();
    const dt = Math.min(MAX_DT, (now - last) / 1000);
    last = now;
    ui.ts = controlUnits(canvas.clientWidth);
    ui.reserveBottom = measureReserveBottom(root, canvas);
    ui.reserve = measureReserve(root, canvas); // stays right on resize, rotation and fullscreen
    tick(Date.now()); // real time keeps counting during pause
    if (!isPaused()) step(dt);
    else if (ui.screen === 'game') currentLayout();
    if (ui.screen === 'game') {
      const l = currentLayout();
      const key = `${state.dog}|${looks[state.dog]?.bow}|${stage(state)}|${Math.round(l.pet.r)}`;
      if (key !== warmKey) { warmKey = key; warming = true; }
      if (warming) warming = prewarmPet({ dog: state.dog, look: looks[state.dog], stage: stage(state), r: l.pet.r }); // one sprite per frame
      const label = `${baseLabel}. ${fill(strings.status, { name: state.name, stage: strings.stages[stage(state)], mood: strings.moods[mood(state)] })}`;
      if (label !== statusKey) { statusKey = label; canvas.setAttribute('aria-label', label); }
    }
    render();
    requestAnimationFrame(frameLoop);
  };
  requestAnimationFrame(frameLoop);
}

if (typeof document !== 'undefined') start();
