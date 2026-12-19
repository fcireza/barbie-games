import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easeOutCubic, easeOutBack, easeInOutQuad, addTrauma, decayTrauma, shakeOffset, createHitStop, reducedMotion } from '../src/game/feel.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

test('easings start at 0, end at 1 and clamp their input', () => {
  for (const f of [easeOutCubic, easeOutBack, easeInOutQuad]) {
    near(f(0), 0);
    near(f(1), 1);
    near(f(-3), 0);
    near(f(7), 1);
  }
});

test('easeOutCubic settles fast, easeInOutQuad is symmetric, easeOutBack overshoots 1 and returns', () => {
  near(easeOutCubic(0.5), 0.875);
  near(easeInOutQuad(0.5), 0.5);
  near(easeInOutQuad(0.25) + easeInOutQuad(0.75), 1);
  assert.ok(easeOutBack(0.7) > 1);
  assert.ok(easeOutBack(0.99) < easeOutBack(0.7));
});

test('addTrauma adds up to 1 and ignores negative amounts', () => {
  near(addTrauma(0.2, 0.3), 0.5);
  assert.equal(addTrauma(0.8, 0.5), 1);
  assert.equal(addTrauma(0.4, -1), 0.4);
});

test('decayTrauma drops linearly with time and never goes below 0; trauma 1 is gone after 1 / rate seconds', () => {
  near(decayTrauma(1, 0.25, 1.2), 0.7);
  assert.equal(decayTrauma(0.1, 5, 1.2), 0);
  let t = 1;
  for (let i = 0; i < 60; i++) t = decayTrauma(t, 1 / 60, 1.2);
  assert.ok(t < 0.2);
  for (let i = 0; i < 12; i++) t = decayTrauma(t, 1 / 60, 1.2);
  assert.equal(t, 0);
});

test('shakeOffset is 0 without trauma, deterministic in time, bounded by maxPx and grows with trauma', () => {
  assert.deepEqual(shakeOffset(0, 1.234, 12), { x: 0, y: 0 });
  assert.deepEqual(shakeOffset(0.6, 1.234, 12), shakeOffset(0.6, 1.234, 12));
  let peakLow = 0;
  let peakHigh = 0;
  for (let i = 0; i < 200; i++) {
    const lo = shakeOffset(0.3, i / 30, 12);
    const hi = shakeOffset(1, i / 30, 12);
    assert.ok(Math.abs(hi.x) <= 12 && Math.abs(hi.y) <= 12);
    peakLow = Math.max(peakLow, Math.abs(lo.x), Math.abs(lo.y));
    peakHigh = Math.max(peakHigh, Math.abs(hi.x), Math.abs(hi.y));
  }
  assert.ok(peakHigh > peakLow && peakLow > 0);
  assert.notDeepEqual(shakeOffset(1, 0.1, 12), shakeOffset(1, 0.2, 12));
});

test('hit-stop freezes the scaled dt for the trigger time, then gives time back and goes idle', () => {
  const stop = createHitStop();
  assert.equal(stop.active(), false);
  assert.equal(stop.update(0.016), 0.016);
  stop.trigger(50);
  assert.equal(stop.active(), true);
  assert.equal(stop.update(0.02), 0);
  assert.equal(stop.update(0.02), 0);
  near(stop.update(0.02), 0.01); // 10 ms were left, so the rest of this frame runs
  assert.equal(stop.active(), false);
  assert.equal(stop.update(0.016), 0.016);
});

test('two hits 30 ms apart keep the longer stop and never add up; bad values change nothing', () => {
  const stop = createHitStop();
  stop.trigger(60);
  stop.update(0.03);
  stop.trigger(40); // 30 ms left < 40 ms: the longer one wins, 40 ms in total
  stop.trigger(10); // shorter than what is left: ignored
  near(stop.update(0.03), 0);
  assert.equal(stop.active(), true);
  near(stop.update(0.02), 0.01); // 10 ms were left
  assert.equal(stop.active(), false);
  stop.trigger(-5);
  stop.trigger(NaN);
  assert.equal(stop.active(), false);
});

test('reducedMotion reads matchMedia and is false when it is unavailable', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  try {
    delete globalThis.matchMedia;
    assert.equal(reducedMotion(), false);
    const seen = [];
    globalThis.matchMedia = (q) => { seen.push(q); return { matches: true }; };
    assert.equal(reducedMotion(), true);
    assert.deepEqual(seen, ['(prefers-reduced-motion: reduce)']);
    globalThis.matchMedia = () => ({ matches: false });
    assert.equal(reducedMotion(), false);
    globalThis.matchMedia = () => { throw new Error('boom'); };
    assert.equal(reducedMotion(), false);
  } finally {
    if (had) Object.defineProperty(globalThis, 'matchMedia', had);
    else delete globalThis.matchMedia;
  }
});
