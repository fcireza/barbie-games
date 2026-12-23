// Cloud Glide: drawing and input. Rules live in logic.js; text comes from data-strings on #game.
import { sparkle, heart } from '../dog.js';
import { createBaker, fitLabel, roundRect, drawTitle, drawHint, drawPickCard, DISPLAY_FONT } from '../art.js';
import { drawConfetti } from '../scenes.js';
import { drawWorld, drawPillars, drawStar, drawHalo, drawTrail, drawDizzy, drawHurt, drawPlaque, paintStar } from './sky.js';
import { getStorage, loadLooks, loadDog, saveDog, DOGS } from '../look.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import {
  W, H, DOG_X, COL_W, STAGES, STAGE_LENGTH, MAX_HEARTS, STAR_POINTS, INVULN, createGame, startGame, nextStage, step, isPaused, setPaused,
  isRising, feedbackEvents, isEndScreen, isNewRecord, soundCues, squashFor, rightPanelWidth,
} from './logic.js';
import { bindPause } from '../pause.js';
import { easeOutCubic, addTrauma, decayTrauma, shakeOffset, createHitStop, reducedMotion } from '../feel.js';
import { createGameRuntime } from '../runtime.js';
import { createInputMode } from '../input-mode.js';
import { createEndGuard } from '../end-guard.js';
import { createSound } from '../sound.js';

const MAX_DT = 0.05;
const BEST_KEY = 'cloud-glide-best';
const PINK = '#ff4f9e';
// One card per player (S6): the characters fill the top of each card, their name and description sit below.
const CARD_TEXT = 90; // card height below the character area
const CARDS = pickLayout(characters.list({ role: 'player' }), { x: 60, y: 150, w: 840, h: 210, gap: 24 }).map((c) => ({ ...c, h: c.h + CARD_TEXT }));
// Feedback tuning: a hit is the only thing that shakes and freezes; a star is a small, happy sparkle.
const HIT_STOP_MS = 60;
const HIT_TRAUMA = 0.45;
const TRAUMA_DECAY = 2.2;
const SHAKE_PX = 8;
const FLASH_SECONDS = 0.45; // red edges after a hit, at most one per invulnerable window
const POPUP_SECONDS = 0.8;
const SPARK_SECONDS = 0.45;
const NO_FX = { shake: { x: 0, y: 0 }, flash: 0, popups: [], sparks: [], reduced: false, record: false };
const HINT_KEYS = ['pickHint', 'riseHint', 'nextHint', 'againHint']; // prompts that name keys: each has a `<key>Touch` twin
// The string table as the player should read it right now: touch wording on touch, the plain text otherwise.
const shownStrings = (strings, input, keys) => ({ ...strings, ...Object.fromEntries(keys.map((k) => [k, input.hint(strings, k)])) });
let reserve = 0; // canvas units at the top-right kept free for the page's pause and fullscreen buttons
const lang = () => (typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es');

export function readBest(storage) {
  try {
    const raw = storage?.getItem(BEST_KEY);
    return /^\d+$/.test(raw ?? '') ? Number(raw) : 0;
  } catch {
    return 0;
  }
}

export function writeBest(storage, best) {
  try {
    storage?.setItem(BEST_KEY, String(best));
  } catch {
    // Storage may be blocked; the best score then lasts for this visit only.
  }
}

const baker = createBaker(); // skies, pillars, stars and panels at the current backing scale

function text(ctx, str, x, y, size, fill, align = 'center', maxWidth = W - 80) {
  fitLabel(ctx, str, x, y, size, fill, { align, maxWidth, font: DISPLAY_FONT, weight: 800 });
}

function drawHud(ctx, s, strings) {
  drawPlaque(ctx, baker, 16, 12, 330, 70);
  for (let i = 0; i < MAX_HEARTS; i++) {
    const x = 50 + i * 42;
    heart(ctx, x, 49, 18, i < s.hearts ? '#ffffff' : 'rgba(226,214,255,0.4)');
    heart(ctx, x, 49, 15, i < s.hearts ? PINK : '#2c1a58');
  }
  text(ctx, `${strings.score}: ${s.score}`, 176, 35, 22, '#ffe9a0', 'left', 156);
  text(ctx, `${strings.best}: ${s.best}`, 176, 62, 17, '#e6dcff', 'left', 156);
  const pw = rightPanelWidth(reserve); // the stage panel stops left of the page buttons
  const px = W - 16 - reserve - pw;
  const bar = pw - 56;
  drawPlaque(ctx, baker, px, 12, pw, 70);
  text(ctx, `${strings.stage} ${s.stage + 1}/${STAGES.length} · ${strings.stageNames[STAGES[s.stage].id]}`, px + pw / 2, 35, 20, '#ffffff', 'center', pw - 30);
  const done = Math.min(1, s.distance / STAGE_LENGTH);
  roundRect(ctx, px + 20, 56, bar, 12, 6);
  ctx.fillStyle = '#150b36';
  ctx.fill();
  roundRect(ctx, px + 20, 56, Math.max(12, bar * done), 12, 6);
  ctx.fillStyle = PINK;
  ctx.fill();
  // a star waits at the end of the flight; the pale tick is where the pup is
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px + 20 + Math.max(8, bar * done) - 4, 53, 4, 18);
  baker.draw(ctx, 'goal', px + 20 + bar + 4, 49, 26, 26, (g) => paintStar(g, 13, 13, 10));
}

// Stage and end screens. `party` adds confetti around the card.
function overlay(ctx, title, lines, hint, { party = false, sorry = false, time = 0, reduced = false, dog, look } = {}) {
  ctx.fillStyle = 'rgba(20,8,46,0.5)';
  ctx.fillRect(0, 0, W, H);
  if (party) drawConfetti(ctx, time, reduced);
  drawPlaque(ctx, baker, 180, 128, 600, 300, 'card');
  if (dog) characters.drawFitted(ctx, dog, W / 2, 120, 44, reduced ? 0 : time, look);
  drawTitle(ctx, title, W / 2, 207, 46, { maxWidth: 540, rim: sorry ? '#5a4fb0' : '#c5167a', bottom: sorry ? '#d4d0ff' : '#ffe39a' });
  lines.forEach((l, i) => text(ctx, l, W / 2, 268 + i * 38, 28, i ? '#e6dcff' : '#ffffff', 'center', 540));
  if (party) {
    for (let i = 0; i < 3; i++) {
      const y = 346 - (i === 1 ? 6 : 0);
      baker.draw(ctx, 'prize', W / 2 - 88 + i * 62, y - 26, 52, 52, (g) => paintStar(g, 26, 26, 19), 4);
    }
  }
  drawHint(ctx, hint, W / 2, 394, { size: 19, maxWidth: 520 });
}

function drawSelect(ctx, strings, chosen, time, looks, reduced) {
  drawWorld(ctx, baker, 'dawn', time * 60, time, reduced);
  const titleX = W / 2 + 250 + 12 <= W - reserve ? W / 2 : (W - reserve) / 2; // moves left only when it would reach the buttons
  drawTitle(ctx, strings.title, titleX, 56, 56, { maxWidth: Math.min(W - 80, 2 * (titleX - 16)), bottom: '#ffd9ec' });
  drawHint(ctx, strings.pickTitle, titleX, 111, { size: 19 });
  CARDS.forEach((card, i) => {
    const player = characters.get(card.id);
    drawPickCard(ctx, baker, card, { id: card.id, name: player.name[lang()], description: player.description[lang()], on: i === chosen, time, look: looks[card.id], reduced });
  });
  drawHint(ctx, strings.pickHint, W / 2, 490, { size: 20 });
}

function drawFeedback(ctx, fx) {
  for (const p of fx.popups) {
    const t = p.age / POPUP_SECONDS;
    ctx.globalAlpha = 1 - t * t;
    fitLabel(ctx, `+${STAR_POINTS}`, p.x, p.y - 20 - easeOutCubic(t) * 38, 30, '#ffe36a', { maxWidth: 90, weight: 900, font: DISPLAY_FONT, outline: '#5a2400', outlineWidth: 6 });
  }
  for (const k of fx.sparks) {
    const t = k.age / SPARK_SECONDS;
    ctx.globalAlpha = 1 - t;
    sparkle(ctx, k.x + k.dx * easeOutCubic(t), k.y + k.dy * easeOutCubic(t), 7 * (1 - t) + 2, '#ffd23f');
  }
  ctx.globalAlpha = 1;
}

export function render(ctx, run, strings, chosen, time, looks, fx = NO_FX) {
  if (run.status === 'select') return drawSelect(ctx, strings, chosen, time, looks, fx.reduced);
  // Waiting for the first press: the dog bobs in place (drawing only, the rules keep it still).
  const s = run.waiting && !fx.reduced ? { ...run, y: run.y + Math.sin(time * 3) * 10 } : run;
  const stage = STAGES[s.stage];
  ctx.save();
  ctx.translate(fx.shake.x, fx.shake.y);
  drawWorld(ctx, baker, stage.id, s.distance, time, fx.reduced);
  for (const c of s.columns) {
    drawPillars(ctx, baker, c, stage.id);
    if (!c.star.taken) drawStar(ctx, baker, c.x + COL_W / 2, c.gapY, time, fx.reduced);
  }
  if (!fx.reduced) drawTrail(ctx, DOG_X, s.y, s.vy, time);
  const scale = characters.get(s.dog).scale;
  drawHalo(ctx, baker, s.dog, DOG_X, s.y, Math.round(62 * scale));
  const bumped = s.invuln > INVULN - 0.7; // the brief reaction right after a hit
  ctx.save();
  // After a hit the dog pulses softly (under three times a second); with reduced motion it just stays dimmed.
  ctx.globalAlpha = s.invuln > 0 ? (fx.reduced ? 0.6 : 0.7 + 0.3 * Math.cos(time * 14)) : 1;
  const { sx, sy } = squashFor(s.vy, fx.reduced);
  ctx.translate(DOG_X, s.y);
  if (bumped && !fx.reduced) ctx.rotate(Math.sin(time * 16) * 0.2 * ((s.invuln - INVULN + 0.7) / 0.7));
  ctx.scale(sx, sy);
  characters.draw(ctx, s.dog, 0, 0, 36, time, looks[s.dog]);
  ctx.restore();
  if (bumped) drawDizzy(ctx, baker, DOG_X, s.y - 40 * scale, fx.reduced ? 0 : time);
  drawFeedback(ctx, fx);
  ctx.restore();
  if (fx.flash > 0) drawHurt(ctx, baker, fx.flash);
  drawHud(ctx, s, strings);
  const end = { time, reduced: fx.reduced, dog: s.dog, look: looks[s.dog] };
  const tally = [`${strings.score}: ${s.score}`, fx.record ? strings.newRecord : `${strings.best}: ${s.best}`];
  if (s.status === 'stageComplete') overlay(ctx, strings.stageComplete, [tally[0]], strings.nextHint, { ...end, party: true });
  else if (s.status === 'won') overlay(ctx, strings.won, tally, strings.againHint, { ...end, party: true });
  else if (s.status === 'gameover') overlay(ctx, strings.gameOver, tally, strings.againHint, { ...end, sorry: true });
  else if (s.waiting) drawHint(ctx, strings.riseHint, W / 2 + 60, H / 2, { size: 28, maxWidth: 620 });
  else if (s.distance < 400 && s.stage === 0) drawHint(ctx, strings.riseHint, W / 2, H - 50, { size: 20 });
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const input = createInputMode(document);
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const looks = loadLooks(storage);
  let savedBest = readBest(storage);
  let state = createGame({ random: Math.random, best: savedBest });
  let chosen = Math.max(0, DOGS.indexOf(loadDog(storage)));
  const keys = new Set();
  let pointerDown = false;
  let downAt = -Infinity; // when the last rise press started (ms): a tap shorter than a frame still lifts the dog
  let pausePressed = false;
  const RISE_KEYS = ['arrowup', 'w', ' '];

  // Page pause button: drives the game's own pause (logic.setPaused is a no-op unless a run is in progress,
  // so select, stage complete, won and game over screens never pause and report isPaused() === false).
  // DOM wiring only, no test harness: the pause decision itself is covered in test/cloud-glide.test.js.
  const sound = createSound({ storage });
  const endGuard = createEndGuard(); // stage and result screens ignore presses for a moment
  let streak = 0; // stars since the last hit
  let heardState = state; // the state the sounds have already followed
  let runBest = state.best; // the best when this run began: what "new record" has to beat
  const binding = bindPause({
    container: root,
    isPaused: () => isPaused(state),
    pause: () => { state = setPaused(state, true); binding.sync(); },
    resume: () => { state = setPaused(state, false); binding.sync(); },
    restart: () => begin(),
    menu: () => { state = createGame({ random: Math.random, best: state.best }); },
    sound,
  });
  let reported = false;

  const begin = () => {
    saveDog(storage, CARDS[chosen].id);
    runBest = state.best;
    state = startGame(state, CARDS[chosen].id);
  };
  const confirm = () => {
    if (isEndScreen(state.status) && !endGuard.ready()) return;
    if (state.status === 'select' || state.status === 'won' || state.status === 'gameover') begin();
    else if (state.status === 'stageComplete') state = nextStage(state);
  };
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    if (!['arrowleft', 'arrowright', 'a', 'd', 'p', 'escape', 'enter', ...RISE_KEYS].includes(k)) return;
    e.preventDefault();
    const live = state.status === 'playing' || state.status === 'paused';
    if (k === 'p' || k === 'escape') {
      if (live) pausePressed = true;
    } else if (state.status === 'select' && (k === 'arrowleft' || k === 'a')) chosen = (chosen + CARDS.length - 1) % CARDS.length;
    else if (state.status === 'select' && (k === 'arrowright' || k === 'd')) chosen = (chosen + 1) % CARDS.length;
    else if (k === 'enter' || (k === ' ' && !live)) confirm();
    else if (state.status === 'paused') pausePressed = true;
    else if (RISE_KEYS.includes(k)) { keys.add(k); downAt = performance.now(); }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  const releaseInput = () => { keys.clear(); pointerDown = false; downAt = -Infinity; };
  window.addEventListener('blur', releaseInput);
  document.addEventListener('visibilitychange', releaseInput); // no stuck key when the tab is switched away

  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    if (state.status === 'select') {
      const i = CARDS.findIndex((c) => p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h);
      if (i >= 0) { chosen = i; confirm(); }
    } else if (state.status === 'playing') {
      pointerDown = true;
      downAt = performance.now();
      canvas.setPointerCapture?.(e.pointerId);
    } else if (state.status === 'paused') pausePressed = true;
    else confirm();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, () => { pointerDown = false; });

  // Feedback layer: runs on real time, so shake, popups and the flash keep going while hit-stop freezes the game.
  const hitStop = createHitStop();
  const fx = { ...NO_FX, reduced: reducedMotion() };
  let trauma = 0;
  let flashLeft = 0;
  window.matchMedia?.('(prefers-reduced-motion: reduce)')?.addEventListener?.('change', () => { fx.reduced = reducedMotion(); });
  const addImpact = ({ hit, stars }) => {
    if (stars) {
      fx.popups.push({ x: DOG_X + 30, y: state.y, age: 0 });
      if (!fx.reduced) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          fx.sparks.push({ x: DOG_X + 30, y: state.y, dx: Math.cos(a) * 34, dy: Math.sin(a) * 34, age: 0 });
        }
      }
    }
    if (hit && !fx.reduced) { // reduced motion: no shake, no flash, no freeze; the heart and the dimmed dog tell it
      trauma = addTrauma(trauma, HIT_TRAUMA);
      flashLeft = FLASH_SECONDS;
      hitStop.trigger(HIT_STOP_MS);
    }
  };
  const age = (list, life, dt) => list.map((p) => ({ ...p, age: p.age + dt })).filter((p) => p.age < life);

  let clock = 0; // animation time: it waits while the loop sleeps, so nothing jumps on resume
  const update = (dt, now) => {
    clock += dt;
    const held = pointerDown || RISE_KEYS.some((k) => keys.has(k));
    const before = state;
    state = step(state, { rise: isRising({ held, sinceDown: (now - downAt) / 1000 }), pause: pausePressed }, hitStop.update(dt));
    pausePressed = false;
    const finished = before.status === 'playing' && (state.status === 'won' || state.status === 'gameover');
    if (finished) fx.record = isNewRecord(runBest, state.score);
    else if (state.status !== 'won' && state.status !== 'gameover') fx.record = false;
    if (state !== before) addImpact(feedbackEvents(before, state));
    if (state !== heardState) { // since the last frame: a press changes the state between frames
      const heard = soundCues(heardState, state, streak, finished && fx.record);
      streak = heard.streak;
      for (const { name, streak: pitch } of heard.cues) sound.play(name, { streak: pitch });
      heardState = state;
    }
    endGuard.update(isEndScreen(state.status), dt);
    trauma = decayTrauma(trauma, dt, TRAUMA_DECAY);
    flashLeft = Math.max(0, flashLeft - dt);
    fx.popups = age(fx.popups, POPUP_SECONDS, dt);
    fx.sparks = age(fx.sparks, SPARK_SECONDS, dt);
    fx.shake = shakeOffset(trauma, now / 1000, SHAKE_PX);
    fx.flash = easeOutCubic(flashLeft / FLASH_SECONDS);
    if (isPaused(state) !== reported) { reported = isPaused(state); binding.sync(); } // P/Esc/tap, game over, restart
    if (state.best > savedBest) {
      savedBest = state.best;
      writeBest(storage, savedBest);
    }
  };
  const draw = (now, view) => {
    baker.setScale(view.scale);
    reserve = view.reserveRight;
    render(ctx, state, shownStrings(strings, input, HINT_KEYS), chosen, clock, looks, fx);
  };
  // Pausing lets the last popup, spark, shake and flash finish; then the picture is still.
  const idle = () => isPaused(state) && !fx.popups.length && !fx.sparks.length && trauma === 0 && flashLeft === 0;
  createGameRuntime({ canvas, ctx, container: root, update, render: draw, idle, maxDt: MAX_DT }).start();
}

if (typeof document !== 'undefined') start();
