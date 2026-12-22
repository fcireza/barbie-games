import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVehicleFactory, vehicleBuilder, vehicles } from '../src/game/kart-racer/vehicles.js';
import { createRacerFactory, racerBuilder, racers } from '../src/game/kart-racer/racers.js';

test('the vehicle factory ships three vehicle types with distinct stats', () => {
  assert.deepEqual(vehicles.list().map((v) => v.id), ['kart', 'bike', 'float']);
  const tops = new Set(vehicles.list().map((v) => v.stats.topSpeed));
  assert.equal(tops.size, 3);
});

test('vehicles.create returns a fresh instance of the type, never a shared object', () => {
  const a = vehicles.create('kart');
  const b = vehicles.create('kart');
  assert.notEqual(a, b);
  assert.equal(a.type, 'kart');
  assert.deepEqual(a.stats, vehicles.get('kart').stats);
  a.stats.topSpeed = 1;
  assert.notEqual(b.stats.topSpeed, 1);
});

test('the vehicle factory rejects unknown ids, duplicates and objects not made by the builder', () => {
  const f = createVehicleFactory();
  assert.throws(() => f.get('nope'), /unknown vehicle "nope"/);
  assert.throws(() => f.register({ id: 'x' }), /vehicleBuilder/);
  const v = vehicleBuilder('trike').name({ es: 'Triciclo', en: 'Trike' }).stats({ topSpeed: 20, accel: 10, grip: 5, weight: 1 }).model({ body: 0xff00ff, shape: 'box' }).build();
  f.register(v);
  assert.throws(() => f.register(v), /duplicate vehicle "trike"/);
});

test('the vehicle builder validates its stats', () => {
  const base = () => vehicleBuilder('v').name({ es: 'a', en: 'a' }).model({ body: 1, shape: 'box' });
  assert.throws(() => base().stats({ topSpeed: 0, accel: 1, grip: 1, weight: 1 }).build(), /topSpeed/);
  assert.throws(() => base().build(), /stats/);
});

test('there are exactly two racers, Lumi and Tao', () => {
  assert.deepEqual(racers.list().map((r) => r.id), ['lumi', 'tao']);
  assert.equal(racers.get('lumi').name.en, 'Lumi');
  assert.equal(racers.get('tao').name.es, 'Tao');
});

test('the racer factory builds a racer driving a chosen vehicle', () => {
  const r = racers.create('tao', 'bike');
  assert.equal(r.id, 'tao');
  assert.equal(r.vehicle.type, 'bike');
  assert.equal(racers.create('lumi').vehicle.type, racers.get('lumi').defaultVehicle);
  assert.throws(() => racers.create('tao', 'tank'), /unknown vehicle "tank"/);
});

test('the racer factory rejects unknown, duplicate and hand-made racers, and caps nothing it was not given', () => {
  const f = createRacerFactory({ vehicles });
  assert.throws(() => f.create('lumi'), /unknown racer "lumi"/);
  assert.throws(() => f.register({ id: 'x' }), /racerBuilder/);
  const r = racerBuilder('bob').name({ es: 'Bob', en: 'Bob' }).palette({ main: 0x111111, accent: 0x222222, hair: 0x333333 }).defaultVehicle('kart').build();
  f.register(r);
  assert.throws(() => f.register(r), /duplicate racer "bob"/);
  assert.throws(() => racerBuilder('z').build(), /name/);
});
