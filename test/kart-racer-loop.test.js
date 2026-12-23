import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, choose, startRace, step, damp, roadHelp } from '../src/game/kart-racer/logic.js';
import { TRACKS, trackById } from '../src/game/kart-racer/tracks.js';
import { resultFlags, readBest } from '../src/game/kart-racer/main.js';

const start = (patch = {}) => startRace(choose(createGame({ seed: 5 }), patch));
const afterCountdown = (s) => ({ ...structuredClone(s), race: { ...structuredClone(s.race), countdown: 0 } });
// One second of play at a fixed dt.
const second = (state, dt, input = {}) => {
  for (let i = 0; i < Math.round(1 / dt); i += 1) state = step(state, input, dt);
  return state;
};
const close = (a, b, rel = 1e-6) => assert.ok(Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b)), `${a} vs ${b}`);

test('damp(factor, dt) is the per-frame factor at 60 fps and compounds the same at any frame rate', () => {
  assert.equal(damp(0.92, 1 / 60), 0.92);
  close(damp(0.92, 1 / 30), 0.92 ** 2);
  close(damp(0.97, 1 / 120) ** 2, 0.97);
  close(damp(0.92, 1 / 30) ** 30, damp(0.92, 1 / 120) ** 120);
});

test('a finished kart slows down alike at 30, 60 and 120 fps', () => {
  const end = (dt) => {
    let s = afterCountdown(start());
    Object.assign(s.race.karts[1], { finished: true, speed: 30 });
    s = second(s, dt);
    return s.race.karts[1].speed;
  };
  close(end(1 / 30), end(1 / 60));
  close(end(1 / 120), end(1 / 60));
  close(end(1 / 60), 30 * (1 - 2 / 60) ** 60);
});

test('a spinning kart slows down alike at 30, 60 and 120 fps', () => {
  const end = (dt) => {
    let s = afterCountdown(start());
    Object.assign(s.race.karts[0], { spin: 1.5, speed: 30, invuln: 5 });
    return second(s, dt).race.karts[0].speed;
  };
  close(end(1 / 30), end(1 / 60));
  close(end(1 / 120), end(1 / 60));
  close(end(1 / 60), 30 * 0.95 ** 60);
});

test('one second against the wall costs the same speed at 30, 60 and 120 fps', () => {
  const track = trackById('meadow').track;
  const end = (dt) => {
    let s = afterCountdown(start({ mode: 'trial', vehicleId: 'rocket' }));
    const k = s.race.karts[0];
    const p = track.points[40];
    const lat = track.width / 2 + 6 + 3; // well past the soft wall, heading out
    Object.assign(k, { x: p.x + p.nx * lat, z: p.z + p.nz * lat, index: 40, s: p.s, speed: 40, heading: Math.atan2(p.nx, p.nz) });
    return second(s, dt, { throttle: 1 }).race.karts[0].speed;
  };
  const a = end(1 / 30);
  const b = end(1 / 60);
  const c = end(1 / 120);
  assert.ok(Math.abs(a - b) < 0.5 && Math.abs(c - b) < 0.5, `${a} ${b} ${c}`);
});

test('a bump slows both karts by 0.97 at 60 fps and the same per second at any frame rate', () => {
  const speedAfter = (dt, bump) => {
    let s = afterCountdown(start());
    const [me, rival] = s.race.karts;
    me.speed = 30;
    rival.speed = 30;
    if (bump) { rival.x = me.x + 1; rival.z = me.z; } else { rival.x = me.x + 400; }
    s = step(s, {}, dt);
    return s.race.karts[0].speed;
  };
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) close(speedAfter(dt, true) / speedAfter(dt, false), 0.97 ** (dt * 60));
});

test('a race saves its time in any place and the lowest time stays', () => {
  let s = afterCountdown(start());
  s.race.karts[0].lap = 2;
  s.race.karts[0].index = 10;
  const rival = s.race.karts[1];
  rival.finished = true; rival.finishTime = 50; rival.place = 1; s.race.finishCount = 1;
  s.race.karts[0].lap = 3; // crossing the line puts the player 2nd
  s = step(s, {}, 0.05);
  assert.equal(s.status, 'finished');
  assert.equal(s.race.result.place, 2);
  assert.equal(s.best.race.meadow, s.race.result.time);
  const slower = structuredClone(s);
  slower.status = 'racing'; slower.race.karts[0].finished = false; slower.race.karts[0].lap = 3; slower.race.time = s.race.result.time + 20;
  const again = step(slower, {}, 0.05);
  assert.equal(again.best.race.meadow, s.race.result.time, 'a slower later time does not replace it');
});

test('resultFlags: a second place with a better time is a new record', () => {
  const s = { mode: 'race', race: { result: { place: 2, time: 80 } } };
  assert.deepEqual(resultFlags(s, null), { newRecord: true, mode: 'race', place: 2 });
  assert.equal(resultFlags(s, 90).newRecord, true);
  assert.equal(resultFlags(s, 80).newRecord, false);
  assert.equal(resultFlags(s, 70).newRecord, false);
});

test('old saved times still load: the flat shape belongs to the meadow, bad values are no time', () => {
  const store = (v) => ({ getItem: () => v });
  const old = readBest(store(JSON.stringify({ race: 61.2, trial: 44 })));
  assert.equal(old.race.meadow, 61.2);
  assert.equal(old.trial.meadow, 44);
  assert.equal(readBest(store('{"race":{"meadow":-3}}')).race.meadow, null);
});

// ---- Road help: a small child who holds the throttle and does not steer ----
const drive = (trackId, input, seconds) => {
  let s = start({ trackId });
  for (let i = 0; i < seconds * 60 && s.status === 'racing'; i += 1) s = step(s, input, 1 / 60);
  return s;
};

test('a player who never steers is led back to the road and gets round every track', () => {
  for (const { id, track } of TRACKS) {
    const me = drive(id, { throttle: 1 }, 100).race.karts[0];
    assert.ok(me.progress > track.length, `${id}: ${(me.progress / track.length).toFixed(2)} laps`);
  }
});

test('road help only acts off the road, with the throttle on and no steering, and never for a drift or a spin', () => {
  const s = afterCountdown(start());
  const me = { ...s.race.karts[0], offTrack: true, speed: 10 };
  me.heading += 1;
  assert.notEqual(roadHelp(s, me, { throttle: 1 }), 0);
  assert.equal(Math.sign(roadHelp(s, me, { throttle: 1 })), 1, 'heading too far left: turns right');
  for (const [kart, input] of [
    [{ ...me, offTrack: false }, { throttle: 1 }], [me, { throttle: 0 }], [me, { throttle: 1, brake: true }], [me, {}],
    [me, { throttle: 1, steer: 0.1 }], [me, { throttle: 1, steer: -1 }], [{ ...me, drift: 1 }, { throttle: 1 }], [{ ...me, spin: 0.5 }, { throttle: 1 }],
  ]) assert.equal(roadHelp(s, kart, input), 0);
});

test('a player who does not steer never beats the rivals', () => {
  for (const { id } of TRACKS) {
    const s = drive(id, { throttle: 1 }, 300);
    const ahead = s.race.karts.slice(1).filter((k) => k.finished || k.progress > s.race.karts[0].progress).length;
    assert.equal(s.race.result ? s.race.result.place : ahead + 1, s.race.karts.length, id);
  }
});
