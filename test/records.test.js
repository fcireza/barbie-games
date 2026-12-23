import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecords, RECORDS_KEY } from '../src/game/records.js';

const memory = (seed) => {
  const map = new Map(seed ? [[RECORDS_KEY, seed]] : []);
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
};

test('the first result is stored and is not announced as a record; a better one is', () => {
  const s = memory();
  const r = createRecords(s, 'rainbow-paws');
  assert.equal(r.best('score'), null);
  assert.deepEqual(r.submit('score', 40), { best: 40, isNew: false });
  assert.deepEqual(r.submit('score', 40), { best: 40, isNew: false }, 'a tie is not a record');
  assert.deepEqual(r.submit('score', 30), { best: 40, isNew: false });
  assert.deepEqual(r.submit('score', 70), { best: 70, isNew: true });
  assert.equal(createRecords(s, 'rainbow-paws').best('score'), 70, 'kept for the next visit');
});

test('lower wins when asked (moves, mistakes, seconds)', () => {
  const r = createRecords(memory(), 'crystal-memory');
  r.submit('moves', 20, { lower: true });
  assert.deepEqual(r.submit('moves', 25, { lower: true }), { best: 20, isNew: false });
  assert.deepEqual(r.submit('moves', 0, { lower: true }), { best: 0, isNew: true });
});

test('games share one entry without touching each other, also with two games open', () => {
  const s = memory();
  const a = createRecords(s, 'a');
  const b = createRecords(s, 'b');
  a.submit('score', 1);
  b.submit('score', 2);
  a.submit('score', 3);
  assert.deepEqual(JSON.parse(s.map.get(RECORDS_KEY)), { a: { score: 3 }, b: { score: 2 } });
});

test('damaged or hostile data reads as no record, and a non-number is never stored', () => {
  for (const raw of ['{', 'null', '[]', '7', '{"a":5}', '{"a":{"score":"9"}}', '{"a":{"score":-1}}', '{"a":{"score":null}}']) {
    assert.equal(createRecords(memory(raw), 'a').best('score'), null, raw);
  }
  const s = memory();
  const r = createRecords(s, 'a');
  for (const v of [NaN, Infinity, -1, '5', undefined]) assert.deepEqual(r.submit('score', v), { best: null, isNew: false });
  assert.equal(s.map.size, 0);
  assert.equal(r.best('__proto__'), null);
});

test('blocked or missing storage keeps the record for this visit', () => {
  const blocked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  for (const storage of [blocked, null, undefined]) {
    const r = createRecords(storage, 'a');
    r.submit('score', 5);
    assert.deepEqual(r.submit('score', 9), { best: 9, isNew: true });
    assert.equal(r.best('score'), 9);
  }
});
