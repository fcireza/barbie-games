import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, step, selectCharacter, nextLevel,
  COLORS, MAX_LEVEL, MAX_HEARTS, LEVEL_SPEEDS, DOG_Y, DOG_RADIUS, DOG_EDGE_MARGIN, SPEED_X, POINTS,
} from '../src/game/logic.js';

const W = 960;
const H = 540;
const none = { left: false, right: false, pause: false };
// A random that never triggers spawns on its own: tests place objects by hand.
const game = (extra = {}) => ({ ...createGame({ character: 'barbie', random: () => 0.5, width: W, height: H }), ...extra });
const quiet = (state) => ({ ...state, spawnCrystalIn: 1e9, spawnCloudIn: 1e9 });
const crystalOnDog = (state, color) => ({
  ...quiet(state),
  crystals: [{ id: 1, x: state.dog.x, y: DOG_Y, r: 14, color }],
});

test('constants: 7 rainbow colors, 3 levels, 3 hearts, rising fall speed', () => {
  assert.deepEqual(COLORS, ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet']);
  assert.equal(MAX_LEVEL, 3);
  assert.equal(MAX_HEARTS, 3);
  assert.ok(LEVEL_SPEEDS[0] < LEVEL_SPEEDS[1] && LEVEL_SPEEDS[1] < LEVEL_SPEEDS[2]);
});

test('createGame without a character starts on the select screen; selectCharacter starts play', () => {
  const s = createGame({ random: () => 0.5, width: W, height: H });
  assert.equal(s.status, 'select');
  const p = selectCharacter(s, 'lula');
  assert.equal(p.status, 'playing');
  assert.equal(p.character, 'lula');
  assert.throws(() => selectCharacter(s, 'unknown'));
});

test('createGame starts level 1 with 3 hearts, no score and nothing collected', () => {
  const s = game();
  assert.equal(s.status, 'playing');
  assert.equal(s.level, 1);
  assert.equal(s.hearts, 3);
  assert.equal(s.score, 0);
  assert.deepEqual(s.collected, []);
  assert.equal(s.dog.x, W / 2);
  assert.equal(s.dog.y, DOG_Y);
});

test('the dog moves left and right with input and stays still without it', () => {
  const s = quiet(game());
  assert.equal(step(s, none, 0.1).dog.x, s.dog.x);
  assert.equal(step(s, { ...none, left: true }, 0.1).dog.x, s.dog.x - SPEED_X * 0.1);
  assert.equal(step(s, { ...none, right: true }, 0.1).dog.x, s.dog.x + SPEED_X * 0.1);
  assert.equal(step(s, { ...none, left: true, right: true }, 0.1).dog.x, s.dog.x);
  assert.equal(step(s, { ...none, left: true }, 0.1).dog.y, DOG_Y, 'the dog never leaves its row');
});

test('the dog is clamped to the left and right bounds', () => {
  let s = quiet(game());
  s = step(s, { ...none, left: true }, 10);
  assert.equal(s.dog.x, DOG_EDGE_MARGIN);
  s = step(quiet(s), { ...none, right: true }, 10);
  assert.equal(s.dog.x, W - DOG_EDGE_MARGIN);
  assert.ok(DOG_EDGE_MARGIN > DOG_RADIUS, 'the drawn dog with wings is wider than its hitbox');
});

test('step does not mutate the previous state', () => {
  const s = quiet(game());
  const before = JSON.stringify(s);
  step(s, { ...none, left: true }, 0.1);
  assert.equal(JSON.stringify(s), before);
});

test('crystals spawn above the screen with a rainbow color and fall at the level speed', () => {
  let s = { ...game(), spawnCrystalIn: 0, spawnCloudIn: 1e9 };
  s = step(s, none, 0.1);
  assert.equal(s.crystals.length, 1);
  const c = s.crystals[0];
  assert.ok(COLORS.includes(c.color));
  assert.ok(c.x >= c.r && c.x <= W - c.r, 'inside the horizontal bounds');
  assert.ok(c.y < 0 + LEVEL_SPEEDS[0] * 0.1 + c.r, 'starts at the top');
  const y0 = c.y;
  assert.equal(step(quiet(s), none, 0.1).crystals[0].y, y0 + LEVEL_SPEEDS[0] * 0.1);
});

test('storm clouds spawn at the top, and objects falling below the bottom edge are dropped', () => {
  let s = { ...game(), spawnCrystalIn: 1e9, spawnCloudIn: 0 };
  s = step(s, none, 0.1);
  assert.equal(s.clouds.length, 1);
  assert.ok(s.clouds[0].y < s.clouds[0].r + LEVEL_SPEEDS[0] * 0.1);
  const gone = { ...quiet(game()), crystals: [{ id: 9, x: 10, y: H + 200, r: 14, color: 'red' }], clouds: [{ id: 10, x: 10, y: H + 300, r: 30 }] };
  const after = step(gone, none, 0.1);
  assert.equal(after.crystals.length, 0);
  assert.equal(after.clouds.length, 0);
});

test('touching a crystal removes it, adds points and marks its color collected', () => {
  const s = step(crystalOnDog(game(), 'green'), none, 0.01);
  assert.equal(s.crystals.length, 0);
  assert.equal(s.score, POINTS);
  assert.deepEqual(s.collected, ['green']);
  assert.equal(s.hearts, 3);
});

test('a crystal far from the dog is not collected', () => {
  const s0 = crystalOnDog(game(), 'green');
  const s = step({ ...s0, crystals: [{ ...s0.crystals[0], y: 0 }] }, none, 0.01);
  assert.equal(s.crystals.length, 1);
  assert.equal(s.score, 0);
});

test('a repeated color adds points but is marked collected only once', () => {
  let s = step(crystalOnDog(game(), 'red'), none, 0.01);
  s = step(crystalOnDog({ ...s }, 'red'), none, 0.01);
  assert.deepEqual(s.collected, ['red']);
  assert.equal(s.score, POINTS * 2);
  assert.equal(s.status, 'playing');
});

test('touching a storm cloud removes it and costs one heart', () => {
  const s0 = quiet(game());
  const s = step({ ...s0, clouds: [{ id: 5, x: s0.dog.x, y: DOG_Y, r: 30 }] }, none, 0.01);
  assert.equal(s.clouds.length, 0);
  assert.equal(s.hearts, 2);
  assert.equal(s.status, 'playing');
});

test('after a hit the dog is briefly invulnerable: a second cloud is removed for free', () => {
  const s0 = quiet(game());
  const cloud = (id) => ({ id, x: s0.dog.x, y: DOG_Y, r: 30 });
  let s = step({ ...s0, clouds: [cloud(1)] }, none, 0.01);
  s = step({ ...s, clouds: [cloud(2)] }, none, 0.01);
  assert.equal(s.hearts, 2);
  assert.equal(s.clouds.length, 0);
});

test('losing the last heart is game over', () => {
  const s0 = { ...quiet(game()), hearts: 1 };
  const s = step({ ...s0, clouds: [{ id: 5, x: s0.dog.x, y: DOG_Y, r: 30 }] }, none, 0.01);
  assert.equal(s.hearts, 0);
  assert.equal(s.status, 'gameover');
  assert.deepEqual(step(s, { ...none, left: true }, 1), s);
});

test('collecting the last missing color completes the level', () => {
  const s0 = { ...game(), collected: COLORS.filter((c) => c !== 'violet') };
  const s = step(crystalOnDog(s0, 'violet'), none, 0.01);
  assert.equal(s.collected.length, 7);
  assert.equal(s.status, 'levelComplete');
  assert.equal(step(s, { ...none, left: true }, 1).dog.x, s.dog.x, 'frozen while the level is complete');
});

test('six colors are not enough to complete the level', () => {
  const s0 = { ...game(), collected: COLORS.slice(0, 5) };
  const s = step(crystalOnDog(s0, 'violet'), none, 0.01);
  assert.equal(s.collected.length, 6);
  assert.equal(s.status, 'playing');
});

test('nextLevel advances, resets colors and objects, keeps score and hearts, and speeds up', () => {
  const done = { ...game(), score: 70, hearts: 2, collected: [...COLORS], status: 'levelComplete', clouds: [{ id: 1, x: 500, y: 5, r: 30 }] };
  const s = nextLevel(done);
  assert.equal(s.level, 2);
  assert.equal(s.status, 'playing');
  assert.deepEqual(s.collected, []);
  assert.equal(s.clouds.length, 0);
  assert.equal(s.score, 70);
  assert.equal(s.hearts, 2);
  const q = { ...quiet(s), crystals: [{ id: 3, x: 500, y: 5, r: 14, color: 'red' }] };
  assert.equal(step(q, none, 0.1).crystals[0].y, 5 + LEVEL_SPEEDS[1] * 0.1);
});

test('nextLevel only applies to a completed level', () => {
  const s = game();
  assert.equal(nextLevel(s), s);
});

test('completing level 3 wins the game and nextLevel does nothing after', () => {
  const s0 = { ...game(), level: 3, collected: COLORS.filter((c) => c !== 'red') };
  const s = step(crystalOnDog(s0, 'red'), none, 0.01);
  assert.equal(s.status, 'won');
  assert.equal(nextLevel(s), s);
});

test('completing level 2 is a level complete, not a win', () => {
  const s0 = { ...game(), level: 2, collected: COLORS.filter((c) => c !== 'red') };
  assert.equal(step(crystalOnDog(s0, 'red'), none, 0.01).status, 'levelComplete');
});

test('pause toggles paused and playing', () => {
  const s = quiet(game());
  const p = step(s, { ...none, pause: true }, 0.1);
  assert.equal(p.status, 'paused');
  assert.equal(step(p, { ...none, pause: true }, 0.1).status, 'playing');
});

test('pausing freezes positions, spawns and timers', () => {
  const s0 = { ...game(), spawnCrystalIn: 0, crystals: [{ id: 1, x: 600, y: 100, r: 14, color: 'red' }], clouds: [{ id: 2, x: 700, y: 200, r: 30 }] };
  const p = step(s0, { ...none, pause: true }, 0.1);
  const held = step(p, { left: true, right: false, pause: false }, 5);
  assert.deepEqual(held, p);
  assert.equal(held.dog.x, s0.dog.x);
  assert.equal(held.crystals[0].y, 100);
});

test('the same random sequence gives the same game', () => {
  const seq = () => { let i = 0; return () => ((i = (i * 7 + 3) % 11) / 11); };
  const run = () => {
    let s = createGame({ character: 'lula', random: seq(), width: W, height: H });
    for (let i = 0; i < 200; i++) s = step(s, { ...none, left: i % 40 < 20, right: i % 40 >= 20 }, 0.05);
    return s;
  };
  const bare = ({ random, ...rest }) => rest; // the injected function is not data
  assert.deepEqual(bare(run()), bare(run()));
});
