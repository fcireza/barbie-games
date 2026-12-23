import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY, MAX_FAVORITES, createFavorites, parseFavorites, toggleFavorite } from '../src/assets/favorites.js';

const memory = (initial) => {
  const data = new Map(initial === undefined ? [] : [[KEY, initial]]);
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

test('favorites live under the storage key barbie-games-favorites', () => {
  assert.equal(KEY, 'barbie-games-favorites');
  const storage = memory();
  createFavorites(storage).toggle('original:rainbow-paws');
  assert.equal(storage.data.get('barbie-games-favorites'), '["original:rainbow-paws"]');
});

test('parseFavorites keeps only an array of unique ids matching /^[a-z0-9:-]{1,120}$/', () => {
  assert.deepEqual(parseFavorites('["a","original:b-1","a"]'), ['a', 'original:b-1']);
  assert.deepEqual(parseFavorites(JSON.stringify(['ok', 'Upper', 'has space', '', 'x'.repeat(121), 7, null, {}, ['y'], 'x'.repeat(120)])), ['ok', 'x'.repeat(120)]);
});

test('parseFavorites drops anything that is not an array and never throws', () => {
  for (const raw of [null, undefined, '', '{', 'null', '{"a":1}', '"a"', '42', 'true', 7, {}, []]) assert.deepEqual(parseFavorites(raw), [], String(raw));
});

test('parseFavorites keeps at most 1000 ids', () => {
  const ids = Array.from({ length: 1200 }, (_, i) => `g${i}`);
  const parsed = parseFavorites(JSON.stringify(ids));
  assert.equal(MAX_FAVORITES, 1000);
  assert.deepEqual(parsed, ids.slice(0, 1000));
});

test('toggleFavorite adds and removes without mutating, and refuses invalid ids and a full list', () => {
  const list = ['a'];
  assert.deepEqual(toggleFavorite(list, 'b'), ['a', 'b']);
  assert.deepEqual(toggleFavorite(['a', 'b'], 'a'), ['b']);
  assert.deepEqual(list, ['a']);
  assert.deepEqual(toggleFavorite(list, 'Bad Id'), ['a']);
  const full = Array.from({ length: 1000 }, (_, i) => `g${i}`);
  assert.deepEqual(toggleFavorite(full, 'extra'), full);
  assert.deepEqual(toggleFavorite(full, 'g0'), full.slice(1));
});

test('createFavorites loads, toggles and saves through the storage and ignores invalid stored data', () => {
  const storage = memory('["a","BAD","a","b"]');
  const favs = createFavorites(storage);
  assert.deepEqual(favs.list(), ['a', 'b']);
  assert.equal(favs.persistent, true);
  assert.equal(favs.has('a'), true);
  assert.equal(favs.toggle('a'), false);
  assert.equal(favs.has('a'), false);
  assert.equal(favs.toggle('c'), true);
  assert.equal(storage.data.get(KEY), '["b","c"]');
});

test('createFavorites picks up what another page saved before toggling', () => {
  const storage = memory('["a"]');
  const favs = createFavorites(storage);
  storage.setItem(KEY, '["a","other"]');
  favs.toggle('c');
  assert.equal(storage.data.get(KEY), '["a","other","c"]');
});

test('missing storage keeps favorites in memory and reports it cannot persist', () => {
  for (const storage of [undefined, null]) {
    const favs = createFavorites(storage);
    assert.equal(favs.persistent, false);
    assert.equal(favs.toggle('a'), true);
    assert.equal(favs.has('a'), true);
    assert.deepEqual(favs.list(), ['a']);
  }
});

test('throwing storage keeps favorites in memory for the page and reports it cannot persist', () => {
  const boom = () => { throw new Error('denied'); };
  const reads = createFavorites({ getItem: boom, setItem: boom });
  assert.equal(reads.persistent, false);
  assert.equal(reads.toggle('a'), true);
  assert.deepEqual(reads.list(), ['a']);
  const writes = createFavorites({ getItem: () => '["x"]', setItem: boom });
  assert.equal(writes.persistent, true);
  assert.equal(writes.toggle('a'), true);
  assert.equal(writes.persistent, false);
  assert.deepEqual(writes.list(), ['x', 'a']);
  assert.equal(writes.toggle('x'), false);
  assert.deepEqual(writes.list(), ['a']);
});

test('a storage that starts failing during a toggle keeps the list in memory and stops persisting', () => {
  let fail = false;
  const data = { [KEY]: JSON.stringify(['original:cloud-glide']) };
  const storage = {
    getItem(key) { if (fail) throw new Error('blocked'); return data[key] ?? null; },
    setItem(key, value) { if (fail) throw new Error('blocked'); data[key] = value; },
  };
  const favorites = createFavorites(storage);
  assert.equal(favorites.persistent, true);
  fail = true;
  assert.equal(favorites.toggle('original:paw-valley'), true);
  assert.deepEqual(favorites.list(), ['original:cloud-glide', 'original:paw-valley']);
  assert.equal(favorites.persistent, false);
  assert.equal(data[KEY], JSON.stringify(['original:cloud-glide']));
});

test('reload shows what another page saved, so the next tap toggles what is seen', () => {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const favorites = createFavorites(storage);
  data.set(KEY, '["a"]');
  assert.equal(favorites.has('a'), false);
  favorites.reload();
  assert.equal(favorites.has('a'), true);
  data.set(KEY, '["b"]');
  storage.getItem = () => { throw new Error('blocked'); };
  favorites.reload();
  assert.deepEqual(favorites.list(), ['a'], 'a failing storage keeps the list');
  assert.equal(favorites.persistent, false);
});
