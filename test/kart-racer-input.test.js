import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readGamepad, mergeInputs, touchLayout, touchAction, edgePressed, readMenu } from '../src/game/kart-racer/input.js';
import { es, en } from '../src/game/kart-racer/strings.js';

const pad = ({ axes = [0, 0], down = [], values = {} } = {}) => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: values[i] ?? (down.includes(i) ? 1 : 0) })),
});
const IDLE = { steer: 0, throttle: 0, brake: false, drift: false, item: false, pause: false, confirm: false };

test('no gamepad reads as all zeros', () => {
  assert.deepEqual(readGamepad(null), IDLE);
  assert.deepEqual(readGamepad(undefined), IDLE);
  assert.deepEqual(readGamepad(pad()), IDLE);
});

test('stick: deadzone, smooth rescale, full deflection', () => {
  assert.equal(readGamepad(pad({ axes: [0.1, 0] })).steer, 0);
  assert.equal(readGamepad(pad({ axes: [-0.15, 0] })).steer, 0);
  assert.equal(readGamepad(pad({ axes: [1, 0] })).steer, 1);
  assert.equal(readGamepad(pad({ axes: [-1, 0] })).steer, -1);
  const mid = readGamepad(pad({ axes: [0.575, 0] })).steer;
  assert.ok(Math.abs(mid - 0.5) < 1e-9);
  assert.ok(readGamepad(pad({ axes: [0.2, 0] })).steer > 0);
  assert.ok(readGamepad(pad({ axes: [0.2, 0] })).steer < 0.1);
});

test('radial deadzone: a diagonal push inside the circle is ignored', () => {
  assert.equal(readGamepad(pad({ axes: [0.1, 0.1] })).steer, 0);
});

test('d-pad steers fully', () => {
  assert.equal(readGamepad(pad({ down: [14] })).steer, -1);
  assert.equal(readGamepad(pad({ down: [15] })).steer, 1);
  assert.equal(readGamepad(pad({ down: [14, 15] })).steer, 0);
});

test('buttons map to actions', () => {
  const a = readGamepad(pad({ down: [0] }));
  assert.equal(a.throttle, 1);
  assert.equal(a.confirm, true);
  assert.equal(readGamepad(pad({ down: [1] })).brake, true);
  assert.equal(readGamepad(pad({ down: [2] })).item, true);
  assert.equal(readGamepad(pad({ down: [5] })).drift, true);
  assert.equal(readGamepad(pad({ down: [7] })).throttle, 1);
  assert.equal(readGamepad(pad({ down: [7] })).drift, false, 'accelerating with RT does not drift');
  assert.equal(readGamepad(pad({ down: [9] })).pause, true);
  assert.equal(readGamepad(pad({ down: [1] })).throttle, 0);
});

test('right trigger accelerates above 0.2 only', () => {
  assert.equal(readGamepad(pad({ values: { 7: 0.2 } })).throttle, 0);
  assert.equal(readGamepad(pad({ values: { 7: 0.5 } })).throttle, 1);
});

test('a pad with few buttons does not throw', () => {
  assert.deepEqual(readGamepad({ axes: [], buttons: [] }), IDLE);
});

test('mergeInputs: larger steer magnitude, booleans OR, throttle max', () => {
  const a = { ...IDLE, steer: 0.3, throttle: 1, item: true };
  const b = { ...IDLE, steer: -0.8, throttle: 0, drift: true, brake: true };
  assert.deepEqual(mergeInputs(a, b), { steer: -0.8, throttle: 1, brake: true, drift: true, item: true, pause: false, confirm: false });
  assert.equal(mergeInputs({ ...IDLE, steer: 1 }, IDLE).steer, 1);
  assert.equal(mergeInputs(IDLE, IDLE).steer, 0);
  assert.equal(mergeInputs({ steer: 1 }, { steer: 0.5 }).steer, 1);
});

test('edgePressed reports only false -> true', () => {
  const none = { item: false, pause: false, confirm: false };
  assert.deepEqual(edgePressed(none, { item: true, pause: false, confirm: true }), { item: true, pause: false, confirm: true });
  assert.deepEqual(edgePressed({ item: true, pause: true, confirm: true }, { item: true, pause: true, confirm: true }), none);
  assert.deepEqual(edgePressed({ item: true, pause: false, confirm: false }, none), none);
  assert.deepEqual(edgePressed(undefined, { item: true }), { item: true, pause: false, confirm: false });
});

const boxes = () => Object.entries(touchLayout());
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('touch layout: sizes, bounds, top-right reserve, no overlaps', () => {
  const l = touchLayout();
  assert.deepEqual([l.item.w, l.item.h, l.drift.w, l.drift.h, l.brake.w, l.brake.h], [80, 80, 80, 80, 64, 64]);
  assert.equal(l.left.w, 960 * 0.35);
  assert.equal(l.right.w, 960 * 0.35);
  const reserve = { x: 830, y: 0, w: 130, h: 70 };
  for (const [name, b] of boxes()) {
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 960 && b.y + b.h <= 540, `${name} inside canvas`);
    assert.ok(!overlap(b, reserve), `${name} clear of top-right`);
  }
  const all = boxes();
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(!overlap(all[i][1], all[j][1]), `${all[i][0]} / ${all[j][0]}`);
  assert.ok(l.item.x < l.brake.x && l.brake.x < l.drift.x);
});

test('touchAction finds the box under a point', () => {
  const l = touchLayout();
  const mid = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  for (const name of ['item', 'drift', 'brake', 'left', 'right']) assert.equal(touchAction(mid(l[name]), l), name);
  assert.equal(touchAction({ x: 480, y: 100 }, l), null);
  assert.equal(touchAction({ x: 900, y: 20 }, l), null);
});

test('strings: touch labels exist in es and en with the same keys', () => {
  for (const s of [es.game, en.game]) for (const k of ['touchDrift', 'touchBrake', 'useItem']) assert.equal(typeof s[k], 'string', k);
});

test('on the select screen the pad and the stick move, Y is the track and X the mode', () => {
  const on = (p) => Object.entries(readMenu(p)).filter(([, v]) => v).map(([k]) => k);
  assert.deepEqual(on(null), []);
  assert.deepEqual(on(pad({ axes: [0.3, -0.3] })), []);
  assert.deepEqual(on(pad({ down: [14] })), ['arrowleft']);
  assert.deepEqual(on(pad({ axes: [0.9, 0] })), ['arrowright']);
  assert.deepEqual(on(pad({ down: [12] })), ['arrowup']);
  assert.deepEqual(on(pad({ axes: [0, 0.9] })), ['arrowdown']);
  assert.deepEqual(on(pad({ down: [3, 2] })), ['t', 'm']);
});
