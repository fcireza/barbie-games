import test from 'node:test';
import assert from 'node:assert/strict';
import { createWardrobe } from '../src/game/paw-wardrobe/logic.js';
import { LOOK_OPTIONS, defaultLook, saveLook, saveDog, loadLook, loadDog } from '../src/game/look.js';
import { characters } from '../src/game/characters/index.js';
import { es, en } from '../src/game/paw-wardrobe/strings.js';

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
}
const throwing = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };

test('initial state comes from loadDog and loadLook', () => {
  const s = fakeStorage();
  saveDog(s, 'lula');
  saveLook(s, 'lula', { ...defaultLook('lula'), wings: 'gold', collar: 'bell' });
  const w = createWardrobe(s);
  assert.equal(w.dog, 'lula');
  assert.deepEqual(w.look, { bow: 'violet', wings: 'gold', collar: 'bell', accessory: 'none' });
  assert.equal(w.dirty, false);
});

test('initial state with no or throwing storage is the default barbie look', () => {
  for (const st of [null, throwing]) {
    const w = createWardrobe(st);
    assert.equal(w.dog, 'barbie');
    assert.deepEqual(w.look, defaultLook('barbie'));
    assert.equal(w.dirty, false);
  }
});

test('select accepts every option of every group and stores it at once', () => {
  for (const [group, ids] of Object.entries(LOOK_OPTIONS)) {
    for (const id of ids) {
      const s = fakeStorage();
      const w = createWardrobe(s);
      assert.equal(w.select(group, id), true);
      assert.equal(w.look[group], id);
      assert.equal(w.dirty, false);
      assert.equal(loadLook(s, 'barbie')[group], id);
    }
  }
});

test('select rejects unknown groups and ids without changing state', () => {
  const w = createWardrobe(fakeStorage());
  const before = w.look;
  assert.equal(w.select('bow', 'neon'), false);
  assert.equal(w.select('hat', 'pink'), false);
  assert.equal(w.select('__proto__', 'pink'), false);
  assert.deepEqual(w.look, before);
  assert.equal(w.dirty, false);
});

test('look getter returns a copy', () => {
  const w = createWardrobe(fakeStorage());
  w.look.bow = 'gold';
  assert.equal(w.look.bow, 'pink');
});

test('reset restores defaultLook of the current dog and stores it', () => {
  const s = fakeStorage();
  const w = createWardrobe(s);
  w.select('wings', 'rose');
  w.reset();
  assert.deepEqual(w.look, defaultLook('barbie'));
  assert.equal(w.dirty, false);
  assert.deepEqual(loadLook(s, 'barbie'), defaultLook('barbie'));
  assert.deepEqual(JSON.parse(s.data['rainbow-paws-look-barbie']), defaultLook('barbie'));
  assert.equal(createWardrobe(s).look.wings, defaultLook('barbie').wings, 'leaving after a reset keeps the reset');
});

test('save writes exactly the edited look under rainbow-paws-look-<kind> and clears dirty', () => {
  const s = fakeStorage();
  const w = createWardrobe(s);
  w.select('bow', 'gold');
  w.select('accessory', 'glasses');
  assert.equal(w.save(), true);
  assert.equal(w.dirty, false);
  assert.deepEqual(JSON.parse(s.data['rainbow-paws-look-barbie']), { bow: 'gold', wings: 'rainbow', collar: 'none', accessory: 'glasses' });
  assert.equal('rainbow-paws-look-lula' in s.data, false);
  assert.deepEqual(loadLook(s, 'barbie'), w.look);
});

test('setDog loads that dog look and saves the dog; the edits made before were already stored', () => {
  const s = fakeStorage();
  saveLook(s, 'lula', { ...defaultLook('lula'), collar: 'stars' });
  const w = createWardrobe(s);
  w.select('bow', 'mint');
  assert.equal(w.setDog('lula'), true);
  assert.equal(w.dog, 'lula');
  assert.deepEqual(w.look, { bow: 'violet', wings: 'rainbow', collar: 'stars', accessory: 'none' });
  assert.equal(w.dirty, false);
  assert.equal(loadDog(s), 'lula');
  assert.equal(loadLook(s, 'barbie').bow, 'mint', 'the edit of the dog left behind stays');
  assert.equal(w.dirty, false);
});

test('setDog rejects unknown dogs', () => {
  const w = createWardrobe(fakeStorage());
  assert.equal(w.setDog('rex'), false);
  assert.equal(w.dog, 'barbie');
});

test('a storage that throws reports save failure and keeps state', () => {
  const w = createWardrobe(throwing);
  w.select('wings', 'sky');
  assert.equal(w.save(), false);
  assert.equal(w.look.wings, 'sky');
  assert.equal(w.dirty, true);
  assert.equal(w.setDog('lula'), true);
  assert.equal(w.dog, 'lula');
});

test('save with no storage reports failure', () => {
  const w = createWardrobe(null);
  assert.equal(w.save(), false);
});

test('strings name every option, dog and control in both languages', () => {
  for (const { game } of [es, en]) {
    assert.ok(game.title);
    for (const k of ['save', 'reset', 'saved', 'unsaved', 'noStorage', 'previewLabel']) assert.ok(game[k], k);
    for (const [group, ids] of Object.entries(LOOK_OPTIONS)) {
      assert.ok(game.groups[group], group);
      for (const id of ids) assert.ok(game.options[group][id], `${group}.${id}`);
    }
  }
});

test('dog labels come from the character definitions, not from the strings', () => {
  for (const { game } of [es, en]) assert.equal(Object.hasOwn(game, 'dogs'), false);
});

test('texts that list the dogs name Barbie, Lula, Milo, Michi and Chapó', () => {
  assert.match(es.card, /Barbie, Lula, Milo, Michi y Chapó/);
  assert.match(es.howTo, /Barbie, Lula, Milo, Michi o Chapó/);
  assert.match(en.card, /Barbie, Lula, Milo, Michi and Chapó/);
  assert.match(en.howTo, /Barbie, Lula, Milo, Michi or Chapó/);
  assert.deepEqual(characters.list({ role: 'player' }).map((c) => c.name.es), ['Barbie', 'Lula', 'Milo', 'Michi', 'Chapó']);
});

test('milo can be selected, edited, saved and loaded with his own look', () => {
  const s = fakeStorage();
  const w = createWardrobe(s);
  assert.equal(w.setDog('milo'), true);
  assert.equal(w.dog, 'milo');
  assert.deepEqual(w.look, defaultLook('milo'));
  assert.equal(loadDog(s), 'milo');
  w.select('collar', 'bell');
  assert.equal(w.save(), true);
  assert.deepEqual(JSON.parse(s.data['rainbow-paws-look-milo']), { ...defaultLook('milo'), collar: 'bell' });
  assert.equal('rainbow-paws-look-barbie' in s.data, false);
  const again = createWardrobe(s);
  assert.equal(again.dog, 'milo');
  assert.equal(again.look.collar, 'bell');
  w.reset();
  assert.deepEqual(w.look, defaultLook('milo'));
});

test('the preview pauses and resumes; repeating either changes nothing', () => {
  const w = createWardrobe(fakeStorage());
  assert.equal(w.paused, false);
  assert.equal(w.pause(), true);
  assert.equal(w.paused, true);
  assert.equal(w.pause(), false);
  assert.equal(w.resume(), true);
  assert.equal(w.paused, false);
  assert.equal(w.resume(), false);
});

test('pausing the preview leaves the options usable', () => {
  const w = createWardrobe(fakeStorage());
  w.pause();
  assert.equal(w.select('bow', 'gold'), true);
  assert.equal(w.look.bow, 'gold');
});

// ---- feedback rules ----
import { effectProgress, popScale, swapAlpha, burstParticle, chipLeft, captionFor, fillDog, BURST_COUNT } from '../src/game/paw-wardrobe/logic.js';

test('effectProgress is null before the start, at the end and for bad input, and runs 0..1 in between', () => {
  assert.equal(effectProgress(1, 0.9, 0.5), null);
  assert.equal(effectProgress(1, 1.5, 0.5), null);
  assert.equal(effectProgress(1, 2, 0.5), null);
  assert.equal(effectProgress(1, 1, 0.5), 0);
  assert.ok(Math.abs(effectProgress(1, 1.25, 0.5) - 0.5) < 1e-9);
  for (const bad of [[NaN, 1, 1], [1, Infinity, 1], [1, 2, 0], [1, 2, -1]]) assert.equal(effectProgress(...bad), null);
});

test('popScale starts big, overshoots under 1 and settles at exactly 1; no effect means 1', () => {
  assert.equal(popScale(null), 1);
  assert.equal(popScale(undefined), 1);
  assert.ok(Math.abs(popScale(0) - 1.1) < 1e-9);
  assert.equal(popScale(1), 1);
  assert.ok(popScale(0.4) < 1);
  for (let t = 0; t <= 1; t += 0.05) assert.ok(popScale(t) > 0.9 && popScale(t) <= 1.1 + 1e-9);
});

test('swapAlpha fades the new character in from 0 to 1 and is 1 without a swap', () => {
  assert.equal(swapAlpha(null), 1);
  assert.equal(swapAlpha(0), 0);
  assert.equal(swapAlpha(1), 1);
  assert.ok(swapAlpha(0.5) > 0.5 && swapAlpha(0.5) < 1);
});

test('burstParticle flies outward, shrinks and fades, on a different angle per sparkle', () => {
  const start = burstParticle(0, 0);
  const end = burstParticle(0, 0.99);
  assert.equal(start.x, 0);
  assert.equal(start.alpha, 1);
  assert.ok(Math.hypot(end.x, end.y) > 100);
  assert.ok(end.alpha < 0.05 && end.size < start.size);
  const spots = new Set(Array.from({ length: BURST_COUNT }, (_, i) => `${burstParticle(i, 0.5).x.toFixed(2)},${burstParticle(i, 0.5).y.toFixed(2)}`));
  assert.equal(spots.size, BURST_COUNT);
});

test('chipLeft centres the chip, keeps it out of the reserved right strip and never leaves the left edge', () => {
  assert.equal(chipLeft(960, 300), 330);
  assert.equal(chipLeft(960, 300, 100), 330);
  assert.equal(chipLeft(960, 300, 384), 264);
  assert.equal(chipLeft(960, 300, 384) + 300 <= 960 - 384, true);
  assert.equal(chipLeft(300, 400, 120), 12);
});

test('captionFor joins group and option; missing labels give null; fillDog fills the dog name', () => {
  assert.equal(captionFor('Bow', 'Violet'), 'Bow: Violet');
  assert.equal(captionFor('Bow', undefined), null);
  assert.equal(captionFor('', 'Violet'), null);
  assert.equal(fillDog('Reset: {dog} is back', 'Lula'), 'Reset: Lula is back');
});

test('the reset message names the dog in both languages', () => {
  for (const g of [es.game, en.game]) assert.match(g.resetDone, /\{dog\}/);
});

// ---- Unit C: every change is stored as it is made; Save confirms; sounds (S6, S12) ----
test('leaving without Save keeps the look: a new wardrobe on the same storage shows every change', () => {
  const s = fakeStorage();
  const w = createWardrobe(s);
  w.select('bow', 'gold');
  w.select('collar', 'bell');
  w.select('accessory', 'scarf');
  const again = createWardrobe(s);
  assert.deepEqual(again.look, { ...defaultLook('barbie'), bow: 'gold', collar: 'bell', accessory: 'scarf' });
  assert.deepEqual(JSON.parse(s.data['rainbow-paws-look-barbie']), again.look, 'same key, same format as Save');
});

test('a change that storage refuses stays on screen, is not lost silently and is stored once storage works again', () => {
  const s = fakeStorage();
  let broken = true;
  const flaky = { getItem: (k) => s.getItem(k), setItem: (k, v) => { if (broken) throw new Error('full'); s.setItem(k, v); } };
  const w = createWardrobe(flaky);
  assert.equal(w.select('wings', 'gold'), true);
  assert.equal(w.look.wings, 'gold');
  assert.equal(w.dirty, true, 'the screen can say it was not stored');
  assert.equal('rainbow-paws-look-barbie' in s.data, false);
  broken = false;
  assert.equal(w.save(), true);
  assert.equal(w.dirty, false);
  assert.equal(loadLook(s, 'barbie').wings, 'gold');
  broken = true;
  w.select('bow', 'mint');
  broken = false;
  w.select('collar', 'stars');
  assert.deepEqual(loadLook(s, 'barbie'), w.look, 'the next stored change carries the earlier one');
  assert.equal(w.dirty, false);
});

test('a rejected option writes nothing', () => {
  const s = fakeStorage();
  const w = createWardrobe(s);
  assert.equal(w.select('bow', 'neon'), false);
  assert.deepEqual(s.data, {});
});

test('reset on a dog that cannot store reports it through dirty and still shows the original look', () => {
  const w = createWardrobe(throwing);
  w.select('bow', 'gold');
  w.reset();
  assert.deepEqual(w.look, defaultLook('barbie'));
  assert.equal(w.dirty, true);
});

test('Save after a stored change is still a happy confirmation and writes the same look', () => {
  const s = fakeStorage();
  const w = createWardrobe(s);
  w.select('bow', 'sky');
  const before = s.data['rainbow-paws-look-barbie'];
  assert.equal(w.save(), true);
  assert.equal(s.data['rainbow-paws-look-barbie'], before);
});

test('sounds follow what the rules report: pick for a change, match for a Save that worked, step for Reset', async () => {
  const { wardrobeSound } = await import('../src/game/paw-wardrobe/logic.js');
  assert.equal(wardrobeSound('select', true), 'pick');
  assert.equal(wardrobeSound('select', false), null, 'a rejected option is silent');
  assert.equal(wardrobeSound('dog', true), 'pick');
  assert.equal(wardrobeSound('dog', false), null);
  assert.equal(wardrobeSound('save', true), 'match');
  assert.equal(wardrobeSound('save', false), null, 'a Save that failed is not a celebration');
  assert.equal(wardrobeSound('reset', true), 'step');
  assert.equal(wardrobeSound('reset', false), 'step', 'the look went back even if it could not be stored');
  assert.equal(wardrobeSound('nothing', true), null);
});

test('texts no longer ask to save: changes keep by themselves, and the reset note does not say "save to keep"', () => {
  for (const [lang, { game, howTo, controls, controlsTouch }, saveWord] of [['es', es, /guard[aá]/i], ['en', en, /save/i]]) {
    assert.doesNotMatch(game.resetDone, saveWord, `${lang} resetDone`);
    assert.doesNotMatch(game.unsaved, /^(Cambios sin guardar\.|Unsaved changes\.)$/, `${lang} unsaved was true before autosave`);
    assert.ok(game.autosaved, `${lang} autosaved`);
    assert.ok(game.autosaved.length > 0 && game.autosaved !== game.unsaved);
    for (const text of [howTo, controls, controlsTouch]) assert.doesNotMatch(text, /Guardá el look|Save the look|Guardar conserva|Save keeps/, `${lang}: ${text}`);
  }
  assert.match(es.howTo, /solo/);
  assert.match(en.howTo, /by themselves|automatically/);
});
