import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, choose, startRace, step, aiInput, itemWeights, rubberBand, ITEMS } from '../src/game/kart-racer/logic.js';
import { TRACKS, trackById } from '../src/game/kart-racer/tracks.js';

const start = (patch = {}, seed = 7) => startRace(choose(createGame({ seed }), patch));
const green = (patch, seed) => { // race at the green light, deep copy so tests can edit it
  let s = start(patch, seed);
  while (s.race.countdown > 0) s = step(s, {}, 0.05);
  return structuredClone(s);
};
const at = (track, s, lat = 0) => { // a point `s` along the lap, `lat` off the centre line
  const p = track.points.find((q) => q.s >= s);
  return { x: p.x + p.nx * lat, z: p.z + p.nz * lat, heading: Math.atan2(p.tx, p.tz), index: track.points.indexOf(p), s: p.s };
};

test('itemWeights: sums to 100, the leader gets defence, the last kart the strong items, and the odds are monotone', () => {
  for (const total of [2, 3, 4]) {
    let prev = null;
    for (let place = 1; place <= total; place += 1) {
      const w = itemWeights(place, total);
      assert.deepEqual(Object.keys(w), ITEMS);
      assert.ok(Math.abs(Object.values(w).reduce((a, b) => a + b, 0) - 100) < 1e-9);
      assert.ok(Object.values(w).every((n) => n >= 0));
      if (prev) {
        for (const item of ['shell', 'paint', 'triple', 'star', 'bolt', 'winged']) assert.ok(w[item] >= prev[item], item);
        for (const item of ['banana', 'bubble', 'turbo']) assert.ok(w[item] <= prev[item], item);
      }
      prev = w;
    }
    const leader = itemWeights(1, total);
    for (const item of ['paint', 'triple', 'star', 'bolt', 'winged']) assert.equal(leader[item], 0, item);
    assert.ok(Object.values(itemWeights(total, total)).every((n) => n > 0));
  }
});

test('over many seeded pickups the last place gets more shells than the leader, and a lone kart never gets an item', () => {
  const shells = (place) => {
    let n = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      const s = green({}, seed);
      const box = s.race.boxes[0];
      Object.assign(s.race.karts[0], { x: box.x, z: box.z, item: null, place });
      const after = step(s, {}, 0.05);
      assert.ok(ITEMS.includes(after.race.karts[0].item));
      if (after.race.karts[0].item === 'shell') n += 1;
    }
    return n;
  };
  const last = shells(4);
  const first = shells(1);
  assert.ok(last > first * 2, `last ${last} vs leader ${first}`);
  const t = green({ mode: 'trial' });
  t.race.boxes.push({ x: t.race.karts[0].x, z: t.race.karts[0].z, timer: 0 });
  assert.equal(step(t, {}, 0.05).race.karts[0].item, null);
});

// Rival 1 holding `item`; `others` are the progress offsets of the other karts relative to it (default: far ahead).
const rivalWith = (item, { hold = 1, others = [], boost = 0 } = {}) => {
  const s = green({});
  const k = s.race.karts[1];
  Object.assign(k, { item, itemHold: hold, boost, speed: 20 });
  s.race.karts.filter((o) => o !== k).forEach((o, i) => { o.progress = k.progress + (others[i] ?? 1000); });
  return { s, k };
};
const use = (item, opts) => { const { s, k } = rivalWith(item, opts); return aiInput(s, k).item; };

test('rival shell: only when a kart is ahead within 120 units and after holding it 0.8 s', () => {
  assert.equal(use('shell', { others: [100] }), true);
  assert.equal(use('shell', { others: [150] }), false);
  assert.equal(use('shell', { others: [-30] }), false);
  assert.equal(use('shell', { others: [100], hold: 0.79 }), false);
  assert.equal(use('shell', { others: [100], hold: 0.8 }), true);
});

test('rival banana: only when a kart is behind within 40 units and after holding it 0.8 s', () => {
  assert.equal(use('banana', { others: [-30] }), true);
  assert.equal(use('banana', { others: [-60] }), false);
  assert.equal(use('banana', { others: [30] }), false);
  assert.equal(use('banana', { others: [-30], hold: 0.5 }), false);
});

test('rival turbo: only when not boosted, pointing down the road, and after holding it 0.8 s', () => {
  const { s, k } = rivalWith('turbo', {});
  const ok = (patch) => aiInput(s, { ...k, ...patch }).item;
  assert.equal(ok({}), true);
  assert.equal(ok({ boost: 0.5 }), false);
  assert.equal(ok({ heading: k.heading + 1.2 }), false);
  assert.equal(ok({ itemHold: 0.5 }), false);
  assert.equal(aiInput(s, { ...k, item: null }).item, false);
});

test('a rival steers around a banana in its path instead of being spun, and stays on the road', () => {
  for (const track of TRACKS) {
    const s = green({ trackId: track.id });
    const t = track.track;
    const k = s.race.karts[1];
    const place = at(t, 20, k.lane);
    Object.assign(k, place, { speed: 25, progress: place.s });
    s.race.karts = [s.race.karts[0], k];
    Object.assign(s.race.karts[0], at(t, 5, 0), { speed: 0, progress: 5 });
    const b = at(t, 20 + 12, k.lane);
    s.race.obstacles.push({ x: b.x, z: b.z, owner: 'player', armed: 0 });
    let cur = s;
    let worst = 0;
    for (let i = 0; i < 40; i += 1) { // 2 s: the banana is passed on this stretch
      cur = step(cur, {}, 0.05);
      const r = cur.race.karts[1];
      assert.equal(r.spin, 0, `${track.id}: rival was spun at step ${i}`);
      const p = t.points[r.index];
      worst = Math.max(worst, Math.abs((r.x - p.x) * p.nx + (r.z - p.z) * p.nz));
    }
    assert.ok(worst <= t.width / 2 + 6, `${track.id}: left the road (${worst})`);
    assert.equal(cur.race.obstacles.length, 1, `${track.id}: banana untouched`);
  }
});

test('rubberBand grows linearly to +-4% over 600 units of progress', () => {
  assert.equal(rubberBand(0), 1);
  assert.ok(Math.abs(rubberBand(300) - 1.02) < 1e-12);
  assert.ok(Math.abs(rubberBand(-300) - 0.98) < 1e-12);
  assert.equal(rubberBand(600), 1.04);
  assert.equal(rubberBand(5000), 1.04);
  assert.equal(rubberBand(-5000), 0.96);
});

test('a rival far behind the player is 4% faster, far ahead 4% slower; the player is never scaled', () => {
  const speedAfter = (playerLap, rivalLap, who, steps) => { // the kart starts at its base speed and ends pinned at its cap
    const s = green({});
    s.race.karts[0].lap = playerLap;
    s.race.karts[1].lap = rivalLap;
    const kart = s.race.karts[who];
    const base = kart.vehicle.stats.topSpeed * kart.skill;
    kart.speed = base * 1.04;
    let cur = s;
    for (let i = 0; i < steps; i += 1) cur = step(cur, { throttle: 1 }, 0.05);
    return cur.race.karts[who].speed / base;
  };
  assert.ok(Math.abs(speedAfter(2, 0, 1, 10) - 1.04) < 1e-9); // two laps apart is far beyond the 600-unit span
  assert.ok(Math.abs(speedAfter(0, 2, 1, 10) - 0.96) < 1e-9);
  assert.ok(Math.abs(speedAfter(0, 2, 0, 1) - 1) < 1e-9); // the player (skill 1) keeps its plain cap
});

test('a bot player always finishes 1..4 and rivals finish within 15 s of each other on every track', () => {
  const report = [];
  for (const track of TRACKS) {
    let s = start({ trackId: track.id });
    for (let i = 0; i < 6000 && s.status === 'racing'; i += 1) s = step(s, aiInput(s, s.race.karts[0]), 0.05);
    assert.equal(s.status, 'finished', track.id);
    assert.ok(s.race.result.place >= 1 && s.race.result.place <= 4);
    for (let i = 0; i < 6000 && s.race.karts.some((k) => !k.finished); i += 1) s = step({ ...s, status: 'racing' }, {}, 0.05);
    const times = s.race.karts.slice(1).map((k) => k.finishTime);
    assert.ok(times.every((t) => t !== null), `${track.id}: rivals finished`);
    const spread = Math.max(...times) - Math.min(...times);
    report.push(`${track.id}: player ${s.race.karts[0].finishTime.toFixed(1)} place ${s.race.result.place} rivals ${times.map((t) => t.toFixed(1)).join('/')} spread ${spread.toFixed(1)}`);
    assert.ok(spread <= 15, // 12 s was too tight: the rival vehicles differ ~17% in effective top speed (bike 35.2 vs float 29.1 u/s), about 12 s over a 70 s beach race before any hit
       `${track.id}: spread ${spread}`);
  }
  console.log(report.join('\n'));
});

test('rival decisions are deterministic and never set drift', () => {
  const { s, k } = rivalWith('banana', { others: [-30] });
  const a = aiInput(s, k);
  assert.ok(!('drift' in a));
  assert.deepEqual(aiInput(s, k), a);
  assert.equal(trackById('meadow').id, 'meadow');
});
