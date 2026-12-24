import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, step, selectCharacter, nextLevel, isPaused, setPaused,
  COLORS, MAX_LEVEL, MAX_HEARTS, LEVEL_SPEEDS, LEVELS, WIND_PERIOD, BOUNCE_SPEED_X, DOG_Y, DOG_RADIUS, DOG_EDGE_MARGIN, SPEED_X, POINTS,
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

test('constants: 7 rainbow colors, 5 levels, 3 hearts, rising fall speed', () => {
  assert.deepEqual(COLORS, ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet']);
  assert.equal(MAX_LEVEL, 5);
  assert.equal(MAX_HEARTS, 3);
  for (let i = 1; i < LEVEL_SPEEDS.length; i++) assert.ok(LEVEL_SPEEDS[i - 1] < LEVEL_SPEEDS[i]);
});

test('LEVELS lists the 5 themed levels in order and LEVEL_SPEEDS follows it', () => {
  assert.deepEqual(LEVELS, [
    { theme: 'meadow', speed: 150, wind: 0, bounce: false, cloudEvery: 1.6 },
    { theme: 'clouds', speed: 180, wind: 120, bounce: false, cloudEvery: 1.5 },
    { theme: 'sunset', speed: 210, wind: 0, bounce: true, cloudEvery: 1.4 },
    { theme: 'night', speed: 240, wind: 150, bounce: false, cloudEvery: 1.2 },
    { theme: 'aurora', speed: 270, wind: 150, bounce: true, cloudEvery: 1.2 },
  ]);
  assert.equal(MAX_LEVEL, LEVELS.length);
  assert.deepEqual(LEVEL_SPEEDS, [150, 180, 210, 240, 270]);
  assert.equal(WIND_PERIOD, 3);
  assert.equal(BOUNCE_SPEED_X, 90);
});

const atLevel = (level, random = () => 0.5) => {
  let s = { ...createGame({ character: 'barbie', random, width: W, height: H }), status: 'levelComplete' };
  for (let i = 1; i < level; i++) s = { ...nextLevel({ ...s, status: 'levelComplete' }) };
  return s;
};

test('wind starts at +wind on a windy level and flips sign every WIND_PERIOD seconds', () => {
  let s = quiet({ ...atLevel(2), status: 'playing' });
  assert.equal(s.wind, 120);
  assert.equal(s.windIn, WIND_PERIOD);
  s = quiet(step(s, none, WIND_PERIOD - 0.5));
  assert.equal(s.wind, 120);
  s = quiet(step(s, none, 0.6));
  assert.equal(s.wind, -120);
  s = quiet(step(s, none, WIND_PERIOD));
  assert.equal(s.wind, 120);
});

test('wind pushes the dog without input and it stays inside the edges', () => {
  const s = quiet({ ...atLevel(2), status: 'playing' });
  assert.equal(step(s, none, 0.1).dog.x, s.dog.x + 120 * 0.1);
  assert.equal(step(s, { ...none, right: true }, 0.1).dog.x, s.dog.x + (SPEED_X + 120) * 0.1);
  const edge = { ...s, dog: { ...s.dog, x: W - DOG_EDGE_MARGIN } };
  assert.equal(step(edge, none, 0.1).dog.x, W - DOG_EDGE_MARGIN);
  const left = { ...s, wind: -120, dog: { ...s.dog, x: DOG_EDGE_MARGIN } };
  assert.equal(step(left, none, 0.1).dog.x, DOG_EDGE_MARGIN);
});

test('meadow and sunset have no wind: the dog stays still and wind stays 0', () => {
  for (const level of [1, 3]) {
    let s = quiet({ ...atLevel(level), status: 'playing' });
    assert.equal(s.wind, 0);
    const x = s.dog.x;
    s = step(s, none, WIND_PERIOD + 1);
    assert.equal(s.dog.x, x);
    assert.equal(s.wind, 0);
  }
});

test('crystals get vx of +-BOUNCE_SPEED_X on bounce levels (both signs) and 0 elsewhere', () => {
  const spawn = (level, rnd) => step({ ...atLevel(level, rnd), status: 'playing', spawnCrystalIn: 0, spawnCloudIn: 1e9 }, none, 0.01).crystals[0];
  for (const level of [3, 5]) {
    assert.equal(spawn(level, () => 0.2).vx, -BOUNCE_SPEED_X);
    assert.equal(spawn(level, () => 0.8).vx, BOUNCE_SPEED_X);
  }
  for (const level of [1, 2, 4]) assert.equal(spawn(level, () => 0.2).vx, 0);
});

test('a bouncing crystal reflects off the left and right walls', () => {
  const s0 = quiet({ ...atLevel(3), status: 'playing' });
  const left = step({ ...s0, crystals: [{ id: 1, x: 17, y: 50, r: 16, vx: -90, color: 'red' }] }, none, 0.1);
  assert.equal(left.crystals[0].x, 16);
  assert.equal(left.crystals[0].vx, 90);
  const right = step({ ...s0, crystals: [{ id: 1, x: W - 17, y: 50, r: 16, vx: 90, color: 'red' }] }, none, 0.1);
  assert.equal(right.crystals[0].x, W - 16);
  assert.equal(right.crystals[0].vx, -90);
  const free = step({ ...s0, crystals: [{ id: 1, x: 500, y: 50, r: 16, vx: 90, color: 'red' }] }, none, 0.1);
  assert.equal(free.crystals[0].x, 509);
});

test('nextLevel and selectCharacter reset wind and windIn for the level', () => {
  let s = { ...atLevel(1), status: 'playing', windIn: 1 };
  s = nextLevel({ ...s, status: 'levelComplete' });
  assert.equal(s.level, 2);
  assert.equal(s.wind, 120);
  assert.equal(s.windIn, WIND_PERIOD);
  const flipped = { ...s, wind: -120, windIn: 0.5, status: 'levelComplete' };
  assert.equal(nextLevel(flipped).wind, 0, 'level 3 has no wind');
  const fresh = selectCharacter({ ...flipped, status: 'playing' }, 'lula');
  assert.equal(fresh.level, 1);
  assert.equal(fresh.wind, 0);
  assert.equal(fresh.windIn, WIND_PERIOD);
});

test('each level spawns storm clouds at its own cloudEvery', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const s0 = { ...atLevel(level), status: 'playing', spawnCrystalIn: 1e9, spawnCloudIn: 0 };
    assert.equal(step(s0, none, 0.01).spawnCloudIn, LEVELS[level - 1].cloudEvery);
  }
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

test('completing level 5 wins the game and nextLevel does nothing after', () => {
  const s0 = { ...game(), level: 5, collected: COLORS.filter((c) => c !== 'red') };
  const s = step(crystalOnDog(s0, 'red'), none, 0.01);
  assert.equal(s.status, 'won');
  assert.equal(nextLevel(s), s);
});

test('completing level 4 is a level complete, not a win', () => {
  const s0 = { ...game(), level: 4, collected: COLORS.filter((c) => c !== 'red') };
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

test('drawDog draws every wardrobe option, and each look differs from the classic dog', async () => {
  const { drawDog } = await import('../src/game/main.js');
  const { LOOK_OPTIONS, defaultLook } = await import('../src/game/look.js');
  const record = (look) => {
    const calls = [];
    const grad = { addColorStop: (...a) => calls.push(['stop', ...a]) };
    const ctx = new Proxy({}, {
      get: (_, p) => (...a) => { calls.push([p, ...a]); return /^create/.test(p) ? grad : undefined; },
      set: (_, p, v) => { calls.push(['set', p, typeof v === 'object' ? 'gradient' : v]); return true; },
    });
    drawDog(ctx, 'barbie', 100, 100, 40, 1.5, look);
    return JSON.stringify(calls);
  };
  const classic = record(undefined);
  assert.equal(record(defaultLook('barbie')), classic);
  for (const [group, ids] of Object.entries(LOOK_OPTIONS)) {
    for (const id of ids.filter((i) => i !== defaultLook('barbie')[group])) {
      assert.notEqual(record({ ...defaultLook('barbie'), [group]: id }), classic, `${group}:${id}`);
    }
  }
});

test('characters.draw draws Milo at twice the radius and drawDog uses the radius as given', async () => {
  const { drawDog } = await import('../src/game/main.js');
  const { characters } = await import('../src/game/characters/index.js');
  const record = (fn) => {
    const calls = [];
    const grad = { addColorStop: (...a) => calls.push(['stop', ...a]) };
    const ctx = new Proxy({}, {
      get: (_, p) => (...a) => { calls.push([p, ...a]); return /^create/.test(p) ? grad : undefined; },
      set: (_, p, v) => { calls.push(['set', p, typeof v === 'object' ? 'gradient' : v]); return true; },
    });
    fn(ctx);
    return JSON.stringify(calls);
  };
  assert.equal(record((ctx) => characters.draw(ctx, 'milo', 100, 100, 40, 1.5)), record((ctx) => drawDog(ctx, 'milo', 100, 100, 80, 1.5)));
  assert.equal(record((ctx) => characters.draw(ctx, 'barbie', 100, 100, 40, 1.5)), record((ctx) => drawDog(ctx, 'barbie', 100, 100, 40, 1.5)));
  assert.notEqual(record((ctx) => drawDog(ctx, 'milo', 100, 100, 40, 1.5)), record((ctx) => drawDog(ctx, 'barbie', 100, 100, 40, 1.5)));
});

test('the playable characters come from the factory: selectCharacter accepts every player, Milo included', async () => {
  const logic = await import('../src/game/logic.js');
  const { characters } = await import('../src/game/characters/index.js');
  assert.equal('CHARACTERS' in logic, false);
  const ids = characters.list({ role: 'player' }).map((c) => c.id);
  assert.deepEqual(ids, ['barbie', 'lula', 'milo', 'michi', 'chapo']);
  for (const id of ids) assert.equal(selectCharacter(createGame({ random: () => 0.5, width: W, height: H }), id).character, id);
  assert.throws(() => selectCharacter(createGame({ random: () => 0.5, width: W, height: H }), 'rufo'), /unknown character: rufo/);
});

test('Milo plays with a radius and an edge margin twice the small dogs; Barbie and Lula keep theirs', () => {
  const milo = selectCharacter(createGame({ random: () => 0.5, width: W, height: H }), 'milo');
  assert.equal(milo.dog.r, DOG_RADIUS * 2);
  assert.equal(game().dog.r, DOG_RADIUS);
  assert.equal(step(quiet({ ...milo, dog: { ...milo.dog, x: 5 } }), { ...none, left: true }, 0.01).dog.x, DOG_EDGE_MARGIN * 2);
  assert.equal(step(quiet({ ...milo, dog: { ...milo.dog, x: W - 5 } }), { ...none, right: true }, 0.01).dog.x, W - DOG_EDGE_MARGIN * 2);
  assert.equal(step(quiet({ ...game(), dog: { ...game().dog, x: 5 } }), { ...none, left: true }, 0.01).dog.x, DOG_EDGE_MARGIN);
});

test('a crystal and a cloud that Barbie misses are reached by Milo (the larger hitbox)', () => {
  const place = (state, object) => ({ ...quiet(state), ...object });
  const crystal = (s) => ({ crystals: [{ id: 1, x: s.dog.x + 60, y: DOG_Y, r: 14, color: 'green' }] });
  const cloud = (s) => ({ clouds: [{ id: 2, x: s.dog.x + 80, y: DOG_Y, r: 30 }] });
  const barbie = game();
  const milo = selectCharacter(barbie, 'milo');
  assert.equal(step(place(barbie, crystal(barbie)), none, 0.01).score, 0);
  assert.equal(step(place(milo, crystal(milo)), none, 0.01).score, POINTS);
  assert.equal(step(place(barbie, cloud(barbie)), none, 0.01).hearts, 3);
  assert.equal(step(place(milo, cloud(milo)), none, 0.01).hearts, 2);
});

test('page pause: pauses a running game, resumes it, and is a no-op on select and game over', () => {
  const s = game();
  assert.equal(isPaused(s), false);
  const p = setPaused(s, true);
  assert.equal(p.status, 'paused');
  assert.equal(isPaused(p), true);
  assert.equal(setPaused(p, true), p);
  assert.equal(setPaused(p, false).status, 'playing');
  assert.equal(setPaused(s, false), s);
  for (const status of ['select', 'gameover', 'won', 'levelComplete']) {
    const idle = game({ status });
    assert.equal(setPaused(idle, true), idle, status);
    assert.equal(isPaused(idle), false, status);
  }
});

test('catch is forgiving: a crystal just outside the dog is caught, one beyond the slack is not; clouds get no slack', async () => {
  const { CATCH_SLACK } = await import('../src/game/logic.js');
  const s = game();
  const at = (gap, extra) => ({ ...quiet(s), ...extra(s.dog.x + s.dog.r + 14 + gap) });
  const crystal = (x) => ({ crystals: [{ id: 1, x, y: DOG_Y, r: 14, color: 'green' }] });
  const cloud = (x) => ({ clouds: [{ id: 2, x, y: DOG_Y, r: 14 }] });
  assert.equal(step(at(CATCH_SLACK - 1, crystal), none, 0).score, POINTS);
  assert.equal(step(at(CATCH_SLACK + 1, crystal), none, 0).score, 0);
  assert.equal(step(at(CATCH_SLACK - 1, cloud), none, 0).hearts, 3);
});

test('feedbackEvents reports caught crystals (with position and color) and a lost heart, and nothing otherwise', async () => {
  const { feedbackEvents } = await import('../src/game/logic.js');
  const prev = crystalOnDog(game(), 'violet');
  const caught = feedbackEvents(prev, step(prev, none, 0.01));
  assert.equal(caught.hit, false);
  assert.equal(caught.caught.length, 1);
  assert.equal(caught.caught[0].color, 'violet');
  assert.equal(caught.caught[0].points, POINTS);
  assert.equal(caught.caught[0].x, prev.crystals[0].x);
  const stormy = { ...quiet(game()), clouds: [{ id: 2, x: game().dog.x, y: DOG_Y, r: 30 }] };
  assert.deepEqual(feedbackEvents(stormy, step(stormy, none, 0.01)), { caught: [], hit: true });
  const calm = quiet(game());
  assert.deepEqual(feedbackEvents(calm, step(calm, none, 0.1)), { caught: [], hit: false });
});

test('feedbackEvents ignores crystals that fell off the bottom, a new level and a restart', async () => {
  const { feedbackEvents } = await import('../src/game/logic.js');
  const lost = { ...quiet(game()), crystals: [{ id: 1, x: 100, y: H + 99, r: 16, color: 'red' }] };
  assert.deepEqual(feedbackEvents(lost, step(lost, none, 0.1)), { caught: [], hit: false });
  const done = { ...crystalOnDog(game(), 'red'), collected: COLORS.filter((c) => c !== 'red') };
  const complete = step(done, none, 0.01);
  assert.equal(complete.status, 'levelComplete');
  assert.deepEqual(feedbackEvents(complete, nextLevel(complete)), { caught: [], hit: false });
  const over = { ...game(), hearts: 1, status: 'gameover' };
  assert.deepEqual(feedbackEvents(over, selectCharacter(over, 'barbie')), { caught: [], hit: false });
});

test('popups: one "+points" per catch, ageing, expiring and capped', async () => {
  const { addPopups, stepPopups, POPUP_SECONDS, MAX_POPUPS } = await import('../src/game/logic.js');
  const made = addPopups([], [{ x: 10, y: 20, color: 'red', points: POINTS }]);
  assert.deepEqual(made, [{ x: 10, y: 20, color: 'red', text: `+${POINTS}`, age: 0, life: POPUP_SECONDS }]);
  const older = stepPopups(made, POPUP_SECONDS / 2);
  assert.equal(older[0].age, POPUP_SECONDS / 2);
  assert.equal(made[0].age, 0);
  assert.deepEqual(stepPopups(older, POPUP_SECONDS), []);
  const many = addPopups([], Array.from({ length: MAX_POPUPS + 5 }, (_, i) => ({ x: i, y: 0, color: 'red', points: POINTS })));
  assert.equal(many.length, MAX_POPUPS);
  assert.equal(many.at(-1).x, MAX_POPUPS + 4);
});

test('every Rainbow Paws *Touch string exists in es and en and names no key', async () => {
  const { STRINGS } = await import('../src/catalog/strings.js');
  const { hintFor } = await import('../src/game/input-mode.js');
  const keys = ['next', 'restart'];
  for (const lang of ['es', 'en']) {
    const game = STRINGS[lang].game;
    for (const k of keys) {
      assert.ok(game[`${k}Touch`], `${lang}.${k}Touch missing`);
      assert.doesNotMatch(game[`${k}Touch`], /\b(enter|esc|space|espacio|arrows?|flechas?|wasd)\b|\bP\b|\bA\/D\b|[←→↑↓]/i, `${lang}.${k}Touch names a key`);
      assert.match(hintFor(game, k, true), /^(Tocá|Tap)/);
      assert.equal(hintFor(game, k, false), game[k]);
    }
    for (const k of Object.keys(game)) if (k.endsWith('Touch')) assert.ok(keys.includes(k.slice(0, -5)), `${k} has no plain twin`);
  }
});

// ---- S5 / S6 / S7 (games-loop unit A): end screens, sounds, records ----
import { isEndScreen, soundCues } from '../src/game/logic.js';

test('isEndScreen is true for level complete, won and game over only', () => {
  for (const status of ['levelComplete', 'won', 'gameover']) assert.equal(isEndScreen(status), true, status);
  for (const status of ['select', 'playing', 'paused']) assert.equal(isEndScreen(status), false, status);
});

test('soundCues: choosing a dog on the select screen is a pick', () => {
  const before = createGame({ random: () => 0.5 });
  const after = selectCharacter(before, 'barbie');
  assert.deepEqual(soundCues(before, after, 3), { cues: [{ name: 'pick' }], streak: 0 });
});

test('soundCues: a catch is a collect at the streak so far, and the streak grows by the catches', () => {
  const before = crystalOnDog(game(), 'red');
  const after = step(before, none, 0.016);
  assert.deepEqual(soundCues(before, after, 2), { cues: [{ name: 'collect', streak: 2 }], streak: 3 });
});

test('soundCues: a hit is one hit sound and ends the streak, even with a catch in the same frame', () => {
  const before = { ...quiet(game()), clouds: [{ id: 1, x: 480, y: DOG_Y, r: 34 }], crystals: [{ id: 2, x: 480, y: DOG_Y, r: 14, color: 'red' }] };
  const after = step(before, none, 0.016);
  assert.ok(after.hearts < before.hearts && after.score > before.score);
  assert.deepEqual(soundCues(before, after, 4), { cues: [{ name: 'hit' }], streak: 0 });
});

test('soundCues: a run that ends plays only the end sound', () => {
  const base = quiet(game());
  const lost = { ...base, hearts: 1, clouds: [{ id: 1, x: 480, y: DOG_Y, r: 34 }] };
  assert.deepEqual(soundCues(lost, step(lost, none, 0.016), 1).cues, [{ name: 'lose' }]);
  const staged = { ...crystalOnDog(game(), 'violet'), collected: COLORS.slice(0, 6) };
  assert.deepEqual(soundCues(staged, step(staged, none, 0.016), 1).cues, [{ name: 'stage' }]);
  const last = { ...staged, level: MAX_LEVEL };
  assert.deepEqual(soundCues(last, step(last, none, 0.016), 1).cues, [{ name: 'win' }]);
});

test('soundCues: a record replaces the end sound of the run that set it', () => {
  const lost = { ...quiet(game()), hearts: 1, clouds: [{ id: 1, x: 480, y: DOG_Y, r: 34 }] };
  assert.deepEqual(soundCues(lost, step(lost, none, 0.016), 0, true).cues, [{ name: 'record' }]);
});

test('soundCues: nothing for a quiet frame, a pause, a next level, a restart or a menu', () => {
  const live = quiet(game());
  assert.deepEqual(soundCues(live, step(live, none, 0.016), 5), { cues: [], streak: 5 });
  assert.deepEqual(soundCues(live, step(live, { ...none, pause: true }, 0), 5).cues, []);
  const done = { ...live, status: 'levelComplete' };
  assert.deepEqual(soundCues(done, nextLevel(done), 5).cues, []);
  const scored = { ...live, score: 50 };
  assert.deepEqual(soundCues(scored, selectCharacter(scored, 'barbie'), 5), { cues: [], streak: 0 });
  assert.deepEqual(soundCues(scored, createGame({ random: () => 0.5 }), 5), { cues: [], streak: 0 });
});

test('Rainbow Paws has the "new record" and "best" texts in es and en', async () => {
  const { STRINGS } = await import('../src/catalog/strings.js');
  assert.equal(STRINGS.es.game.newRecord, '¡Nuevo récord!');
  assert.equal(STRINGS.en.game.newRecord, 'New record!');
  assert.equal(STRINGS.es.game.best, 'Mejor');
  assert.equal(STRINGS.en.game.best, 'Best');
});
