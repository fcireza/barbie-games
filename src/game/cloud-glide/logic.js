// Cloud Glide rules: pure, no DOM. `random` is injected through createGame.
import { characters } from '../characters/index.js';

export const W = 960;
export const H = 540;
export const DOG_X = 200;
export const DOG_R = 22;
export const GAP = 170;
export const COL_W = 76;
export const COL_SPACING = 340;
export const GAP_MARGIN = 40;
export const MAX_HEARTS = 3;
export const INVULN = 1.5;
export const STAR_POINTS = 10;
export const STAR_R = 16;
export const STAGE_LENGTH = 3200;
export const STAGES = [
  { id: 'dawn', speed: 170, gap: GAP + 70 },
  { id: 'afternoon', speed: 230, gap: GAP + 35 },
  { id: 'night', speed: 290, gap: GAP },
];
const RISE_ACCEL = -1500;
const SINK_ACCEL = 1000;
const MAX_VY = 380;
const HITBOX = 0.8;

// `waiting`: a run (and every stage) hovers in place until the first press, so nobody loses a heart reading the hint.
export function createGame({ random = Math.random, best = 0 } = {}) {
  return {
    status: 'select', random, dog: 'barbie', stage: 0, distance: 0, y: H / 2, vy: 0,
    hearts: MAX_HEARTS, invuln: 0, waiting: true, score: 0, best, columns: [], nextId: 1,
  };
}

export function startGame(state, dog) {
  const known = characters.list({ role: 'player' }).some((c) => c.id === dog);
  return { ...createGame({ random: state.random, best: state.best }), status: 'playing', dog: known ? dog : 'barbie' };
}

export function nextStage(state) {
  if (state.status !== 'stageComplete') return state;
  return { ...state, status: 'playing', stage: state.stage + 1, hearts: Math.min(MAX_HEARTS, state.hearts + 1), distance: 0, columns: [], y: H / 2, vy: 0, waiting: true };
}

const radiusOf = (dog) => DOG_R * characters.get(dog).scale;
// The gap grows with the dog so every dog keeps the clearance Barbie has (S6).
const gapFor = (dog, stage) => STAGES[stage].gap + 2 * DOG_R * HITBOX * (characters.get(dog).scale - 1);

function hitsColumn(y, col, dog) {
  const r = radiusOf(dog) * HITBOX;
  if (DOG_X + r <= col.x || DOG_X - r >= col.x + COL_W) return false;
  return y - r < col.gapY - col.gapH / 2 || y + r > col.gapY + col.gapH / 2;
}

function withBest(s) {
  return s.score > s.best ? { ...s, best: s.score } : s;
}

export function step(state, input, dt) {
  if (state.status === 'paused') return input.pause ? { ...state, status: 'playing' } : state;
  if (state.status !== 'playing') return state;
  if (input.pause) return { ...state, status: 'paused' };
  if (state.waiting && !input.rise) return state;

  const speed = STAGES[state.stage].speed;
  let s = { ...state, waiting: false };
  s.vy = Math.max(-MAX_VY, Math.min(MAX_VY, s.vy + (input.rise ? RISE_ACCEL : SINK_ACCEL) * dt));
  s.y += s.vy * dt;
  s.distance += speed * dt;
  s.invuln = Math.max(0, s.invuln - dt);

  let columns = s.columns.map((c) => ({ ...c, x: c.x - speed * dt, star: { ...c.star } }))
    .filter((c) => c.x + COL_W > 0);
  const last = columns[columns.length - 1];
  if (!last || last.x <= W - COL_SPACING) {
    const gapH = gapFor(s.dog, s.stage);
    const span = H - 2 * GAP_MARGIN - gapH;
    const gapY = GAP_MARGIN + gapH / 2 + Math.round(s.random() * span);
    columns.push({ id: s.nextId, x: W, gapY, gapH, star: { taken: false } });
    s.nextId += 1;
  }

  const dogR = radiusOf(s.dog);
  for (const c of columns) {
    if (c.star.taken) continue;
    const dx = c.x + COL_W / 2 - DOG_X;
    if (Math.hypot(dx, c.gapY - s.y) < STAR_R + dogR) {
      c.star.taken = true;
      s.score += STAR_POINTS;
    }
  }
  s.columns = columns;

  let hit = columns.some((c) => hitsColumn(s.y, c, s.dog));
  if (s.y - dogR <= 0) { s.y = dogR + 2; s.vy = Math.max(0, s.vy); hit = true; }
  else if (s.y + dogR >= H) { s.y = H - dogR - 2; s.vy = Math.min(0, s.vy); hit = true; }
  if (hit && s.invuln === 0) {
    s.hearts -= 1;
    s.invuln = INVULN;
  }

  if (s.hearts <= 0) return withBest({ ...s, status: 'gameover' });
  if (s.distance >= STAGE_LENGTH) {
    if (s.stage >= STAGES.length - 1) return withBest({ ...s, status: 'won' });
    return withBest({ ...s, status: 'stageComplete' });
  }
  return withBest(s);
}

// Page pause button (S4): only a run in progress ('playing'/'paused') can pause; select, level/stage
// complete, won and game over screens have nothing to pause, so the request is a no-op there.
export const isPaused = (state) => state.status === 'paused';
export function setPaused(state, paused) {
  const live = state.status === 'playing' || state.status === 'paused';
  return live && isPaused(state) !== paused ? step(state, { rise: false, pause: true }, 0) : state;
}

// ---- Feel rules (pure; main.js only draws them) ----
// A press shorter than a frame still lifts the dog for this long (seconds), so a quick tap is never lost.
export const RISE_MIN_HOLD = 0.09;
export const isRising = ({ held, sinceDown }) => held || sinceDown < RISE_MIN_HOLD;

// What happened between two steps of the same run: a heart lost, stars taken. A restart is not an event.
export function feedbackEvents(before, after) {
  if (before.status !== 'playing' || after.status === 'select') return { hit: false, stars: 0 };
  if (before.dog !== after.dog || after.score < before.score) return { hit: false, stars: 0 };
  return { hit: after.hearts < before.hearts, stars: Math.round((after.score - before.score) / STAR_POINTS) };
}

// Stretch along the vertical speed, area kept (sx * sy = 1). `soft` is the reduced-motion version.
export function squashFor(vy, soft = false) {
  const speed = Number.isFinite(vy) ? Math.min(MAX_VY, Math.abs(vy)) / MAX_VY : 0;
  const sy = 1 + speed * (soft ? 0.04 : 0.16);
  return { sx: 1 / sy, sy };
}

// The stage panel gives way to the page buttons (`reserve` canvas units at the right), staying beside the score panel.
export const rightPanelWidth = (reserve) => Math.max(200, Math.min(280, W - 16 - reserve - 360));

// ---- End screens, sounds, records (main.js plays and saves; nothing sounds or saves here) ----
export const isEndScreen = (status) => status === 'stageComplete' || status === 'won' || status === 'gameover';

// "New record" only when a run beats a best above zero: the first run has nothing to beat.
export const isNewRecord = (best, score) => best > 0 && score > best;

// Which sounds a step earned. `streak` is the stars since the last hit. A run or stage that ends sounds only its end
// (`record` swaps a finished run's sound for the record one); a hit and a star together sound the hit.
export function soundCues(before, after, streak, record = false) {
  if (before.status === 'select') return after.status === 'playing' ? { cues: [{ name: 'pick' }], streak: 0 } : { cues: [], streak };
  const { hit, stars } = feedbackEvents(before, after);
  if (before.status !== 'playing' || before.dog !== after.dog || after.score < before.score) return { cues: [], streak: after.status === 'playing' || after.status === 'select' ? 0 : streak };
  const end = { stageComplete: 'stage', won: 'win', gameover: 'lose' }[after.status];
  if (end) return { cues: [{ name: record && after.status !== 'stageComplete' ? 'record' : end }], streak: 0 };
  if (hit) return { cues: [{ name: 'hit' }], streak: 0 };
  return stars > 0 ? { cues: [{ name: 'collect', streak }], streak: streak + stars } : { cues: [], streak };
}
