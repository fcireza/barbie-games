import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chooseMode, shouldLockOrientation, shouldSwallowEscape } from '../src/assets/fullscreen.js';

test('chooseMode uses the Fullscreen API when there is one and the simulated mode otherwise (iPhone Safari)', () => {
  assert.equal(chooseMode({ hasApi: true }), 'native');
  assert.equal(chooseMode({ hasApi: false }), 'simulated');
});

test('the orientation lock is asked only on coarse-pointer devices that can lock', () => {
  assert.equal(shouldLockOrientation({ coarse: true, canLock: true }), true);
  assert.equal(shouldLockOrientation({ coarse: false, canLock: true }), false);
  assert.equal(shouldLockOrientation({ coarse: true, canLock: false }), false);
  assert.equal(shouldLockOrientation({ coarse: false, canLock: false }), false);
});

test('Esc is swallowed only when it actually exits the simulated fullscreen (S6)', () => {
  assert.equal(shouldSwallowEscape({ key: 'Escape', mode: 'simulated', active: true }), true);
  assert.equal(shouldSwallowEscape({ key: 'Escape', mode: 'simulated', active: false }), false);
  assert.equal(shouldSwallowEscape({ key: 'Escape', mode: 'native', active: true }), false);
  assert.equal(shouldSwallowEscape({ key: 'Escape', mode: null, active: false }), false);
  assert.equal(shouldSwallowEscape({ key: 'p', mode: 'simulated', active: true }), false);
});
