// What the sound of every game shares (src/game/audio.js): one mute, kept once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MUTED_KEY, limited, readMuted, writeMuted } from '../src/game/audio.js';

const store = (entries = {}) => {
  const data = new Map(Object.entries(entries));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};
const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };

test('the mute is one for every game and survives a missing, blocked or odd storage', () => {
  const s = store();
  assert.equal(readMuted(s), false);
  writeMuted(s, true);
  assert.equal(s.data.get(MUTED_KEY), '1');
  assert.equal(readMuted(s), true);
  writeMuted(s, false);
  assert.equal(readMuted(s), false);
  for (const bad of [broken, null, undefined]) {
    assert.equal(readMuted(bad), false);
    assert.doesNotThrow(() => writeMuted(bad, true));
  }
});

test('a choice made in a game that kept its own mute counts until the shared one is written', () => {
  for (const [key, value] of [['kart-racer-muted', '1'], ['barbie-games-pet-sound', '{"muted":true}'], ['barbie-games-closet', '{"v":1,"muted":true}']]) {
    const s = store({ [key]: value });
    assert.equal(readMuted(s), true, key);
    writeMuted(s, false);
    assert.equal(readMuted(s), false, `${key}: the shared one wins`);
    assert.equal(s.data.get(key), value, 'the old one is left alone');
  }
  for (const junk of ['0', '', 'x', '{', '[]', 'null', 'true', '{}', '{"muted":"true"}', '{"muted":false}']) assert.equal(readMuted(store({ 'kart-racer-muted': junk, 'barbie-games-pet-sound': junk, 'barbie-games-closet': junk })), false, junk);
});

test('a context without a limiter still sounds', () => {
  const links = [];
  const node = { connect: (to) => links.push(to) };
  limited({ destination: 'speakers' }, node);
  assert.deepEqual(links, ['speakers']);
});
