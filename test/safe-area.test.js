import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reservedRight, reservedBottom, overlapsCanvas, measureReserveBottom } from '../src/game/safe-area.js';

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

// ---- reservedBottom: the controls strip over the bottom of the canvas ----
test('reservedBottom: a 26px strip over the bottom of a 1280x800 canvas reserves its height plus the margin', () => {
  // canvas 960x540 shown at 1066x600 CSS px, strip 26px tall flush with the canvas bottom
  const r = reservedBottom({ canvasH: 540, clientH: 600, canvasTop: 100, stripTop: 700 - 26 });
  near(r, (26 + 6) * 540 / 600);
});

test('reservedBottom: a strip below or not over the canvas reserves nothing', () => {
  assert.equal(reservedBottom({ canvasH: 540, clientH: 600, canvasTop: 100, stripTop: 700 }), 0);
  assert.equal(reservedBottom({ canvasH: 540, clientH: 600, canvasTop: 100, stripTop: 760 }), 0);
});

test('reservedBottom: NaN or zero height reserves nothing', () => {
  assert.equal(reservedBottom({ canvasH: 540, clientH: NaN, canvasTop: 0, stripTop: 10 }), 0);
  assert.equal(reservedBottom({ canvasH: 540, clientH: 0, canvasTop: 0, stripTop: 10 }), 0);
  assert.equal(reservedBottom({ canvasH: 540, clientH: 600, canvasTop: 0, stripTop: NaN }), 0);
  assert.equal(reservedBottom({ canvasH: NaN, clientH: 600, canvasTop: 0, stripTop: 10 }), 0);
});

test('reservedBottom: never more than 20% of the canvas height', () => {
  near(reservedBottom({ canvasH: 540, clientH: 600, canvasTop: 0, stripTop: 100 }), 108);
});

test('measureReserveBottom: reads .game-controls and ignores a strip outside the canvas', () => {
  const el = (r) => ({ getBoundingClientRect: () => r });
  const canvas = { height: 540, getBoundingClientRect: () => ({ ...box(0, 100, 1066, 700), width: 1066, height: 600 }) };
  const withStrip = (r) => ({ querySelector: (sel) => (sel === '.game-controls' ? el(r) : null) });
  near(measureReserveBottom(withStrip(box(0, 674, 1066, 700)), canvas), (26 + 6) * 540 / 600);
  assert.equal(measureReserveBottom(withStrip(box(0, 700, 1066, 726)), canvas), 0);
  assert.equal(measureReserveBottom({ querySelector: () => null }, canvas), 0);
});
