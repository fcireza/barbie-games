import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startMode } from '../src/assets/turn-card.js';

test('a phone upright is asked to turn, a phone sideways goes fullscreen, and nothing else changes', () => {
  assert.equal(startMode({ coarse: true, width: 390, height: 844 }), 'turn');
  assert.equal(startMode({ coarse: true, width: 844, height: 390 }), 'fullscreen');
  assert.equal(startMode({ coarse: true, width: 768, height: 1024 }), 'plain', 'a tablet');
  assert.equal(startMode({ coarse: false, width: 390, height: 844 }), 'plain', 'a narrow window with a mouse');
});
