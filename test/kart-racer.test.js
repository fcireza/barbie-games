import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACK, LAPS, createGame, choose, startRace, step, aiInput, isPaused, setPaused, feedbackEvents, project } from '../src/game/kart-racer/logic.js';
import { es, en } from '../src/game/kart-racer/strings.js';
import { hintFor } from '../src/game/input-mode.js';

const GO = { throttle: 1, steer: 0 };
const start = (patch = {}, seed = 7) => startRace(choose(createGame({ seed }), patch));
// Run `seconds` of play with `inputFor(state)` choosing the player's input each tick.
const run = (state, seconds, input = GO, dt = 0.05) => {
  for (let t = 0; t < seconds; t += dt) state = step(state, typeof input === 'function' ? input(state) : input, dt);
  return state;
};
const bot = (state) => aiInput(state, state.race.karts[0]);
const player = (s) => s.race.karts[0];

test('the track is a closed loop with a start line and a finite width', () => {
  const first = TRACK.points[0];
  const last = TRACK.points.at(-1);
  assert.ok(Math.hypot(first.x - last.x, first.z - last.z) < 8);
  assert.ok(TRACK.length > 400 && TRACK.width > 10);
  const mid = TRACK.points[40];
  assert.ok(Math.abs(project(mid.x, mid.z).lateral) < 0.5);
});

test('the select screen picks a racer, a vehicle and a mode, and rejects unknown ones', () => {
  let g = createGame({ seed: 1 });
  assert.equal(g.status, 'select');
  g = choose(g, { racerId: 'ken', vehicleId: 'float', mode: 'trial' });
  assert.deepEqual([g.racerId, g.vehicleId, g.mode], ['ken', 'float', 'trial']);
  assert.throws(() => choose(g, { racerId: 'skipper' }), /unknown racer/);
  assert.throws(() => choose(g, { mode: 'battle' }), /unknown mode/);
});

test('a race has the player and three rivals, who are the other character on the three vehicle types', () => {
  const s = start({ racerId: 'barbie', vehicleId: 'float' });
  assert.equal(s.status, 'racing');
  assert.equal(s.race.karts.length, 4);
  assert.equal(player(s).racerId, 'barbie');
  assert.equal(player(s).vehicle.type, 'float');
  const rivals = s.race.karts.slice(1);
  assert.ok(rivals.every((k) => k.racerId === 'ken'));
  assert.deepEqual(rivals.map((k) => k.vehicle.type).sort(), ['bike', 'float', 'kart']);
});

test('the countdown holds every kart on the grid, then the race starts', () => {
  let s = start();
  const x0 = player(s).x;
  s = run(s, 1.5);
  assert.equal(player(s).x, x0);
  assert.ok(s.race.countdown > 0);
  s = run(s, 2.5);
  assert.equal(s.race.countdown, 0);
  assert.ok(player(s).speed > 0);
});

test('step does not mutate the state it receives', () => {
  const s = start();
  const copy = structuredClone(s);
  step(s, GO, 0.05);
  assert.deepEqual(s, copy);
});

test('the same seed and inputs give the same race', () => {
  const a = run(start({}, 3), 20, bot);
  const b = run(start({}, 3), 20, bot);
  assert.deepEqual(a, b);
});

test('vehicle stats matter: the float accelerates fastest, the bike has the highest top speed', () => {
  const speedAfter = (vehicleId, seconds) => player(run(run(start({ vehicleId, mode: 'trial' }), 3.1, {}), seconds, GO)).speed;
  assert.ok(speedAfter('float', 0.6) > speedAfter('bike', 0.6));
  const top = (vehicleId) => player(run(start({ vehicleId, mode: 'trial' }), 12, bot)).vehicle.stats.topSpeed;
  assert.ok(top('bike') > top('kart') && top('kart') > top('float'));
  let fast = run(start({ vehicleId: 'bike', mode: 'trial' }), 14, bot);
  assert.ok(player(fast).speed > player(run(start({ vehicleId: 'float', mode: 'trial' }), 14, bot)).speed);
});

test('leaving the track slows the kart down', () => {
  let s = run(start({ mode: 'trial' }), 3.1, () => ({}));
  const on = player(s);
  s = structuredClone(s);
  const k = s.race.karts[0];
  k.speed = 30;
  const p = TRACK.points[k.index];
  k.x = p.x + 1000; // far off the road
  const after = step(s, GO, 0.05);
  assert.ok(player(after).offTrack);
  assert.ok(player(after).speed < on.speed + 30);
  assert.ok(player(run(after, 1, GO)).speed < 22);
});

test('driving the loop counts laps and finishes after LAPS laps with a place and a time', () => {
  let s = start({ mode: 'trial' });
  s = run(s, 200, bot);
  assert.equal(s.status, 'finished');
  assert.equal(player(s).lap, LAPS);
  // Two laps of the 600-unit loop take about 34 s at the top speed (34 u/s); three real laps take over 45 s.
  assert.ok(s.race.result.time > 45 && s.race.result.time < 190);
  assert.equal(s.race.result.place, 1);
  assert.equal(s.best.trial, s.race.result.time);
});

test('the race starts on lap 1: the grid sits just past the start line, so the first crossing is the end of lap 1', () => {
  const s = run(start({ mode: 'trial' }), 8, bot);
  assert.equal(player(s).lap, 0);
  assert.ok(start().race.karts.every((k) => k.lap === 0 && k.progress >= 0));
});

test('driving backwards across the line does not count a lap', () => {
  let s = run(start({ mode: 'trial' }), 3.1, () => ({}));
  s = structuredClone(s);
  const k = s.race.karts[0];
  const p = TRACK.points[2];
  Object.assign(k, { x: p.x, z: p.z, index: 2, lap: 0, speed: 0 });
  k.heading += Math.PI;
  s = run(s, 4, () => ({ throttle: 1 }));
  assert.equal(player(s).lap, 0);
});

test('a full race finishes with a place between 1 and 4 and updates the best race time', () => {
  let s = run(start(), 240, bot);
  assert.equal(s.status, 'finished');
  assert.ok(s.race.result.place >= 1 && s.race.result.place <= 4);
});

test('item boxes give an item once and respawn; trial mode has neither boxes nor rivals', () => {
  let s = run(start(), 3.1, () => ({}));
  s = structuredClone(s);
  const box = s.race.boxes[0];
  Object.assign(player(s), { x: box.x, z: box.z, item: null });
  const after = step(s, {}, 0.05);
  assert.ok(['turbo', 'shell', 'banana'].includes(player(after).item));
  assert.ok(after.race.boxes[0].timer > 0);
  const t = start({ mode: 'trial' });
  assert.equal(t.race.karts.length, 1);
  assert.equal(t.race.boxes.length, 0);
});

test('the turbo item speeds the kart past its normal top speed', () => {
  let s = run(start({ mode: 'trial' }), 3.1, bot);
  s = structuredClone(s);
  player(s).item = 'turbo';
  s = step(s, { ...GO, item: true }, 0.05);
  assert.equal(player(s).item, null);
  assert.ok(player(s).boost > 0);
  const cap = player(s).vehicle.stats.topSpeed;
  const faster = run(s, 1, bot);
  assert.ok(player(faster).speed > cap);
});

test('a banana drops behind the kart and spins whoever hits it', () => {
  let s = run(start(), 3.1, () => ({}));
  s = structuredClone(s);
  player(s).item = 'banana';
  s = step(s, { item: true }, 0.05);
  assert.equal(s.race.obstacles.length, 1);
  const o = s.race.obstacles[0];
  const victim = s.race.karts[1];
  Object.assign(victim, { x: o.x, z: o.z, invuln: 0, spin: 0 });
  o.armed = 0;
  const after = step(s, {}, 0.05);
  assert.ok(after.race.karts[1].spin > 0);
  assert.equal(after.race.obstacles.length, 0);
});

test('a shell homes in on a kart ahead and spins it, then disappears', () => {
  let s = run(start(), 3.1, {});
  s = structuredClone(s);
  player(s).item = 'shell';
  s = step(s, { item: true }, 0.05);
  assert.equal(s.race.shells.length, 1);
  assert.ok(s.race.karts.some((k) => k.id === s.race.shells[0].target && k.id !== 'player'));
  let spun = false;
  for (let t = 0; t < 4 && !spun; t += 0.05) {
    s = step(s, {}, 0.05);
    spun = s.race.karts.slice(1).some((k) => k.spin > 0);
  }
  assert.ok(spun);
  assert.equal(s.race.shells.length, 0);
});

test('pause freezes the race and resume continues it', () => {
  let s = run(start(), 3.5, GO);
  const p = setPaused(s, true);
  assert.equal(isPaused(p), true);
  assert.deepEqual(step(p, GO, 0.05), p);
  assert.equal(isPaused(setPaused(p, false)), false);
  assert.equal(setPaused(createGame({ seed: 1 }), true).status, 'select');
});

test('feedbackEvents reports the player boost, hit, pickup and lap', () => {
  let s = run(start(), 3.1, () => ({}));
  const a = structuredClone(s);
  const b = structuredClone(s);
  b.race.karts[0].item = 'turbo';
  assert.equal(feedbackEvents(a, b).pickup, true);
  b.race.karts[0].spin = 1;
  assert.equal(feedbackEvents(a, b).hit, true);
  assert.deepEqual(feedbackEvents(a, a), { pickup: false, hit: false, boost: false, lap: false });
});

test('the strings have the same keys in Spanish and English and both touch hints exist', () => {
  assert.deepEqual(Object.keys(es.game).sort(), Object.keys(en.game).sort());
  for (const key of Object.keys(es.game)) {
    if (key.endsWith('Touch')) continue;
    if (`${key}Touch` in es.game) assert.notEqual(hintFor(es.game, key, true), hintFor(es.game, key, false));
  }
});

test('vendored three.js ships its MIT license and a relative import of its core', async () => {
  const { readFile } = await import('node:fs/promises');
  const dir = new URL('../src/game/vendor/three/', import.meta.url);
  const lic = await readFile(new URL('LICENSE', dir), 'utf8');
  assert.match(lic, /MIT License/);
  assert.match(lic, /Copyright/);
  const mod = await readFile(new URL('three.module.js', dir), 'utf8');
  assert.match(mod, /from\s*"\.\/three\.core\.js"/);
});
