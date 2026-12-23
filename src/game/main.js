// Browser side of Rainbow Paws: canvas rendering and input. The rules live in logic.js.
// UI text comes from the data-strings attribute of #game (filled by the page, no inline script).
// All art is original canvas code: no image files, no web fonts, no network.
import { createGame, step, selectCharacter, nextLevel, isPaused, setPaused, feedbackEvents, isEndScreen, soundCues, addPopups, stepPopups, COLORS, MAX_HEARTS, LEVELS } from './logic.js';
import { easeOutCubic, easeOutBack, addTrauma, decayTrauma, shakeOffset, createHitStop, reducedMotion } from './feel.js';
import { bindPause } from './pause.js';
import { drawDog, mix, ellipse, stops, sparkle } from './dog.js';
import { createBaker, fitLabel, drawTitle, drawHint, drawPickCard } from './art.js';
import { GEM_HEX, drawWorld, drawHalo, drawGem, drawThunderhead, drawJewelBar, drawScreen } from './scenes.js';
import { getStorage, loadLooks } from './look.js';
import { characters } from './characters/index.js';
import { pickLayout } from './characters/pick.js';
import { createGameRuntime } from './runtime.js';
import { createInputMode } from './input-mode.js';
import { createEndGuard } from './end-guard.js';
import { createRecords } from './records.js';
import { createSound } from './sound.js';

export { drawDog };

const W = 960;
const H = 540;
const MAX_DT = 0.05; // clamp so a background tab does not teleport objects
// One card per player (S6): the characters fill the top of each card, their name and description sit below.
const PLAYERS = characters.list({ role: 'player' });
const CARD_TEXT = 90; // card height below the character area
const CARDS = pickLayout(PLAYERS, { x: 60, y: 150, w: 840, h: 210, gap: 24 }).map((c) => ({ ...c, h: c.h + CARD_TEXT }));
const lang = () => (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es');
// Saved looks, read once at start (S3); empty means the classic dogs.
let looks = {};
// Canvas units kept free on the right of the top row: the page's pause and fullscreen buttons float over it.
let reserve = 0;
const FLASH_PERIOD = 2.2; // seconds between lightning flickers: well under 3 per second
const FLASH_LENGTH = 0.14;
// Impact feedback (game-feel): a hit is the medium tier (trauma + short hit-stop + flash), a catch is small (squash + popup).
const HIT_TRAUMA = 0.45;
const TRAUMA_DECAY = 1.6; // per second: a full trauma is gone in 0.63 s
const SHAKE_PX = 10;
const HIT_STOP_MS = 55;
const HURT_SECONDS = 0.6; // red edges and heart pulse
const SQUASH_SECONDS = 0.28;
// What render() needs from the feedback layer; render() without it draws a plain frame.
const NO_FX = { shake: { x: 0, y: 0 }, hurt: 0, squash: 0, popups: [], reduced: false, result: null };

// ---- Small helpers ----
const mod = (a, n) => ((a % n) + n) % n;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const baker = createBaker(); // scenery, gems, clouds and panels at the current backing scale

// ---- Falling things ----
function drawCrystal(ctx, c, time, reduced) {
  const id = Number(c.id) || 0;
  if (c.vx) {
    const dir = Math.sign(c.vx);
    const hex = GEM_HEX[c.color] || '#ffffff';
    for (let i = 4; i >= 1; i--) {
      ctx.globalAlpha = 0.09 * (5 - i);
      ellipse(ctx, c.x - dir * i * c.r * 0.6, c.y, c.r * (0.9 - i * 0.12), c.r * (0.6 - i * 0.08), hex);
    }
    ctx.globalAlpha = 1;
  }
  drawGem(ctx, baker, c.color, c.x, c.y, c.r, time, id, reduced);
}

function drawStorm(ctx, c, time, calm) {
  const seed = (Number(c.id) || 0) * 0.77;
  const phase = mod(time + seed, FLASH_PERIOD);
  const flash = !calm && phase < FLASH_LENGTH ? 1 - phase / FLASH_LENGTH : 0;
  drawThunderhead(ctx, baker, c.x, c.y, c.r, flash, calm ? 0 : Math.sin(time * 3 + seed * 5) * 2);
}

// Wind streaks travel in the wind's direction; the offset accumulates so a sign flip never teleports them.
let windShift = 0;
let lastTime = null;
function drawWind(ctx, wind, time) {
  const dt = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
  lastTime = time;
  if (!wind) return;
  windShift += wind * dt * 2;
  const dir = Math.sign(wind);
  const alpha = Math.min(1, Math.abs(wind) / 150) * 0.55;
  const rnd = rng(3);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const y = 40 + rnd() * (H - 80);
    const len = 40 + rnd() * 60;
    const x = mod(rnd() * (W + 200) + windShift * (0.7 + rnd() * 0.6), W + 200) - 100;
    ctx.strokeStyle = `rgba(255,255,255,${alpha * (0.5 + rnd() * 0.5)})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - dir * len * 0.5, y + Math.sin(i + time) * 5, x - dir * len, y);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- HUD, text and overlays ----
const levelName = (strings, theme) => strings.levels?.[theme] ?? '';
const levelHint = (strings, theme) => strings.hints?.[theme] ?? '';

// A hit reddens the edges only, so the storm that did it stays visible.
function drawHurt(ctx, alpha) {
  ctx.globalAlpha = alpha;
  baker.draw(ctx, 'hurt', 0, 0, W, H, (g) => {
    const f = g.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, W * 0.6);
    g.fillStyle = stops(f, [[0, 'rgba(230,30,80,0)'], [1, 'rgba(230,30,80,0.8)']]);
    g.fillRect(0, 0, W, H);
  });
  ctx.globalAlpha = 1;
}

// Floating "+points" with a small sparkle burst, driven by the popups from logic.js.
function drawPopups(ctx, popups) {
  for (const p of popups) {
    const t = p.age / p.life;
    const rise = easeOutCubic(t) * 46;
    const pop = easeOutBack(Math.min(1, t * 4));
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - t) * 2);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      sparkle(ctx, p.x + Math.cos(a) * easeOutCubic(t) * 34, p.y + Math.sin(a) * easeOutCubic(t) * 34, 7 * (1 - t), '#fff');
    }
    ctx.translate(p.x, p.y - rise);
    ctx.scale(pop, pop);
    fitLabel(ctx, p.text, 0, 0, 30, mix(GEM_HEX[p.color] || '#8a3fd0', -0.45), { outline: '#ffffff', outlineWidth: 7, weight: 900 });
    ctx.restore();
  }
}

function drawSelect(ctx, strings, chosen, time, reduced) {
  drawWorld(ctx, baker, 'meadow', time, reduced);
  const cx = W / 2 + 250 + 12 <= W - reserve ? W / 2 : (W - reserve) / 2; // moves left only when it would reach the buttons
  drawTitle(ctx, strings.title, cx, 56, 56, { maxWidth: Math.min(700, 2 * (cx - 20)), bottom: '#ffe39a' });
  drawHint(ctx, strings.choose, cx, 111, { size: 18 });
  CARDS.forEach((card, i) => {
    const player = characters.get(card.id);
    drawPickCard(ctx, baker, card, { id: card.id, name: player.name[lang()], description: player.description[lang()], on: i === chosen, time, look: looks[card.id], reduced });
  });
}

export function render(ctx, s, strings, chosen, time, fx = NO_FX) {
  if (s.status === 'select') return drawSelect(ctx, strings, chosen, time, fx.reduced);
  const theme = LEVELS[s.level - 1]?.theme ?? 'meadow';
  const shaking = fx.shake.x !== 0 || fx.shake.y !== 0;
  ctx.save();
  if (shaking) {
    // scaled up a little so the shaken edges never show the canvas border
    ctx.translate(W / 2 + fx.shake.x, H / 2 + fx.shake.y);
    ctx.scale(1.02, 1.02);
    ctx.translate(-W / 2, -H / 2);
  }
  drawWorld(ctx, baker, theme, time, fx.reduced);
  drawWind(ctx, s.wind || 0, time);
  s.clouds.forEach((c) => drawStorm(ctx, c, time, fx.reduced));
  s.crystals.forEach((c) => drawCrystal(ctx, c, time, fx.reduced));
  // Invulnerable: a soft pulse in opacity, never a hard blink (three flashes per second is the ceiling).
  const scale = characters.get(s.character).scale;
  const feet = s.dog.y + 20 * scale;
  drawHalo(ctx, baker, s.character, s.dog.x, s.dog.y - 20 * scale, 72 * scale);
  ctx.save();
  if (s.invulnerable > 0) ctx.globalAlpha = fx.reduced ? 0.6 : 0.65 + 0.3 * Math.sin(time * 14);
  ctx.translate(s.dog.x, feet);
  ctx.scale(1 + fx.squash, 1 - fx.squash); // squash and stretch around the paws
  ctx.translate(-s.dog.x, -feet);
  characters.draw(ctx, s.character, s.dog.x, s.dog.y - 20 * scale, 40, time, looks[s.character]);
  ctx.restore();
  drawPopups(ctx, fx.popups);
  ctx.restore();
  if (fx.hurt > 0) drawHurt(ctx, fx.hurt * (fx.reduced ? 0.35 : 1));
  const name = levelName(strings, theme);
  const fresh = fx.popups.find((p) => p.age < 0.3);
  drawJewelBar(ctx, baker, {
    colors: COLORS, collected: s.collected, hearts: s.hearts, maxHearts: MAX_HEARTS, reserve, hurt: fx.hurt,
    title: `${strings.level} ${s.level}/${LEVELS.length}${name ? ` · ${name}` : ''}`, score: `${strings.score}: ${s.score}`,
    pop: fresh && !fx.reduced ? { color: fresh.color, t: 1 - fresh.age / 0.3 } : null,
  });
  const show = (kind, lines) => drawScreen(ctx, baker, kind, lines, {
    time, reduced: fx.reduced,
    colors: COLORS.map((color) => ({ color, got: s.status !== 'gameover' || s.collected.includes(color) })),
    hero: (x, y) => characters.drawFitted(ctx, s.character, x, y, 46, fx.reduced ? 0 : time, looks[s.character]),
  });
  if (s.status === 'levelComplete') {
    const nextTheme = LEVELS[s.level]?.theme;
    const lines = [strings.levelComplete];
    if (nextTheme && levelName(strings, nextTheme)) lines.push(levelName(strings, nextTheme));
    if (nextTheme && levelHint(strings, nextTheme)) lines.push(levelHint(strings, nextTheme));
    lines.push(strings.next);
    show('party', lines);
  }
  // The result card: the score, then the best (or "new record" when this run beat an earlier one), then the prompt.
  const best = fx.result ? [fx.result.isNew ? strings.newRecord : `${strings.best}: ${fx.result.best}`] : [];
  if (s.status === 'won') show('party', [strings.won, `${strings.score}: ${s.score}`, ...best, strings.restart]);
  if (s.status === 'gameover') show('sorry', [strings.gameover, `${strings.score}: ${s.score}`, ...best, strings.restart]);
}

// ---- Boot ----
const HINT_KEYS = ['next', 'restart']; // prompts that name keys: each has a `<key>Touch` twin
// The string table as the player should read it right now: touch wording on touch, the plain text otherwise.
const shownStrings = (strings, input, keys) => ({ ...strings, ...Object.fromEntries(keys.map((k) => [k, input.hint(strings, k)])) });

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const inputMode = createInputMode(document);
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  looks = loadLooks(storage);
  let state = createGame({ random: Math.random, width: W, height: H });
  let chosen = 0;
  const keys = new Set();
  let pointerSide = 0; // -1 left, 1 right, 0 none
  let pausePressed = false;

  // Page pause button: drives the game's own pause (logic.setPaused is a no-op unless a run is in progress,
  // so select, level complete, won and game over screens never pause and report isPaused() === false).
  // DOM wiring only, no test harness: the pause decision itself is covered in test/game.test.js.
  const sound = createSound({ storage });
  const records = createRecords(storage, 'rainbow-paws');
  const endGuard = createEndGuard(); // result screens ignore presses for a moment
  let streak = 0; // catches since the last hit
  let heardState = state; // the state the sounds have already followed
  const binding = bindPause({
    container: root,
    isPaused: () => isPaused(state),
    pause: () => { state = setPaused(state, true); binding.sync(); },
    resume: () => { state = setPaused(state, false); binding.sync(); },
    restart: () => { state = selectCharacter(state, state.character); },
    menu: () => { state = createGame({ random: Math.random, width: W, height: H }); },
    sound,
  });
  let reported = false;

  const confirm = () => {
    if (isEndScreen(state.status) && !endGuard.ready()) return;
    if (state.status === 'select') state = selectCharacter(state, CARDS[chosen].id);
    else if (state.status === 'levelComplete') state = nextLevel(state);
    else if (state.status === 'won' || state.status === 'gameover') state = selectCharacter(state, state.character);
  };
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    if (['arrowleft', 'arrowright', 'a', 'd', 'p', 'escape', 'enter', ' '].includes(k)) e.preventDefault();
    if (k === 'p' || k === 'escape') pausePressed = true;
    else if (k === 'enter') confirm();
    else if (state.status === 'select' && (k === 'arrowleft' || k === 'a')) chosen = mod(chosen - 1, CARDS.length);
    else if (state.status === 'select' && (k === 'arrowright' || k === 'd')) chosen = mod(chosen + 1, CARDS.length);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  const releaseInput = () => { keys.clear(); pointerSide = 0; };
  window.addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', releaseInput); // no stuck key when the tab is switched away

  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    if (state.status === 'select') {
      const i = CARDS.findIndex((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h);
      if (i >= 0) { chosen = i; confirm(); }
    } else if (state.status === 'playing') {
      pointerSide = p.x < W / 2 ? -1 : 1;
      canvas.setPointerCapture?.(e.pointerId);
    } else if (state.status === 'paused') pausePressed = true;
    else confirm();
  });
  canvas.addEventListener('pointermove', (e) => { if (pointerSide) pointerSide = toCanvas(e).x < W / 2 ? -1 : 1; });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { pointerSide = 0; });

  // Feedback layer: runs on real time, so shake, popups and the flash keep going while hit-stop freezes the game.
  const hitStop = createHitStop();
  const fx = { ...NO_FX, reduced: reducedMotion() };
  let trauma = 0;
  let squashLeft = 0;
  let hurtLeft = 0;
  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  motionQuery?.addEventListener?.('change', () => { fx.reduced = reducedMotion(); });
  const addImpact = ({ caught, hit }) => {
    if (caught.length) {
      fx.popups = addPopups(fx.popups, caught);
      squashLeft = SQUASH_SECONDS;
    }
    if (hit) {
      hurtLeft = HURT_SECONDS;
      squashLeft = SQUASH_SECONDS;
      hitStop.trigger(HIT_STOP_MS);
      if (!fx.reduced) trauma = addTrauma(trauma, HIT_TRAUMA);
    }
  };

  let clock = 0; // animation time: it waits while the loop sleeps, so nothing jumps on resume
  const update = (dt, now) => {
    clock += dt;
    const input = {
      left: keys.has('arrowleft') || keys.has('a') || pointerSide < 0,
      right: keys.has('arrowright') || keys.has('d') || pointerSide > 0,
      pause: pausePressed,
    };
    pausePressed = false;
    const before = state;
    state = step(state, input, hitStop.update(dt));
    const finished = before.status === 'playing' && (state.status === 'won' || state.status === 'gameover');
    if (finished) fx.result = records.submit('score', state.score); // game over counts as finished
    else if (state.status !== 'won' && state.status !== 'gameover') fx.result = null;
    if (state !== before) addImpact(feedbackEvents(before, state));
    if (state !== heardState) { // since the last frame: a press changes the state between frames
      const heard = soundCues(heardState, state, streak, finished && fx.result.isNew);
      streak = heard.streak;
      for (const { name, streak: pitch } of heard.cues) sound.play(name, { streak: pitch });
      heardState = state;
    }
    endGuard.update(isEndScreen(state.status), dt);
    trauma = decayTrauma(trauma, dt, TRAUMA_DECAY);
    squashLeft = Math.max(0, squashLeft - dt);
    hurtLeft = Math.max(0, hurtLeft - dt);
    fx.popups = stepPopups(fx.popups, dt);
    fx.shake = shakeOffset(trauma, now / 1000, SHAKE_PX);
    fx.hurt = hurtLeft / HURT_SECONDS;
    fx.squash = easeOutCubic(squashLeft / SQUASH_SECONDS) * (fx.reduced ? 0.04 : 0.14) * (hurtLeft > 0 ? 1.5 : 1);
    if (isPaused(state) !== reported) { reported = isPaused(state); binding.sync(); } // P/Esc/tap, game over, restart
  };
  const draw = (now, view) => {
    baker.setScale(view.scale);
    reserve = view.reserveRight;
    render(ctx, state, shownStrings(strings, inputMode, HINT_KEYS), chosen, clock, fx);
  };
  // Pausing lets the last popup, shake and flash finish; then the picture is still.
  const idle = () => isPaused(state) && !fx.popups.length && trauma === 0 && squashLeft === 0 && hurtLeft === 0;
  createGameRuntime({ canvas, ctx, container: root, update, render: draw, idle, maxDt: MAX_DT }).start();
}

if (typeof document !== 'undefined') start();
