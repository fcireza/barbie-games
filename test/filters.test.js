import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, cameFrom, filterCards, isFiltering, isVisible, normalize, readParams, showFavoritesEmpty, showNoMatch, toSearch } from '../src/assets/filters.js';

const card = (over = {}) => ({ id: 'original:rainbow-paws', kind: 'original', title: normalize('Patitas del Arcoíris'), platforms: [], consoles: [], decade: '', ...over });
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

test('isFiltering is true as soon as one filter is active (the home then drops the large covers)', () => {
  assert.equal(isFiltering({ q: '', cat: 'all', platform: '', decade: '', fav: false }), false);
  assert.equal(isFiltering({}), false);
  assert.equal(isFiltering({ q: '!!' }), false, 'punctuation alone is not a search');
  assert.equal(isFiltering({ q: 'barbie' }), true);
  assert.equal(isFiltering({ cat: 'original' }), true);
  assert.equal(isFiltering({ platform: 'Mac' }), true);
  assert.equal(isFiltering({ decade: '2000' }), true);
  assert.equal(isFiltering({ fav: true }), true);
});

test('filterCards says which cards show, how many, and how many favorites exist whatever the filter', () => {
  const cards = [card(), card({ id: 'original:pet-home', title: 'casa de patitas' }), card({ id: 'barbie-race', kind: 'catalog', title: 'barbie race', platforms: ['Mac'], decade: '2000' })];
  const favorites = new Set(['barbie-race']);
  assert.deepEqual(filterCards(cards, { favorites }), { visible: [true, true, true], shown: 3, favoriteCount: 1 });
  assert.deepEqual(filterCards(cards, { q: 'patitas', favorites }), { visible: [true, true, false], shown: 2, favoriteCount: 1 });
  assert.deepEqual(filterCards(cards, { fav: true, favorites }), { visible: [false, false, true], shown: 1, favoriteCount: 1 });
  assert.deepEqual(filterCards(cards, { platform: 'Mac', decade: '2000', favorites: none }), { visible: [false, false, true], shown: 1, favoriteCount: 0 });
  assert.deepEqual(filterCards([], { favorites }), { visible: [], shown: 0, favoriteCount: 0 });
});

test('the favorites empty state shows only with favorites-only on and no favorite cards', () => {
  assert.equal(showFavoritesEmpty({ fav: true }, 0), true);
  assert.equal(showFavoritesEmpty({ fav: true }, 2), false);
  assert.equal(showFavoritesEmpty({ fav: false, cat: 'all' }, 0), false);
  assert.equal(showFavoritesEmpty({}, 0), false);
});

test('readParams reads ?q=&cat=&platform=&decade=&fav=1 from another page; unknown values fall back', () => {
  const base = { q: '', cat: 'all', platform: '', console: '', decade: '', fav: false };
  assert.deepEqual(readParams('?q=arcoiris&cat=original'), { ...base, q: 'arcoiris', cat: 'original' });
  assert.deepEqual(readParams('?q=Patitas+del&platform=Mac&decade=2000&fav=1'), { ...base, q: 'Patitas del', platform: 'Mac', decade: '2000', fav: true });
  assert.deepEqual(readParams('?cat=nope'), base);
  assert.deepEqual(readParams('?cat=favorites'), base);
  assert.deepEqual(readParams('?cat='), base);
  assert.deepEqual(readParams('?fav=0'), base);
  assert.deepEqual(readParams('?fav=true'), base);
  assert.deepEqual(readParams(''), base);
});

test('the console must match the card, together with the rest of the filter', () => {
  const c = card({ kind: 'catalog', platforms: ['PlayStation 2', 'Game Boy Advance'], consoles: ['gba'], decade: '2000' });
  const favorites = new Set();
  assert.equal(isVisible(c, { console: 'gba', favorites }), true);
  assert.equal(isVisible(c, { console: 'psx', favorites }), false);
  assert.equal(isVisible(c, { console: 'gba', decade: '1990', favorites }), false);
  assert.equal(isVisible(card(), { console: 'gba', favorites }), false, 'our own games are on no console');
  assert.equal(isFiltering({ console: 'gba' }), true);
  assert.equal(readParams('?console=gba').console, 'gba');
});

test('toSearch writes only what is set, with the names readParams reads', () => {
  assert.equal(toSearch({ q: '', cat: 'all', platform: '', console: '', decade: '', fav: false }), '');
  assert.equal(toSearch({ q: '  ', cat: 'all' }), '', 'spaces alone are not a search');
  const set = { q: 'Barbie & Ken', cat: 'catalog', platform: 'Game Boy Color', console: 'gba', decade: '2000', fav: true };
  assert.equal(toSearch(set), '?q=Barbie+%26+Ken&cat=catalog&platform=Game+Boy+Color&console=gba&decade=2000&fav=1');
  assert.deepEqual(readParams(toSearch(set)), set);
  assert.equal(toSearch({ ...set, favorites: new Set(['x']), q: '', cat: 'all', platform: '', console: '', decade: '' }), '?fav=1');
});

test('the no-match message shows when nothing is visible, unless the favorites message already says why', () => {
  assert.equal(showNoMatch({ fav: false }, 0, 0), true);
  assert.equal(showNoMatch({ fav: false }, 3, 0), false);
  assert.equal(showNoMatch({ fav: true }, 0, 2), true, 'there are favorites, the other filters hide them');
  assert.equal(showNoMatch({ fav: true }, 0, 0), false);
});

test('Back goes back only for a visitor who came from the home page the link leads to', () => {
  const home = 'https://site.test/barbie/';
  for (const from of [home, `${home}?q=ken&fav=1`, `${home}index.html`]) assert.equal(cameFrom(from, home), true, from);
  for (const from of ['', `${home}en/`, `${home}games/x/`, 'https://other.test/barbie/']) assert.equal(cameFrom(from, home), false, from);
  assert.equal(cameFrom(`${home}en/?q=a`, `${home}en/`), true);
});
