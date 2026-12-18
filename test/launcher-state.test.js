import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SLOW_MS, nextState } from '../src/assets/launcher-state.js';

test('the start screen goes idle -> loading -> running, or loading -> error -> loading on retry', () => {
  assert.equal(nextState('idle', 'play'), 'loading');
  assert.equal(nextState('loading', 'loaded'), 'running');
  assert.equal(nextState('loading', 'failed'), 'error');
  assert.equal(nextState('error', 'retry'), 'loading');
});

test('any other event leaves the state unchanged', () => {
  const states = ['idle', 'loading', 'running', 'error'];
  const events = ['play', 'loaded', 'failed', 'retry', 'stop'];
  const valid = new Set(['idle:play', 'loading:loaded', 'loading:failed', 'error:retry', 'loading:stop', 'running:stop']);
  for (const s of states) for (const e of events) if (!valid.has(`${s}:${e}`)) assert.equal(nextState(s, e), s, `${s} + ${e}`);
  assert.equal(nextState('running', 'play'), 'running');
  assert.equal(nextState('idle', 'unknown'), 'idle');
});

test('stop sends a loading or running player back to idle, and Play starts it again (S5)', () => {
  assert.equal(nextState('loading', 'stop'), 'idle');
  assert.equal(nextState('running', 'stop'), 'idle');
  assert.equal(nextState('idle', 'stop'), 'idle');
  assert.equal(nextState(nextState('running', 'stop'), 'play'), 'loading');
});

test('the slow-load hint comes after 20 seconds (L4)', () => {
  assert.equal(SLOW_MS, 20000);
});
