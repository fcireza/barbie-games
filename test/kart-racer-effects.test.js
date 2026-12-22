import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createParticles, driftSparkColor } from '../src/game/kart-racer/effects.js';

const p = (o = {}) => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, size: 1, color: 0xffffff, ...o });

test('driftSparkColor maps levels 0/1/2 to white, blue, orange', () => {
  assert.equal(driftSparkColor(0), 0xffffff);
  assert.equal(driftSparkColor(1), 0x35c2ff);
  assert.equal(driftSparkColor(2), 0xff9a1f);
  assert.equal(driftSparkColor(7), 0xffffff);
});

test('particles move with velocity and expire when life runs out', () => {
  const ps = createParticles(4);
  ps.emit(p({ vx: 2, vz: -1, life: 1 }));
  ps.update(0.5);
  assert.equal(ps.list.length, 1);
  assert.equal(ps.list[0].x, 1);
  assert.equal(ps.list[0].z, -0.5);
  assert.ok(Math.abs(ps.list[0].life - 0.5) < 1e-9);
  ps.update(0.6);
  assert.equal(ps.list.length, 0);
});

test('gravity pulls particles down when given', () => {
  const ps = createParticles(2);
  ps.emit(p({ vy: 0, life: 5 }));
  ps.update(1, 10);
  assert.equal(ps.list[0].y < 0, true);
});

test('when full, emit recycles the oldest particle', () => {
  const ps = createParticles(2);
  ps.emit(p({ x: 1 }));
  ps.update(0.1);
  ps.emit(p({ x: 2 }));
  ps.emit(p({ x: 3 }));
  assert.equal(ps.list.length, 2);
  assert.deepEqual(ps.list.map((q) => q.x).sort(), [2, 3]);
});
