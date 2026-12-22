import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGameRuntime } from '../src/game/runtime.js';
import { PAUSE_REQUEST } from '../src/game/pause.js';

// A fake page: frames and timers run only when the test says so, and layout reads are counted.
function setup(options = {}, { observer = true } = {}) {
  const page = { frames: [], timers: [], reads: 0, steps: [], renders: 0, paused: false, resized: null, now: 1000 };
  const win = Object.assign(new EventTarget(), {
    devicePixelRatio: 1,
    requestAnimationFrame: (fn) => page.frames.push(fn),
    cancelAnimationFrame: () => { page.frames = []; },
    setTimeout: (fn, ms) => { page.timers.push({ fn, ms }); return page.timers.length; },
    clearTimeout: () => { page.timers = []; },
  });
  if (observer) win.ResizeObserver = class { constructor(fn) { page.resized = fn; } observe() {} disconnect() { page.resized = null; } };
  const canvas = {
    width: 0,
    height: 0,
    get clientWidth() { page.reads += 1; return 960; },
    getBoundingClientRect: () => { page.reads += 1; return { left: 0, top: 0, right: 960, bottom: 540, width: 960, height: 540 }; },
  };
  const container = Object.assign(new EventTarget(), { querySelector: () => null });
  const ctx = { transforms: [], setTransform(...m) { this.transforms.push(m); } };
  const runtime = createGameRuntime({
    canvas, ctx, container, win, doc: new EventTarget(),
    update: (dt) => page.steps.push(dt),
    render: () => { page.renders += 1; },
    idle: () => page.paused,
    ...options,
  });
  const run = (n = 1, ms = 16) => {
    for (let i = 0; i < n; i++) { page.now += ms; for (const fn of page.frames.splice(0)) fn(page.now); }
  };
  return { page, win, container, ctx, runtime, run };
}

test('the loop clamps dt and starts its clock at the first frame', () => {
  const { page, runtime, run } = setup({ maxDt: 0.05 });
  runtime.start();
  run(2);
  run(1, 5000);
  assert.deepEqual(page.steps, [0, 0.016, 0.05]);
});

test('layout is measured once, then again only after a resize or a pixel ratio change', () => {
  const { page, win, ctx, runtime, run } = setup();
  runtime.start();
  run();
  const first = page.reads;
  assert.ok(first > 0);
  run(20);
  assert.equal(page.reads, first);
  assert.equal(ctx.transforms.length, 21, 'every frame starts in logical units');
  page.resized();
  run();
  assert.equal(page.reads, first * 2);
  win.devicePixelRatio = 2;
  run();
  assert.equal(page.reads, first * 3);
  assert.equal(runtime.view.scale, 2);
});

test('without ResizeObserver every frame measures', () => {
  const { page, runtime, run } = setup({}, { observer: false });
  runtime.start();
  run();
  const first = page.reads;
  run();
  assert.equal(page.reads, first * 2);
});

test('an idle game draws its last state, sleeps, and wakes without a long step', () => {
  const { page, win, runtime, run } = setup();
  runtime.start();
  run(3);
  page.paused = true;
  run(10);
  const asleep = page.renders;
  assert.ok(asleep > 3 && asleep < 8, `drew ${asleep} frames`);
  assert.equal(page.frames.length, 0);
  page.paused = false;
  win.dispatchEvent(new Event('keydown'));
  run(2, 9000);
  assert.equal(page.renders, asleep + 2);
  assert.equal(page.steps[asleep], 0);
});

test('a pause request, wake() and a resize each wake a sleeping loop', () => {
  const { page, container, runtime, run } = setup();
  runtime.start();
  page.paused = true;
  for (const poke of [() => container.dispatchEvent(new Event(PAUSE_REQUEST)), () => runtime.wake(), () => page.resized()]) {
    run(10);
    assert.equal(page.frames.length, 0);
    const before = page.renders;
    poke();
    poke();
    assert.equal(page.frames.length, 1, 'one frame however many wake-ups');
    run();
    assert.equal(page.renders, before + 1);
  }
});

test('idleInterval keeps a slow clock while idle', () => {
  const { page, runtime, run } = setup({ idleInterval: 1000 });
  runtime.start();
  page.paused = true;
  run(10);
  assert.equal(page.timers.at(-1).ms, 1000);
  const before = page.renders;
  page.timers.pop().fn();
  run();
  assert.equal(page.renders, before + 1);
});

test('stop ends the loop and ignores later input', () => {
  const { page, win, runtime, run } = setup();
  runtime.start();
  run();
  runtime.stop();
  win.dispatchEvent(new Event('keydown'));
  run(3);
  assert.equal(page.renders, 1);
});
