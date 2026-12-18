import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAUSE_REQUEST, PAUSE_STATE, bindPause, drawPauseOverlay, nextPauseAction } from '../src/game/pause.js';

test('the event names are the documented protocol', () => {
  assert.equal(PAUSE_REQUEST, 'game:pause-request');
  assert.equal(PAUSE_STATE, 'game:pause-state');
});

test('nextPauseAction: toggle flips, pause/resume act only when they change something', () => {
  assert.equal(nextPauseAction('toggle', false), 'pause');
  assert.equal(nextPauseAction('toggle', true), 'resume');
  assert.equal(nextPauseAction('pause', false), 'pause');
  assert.equal(nextPauseAction('pause', true), null);
  assert.equal(nextPauseAction('resume', true), 'resume');
  assert.equal(nextPauseAction('resume', false), null);
  assert.equal(nextPauseAction('other', false), null);
  assert.equal(nextPauseAction(undefined, true), null);
});

const target = () => {
  const listeners = new Map();
  return {
    listeners,
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn)),
    dispatchEvent(event) {
      (this.sent ??= []).push(event);
      for (const fn of listeners.get(event.type) ?? []) fn(event);
      return true;
    },
    count: (type) => (listeners.get(type) ?? []).length,
  };
};
const setup = (options = {}) => {
  const container = target();
  const doc = Object.assign(target(), { visibilityState: 'visible' });
  const state = { paused: false, calls: [] };
  const api = bindPause({
    container,
    doc,
    isPaused: () => state.paused,
    pause: () => { state.calls.push('pause'); state.paused = true; },
    resume: () => { state.calls.push('resume'); state.paused = false; },
    ...options,
  });
  const request = (detail) => container.dispatchEvent(new CustomEvent(PAUSE_REQUEST, { detail }));
  return { container, doc, state, api, request };
};

test('bindPause answers page requests through the game own pause and resume', () => {
  const { state, request } = setup();
  request('toggle');
  request('toggle');
  request('resume');
  request('pause');
  request('pause');
  assert.deepEqual(state.calls, ['pause', 'resume', 'pause']);
});

test('bindPause pauses when the tab becomes hidden, only if not already paused, and not when autoPause is off', () => {
  const a = setup();
  a.doc.visibilityState = 'visible';
  a.doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(a.state.calls, []);
  a.doc.visibilityState = 'hidden';
  a.doc.dispatchEvent(new Event('visibilitychange'));
  a.doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(a.state.calls, ['pause']);
  const b = setup({ autoPause: false });
  b.doc.visibilityState = 'hidden';
  b.doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(b.state.calls, []);
  assert.equal(b.doc.count('visibilitychange'), 0);
});

test('sync reports the current state on the container', () => {
  const { container, state, api } = setup();
  api.sync();
  state.paused = true;
  api.sync();
  const sent = container.sent.map((e) => [e.type, e.detail]);
  assert.deepEqual(sent, [[PAUSE_STATE, { paused: false }], [PAUSE_STATE, { paused: true }]]);
});

test('dispose removes every listener', () => {
  const { container, doc, state, api, request } = setup();
  api.dispose();
  assert.equal(container.count(PAUSE_REQUEST), 0);
  assert.equal(doc.count('visibilitychange'), 0);
  request('toggle');
  assert.deepEqual(state.calls, []);
});

test('drawPauseOverlay paints a translucent veil over the frame and the centered label', () => {
  const calls = [];
  const ctx = new Proxy({}, { get: (_, k) => (typeof k === 'string' && ['fillRect', 'fillText', 'save', 'restore'].includes(k) ? (...a) => calls.push([k, ...a]) : undefined), set: (_, k, v) => (calls.push(['set', k, v]), true) });
  drawPauseOverlay(ctx, 960, 540, 'Pausa');
  assert.deepEqual(calls.find((c) => c[0] === 'fillRect'), ['fillRect', 0, 0, 960, 540]);
  assert.ok(calls.some((c) => c[0] === 'set' && c[1] === 'fillStyle' && /^rgba\(/.test(c[2])));
  assert.ok(calls.some((c) => c[0] === 'set' && c[1] === 'font' && /system-ui/.test(c[2])));
  assert.ok(calls.some((c) => c[0] === 'set' && c[1] === 'textAlign' && c[2] === 'center'));
  assert.deepEqual(calls.find((c) => c[0] === 'fillText'), ['fillText', 'Pausa', 480, 270]);
});
