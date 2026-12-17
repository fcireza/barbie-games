import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isVisible, normalize, readParams, showFavoritesEmpty, showFeatured } from '../src/assets/filters.js';

const card = (over = {}) => ({ id: 'original:rainbow-paws', kind: 'original', title: normalize('Patitas del Arcoíris'), platforms: [], decade: '', ...over });
const none = new Set();

test('normalize ignores case, accents and punctuation', () => {
  assert.equal(normalize('  Arcoíris!  '), 'arcoiris');
  assert.equal(normalize('Barbie: Fairytopia — Mermaidia'), 'barbie fairytopia mermaidia');
  assert.equal(normalize('ÑANDÚ'), 'nandu');
  assert.equal(normalize(undefined), '');
});

test('search finds a title whatever the accents or case of the query', () => {
  for (const q of ['arcoiris', 'ARCOÍRIS', 'Arcoíris', 'del arco', 'patitas, del']) assert.equal(isVisible(card(), { q, favorites: none }), true, q);
  assert.equal(isVisible(card(), { q: 'sirena', favorites: none }), false);
  assert.equal(isVisible(card(), { q: '', favorites: none }), true);
});

test('the category keeps original, catalog or favorite cards', () => {
  const catalog = card({ id: 'barbie-race', kind: 'catalog' });
  assert.equal(isVisible(card(), { cat: 'original', favorites: none }), true);
  assert.equal(isVisible(catalog, { cat: 'original', favorites: none }), false);
  assert.equal(isVisible(catalog, { cat: 'catalog', favorites: none }), true);
  assert.equal(isVisible(card(), { cat: 'catalog', favorites: none }), false);
  assert.equal(isVisible(card(), { cat: 'all', favorites: none }), true);
  assert.equal(isVisible(card(), { cat: 'favorites', favorites: none }), false);
  assert.equal(isVisible(card(), { cat: 'favorites', favorites: new Set(['original:rainbow-paws']) }), true);
});

test('platform and decade must match the card, together with the text and category', () => {
  const c = card({ kind: 'catalog', platforms: ['Windows', 'Mac'], decade: '2000' });
  assert.equal(isVisible(c, { platform: 'Mac', favorites: none }), true);
  assert.equal(isVisible(c, { platform: 'PlayStation', favorites: none }), false);
  assert.equal(isVisible(c, { decade: '2000', favorites: none }), true);
  assert.equal(isVisible(c, { decade: '1990', favorites: none }), false);
  assert.equal(isVisible(c, { q: 'arcoiris', platform: 'Mac', decade: '2000', cat: 'original', favorites: none }), false);
  assert.equal(isVisible(c, { q: 'arcoiris', platform: 'Mac', decade: '2000', cat: 'catalog', favorites: none }), true);
});

test('the featured section shows only while no filter is active', () => {
  assert.equal(showFeatured({ q: '', cat: 'all', platform: '', decade: '' }), true);
  assert.equal(showFeatured({}), true);
  assert.equal(showFeatured({ q: '!!' }), true, 'punctuation alone is not a search');
  assert.equal(showFeatured({ q: 'barbie' }), false);
  assert.equal(showFeatured({ cat: 'original' }), false);
  assert.equal(showFeatured({ platform: 'Mac' }), false);
  assert.equal(showFeatured({ decade: '2000' }), false);
});

test('the favorites empty state shows only in the Favorites category with no favorite cards', () => {
  assert.equal(showFavoritesEmpty({ cat: 'favorites' }, 0), true);
  assert.equal(showFavoritesEmpty({ cat: 'favorites' }, 2), false);
  assert.equal(showFavoritesEmpty({ cat: 'all' }, 0), false);
});

test('readParams hands ?q=&cat= from another page to the home page; an unknown cat falls back to all', () => {
  assert.deepEqual(readParams('?q=arcoiris&cat=original'), { q: 'arcoiris', cat: 'original' });
  assert.deepEqual(readParams('?q=Patitas+del&cat=favorites'), { q: 'Patitas del', cat: 'favorites' });
  assert.deepEqual(readParams('?cat=nope'), { q: '', cat: 'all' });
  assert.deepEqual(readParams('?cat='), { q: '', cat: 'all' });
  assert.deepEqual(readParams(''), { q: '', cat: 'all' });
});
