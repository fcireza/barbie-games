import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (file) => readFile(new URL(`../src/assets/${file}`, import.meta.url), 'utf8');
const app = await read('app.js');
const css = await read('style.css');
const measure = app.slice(app.indexOf('const measure = () => {'), app.indexOf('measure();'));

// An emulator sits below its description, and on a small screen the title row and the hint use up most of the height. If
// --game-top were measured from the game's own position there, the height left (--game-room) would collapse and the game
// would shrink to a sliver. The room comes from the pinned header instead: scrolled into view, the game uses everything under it.
test('--game-top is measured from the sticky header for emulators and small screens', () => {
  assert.match(measure, /\.site-header/);
  assert.match(measure, /: \(fullHeader \|\|/);
});

// S6: on a large screen an original game comes right under its title, so the room is what is left below its real position
// on the page (whatever the scroll) and the whole frame fits without scrolling.
test('--game-top is the page position of an original game on large screens, the same query that turns the overlay layout on', () => {
  assert.match(measure, /wide\.matches && game\.matches\('\.game-frame'\)\s*\? game\.getBoundingClientRect\(\)\.top \+ window\.scrollY/);
  const query = app.match(/const wide = window\.matchMedia\('([^']+)'\)/)[1];
  assert.ok(css.includes(`@media ${query} {\n`), query);
  assert.match(css, new RegExp(`@media ${query.replace(/[()]/g, '\\$&')} \\{[^@]*:root:has\\(\\.game-frame\\) \\{ --game-top: [\\d.]+(px|rem); \\}`), 'the first paint already has the right room');
});
