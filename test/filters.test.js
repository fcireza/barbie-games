import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, isVisible, normalize, readParams, showFavoritesEmpty, showFeatured } from '../src/assets/filters.js';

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
});

test('favorites-only hides every card that is not a favorite, in any category, and combines with the other filters', () => {
  const mine = new Set(['original:rainbow-paws']);
  const catalog = card({ id: 'barbie-race', kind: 'catalog', platforms: ['Mac'], decade: '2000' });
  assert.equal(isVisible(card(), { fav: true, favorites: none }), false);
  assert.equal(isVisible(card(), { fav: true, favorites: mine }), true);
  assert.equal(isVisible(card(), { fav: false, favorites: none }), true);
  assert.equal(isVisible(card(), { fav: true, cat: 'original', favorites: none }), false);
  assert.equal(isVisible(card(), { fav: true, cat: 'original', favorites: mine }), true);
  assert.equal(isVisible(card(), { fav: true, cat: 'catalog', favorites: mine }), false);
  assert.equal(isVisible(card(), { fav: true, q: 'sirena', favorites: mine }), false);
  assert.equal(isVisible(catalog, { fav: true, platform: 'Mac', decade: '2000', favorites: new Set(['barbie-race']) }), true);
  assert.equal(isVisible(catalog, { fav: true, platform: 'PlayStation', favorites: new Set(['barbie-race']) }), false);
});

test('favorites is no longer a category', () => {
  assert.deepEqual(CATEGORIES, ['all', 'original', 'catalog']);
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
  assert.equal(showFeatured({ q: '', cat: 'all', platform: '', decade: '', fav: false }), true);
  assert.equal(showFeatured({}), true);
  assert.equal(showFeatured({ q: '!!' }), true, 'punctuation alone is not a search');
  assert.equal(showFeatured({ q: 'barbie' }), false);
  assert.equal(showFeatured({ cat: 'original' }), false);
  assert.equal(showFeatured({ platform: 'Mac' }), false);
  assert.equal(showFeatured({ decade: '2000' }), false);
  assert.equal(showFeatured({ fav: true }), false);
});

test('the favorites empty state shows only with favorites-only on and no favorite cards', () => {
  assert.equal(showFavoritesEmpty({ fav: true }, 0), true);
  assert.equal(showFavoritesEmpty({ fav: true }, 2), false);
  assert.equal(showFavoritesEmpty({ fav: false, cat: 'all' }, 0), false);
  assert.equal(showFavoritesEmpty({}, 0), false);
});

test('readParams reads ?q=&cat=&platform=&decade=&fav=1 from another page; unknown values fall back', () => {
  const base = { q: '', cat: 'all', platform: '', decade: '', fav: false };
  assert.deepEqual(readParams('?q=arcoiris&cat=original'), { ...base, q: 'arcoiris', cat: 'original' });
  assert.deepEqual(readParams('?q=Patitas+del&platform=Mac&decade=2000&fav=1'), { ...base, q: 'Patitas del', platform: 'Mac', decade: '2000', fav: true });
  assert.deepEqual(readParams('?cat=nope'), base);
  assert.deepEqual(readParams('?cat=favorites'), base);
  assert.deepEqual(readParams('?cat='), base);
  assert.deepEqual(readParams('?fav=0'), base);
  assert.deepEqual(readParams('?fav=true'), base);
  assert.deepEqual(readParams(''), base);
});
