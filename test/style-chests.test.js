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

// ---- view.js: layout, hit-testing, focus, counters and reveal timing (pure; the drawing itself has no harness) ----
import {
  W, H, VIEWS, controlUnits, frame, buildControls, hitControl, moveFocus, cycleOption, stepCounter, approach,
  revealAt, revealReady, REVEAL, pityLeft, tapReset, floatAt, fill, collectionLayout, runwayLayout, chestsLayout,
} from '../src/game/style-chests/view.js';

test('view: control units are 44 CSS px at the current scale, never below 44 units', () => {
  assert.equal(controlUnits(960), 44);
  assert.ok(Math.abs(controlUnits(358) - (44 * 960) / 358) < 1e-9);
  assert.equal(controlUnits(1920), 44);
  assert.equal(controlUnits(0), 44);
  assert.equal(controlUnits(NaN), 44);
});

const CASES = [];
for (const ts of [44, 60, 118]) for (const right of [940, 850]) CASES.push({ ts, right });
CASES.push({ ts: 44, right: 576 }, { ts: 60, right: 576 });
const BOTTOMS = [0, 20, 28]; // a phone at 118 units never has a reserve: its page buttons sit above the canvas

test('view: the tab bar and counters stay inside the free width and every tab is at least ts', () => {
  for (const { ts, right } of CASES) {
    const f = frame({ ts, right });
    assert.equal(f.tabs.length, 3);
    assert.deepEqual(f.tabs.map((t) => t.view), VIEWS);
    for (const t of f.tabs) {
      assert.ok(t.w >= ts && t.h >= ts, `tab ${t.id} ${t.w}x${t.h} at ts ${ts}`);
      assert.ok(t.x >= 0 && t.x + t.w <= right + 1e-9, `tab ${t.id} passes the page buttons (right ${right})`);
    }
    assert.ok(f.counters.x >= 0 && f.counters.x + f.counters.w <= right + 1e-9);
    assert.ok(f.top > f.tabs[0].y + ts && f.top < H / 2);
  }
});

const STATES = [
  { screen: 'select' },
  ...VIEWS.flatMap((view) => [{ screen: 'game', view }, { screen: 'game', view, needGo: true }]),
  { screen: 'game', view: 'chests', modal: 'reveal' },
  { screen: 'game', view: 'runway', modal: 'result' },
];

test('view: every control of every screen is at least ts, inside the canvas and clear of the others', () => {
  for (const { ts, right } of CASES) for (const bottom of BOTTOMS) {
    for (const s of STATES) {
      const list = buildControls({ ts, right, bottom, ...s });
      assert.ok(list.length > 0);
      const ids = list.map((c) => c.id);
      assert.equal(new Set(ids).size, ids.length, `duplicate ids ${ids}`);
      for (const c of list) {
        const where = `${c.id} in ${JSON.stringify(s)} at ts ${ts}, right ${right}, bottom ${bottom}: ${[c.x, c.y, c.w, c.h].map(Math.round)}`;
        assert.ok(c.w >= ts - 1e-9 && c.h >= ts - 1e-9, `too small: ${where}`);
        assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= W + 1e-9 && c.y + c.h <= H - bottom + 1e-9, `outside: ${where}`);
      }
      list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
        const overlap = a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;
        assert.ok(!overlap, `${a.id} overlaps ${b.id} in ${JSON.stringify(s)} at ts ${ts}, right ${right}, bottom ${bottom}`);
      }));
    }
  }
});

test('view: with a 28 unit bottom reserve no control and no hint reaches into the strip', () => {
  for (const s of STATES) for (const c of buildControls({ ts: 44, right: 850, bottom: 28, ...s })) assert.ok(c.y + c.h <= H - 28 + 1e-9, `${c.id} in ${JSON.stringify(s)}`);
  for (const bottom of BOTTOMS) for (const needGo of [false, true]) {
    const k = chestsLayout({ ts: 44, right: 850, bottom, needGo });
    const shelfEnd = k.chests[0].y + k.chests[0].h - 14 + 26;
    assert.ok(k.hint.y - 9 >= shelfEnd + 4, `hint clear of the shelf (bottom ${bottom})`);
    assert.ok(k.hint.y + 9 <= H - bottom, `hint above the strip (bottom ${bottom})`);
    if (k.go) assert.ok(k.hint.y + 9 <= k.go.y, 'hint above the Go button');
  }
});

test('view: which controls exist in each state', () => {
  const ids = (s) => buildControls({ ts: 44, right: 850, ...s }).map((c) => c.id);
  assert.deepEqual(ids({ screen: 'select' }), ['dog:barbie', 'dog:lula', 'dog:milo']);
  assert.deepEqual(ids({ screen: 'game', view: 'chests' }), ['tab:chests', 'tab:collection', 'tab:runway', 'chest:0', 'chest:1', 'chest:2']);
  assert.ok(ids({ screen: 'game', view: 'chests', needGo: true }).includes('goRunway'));
  assert.ok(!ids({ screen: 'game', view: 'chests' }).includes('goRunway'));
  assert.deepEqual(ids({ screen: 'game', view: 'chests', modal: 'reveal' }), ['equip', 'continue']);
  assert.deepEqual(ids({ screen: 'game', view: 'runway', modal: 'result' }), ['useLook', 'nextTheme']);
  assert.deepEqual(ids({ screen: 'game', view: 'collection' }).slice(3), ['changeDog', 'reset']);
  const runway = ids({ screen: 'game', view: 'runway' }).slice(3);
  assert.deepEqual(runway, [...SLOTS.flatMap((s) => [`prev:${s}`, `next:${s}`]), 'show']);
});

test('view: hitControl finds the control under a point, and null elsewhere', () => {
  const list = [{ id: 'a', x: 10, y: 10, w: 100, h: 50 }, { id: 'b', x: 120, y: 10, w: 100, h: 50 }];
  assert.equal(hitControl(list, { x: 10, y: 10 }), 'a');
  assert.equal(hitControl(list, { x: 110, y: 60 }), 'a');
  assert.equal(hitControl(list, { x: 150, y: 30 }), 'b');
  assert.equal(hitControl(list, { x: 115, y: 30 }), null);
  assert.equal(hitControl(list, { x: 9.9, y: 30 }), null);
  assert.equal(hitControl([], { x: 1, y: 1 }), null);
  assert.equal(hitControl(list, null), null);
});

test('view: arrows move the focus between controls; at an edge it stays; a lost focus goes to the first control', () => {
  const list = buildControls({ ts: 44, right: 850, screen: 'game', view: 'chests' });
  assert.equal(moveFocus(list, 'chest:0', 'right'), 'chest:1');
  assert.equal(moveFocus(list, 'chest:1', 'right'), 'chest:2');
  assert.equal(moveFocus(list, 'chest:2', 'right'), 'chest:2');
  assert.equal(moveFocus(list, 'chest:1', 'left'), 'chest:0');
  assert.equal(moveFocus(list, 'chest:0', 'left'), 'chest:0');
  assert.equal(moveFocus(list, 'chest:1', 'up').startsWith('tab:'), true);
  assert.equal(moveFocus(list, 'tab:chests', 'right'), 'tab:collection');
  assert.equal(moveFocus(list, 'tab:chests', 'down').startsWith('chest:'), true);
  assert.equal(moveFocus(list, 'nope', 'left'), list[0].id);
  assert.equal(moveFocus([], 'x', 'left'), null);
  const runway = buildControls({ ts: 44, right: 850, screen: 'game', view: 'runway' });
  assert.equal(moveFocus(runway, 'prev:bow', 'right'), 'next:bow');
  assert.equal(moveFocus(runway, 'next:bow', 'down'), 'next:wings');
  assert.equal(moveFocus(runway, 'next:wings', 'down'), 'show');
  assert.match(moveFocus(runway, 'show', 'up'), /^(prev|next):/);
  for (const c of runway) for (const d of ['left', 'right', 'up', 'down']) assert.ok(runway.some((x) => x.id === moveFocus(runway, c.id, d)));
});

test('view: cycleOption walks only the given owned options and wraps both ways', () => {
  assert.equal(cycleOption(['pink', 'gold'], 'pink', 1), 'gold');
  assert.equal(cycleOption(['pink', 'gold'], 'gold', 1), 'pink');
  assert.equal(cycleOption(['pink', 'gold'], 'pink', -1), 'gold');
  assert.equal(cycleOption(['pink', 'sky', 'gold'], 'sky', -1), 'pink');
  assert.equal(cycleOption(['pink'], 'pink', 1), 'pink');
  assert.equal(cycleOption(['pink', 'gold'], 'mint', 1), 'pink');
  assert.equal(cycleOption([], 'x', 1), 'x');
  const state = { ...newState('barbie'), owned: ['bow:gold'] };
  assert.deepEqual(ownedBySlot(state).bow, ['pink', 'gold']);
  assert.equal(cycleOption(ownedBySlot(state).bow, 'pink', 1), 'gold');
});

test('view: counters count up without overshooting, and snap when asked', () => {
  assert.equal(stepCounter(3, 3, 0.1, 6), 3);
  assert.equal(stepCounter(3, 8, 0.1, 6), 3.6);
  assert.equal(stepCounter(3, 8, 10, 6), 8);
  assert.equal(stepCounter(8, 3, 0.1, 6), 7.4);
  assert.equal(stepCounter(8, 3, 10, 6), 3);
  assert.equal(stepCounter(3, 8, 0.1, Infinity), 8);
  assert.equal(approach(0, 1, 0.1, 8) > 0 && approach(0, 1, 0.1, 8) < 1, true);
  assert.equal(approach(0.9999, 1, 0.1, 8), 1);
  assert.equal(approach(1, 0, 1000, 8), 0);
  assert.ok(approach(0, 1, 0.2, 8) > approach(0, 1, 0.1, 8));
});

test('view: the pity bar says how many chests are left for the guaranteed rare', () => {
  assert.deepEqual(pityLeft({ pityRare: 0 }), { left: 7, fraction: 0, next: false });
  const six = pityLeft({ pityRare: 6 });
  assert.deepEqual([six.left, six.next], [1, true]);
  assert.ok(Math.abs(six.fraction - 6 / 7) < 1e-9);
  assert.ok(pityLeft({ pityRare: 3 }).fraction > 0 && pityLeft({ pityRare: 3 }).fraction < 1);
  assert.equal(pityLeft({ pityRare: 99 }).left, 1);
});

test('view: the reveal is instant under reduced motion, with no shake, no flash and no shower', () => {
  for (const r of RARITIES) {
    const at = revealAt(r, 0, true);
    assert.equal(at.phase, 'done');
    assert.deepEqual([at.shake, at.flash, at.squash, at.showerRate], [0, 0, 1, 0]);
    assert.equal(at.lid, 1);
    assert.equal(revealReady(r, 0, true), true);
    assert.equal(revealAt(r, 5, true).phase, 'done');
  }
});

test('view: the reveal anticipates, pops the lid with an overshoot and settles, by rarity', () => {
  const t0 = revealAt('common', 0, false);
  assert.equal(t0.phase, 'anticipate');
  assert.equal(t0.lid, 0);
  const mid = revealAt('common', REVEAL.anticipate * 0.75, false);
  assert.ok(mid.squash < 1 && mid.squash > 0.8, `squash ${mid.squash}`);
  assert.equal(revealAt('common', REVEAL.anticipate + 0.01, false).phase, 'pop');
  const lids = Array.from({ length: 40 }, (_, i) => revealAt('rare', REVEAL.anticipate + (REVEAL.pop * i) / 39, false).lid);
  assert.ok(Math.max(...lids) > 1, 'easeOutBack overshoots');
  assert.ok(Math.abs(lids.at(-1) - 1) < 1e-9);
  assert.equal(revealAt('rare', REVEAL.anticipate + REVEAL.pop + 0.01, false).phase, 'burst');
  assert.equal(revealAt('rare', 10, false).phase, 'done');
  assert.equal(revealAt('magic', 10, false).lid, 1);
  assert.equal(revealReady('magic', 0.1, false), false);
  assert.equal(revealReady('magic', REVEAL.anticipate + REVEAL.pop + 0.01, false), true);
});

test('view: magic gets the longest sparkle shower, common none; no full-screen flash and at most 3 flashes per second', () => {
  const shower = (r) => REVEAL.rarity[r].shower;
  assert.equal(shower('common'), 0);
  assert.ok(shower('rare') > 0 && shower('magic') > shower('rare'));
  assert.ok(REVEAL.rarity.magic.burst > REVEAL.rarity.rare.burst && REVEAL.rarity.rare.burst > REVEAL.rarity.common.burst);
  for (const r of RARITIES) {
    let peak = 0;
    const edges = [];
    let was = 0;
    for (let t = 0; t < 6; t += 0.01) {
      const f = revealAt(r, t, false).flash;
      assert.ok(f >= 0 && f <= REVEAL.flashMax, `${r} flash ${f}`);
      peak = Math.max(peak, f);
      if (f > 0.05 && was <= 0.05) edges.push(t);
      was = f;
    }
    assert.ok(REVEAL.flashMax <= 0.7, 'a glow around the chest, never a white-out');
    for (const e of edges) assert.ok(edges.filter((x) => x >= e && x < e + 1).length <= 3, `${r}: more than 3 flashes in a second`);
    assert.equal(r === 'common' ? peak === 0 : peak > 0, true, r);
  }
  assert.equal(revealAt('magic', REVEAL.anticipate + REVEAL.pop + 0.3, false).showerRate > 0, true);
  assert.equal(revealAt('common', REVEAL.anticipate + REVEAL.pop + 0.3, false).showerRate, 0);
  assert.equal(revealAt('magic', 10, false).showerRate, 0);
});

test('view: two taps to erase, the second only within the window', () => {
  let r = tapReset(0, 1000);
  assert.deepEqual([r.fire, r.armedUntil > 1000], [false, true]);
  const again = tapReset(r.armedUntil, 1000 + 500);
  assert.deepEqual([again.fire, again.armedUntil], [true, 0]);
  const late = tapReset(r.armedUntil, r.armedUntil + 1);
  assert.deepEqual([late.fire, late.armedUntil > r.armedUntil], [false, true]);
});

test('view: floating text rises and fades; reduced motion keeps it still', () => {
  const a = floatAt(0, 1, false);
  const b = floatAt(0.5, 1, false);
  assert.ok(a.alpha > b.alpha && b.rise > a.rise);
  assert.equal(floatAt(1, 1, false).alpha, 0);
  assert.deepEqual([floatAt(0.5, 1, true).rise, floatAt(0.5, 1, true).alpha > 0], [0, true]);
  assert.equal(fill('+{n} brillos', { n: 3 }), '+3 brillos');
  assert.equal(fill('a {x} {x}', { x: 'b' }), 'a b b');
  assert.equal(fill('keep {y}', { x: 1 }), 'keep {y}');
});

test('view: the layouts leave room for their rows', () => {
  for (const { ts, right } of CASES) {
    const c = collectionLayout({ ts, right });
    assert.equal(c.rows.length, 4);
    assert.deepEqual(c.rows.map((r) => r.cells.length), SLOTS.map((s) => PIECES.filter((p) => p.slot === s).length));
    assert.ok(c.rows.every((r) => r.cells.every((x) => x.h > 30 && x.x + x.w <= W)));
    assert.ok(c.rows.at(-1).cells[0].y + c.rows.at(-1).cells[0].h <= c.odds.y);
    const w = runwayLayout({ ts, right });
    assert.ok(w.dog.r > 40 && w.dog.cy + w.dog.r * 1.1 <= w.show.y + 1, `dog fits above Desfilar at ts ${ts} right ${right}`);
    const k = chestsLayout({ ts, right, needGo: true });
    assert.ok(k.chests.every((x) => x.h >= ts) && k.go.y >= k.chests[0].y + k.chests[0].h);
  }
});

// ---- strings.js: es/en parity and touch wording ----
import * as strings from '../src/game/style-chests/strings.js';

const leaves = (o, path = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? leaves(v, `${path}${k}.`) : [[`${path}${k}`, v]]));

test('strings: es and en have the same keys, no empty text, and the registry-facing page fields', () => {
  assert.deepEqual(leaves(strings.es).map(([k]) => k), leaves(strings.en).map(([k]) => k));
  for (const lang of [strings.es, strings.en]) {
    for (const [k, v] of leaves(lang)) assert.ok(typeof v === 'string' && v.trim(), `${k} is empty`);
    for (const key of ['title', 'card', 'howTo', 'controls', 'controlsTouch', 'canvasLabel']) assert.equal(typeof lang[key], 'string', key);
  }
  assert.equal(strings.es.title, 'Cofres de Estilo');
  assert.equal(strings.en.title, 'Style Chests');
  assert.deepEqual(Object.keys(strings.es.game.rarity), ['common', 'rare', 'magic']);
  assert.deepEqual(Object.keys(strings.es.game.pieces).sort(), [...SLOTS.flatMap((s) => LOOK_OPTIONS[s].map((o) => `${s}:${o}`))].sort());
  assert.deepEqual(Object.keys(strings.es.game.themes), THEMES.map((t) => t.id));
  assert.deepEqual(strings.es.game.rarity, { common: 'Común', rare: 'Rara', magic: 'Mágica' });
});

test('strings: every *Touch text names no key (Enter, Esc, Space, P, E, M, arrows, WASD, A/D, 1 2 3)', () => {
  const KEYS = /\b(Enter|Esc|Escape|Space|Espacio|WASD|A\/D|P|E|M|flechas?|arrows?|teclas?|keys?)\b|[←→↑↓]|1 2 3/;
  let touch = 0;
  for (const lang of [strings.es, strings.en]) {
    for (const [k, v] of leaves(lang)) {
      if (!k.endsWith('Touch')) continue;
      touch += 1;
      assert.doesNotMatch(v, KEYS, `${k}: ${v}`);
      assert.ok(leaves(lang).some(([plain]) => plain === k.slice(0, -5)), `${k} has no plain twin`);
    }
  }
  assert.ok(touch >= 8, `only ${touch} touch strings`);
});

test('strings: the odds text says base odds and mentions the guarantee, with the real numbers', () => {
  for (const [lang, base, guarantee] of [[strings.es.game, 'probabilidades base', 'garant'], [strings.en.game, 'base odds', 'guarantee']]) {
    const odds = fill(lang.odds, { common: ODDS.common, rare: ODDS.rare, magic: ODDS.magic });
    assert.ok(odds.toLowerCase().includes(base), odds);
    assert.ok(odds.includes('70') && odds.includes('25') && odds.includes('5%'), odds);
    const g = fill(lang.oddsGuarantee, { rare: PITY.rare, magic: PITY.magic });
    assert.ok(g.toLowerCase().includes(guarantee) && g.includes('7') && g.includes('20'), g);
    assert.doesNotMatch(odds + g, /\{/);
  }
});
