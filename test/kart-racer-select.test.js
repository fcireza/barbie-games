import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BAND, CARDS, STEPS, boxesOf, hitSelect, moveCard } from '../src/game/kart-racer/select.js';
import { vehicles } from '../src/game/kart-racer/vehicles.js';
import { TRACKS } from '../src/game/kart-racer/tracks.js';
import { readMenu } from '../src/game/kart-racer/input.js';

const middle = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

test('the choices come one at a time: driver, car, track', () => {
  assert.deepEqual(STEPS, ['racer', 'vehicle', 'track']);
  assert.equal(vehicles.list().length, CARDS);
  assert.equal(TRACKS.length, CARDS);
  assert.equal(boxesOf('racer').cards, null, 'the shared picker shows the driver');
  assert.equal(boxesOf('vehicle').mode, null);
  assert.ok(boxesOf('track').mode);
});

test('every box is on the canvas, none covers another and the taps find them', () => {
  for (const step of STEPS) {
    const b = boxesOf(step);
    const all = [...b.steps.map((box, i) => ['step', i, box]), ...(b.cards ?? []).map((box, i) => ['card', i, box]), ...['back', 'next', 'mode'].filter((k) => b[k]).map((k) => [k, 0, b[k]])];
    for (const [kind, i, box] of all) {
      assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= 960 && box.y + box.h <= 510, `${step} ${kind} ${i}`);
      assert.deepEqual(hitSelect(step, middle(box)), { kind, i });
      for (const [k2, i2, o] of all) if (o !== box) assert.ok(box.x + box.w <= o.x || o.x + o.w <= box.x || box.y + box.h <= o.y || o.y + o.h <= box.y, `${step}: ${kind}${i} ${k2}${i2}`);
    }
    assert.ok(b.steps.every((box) => box.y + box.h <= BAND.top));
    assert.equal(hitSelect(step, { x: 5, y: 5 }), null);
  }
  assert.equal(hitSelect('racer', middle(boxesOf('track').next)), null, 'a hidden button answers nothing');
});

test('the arrows go through the six cards', () => {
  assert.equal(moveCard(0, 'arrowright'), 1);
  assert.equal(moveCard(0, 'arrowleft'), 5);
  assert.equal(moveCard(5, 'arrowright'), 0);
  assert.equal(moveCard(1, 'arrowdown'), 4);
  assert.equal(moveCard(4, 'arrowup'), 1);
  assert.equal(moveCard(2, 'm'), 2);
});

test('B on a gamepad goes one step back', () => {
  const pad = (i) => ({ axes: [0, 0], buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: k === i, value: k === i ? 1 : 0 })) });
  assert.equal(readMenu(pad(1)).escape, true);
  assert.equal(readMenu(pad(0)).escape, false);
});
