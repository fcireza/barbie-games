// Pure game rules for Rainbow Paws: no DOM, no clock, no Math.random (a random function is injected).
// The dog flies left/right along the lower sky; crystals and storm clouds fall from the top.
// Statuses: 'select' | 'playing' | 'paused' | 'levelComplete' | 'won' | 'gameover'.

import { characters } from './characters/index.js';

export const COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];
// Level contract: wind is px/s (0 = none), bounce makes crystals drift sideways, cloudEvery is seconds.
export const LEVELS = [
  { theme: 'meadow', speed: 150, wind: 0, bounce: false, cloudEvery: 1.6 },
  { theme: 'clouds', speed: 180, wind: 120, bounce: false, cloudEvery: 1.5 },
  { theme: 'sunset', speed: 210, wind: 0, bounce: true, cloudEvery: 1.4 },
  { theme: 'night', speed: 240, wind: 150, bounce: false, cloudEvery: 1.2 },
  { theme: 'aurora', speed: 270, wind: 150, bounce: true, cloudEvery: 1.2 },
];
export const MAX_LEVEL = LEVELS.length;
export const MAX_HEARTS = 3;
export const LEVEL_SPEEDS = LEVELS.map((l) => l.speed); // fall speed in px/s per level
export const WIND_PERIOD = 3; // seconds between wind direction flips
export const BOUNCE_SPEED_X = 90; // sideways crystal speed in px/s on bounce levels
export const SPEED_X = 380; // dog speed in px/s
export const DOG_RADIUS = 30;
// Half the drawn width of the dog with its wings: keeps the whole drawing on screen.
export const DOG_EDGE_MARGIN = 64;
export const DOG_Y = 450; // dog row for the default 540px height
export const POINTS = 10;
export const INVULNERABLE_SECONDS = 1.5;
export const CATCH_SLACK = 8; // px of forgiveness added to a crystal's radius when the dog catches it (clouds get none)
export const POPUP_SECONDS = 0.8; // life of a floating "+points"
export const MAX_POPUPS = 12;
const CRYSTAL_RADIUS = 16;
const CLOUD_RADIUS = 34;
const CRYSTAL_EVERY = 0.9;

const scaleOf = (id) => characters.get(id).scale;
const hit = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r;

export function createGame({ character, random = Math.random, width = 960, height = 540 } = {}) {
  return {
    status: character ? 'playing' : 'select',
    character: character ?? null,
    random,
    width,
    height,
    level: 1,
    hearts: MAX_HEARTS,
    score: 0,
    collected: [],
    dog: { x: width / 2, y: DOG_Y, r: DOG_RADIUS * (character ? scaleOf(character) : 1) },
    crystals: [],
    clouds: [],
    spawnCrystalIn: 0.5,
    spawnCloudIn: LEVELS[0].cloudEvery,
    wind: LEVELS[0].wind,
    windIn: WIND_PERIOD,
    invulnerable: 0,
    nextId: 1,
  };
}

export function selectCharacter(state, character) {
  if (!characters.list({ role: 'player' }).some((c) => c.id === character)) throw new Error(`unknown character: ${character}`);
  return { ...createGame({ character, random: state.random, width: state.width, height: state.height }) };
}

// Moves a completed level on to the next one; any other state is returned untouched.
export function nextLevel(state) {
  if (state.status !== 'levelComplete') return state;
  return {
    ...state,
    status: 'playing',
    level: state.level + 1,
    collected: [],
    crystals: [],
    clouds: [],
    spawnCrystalIn: 0.5,
    spawnCloudIn: LEVELS[state.level].cloudEvery,
    wind: LEVELS[state.level].wind,
    windIn: WIND_PERIOD,
  };
}

function pickColor(state) {
  const missing = COLORS.filter((c) => !state.collected.includes(c));
  const pool = missing.length && state.random() < 0.7 ? missing : COLORS;
  return pool[Math.floor(state.random() * pool.length) % pool.length];
}

export function step(state, input, dt) {
  if (input.pause && (state.status === 'playing' || state.status === 'paused')) {
    return { ...state, status: state.status === 'playing' ? 'paused' : 'playing' };
  }
  if (state.status !== 'playing') return state;

  const s = { ...state, dog: { ...state.dog }, collected: [...state.collected] };
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const level = LEVELS[s.level - 1];
  if (level.wind !== 0) {
    s.windIn -= dt;
    if (s.windIn <= 0) {
      s.wind = -s.wind;
      s.windIn += WIND_PERIOD;
    }
  }
  const margin = DOG_EDGE_MARGIN * scaleOf(s.character);
  s.dog.x = Math.min(s.width - margin, Math.max(margin, s.dog.x + dir * SPEED_X * dt + s.wind * dt));
  s.invulnerable = Math.max(0, s.invulnerable - dt);

  // Spawn at the top edge, anywhere across the width.
  s.crystals = [...s.crystals];
  s.clouds = [...s.clouds];
  s.spawnCrystalIn -= dt;
  s.spawnCloudIn -= dt;
  const spawnX = (r) => r + s.random() * (s.width - 2 * r);
  if (s.spawnCrystalIn <= 0) {
    const x = spawnX(CRYSTAL_RADIUS);
    const color = pickColor(s);
    const vx = level.bounce ? (s.random() < 0.5 ? -1 : 1) * BOUNCE_SPEED_X : 0;
    s.crystals.push({ id: s.nextId++, x, y: -CRYSTAL_RADIUS, r: CRYSTAL_RADIUS, vx, color });
    s.spawnCrystalIn = CRYSTAL_EVERY;
  }
  if (s.spawnCloudIn <= 0) {
    s.clouds.push({ id: s.nextId++, x: spawnX(CLOUD_RADIUS), y: -CLOUD_RADIUS, r: CLOUD_RADIUS });
    s.spawnCloudIn = level.cloudEvery;
  }

  // Fall, then drop what left the bottom.
  const fall = level.speed * dt;
  const move = (o) => ({ ...o, y: o.y + fall });
  const onScreen = (o) => o.y - o.r <= s.height + 100;
  const drift = (c) => {
    const x = c.x + (c.vx ?? 0) * dt;
    if (x < c.r) return { ...c, x: c.r, vx: -c.vx };
    if (x > s.width - c.r) return { ...c, x: s.width - c.r, vx: -c.vx };
    return { ...c, x };
  };
  s.crystals = s.crystals.map(move).map(drift).filter(onScreen);
  s.clouds = s.clouds.map(move).filter(onScreen);

  // Storm clouds: each touch removes the cloud; it costs a heart unless the dog is invulnerable.
  const touchedClouds = s.clouds.filter((c) => hit(s.dog, c));
  if (touchedClouds.length) {
    s.clouds = s.clouds.filter((c) => !touchedClouds.includes(c));
    if (s.invulnerable <= 0) {
      s.hearts -= 1;
      s.invulnerable = INVULNERABLE_SECONDS;
      if (s.hearts <= 0) {
        s.status = 'gameover';
        return s;
      }
    }
  }

  // Crystals: points, and the color counts toward the level.
  const touched = s.crystals.filter((c) => hit(s.dog, { ...c, r: c.r + CATCH_SLACK }));
  if (touched.length) {
    s.crystals = s.crystals.filter((c) => !touched.includes(c));
    for (const c of touched) {
      s.score += POINTS;
      if (!s.collected.includes(c.color)) s.collected.push(c.color);
    }
    if (COLORS.every((c) => s.collected.includes(c))) s.status = s.level >= MAX_LEVEL ? 'won' : 'levelComplete';
  }
  return s;
}

// Page pause button (S4): only a run in progress ('playing'/'paused') can pause; select, level/stage
// complete, won and game over screens have nothing to pause, so the request is a no-op there.
export const isPaused = (state) => state.status === 'paused';
export function setPaused(state, paused) {
  const live = state.status === 'playing' || state.status === 'paused';
  return live && isPaused(state) !== paused ? step(state, { left: false, right: false, pause: true }, 0) : state;
}

// What just happened between two steps, for the feedback layer (shake, popups, flash): the crystals caught
// (they leave the list while still on screen, unlike the ones that fell off the bottom) and whether a heart was lost.
export function feedbackEvents(prev, next) {
  const left = new Set(next.crystals.map((c) => c.id));
  const caught = next.score > prev.score
    ? prev.crystals.filter((c) => !left.has(c.id) && c.y <= prev.height).map((c) => ({ x: c.x, y: c.y, color: c.color, points: POINTS }))
    : [];
  return { caught, hit: next.hearts < prev.hearts };
}

export const addPopups = (popups, caught) =>
  [...popups, ...caught.map((c) => ({ x: c.x, y: c.y, color: c.color, text: `+${c.points}`, age: 0, life: POPUP_SECONDS }))].slice(-MAX_POPUPS);
export const stepPopups = (popups, dt) => popups.map((p) => ({ ...p, age: p.age + dt })).filter((p) => p.age < p.life);

// Result screens: they ignore presses for a moment (end-guard.js), so the press that ended a run never skips them.
export const isEndScreen = (status) => status === 'levelComplete' || status === 'won' || status === 'gameover';

// Which sounds a step earned (main.js plays them; nothing sounds here). `streak` is the catches since the last hit.
// A run that ends sounds only its end (`record` swaps it for the record sound); a hit and a catch together sound the hit.
export function soundCues(before, after, streak, record = false) {
  const none = { cues: [], streak };
  if (before.status === 'select') return after.status === 'playing' ? { cues: [{ name: 'pick' }], streak: 0 } : none;
  if (before.status !== 'playing' || after.score < before.score || after.character !== before.character) return after.status === 'playing' || after.status === 'select' ? { cues: [], streak: 0 } : none;
  const end = { levelComplete: 'stage', won: 'win', gameover: 'lose' }[after.status];
  if (end) return { cues: [{ name: record && after.status !== 'levelComplete' ? 'record' : end }], streak: 0 };
  if (after.hearts < before.hearts) return { cues: [{ name: 'hit' }], streak: 0 };
  const caught = Math.round((after.score - before.score) / POINTS);
  return caught > 0 ? { cues: [{ name: 'collect', streak }], streak: streak + caught } : none;
}
