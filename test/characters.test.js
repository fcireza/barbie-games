import { test } from 'node:test';
import assert from 'node:assert/strict';
import { characterBuilder } from '../src/game/characters/builder.js';
import { createCharacterFactory } from '../src/game/characters/factory.js';
import { characters } from '../src/game/characters/index.js';
import { standing } from '../src/game/characters/stature.js';
import { lineUp } from '../design/covers/pattern.js';
import { WINK_EVERY, WINK_FOR } from '../src/game/dog.js';
import { pickLayout, FIT } from '../src/game/characters/pick.js';

const base = (id = 'milo') => characterBuilder(id).role('player').species('dog').name({ es: 'Milo', en: 'Milo' });
const deepFrozen = (o) => Object.isFrozen(o) && Object.values(o).every((v) => typeof v !== 'object' || v === null || deepFrozen(v));

test('builder returns a deep-frozen character with scale 1 by default', () => {
  const c = base().description({ es: 'd', en: 'd' }).palette({ fur: '#fff' }).parts({ bow: 'tie' }).defaultLook({ bow: 'sky' }).build();
  assert.deepEqual(c, { id: 'milo', role: 'player', species: 'dog', name: { es: 'Milo', en: 'Milo' }, description: { es: 'd', en: 'd' }, palette: { fur: '#fff' }, parts: { bow: 'tie' }, scale: 1, defaultLook: { bow: 'sky' } });
  assert.ok(deepFrozen(c));
  assert.equal(base().scale(2).build().scale, 2);
});

test('builder does not let later mutation of its inputs change a built character', () => {
  const pal = { fur: '#fff' };
  const c = base().palette(pal).build();
  pal.fur = '#000';
  assert.equal(c.palette.fur, '#fff');
});

test('builder rejects invalid fields with a message naming character and field', () => {
  const msg = (fn) => {
    try { fn(); } catch (e) { assert.ok(e instanceof Error); return e.message; }
    return assert.fail('expected a throw');
  };
  assert.equal(msg(() => characterBuilder('Bad Id').role('player').species('dog').name({ es: 'a', en: 'a' }).build()), 'character "Bad Id": id is invalid');
  assert.equal(msg(() => characterBuilder('milo').species('dog').name({ es: 'a', en: 'a' }).build()), 'character "milo": role must be "player" or "creature"');
  assert.equal(msg(() => base().role('boss').build()), 'character "milo": role must be "player" or "creature"');
  assert.equal(msg(() => base().species('').build()), 'character "milo": species is required');
  assert.equal(msg(() => characterBuilder('milo').role('player').species('dog').name({ es: 'Milo' }).build()), 'character "milo": name.en is required');
  assert.equal(msg(() => characterBuilder('milo').role('player').species('dog').name({ en: 'Milo' }).build()), 'character "milo": name.es is required');
  for (const s of [0, -1, NaN, Infinity, '2']) assert.equal(msg(() => base().scale(s).build()), 'character "milo": scale must be a finite number above 0');
});

const rec = () => {
  const calls = [];
  return { calls, fn: (...args) => calls.push(args) };
};

test('factory registers built characters only, rejects duplicates, lists in order and by role', () => {
  const f = createCharacterFactory();
  const a = base('aa').build();
  const b = characterBuilder('bb').role('creature').species('owl').name({ es: 'B', en: 'B' }).build();
  f.register(a);
  f.register(b);
  assert.throws(() => f.register(a), /duplicate/);
  assert.throws(() => f.register({ ...a, id: 'cc' }), Error, 'an unfrozen object is not a built character');
  assert.throws(() => f.register(null), Error);
  assert.throws(() => f.register(Object.freeze({ id: 'dd' })), Error);
  assert.equal(f.get('aa'), a);
  assert.throws(() => f.get('zz'), { message: 'unknown character "zz"' });
  assert.deepEqual(f.list(), [a, b]);
  assert.deepEqual(f.list({ role: 'creature' }), [b]);
  assert.deepEqual(f.list({ role: 'player' }), [a]);
  assert.throws(() => f.get('cc'), /unknown character/);
});

test('factory draw calls the species renderer with r * scale and throws without one', () => {
  const f = createCharacterFactory();
  const big = base('big').scale(2).build();
  f.register(big);
  assert.throws(() => f.draw({}, 'big', 1, 2, 10, 0), /no renderer for species "dog"/);
  const r = rec();
  f.registerRenderer('dog', r.fn);
  const ctx = {};
  const look = { bow: 'sky' };
  f.draw(ctx, 'big', 5, 6, 10, 0.5, look);
  assert.deepEqual(r.calls, [[ctx, big, 5, 6, 20, 0.5, look]]);
  assert.throws(() => f.draw(ctx, 'nope', 0, 0, 1, 0), { message: 'unknown character "nope"' });
});

test('factory drawFitted passes r unchanged while draw passes r * scale', () => {
  const f = createCharacterFactory();
  const big = base('big').scale(2).build();
  f.register(big);
  const r = rec();
  f.registerRenderer('dog', r.fn);
  const ctx = {};
  f.drawFitted(ctx, 'big', 5, 6, 10, 0.5, undefined);
  f.draw(ctx, 'big', 5, 6, 10, 0.5, undefined);
  assert.deepEqual(r.calls, [[ctx, big, 5, 6, 10, 0.5, undefined], [ctx, big, 5, 6, 20, 0.5, undefined]]);
  assert.throws(() => f.drawFitted(ctx, 'nope', 0, 0, 1, 0), { message: 'unknown character "nope"' });
});

test('default characters: five players then five creatures with the S4 data', () => {
  assert.deepEqual(characters.list({ role: 'player' }).map((c) => c.id), ['barbie', 'lula', 'milo', 'michi', 'chapo']);
  assert.deepEqual(characters.list({ role: 'creature' }).map((c) => c.id), ['rufo', 'tina', 'lumi', 'coco', 'olmo']);
  assert.deepEqual(characters.list().map((c) => c.id), ['barbie', 'lula', 'milo', 'michi', 'chapo', 'rufo', 'tina', 'lumi', 'coco', 'olmo']);
  const milo = characters.get('milo');
  assert.equal(milo.scale, 2);
  assert.equal(milo.parts.bow, 'tie');
  assert.equal(milo.defaultLook.bow, 'sky');
  assert.deepEqual(milo.description, { es: 'Rubio, el doble de grande', en: 'Big blond pup, twice the size' });
  assert.deepEqual(characters.get('barbie').description, { es: 'Maltés blanca y esponjosa', en: 'White, fluffy Maltese' });
  assert.deepEqual(characters.get('lula').description, { es: 'Casi maltés, de pelo negro', en: 'Maltese-like, with black hair' });
  assert.deepEqual(characters.get('michi').description, { es: 'Gatita atigrada, de pelo largo', en: 'Long-haired tabby cat' });
  assert.equal(characters.get('michi').scale, 1);
  assert.deepEqual(characters.get('chapo').name, { es: 'Chapó', en: 'Chapó' });
  assert.deepEqual(characters.get('chapo').description, { es: 'Pastor alemán, grandote', en: 'Big German Shepherd' });
  assert.equal(characters.get('chapo').scale, 2);
  assert.equal(characters.get('barbie').parts.bow, 'topknot');
  assert.equal(characters.get('lula').defaultLook.bow, 'violet');
  assert.deepEqual(characters.get('rufo').name, { es: 'Rufo', en: 'Rufo' });
  assert.deepEqual(characters.get('olmo').description, { es: 'búho bibliotecario', en: 'owl librarian' });
  assert.deepEqual(characters.get('lumi').description, { es: 'luciérnaga', en: 'firefly' });
  for (const c of characters.list({ role: 'creature' })) assert.equal(c.scale, 1);
});

test('every default character draws through its registered renderer', () => {
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'canvas' ? {} : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
  for (const c of characters.list()) assert.doesNotThrow(() => characters.draw(ctx, c.id, 100, 100, 40, 0.3));
});

test('to be chosen, Barbie and Lula are alike, Michi is a little smaller, Milo is bigger and Chapó the biggest', () => {
  const tall = Object.fromEntries(characters.list({ role: 'player' }).map((c) => [c.id, standing(c.id)]));
  assert.equal(tall.barbie, tall.lula);
  assert.ok(tall.michi < tall.barbie && tall.michi > tall.barbie * 0.8);
  assert.ok(tall.barbie < tall.milo * 0.85 && tall.milo < tall.chapo * 0.9, JSON.stringify(tall));
  assert.equal(tall.chapo, 1, 'he fills the room there is');
  const row = lineUp(characters.list({ role: 'player' }));
  const r = (id) => row.find((p) => p.id === id).r;
  assert.ok(r('barbie') < r('milo') && r('milo') < r('chapo'), 'on the covers too');
});

test('Barbie winks her left eye for a moment every few seconds, and nobody else does', () => {
  const eyes = (id, time) => { // the dark balls of the open eyes: [x], in the order they are drawn
    const seen = [];
    const ctx = new Proxy({}, {
      get: (t, k) => (k in t ? t[k] : k === 'ellipse' ? (...a) => { t.last = a; } : k === 'fill' ? () => { if (t.fillStyle === '#100c16' && Math.abs(t.last[2] - 4.4) < 1e-9) seen.push(Math.sign(t.last[0])); } : () => ({ addColorStop() {} })),
      set: (t, k, v) => ((t[k] = v), true),
    });
    characters.drawFitted(ctx, id, 0, 0, 40, time);
    return seen;
  };
  for (const time of [0, 1, WINK_EVERY - WINK_FOR - 0.01, WINK_EVERY]) assert.deepEqual(eyes('barbie', time), [-1, 1], `open at ${time}`);
  assert.deepEqual(eyes('barbie', WINK_EVERY - WINK_FOR / 2), [-1], 'her left eye is on the right of the picture');
  const { matchMedia } = globalThis;
  globalThis.matchMedia = (query) => ({ matches: query.includes('reduce') });
  try {
    assert.deepEqual(eyes('barbie', WINK_EVERY - WINK_FOR / 2), [-1, 1], 'not under reduced motion');
  } finally {
    globalThis.matchMedia = matchMedia;
  }
  for (const id of ['lula', 'milo', 'michi', 'chapo']) assert.deepEqual(eyes(id, WINK_EVERY - WINK_FOR / 2), [-1, 1], id);
});

test('pickLayout gives one card per player inside the area, radius = base x scale', () => {
  const area = { x: 100, y: 100, w: 800, h: 300, gap: 20 };
  for (const ids of [['barbie', 'lula'], ['barbie', 'lula', 'milo'], ['barbie', 'lula', 'milo', 'michi', 'chapo']]) {
    const players = ids.map((id) => characters.get(id));
    const cards = pickLayout(players, area);
    assert.deepEqual(cards.map((c) => c.id), ids);
    cards.forEach((c, i) => {
      assert.ok(c.x >= area.x && c.x + c.w <= area.x + area.w + 1e-9 && c.y >= area.y && c.y + c.h <= area.y + area.h + 1e-9);
      assert.equal(c.cx, c.x + c.w / 2);
      assert.equal(c.r, cards[0].r * players[i].scale / players[0].scale);
      if (i) assert.ok(c.x >= cards[i - 1].x + cards[i - 1].w + area.gap - 1e-9, 'cards do not overlap');
      assert.ok(c.r > 0);
      assert.equal(c.base * players[i].scale, c.r);
    });
    const big = Math.max(...players.map((p) => p.scale));
    const bigCard = cards.find((c) => c.r === Math.max(...cards.map((k) => k.r)));
    assert.ok(bigCard.r * FIT <= Math.min(bigCard.w, bigCard.h) + 1e-9, `largest dog fits its card (scale ${big})`);
  }
  const trio = pickLayout(['barbie', 'lula', 'milo'].map((id) => characters.get(id)), area);
  assert.equal(trio[2].r, trio[0].r * 2, 'Milo is drawn at twice Barbie');
});

const rex = (palette = { fur: '#fff' }, parts = { bow: 'tie' }) =>
  characterBuilder('rex').role('player').species('dog').name({ es: 'Rex', en: 'Rex' }).palette(palette).parts(parts).build();
const needs = ['palette.fur', 'parts.bow'];

test('a character missing a field its renderer requires is rejected at registration, naming character, field and renderer', () => {
  const f = createCharacterFactory();
  f.registerRenderer('dog', () => {}, { requires: needs });
  assert.throws(() => f.register(rex({})), { message: 'character "rex": palette.fur is required by the dog renderer' });
  assert.throws(() => f.register(rex({ fur: '#fff' }, {})), { message: 'character "rex": parts.bow is required by the dog renderer' });
  assert.throws(() => f.get('rex'), /unknown character/, 'a rejected character is not stored');
  assert.deepEqual(f.list(), []);
  const ok = rex();
  assert.equal(f.register(ok), ok);
});

test('registering a renderer rejects characters of that species registered earlier and keeps the registry intact', () => {
  const f = createCharacterFactory();
  const bad = rex({});
  f.register(bad);
  assert.throws(() => f.registerRenderer('dog', () => {}, { requires: needs }), { message: 'character "rex": palette.fur is required by the dog renderer' });
  assert.throws(() => f.draw({}, 'rex', 0, 0, 1, 0), /no renderer for species "dog"/, 'the failed renderer was not registered');
  assert.deepEqual(f.list(), [bad]);
  const other = characterBuilder('owl1').role('creature').species('owl').name({ es: 'O', en: 'O' }).build();
  f.register(other);
  assert.doesNotThrow(() => f.registerRenderer('owl', () => {}, { requires: [] }));
});

test('creature species are explicit, not copied from the id', () => {
  const species = Object.fromEntries(characters.list({ role: 'creature' }).map((c) => [c.id, c.species]));
  assert.deepEqual(species, { rufo: 'hedgehog', tina: 'turtle', lumi: 'firefly', coco: 'rabbit', olmo: 'owl' });
  assert.deepEqual(characters.list({ role: 'player' }).map((c) => c.species), ['dog', 'dog', 'dog', 'cat', 'dog']);
});
