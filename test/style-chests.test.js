import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_OPTIONS } from '../src/game/look.js';
import { SLOTS, DEFAULTS, RARITIES, PIECES, THEMES, ODDS, PITY, BRILLOS, BRILLOS_PER_TICKET, START_TICKETS, STAR_THRESHOLDS } from '../src/game/style-chests/data.js';
import { newState, canOpen, rollChest, ownedBySlot, collectionProgress, scoreLook, starsFor, performShow, nextTheme, isComplete } from '../src/game/style-chests/logic.js';
import { createSave, KEY } from '../src/game/style-chests/save.js';

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };
const deepFreeze = (o) => { Object.values(o).forEach((v) => typeof v === 'object' && v && deepFreeze(v)); return Object.freeze(o); };
const full = () => ({ ...newState('barbie'), owned: PIECES.map((p) => p.id) });
const defaultLook = () => ({ ...DEFAULTS });
const bestLook = (state) => Object.fromEntries(SLOTS.map((s) => [s, ownedBySlot(state)[s].at(-1)]));
const memoryStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

test('data: pieces are exactly the non-default look options, each with a known rarity', () => {
  const expected = SLOTS.flatMap((s) => LOOK_OPTIONS[s].filter((o) => o !== DEFAULTS[s]).map((o) => `${s}:${o}`));
  assert.deepEqual(PIECES.map((p) => p.id), expected);
  assert.equal(PIECES.length, 15);
  for (const p of PIECES) assert.ok(RARITIES.includes(p.rarity), `${p.id} has no rarity`);
  const n = (r) => PIECES.filter((p) => p.rarity === r).length;
  assert.deepEqual([n('common'), n('rare'), n('magic')], [8, 5, 2]);
  assert.deepEqual(Object.keys(LOOK_OPTIONS), SLOTS);
  assert.equal(ODDS.common + ODDS.rare + ODDS.magic, 100);
  assert.deepEqual([PITY.rare, PITY.magic, BRILLOS_PER_TICKET, START_TICKETS], [7, 20, 5, 5]);
  assert.deepEqual(BRILLOS, { common: 1, rare: 3, magic: 6 });
  assert.deepEqual(STAR_THRESHOLDS, { two: 5, three: 9 });
});

test('data: 6 themes whose likes are real non-default options', () => {
  assert.deepEqual(THEMES.map((t) => t.id), ['fiesta', 'playa', 'nieve', 'jardin', 'noche', 'arcoiris']);
  for (const t of THEMES) for (const s of SLOTS) {
    assert.ok(t.likes[s].length > 0);
    for (const o of t.likes[s]) assert.ok(LOOK_OPTIONS[s].includes(o) && o !== DEFAULTS[s], `${t.id} ${s} ${o}`);
  }
});

test('newState: 5 tickets, empty collection, unknown dog falls back to barbie', () => {
  const s = newState('milo');
  assert.equal(s.tickets, 5);
  assert.deepEqual([s.owned, s.brillos, s.pityRare, s.pityMagic, s.dog], [[], 0, 0, 0, 'milo']);
  assert.deepEqual(Object.keys(s.stars), THEMES.map((t) => t.id));
  assert.equal(newState('cat').dog, 'barbie');
});

test('rollChest is deterministic for a seeded random and spends one ticket', () => {
  const a = rollChest(newState('barbie'), seeded(7));
  const b = rollChest(newState('barbie'), seeded(7));
  assert.deepEqual(a, b);
  assert.equal(a.state.tickets, START_TICKETS - 1);
  assert.deepEqual(a.state.owned, [a.piece.id]);
  assert.equal(a.duplicate, false);
  assert.equal(a.rarity, a.piece.rarity);
});

test('cannot open with 0 tickets: same state, no piece', () => {
  const s = { ...newState('barbie'), tickets: 0 };
  assert.equal(canOpen(s), false);
  const r = rollChest(s, seeded());
  assert.equal(r.state, s);
  assert.equal(r.piece, null);
  assert.equal(r.error, 'no-tickets');
  assert.equal(canOpen(newState('barbie')), true);
});

test('odds: 20000 rolls land within 3 points of 70/25/5 when pity cannot interfere', () => {
  const random = seeded(42);
  const hits = { common: 0, rare: 0, magic: 0 };
  const N = 20000;
  for (let i = 0; i < N; i += 1) hits[rollChest({ ...newState('barbie'), tickets: 5 }, random).rarity] += 1;
  for (const r of RARITIES) assert.ok(Math.abs((hits[r] / N) * 100 - ODDS[r]) < 3, `${r}: ${hits[r] / N}`);
});

test('pity: the 7th chest is at least rare after 6 commons; the 20th is magic after 19 without one', () => {
  let s = { ...newState('barbie'), tickets: 100 };
  for (let i = 0; i < 6; i += 1) {
    const r = rollChest(s, () => 0);
    assert.equal(r.rarity, 'common');
    assert.equal(r.pityTriggered, null);
    s = r.state;
  }
  assert.equal(s.pityRare, 6);
  const seventh = rollChest(s, () => 0);
  assert.notEqual(seventh.rarity, 'common');
  assert.equal(seventh.pityTriggered, 'rare');
  assert.equal(seventh.state.pityRare, 0);

  // 19 chests without magic (rares allowed, never magic), then the 20th is magic.
  s = { ...newState('barbie'), tickets: 100 };
  for (let i = 0; i < 19; i += 1) {
    const r = rollChest(s, seq(0.8, 0));
    assert.notEqual(r.rarity, 'magic');
    s = r.state;
  }
  assert.equal(s.pityMagic, 19);
  const twentieth = rollChest(s, () => 0);
  assert.equal(twentieth.rarity, 'magic');
  assert.equal(twentieth.pityTriggered, 'magic');
  assert.deepEqual([twentieth.state.pityMagic, twentieth.state.pityRare], [0, 0]);
});

test('pity counters: a natural rare resets only the rare counter', () => {
  const s = { ...newState('barbie'), pityRare: 3, pityMagic: 3 };
  const r = rollChest(s, seq(0.8, 0));
  assert.equal(r.rarity, 'rare');
  assert.deepEqual([r.state.pityRare, r.state.pityMagic], [0, 4]);
});

test('duplicates give brillos and every 5 brillos become a ticket', () => {
  const s = { ...full(), tickets: 3, brillos: 3 };
  const common = rollChest(s, seq(0, 0));
  assert.equal(common.rarity, 'common');
  assert.equal(common.duplicate, true);
  assert.equal(common.brillosGained, 1);
  assert.equal(common.ticketsFromBrillos, 0);
  assert.deepEqual([common.state.brillos, common.state.tickets], [4, 2]);
  const rare = rollChest({ ...s, brillos: 4 }, seq(0.8, 0));
  assert.equal(rare.brillosGained, 3);
  assert.equal(rare.ticketsFromBrillos, 1);
  assert.deepEqual([rare.state.brillos, rare.state.tickets], [2, 3]); // 3 - 1 + 1
  const magic = rollChest({ ...s, brillos: 0 }, seq(0.99, 0));
  assert.deepEqual([magic.rarity, magic.brillosGained, magic.state.brillos, magic.state.tickets], ['magic', 6, 1, 3]);
  assert.equal(collectionProgress(magic.state).owned, 15);
});

test('an unowned piece of the rolled rarity is preferred; a duplicate only when that rarity is complete', () => {
  const commons = PIECES.filter((p) => p.rarity === 'common').map((p) => p.id);
  let s = { ...newState('barbie'), tickets: 100, owned: commons.slice(0, 7) };
  for (const r of [0, 0.5, 0.99]) {
    const roll = rollChest(s, seq(0, r));
    assert.equal(roll.piece.id, commons[7]);
    assert.equal(roll.duplicate, false);
  }
  s = { ...s, owned: commons };
  const dup = rollChest(s, seq(0, 0.5));
  assert.equal(dup.duplicate, true);
  assert.equal(dup.piece.rarity, 'common');
  assert.deepEqual(dup.state.owned, commons);
  // Rare rolled while commons are incomplete still gives an unowned rare, never a duplicate.
  let t = { ...newState('barbie'), tickets: 100 };
  const seen = new Set();
  for (let i = 0; i < 5; i += 1) { const r = rollChest(t, seq(0.8, 0.3 * i)); seen.add(r.piece.id); assert.equal(r.duplicate, false); t = r.state; }
  assert.equal(seen.size, 5);
});

test('ownedBySlot includes the defaults; collectionProgress counts the 15 pieces', () => {
  const s = newState('barbie');
  assert.deepEqual(ownedBySlot(s), { bow: ['pink'], wings: ['rainbow'], collar: ['none'], accessory: ['none'] });
  assert.deepEqual(collectionProgress(s), { owned: 0, total: 15 });
  const t = { ...s, owned: ['bow:gold', 'collar:bell'] };
  assert.deepEqual(ownedBySlot(t).bow, ['pink', 'gold']);
  assert.deepEqual(ownedBySlot(t).collar, ['none', 'bell']);
  assert.deepEqual(collectionProgress(t), { owned: 2, total: 15 });
  assert.deepEqual(collectionProgress(full()), { owned: 15, total: 15 });
});

test('scoreLook: matches +2, rare +1, magic +2, all four slots +2; deterministic', () => {
  assert.deepEqual(scoreLook(defaultLook(), 'fiesta'), { score: 0, matches: 0, bonusComplete: false });
  // bow:violet is liked by fiesta (+2) and rare (+1)
  assert.deepEqual(scoreLook({ ...defaultLook(), bow: 'violet' }, 'fiesta'), { score: 3, matches: 1, bonusComplete: false });
  assert.deepEqual(scoreLook({ ...defaultLook(), bow: 'violet' }, 'playa'), { score: 1, matches: 0, bonusComplete: false });
  assert.deepEqual(scoreLook({ ...defaultLook(), bow: 'gold' }, 'playa'), { score: 2, matches: 0, bonusComplete: false });
  // playa: sky bow (2) + sky wings (2) + pearls (2) + scarf (2) + bonus (2)
  const look = { bow: 'sky', wings: 'sky', collar: 'pearls', accessory: 'scarf' };
  assert.deepEqual(scoreLook(look, 'playa'), { score: 10, matches: 4, bonusComplete: true });
  assert.deepEqual(scoreLook(look, 'playa'), scoreLook(look, 'playa'));
});

test('starsFor: >= 9 is 3, >= 5 is 2, else 1', () => {
  assert.deepEqual([0, 4, 5, 8, 9, 20].map(starsFor), [1, 1, 2, 2, 3, 3]);
});

test('performShow: defaults only gives 1 star and 1 ticket on every theme', () => {
  for (const t of THEMES) {
    const s = newState('barbie');
    const r = performShow(s, t.id, defaultLook());
    assert.deepEqual([r.score, r.stars, r.ticketsEarned, r.error], [0, 1, 1, undefined]);
    assert.equal(r.state.tickets, s.tickets + 1);
    assert.equal(r.state.stars[t.id], 1);
  }
});

test('performShow rejects an unowned or invalid look without touching the state', () => {
  const s = newState('barbie');
  for (const [theme, look, error] of [
    ['fiesta', { ...defaultLook(), bow: 'gold' }, 'not-owned'],
    ['fiesta', { ...defaultLook(), bow: 'nope' }, 'invalid-look'],
    ['fiesta', { bow: 'pink' }, 'invalid-look'],
    ['nope', defaultLook(), 'unknown-theme'],
  ]) {
    const r = performShow(s, theme, look);
    assert.equal(r.state, s);
    assert.equal(r.error, error);
    assert.equal(r.ticketsEarned, 0);
    assert.equal(s.tickets, START_TICKETS);
  }
});

test('every theme is winnable: 3 stars with the full collection', () => {
  for (const t of THEMES) {
    const s = full();
    const best = SLOTS.map((slot) => t.likes[slot].find((o) => s.owned.includes(`${slot}:${o}`)));
    const look = Object.fromEntries(SLOTS.map((slot, i) => [slot, best[i]]));
    const r = performShow(s, t.id, look);
    assert.equal(r.stars, 3, `${t.id} scored ${r.score}`);
    assert.equal(r.ticketsEarned, 3);
  }
});

test('performShow keeps the best stars per theme', () => {
  let s = full();
  s = performShow(s, 'playa', { bow: 'sky', wings: 'sky', collar: 'pearls', accessory: 'scarf' }).state;
  assert.equal(s.stars.playa, 3);
  const worse = performShow(s, 'playa', defaultLook());
  assert.equal(worse.stars, 1);
  assert.equal(worse.state.stars.playa, 3);
  assert.equal(worse.state.tickets, s.tickets + 1);
});

test('nextTheme: first theme under 3 stars, cycles after the last; isComplete needs everything', () => {
  let s = newState('barbie');
  assert.equal(nextTheme(s), 'fiesta');
  s = { ...s, stars: { ...s.stars, fiesta: 3, playa: 2 } };
  assert.equal(nextTheme(s), 'playa');
  assert.equal(nextTheme(s, 'playa'), 'nieve');
  const done = { ...full(), stars: Object.fromEntries(THEMES.map((t) => [t.id, 3])) };
  assert.equal(isComplete(done), true);
  assert.equal(nextTheme(done, 'arcoiris'), 'fiesta');
  assert.equal(nextTheme(done, 'fiesta'), 'playa');
  assert.equal(isComplete(full()), false);
  assert.equal(isComplete({ ...done, owned: done.owned.slice(1) }), false);
  assert.equal(isComplete(newState('barbie')), false);
});

test('no soft-lock: 500 random actions never leave the player without a paying action', () => {
  const random = seeded(99);
  let s = newState('lula');
  let opened = 0;
  for (let i = 0; i < 500; i += 1) {
    if (canOpen(s) && random() < 0.6) {
      s = rollChest(s, random).state;
      opened += 1;
    } else {
      const own = ownedBySlot(s);
      const look = Object.fromEntries(SLOTS.map((slot) => [slot, own[slot][Math.floor(random() * own[slot].length)]]));
      const r = performShow(s, THEMES[Math.floor(random() * THEMES.length)].id, look);
      assert.equal(r.error, undefined);
      assert.ok(r.ticketsEarned >= 1);
      s = r.state;
    }
    assert.ok(canOpen(s) || performShow(s, 'fiesta', defaultLook()).ticketsEarned >= 1);
    assert.ok(s.tickets >= 0 && s.tickets <= 999);
  }
  assert.ok(opened > 50);
});

test('immutability: a deeply frozen state is never mutated or rejected', () => {
  const s = deepFreeze({ ...newState('barbie'), owned: ['bow:gold'] });
  const r = rollChest(s, seeded(3));
  assert.notEqual(r.state, s);
  assert.deepEqual(s.owned, ['bow:gold']);
  assert.equal(s.tickets, START_TICKETS);
  const show = performShow(s, 'fiesta', { ...defaultLook(), bow: 'gold' });
  assert.notEqual(show.state, s);
  assert.equal(s.stars.fiesta, 0);
  assert.doesNotThrow(() => { ownedBySlot(s); collectionProgress(s); nextTheme(s); isComplete(s); });
  const d = deepFreeze(full());
  assert.doesNotThrow(() => rollChest(d, seeded(5)));
});

test('save: round trip through storage', () => {
  const storage = memoryStorage();
  const a = createSave(storage);
  assert.equal(a.persistent, true);
  assert.deepEqual(a.load(), newState('barbie'));
  const s = { ...rollChest(newState('milo'), seeded(11)).state, brillos: 4, pityRare: 2, pityMagic: 5, stars: { ...newState('milo').stars, noche: 2 } };
  assert.equal(a.save(s), true);
  assert.deepEqual(JSON.parse(storage.m.get(KEY)), { v: 1, ...s });
  assert.deepEqual(createSave(storage).load(), s);
  assert.deepEqual(a.reset(), newState('milo'));
  assert.deepEqual(createSave(storage).load(), newState('milo'));
});

test('save: corrupted JSON, wrong version and wrong shape give a fresh state', () => {
  for (const raw of ['{nope', 'null', '[]', '"x"', '42', JSON.stringify({ v: 2, owned: [], tickets: 99 }), JSON.stringify({ v: 1, owned: 'bow:gold' }), JSON.stringify({ owned: [], tickets: 99 }), null]) {
    const storage = memoryStorage();
    if (raw !== null) storage.setItem(KEY, raw);
    assert.deepEqual(createSave(storage).load(), newState('barbie'), String(raw));
  }
});

test('save: unknown ids dropped, numbers clamped, pity within limits, stars only for known themes', () => {
  const storage = memoryStorage();
  storage.setItem(KEY, JSON.stringify({
    v: 1, owned: ['bow:gold', 'bow:pink', 'bow:gold', 'x:y', 7, '__proto__'], tickets: 5000, brillos: -3, pityRare: 99, pityMagic: 99.9,
    stars: { fiesta: 7, playa: -1, nieve: 'x', ghost: 3 }, dog: 'cat',
  }));
  const s = createSave(storage).load();
  assert.deepEqual(s.owned, ['bow:gold']);
  assert.deepEqual([s.tickets, s.brillos, s.pityRare, s.pityMagic], [999, 0, PITY.rare - 1, PITY.magic - 1]);
  assert.deepEqual(s.stars, { fiesta: 3, playa: 0, nieve: 0, jardin: 0, noche: 0, arcoiris: 0 });
  assert.equal(s.dog, 'barbie');
  storage.setItem(KEY, JSON.stringify({ v: 1, owned: [], tickets: 'many' }));
  assert.equal(createSave(storage).load().tickets, START_TICKETS);
});

test('save: throwing or null storage falls back to memory and never throws', () => {
  const boom = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const a = createSave(boom);
  assert.doesNotThrow(() => a.load());
  assert.equal(a.persistent, false);
  assert.deepEqual(a.load(), newState('barbie'));
  const s = { ...newState('barbie'), tickets: 9 };
  assert.equal(a.save(s), false);
  assert.equal(a.load().tickets, 9);
  const writeOnly = { getItem: () => null, setItem() { throw new Error('quota'); } };
  const b = createSave(writeOnly);
  assert.equal(b.save(s), false);
  assert.equal(b.persistent, false);
  assert.equal(b.load().tickets, 9);
  const n = createSave(null);
  assert.equal(n.persistent, false);
  assert.deepEqual(n.load(), newState('barbie'));
  assert.equal(n.save(s), false);
  assert.equal(n.load().tickets, 9);
  assert.equal(n.reset().tickets, START_TICKETS);
});
