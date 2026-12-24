import { test } from 'node:test';
import assert from 'node:assert/strict';
import { driverAtlas, driverKey, viewOf, VIEWS } from '../src/game/kart-racer/drivers.js';
import { defaultLook } from '../src/game/look.js';
import { DRIVE, DRIVERS } from '../src/game/pets/drive-art.js';
import { LOOK_OPTIONS } from '../src/game/look.js';

test('driverKey is stable for equal looks and changes with the pet or any look field', () => {
  const look = defaultLook('barbie');
  assert.equal(driverKey('barbie', look), driverKey('barbie', { ...look }));
  assert.equal(driverKey('barbie', { collar: look.collar, bow: look.bow, wings: look.wings, accessory: look.accessory }), driverKey('barbie', look)); // field order does not matter
  assert.notEqual(driverKey('barbie', look), driverKey('lula', look));
  for (const field of Object.keys(look)) assert.notEqual(driverKey('barbie', { ...look, [field]: `${look[field]}-x` }), driverKey('barbie', look), field);
  assert.equal(driverKey('milo', undefined), driverKey('milo', {}));
});

// A recording 2D context: enough to see what is drawn.
function recorder() {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (t, k) => (k in t ? t[k] : (...a) => { calls.push([k, ...a]); return { addColorStop() {} }; }),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  return { calls, doc: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } };
}

test('without a picture the atlas is one square with the drawn pet and no background', () => {
  const { calls, doc } = recorder();
  const { canvas, cols, rows } = driverAtlas(doc, 'lula', defaultLook('lula'), 128);
  assert.deepEqual([canvas.width, canvas.height, cols, rows], [128, 128, 1, 1]);
  assert.ok(calls.length > 10, 'the character renderer drew something');
  assert.ok(!calls.some(([k, x, y, w, h]) => k === 'fillRect' && x === 0 && y === 0 && w >= 128 && h >= 128), 'no full-canvas background');
});

test('with its picture every view is in the atlas once, and there is a bow for every colour of the wardrobe', () => {
  const picture = {};
  const { calls, doc } = recorder();
  const { canvas, cols, rows } = driverAtlas(doc, 'barbie', defaultLook('barbie'), 100, { barbie: picture });
  assert.deepEqual([canvas.width, canvas.height, cols * rows], [600, 400, VIEWS]);
  const views = calls.filter(([k, p, , sy]) => k === 'drawImage' && p === picture && sy < 4 * DRIVE.side);
  assert.equal(new Set(views.map(([, , sx, sy]) => `${sx},${sy}`)).size, VIEWS);
  assert.deepEqual([...DRIVE.bows].sort(), [...LOOK_OPTIONS.bow].sort());
  for (const id of ['barbie', 'lula', 'milo', 'michi', 'chapo', 'coco']) assert.equal(DRIVERS[id].views.length, VIEWS, id);
});

test('the chase camera sees the back, one ahead sees the face, and a pet that looks at the player shows the face from anywhere', () => {
  const kart = { x: 10, z: 5, heading: 0.7 };
  const at = (turn, d = 10) => ({ x: kart.x + Math.sin(kart.heading + turn) * d, z: kart.z + Math.cos(kart.heading + turn) * d });
  assert.equal(viewOf(kart, at(Math.PI)), VIEWS / 2);
  assert.equal(viewOf(kart, at(0)), 0);
  assert.equal(viewOf(kart, at(Math.PI / 2)), VIEWS / 4);
  assert.equal(viewOf(kart, at(-Math.PI / 2)), (3 * VIEWS) / 4);
  for (const turn of [0, 1, 2, 3, -2]) assert.equal(viewOf(kart, at(turn), 1), 0);
});
