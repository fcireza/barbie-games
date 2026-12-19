import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reservedRight } from '../src/game/safe-area.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('desktop: 1244px frame, buttons 4rem+44px from the right edge', () => {
  // canvas 960 shown at 1244 CSS px, buttons start 64+44=108px before the right edge (+ 8px gap)
  const r = reservedRight({ canvasW: 960, clientW: 1244, canvasLeft: 0, buttonsLeft: 1244 - 108 });
  near(r, (108 + 8) * 960 / 1244);
});

test('landscape phone: canvas 690px wide', () => {
  const r = reservedRight({ canvasW: 960, clientW: 690, canvasLeft: 100, buttonsLeft: 100 + 690 - 108 });
  near(r, (108 + 8) * 960 / 690);
  assert.ok(r < 960 * 0.4);
});

test('narrow portrait phone: capped at 40% of the canvas', () => {
  const r = reservedRight({ canvasW: 960, clientW: 250, canvasLeft: 16, buttonsLeft: 16 + 250 - 108 });
  assert.equal(r, 384);
});

test('buttons absent or not over the canvas: nothing reserved', () => {
  assert.equal(reservedRight({ canvasW: 960, clientW: 800, canvasLeft: 0, buttonsLeft: undefined }), 0);
  assert.equal(reservedRight({ canvasW: 960, clientW: 800, canvasLeft: 0, buttonsLeft: 800 }), 0);
  assert.equal(reservedRight({ canvasW: 960, clientW: 800, canvasLeft: 0, buttonsLeft: 900 }), 0);
});

test('NaN or zero width input reserves nothing', () => {
  assert.equal(reservedRight({ canvasW: 960, clientW: NaN, canvasLeft: 0, buttonsLeft: 10 }), 0);
  assert.equal(reservedRight({ canvasW: 960, clientW: 0, canvasLeft: 0, buttonsLeft: 10 }), 0);
  assert.equal(reservedRight({ canvasW: 960, clientW: 800, canvasLeft: NaN, buttonsLeft: 10 }), 0);
  assert.equal(reservedRight({ canvasW: NaN, clientW: 800, canvasLeft: 0, buttonsLeft: 10 }), 0);
});
