import { test } from 'node:test';
import assert from 'node:assert/strict';
import { driverKey, driverCanvas } from '../src/game/kart-racer/drivers.js';
import { defaultLook } from '../src/game/look.js';

test('driverKey is stable for equal looks and changes with the pet or any look field', () => {
  const look = defaultLook('barbie');
  assert.equal(driverKey('barbie', look), driverKey('barbie', { ...look }));
  assert.equal(driverKey('barbie', { collar: look.collar, bow: look.bow, wings: look.wings, accessory: look.accessory }), driverKey('barbie', look)); // field order does not matter
  assert.notEqual(driverKey('barbie', look), driverKey('lula', look));
  for (const field of Object.keys(look)) assert.notEqual(driverKey('barbie', { ...look, [field]: `${look[field]}-x` }), driverKey('barbie', look), field);
  assert.equal(driverKey('milo', undefined), driverKey('milo', {}));
});

// A recording 2D context: enough to see that the pet is drawn by the shared renderer into a square, transparent canvas.
test('driverCanvas makes a square canvas and draws the pet on it without painting a background', () => {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : (...a) => { calls.push([k, ...a]); return { addColorStop() {} }; }),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const canvas = { width: 0, height: 0, getContext: () => ctx };
  const doc = { createElement: (tag) => { assert.equal(tag, 'canvas'); return canvas; } };
  const out = driverCanvas(doc, 'lula', defaultLook('lula'), 128);
  assert.equal(out, canvas);
  assert.deepEqual([out.width, out.height], [128, 128]);
  assert.ok(calls.length > 10, 'the character renderer drew something');
  assert.ok(!calls.some(([k, x, y, w, h]) => k === 'fillRect' && x === 0 && y === 0 && w >= 128 && h >= 128), 'no full-canvas background');
});
