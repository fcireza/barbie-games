import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, trackById, buildTrack } from '../src/game/kart-racer/tracks.js';
import { createGame, choose, startRace, step, aiInput, LAPS } from '../src/game/kart-racer/logic.js';
import { vehicles } from '../src/game/kart-racer/vehicles.js';

const HEX = ['sky', 'fog', 'ground', 'road', 'curbA', 'curbB', 'sun', 'ambient'];

test('there are exactly nine tracks, in order, each with a name, look and scenery', () => {
  assert.deepEqual(TRACKS.map((t) => t.id), ['meadow', 'beach', 'night', 'snow', 'candy', 'rainbow', 'desert', 'volcano', 'reef']);
  assert.deepEqual(TRACKS.map((t) => t.scenery), ['trees', 'palms', 'lamps', 'snow', 'candy', 'stars', 'desert', 'lava', 'reef']);
  for (const t of TRACKS) {
    assert.ok(t.name.es && t.name.en);
    for (const k of HEX) assert.ok(Number.isInteger(t.look[k]) && t.look[k] >= 0 && t.look[k] <= 0xffffff, `${t.id}.${k}`);
    assert.equal(trackById(t.id), t);
    assert.ok(t.track.points.length > 100 && t.track.width === t.width);
  }
  assert.throws(() => trackById('moon'), /unknown track "moon"/);
});

test('buildTrack samples a closed loop with tangents, normals and a length', () => {
  const t = buildTrack({ control: [[0, 0], [50, 0], [50, 50], [0, 50]], width: 10 });
  assert.equal(t.width, 10);
  assert.equal(t.points.length, 80);
  const p = t.points[7];
  assert.ok(Math.abs(Math.hypot(p.tx, p.tz) - 1) < 1e-9);
  assert.ok(Math.abs(p.nx * p.tx + p.nz * p.tz) < 1e-9);
  assert.ok(t.length > 150 && t.length < 250);
});

for (const def of TRACKS) {
  test(`${def.id}: closed, 450-900 long, and the road never overlaps itself`, () => {
    const { points, length, width } = def.track;
    const last = points.at(-1);
    assert.ok(Math.hypot(points[0].x - last.x, points[0].z - last.z) < 8, 'closed');
    assert.ok(length >= 450 && length <= 900, `length ${length}`);
    for (let i = 0; i < points.length; i += 1) for (let j = i + 1; j < points.length; j += 1) {
      const ds = Math.abs(points[j].s - points[i].s);
      if (Math.min(ds, length - ds) <= width * 1.5) continue; // neighbours along the road
      assert.ok(Math.hypot(points[i].x - points[j].x, points[i].z - points[j].z) >= width, `${i} vs ${j}`);
    }
  });

  test(`${def.id}: a bot finishes 3 laps in under 190 s with every vehicle`, () => {
    for (const v of vehicles.list()) {
      let s = startRace(choose(createGame({ seed: 5 }), { trackId: def.id, vehicleId: v.id, mode: 'trial' }));
      assert.equal(s.race.trackId, def.id);
      for (let t = 0; t < 190 && s.status !== 'finished'; t += 0.05) s = step(s, aiInput(s, s.race.karts[0]), 0.05);
      assert.equal(s.status, 'finished', `${def.id}/${v.id}`);
      assert.equal(s.race.karts[0].lap, LAPS);
      assert.ok(s.race.result.time < 190);
    }
  });
}

test('boost pads lie on the road of the new tracks; the first three tracks keep none, so their best times still compare', () => {
  assert.deepEqual(TRACKS.map((t) => t.track.pads.length), [0, 0, 0, 2, 3, 4, 3, 3, 3]);
  for (const { track } of TRACKS) for (const pad of track.pads) {
    assert.ok(track.points.some((p) => Math.hypot(p.x - pad.x, p.z - pad.z) < track.width / 2 - 2));
    assert.ok(Number.isFinite(pad.heading));
  }
});
