import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DELTA, TOP, isScrolled, nextState } from '../src/assets/header-scroll.js';

const s = (o) => nextState({ y: 0, lastY: 0, open: false, compact: false, ...o });

test('scrolling down past the top zone compacts the header', () => {
  assert.equal(s({ y: 200, lastY: 100 }), true);
  assert.equal(s({ y: TOP + 1 + DELTA, lastY: TOP + 1 }), true);
});

test('scrolling up brings the full header back', () => {
  assert.equal(s({ y: 100, lastY: 200, compact: true }), false);
});

test('a move smaller than the threshold keeps the current state', () => {
  assert.equal(s({ y: 203, lastY: 200, compact: true }), true);
  assert.equal(s({ y: 197, lastY: 200, compact: true }), true);
  assert.equal(s({ y: 203, lastY: 200, compact: false }), false);
  assert.equal(s({ y: 197, lastY: 200, compact: false }), false);
});

test('within the top zone the header is always full', () => {
  assert.equal(s({ y: 0, lastY: 300, compact: true }), false);
  assert.equal(s({ y: TOP, lastY: TOP - DELTA - 1, compact: true }), false);
  assert.equal(s({ y: TOP, lastY: 0 }), false);
  assert.equal(s({ y: -20, lastY: 0, compact: true }), false);
});

test('while the menu is open the header is never compact', () => {
  assert.equal(s({ y: 300, lastY: 100, open: true }), false);
  assert.equal(s({ y: 300, lastY: 300, open: true, compact: true }), false);
});

test('the thresholds are about 6px and 10px', () => {
  assert.equal(DELTA, 6);
  assert.equal(TOP, 10);
});

test('isScrolled is true only when more than TOP px from the top, whatever the direction or menu', () => {
  assert.equal(isScrolled(TOP), false);
  assert.equal(isScrolled(TOP + 1), true);
  assert.equal(isScrolled(0), false);
  assert.equal(isScrolled(-20), false);
  assert.equal(isScrolled(500), true);
});
