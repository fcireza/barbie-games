// The two choices that are free from the start: no wings, and the fleece sweater.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawDogCharacter, drawWings, drawNeckWear, drawHeadWear } from '../src/game/dog.js';
import { characters } from '../src/game/characters/index.js';
import { LOOK_OPTIONS, defaultLook, parseLook } from '../src/game/look.js';
import { FREE, PIECES, THEMES } from '../src/game/style-chests/data.js';
import { newState, ownedBySlot, performShow, rollChest, scoreLook, collectionProgress } from '../src/game/style-chests/logic.js';
import { sanitize } from '../src/game/style-chests/save.js';
import { createRig } from '../src/game/pet-home/rig.js';
import { SHEETS, sheetOf, loadWorn } from '../src/game/pets/sheet.js';
import { loadDriver } from '../src/game/kart-racer/drivers.js';
import * as es from '../src/game/paw-wardrobe/strings.js';

const PLAYERS = characters.list({ role: 'player' }).map((c) => c.id);
const RAINBOW_WING = 'rgba(255,170,230,0.45)';
const FLEECE = '#ff9fcb';

function recorder() {
  const calls = [];
  const grad = { addColorStop: (...a) => calls.push(['stop', ...a]) };
  const ctx = new Proxy({}, {
    get: (_, p) => (...a) => { calls.push([p, ...a]); return /^create/.test(p) ? grad : p === 'measureText' ? { width: 1 } : undefined; },
    set: (_, p, v) => { calls.push(['set', p, v]); return true; },
  });
  return { calls, ctx, has: (value) => calls.some((c) => c.includes(value)) };
}
const drawn = (id, look) => {
  const r = recorder();
  drawDogCharacter(r.ctx, characters.get(id), 100, 100, 60, 1.5, look);
  return r;
};

test('look: no wings and the sweater are choices of the shared look, and the default looks do not change', () => {
  assert.ok(LOOK_OPTIONS.wings.includes('none') && LOOK_OPTIONS.accessory.includes('sweater'));
  for (const id of PLAYERS) {
    assert.deepEqual([defaultLook(id).wings, defaultLook(id).accessory], ['rainbow', 'none']);
    assert.deepEqual(parseLook({ wings: 'none', accessory: 'sweater' }, id), { ...defaultLook(id), wings: 'none', accessory: 'sweater' });
  }
});

test('drawn dogs: without wings no wing is painted; wings stay on otherwise', () => {
  for (const id of PLAYERS) {
    assert.equal(drawn(id, { ...defaultLook(id), wings: 'none' }).has(RAINBOW_WING), false, id);
    assert.equal(drawn(id, defaultLook(id)).has(RAINBOW_WING), true, id);
    assert.equal(drawn(id, undefined).has(RAINBOW_WING), true, id);
  }
  const over = recorder(); // the wings painted over the 3D pictures
  drawWings(over.ctx, 60, { wings: 'none' });
  assert.equal(over.calls.length, 0);
});

test('drawn dogs: the sweater is painted on the three dogs and only when worn, and nothing of it over a 3D picture', () => {
  for (const id of PLAYERS) {
    assert.equal(drawn(id, { ...defaultLook(id), accessory: 'sweater' }).has(FLEECE), true, id);
    assert.equal(drawn(id, defaultLook(id)).has(FLEECE), false, id);
  }
  const over = recorder();
  drawNeckWear(over.ctx, 60, { collar: 'none', accessory: 'sweater' });
  drawHeadWear(over.ctx, 60, { accessory: 'sweater' });
  assert.equal(over.calls.length, 0, 'the picture of a 3D dog already wears it');
});

test('style chests: the free choices are owned from the start and stay out of the chests, the count and the score', () => {
  assert.deepEqual(FREE, { wings: ['none'], accessory: ['sweater'] });
  const s = newState('barbie');
  assert.deepEqual(ownedBySlot(s).wings, ['rainbow', 'none']);
  assert.deepEqual(ownedBySlot(s).accessory, ['none', 'sweater']);
  assert.ok(!PIECES.some((p) => p.id === 'wings:none' || p.id === 'accessory:sweater'));
  assert.equal(PIECES.length, 21);
  assert.deepEqual(collectionProgress(s), { owned: 0, total: 21 });
  const plain = { bow: 'pink', wings: 'rainbow', collar: 'none', accessory: 'none' };
  const free = { ...plain, wings: 'none', accessory: 'sweater' };
  for (const t of THEMES) assert.deepEqual(scoreLook(free, t.id), scoreLook(plain, t.id), t.id);
  const show = performShow(s, 'playa', free);
  assert.equal(show.error, undefined);
  assert.deepEqual([show.score, show.stars, show.ticketsEarned], [0, 1, 1]);
  for (let i = 0; i < 30; i += 1) {
    const roll = rollChest({ ...s, tickets: 5 }, () => i / 30);
    assert.ok(PIECES.includes(roll.piece));
  }
  assert.deepEqual(sanitize({ v: 1, owned: ['wings:none', 'accessory:sweater'] }).owned, []);
});

test('strings: the new choices are named in rioplatense Spanish and English', () => {
  assert.deepEqual([es.es.game.options.wings.none, es.es.game.options.accessory.sweater], ['Sin alas', 'Buzo polar']);
  assert.deepEqual([es.en.game.options.wings.none, es.en.game.options.accessory.sweater], ['No wings', 'Fleece sweater']);
});

// A page whose pictures arrive when the test says so.
function fakePictures() {
  const asked = [];
  globalThis.document = { getElementById: () => ({ dataset: { art: '/pets/barbie.webp' } }) };
  globalThis.Image = class {
    decode() {
      return new Promise((resolve, reject) => asked.push({ image: this, src: this.src, arrive: resolve, fail: reject }));
    }
  };
  const names = () => asked.map((a) => a.src.replace('/pets/', ''));
  return { asked, names, get: (name) => asked[names().indexOf(name)] };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('pictures: the sweater is asked for only when worn, the plain one stands in until it arrives or if it never does', async () => {
  const page = fakePictures();
  const worn = { accessory: 'sweater' };
  sheetOf('milo', { accessory: 'glasses' });
  sheetOf('milo');
  assert.deepEqual(page.names(), ['milo.webp']);
  assert.equal(sheetOf('milo', worn), null);
  assert.deepEqual(page.names(), ['milo.webp', 'milo-sweater.webp']);
  page.get('milo.webp').arrive();
  await settle();
  assert.equal(sheetOf('milo', worn), page.get('milo.webp').image);
  page.get('milo-sweater.webp').arrive();
  await settle();
  assert.equal(sheetOf('milo', worn), page.get('milo-sweater.webp').image);
  assert.equal(sheetOf('milo'), page.get('milo.webp').image);

  sheetOf('lula', worn);
  page.get('lula-sweater.webp').fail(new Error('404'));
  page.get('lula.webp').arrive();
  await settle();
  assert.equal(sheetOf('lula', worn), page.get('lula.webp').image);
});

test('pictures: a driver in a sweater downloads only that one, and the plain one when it is missing', async () => {
  const page = fakePictures();
  const dressed = loadWorn('barbie', 'drive-', { accessory: 'sweater' });
  assert.deepEqual(page.names(), ['drive-barbie-sweater.webp']);
  page.asked[0].arrive();
  assert.equal(await dressed, page.asked[0].image);

  const missing = loadWorn('lula', 'drive-', { accessory: 'sweater' });
  page.get('drive-lula-sweater.webp').fail(new Error('404'));
  await settle();
  page.get('drive-lula.webp').arrive();
  assert.equal(await missing, page.get('drive-lula.webp').image);

  const before = page.asked.length;
  assert.equal(await loadDriver('michi', { accessory: 'sweater' }), null);
  assert.equal(sheetOf('michi', { accessory: 'sweater' }), null);
  assert.equal(page.asked.length, before, 'a pet without a 3D model asks for no picture');

  const plain = loadDriver('coco', { accessory: 'none' });
  page.get('drive-coco.webp').arrive();
  assert.equal(await plain, page.get('drive-coco.webp').image);
  assert.ok(!page.names().includes('drive-coco-sweater.webp'));
});

test('rig: the baked pictures are painted again when the sweater arrives', () => {
  let sheet = 'plain';
  const painted = [];
  const screen = recorder();
  const rig = createRig({
    art: (dog, look) => (look?.accessory === 'sweater' ? sheet : 'plain'),
    makeCanvas: () => ({ getContext: () => new Proxy({}, { get: (_, p) => (...a) => { if (p === 'drawImage') painted.push(a[0]); return { addColorStop() {} }; }, set: () => true }) }),
  });
  const opts = { dog: 'barbie', look: { accessory: 'sweater' }, pose: 'idle', reduced: true };
  rig.drawPet(screen.ctx, opts, 100, 100, 60);
  assert.equal(painted.filter((s) => s === 'dressed').length, 0);
  sheet = 'dressed';
  rig.drawPet(screen.ctx, opts, 100, 100, 60);
  assert.ok(painted.includes('dressed'));
  const count = painted.length;
  rig.drawPet(screen.ctx, opts, 100, 100, 60);
  assert.equal(painted.length, count, 'and then kept');
});

test('pictures: the three dogs have both sweater pictures', async () => {
  const { stat } = await import('node:fs/promises');
  for (const name of Object.keys(SHEETS).flatMap((id) => [`${id}-sweater.webp`, `drive-${id}-sweater.webp`])) {
    assert.ok((await stat(new URL(`../src/assets/pets/${name}`, import.meta.url))).size > 1000, name);
  }
});
