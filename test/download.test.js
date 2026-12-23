import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEPT, download, forget } from '../src/assets/download.js';

// A browser cache that keeps what it is given; `full` refuses everything, as a full disk does.
function cacheStorage({ full = false } = {}) {
  const kept = new Map();
  const store = {
    match: async (url) => kept.get(url)?.clone(),
    put: async (url, response) => { if (full) throw new DOMException('full', 'QuotaExceededError'); kept.delete(url); kept.set(url, response); },
    keys: async () => [...kept.keys()],
    delete: async (url) => kept.delete(url),
  };
  return { kept, open: async () => store };
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 10));
const text = (bytes) => new TextDecoder().decode(bytes);

test('a game file is asked for once: the next visit reads it from the browser', async () => {
  const caches = cacheStorage();
  let asked = 0;
  const win = { caches, fetch: async () => { asked += 1; return new Response('GAME'); } };
  assert.equal(text(await download('a', win)), 'GAME');
  await settled();
  assert.equal(text(await download('a', win)), 'GAME');
  assert.equal(asked, 1);
});

test('without a browser cache, or with a full or broken one, the game still arrives', async () => {
  const fetch = async () => new Response('GAME');
  for (const caches of [undefined, cacheStorage({ full: true }), { open: async () => { throw new Error('blocked'); } }]) assert.equal(text(await download('a', { caches, fetch })), 'GAME');
  await settled();
});

test('a kept file that cannot be read is asked for again', async () => {
  const caches = cacheStorage();
  caches.kept.set('a', { clone: () => ({ arrayBuffer: async () => { throw new Error('damaged'); } }) });
  assert.equal(text(await download('a', { caches, fetch: async () => new Response('GAME') })), 'GAME');
  await settled();
  assert.equal(text(await download('a', { caches, fetch: async () => assert.fail('the good copy replaced it') })), 'GAME');
});

test('only the last games stay in the browser', async () => {
  const caches = cacheStorage();
  for (let i = 0; i < KEPT + 3; i++) { await download(`game${i}`, { caches, fetch: async () => new Response('x') }); await settled(); }
  assert.equal(caches.kept.size, KEPT);
  assert.ok(!caches.kept.has('game0') && caches.kept.has(`game${KEPT + 2}`));
});

test('a file that is shorter than announced is asked for again and never kept', async () => {
  const caches = cacheStorage();
  let asked = 0;
  const fetch = async () => { asked += 1; return new Response(asked === 1 ? 'GA' : 'GAME', { headers: { 'content-length': '4' } }); };
  assert.equal(text(await download('a', { caches, fetch })), 'GAME');
  assert.equal(asked, 2);
});

test('the progress goes up in whole percents, and says nothing when the size is unknown', async () => {
  const chunks = () => new ReadableStream({ start(c) { for (const part of ['ab', 'cd', 'ef', 'gh']) c.enqueue(new TextEncoder().encode(part)); c.close(); } });
  const seen = [];
  await download('a', { fetch: async () => new Response(chunks(), { headers: { 'content-length': '8' } }) }, (n) => seen.push(n));
  assert.deepEqual(seen, [25, 50, 75, 100]);
  await download('a', { fetch: async () => new Response(chunks()) }, () => assert.fail('unknown size'));
});

test('a file that did not play is forgotten and asked for again', async () => {
  const caches = cacheStorage();
  let body = 'BROKEN';
  const win = { caches, fetch: async () => new Response(body) };
  await download('a', win);
  await settled();
  body = 'GAME';
  await forget('a', win);
  assert.equal(text(await download('a', win)), 'GAME');
  await forget('a', {}); // no browser cache
});
