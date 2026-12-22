// The frame loop every original game shares: requestAnimationFrame, clamped dt, a sharp canvas, the strips the page
// controls cover, and sleeping while nothing moves. A game brings `update` and `render`; its rules stay in logic.js.
// No DOM at import time; every browser API can be injected, so the loop runs in Node tests.
import { fitCanvas } from './art.js';
import { PAUSE_REQUEST } from './pause.js';
import { measureReserve, measureReserveBottom } from './safe-area.js';

// Anything the player does wakes a sleeping loop, so a game never has to remember to ask for a frame.
const WAKE_EVENTS = ['keydown', 'keyup', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'resize', 'gamepadconnected'];
const FULLSCREEN_EVENTS = ['fullscreenchange', 'webkitfullscreenchange'];
const SETTLE_FRAMES = 2; // frames still drawn after going idle or waking up, so the last state always reaches the screen

// options:
//   canvas, ctx     the game canvas and its 2D context
//   container       the .game-frame element (page buttons, controls strip, pause requests)
//   update(dt, now, view)  optional; dt in seconds, now in milliseconds
//   render(now, view)      draws one frame; ctx is already in logical units
//   idle()          true when the picture is still (usually: paused). The loop then sleeps until input or wake().
//   idleInterval    milliseconds between frames while idle, for games whose clock runs during pause; 0 sleeps fully
//   maxDt           longest step in seconds
//   fit(canvas, ctx, dpr)  sizes the backing store and returns the scale
// `view` is { scale, clientWidth, reserveRight, reserveBottom }: read it instead of measuring the page in the loop.
export function createGameRuntime({
  canvas, ctx, container, update, render, idle = () => false, idleInterval = 0, maxDt = 0.05, fit = fitCanvas,
  win = globalThis.window, doc = canvas.ownerDocument ?? globalThis.document,
}) {
  const view = { scale: 1, clientWidth: 0, reserveRight: 0, reserveBottom: 0 };
  let dirty = true;
  let dpr = 0;
  let running = false;
  let handle = null;
  let timer = null;
  let last = null; // null: the next frame starts the clock again, so sleeping never becomes a long step
  let settle = SETTLE_FRAMES;

  // Layout is read only after something could have changed it. Without ResizeObserver, every frame measures.
  const measure = () => {
    const nextDpr = win.devicePixelRatio || 1;
    if (!dirty && observer && nextDpr === dpr) {
      ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
      return;
    }
    dirty = false;
    dpr = nextDpr;
    view.scale = fit(canvas, ctx, dpr);
    view.clientWidth = canvas.clientWidth;
    view.reserveRight = measureReserve(container, canvas);
    view.reserveBottom = measureReserveBottom(container, canvas);
  };

  const cancel = () => {
    if (handle !== null) win.cancelAnimationFrame(handle);
    if (timer !== null) win.clearTimeout(timer);
    handle = timer = null;
  };

  const schedule = () => {
    if (running && handle === null) handle = win.requestAnimationFrame(frame);
  };

  function frame(now) {
    handle = null;
    const dt = last === null ? 0 : Math.min(maxDt, Math.max(0, (now - last) / 1000));
    last = now;
    measure();
    update?.(dt, now, view);
    render(now, view);
    if (!running || handle !== null) return;
    if (!idle()) settle = SETTLE_FRAMES;
    else if (settle > 0) settle -= 1;
    else {
      last = null;
      if (idleInterval > 0) timer = win.setTimeout(() => { timer = null; schedule(); }, idleInterval);
      return;
    }
    schedule();
  }

  const wake = () => {
    settle = SETTLE_FRAMES;
    if (timer !== null) win.clearTimeout(timer);
    timer = null;
    schedule();
  };
  const invalidate = () => {
    dirty = true;
    wake();
  };

  const observer = typeof win.ResizeObserver === 'function' ? new win.ResizeObserver(invalidate) : null;
  const motion = win.matchMedia?.('(prefers-reduced-motion: reduce)');

  return {
    view,
    wake,
    invalidate,
    start() {
      if (running) return;
      running = true;
      // Showing, hiding or resizing a page control moves the free area even when the canvas keeps its size.
      for (const el of [container, canvas, ...['.pause-toggle', '.fs-toggle', '.game-controls'].map((s) => container.querySelector(s))]) if (el) observer?.observe(el);
      for (const type of WAKE_EVENTS) win.addEventListener(type, type === 'resize' ? invalidate : wake, { capture: true, passive: true });
      for (const type of FULLSCREEN_EVENTS) doc.addEventListener(type, invalidate);
      doc.addEventListener('visibilitychange', wake);
      container.addEventListener(PAUSE_REQUEST, wake);
      motion?.addEventListener?.('change', wake);
      schedule();
    },
    stop() {
      running = false;
      cancel();
      last = null;
      observer?.disconnect();
      for (const type of WAKE_EVENTS) win.removeEventListener(type, type === 'resize' ? invalidate : wake, { capture: true });
      for (const type of FULLSCREEN_EVENTS) doc.removeEventListener(type, invalidate);
      doc.removeEventListener('visibilitychange', wake);
      container.removeEventListener(PAUSE_REQUEST, wake);
      motion?.removeEventListener?.('change', wake);
    },
  };
}
