import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEndGuard, END_GUARD_S } from '../src/game/end-guard.js';

test('an end screen ignores presses for a moment, then accepts them; play is never blocked', () => {
  const guard = createEndGuard();
  assert.equal(guard.ready(), true);
  guard.update(false, 1);
  assert.equal(guard.ready(), true);
  guard.update(true, 0.016);
  assert.equal(guard.ready(), false, 'the frame that ends the game');
  guard.update(true, END_GUARD_S - 0.05);
  assert.equal(guard.ready(), false);
  guard.update(true, 0.06);
  assert.equal(guard.ready(), true);
  guard.update(true, 5);
  assert.equal(guard.ready(), true, 'it does not lock again on the same screen');
});

test('the guard locks again on the next end screen and opens at once when play restarts', () => {
  const guard = createEndGuard(0.5);
  guard.update(true, 0.016);
  guard.update(false, 0.016);
  assert.equal(guard.ready(), true);
  guard.update(true, 0.016);
  assert.equal(guard.ready(), false);
});
