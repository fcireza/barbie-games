import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { awaitingReview, publishable } from '../src/review.js';
import { FLASH } from '../src/catalog/flash.js';
import { RETRO } from '../src/catalog/retro.js';
import { createCatalog } from '../src/catalog/facade.js';

const read = async (file) => JSON.parse(await readFile(new URL(`../data/${file}`, import.meta.url), 'utf8'));
const game = (title, ...ids) => ({ title, play: ids.map((identifier) => ({ identifier })) });

test('only approved items are published; hidden and new ones are not', () => {
  const games = [game('A', 'a1', 'a2'), game('B', 'b1'), game('C', 'c1')];
  const review = { approved: ['a1', 'c1'], hidden: ['b1'] };
  assert.deepEqual(publishable(games, review), [game('A', 'a1'), game('B'), game('C', 'c1')]);
  assert.deepEqual(awaitingReview(games, review), [{ title: 'A', identifier: 'a2' }]);
});

test('the site leaves out the games hidden for children and keeps the others', async () => {
  const games = await read('games.json');
  const review = await read('review.json');
  const paths = createCatalog(publishable(games, review)).files().map((f) => f.path);
  for (const id of ['barbie-murderer', 'barbie-pregnant-shopping', 'barbie-might-runaway', 'teh-barbie-girl']) {
    assert.ok(!paths.some((path) => path.includes(id)), id);
  }
  assert.ok(paths.includes('games/barbie-game-girl/index.html'));
  for (const id of review.hidden) assert.ok(!Object.hasOwn(FLASH, id) && !Object.hasOwn(RETRO, id), `${id} has no player of ours either`);
  assert.deepEqual(review.approved.filter((id) => review.hidden.includes(id)), []);
});
