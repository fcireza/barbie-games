import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CUPS, POINTS, award, cupOf, keepMedal, newCup, readMedals, standingsOf } from '../src/game/kart-racer/cups.js';
import { LEVELS, aiInput, choose, createGame, goOn, guided, rubberBand, startRace, step } from '../src/game/kart-racer/logic.js';
import { TRACKS, trackById } from '../src/game/kart-racer/tracks.js';
import { racers } from '../src/game/kart-racer/racers.js';

const drive = (s) => { while (s.status === 'racing') s = step(s, { ...aiInput(s, s.race.karts[0]), pause: false }, 0.05); return s; };
const start = (patch = {}, seed = 9) => startRace(choose(createGame({ seed }), patch));

test('three cups hold every track once, in rows of three', () => {
  assert.deepEqual(CUPS.flatMap((c) => c.tracks), TRACKS.map((t) => t.id));
  assert.ok(CUPS.every((c) => c.tracks.length === 3 && c.name.es && c.name.en));
  assert.equal(cupOf('snow').id, CUPS[1].id);
});

test('points go by place and add up; a tie goes to the better last race', () => {
  const karts = [{ id: 'player', place: 2 }, { id: 'rival1', place: 1 }];
  const once = award(newCup('flower'), karts);
  assert.deepEqual(once.points, { player: POINTS[1], rival1: POINTS[0] });
  const back = [{ id: 'player', place: 1 }, { id: 'rival1', place: 2 }];
  const twice = award(once, back);
  assert.deepEqual(twice.points, { player: 17, rival1: 17 });
  assert.deepEqual(twice.gained, { player: 10, rival1: 7 });
  assert.equal(standingsOf(twice, back)[0].id, 'player');
});

test('a cup is three races with the same rivals in the same cars, then its table, then the select screen', () => {
  let s = start({ mode: 'cup', trackId: 'candy', level: 'easy' });
  assert.equal(s.race.trackId, 'snow', 'it starts at the first track of the cup');
  const cars = s.race.karts.map((k) => k.vehicle.type);
  for (const id of ['snow', 'candy', 'rainbow']) {
    assert.equal(s.race.trackId, id);
    assert.deepEqual(s.race.karts.map((k) => k.vehicle.type), cars);
    s = drive(s);
    assert.equal(s.best.race[id], s.race.result.time, 'the best times count too');
    if (id !== 'rainbow') s = goOn(s);
  }
  assert.equal(Object.values(s.cup.points).reduce((a, b) => a + b), 3 * POINTS.reduce((a, b) => a + b));
  s = goOn(s);
  assert.equal(s.cup.done, true);
  s = goOn(s);
  assert.deepEqual([s.status, s.cup, s.trackId, s.mode], ['select', null, 'snow', 'cup']);
});

test('a cup keeps its rivals whatever the draw of each race says, and a new cup draws again', () => {
  const idsOf = (s) => s.race.karts.map((k) => k.racerId).join();
  const first = new Set();
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = start({ mode: 'cup', trackId: 'meadow' }, seed);
    const ids = idsOf(s);
    first.add(ids);
    for (let race = 1; race < 3; race += 1) {
      s = goOn({ ...s, status: 'finished' });
      assert.equal(s.cup.race, race);
      assert.equal(idsOf(s), ids);
    }
  }
  assert.equal(first.size, 6);
});

test('after a race the main button races again on the same track with everything chosen', () => {
  const s = drive(start({ trackId: 'beach', racerId: 'milo', vehicleId: 'bike', level: 'normal' }));
  const again = goOn(s);
  assert.deepEqual([again.status, again.race.trackId, again.racerId, again.vehicleId, again.level], ['racing', 'beach', 'milo', 'bike', 'normal']);
  assert.equal(goOn(again), again, 'a race that runs is left alone');
});

test('medals keep the best place of each cup and level, and survive a broken or blocked storage', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  let m = readMedals(storage);
  assert.deepEqual(m, { flower: {}, star: {}, adventure: {} });
  m = keepMedal(storage, m, 'flower', 'easy', 2);
  m = keepMedal(storage, m, 'flower', 'easy', 3);
  m = keepMedal(storage, m, 'flower', 'hard', 4);
  assert.deepEqual(m.flower, { easy: 2 });
  m = keepMedal(storage, m, 'flower', 'easy', 1);
  assert.deepEqual(readMedals(storage), m);
  data.set('kart-racer-cups', '{"flower":{"easy":7},"star":"x"}');
  assert.deepEqual(readMedals(storage), { flower: {}, star: {}, adventure: {} });
  assert.deepEqual(readMedals({ getItem() { throw new Error('blocked'); } }).flower, {});
  assert.deepEqual(keepMedal({ setItem() { throw new Error('blocked'); } }, m, 'star', 'easy', 1).star, { easy: 1 });
});

test('levels: hard is the race of before, easier rivals are slower and wait for whoever is behind', () => {
  assert.equal(rubberBand(0), 1);
  assert.equal(rubberBand(-600), 0.96);
  assert.equal(rubberBand(600), 1.04);
  for (const level of ['easy', 'normal']) {
    assert.ok(rubberBand(0, level) < 1);
    assert.ok(rubberBand(-300, level) < rubberBand(0, level) - 0.15, level);
  }
  assert.ok(rubberBand(-300, 'easy') < rubberBand(-300, 'normal'));
  assert.throws(() => choose(createGame({}), { level: 'godlike' }), /unknown level/);
});

test('easy turns the wheel back near the edge of the road only; hard never touches it', () => {
  const at = (level, share) => {
    const s = structuredClone(start({ level, mode: 'trial' }));
    const k = s.race.karts[0];
    const p = trackById('meadow').track.points[k.index];
    Object.assign(k, { x: p.x + p.nx * 10 * share, z: p.z + p.nz * 10 * share });
    return guided(s, k, share > 0 ? -1 : 1);
  };
  assert.equal(at('easy', 0.2), -1);
  assert.notEqual(at('easy', 0.95), -1);
  assert.equal(at('hard', 0.95), -1);
  assert.ok(LEVELS.normal.guide < LEVELS.easy.guide);
});

test('an ordinary driver often wins in easy and seldom in hard', () => {
  const places = (level) => TRACKS.map((t, n) => {
    let s = startRace(choose(createGame({ seed: n * 7 + 1, level }), { trackId: t.id }));
    const late = [];
    for (let i = 0; s.status === 'racing' && s.race.time < 250; i += 1) {
      late.push(aiInput(s, s.race.karts[0]));
      const c = late.length > 6 ? late.shift() : { steer: 0 }; // 0.3 s late, all or nothing
      s = step(s, { throttle: 1, steer: Math.abs(c.steer) > 0.15 ? Math.sign(c.steer) * 0.8 : 0, item: c.item }, 0.05);
    }
    return s.race.karts[0].place;
  });
  const wins = (level) => places(level).filter((p) => p === 1).length;
  assert.ok(wins('easy') >= 3, `easy ${places('easy')}`);
  assert.equal(wins('hard'), 0);
});

test('the guest races but cannot be chosen from the list', () => {
  assert.deepEqual(racers.guests().map((r) => r.id), ['coco']);
  assert.ok(!racers.list().some((r) => r.id === 'coco'));
});
