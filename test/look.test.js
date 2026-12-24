import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getStorage, LOOK_OPTIONS, DOGS, defaultLook, parseLook, loadLook, loadLooks, saveLook, loadDog, saveDog } from '../src/game/look.js';
import { characters } from '../src/game/characters/index.js';

const fakeStorage = () => {
  const data = new Map();
  return { data, getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => void data.set(k, String(v)) };
};
const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };

test('LOOK_OPTIONS lists the ids of every option group', () => {
  assert.deepEqual(LOOK_OPTIONS, {
    bow: ['pink', 'violet', 'sky', 'mint', 'gold'],
    wings: ['rainbow', 'sky', 'rose', 'gold', 'none'],
    collar: ['none', 'pearls', 'hearts', 'stars', 'bell'],
    accessory: ['none', 'flowerCrown', 'starClip', 'scarf', 'glasses', 'sweater'],
  });
});

test('defaultLook gives each dog its own bow', () => {
  assert.deepEqual(defaultLook('barbie'), { bow: 'pink', wings: 'rainbow', collar: 'none', accessory: 'none' });
  assert.deepEqual(defaultLook('lula'), { bow: 'violet', wings: 'rainbow', collar: 'none', accessory: 'none' });
  assert.deepEqual(defaultLook('other'), defaultLook('barbie'));
});

test('DOGS and defaultLook come from the character definitions', () => {
  assert.deepEqual(DOGS, ['barbie', 'lula', 'milo', 'michi', 'chapo']);
  assert.deepEqual(DOGS, characters.list({ role: 'player' }).map((c) => c.id));
  for (const id of DOGS) assert.deepEqual(defaultLook(id), characters.get(id).defaultLook);
  assert.equal(defaultLook('milo').bow, 'sky');
  const look = defaultLook('milo');
  look.bow = 'gold';
  assert.equal(defaultLook('milo').bow, 'sky', 'each call returns a fresh object');
});

test('loadLooks returns the validated look of every player, and Milo is saved like the others', () => {
  const s = fakeStorage();
  assert.deepEqual(loadLooks(s), { barbie: defaultLook('barbie'), lula: defaultLook('lula'), milo: defaultLook('milo'), michi: defaultLook('michi'), chapo: defaultLook('chapo') });
  const look = { bow: 'gold', wings: 'rose', collar: 'hearts', accessory: 'scarf' };
  assert.equal(saveLook(s, 'milo', look), true);
  assert.deepEqual([...s.data.keys()], ['rainbow-paws-look-milo']);
  assert.deepEqual(loadLooks(s).milo, look);
  assert.equal(saveDog(s, 'milo'), true);
  assert.equal(loadDog(s), 'milo');
  assert.deepEqual(loadLooks(throwing), { barbie: defaultLook('barbie'), lula: defaultLook('lula'), milo: defaultLook('milo'), michi: defaultLook('michi'), chapo: defaultLook('chapo') });
});

test('parseLook keeps a valid look, from an object or from JSON', () => {
  const look = { bow: 'mint', wings: 'gold', collar: 'bell', accessory: 'glasses' };
  assert.deepEqual(parseLook(look, 'lula'), look);
  assert.deepEqual(parseLook(JSON.stringify(look), 'lula'), look);
});

test('parseLook falls back per field and never throws', () => {
  assert.deepEqual(parseLook({ bow: 'sky', wings: 'neon', collar: 7, extra: 1 }, 'lula'), { bow: 'sky', wings: 'rainbow', collar: 'none', accessory: 'none' });
  for (const bad of ['{not json', '', null, undefined, 42, [], '[1]', 'null', { __proto__: { bow: 'gold' } }, { bow: { toString() { throw new Error('x'); } } }]) {
    assert.deepEqual(parseLook(bad, 'barbie'), defaultLook('barbie'));
  }
  assert.equal(parseLook({ bow: 'toString', wings: 'constructor' }, 'barbie').bow, 'pink');
});

test('saveLook then loadLook round-trips under rainbow-paws-look-<kind>', () => {
  const s = fakeStorage();
  const look = { bow: 'gold', wings: 'rose', collar: 'hearts', accessory: 'scarf' };
  assert.equal(saveLook(s, 'lula', look), true);
  assert.deepEqual([...s.data.keys()], ['rainbow-paws-look-lula']);
  assert.deepEqual(loadLook(s, 'lula'), look);
  assert.deepEqual(loadLook(s, 'barbie'), defaultLook('barbie'));
});

test('loadLook validates what it reads', () => {
  const s = fakeStorage();
  s.data.set('rainbow-paws-look-barbie', '{"bow":"mint","wings":"zzz"}');
  assert.deepEqual(loadLook(s, 'barbie'), { bow: 'mint', wings: 'rainbow', collar: 'none', accessory: 'none' });
  s.data.set('rainbow-paws-look-barbie', 'garbage');
  assert.deepEqual(loadLook(s, 'barbie'), defaultLook('barbie'));
});

test('saveLook never writes rejected values', () => {
  const s = fakeStorage();
  saveLook(s, 'barbie', { bow: 'neon', wings: 'sky', collar: 'none', accessory: 'none' });
  assert.deepEqual(JSON.parse(s.data.get('rainbow-paws-look-barbie')), { bow: 'pink', wings: 'sky', collar: 'none', accessory: 'none' });
  assert.equal(saveLook(s, 'cat', defaultLook('barbie')), false);
  assert.deepEqual([...s.data.keys()], ['rainbow-paws-look-barbie']);
});

test('missing or throwing storage falls back to defaults without throwing', () => {
  for (const storage of [throwing, undefined, null, {}]) {
    assert.deepEqual(loadLook(storage, 'lula'), defaultLook('lula'));
    assert.equal(loadDog(storage), 'barbie');
    assert.equal(saveLook(storage, 'lula', defaultLook('lula')), false);
    assert.equal(saveDog(storage, 'lula'), false);
  }
});

test('loadDog defaults to barbie and round-trips under rainbow-paws-dog', () => {
  const s = fakeStorage();
  assert.equal(loadDog(s), 'barbie');
  assert.equal(saveDog(s, 'lula'), true);
  assert.equal(s.data.get('rainbow-paws-dog'), 'lula');
  assert.equal(loadDog(s), 'lula');
});

test('saveDog rejects unknown dogs and loadDog ignores a bad stored value', () => {
  const s = fakeStorage();
  assert.equal(saveDog(s, 'cat'), false);
  assert.equal(s.data.size, 0);
  s.data.set('rainbow-paws-dog', 'cat');
  assert.equal(loadDog(s), 'barbie');
});

test('getStorage returns null instead of throwing when the browser blocks localStorage', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
    assert.equal(getStorage(), null);
    const fake = { getItem() { return null; }, setItem() {} };
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: fake });
    assert.equal(getStorage(), fake);
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had);
    else delete globalThis.localStorage;
  }
});
