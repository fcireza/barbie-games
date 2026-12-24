import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backingScale, fitCanvas, createBaker, wrapHue, pseudo, drawTitle, drawHint, readable } from '../src/game/art.js';
import { measureReserve, measureReserveBottom } from '../src/game/safe-area.js';
import { characters } from '../src/game/characters/index.js';

const fakeCanvas = (clientW, left = 0) => {
  const ctx = { calls: [], setTransform(...a) { this.calls.push(a); } };
  return { width: 960, height: 540, clientWidth: clientW, ctx, getContext: () => ctx, getBoundingClientRect: () => ({ left, top: 0, right: left + clientW, bottom: (clientW * 540) / 960, width: clientW, height: (clientW * 540) / 960 }) };
};

test('backingScale: follows CSS width and pixel ratio in quarter steps, between 1 and 2', () => {
  assert.equal(backingScale(960, 1), 1);
  assert.equal(backingScale(1066, 1), 1.25, 'rounds up so the canvas is never upscaled');
  assert.equal(backingScale(1066, 2), 2, 'capped');
  assert.equal(backingScale(358, 3), 1.25);
  assert.equal(backingScale(300, 1), 1, 'never below the logical size');
  for (const bad of [0, NaN, undefined, Infinity]) assert.equal(backingScale(bad, 2), 1);
});

test('fitCanvas: resizes only on change, sets the transform every time and records the logical size', () => {
  const canvas = fakeCanvas(960);
  assert.equal(fitCanvas(canvas, canvas.ctx, 2), 2);
  assert.deepEqual([canvas.width, canvas.height, canvas.logicalWidth, canvas.logicalHeight], [1920, 1080, 960, 540]);
  let writes = 0;
  let w = canvas.width;
  Object.defineProperty(canvas, 'width', { get: () => w, set: (v) => { w = v; writes += 1; } });
  fitCanvas(canvas, canvas.ctx, 2);
  assert.equal(writes, 0, 'writing width clears the canvas, so an unchanged size is not written');
  assert.deepEqual(canvas.ctx.calls, [[2, 0, 0, 2, 0, 0], [2, 0, 0, 2, 0, 0]]);
});

test('safe areas stay in logical units on a sharp canvas', () => {
  const button = { getBoundingClientRect: () => ({ left: 860, top: 10, right: 900, bottom: 50 }) };
  const strip = { getBoundingClientRect: () => ({ left: 0, top: 510, right: 960, bottom: 540 }) };
  const container = { querySelector: (s) => (s === '.game-controls' ? strip : button) };
  const plain = fakeCanvas(960);
  const sharp = fakeCanvas(960);
  fitCanvas(sharp, sharp.ctx, 2);
  assert.equal(measureReserve(container, sharp), measureReserve(container, plain));
  assert.equal(measureReserveBottom(container, sharp), measureReserveBottom(container, plain));
});

test('createBaker: paints a key once per scale, bakes at the current scale and draws in logical units', () => {
  const made = [];
  const makeCanvas = () => { const c = { width: 0, height: 0, getContext: () => ({ scale() {}, translate() {} }) }; made.push(c); return c; };
  const baker = createBaker({ makeCanvas });
  const draws = [];
  const ctx = { drawImage: (...a) => draws.push(a.slice(1)) };
  let paints = 0;
  const paint = () => { paints += 1; };
  baker.setScale(2);
  baker.draw(ctx, 'card', 10, 20, 100, 50, paint, 5);
  baker.draw(ctx, 'card', 10, 20, 100, 50, paint, 5);
  assert.equal(paints, 1);
  assert.deepEqual([made[0].width, made[0].height], [220, 120]);
  assert.deepEqual(draws[1], [5, 15, 110, 60]);
  baker.setScale(2);
  baker.draw(ctx, 'card', 10, 20, 100, 50, paint, 5);
  assert.equal(paints, 1, 'the same scale keeps the cache');
  baker.setScale(1);
  baker.draw(ctx, 'card', 10, 20, 100, 50, paint, 5);
  assert.equal(paints, 2, 'a new scale bakes again');
});

test('createBaker: without a DOM it paints straight into the context', () => {
  const baker = createBaker({ makeCanvas: null });
  const log = [];
  const ctx = { save: () => log.push('save'), translate: (x, y) => log.push([x, y]), restore: () => log.push('restore') };
  baker.draw(ctx, 'k', 3, 4, 10, 10, () => log.push('paint'));
  assert.deepEqual(log, ['save', [3, 4], 'paint', 'restore']);
});

test('small text grows where the canvas is small, by a third at most, and its pill with it', () => {
  const at = (clientWidth) => { fitCanvas({ clientWidth, width: 0, height: 0 }, { setTransform() {} }, 1); return [13, 14, 18, 30].map((n) => Math.round(readable(n) * 10) / 10); };
  assert.deepEqual(at(960), [13, 14, 18, 30], 'full size: as asked');
  assert.deepEqual(at(693), [15.2, 15.2, 18, 30], '11 px on a phone on its side');
  assert.deepEqual(at(358), [17.6, 18.9, 24.3, 30], 'at most a third more');
  const fonts = [];
  const ctx = { measureText: () => ({ width: 100 }), beginPath() {}, moveTo() {}, arcTo() {}, closePath() {}, fill() {}, fillText() {}, set font(v) { fonts.push(Number(v.match(/([\d.]+)px/)[1])); } };
  drawHint(ctx, 'x', 0, 0, { size: 14 });
  assert.equal(new Set(fonts).size, 1, 'measured and drawn at the same size');
  at(960);
});

test('pseudo and wrapHue are deterministic and in range', () => {
  assert.equal(pseudo(7), pseudo(7));
  for (let i = 0; i < 200; i += 1) assert.ok(pseudo(i) >= 0 && pseudo(i) < 1);
  assert.equal(wrapHue(-30), 330);
});

test('drawTitle: fits the given width by shrinking the letters', () => {
  const fonts = [];
  const ctx = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 500 }) : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: (_, k, v) => { if (k === 'font') fonts.push(v); return true; } });
  drawTitle(ctx, 'Title', 100, 50, 40, { maxWidth: 250 });
  assert.match(fonts.at(-1), /\b20px\b/);
});
