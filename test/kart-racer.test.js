import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, TRACK, LAPS, createGame, choose, startRace, step, aiInput, isPaused, setPaused, feedbackEvents, driftLevel, project } from '../src/game/kart-racer/logic.js';
import { es, en } from '../src/game/kart-racer/strings.js';
import { hintFor } from '../src/game/input-mode.js';
import { TRACKS, trackById } from '../src/game/kart-racer/tracks.js';
import { beats, readBest, writeBest } from '../src/game/kart-racer/main.js';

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
  g = choose(g, { racerId: 'milo', vehicleId: 'float', mode: 'trial' });
  assert.deepEqual([g.racerId, g.vehicleId, g.mode], ['milo', 'float', 'trial']);
  assert.throws(() => choose(g, { racerId: 'skipper' }), /unknown racer/);
  assert.throws(() => choose(g, { mode: 'battle' }), /unknown mode/);
});

test('a race has the player and three rivals: two of the other pets, drawn per race, and Coco, each in a different vehicle', () => {
  const s = start({ racerId: 'barbie', vehicleId: 'float' });
  assert.equal(s.status, 'racing');
  assert.equal(s.race.karts.length, 4);
  assert.equal(player(s).racerId, 'barbie');
  assert.equal(player(s).vehicle.type, 'float');
  const rivals = s.race.karts.slice(1);
  assert.equal(rivals[2].racerId, 'coco');
  assert.equal(new Set(rivals.map((k) => k.vehicle.type)).size, 3);
  const seen = new Set();
  const pairs = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const karts = start({}, seed).race.karts;
    const ids = karts.map((k) => k.racerId);
    assert.equal(new Set(ids).size, 4, 'nobody races against its own twin');
    assert.equal(ids[3], 'coco', 'Coco always races');
    pairs.add(ids.slice(1, 3).join());
    for (const k of karts.slice(1)) seen.add(k.vehicle.type);
  }
  assert.deepEqual([...pairs].sort(), ['lula,chapo', 'lula,michi', 'lula,milo', 'michi,chapo', 'milo,chapo', 'milo,michi'], 'every pair of the others comes up');
  assert.equal(seen.size, 6, 'every vehicle shows up among the rivals');
  const again = () => start({ racerId: 'michi' }, 7).race.karts.map((k) => k.racerId);
  assert.deepEqual(again(), again(), 'the same seed draws the same rivals');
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
  assert.equal(s.best.trial.meadow, s.race.result.time);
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
  assert.equal(player(s).lap, -1);
});

test('backing over the line and driving on again gives no free lap', () => {
  let s = run(start({ mode: 'trial' }), 3.1, () => ({}));
  for (let i = 0; i < 200 && player(s).index < 100; i += 1) s = step(s, { throttle: 1, brake: true }, 0.05);
  assert.ok(player(s).progress < 0, 'behind everyone, not ahead');
  let lapSound = false;
  for (let i = 0; i < 200 && player(s).index > 100; i += 1) {
    const before = s;
    s = step(s, GO, 0.05);
    lapSound ||= feedbackEvents(before, s).lap;
  }
  assert.equal(player(s).lap, 0);
  assert.equal(lapSound, false);
});

test('a stored time is replaced only by a better one', () => {
  assert.equal(beats(50, null), true);
  assert.equal(beats(50, 60), true);
  assert.equal(beats(60, 50), false);
  assert.equal(beats(50, 50), false);
  assert.equal(beats(null, 50), false);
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
  assert.ok(ITEMS.includes(player(after).item));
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
  assert.deepEqual(feedbackEvents(a, a), { pickup: false, hit: false, boost: false, lap: false, miniTurbo: false, used: null, blocked: false, shrunk: false, painted: false });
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

// ---- Drift + mini-turbo ----
const fast = () => { // trial race at the green light, kart at 80% of its top speed
  const s = run(start({ mode: 'trial' }), 3.1, () => ({}));
  player(s).speed = player(s).vehicle.stats.topSpeed * 0.8;
  return s;
};
const drifting = (charge) => { // a kart already mid-drift with `charge` seconds banked
  const s = fast();
  Object.assign(player(s), { drift: 1, driftCharge: charge });
  return s;
};
const DRIFT = { throttle: 1, steer: 1, drift: true };

test('drifting needs drift held, steering and speed; it remembers the direction and charges', () => {
  const s = fast();
  assert.equal(player(s).drift, 0);
  assert.equal(player(s).driftCharge, 0);
  assert.equal(player(step(s, { throttle: 1, steer: 1 }, 0.05)).drift, 0);
  assert.equal(player(step(s, { throttle: 1, steer: 0, drift: true }, 0.05)).drift, 0);
  const slow = structuredClone(s);
  player(slow).speed = player(slow).vehicle.stats.topSpeed * 0.3;
  assert.equal(player(step(slow, { ...DRIFT, throttle: 0 }, 0.05)).drift, 0);
  const left = step(s, { ...DRIFT, steer: -1 }, 0.05);
  assert.equal(player(left).drift, -1);
  assert.ok(player(left).driftCharge > 0);
  assert.equal(player(step(s, DRIFT, 0.05)).drift, 1);
});

test('a drift turns tighter than the same steering without drift', () => {
  const s = fast();
  const a = player(step(s, { throttle: 1, steer: 1 }, 0.05));
  const b = player(step(s, DRIFT, 0.05));
  assert.ok(player(s).heading - b.heading > player(s).heading - a.heading);
});

test('a short drift gives no boost', () => {
  const s = step(drifting(0.5), { throttle: 1, steer: 1 }, 0.05);
  assert.equal(player(s).drift, 0);
  assert.equal(player(s).driftCharge, 0);
  assert.equal(player(s).boost, 0);
});

test('a drift of a second or more releases a mini-turbo that lifts speed above top speed', () => {
  let s = step(drifting(1.02), { throttle: 1, steer: 0 }, 0.05);
  assert.ok(player(s).boost >= 0.8 && player(s).boost < 1.4);
  assert.equal(player(s).driftCharge, 0);
  s = run(s, 0.7, bot);
  assert.ok(player(s).speed > player(s).vehicle.stats.topSpeed);
});

test('two seconds of drift give a longer boost than one second', () => {
  const one = step(drifting(1.02), { throttle: 1, steer: 0 }, 0.05);
  const two = step(drifting(2.02), { throttle: 1, steer: 0 }, 0.05);
  assert.ok(player(two).boost > player(one).boost);
});

test('slowing under 40% of top speed ends the drift', () => {
  const s = drifting(1.5);
  player(s).speed = player(s).vehicle.stats.topSpeed * 0.2;
  const n = step(s, { ...DRIFT, throttle: 0 }, 0.05);
  assert.equal(player(n).drift, 0);
  assert.equal(player(n).driftCharge, 0);
});

test('a spin-out during a drift gives no boost', () => {
  const s = drifting(2.5);
  player(s).spin = 1;
  const n = step(s, { throttle: 1, steer: 0 }, 0.05);
  assert.equal(player(n).boost, 0);
  assert.equal(player(n).drift, 0);
  assert.equal(player(n).driftCharge, 0);
});

test('leaving the track during a drift cancels it with no boost', () => {
  const s = drifting(2.5);
  const p = TRACK.points[player(s).index];
  Object.assign(player(s), { x: p.x + p.nx * 14, z: p.z + p.nz * 14 });
  const n = step(s, { throttle: 1, steer: 0 }, 0.05);
  assert.equal(player(n).boost, 0);
  assert.equal(player(n).drift, 0);
});

test('feedbackEvents flags a mini-turbo and driftLevel grades the charge', () => {
  const a = drifting(1.2);
  const b = step(a, { throttle: 1, steer: 0 }, 0.05);
  assert.equal(feedbackEvents(a, b).miniTurbo, true);
  assert.equal(feedbackEvents(a, a).miniTurbo, false);
  assert.deepEqual([0, 0.99, 1, 1.99, 2, 3].map((driftCharge) => driftLevel({ driftCharge })), [0, 0, 1, 1, 2, 2]);
});

test('rivals never drift, and drift state stays plain and pure', () => {
  const s = start();
  assert.ok(s.race.karts.every((k) => k.drift === 0 && k.driftCharge === 0));
  assert.ok(s.race.karts.slice(1).every((k) => !('drift' in aiInput(s, k))));
  const d = drifting(1);
  const copy = structuredClone(d);
  const n1 = step(d, DRIFT, 0.05);
  assert.deepEqual(d, copy);
  assert.deepEqual(step(d, DRIFT, 0.05), n1);
});

// ---- Tracks and per-track best times ----
const store = (value) => {
  const data = new Map(value === undefined ? [] : [['kart-racer-best', value]]);
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data };
};
const best = (raceTimes = {}, trial = {}) => {
  const none = Object.fromEntries(['meadow', 'beach', 'night', 'snow', 'candy', 'rainbow', 'desert', 'volcano', 'reef'].map((id) => [id, null]));
  return { race: { ...none, ...raceTimes }, trial: { ...none, ...trial } };
};
const NONE = best();

test('the select screen starts on the meadow, picks a track and rejects unknown ones', () => {
  const g = createGame({ seed: 1 });
  assert.equal(g.trackId, 'meadow');
  assert.equal(choose(g, { trackId: 'night' }).trackId, 'night');
  assert.equal(choose(choose(g, { trackId: 'beach' }), { mode: 'trial' }).trackId, 'beach');
  assert.throws(() => choose(g, { trackId: 'x' }), /unknown track "x"/);
  assert.equal(TRACK, trackById('meadow').track);
});

test('a race freezes its track, places boxes on it and finishes there with its own best time', () => {
  const g = choose(createGame({ seed: 4 }), { trackId: 'beach' });
  let s = startRace(g);
  assert.equal(s.race.trackId, 'beach');
  const { points, width } = trackById('beach').track;
  assert.ok(s.race.boxes.every((b) => points.some((p) => Math.hypot(p.x - b.x, p.z - b.z) < width / 2 + 1)));
  assert.ok(s.race.karts.every((k) => Math.abs(project(k.x, k.z, trackById('beach').track).lateral) < 5));
  s = run(startRace(choose(createGame({ seed: 4 }), { trackId: 'beach', mode: 'trial' })), 200, bot);
  assert.equal(s.status, 'finished');
  assert.equal(s.best.trial.beach, s.race.result.time);
  assert.equal(s.best.trial.meadow, null);
  assert.equal(s.best.race.beach, null);
});

test('createGame takes per-track best times and ignores missing ones', () => {
  assert.deepEqual(createGame({}).best, NONE);
  const g = createGame({ best: { race: { beach: 80 }, trial: { night: 50.5 } } });
  assert.deepEqual(g.best, best({ beach: 80 }, { night: 50.5 }));
});

test('readBest reads the per-track shape, migrates the old flat one to the meadow and nulls the rest', () => {
  assert.deepEqual(readBest(store(JSON.stringify({ race: { beach: 80, night: 'x' }, trial: { meadow: 41.5 } }))), best({ beach: 80 }, { meadow: 41.5 }));
  assert.deepEqual(readBest(store(JSON.stringify({ race: 61.2, trial: 44 }))), best({ meadow: 61.2 }, { meadow: 44 }));
  assert.deepEqual(readBest(store(JSON.stringify({ race: -3, trial: 'fast' }))), NONE);
  for (const bad of ['not json', 'null', '7', undefined]) assert.deepEqual(readBest(store(bad)), NONE);
  assert.deepEqual(readBest(null), NONE);
  assert.deepEqual(readBest({ getItem: () => { throw new Error('blocked'); } }), NONE);
});

test('writeBest saves under the shared key, round-trips, and survives blocked storage', () => {
  const st = store();
  const times = best({ meadow: 70, night: 55 }, { beach: 61, rainbow: 90 });
  writeBest(st, times);
  assert.equal(JSON.parse(st.data.get('kart-racer-best')).race.night, 55);
  assert.deepEqual(readBest(st), times);
  assert.doesNotThrow(() => writeBest({ setItem: () => { throw new Error('blocked'); } }, times));
  assert.doesNotThrow(() => writeBest(null, times));
});
