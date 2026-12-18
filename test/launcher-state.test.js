import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextState } from '../src/assets/launcher-state.js';

test('the start screen goes idle -> loading -> running, or loading -> error -> loading on retry', () => {
  assert.equal(nextState('idle', 'play'), 'loading');
  assert.equal(nextState('loading', 'loaded'), 'running');
  assert.equal(nextState('loading', 'failed'), 'error');
  assert.equal(nextState('error', 'retry'), 'loading');
});

test('any other event leaves the state unchanged', () => {
  const states = ['idle', 'loading', 'running', 'error'];
  const events = ['play', 'loaded', 'failed', 'retry'];
  const valid = new Set(['idle:play', 'loading:loaded', 'loading:failed', 'error:retry']);
  for (const s of states) for (const e of events) if (!valid.has(`${s}:${e}`)) assert.equal(nextState(s, e), s, `${s} + ${e}`);
  assert.equal(nextState('running', 'play'), 'running');
  assert.equal(nextState('idle', 'unknown'), 'idle');
});
