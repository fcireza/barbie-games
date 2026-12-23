import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, choose, startRace, step, aiInput, canUse, feedbackEvents } from '../src/game/kart-racer/logic.js';
import { trackById } from '../src/game/kart-racer/tracks.js';

const DT = 0.05;
// A race at the green light, spread out: the player `player` units along the lap, the rivals at `rivals`.
const race = ({ player = 60, rivals = [100, 140, 180], ...patch } = {}) => {
  let s = startRace(choose(createGame({ seed: 7 }), patch));
  while (s.race.countdown > 0) s = step(s, {}, DT);
  s = structuredClone(s);
  const { track } = trackById(s.race.trackId);
  s.race.karts.forEach((k, i) => place(k, track, [player, ...rivals][i]));
  s.race.boxes = [];
  return s;
};
const place = (k, track, s, lat = 0) => {
  const p = track.points.find((q) => q.s >= s);
  Object.assign(k, { x: p.x + p.nx * lat, z: p.z + p.nz * lat, heading: Math.atan2(p.tx, p.tz), index: track.points.indexOf(p), s: p.s, progress: p.s, speed: 0 });
};
const give = (s, item, uses = 1) => { Object.assign(s.race.karts[0], { item, uses }); return s; };
const me = (s) => s.race.karts[0];
const use = (s) => step(s, { item: true }, DT);

test('triple: three turbos from one box, one per press', () => {
  let s = give(race(), 'triple', 3);
  for (const left of [2, 1]) {
    s = use(s);
    assert.deepEqual([me(s).item, me(s).uses], ['triple', left]);
    assert.ok(me(s).boost > 1);
  }
  s = use(s);
  assert.equal(me(s).item, null);
});

test('a box that gives a triple gives three uses, any other item one', () => {
  const seen = new Set();
  for (let seed = 1; seed < 200 && seen.size < 5; seed += 1) {
    const s = race();
    s.seed = seed;
    s.race.boxes = [{ x: me(s).x, z: me(s).z, timer: 0 }];
    me(s).place = 4;
    const k = me(step(s, {}, DT));
    assert.equal(k.uses, k.item === 'triple' ? 3 : 1, k.item);
    seen.add(k.item);
  }
  assert.ok(seen.has('triple'));
});

test('star: faster, not slowed off the road, untouchable, and it spins whoever it touches; it ends', () => {
  let s = use(give(race(), 'star'));
  assert.ok(me(s).star > 5);
  const victim = s.race.karts[1];
  Object.assign(victim, { x: me(s).x + 1, z: me(s).z });
  s.race.obstacles.push({ x: me(s).x, z: me(s).z, owner: 'rival2', armed: 0 });
  s = step(s, {}, DT);
  assert.equal(me(s).spin, 0);
  assert.equal(s.race.obstacles.length, 0, 'the banana is swept away');
  assert.ok(s.race.karts[1].spin > 0);
  for (let t = 0; t < 7; t += DT) s = step(s, {}, DT);
  assert.equal(me(s).star, 0);
});

test('bubble: takes one hit and pops; the next hit spins', () => {
  let s = use(give(race(), 'bubble'));
  assert.ok(me(s).bubble > 10);
  const hit = () => { s.race.obstacles.push({ x: me(s).x, z: me(s).z, owner: 'rival1', armed: 0 }); const before = s; s = step(s, {}, DT); return feedbackEvents(before, s); };
  assert.equal(hit().blocked, true);
  assert.deepEqual([me(s).bubble, me(s).spin], [0, 0]);
  s = structuredClone(s);
  me(s).invuln = 0;
  assert.equal(hit().hit, true);
});

test('bolt: shrinks and slows every other kart but the starred and the bubbled ones, whose bubble pops', () => {
  const s = give(race(), 'bolt');
  s.race.karts[1].star = 3;
  s.race.karts[2].bubble = 3;
  const after = use(s);
  const [player, starred, bubbled, plain] = after.race.karts;
  assert.equal(player.shrink, 0);
  assert.equal(starred.shrink, 0);
  assert.deepEqual([bubbled.shrink, bubbled.bubble], [0, 0]);
  assert.ok(plain.shrink > 3.9);
  const fast = structuredClone(after);
  fast.race.karts[0].shrink = 3;
  let slow = fast;
  let normal = structuredClone(after);
  for (let t = 0; t < 2.5; t += DT) { slow = step(slow, aiInput(slow, me(slow)), DT); normal = step(normal, aiInput(normal, me(normal)), DT); }
  assert.ok(me(slow).speed < me(normal).speed * 0.8);
});

test('paint: covers only the karts ahead, and a painted rival sways', () => {
  const s = give(race({ rivals: [100, 20, 180] }), 'paint');
  const after = use(s);
  assert.deepEqual(after.race.karts.map((k) => k.paint > 0), [false, true, false, true]);
  const k = after.race.karts[1];
  after.race.time = 0.3;
  assert.notEqual(aiInput(after, k).steer, aiInput(after, { ...k, paint: 0 }).steer);
});

test('winged shell: passes everybody, spins the leader and whoever is next to it, on every track', () => {
  for (const trackId of ['meadow', 'beach', 'night', 'snow', 'candy', 'rainbow', 'desert', 'volcano', 'reef']) {
    let s = give(race({ trackId, rivals: [110, 300, 303] }), 'winged');
    s.race.karts.slice(1).forEach((k) => { k.skill = 0.001; });
    s = use(s);
    assert.equal(s.race.shells[0].target, 'rival3');
    for (let t = 0; t < 12 && s.race.shells.length; t += DT) s = step(s, {}, DT);
    assert.equal(s.race.shells.length, 0, trackId);
    assert.deepEqual(s.race.karts.map((k) => k.spin > 0), [false, false, true, true], trackId);
  }
});

test('the leader keeps the paint and the winged shell until a kart is ahead; the rest can always be used', () => {
  const s = race({ rivals: [10, 20, 30] });
  for (const item of ['paint', 'winged']) {
    give(s, item);
    assert.equal(canUse(s.race, me(s)), false);
    assert.equal(me(use(s)).item, item);
  }
  for (const item of ['turbo', 'triple', 'star', 'bolt', 'bubble', 'banana', 'shell']) assert.equal(canUse(give(s, item).race, me(s)), true, item);
  assert.equal(canUse(give(s, null).race, me(s)), false);
});

test('rivals use the new items when they help', () => {
  const s = race({ player: 15, rivals: [40, 140, 180] });
  for (const k of s.race.karts) k.lane = 0; // each rival points straight at its line
  const wants = (i, item) => aiInput(s, { ...s.race.karts[i], item, itemHold: 1 }).item;
  for (const item of ['bolt', 'paint', 'winged']) { assert.equal(wants(1, item), true, item); assert.equal(wants(3, item), false, item); }
  assert.equal(wants(1, 'star'), true);
  assert.equal(wants(1, 'triple'), true);
  assert.equal(wants(1, 'bubble'), true); // the player is 25 behind
  assert.equal(aiInput(s, { ...s.race.karts[1], item: 'star', itemHold: 0.5 }).item, false);
});

test('a boost pad speeds up whoever drives over it', () => {
  const s = race({ trackId: 'candy' });
  const pad = trackById('candy').track.pads[0];
  Object.assign(me(s), { x: pad.x, z: pad.z, heading: pad.heading });
  assert.ok(me(step(s, { throttle: 1 }, DT)).boost > 0.8);
});

test('the buggy keeps more speed off the road than the kart; snow turns less and charges a drift faster', () => {
  const offroad = (vehicleId) => {
    const s = race({ vehicleId, mode: 'trial' });
    const { track } = trackById('meadow');
    place(me(s), track, 60, track.width / 2 + 4);
    me(s).speed = 30;
    return me(step(s, { throttle: 1 }, DT)).speed;
  };
  assert.ok(offroad('buggy') > offroad('kart'));
  const turn = (trackId, input) => {
    const s = race({ trackId, mode: 'trial' });
    me(s).speed = 30;
    const after = me(step(s, input, DT));
    return { turned: Math.abs(after.heading - me(s).heading), charge: after.driftCharge };
  };
  assert.ok(turn('snow', { steer: 1, throttle: 1 }).turned < turn('meadow', { steer: 1, throttle: 1 }).turned);
  assert.ok(turn('snow', { steer: 1, throttle: 1, drift: true }).charge > turn('meadow', { steer: 1, throttle: 1, drift: true }).charge);
});

test('feedbackEvents names the item used and the new blows', () => {
  const s = give(race(), 'triple', 3);
  assert.equal(feedbackEvents(s, use(s)).used, 'triple');
  const hurt = structuredClone(s);
  Object.assign(me(hurt), { shrink: 4, paint: 5 });
  const fx = feedbackEvents(s, hurt);
  assert.deepEqual([fx.shrunk, fx.painted, fx.used], [true, true, null]);
});
