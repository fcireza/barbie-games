import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, choose, startRace } from '../src/game/kart-racer/logic.js';
import { standings, resultFlags } from '../src/game/kart-racer/main.js';
import { es, en } from '../src/game/kart-racer/strings.js';

const raceOf = (patch = {}) => startRace(choose(createGame({ seed: 3 }), patch));
const finish = (state, { place = 1, time = 70 } = {}) => {
  const s = structuredClone({ ...state, race: { ...state.race, karts: state.race.karts.map((k) => ({ ...k, vehicle: k.vehicle })) } });
  s.status = 'finished';
  s.race.karts[0].finished = true;
  s.race.karts[0].finishTime = time;
  s.race.karts[0].place = place;
  s.race.result = { place, time };
  return s;
};

test('standings lists the four karts by place with time only for finished ones', () => {
  const s = raceOf({ racerId: 'barbie', vehicleId: 'kart' });
  const karts = s.race.karts.map((k, i) => ({ ...k, place: [3, 1, 4, 2][i], finished: i < 2, finishTime: i < 2 ? 60 + i : null }));
  const rows = standings({ ...s.race, karts });
  assert.deepEqual(rows.map((r) => r.place), [1, 2, 3, 4]);
  assert.deepEqual(rows.map((r) => r.id), ['rival1', 'rival3', 'player', 'rival2']);
  assert.deepEqual(rows.map((r) => r.time), [61, null, 60, null]);
  assert.deepEqual(rows.map((r) => r.finished), [true, false, true, false]);
  assert.deepEqual(rows.map((r) => r.player), [false, false, true, false]);
  assert.deepEqual(Object.keys(rows[0]), ['place', 'id', 'racerId', 'vehicleType', 'player', 'finished', 'time']);
  assert.equal(rows[2].racerId, 'barbie');
  assert.equal(rows[2].vehicleType, 'kart');
});

test('standings in trial mode is a single row', () => {
  const s = finish(raceOf({ mode: 'trial' }), { time: 55.5 });
  const rows = standings(s.race);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { place: 1, id: 'player', racerId: s.racerId, vehicleType: s.vehicleId, player: true, finished: true, time: 55.5 });
});

test('resultFlags: a trial time beats null and slower bests but not faster or equal ones', () => {
  const s = finish(raceOf({ mode: 'trial' }), { time: 60 });
  assert.deepEqual(resultFlags(s, null), { newRecord: true, mode: 'trial', place: 1 });
  assert.equal(resultFlags(s, 61).newRecord, true);
  assert.equal(resultFlags(s, 60).newRecord, false);
  assert.equal(resultFlags(s, 59).newRecord, false);
});

test('resultFlags: in race mode only a first place can set a record', () => {
  const base = raceOf();
  assert.deepEqual(resultFlags(finish(base, { place: 1, time: 80 }), null), { newRecord: true, mode: 'race', place: 1 });
  assert.deepEqual(resultFlags(finish(base, { place: 2, time: 80 }), null), { newRecord: false, mode: 'race', place: 2 });
  assert.equal(resultFlags(finish(base, { place: 1, time: 80 }), 79).newRecord, false);
});

test('the new results strings exist in both languages with the same keys', () => {
  for (const key of ['newRecord', 'standingsTitle', 'podiumTitle']) {
    assert.ok(es.game[key] && en.game[key], key);
  }
  assert.deepEqual(Object.keys(es.game).sort(), Object.keys(en.game).sort());
});
