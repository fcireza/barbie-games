import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The description now comes before the game, so the game can sit far below the fold. If --game-top were measured from the
// game's own position, the height left (--game-room) would collapse and the player would shrink to a sliver. The room must
// come from the pinned header instead: once the game is scrolled into view it can use everything under the header.
test('--game-top is measured from the sticky header, not from where the game sits on the page', async () => {
  const app = await readFile(new URL('../src/assets/app.js', import.meta.url), 'utf8');
  const measure = app.slice(app.indexOf('const measure = () => {'), app.indexOf('measure();'));
  assert.match(measure, /\.site-header/);
  assert.doesNotMatch(measure, /game\.getBoundingClientRect\(\)\.top/);
});
