import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reservedRight, overlapsCanvas } from '../src/game/safe-area.js';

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

const box = (left, top, right, bottom) => ({ left, top, right, bottom });
const canvasRect = box(100, 200, 900, 650);

test('overlapsCanvas: a button floating over the canvas corner overlaps', () => {
  assert.equal(overlapsCanvas(box(800, 208, 844, 252), canvasRect), true);
});

test('overlapsCanvas: a button in a bar above the canvas does not overlap', () => {
  assert.equal(overlapsCanvas(box(800, 150, 844, 194), canvasRect), false);
  assert.equal(overlapsCanvas(box(800, 156, 844, 200), canvasRect), false); // touching edges is not overlap
});

test('overlapsCanvas: a button below or beside the canvas does not overlap', () => {
  assert.equal(overlapsCanvas(box(800, 650, 844, 694), canvasRect), false);
  assert.equal(overlapsCanvas(box(900, 300, 944, 344), canvasRect), false);
  assert.equal(overlapsCanvas(box(40, 300, 100, 344), canvasRect), false);
});

test('overlapsCanvas: missing or non-finite rects do not overlap', () => {
  assert.equal(overlapsCanvas(null, canvasRect), false);
  assert.equal(overlapsCanvas(box(NaN, 0, 10, 10), canvasRect), false);
});
