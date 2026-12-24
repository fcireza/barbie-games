import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_OPTIONS } from '../src/game/look.js';
import { SLOTS, DEFAULTS, FREE, RARITIES, PIECES, CLOTHING_PIECES, BACKDROP_PIECES, BACKDROPS, DEFAULT_BACKDROP, SCENE_BONUS, RARITY_TABLE, PIECE_BY_ID, THEMES, ODDS, PITY, BRILLOS, BRILLOS_PER_TICKET, START_TICKETS, STAR_THRESHOLDS, MILESTONE_TICKETS, FREE_TICKET_MS, FREE_TICKET_CAP } from '../src/game/style-chests/data.js';
import { newState, canOpen, rollChest, ownedBySlot, ownedScenes, sceneFor, collectionByKind, collectionProgress, scoreLook, starsFor, performShow, nextTheme, isComplete, refill, nextFreeIn } from '../src/game/style-chests/logic.js';
import { createSave, KEY, sanitize } from '../src/game/style-chests/save.js';

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };
const deepFreeze = (o) => { Object.values(o).forEach((v) => typeof v === 'object' && v && deepFreeze(v)); return Object.freeze(o); };
const full = () => ({ ...newState('barbie'), owned: PIECES.map((p) => p.id) }); // all 21 (pass 5: 15 clothes + 6 backdrops)
const clothesOnly = () => ({ ...newState('barbie'), owned: CLOTHING_PIECES.map((p) => p.id) }); // the pre-pass-5 'full': no scene is owned
const defaultLook = () => ({ ...DEFAULTS });
const bestLook = (state) => Object.fromEntries(SLOTS.map((s) => [s, ownedBySlot(state)[s].at(-1)]));
const sanitizeRefill = (refillAt) => sanitize({ v: 1, owned: [], refillAt }).refillAt;
const memoryStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

// INTENT KEPT, COUNTS CHANGED (pass 5, 15 -> 21): the 15 clothing pieces are still exactly the non-default look options;
// PIECES now also holds the 6 backdrops, so the totals are 21 and the rarity counts 10/8/3 (were 8/5/2).
test('data: pieces are exactly the non-default look options plus the six backdrops, each with a known rarity', () => {
  const expected = SLOTS.flatMap((s) => LOOK_OPTIONS[s].filter((o) => o !== DEFAULTS[s] && !FREE[s]?.includes(o)).map((o) => `${s}:${o}`));
  assert.deepEqual(CLOTHING_PIECES.map((p) => p.id), expected);
  assert.equal(CLOTHING_PIECES.length, 15);
  assert.deepEqual(PIECES.map((p) => p.id), [...expected, ...BACKDROPS.map((b) => `backdrop:${b.id}`)]);
  assert.equal(PIECES.length, 21);
  for (const p of PIECES) assert.ok(RARITIES.includes(p.rarity), `${p.id} has no rarity`);
  const n = (r) => PIECES.filter((p) => p.rarity === r).length;
  assert.deepEqual([n('common'), n('rare'), n('magic')], [10, 8, 3]);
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
  assert.equal(collectionProgress(magic.state).owned, 21);
});

test('an unowned piece of the rolled rarity is preferred; a duplicate only when that rarity is complete', () => {
  const commons = PIECES.filter((p) => p.rarity === 'common').map((p) => p.id);
  let s = { ...newState('barbie'), tickets: 100, owned: commons.slice(0, 9) }; // pass 5: 10 commons now (8 clothes + 2 backdrops), one missing as before
  for (const r of [0, 0.5, 0.99]) {
    const roll = rollChest(s, seq(0, r));
    assert.equal(roll.piece.id, commons[9]);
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

// COUNTS CHANGED (15 -> 21): collectionProgress counts the backdrops too; ownedBySlot stays clothing-only.
test('ownedBySlot includes the defaults; collectionProgress counts the 21 pieces', () => {
  const s = newState('barbie');
  assert.deepEqual(ownedBySlot(s), { bow: ['pink'], wings: ['rainbow', 'none'], collar: ['none'], accessory: ['none', 'sweater'] });
  assert.deepEqual(collectionProgress(s), { owned: 0, total: 21 });
  const t = { ...s, owned: ['bow:gold', 'collar:bell'] };
  assert.deepEqual(ownedBySlot(t).bow, ['pink', 'gold']);
  assert.deepEqual(ownedBySlot(t).collar, ['none', 'bell']);
  assert.deepEqual(collectionProgress(t), { owned: 2, total: 21 });
  assert.deepEqual(collectionProgress(full()), { owned: 21, total: 21 });
});

test('scoreLook: matches +2, rare +1, magic +2, all four slots +2; deterministic', () => {
  assert.deepEqual(scoreLook(defaultLook(), 'fiesta'), { score: 0, matches: 0, bonusComplete: false, sceneBonus: 0 });
  // bow:violet is liked by fiesta (+2) and rare (+1)
  assert.deepEqual(scoreLook({ ...defaultLook(), bow: 'violet' }, 'fiesta'), { score: 3, matches: 1, bonusComplete: false, sceneBonus: 0 });
  assert.deepEqual(scoreLook({ ...defaultLook(), bow: 'violet' }, 'playa'), { score: 1, matches: 0, bonusComplete: false, sceneBonus: 0 });
  assert.deepEqual(scoreLook({ ...defaultLook(), bow: 'gold' }, 'playa'), { score: 2, matches: 0, bonusComplete: false, sceneBonus: 0 });
  // playa: sky bow (2) + sky wings (2) + pearls (2) + scarf (2) + bonus (2)
  const look = { bow: 'sky', wings: 'sky', collar: 'pearls', accessory: 'scarf' };
  assert.deepEqual(scoreLook(look, 'playa'), { score: 10, matches: 4, bonusComplete: true, sceneBonus: 0 });
  assert.deepEqual(scoreLook(look, 'playa'), scoreLook(look, 'playa'));
});

test('starsFor: >= 9 is 3, >= 5 is 2, else 1', () => {
  assert.deepEqual([0, 4, 5, 8, 9, 20].map(starsFor), [1, 1, 2, 2, 3, 3]);
});

// INTENT CHANGED (was: defaults only pays >= 1 ticket on every theme; then first-show/by-stars pay): tickets are
// paid once per milestone (a level of stars reached for the first time on a theme), never for repeating a look.
const TWO = { ...defaultLook(), bow: 'violet', wings: 'rose' }; // fiesta: 2 matches (+4) + 2 rares (+2) = 6 -> 2 stars
const THREE = { bow: 'gold', wings: 'gold', collar: 'stars', accessory: 'starClip' };
const withBest = (state, theme, stars) => ({ ...state, stars: { ...state.stars, [theme]: stars } });

test('performShow: milestones pay 0->1: 1, 1->2: 1, 2->3: 2, 0->3: 4; repeats and worse looks pay 0', () => {
  assert.deepEqual(MILESTONE_TICKETS, { 1: 1, 2: 1, 3: 2 });
  assert.equal(starsFor(scoreLook(TWO, 'fiesta').score), 2);
  assert.equal(starsFor(scoreLook(THREE, 'fiesta').score), 3);
  const s = clothesOnly(); // pass 5: the 15 clothes only (the owned scene would add +3 and change these stars)
  for (const [from, look, stars, pay] of [[0, defaultLook(), 1, 1], [1, defaultLook(), 1, 0], [1, TWO, 2, 1], [2, TWO, 2, 0], [2, THREE, 3, 2], [0, TWO, 2, 2], [0, THREE, 3, 4], [1, THREE, 3, 3], [3, THREE, 3, 0]]) {
    const r = performShow(withBest(s, 'fiesta', from), 'fiesta', look);
    assert.deepEqual([r.stars, r.ticketsEarned, r.state.tickets, r.state.stars.fiesta, r.error], [stars, pay, s.tickets + pay, Math.max(from, stars), undefined], `from ${from} to ${stars}`);
  }
  for (const [best, look, kept] of [[3, defaultLook(), 3], [3, TWO, 3], [2, defaultLook(), 2]]) {
    const worse = performShow(withBest(s, 'fiesta', best), 'fiesta', look);
    assert.deepEqual([worse.ticketsEarned, worse.state.tickets, worse.state.stars.fiesta], [0, s.tickets, kept]);
  }
});

test('performShow: from the defaults every theme pays 1 for 1 star, and repeating it pays 0', () => {
  for (const t of THEMES) {
    const s = newState('barbie');
    const r = performShow(s, t.id, defaultLook());
    assert.deepEqual([r.score, r.stars, r.ticketsEarned, r.error], [0, 1, 1, undefined]);
    assert.deepEqual([r.state.tickets, r.state.stars[t.id]], [s.tickets + 1, 1]);
    const again = performShow(r.state, t.id, defaultLook());
    assert.deepEqual([again.ticketsEarned, again.state.tickets], [0, r.state.tickets]);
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

// INTENT KEPT (pass 5): winnable with the 15 clothes alone and no scene; the scene variant is a new test below.
test('every theme is winnable: 3 stars with the 15 clothes only', () => {
  for (const t of THEMES) {
    const s = clothesOnly();
    const best = SLOTS.map((slot) => t.likes[slot].find((o) => s.owned.includes(`${slot}:${o}`)));
    const look = Object.fromEntries(SLOTS.map((slot, i) => [slot, best[i]]));
    const r = performShow(s, t.id, look);
    assert.equal(r.stars, 3, `${t.id} scored ${r.score}`);
    assert.equal(r.sceneBonus, 0);
    assert.equal(r.ticketsEarned, 4); // 0 -> 3 stars crosses 1+1+2
  }
});

test('performShow keeps the best stars per theme', () => {
  let s = full();
  s = performShow(s, 'playa', { bow: 'sky', wings: 'sky', collar: 'pearls', accessory: 'scarf' }).state;
  assert.equal(s.stars.playa, 3);
  const worse = performShow(s, 'playa', defaultLook());
  assert.equal(worse.stars, 1);
  assert.equal(worse.state.stars.playa, 3);
  assert.equal(worse.state.tickets, s.tickets); // a worse look pays nothing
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

// INTENT CHANGED (was: a show always pays >= 1): a show can pay 0 now; the free ticket timer is what prevents a soft lock.
test('no soft-lock: random actions with random looks keep tickets within range and shows pay only milestones', () => {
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
      const theme = THEMES[Math.floor(random() * THEMES.length)].id;
      const r = performShow(s, theme, look);
      assert.equal(r.error, undefined);
      assert.equal(r.ticketsEarned > 0, r.stars > s.stars[theme]);
      s = r.state;
    }
    assert.ok(s.tickets >= 0 && s.tickets <= 999);
  }
  assert.ok(opened > 20); // tickets are scarce now: 5 + at most 24 from milestones + brillos
});

// ---- Economy: refill clock, probes ----
const MIN = 60000;
const at = (tickets, refillAt = 0) => ({ ...newState('barbie'), tickets, refillAt });

test('refill: idle at the cap, starts the timer below it, 1 ticket per interval, capped', () => {
  assert.deepEqual([FREE_TICKET_MS, FREE_TICKET_CAP, newState('barbie').refillAt], [180000, 3, 0]);
  const t0 = 1_000_000;
  for (const tickets of [3, 5, 999]) assert.equal(refill(at(tickets, 777), t0).refillAt, 0);
  assert.equal(nextFreeIn(at(3), t0), null);
  const start = refill(at(0), t0);
  assert.deepEqual([start.tickets, start.refillAt], [0, t0 + FREE_TICKET_MS]);
  assert.equal(nextFreeIn(start, t0), FREE_TICKET_MS);
  assert.equal(nextFreeIn(start, t0 + 30000), FREE_TICKET_MS - 30000);
  assert.equal(refill(start, t0 + FREE_TICKET_MS - 1).tickets, 0);
  const one = refill(start, t0 + FREE_TICKET_MS);
  assert.deepEqual([one.tickets, one.refillAt], [1, t0 + 2 * FREE_TICKET_MS]);
  const two = refill(one, t0 + 2 * FREE_TICKET_MS);
  const three = refill(two, t0 + 3 * FREE_TICKET_MS);
  assert.deepEqual([two.tickets, three.tickets, three.refillAt, nextFreeIn(three, t0 + 3 * FREE_TICKET_MS)], [2, 3, 0, null]);
});

test('refill: catches up several intervals after a long pause, never past the cap', () => {
  const t0 = 5 * MIN;
  const s = refill(at(0), t0);
  const later = refill(s, t0 + 2.5 * FREE_TICKET_MS);
  assert.deepEqual([later.tickets, later.refillAt], [2, t0 + 3 * FREE_TICKET_MS]);
  const far = refill(s, t0 + 1000 * MIN);
  assert.deepEqual([far.tickets, far.refillAt], [3, 0]);
  assert.equal(refill(at(2), t0 + 1000 * MIN).tickets, 2); // timer idle at 2: the first call only starts it
});

test('refill: a clock set back restarts the interval; idempotent for the same now; never mutates', () => {
  const t0 = 10 * MIN;
  const s = deepFreeze(refill(at(1), t0));
  const back = refill(s, t0 - 60 * MIN);
  assert.deepEqual([back.tickets, back.refillAt], [1, t0 - 60 * MIN + FREE_TICKET_MS]);
  for (const now of [t0, t0 + 3 * MIN, t0 + 500 * MIN, t0 - 60 * MIN]) {
    const once = refill(s, now);
    assert.deepEqual(refill(once, now), once);
  }
  assert.equal(s.tickets, 1);
});

test('refill: spending the last ticket starts the timer on the next refill, and the rolls stay clock-free', () => {
  const spent = rollChest(at(1), seeded(4)).state;
  assert.deepEqual([spent.tickets, spent.refillAt], [0, 0]);
  const t = 42 * MIN;
  assert.equal(refill(spent, t).refillAt, t + FREE_TICKET_MS);
  const real = Date.now;
  Date.now = () => { throw new Error('clock read'); };
  try { rollChest(at(2), seeded(5)); performShow(at(2), 'fiesta', defaultLook()); } finally { Date.now = real; }
});

// Plays a whole game with the real rules over simulated time. Actions cost no time; the clock only moves when
// nothing else is possible. thoughtful = shows the best look it owns for the next theme (brute force over owned pieces).
function bestLookFor(s, theme) {
  const own = ownedBySlot(s);
  let best = defaultLook();
  let top = -1;
  for (const bow of own.bow) for (const wings of own.wings) for (const collar of own.collar) for (const accessory of own.accessory) {
    const look = { bow, wings, collar, accessory };
    const { score } = scoreLook(look, theme);
    if (score > top) { top = score; best = look; }
  }
  return best;
}

function play(seed, thoughtful) {
  const random = seeded(seed);
  let s = newState('barbie');
  let now = 0;
  let longestWait = 0;
  let chests = 0;
  let shows = 0;
  let paidShows = 0;
  let last;
  for (let guard = 0; guard < 4000 && collectionProgress(s).owned < PIECES.length; guard += 1) {
    s = refill(s, now);
    if (canOpen(s)) { s = rollChest(s, random).state; chests += 1; continue; }
    let paid = false;
    for (let turn = 0; turn < THEMES.length && !paid; turn += 1) { // one show per theme at most while nothing else is possible
      last = nextTheme(s, last);
      const r = performShow(s, last, thoughtful ? bestLookFor(s, last) : defaultLook());
      s = r.state;
      shows += 1;
      paid = r.ticketsEarned > 0;
      if (paid) paidShows += 1;
    }
    if (paid) continue;
    const wait = nextFreeIn(s, now);
    longestWait = Math.max(longestWait, wait);
    now += wait;
  }
  return { owned: collectionProgress(s).owned, minutes: now / MIN, longestWait, chests, shows, paidShows };
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const RUNS = Array.from({ length: 200 }, (_, i) => i + 1);

test('no soft lock with the clock: an eyes-closed player never waits more than FREE_TICKET_MS for a ticket', () => {
  for (const seed of RUNS.slice(0, 50)) {
    const r = play(seed, false);
    assert.equal(r.owned, PIECES.length, `seed ${seed} stuck at ${r.owned}`);
    assert.ok(r.longestWait <= FREE_TICKET_MS, `seed ${seed} waited ${r.longestWait}`);
  }
});

test('eyes-closed probe: never choosing a look needs at least 35 simulated minutes for all 21 pieces (median of 200 runs)', () => {
  const minutes = RUNS.map((seed) => play(seed, false).minutes);
  const m = median(minutes);
  console.log(`# eyes-closed median ${m} min (min ${Math.min(...minutes)}, max ${Math.max(...minutes)})`);
  assert.ok(m >= 35, `median ${m} minutes`);
});

test('thoughtful probe: always showing the best owned look finishes in at most 60% of the eyes-closed time (median of 200 runs)', () => {
  const eyes = median(RUNS.map((seed) => play(seed, false).minutes));
  const wise = median(RUNS.map((seed) => play(seed, true).minutes));
  console.log(`# thoughtful median ${wise} min vs eyes-closed ${eyes} min`);
  assert.ok(wise <= eyes * 0.6, `thoughtful ${wise} vs eyes-closed ${eyes}`);
});

test('no infinite farm: 500 random shows with random owned looks pay 24 tickets at most (START_TICKETS + 24 without waiting or opening)', () => {
  const random = seeded(2024);
  let s = full();
  let earned = 0;
  for (let i = 0; i < 500; i += 1) {
    const own = ownedBySlot(s);
    const look = Object.fromEntries(SLOTS.map((slot) => [slot, own[slot][Math.floor(random() * own[slot].length)]]));
    const r = performShow(s, THEMES[Math.floor(random() * THEMES.length)].id, look);
    assert.equal(r.error, undefined);
    earned += r.ticketsEarned;
    s = r.state;
  }
  assert.ok(earned <= 24, `earned ${earned}`);
  assert.equal(s.tickets, full().tickets + earned);
  // every theme x every level, one step at a time, adds up to exactly 24
  let t = newState('barbie');
  let total = 0;
  for (const theme of THEMES) for (const look of [defaultLook(), TWO, THREE]) { const r = performShow({ ...full(), ...t }, theme.id, look); total += r.ticketsEarned; t = r.state; }
  assert.ok(total <= 24);
  const allLevels = THEMES.reduce((sum) => sum + Object.values(MILESTONE_TICKETS).reduce((a, b) => a + b, 0), 0);
  assert.equal(allLevels, 24);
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
  const timed = { ...s, tickets: 1, refillAt: 1_700_000_123_456 };
  assert.equal(a.save(timed), true);
  assert.equal(JSON.parse(storage.m.get(KEY)).refillAt, 1_700_000_123_456);
  assert.deepEqual(createSave(storage).load(), timed);
  for (const bad of [-5, NaN, Infinity, '99', null]) assert.equal(sanitizeRefill(bad), 0);
  // an old save written before refillAt existed still loads, with the timer idle
  const old = { v: 1, ...s };
  delete old.refillAt;
  storage.setItem(KEY, JSON.stringify(old));
  assert.deepEqual(createSave(storage).load(), { ...s, refillAt: 0 });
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
  revealAt, revealReady, REVEAL, pityLeft, tapReset, floatAt, fill, formatClock, collectionLayout, runwayLayout, chestsLayout,
  RUNWAY_CARD_H, nameLines,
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
  assert.deepEqual(ids({ screen: 'select' }), ['dog:barbie', 'dog:lula', 'dog:milo', 'dog:michi', 'dog:chapo']);
  assert.deepEqual(ids({ screen: 'game', view: 'chests' }), ['tab:chests', 'tab:collection', 'tab:runway', 'chest:0', 'chest:1', 'chest:2', 'mute']);
  assert.ok(ids({ screen: 'game', view: 'chests', needGo: true }).includes('goRunway'));
  assert.ok(!ids({ screen: 'game', view: 'chests' }).includes('goRunway'));
  assert.deepEqual(ids({ screen: 'game', view: 'chests', modal: 'reveal' }), ['equip', 'continue', 'mute']);
  assert.deepEqual(ids({ screen: 'game', view: 'runway', modal: 'result' }), ['useLook', 'nextTheme', 'mute']);
  assert.deepEqual(ids({ screen: 'game', view: 'collection' }).slice(3), ['changeDog', 'reset', 'mute']);
  const runway = ids({ screen: 'game', view: 'runway' }).slice(3);
  assert.deepEqual(runway, [...SLOTS.flatMap((s) => [`prev:${s}`, `next:${s}`]), 'show', 'mute']);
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
    assert.equal(c.rows.length, 5); // pass 5b: the four slots and the scenes row
    assert.deepEqual(c.rows.map((r) => r.cells.length), [...SLOTS, 'backdrop'].map((s) => PIECES.filter((p) => p.slot === s).length));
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
    const odds = oddsLine(lang);
    assert.ok(odds.toLowerCase().includes(base), odds);
    assert.ok(odds.includes('70/25/5'), odds);
    const g = fill(lang.oddsGuarantee, { rare: PITY.rare, magic: PITY.magic });
    assert.ok(g.toLowerCase().includes(guarantee) && g.includes('7') && g.includes('20'), g);
    assert.doesNotMatch(odds + g, /\{/);
  }
});

test('economy UI: m:ss clock, the free-ticket line has room, the new strings fill and the touch wording names no keys', () => {
  assert.deepEqual([0, 1, 1000, 59001, 120000, 119999].map(formatClock), ['0:00', '0:01', '0:01', '1:00', '2:00', '2:00']);
  assert.equal(formatClock(NaN), '0:00');
  for (const right of [940, 850, 576]) for (const needGo of [false, true]) {
    const k = chestsLayout({ ts: 44, right, needGo });
    assert.ok(k.free.x >= k.pity.x + k.pity.w && k.free.x + k.free.w <= right + 1e-9 && k.free.h >= 24, `free line at right ${right}`);
  }
  for (const lang of [strings.es.game, strings.en.game]) {
    const hint = fill(lang.noTickets, { time: '1:30' });
    assert.ok(hint.includes('1:30') && !/\{/.test(hint), hint);
    assert.ok(fill(lang.freeIn, { time: '0:05' }).includes('0:05'));
        assert.doesNotMatch(hint + lang.freeIn + lang.noMilestone, /\b(Enter|Esc|Space|arrows?|flechas?|keys?|teclas?)\b|[←→]/i);
  }
  assert.equal(fill(strings.es.game.freeIn, { time: '1:05' }), 'Ticket gratis en 1:05');
  assert.equal(fill(strings.en.game.freeIn, { time: '1:05' }), 'Free ticket in 1:05');
});

// ---- pass 2: the live jury meter (breakdown + layout + strings) ----
import { breakdown } from '../src/game/style-chests/logic.js';
import { meterFill, juryText, slotBadge, METER_MAX } from '../src/game/style-chests/view.js';

const allLooks = () => {
  const looks = [{}];
  for (const slot of SLOTS) {
    const next = [];
    for (const l of looks) for (const o of LOOK_OPTIONS[slot]) next.push({ ...l, [slot]: o });
    looks.splice(0, looks.length, ...next);
  }
  return looks;
};

test('breakdown: slot points and the set bonus add up to scoreLook for every look of every theme', () => {
  const looks = allLooks();
  assert.equal(looks.length, 5 * 5 * 5 * 6);
  for (const t of THEMES) for (const look of looks) {
    const b = breakdown(look, t.id);
    const s = scoreLook(look, t.id);
    const sum = SLOTS.reduce((a, slot) => a + b.slots[slot].points, 0) + b.setBonus + b.scene.points;
    assert.equal(sum, s.score, `${t.id} ${JSON.stringify(look)}`);
    assert.deepEqual(b.scene, { owned: false, points: 0 }); // no backdrop in the look: the old rules
    assert.equal(b.score, s.score);
    assert.equal(b.stars, starsFor(s.score));
    assert.equal(b.setBonus, s.bonusComplete ? 2 : 0);
    assert.equal(SLOTS.filter((slot) => b.slots[slot].liked).length, s.matches);
    for (const slot of SLOTS) assert.equal(b.slots[slot].points, b.slots[slot].rarityPoints + (b.slots[slot].liked ? 2 : 0));
  }
});

test('breakdown: pointsToNext boundaries (0 -> 5, 4 -> 1, 5 -> 4, 8 -> 1, 9 -> max)', () => {
  assert.deepEqual([breakdown(defaultLook(), 'fiesta').score, breakdown(defaultLook(), 'fiesta').nextStars, breakdown(defaultLook(), 'fiesta').pointsToNext], [0, 2, 5]);
  // Looks hitting each score on the fiesta theme (found by search, so the table pins the real rules).
  const byScore = new Map();
  for (const look of allLooks()) { const b = breakdown(look, 'fiesta'); if (!byScore.has(b.score)) byScore.set(b.score, b); }
  const table = [[4, 2, 1], [5, 3, 4], [8, 3, 1], [9, null, null]];
  for (const [score, next, pts] of table) {
    const b = byScore.get(score);
    assert.ok(b, `a fiesta look scores ${score}`);
    assert.deepEqual([b.nextStars, b.pointsToNext], [next, pts], `score ${score}`);
  }
  for (const b of byScore.values()) {
    if (b.score >= 9) assert.deepEqual([b.nextStars, b.pointsToNext], [null, null]);
    else if (b.score >= 5) assert.deepEqual([b.nextStars, b.pointsToNext], [3, 9 - b.score]);
    else assert.deepEqual([b.nextStars, b.pointsToNext], [2, 5 - b.score]);
  }
});

test('breakdown: the defaults earn nothing, unknown input is ignored, the look is not mutated', () => {
  const b = breakdown(deepFreeze(defaultLook()), 'playa');
  assert.deepEqual([b.score, b.stars, b.setBonus], [0, 1, 0]);
  for (const slot of SLOTS) assert.deepEqual(b.slots[slot], { liked: false, rarityPoints: 0, points: 0 });
  assert.deepEqual(breakdown(undefined, 'nope').score, 0);
});

test('meter: fill fraction, badges and text', () => {
  assert.deepEqual([meterFill(0), meterFill(METER_MAX), meterFill(METER_MAX + 5), meterFill(-3), meterFill(NaN)], [0, 1, 1, 0, 0]);
  assert.ok(Math.abs(meterFill(METER_MAX / 2) - 0.5) < 1e-9);
  assert.equal(slotBadge({ liked: false, rarityPoints: 0, points: 0 }), null);
  assert.deepEqual(slotBadge({ liked: true, rarityPoints: 0, points: 2 }), { check: true, label: '+2' });
  assert.deepEqual(slotBadge({ liked: false, rarityPoints: 1, points: 1 }), { check: false, label: '+1' });
  assert.deepEqual(slotBadge({ liked: true, rarityPoints: 2, points: 4 }), { check: true, label: '+4' });
  const mid = breakdown({ ...DEFAULTS, bow: 'violet' }, 'fiesta'); // liked rare bow: 2 + 1 points
  assert.equal(mid.score, 3);
  assert.equal(juryText(strings.es.game, mid), 'Jurado: 3 puntos · 2 más para 2 estrellas');
  assert.equal(juryText(strings.en.game, mid), 'Jury: 3 points · 2 more for 2 stars');
  const top = { ...mid, score: 12, nextStars: null, pointsToNext: null };
  assert.equal(juryText(strings.es.game, top), 'Jurado: 12 puntos · ¡Puntaje máximo!');
  assert.equal(juryText(strings.en.game, { ...mid, score: 1 }).startsWith('Jury: 1 point '), true);
  for (const lang of [strings.es.game, strings.en.game]) {
    assert.doesNotMatch(juryText(lang, mid), /[{}]/);
    assert.match(fill(lang.resultScore, { score: 7 }), /7/);
  }
});

test('meter layout: inside the canvas, between the side cards, clear of the dog, the controls and the safe areas', () => {
  for (const ts of [44, 60, 118]) for (const reserve of [0, 120, 380]) for (const bottom of [0, 20, 28]) {
    const right = W - Math.max(20, reserve);
    const l = runwayLayout({ ts, right, bottom });
    const m = l.meter;
    const tag = `ts ${ts} reserve ${reserve} bottom ${bottom}`;
    assert.ok(m.x >= 0 && m.y >= 0 && m.x + m.w <= W && m.y + m.h <= H - bottom, `inside the canvas, ${tag}`);
    assert.ok(m.y >= l.frame.top, `below the top bar (and its right reserve), ${tag}`);
    assert.ok(m.h >= 30 && m.w >= 150, `big enough, ${tag}`);
    assert.ok(m.bar.x >= m.x && m.bar.x + m.bar.w <= m.x + m.w && m.bar.y >= m.y && m.bar.y + m.bar.h <= m.y + m.h, `bar in meter, ${tag}`);
    assert.deepEqual(m.ticks.map((t) => t.stars), [2, 3]);
    for (const t of m.ticks) assert.ok(t.x > m.bar.x && t.x < m.bar.x + m.bar.w, `tick on the bar, ${tag}`);
    assert.ok(m.ticks[0].x < m.ticks[1].x);
    const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const controls = buildControls({ screen: 'play', view: 'runway', ts, right, bottom });
    for (const c of controls) assert.ok(!overlap(m, c), `meter overlaps ${c.id}, ${tag}`);
    assert.ok(l.dog.cy + l.dog.r * 1.1 <= m.y + 1, `dog above the meter, ${tag}`);
    assert.ok(l.dog.r > 30, `dog stays visible, ${tag}`);
    assert.ok(m.y >= l.theme.starsY + 12, `below the theme stars, ${tag}`);
    assert.ok(m.y + m.h <= l.show.y, `above Desfilar, ${tag}`);
    for (const s of l.slots) assert.ok(!overlap(m, s), `meter overlaps the ${s.slot} card, ${tag}`);
  }
});

test('strings: the jury texts exist in es and en and name no keys', () => {
  for (const lang of [strings.es.game, strings.en.game]) {
    for (const k of ['jury', 'juryMax', 'pointOne', 'pointMany', 'resultScore']) assert.equal(typeof lang[k], 'string', k);
  }
  assert.equal(strings.es.game.resultScore, 'Puntaje {score}');
  assert.equal(strings.es.game.juryMax, 'Jurado: {score} {points} · ¡Puntaje máximo!');
});

// ---- pass 2 fix: the meter's inner geometry (text above the bar, tick labels clear of both) ----
import { meterGeometry, meterLineCount, juryLines, METER_LINE_H, METER_LINE_SMALL } from '../src/game/style-chests/view.js';

const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const within = (a, o) => a.x >= o.x - 1e-9 && a.y >= o.y - 1e-9 && a.x + a.w <= o.x + o.w + 1e-9 && a.y + a.h <= o.y + o.h + 1e-9;
const worstChars = (lang) => Math.max(juryText(lang, { score: 88, nextStars: 3, pointsToNext: 88 }).length, juryText(lang, { score: 88, nextStars: null }).length);

test('meter geometry: text lines sit above the bar, tick labels clear of the text, all inside the meter and the canvas', () => {
  for (const lines of [1, 2]) for (const ts of [44, 60, 118]) for (const reserve of [0, 120, 380]) for (const bottom of [0, 20, 28]) {
    const right = W - Math.max(20, reserve);
    const l = runwayLayout({ ts, right, bottom, lines });
    const m = l.meter;
    const tag = `lines ${lines} ts ${ts} reserve ${reserve} bottom ${bottom}`;
    assert.equal(m.lines, lines, tag);
    assert.equal(m.textLines.length, lines, tag);
    assert.equal(METER_LINE_H, 22);
    const lineH = ts > 100 ? METER_LINE_SMALL : METER_LINE_H;
    const g = meterGeometry({ meter: m, lines });
    assert.deepEqual(g.textLines, m.textLines);
    const canvas = { x: 0, y: 0, w: W, h: H - bottom };
    const boxes = [...g.textLines.map((t) => ({ x: m.x, w: m.w, y: t.y, h: t.h })), g.bar, ...g.ticks.map((t) => t.box)];
    for (const b of boxes) assert.ok(within(b, m) && within(b, canvas), `inside meter and canvas, ${tag}`);
    g.textLines.forEach((t, i) => {
      assert.equal(t.h, lineH);
      if (i > 0) assert.ok(t.y >= g.textLines[i - 1].y + g.textLines[i - 1].h - 1e-9, `lines stack, ${tag}`);
    });
    const textEnd = Math.max(...g.textLines.map((t) => t.y + t.h));
    assert.ok(g.bar.y >= textEnd + 4, `bar below the text, ${tag}`);
    for (const t of g.ticks) {
      for (const tl of g.textLines) assert.ok(!hit(t.box, { x: m.x, w: m.w, y: tl.y, h: tl.h }), `tick label touches the text, ${tag}`);
      assert.ok(t.box.y >= textEnd + 4 - 1e-9, `tick label at least 4 below the text, ${tag}`);
      assert.ok(t.box.x <= t.x && t.x <= t.box.x + t.box.w && t.lineY >= g.bar.y - 4 && t.lineY + t.lineH <= g.bar.y + g.bar.h + 4, `tick mark on the bar, ${tag}`);
      assert.ok(t.box.y + t.box.h + 4 <= l.show.y, `tick label 4 above Desfilar, ${tag}`);
    }
    assert.ok(g.bar.y + g.bar.h + 4 <= l.show.y, `bar 4 above Desfilar, ${tag}`);
    assert.ok(m.y + m.h + 4 <= l.show.y, `meter 4 above Desfilar, ${tag}`);
    const controls = buildControls({ screen: 'play', view: 'runway', ts, right, bottom });
    for (const c of controls) assert.ok(!hit(m, c), `meter overlaps ${c.id}, ${tag}`);
    for (const s of l.slots) assert.ok(!hit(m, s), `meter overlaps ${s.slot} card, ${tag}`);
    assert.ok(l.dog.cy + l.dog.r * 1.1 <= m.y + 1 && l.dog.r > 30, `dog above the meter, ${tag}`);
    assert.ok(m.h >= lines * lineH + 14 + 8, `meter height follows the line count, ${tag}`);
  }
  assert.ok(runwayLayout({ ts: 44, right: 940, lines: 2 }).meter.h > runwayLayout({ ts: 44, right: 940, lines: 1 }).meter.h);
});

test('meter lines: decided from the worst-case text width and the meter width; drawn lines match the layout', () => {
  for (const [lang, wide] of [[strings.es.game, 2], [strings.en.game, 1]]) {
    const chars = worstChars(lang);
    for (const [ts, expected] of [[44, wide], [60, wide], [118, 2]]) {
      const l = runwayLayout({ ts, right: 940, bottom: 0, lines: meterLineCount(chars, runwayLayout({ ts, right: 940 }).meter.w) });
      assert.equal(l.meter.lines, expected, `ts ${ts} chars ${chars}`);
      for (const b of [{ score: 0, nextStars: 2, pointsToNext: 5, stars: 1 }, { score: 16, nextStars: null, pointsToNext: null, stars: 3 }, { score: 88, nextStars: 3, pointsToNext: 88, stars: 2 }]) {
        const drawn = juryLines(lang, b, l.meter.lines);
        assert.equal(drawn.length, l.meter.lines);
        assert.equal(drawn.join(' · '), juryText(lang, b));
      }
    }
  }
  assert.equal(meterLineCount(10, 380), 1);
  assert.equal(meterLineCount(200, 150), 2);
});

// ---- pass 3: three chest tiers (wood, silver, gold) ----
import { TIERS, TIER_ORDER } from '../src/game/style-chests/data.js';
import { bestTierFor, tierValueHint } from '../src/game/style-chests/logic.js';
import { oddsLine } from '../src/game/style-chests/view.js';

const rich = (extra = {}) => ({ ...newState('barbie'), tickets: 10, ...extra });
const idsOf = (rarity) => PIECES.filter((p) => p.rarity === rarity).map((p) => p.id);

test('tiers data: wood 1 ticket 70/25/5, silver 2 tickets 0/85/15, gold 4 tickets 0/50/50, in this order; ODDS stays the wood odds', () => {
  assert.deepEqual(TIER_ORDER, ['wood', 'silver', 'gold']);
  assert.deepEqual(TIERS, {
    wood: { cost: 1, odds: { common: 70, rare: 25, magic: 5 } },
    silver: { cost: 2, odds: { common: 0, rare: 85, magic: 15 } },
    gold: { cost: 4, odds: { common: 0, rare: 50, magic: 50 } },
  });
  for (const t of TIER_ORDER) assert.equal(TIERS[t].odds.common + TIERS[t].odds.rare + TIERS[t].odds.magic, 100);
  assert.deepEqual(ODDS, TIERS.wood.odds);
});

test('tier odds: 20000 seeded rolls per tier land within 3 points of the table; silver and gold never give common', () => {
  for (const tier of TIER_ORDER) {
    const random = seeded(99);
    const hits = { common: 0, rare: 0, magic: 0 };
    const N = 20000;
    for (let i = 0; i < N; i += 1) {
      const r = rollChest(rich(), random, tier);
      hits[r.rarity] += 1;
      assert.equal(r.tier, tier);
      assert.equal(r.cost, TIERS[tier].cost);
      assert.equal(r.state.tickets, 10 - TIERS[tier].cost + r.ticketsFromBrillos);
    }
    for (const r of RARITIES) assert.ok(Math.abs((hits[r] / N) * 100 - TIERS[tier].odds[r]) < 3, `${tier} ${r}: ${hits[r] / N}`);
    if (tier !== 'wood') assert.equal(hits.common, 0, `${tier} gave a common`);
  }
});

test('rollChest: the tier defaults to wood and the result carries tier and cost', () => {
  const a = rollChest(newState('barbie'), seeded(7));
  const b = rollChest(newState('barbie'), seeded(7), 'wood');
  assert.deepEqual(a, b);
  assert.deepEqual([a.tier, a.cost], ['wood', 1]);
  const g = rollChest(rich(), seeded(3), 'gold');
  assert.equal(g.state.tickets, 6);
  assert.equal(g.state.pityRare, 0);
  assert.equal(g.state.pityMagic, g.rarity === 'magic' ? 0 : 1);
});

test('canOpen and no-tickets per tier: unaffordable leaves the very same state and no piece', () => {
  const cases = [['wood', 0, false], ['wood', 1, true], ['silver', 1, false], ['silver', 2, true], ['gold', 3, false], ['gold', 4, true]];
  for (const [tier, tickets, ok] of cases) {
    const s = deepFreeze({ ...newState('barbie'), tickets });
    assert.equal(canOpen(s, tier), ok, `${tier} with ${tickets}`);
    if (ok) continue;
    const r = rollChest(s, () => { throw new Error('random must not be read'); }, tier);
    assert.equal(r.state, s);
    assert.deepEqual([r.piece, r.rarity, r.error, r.tier, r.cost, r.brillosGained, r.pityTriggered], [null, null, 'no-tickets', tier, TIERS[tier].cost, 0, null]);
  }
  assert.equal(canOpen(newState('barbie')), true);
  assert.equal(canOpen({ ...newState('barbie'), tickets: 0 }), false);
});

test('pity still holds with a tier mix: silver resets the rare counter, gold or magic the magic one, every chest counts', () => {
  // six wood commons, then a silver chest: rare or better, rare counter back to 0, magic counter keeps counting
  let s = rich({ tickets: 100 });
  for (let i = 0; i < 6; i += 1) s = rollChest(s, () => 0, 'wood').state;
  assert.deepEqual([s.pityRare, s.pityMagic], [6, 6]);
  const silver = rollChest(s, () => 0, 'silver');
  assert.equal(silver.rarity, 'rare');
  assert.deepEqual([silver.state.pityRare, silver.state.pityMagic, silver.pityTriggered], [0, 7, null]);
  // a wood chest at 6 without a rare is still forced to rare or better
  const forced = rollChest(s, () => 0, 'wood');
  assert.notEqual(forced.rarity, 'common');
  assert.equal(forced.pityTriggered, 'rare');
  // 19 silver chests never give a magic with a low roll; the 20th chest of ANY tier is then magic
  let t = rich({ tickets: 200 });
  for (let i = 0; i < 19; i += 1) {
    const r = rollChest(t, () => 0, 'silver');
    assert.equal(r.rarity, 'rare');
    t = r.state;
  }
  assert.equal(t.pityMagic, 19);
  for (const tier of TIER_ORDER) {
    const r = rollChest(t, () => 0, tier);
    assert.equal(r.rarity, 'magic', tier);
    assert.equal(r.pityTriggered, 'magic');
    assert.deepEqual([r.state.pityMagic, r.state.pityRare], [0, 0]);
  }
  // a natural magic from gold resets the magic counter
  const naturalMagic = rollChest({ ...rich(), pityMagic: 5, pityRare: 3 }, () => 0.99, 'gold');
  assert.equal(naturalMagic.rarity, 'magic');
  assert.deepEqual([naturalMagic.state.pityRare, naturalMagic.state.pityMagic], [0, 0]);
});

test('tiers keep the piece rules: prefer an unowned piece of the rolled rarity, duplicates give brillos', () => {
  const rares = idsOf('rare');
  const one = rollChest(rich({ owned: rares.slice(1) }), () => 0, 'silver');
  assert.equal(one.piece.id, rares[0]);
  assert.equal(one.duplicate, false);
  const dup = rollChest(rich({ owned: rares, brillos: 2 }), () => 0, 'silver');
  assert.equal(dup.duplicate, true);
  assert.deepEqual([dup.brillosGained, dup.ticketsFromBrillos, dup.state.brillos, dup.state.tickets], [3, 1, 0, 10 - 2 + 1]);
});

test('tierValueHint: exact chance of a new piece on hand-made states', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  const none = rich();
  assert.deepEqual(tierValueHint(none, 'wood'), { unownedRarePieces: 8, unownedMagicPieces: 3, chanceNew: 1 });
  for (const t of TIER_ORDER) near(tierValueHint(none, t).chanceNew, 1);
  const raresOwned = rich({ owned: idsOf('rare') });
  assert.deepEqual([tierValueHint(raresOwned, 'wood').unownedRarePieces, tierValueHint(raresOwned, 'wood').unownedMagicPieces], [0, 3]);
  near(tierValueHint(raresOwned, 'wood').chanceNew, 0.75);
  near(tierValueHint(raresOwned, 'silver').chanceNew, 0.15);
  near(tierValueHint(raresOwned, 'gold').chanceNew, 0.5);
  const commonsOwned = rich({ owned: idsOf('common') });
  near(tierValueHint(commonsOwned, 'wood').chanceNew, 0.3);
  near(tierValueHint(commonsOwned, 'silver').chanceNew, 1);
  near(tierValueHint(commonsOwned, 'gold').chanceNew, 1);
  const upperOwned = rich({ owned: [...idsOf('rare'), ...idsOf('magic')] });
  near(tierValueHint(upperOwned, 'wood').chanceNew, 0.7);
  assert.equal(tierValueHint(upperOwned, 'silver').chanceNew, 0);
  assert.equal(tierValueHint(upperOwned, 'gold').chanceNew, 0);
  assert.deepEqual(tierValueHint(upperOwned, 'gold'), { unownedRarePieces: 0, unownedMagicPieces: 0, chanceNew: 0 });
  for (const t of TIER_ORDER) assert.equal(tierValueHint(full(), t).chanceNew, 0);
  const frozen = deepFreeze(rich({ owned: ['bow:violet'] }));
  assert.equal(tierValueHint(frozen, 'silver').unownedRarePieces, 7);
});

test('tierValueHint agrees with 20000 simulated rolls within 3 points (rollChest prefers unowned, falls back to a duplicate)', () => {
  const states = [rich(), rich({ owned: idsOf('rare') }), rich({ owned: [...idsOf('common'), idsOf('magic')[0]] }), rich({ owned: [...idsOf('rare'), ...idsOf('magic'), ...idsOf('common').slice(0, 3)] })];
  for (const s of states) for (const tier of TIER_ORDER) {
    const random = seeded(2025);
    const N = 20000;
    let fresh = 0;
    for (let i = 0; i < N; i += 1) if (!rollChest(s, random, tier).duplicate) fresh += 1;
    const predicted = tierValueHint(s, tier).chanceNew * 100;
    assert.ok(Math.abs((fresh / N) * 100 - predicted) < 3, `${tier}: simulated ${(fresh / N) * 100} vs hint ${predicted}`);
  }
});

test('bestTierFor: the most expensive tier the tickets pay for, null when none', () => {
  const pick = (tickets) => bestTierFor({ ...newState('barbie'), tickets });
  assert.deepEqual([0, 1, 2, 3, 4, 5, 99].map(pick), [null, 'wood', 'silver', 'silver', 'gold', 'gold', 'gold']);
});

test('chests layout: each column holds sprite, plate and chance line in order, inside the canvas, above the hint', () => {
  for (const ts of [44, 60, 118]) for (const reserve of [0, 120, 380]) for (const bottom of BOTTOMS) for (const needGo of [false, true]) {
    const right = W - reserve;
    const where = `ts ${ts} reserve ${reserve} bottom ${bottom} needGo ${needGo}`;
    const k = chestsLayout({ ts, right, bottom, needGo });
    assert.equal(k.chests.length, 3);
    assert.deepEqual(k.chests.map((c) => c.tier), TIER_ORDER);
    k.chests.forEach((c, i) => {
      assert.equal(c.id, `chest:${i}`);
      assert.ok(c.w >= ts && c.h >= ts, `control size ${where}`);
      assert.ok(c.sprite.h >= 40 && c.sprite.y === c.y && c.plankY > c.sprite.y && c.plankY + 12 <= c.plate.y, `sprite and shelf ${where}`);
      assert.ok(c.plate.y + c.plate.h <= c.chance.y && c.plate.h >= 22 && c.chance.h >= 18, `plate above chance ${where}`);
      for (const r of [c.plate, c.chance]) {
        assert.ok(r.x >= c.x && r.x + r.w <= c.x + c.w + 1e-9 && r.y >= c.y && r.y + r.h <= c.y + c.h + 1e-9, `inside its control ${where}`);
        assert.ok(r.x >= 0 && r.x + r.w <= W && r.y + r.h <= H - bottom, `inside the canvas ${where}`);
      }
      assert.ok(c.plate.w >= 140, `plate fits '2 tickets' ${where}`);
      assert.ok(k.hint.y - 9 >= c.chance.y + c.chance.h + 4, `hint below the chance line ${where}`);
      assert.ok(c.y >= k.pity.y + k.pity.h, `chests clear of the pity bar ${where}`);
    });
    for (let i = 1; i < 3; i += 1) assert.ok(k.chests[i].x >= k.chests[i - 1].x + k.chests[i - 1].w, `columns do not overlap ${where}`);
    assert.ok(k.hint.y + 9 <= H - bottom, `hint above the strip ${where}`);
    if (k.go) assert.ok(k.hint.y + 9 <= k.go.y && k.chests[0].y + k.chests[0].h <= k.go.y, `clear of the Go button ${where}`);
    const list = buildControls({ screen: 'game', view: 'chests', ts, right, bottom, needGo });
    for (const c of list) assert.ok(c.w >= ts - 1e-9 && c.h >= ts - 1e-9 && c.y + c.h <= H - bottom + 1e-9, `${c.id} ${where}`);
    assert.deepEqual(list.filter((c) => c.id.startsWith('chest:')).map((c) => c.id), ['chest:0', 'chest:1', 'chest:2']);
  }
});

test('chests focus: left and right walk wood, silver, gold and stop at the ends', () => {
  const list = buildControls({ ts: 44, right: 850, screen: 'game', view: 'chests' });
  assert.equal(moveFocus(list, 'chest:0', 'right'), 'chest:1');
  assert.equal(moveFocus(list, 'chest:1', 'right'), 'chest:2');
  assert.equal(moveFocus(list, 'chest:2', 'right'), 'chest:2');
  assert.equal(moveFocus(list, 'chest:2', 'left'), 'chest:1');
  assert.equal(moveFocus(list, 'chest:0', 'left'), 'chest:0');
});

test('tier strings: es and en name the tiers, price them, hint the chance and explain a missing-tickets tap', () => {
  const expected = {
    es: { tiers: ['Madera', 'Plata', 'Oro'], one: '1 ticket', many: '2 tickets', chance: 'Pieza nueva: 62%', need: 'Te faltan 3 tickets', needOne: 'Te falta 1 ticket', pick: 'Elegí un cofre', gold: 'Cofre de oro' },
    en: { tiers: ['Wood', 'Silver', 'Gold'], one: '1 ticket', many: '2 tickets', chance: 'New piece: 62%', need: 'You need 3 more tickets', needOne: 'You need 1 more ticket', pick: 'Pick a chest', gold: 'Gold chest' },
  };
  for (const [name, lang] of [['es', strings.es.game], ['en', strings.en.game]]) {
    const e = expected[name];
    assert.deepEqual(TIER_ORDER.map((t) => lang.tiers[t]), e.tiers);
    assert.equal(lang.costOne, e.one);
    assert.equal(fill(lang.costMany, { n: 2 }), e.many);
    assert.equal(fill(lang.newChance, { pct: 62 }), e.chance);
    assert.equal(fill(lang.needTickets, { n: 3 }), e.need);
    assert.equal(lang.needTicket, e.needOne);
    assert.equal(lang.tierChest.gold, e.gold);
    assert.ok(lang.openHint.startsWith(e.pick), lang.openHint);
    assert.ok(lang.openHintTouch.startsWith(e.pick), lang.openHintTouch);
    assert.doesNotMatch(lang.openHintTouch, /\b(Enter|Esc|Space|arrows?|flechas?|keys?|teclas?)\b|[←→↑↓]/i);
    assert.ok(lang.openHintTouch.length > 0 && lang.openHintTouch !== lang.openHint);
  }
});

test('odds text lists the three tiers base odds and keeps the pity note truthful (es and en)', () => {
  for (const [lang, names, base] of [[strings.es.game, ['Madera', 'Plata', 'Oro'], 'probabilidades base'], [strings.en.game, ['Wood', 'Silver', 'Gold'], 'base odds']]) {
    const line = oddsLine(lang);
    assert.ok(line.toLowerCase().includes(base), line);
    assert.doesNotMatch(line, /[{}]|undefined|NaN/);
    for (const [i, n] of names.entries()) {
      const o = TIERS[TIER_ORDER[i]].odds;
      assert.ok(line.includes(`${n} ${o.common}/${o.rare}/${o.magic}`), `${n} in ${line}`);
    }
    const g = fill(lang.oddsGuarantee, PITY);
    assert.ok(g.includes('7') && g.includes('20'), g);
  }
});

// ---- probes: does the tier decision change the pace? ----
// A saver waits to pay for gold while gold can still give it a new piece; stuck at the free-ticket cap (3) it spends what it can.
function playSaver(seed) {
  const random = seeded(seed);
  let s = newState('barbie');
  let now = 0;
  let last;
  for (let guard = 0; guard < 6000 && collectionProgress(s).owned < PIECES.length; guard += 1) {
    s = refill(s, now);
    const useful = [...TIER_ORDER].reverse().filter((t) => tierValueHint(s, t).chanceNew > 0);
    const top = useful[0]; // the most expensive tier that can still give something new
    if (top && canOpen(s, top)) { s = rollChest(s, random, top).state; continue; }
    let paid = false;
    for (let turn = 0; turn < THEMES.length && !paid; turn += 1) {
      last = nextTheme(s, last);
      const r = performShow(s, last, defaultLook());
      s = r.state;
      paid = r.ticketsEarned > 0;
    }
    if (paid) continue;
    if (s.tickets < FREE_TICKET_CAP) { now += nextFreeIn(s, now); continue; } // saving up
    const fallback = useful.find((t) => canOpen(s, t));
    if (!fallback) { now += nextFreeIn(s, now) ?? FREE_TICKET_MS; continue; }
    s = rollChest(s, random, fallback).state;
  }
  return { owned: collectionProgress(s).owned, minutes: now / MIN };
}

test('saver probe: waiting to afford gold still completes the collection in a finite time (median of 200 runs, vs wood only)', () => {
  const saver = RUNS.map((seed) => playSaver(seed));
  const wood = RUNS.map((seed) => play(seed, false).minutes);
  const m = median(saver.map((r) => r.minutes));
  const w = median(wood);
  console.log(`# saver median ${m} min (min ${Math.min(...saver.map((r) => r.minutes))}, max ${Math.max(...saver.map((r) => r.minutes))}) vs wood-only median ${w} min`);
  assert.ok(saver.every((r) => r.owned === PIECES.length), 'a saver run did not finish');
  assert.ok(Number.isFinite(m) && m < 300, `saver median ${m} minutes`); // pass 5: bound 200 -> 300 for the bigger pool (21 pieces)
});

// ---- pass 4: synthesized sound (sound.js is pure data; main.js owns the Web Audio graph) ----
import {
  EVENTS, SFX, MAX_VOICES, VARIANT_SEMITONES, voicesFor, totalDuration, peakVoices, busOf, resultCues, meterCross,
  masterGain, dbToGain, pitchOf, canStartVoice, activeAt,
} from '../src/game/style-chests/sound.js';

const SOUND_CASES = [
  ...EVENTS.filter((e) => e !== 'show_done').map((e) => [e, {}]),
  ['show_done', { stars: 1 }], ['show_done', { stars: 2 }], ['show_done', { stars: 3 }],
];

test('sound: every event of the game exists and has voices; nothing else is in the table', () => {
  assert.deepEqual(Object.keys(SFX).sort(), [...EVENTS].sort());
  for (const e of ['tap', 'tab', 'shake', 'reveal_common', 'reveal_rare', 'reveal_magic', 'duplicate', 'brillos_ticket', 'star', 'show_done', 'error', 'meter_tick', 'equip']) assert.ok(EVENTS.includes(e), e);
  for (const [e, opts] of SOUND_CASES) assert.ok(voicesFor(e, opts).length > 0, e);
  assert.deepEqual(Object.keys(SFX.show_done), ['star_1', 'star_2', 'star_3']);
  assert.deepEqual(voicesFor('nope'), []);
  assert.ok(['ui', 'sfx'].includes(busOf('tap')) && busOf('tap') === 'ui' && busOf('reveal_magic') === 'sfx');
});

test('sound: every voice is in range (80-4000 Hz, even slid and at every variant), quiet (<= -9 dB) and well formed', () => {
  for (const [e, opts] of SOUND_CASES) for (const variant of [0, 1, 2]) for (const v of voicesFor(e, { ...opts, variant })) {
    const tag = `${e} variant ${variant}`;
    assert.ok(['sine', 'triangle', 'square'].includes(v.wave), tag);
    assert.ok(v.freq >= 80 && v.freq <= 4000, `${tag}: ${v.freq} Hz`);
    if (v.slideTo !== undefined) assert.ok(v.slideTo >= 80 && v.slideTo <= 4000, `${tag}: slide to ${v.slideTo}`);
    assert.ok(v.gainDb <= -9 && v.gainDb > -60, `${tag}: ${v.gainDb} dB`);
    assert.ok(v.start >= 0 && v.dur > 0 && Number.isFinite(v.start + v.dur), tag);
  }
});

test('sound: each event is shorter than 1.6 s and the reveal of a magic piece is the longest', () => {
  for (const [e, opts] of SOUND_CASES) assert.ok(totalDuration(e, opts) < 1.6, `${e} ${totalDuration(e, opts)} s`);
  const magic = totalDuration('reveal_magic');
  assert.ok(magic > 1.2, `a fanfare, not a blip: ${magic} s`);
  for (const [e, opts] of SOUND_CASES) if (e !== 'reveal_magic') assert.ok(totalDuration(e, opts) < magic, `${e} is shorter than reveal_magic`);
  assert.ok(totalDuration('tap') <= 0.1, 'a tap is very short');
  assert.ok(totalDuration('reveal_common') < totalDuration('reveal_rare') && totalDuration('reveal_rare') < magic);
  assert.equal(totalDuration('nope'), 0);
});

test('sound: the rare reveal is an ascending arpeggio of at least 4 notes; common is two soft notes', () => {
  const rare = voicesFor('reveal_rare');
  assert.ok(rare.length >= 4);
  for (let i = 1; i < rare.length; i += 1) {
    assert.ok(rare[i].start > rare[i - 1].start, 'notes follow one another');
    assert.ok(rare[i].freq > rare[i - 1].freq, `note ${i} rises`);
  }
  assert.equal(voicesFor('reveal_common').length, 2);
  const magic = voicesFor('reveal_magic');
  assert.ok(magic.length > rare.length);
  assert.ok(magic.slice(0, 7).every((v, i, a) => i === 0 || v.freq > a[i - 1].freq), 'the climb rises');
  assert.ok(Math.max(...magic.map((v) => v.freq)) > Math.max(...rare.map((v) => v.freq)), 'a shimmering top above the rare one');
});

test('sound: the show jingle is richer with every star (3 > 2 > 1 voices) and still short', () => {
  const n = (stars) => voicesFor('show_done', { stars }).length;
  assert.ok(n(3) > n(2) && n(2) > n(1), `${n(1)} ${n(2)} ${n(3)}`);
  assert.ok(totalDuration('show_done', { stars: 3 }) > totalDuration('show_done', { stars: 1 }));
  assert.equal(n(0), n(1));
  assert.equal(n(7), n(3));
  assert.equal(n(NaN), n(1));
});

test('sound: variants shift the pitch by a small musical interval, stay in range and leave timing and level alone', () => {
  assert.deepEqual(VARIANT_SEMITONES, [0, 2, 4]);
  for (const [e, opts] of SOUND_CASES) {
    const base = voicesFor(e, opts);
    for (const variant of [1, 2]) {
      const shifted = voicesFor(e, { ...opts, variant });
      assert.equal(shifted.length, base.length, e);
      shifted.forEach((v, i) => {
        assert.ok(v.freq > base[i].freq, `${e} variant ${variant} is higher`);
        assert.ok(Math.abs(Math.log2(v.freq / base[i].freq) * 12 - VARIANT_SEMITONES[variant]) < 0.05, `${e}: ${VARIANT_SEMITONES[variant]} semitones`);
        assert.equal(v.start, base[i].start);
        assert.equal(v.dur, base[i].dur);
        assert.equal(v.gainDb, base[i].gainDb);
      });
    }
  }
  const tap = [0, 1, 2].map((variant) => voicesFor('tap', { variant })[0].freq);
  assert.equal(new Set(tap).size, 3);
  assert.deepEqual(voicesFor('tap', { variant: 9 }), voicesFor('tap'));
  assert.deepEqual(voicesFor('tap', { variant: -1 }), voicesFor('tap'));
  assert.deepEqual(voicesFor('tap', { variant: 1.5 }), voicesFor('tap'));
});

test('sound: voicesFor never mutates the table, and arpeggios are expanded to one voice per note', () => {
  const before = JSON.stringify(SFX);
  for (const [e, opts] of SOUND_CASES) voicesFor(e, { ...opts, variant: 2 });
  assert.equal(JSON.stringify(SFX), before);
  for (const [e, opts] of SOUND_CASES) assert.ok(voicesFor(e, opts).every((v) => typeof v.freq === 'number' && v.freqs === undefined), e);
});

test('sound: the master is silent when muted; levels in dB; pitch in semitones', () => {
  assert.equal(masterGain(true), 0);
  assert.ok(masterGain(false) > 0 && masterGain(false) <= 1);
  assert.equal(dbToGain(0), 1);
  assert.ok(Math.abs(dbToGain(-6) - 0.501) < 0.001);
  assert.ok(Math.abs(dbToGain(-20) - 0.1) < 1e-9);
  assert.equal(dbToGain(NaN), 0);
  assert.equal(dbToGain(-Infinity), 0);
  assert.equal(pitchOf(0, 440), 440);
  assert.equal(pitchOf(12, 440), 880);
  assert.equal(pitchOf(-12, 440), 220);
  assert.ok(Math.abs(pitchOf(7, 440) - 659.255) < 0.01);
  assert.equal(pitchOf(0), 440);
});

test('sound: the voice cap stops the 7th voice, and no event needs more than the cap at once', () => {
  assert.equal(MAX_VOICES, 6);
  for (const active of [0, 1, 5]) assert.equal(canStartVoice(active), true, `${active} active`);
  for (const active of [6, 7, 40, NaN, undefined]) assert.equal(canStartVoice(active), false, `${active} active`);
  for (const [e, opts] of SOUND_CASES) assert.ok(peakVoices(e, opts) <= MAX_VOICES, `${e} peaks at ${peakVoices(e, opts)} voices`);
  assert.equal(activeAt([{ start: 0, dur: 1 }, { start: 0.5, dur: 1 }], 0.7), 2);
  assert.equal(activeAt([{ start: 0, dur: 1 }, { start: 0.5, dur: 1 }], 1), 1);
  assert.equal(activeAt([], 0), 0);
});

test('sound: the result plays one star at a time, then the jingle of that many stars', () => {
  for (const stars of [1, 2, 3]) {
    const cues = resultCues(stars);
    assert.equal(cues.length, stars + 1);
    assert.deepEqual(cues.slice(0, stars).map((c) => c.event), Array(stars).fill('star'));
    assert.deepEqual(cues.slice(0, stars).map((c) => c.variant), [0, 1, 2].slice(0, stars), 'every star sounds higher');
    assert.deepEqual(cues.at(-1), { t: cues.at(-1).t, event: 'show_done', stars });
    cues.forEach((c, i) => { if (i) assert.ok(c.t > cues[i - 1].t, 'in order'); });
    assert.ok(cues[0].t >= 0.25 - 1e-9, 'the first star appears at 0.25 s as drawn');
    assert.ok(cues.at(-1).t >= cues[stars - 1].t + totalDuration('star') * 0.4, 'the jingle follows the last star');
  }
});

test('sound: the jury meter ticks only when the score crosses 5 or 9 upward', () => {
  assert.equal(meterCross(4, 5), 0);
  assert.equal(meterCross(8, 9), 2);
  assert.equal(meterCross(0, 14), 2);
  assert.equal(meterCross(0, 7), 0);
  assert.equal(meterCross(5, 6), null);
  assert.equal(meterCross(9, 12), null);
  assert.equal(meterCross(9, 8), null);
  assert.equal(meterCross(5, 4), null);
  assert.equal(meterCross(3, 3), null);
  assert.equal(meterCross(NaN, 9), null);
  assert.equal(meterCross(2, undefined), null);
});

test('sound: the mute is saved with the progress, a save without it loads with the sound on, and erasing keeps it', () => {
  assert.equal(newState('barbie').muted, false);
  assert.equal(sanitize({ v: 1, owned: [] }).muted, false);
  assert.equal(sanitize({ v: 1, owned: [], muted: true }).muted, true);
  for (const bad of ['true', 1, null, 'yes', {}, []]) assert.equal(sanitize({ v: 1, owned: [], muted: bad }).muted, false, JSON.stringify(bad));
  const storage = memoryStorage();
  const a = createSave(storage);
  a.load();
  assert.equal(a.save({ ...newState('lula'), muted: true }), true);
  assert.equal(JSON.parse(storage.m.get(KEY)).muted, true);
  assert.equal(JSON.parse(storage.m.get(KEY)).v, 1, 'still version 1');
  assert.equal(createSave(storage).load().muted, true);
  assert.equal(a.reset().muted, true, 'Borrar progreso keeps the sound setting');
  assert.equal(createSave(storage).load().muted, true);
  // a save written before the mute existed
  const old = { v: 1, ...newState('milo') };
  delete old.muted;
  storage.setItem(KEY, JSON.stringify(old));
  assert.equal(createSave(storage).load().muted, false);
  // rolling a chest and showing a look keep the setting
  const muted = { ...newState('barbie'), muted: true };
  assert.equal(rollChest(muted, seeded(3)).state.muted, true);
  const unmuted = a.load();
  assert.equal(typeof unmuted.muted, 'boolean');
});

test('mute button: at least ts, inside the canvas, right of the tabs and counters, above the content, clear of the page buttons', () => {
  for (const ts of [44, 60, 118]) for (const right of [0, 120, 380].map((reserve) => W - Math.max(20, reserve))) for (const bottom of BOTTOMS) {
    const tag = `ts ${ts} right ${right} bottom ${bottom}`;
    const f = frame({ ts, right });
    const m = f.mute;
    assert.equal(m.id, 'mute');
    assert.ok(m.w >= ts - 1e-9 && m.h >= ts - 1e-9, `size ${m.w}x${m.h}, ${tag}`);
    assert.ok(m.x >= 0 && m.y >= 0 && m.x + m.w <= right + 1e-9 && m.y + m.h <= H, `inside, ${tag}`);
    const apart = (a, b) => a.x + a.w <= b.x + 1e-9 || b.x + b.w <= a.x + 1e-9 || a.y + a.h <= b.y + 1e-9 || b.y + b.h <= a.y + 1e-9;
    for (const t of f.tabs) assert.ok(apart(m, t), `mute over ${t.id}, ${tag}`);
    assert.ok(apart(m, f.counters), `mute over the counters, ${tag}`);
    assert.ok(f.counters.x + f.counters.w <= right + 1e-9 && f.tabs.every((t) => t.x + t.w <= right + 1e-9), tag);
    assert.ok(f.top >= m.y + m.h, `content starts under the mute button, ${tag}`);
    const chests = chestsLayout({ ts, right, bottom });
    assert.ok(apart(m, chests.pity) && apart(m, chests.free), `pity bar clear of the mute, ${tag}`);
    for (const c of buildControls({ ts, right, bottom, screen: 'game', view: 'runway' }).filter((x) => x.id !== 'mute')) assert.ok(apart(m, c), `${c.id}, ${tag}`);
  }
});

test('mute button: it is a control on every game view and modal, last in focus order, reachable by arrows', () => {
  for (const s of STATES.filter((x) => x.screen === 'game')) {
    const list = buildControls({ ts: 44, right: 850, ...s });
    assert.equal(list.at(-1).id, 'mute', JSON.stringify(s));
    assert.equal(list.filter((c) => c.id === 'mute').length, 1);
  }
  const list = buildControls({ ts: 44, right: 850, screen: 'game', view: 'chests' });
  assert.equal(moveFocus(list, 'tab:runway', 'right'), 'mute');
  assert.equal(moveFocus(list, 'mute', 'left'), 'tab:runway');
  assert.equal(hitControl(list, { x: frame({ ts: 44, right: 850 }).mute.x + 5, y: 20 }), 'mute');
});

test('sound strings: on/off labels exist in es and en, and only the keyboard controls name M', () => {
  for (const [lang, on, off] of [[strings.es.game, 'Sonido: sí', 'Sonido: no'], [strings.en.game, 'Sound: on', 'Sound: off']]) {
    assert.equal(lang.soundOn, on);
    assert.equal(lang.soundOff, off);
  }
  assert.match(strings.es.controls, /\bM\b/);
  assert.doesNotMatch(strings.es.controlsTouch + strings.en.controlsTouch, /\bM\b/);
  assert.match(strings.es.controlsTouch + strings.en.controlsTouch, /sonido|sound/i);
});

// ---- pass 4 fix: the counters are drawn from a geometry that fits by construction ----
import { estimateTextWidth, countersGeometry, TICKET_ICON_HALF, BRILLO_ICON_HALF, COUNTER_FONT } from '../src/game/style-chests/view.js';

test('counters: the text width estimate is 0.62 of the font size per character', () => {
  assert.equal(estimateTextWidth('', 22), 0);
  assert.ok(Math.abs(estimateTextWidth('Tickets 2', 22) - 9 * 0.62 * 22) < 1e-9);
  assert.ok(Math.abs(estimateTextWidth('ab', 10) - 12.4) < 1e-9);
  assert.equal(estimateTextWidth(undefined, 22), 0);
});

const counterTexts = (lang, tickets, brillos) => ({ ticketsText: `${lang.tickets} ${tickets}`, brillosText: `${lang.brillos} ${brillos}/${BRILLOS_PER_TICKET}` });

test('counters: groups never overlap, stay inside the counters rect and the mute button, for ts, reserves, languages and values', () => {
  const RESERVES = [0, 120, 380];
  for (const ts of [44, 60, 118]) for (const reserve of RESERVES) for (const bottom of BOTTOMS) for (const lang of [strings.es.game, strings.en.game]) for (const tickets of [0, 9, 99]) for (const brillos of [0, 4]) {
    const right = W - Math.max(20, reserve);
    const f = frame({ ts, right });
    const c = f.counters;
    const g = countersGeometry({ counters: c, ...counterTexts(lang, tickets, brillos), fontSize: 22 });
    const tag = `ts ${ts} right ${right} bottom ${bottom} ${lang.tickets} ${tickets} ${brillos}/5 -> ${JSON.stringify(g)}`;
    assert.ok(g.fontSize >= COUNTER_FONT.min && g.fontSize <= COUNTER_FONT.max, `font ${tag}`);
    const t0 = g.ticket.iconX - TICKET_ICON_HALF;
    const t1 = g.ticket.textX + g.ticket.w;
    const b0 = g.brillos.iconX - BRILLO_ICON_HALF;
    const b1 = g.brillos.textX + g.brillos.w;
    assert.ok(t0 >= c.x - 1e-9, `ticket icon crosses the left edge, ${tag}`);
    assert.ok(g.ticket.textX >= g.ticket.iconX + TICKET_ICON_HALF - 1e-9, `ticket text over its icon, ${tag}`);
    assert.ok(g.brillos.textX >= g.brillos.iconX + BRILLO_ICON_HALF - 1e-9, `sparkles text over its icon, ${tag}`);
    assert.ok(b0 - t1 >= 12 - 1e-9, `groups closer than 12 units (${b0 - t1}), ${tag}`);
    assert.ok(b1 <= c.x + c.w + 1e-9, `crosses the counters rect, ${tag}`);
    const sameRow = c.y < f.mute.y + f.mute.h && f.mute.y < c.y + c.h;
    if (sameRow) assert.ok(b1 <= f.mute.x - 8 + 1e-9, `passes the mute button, ${tag}`);
    // the text drawn is the estimate or less: its real width is estimated with the same factor
    assert.ok(estimateTextWidth(g.brillosText, g.fontSize) <= g.brillos.w + 1e-9, tag);
    assert.ok(estimateTextWidth(g.ticketsText, g.fontSize) * 1.25 <= g.ticket.w + 1e-9, `pulse headroom, ${tag}`);
    if (g.compact) {
      assert.doesNotMatch(g.ticketsText + g.brillosText, /[A-Za-zÁ-ú]/, `compact drops the words, ${tag}`);
      assert.ok(g.ticketsText.endsWith(String(tickets)) && g.brillosText === `${brillos}/${BRILLOS_PER_TICKET}`, tag);
    } else {
      assert.equal(g.ticketsText, `${lang.tickets} ${tickets}`);
    }
  }
});

test('counters: the label stays at 22 when the row is roomy, shrinks (never below 14) when tight, and goes compact only after that', () => {
  const es = strings.es.game;
  const roomy = countersGeometry({ counters: frame({ ts: 44, right: 580 }).counters, ...counterTexts(es, 2, 0) });
  assert.equal(roomy.fontSize, 22);
  assert.equal(roomy.compact, false);
  assert.equal(roomy.ticketsText, 'Tickets 2');
  const tight = countersGeometry({ counters: frame({ ts: 44, right: 940 }).counters, ...counterTexts(es, 99, 4) });
  assert.ok(tight.fontSize < 22 && tight.fontSize >= 14 && !tight.compact, JSON.stringify(tight));
  const narrow = countersGeometry({ counters: { x: 20, y: 8, w: 200, h: 44 }, ...counterTexts(es, 2, 0) });
  assert.equal(narrow.compact, true);
  assert.equal(narrow.ticketsText, '2');
  assert.equal(narrow.brillosText, '0/5');
  assert.ok(narrow.fontSize >= 14);
});

test('mute button: left of the page buttons (right is the reserve edge), with a margin, for every reserve', () => {
  for (const ts of [44, 60, 118]) for (const reserve of [0, 120, 380]) {
    const right = W - Math.max(20, reserve);
    const m = frame({ ts, right }).mute;
    assert.ok(m.x + m.w <= right - 4 + 1e-9, `mute ends at ${m.x + m.w}, right ${right}, ts ${ts}`);
    assert.ok(m.w >= ts - 1e-9 && m.h >= ts - 1e-9);
  }
});

// ---- pass 5: six runway backdrops, a fifth kind of collectible (rules only; the drawing is step B) ----
const own = (...ids) => ({ ...clothesOnly(), owned: [...clothesOnly().owned, ...ids.map((id) => `backdrop:${id}`)] });
const lookWithBackdrop = (look, backdrop) => ({ ...look, backdrop });
const BEST_LIKED = (t) => Object.fromEntries(SLOTS.map((slot) => [slot, t.likes[slot][0]]));

test('backdrops data: six scenes, one per theme, in this order; the default scene is not a piece; SLOTS and DEFAULTS stay clothing-only', () => {
  assert.deepEqual(BACKDROPS, [
    { id: 'party', theme: 'fiesta', rarity: 'rare' },
    { id: 'beach', theme: 'playa', rarity: 'common' },
    { id: 'snow', theme: 'nieve', rarity: 'rare' },
    { id: 'garden', theme: 'jardin', rarity: 'common' },
    { id: 'night', theme: 'noche', rarity: 'rare' },
    { id: 'rainbow', theme: 'arcoiris', rarity: 'magic' },
  ]);
  assert.deepEqual([DEFAULT_BACKDROP, SCENE_BONUS], ['stage', 3]);
  assert.deepEqual(BACKDROP_PIECES, BACKDROPS.map((b) => ({ id: `backdrop:${b.id}`, slot: 'backdrop', option: b.id, rarity: b.rarity })));
  assert.equal(PIECE_BY_ID['backdrop:rainbow'], PIECES.at(-1));
  assert.equal(PIECE_BY_ID[`backdrop:${DEFAULT_BACKDROP}`], undefined);
  assert.deepEqual(SLOTS, ['bow', 'wings', 'collar', 'accessory']);
  assert.deepEqual(Object.keys(DEFAULTS), SLOTS);
  assert.equal(PIECES.filter((p) => SLOTS.includes(p.slot)).length, 15);
});

test('rarity table covers every non-default look option AND every backdrop (adding either without a rarity fails)', () => {
  const ids = [...SLOTS.flatMap((s) => LOOK_OPTIONS[s].filter((o) => o !== DEFAULTS[s] && !FREE[s]?.includes(o)).map((o) => `${s}:${o}`)), ...BACKDROPS.map((b) => `backdrop:${b.id}`)];
  assert.equal(ids.length, 21);
  for (const id of ids) assert.ok(RARITIES.includes(RARITY_TABLE[id]), `${id} has no rarity in RARITY_TABLE`);
  assert.deepEqual(Object.keys(RARITY_TABLE).sort(), [...ids].sort(), 'the table holds nothing but real pieces');
  for (const id of ids) assert.equal(PIECE_BY_ID[id].rarity, RARITY_TABLE[id], id);
  for (const b of BACKDROPS) assert.ok(RARITIES.includes(b.rarity), `backdrop ${b.id} has no rarity`);
});

test('themes <-> backdrops is a bijection: each theme names its own scene and each scene names its theme', () => {
  assert.equal(new Set(THEMES.map((t) => t.backdrop)).size, THEMES.length);
  assert.equal(new Set(BACKDROPS.map((b) => b.theme)).size, BACKDROPS.length);
  assert.equal(THEMES.length, BACKDROPS.length);
  for (const t of THEMES) {
    const b = BACKDROPS.find((x) => x.id === t.backdrop);
    assert.ok(b, `${t.id} names an unknown backdrop ${t.backdrop}`);
    assert.equal(b.theme, t.id);
  }
  for (const b of BACKDROPS) assert.equal(THEMES.find((t) => t.id === b.theme)?.backdrop, b.id);
});

test('sceneFor: the own backdrop once owned, the stage before (and for another theme\'s or an unknown theme)', () => {
  const s = newState('barbie');
  for (const t of THEMES) assert.equal(sceneFor(s, t.id), 'stage');
  const t = own('beach');
  assert.equal(sceneFor(t, 'playa'), 'beach');
  for (const other of THEMES.filter((x) => x.id !== 'playa')) assert.equal(sceneFor(t, other.id), 'stage', other.id);
  assert.equal(sceneFor(full(), 'arcoiris'), 'rainbow');
  assert.equal(sceneFor(full(), 'nope'), 'stage');
  assert.deepEqual(THEMES.map((x) => sceneFor(full(), x.id)), BACKDROPS.map((b) => b.id));
  const frozen = deepFreeze(own('snow'));
  assert.equal(sceneFor(frozen, 'nieve'), 'snow');
});

test('scoreLook: look.backdrop adds the scene bonus only when it is the theme\'s own; the old fields are unchanged', () => {
  const base = { ...defaultLook(), bow: 'violet' };
  const plain = scoreLook(base, 'fiesta');
  assert.deepEqual(plain, { score: 3, matches: 1, bonusComplete: false, sceneBonus: 0 });
  assert.deepEqual(scoreLook(lookWithBackdrop(base, 'party'), 'fiesta'), { score: 6, matches: 1, bonusComplete: false, sceneBonus: 3 });
  for (const wrong of ['stage', 'beach', 'rainbow', 'volcano', undefined, null, '', 7]) {
    assert.deepEqual(scoreLook(lookWithBackdrop(base, wrong), 'fiesta'), plain, String(wrong));
  }
  // every scene pays only on its own theme
  for (const b of BACKDROPS) for (const t of THEMES) {
    assert.equal(scoreLook(lookWithBackdrop(defaultLook(), b.id), t.id).sceneBonus, b.theme === t.id ? 3 : 0, `${b.id} on ${t.id}`);
  }
  assert.equal(scoreLook(lookWithBackdrop(defaultLook(), 'party'), 'nope').sceneBonus, 0);
  const frozen = deepFreeze(lookWithBackdrop(base, 'party'));
  assert.equal(scoreLook(frozen, 'fiesta').score, 6);
});

test('scene bonus through performShow: only on its own theme and only when owned; the caller passes no scene', () => {
  const owned = own('party');
  const look = { ...defaultLook(), bow: 'violet' }; // fiesta: 3 points
  const on = performShow(owned, 'fiesta', look);
  assert.deepEqual([on.score, on.sceneBonus, on.stars, on.error], [6, 3, 2, undefined]);
  // not owned: nothing, even when the look claims the backdrop
  for (const [state, claim] of [[clothesOnly(), undefined], [clothesOnly(), 'party'], [own('beach'), 'party']]) {
    const r = performShow(state, 'fiesta', lookWithBackdrop(look, claim));
    assert.deepEqual([r.score, r.sceneBonus, r.stars], [3, 0, 1]);
  }
  // owned but on another theme: nothing
  const elsewhere = performShow(owned, 'playa', look);
  assert.deepEqual([elsewhere.score, elsewhere.sceneBonus], [1, 0]);
  // every theme x its own scene owned: +3, with the other five scenes owned: still the same score as without
  for (const t of THEMES) {
    const b = t.backdrop;
    const withIt = performShow(own(b), t.id, defaultLook());
    assert.deepEqual([withIt.score, withIt.sceneBonus], [3, 3], t.id);
    const withOthers = performShow(own(...BACKDROPS.map((x) => x.id).filter((id) => id !== b)), t.id, defaultLook());
    assert.deepEqual([withOthers.score, withOthers.sceneBonus], [0, 0], t.id);
  }
});

test('performShow with a scene: milestones still pay per star level reached, and the scene can tip a score over a threshold', () => {
  const noScene = clothesOnly();
  const scene = own('party');
  // 3 points -> 1 star without the scene, 6 -> 2 stars with it
  const three = { ...defaultLook(), bow: 'violet' };
  assert.equal(scoreLook(three, 'fiesta').score, 3);
  const a = performShow(noScene, 'fiesta', three);
  const b = performShow(scene, 'fiesta', three);
  assert.deepEqual([a.stars, a.ticketsEarned, a.sceneBonus], [1, 1, 0]);
  assert.deepEqual([b.stars, b.ticketsEarned, b.sceneBonus, b.state.stars.fiesta, b.state.tickets], [2, 2, 3, 2, scene.tickets + 2]);
  // 7 points -> 2 stars without, 10 -> 3 stars with
  const seven = { bow: 'gold', wings: 'rose', collar: 'none', accessory: 'none' };
  assert.equal(scoreLook(seven, 'fiesta').score, 7);
  const c = performShow(noScene, 'fiesta', seven);
  const d = performShow(scene, 'fiesta', seven);
  assert.deepEqual([c.stars, c.ticketsEarned], [2, 2]);
  assert.deepEqual([d.score, d.stars, d.ticketsEarned, d.sceneBonus], [10, 3, 4, 3]);
  // from 2 stars the scene pays only the extra level, and a repeat pays 0
  const from2 = performShow({ ...scene, stars: { ...scene.stars, fiesta: 2 } }, 'fiesta', seven);
  assert.deepEqual([from2.stars, from2.ticketsEarned], [3, 2]);
  assert.equal(performShow(d.state, 'fiesta', seven).ticketsEarned, 0);
  // a scene that does not cross a threshold changes the score but not the stars or the tickets (clothes 9 -> 12, 3 stars either way)
  const nine = performShow(own('night'), 'noche', { bow: 'gold', wings: 'gold', collar: 'stars', accessory: 'starClip' });
  assert.deepEqual([nine.stars, nine.ticketsEarned], [3, 4]);
  // the old rejections still hold and never read the scene
  for (const [look, error] of [[{ ...defaultLook(), bow: 'gold' }, 'not-owned'], [{ ...defaultLook(), bow: 'nope' }, 'invalid-look'], [{ bow: 'pink' }, 'invalid-look']]) {
    const sceneOnly = { ...newState('barbie'), owned: ['backdrop:party'] }; // no clothes: gold is not owned
    const r = performShow(sceneOnly, 'fiesta', look);
    assert.equal(r.state, sceneOnly);
    assert.equal(r.error, error);
    assert.deepEqual([r.ticketsEarned, r.sceneBonus], [0, 0]);
  }
  assert.equal(performShow(scene, 'nope', three).error, 'unknown-theme');
});

test('breakdown: slots + set bonus + scene equal scoreLook for every look of every theme, with and without every backdrop value', () => {
  const looks = allLooks();
  for (const backdrop of [undefined, 'stage', ...BACKDROPS.map((b) => b.id), 'volcano']) {
    for (const t of THEMES) for (const base of looks) {
      const look = backdrop === undefined ? base : lookWithBackdrop(base, backdrop);
      const b = breakdown(look, t.id);
      const s = scoreLook(look, t.id);
      const own = backdrop === t.backdrop;
      assert.deepEqual(b.scene, { owned: own, points: own ? 3 : 0 }, `${t.id} ${backdrop}`);
      assert.equal(s.sceneBonus, own ? 3 : 0);
      assert.equal(SLOTS.reduce((a, slot) => a + b.slots[slot].points, 0) + b.setBonus + b.scene.points, s.score, `${t.id} ${JSON.stringify(look)}`);
      assert.equal(b.score, s.score);
      assert.equal(b.stars, starsFor(s.score));
    }
  }
  // the next-star distance counts the scene
  const b = breakdown(lookWithBackdrop({ ...defaultLook(), bow: 'violet' }, 'party'), 'fiesta');
  assert.deepEqual([b.score, b.stars, b.nextStars, b.pointsToNext], [6, 2, 3, 3]);
});

test('every theme reaches 3 stars with the 15 clothes only (no scene) AND with the scene (+3)', () => {
  for (const t of THEMES) {
    const look = Object.fromEntries(SLOTS.map((slot) => [slot, t.likes[slot][0]]));
    const plain = performShow(clothesOnly(), t.id, look);
    assert.equal(plain.stars, 3, `${t.id} clothes only scored ${plain.score}`);
    assert.equal(plain.sceneBonus, 0);
    const scened = performShow(full(), t.id, look);
    assert.equal(scened.stars, 3);
    assert.deepEqual([scened.sceneBonus, scened.score], [3, plain.score + 3], t.id);
    assert.equal(scened.ticketsEarned, 4);
  }
  assert.ok(THEMES.every((t) => scoreLook(BEST_LIKED(t), t.id).score >= STAR_THRESHOLDS.three));
});

test('collectionByKind, collectionProgress and ownedScenes count the backdrops; ownedBySlot stays clothing-only', () => {
  const s = newState('barbie');
  assert.deepEqual(collectionByKind(s), { clothing: { owned: 0, total: 15 }, scenes: { owned: 0, total: 6 } });
  assert.deepEqual(ownedScenes(s), []);
  const t = { ...s, owned: ['bow:gold', 'backdrop:night', 'collar:bell', 'backdrop:beach'] };
  assert.deepEqual(collectionByKind(t), { clothing: { owned: 2, total: 15 }, scenes: { owned: 2, total: 6 } });
  assert.deepEqual(collectionProgress(t), { owned: 4, total: 21 });
  assert.deepEqual(ownedScenes(t), ['beach', 'night']); // option ids, in BACKDROPS order
  assert.deepEqual(ownedBySlot(t), { bow: ['pink', 'gold'], wings: ['rainbow', 'none'], collar: ['none', 'bell'], accessory: ['none', 'sweater'] });
  assert.deepEqual(collectionByKind(full()), { clothing: { owned: 15, total: 15 }, scenes: { owned: 6, total: 6 } });
  assert.deepEqual(ownedScenes(full()), BACKDROPS.map((b) => b.id));
  assert.deepEqual(collectionByKind(clothesOnly()), { clothing: { owned: 15, total: 15 }, scenes: { owned: 0, total: 6 } });
  assert.doesNotThrow(() => { collectionByKind(deepFreeze(t)); ownedScenes(deepFreeze(t)); });
  assert.equal(isComplete({ ...clothesOnly(), stars: Object.fromEntries(THEMES.map((x) => [x.id, 3])) }), false, 'the scenes belong to the collection');
});

test('a backdrop is rolled from each tier by its rarity; silver and gold never give a common', () => {
  const missingFrom = (id) => ({ ...full(), tickets: 10, owned: full().owned.filter((x) => x !== id) });
  const cases = [['wood', 'backdrop:beach'], ['wood', 'backdrop:party'], ['wood', 'backdrop:rainbow'], ['silver', 'backdrop:snow'], ['silver', 'backdrop:rainbow'], ['gold', 'backdrop:night'], ['gold', 'backdrop:rainbow']];
  for (const [tier, id] of cases) {
    const random = seeded(20260);
    let seen = 0;
    for (let i = 0; i < 20000; i += 1) {
      const r = rollChest(missingFrom(id), random, tier);
      if (tier !== 'wood') assert.notEqual(r.rarity, 'common', `${tier} gave a common`);
      if (r.piece.id === id) {
        seen += 1;
        assert.equal(r.duplicate, false);
        assert.equal(r.rarity, PIECE_BY_ID[id].rarity);
        assert.ok(r.state.owned.includes(id));
      }
    }
    assert.ok(seen > 0, `${tier} never gave ${id} in 20000 rolls`);
  }
  // a common backdrop never comes from silver or gold, however many rolls
  for (const tier of ['silver', 'gold']) {
    const random = seeded(77);
    for (let i = 0; i < 20000; i += 1) assert.ok(!['backdrop:beach', 'backdrop:garden'].includes(rollChest({ ...newState('barbie'), tickets: 10 }, random, tier).piece.id), tier);
  }
});

test('rolls mix clothes and backdrops in the unowned pool of the rolled rarity; duplicates pay brillos as for any piece', () => {
  const commons = PIECES.filter((p) => p.rarity === 'common').map((p) => p.id);
  const onlyBackdrops = { ...newState('barbie'), tickets: 10, owned: commons.filter((id) => !id.startsWith('backdrop:')) };
  const r = rollChest(onlyBackdrops, seq(0, 0));
  assert.equal(r.piece.slot, 'backdrop');
  assert.equal(r.rarity, 'common');
  const dup = rollChest({ ...full(), tickets: 3, brillos: 3 }, seq(0, 0.99)); // last common = a backdrop, already owned
  assert.deepEqual([dup.duplicate, dup.piece.slot, dup.brillosGained, dup.ticketsFromBrillos], [true, 'backdrop', 1, 0]);
});

test('save: a backdrop id loads, an old save of 15 or fewer ids stays valid, a forged backdrop is dropped', () => {
  const storage = memoryStorage();
  const withScene = { ...newState('lula'), owned: ['bow:gold', 'backdrop:beach', 'backdrop:rainbow'] };
  const a = createSave(storage);
  assert.equal(a.save(withScene), true);
  assert.deepEqual(createSave(storage).load().owned, ['bow:gold', 'backdrop:beach', 'backdrop:rainbow']);
  assert.deepEqual(createSave(storage).load(), withScene);
  // a save written before pass 5 (all 15 clothes, no scene) loads whole and unchanged
  const old = { v: 1, ...clothesOnly(), dog: 'milo' };
  storage.setItem(KEY, JSON.stringify(old));
  const loaded = createSave(storage).load();
  assert.deepEqual(loaded.owned, clothesOnly().owned);
  assert.deepEqual(collectionByKind(loaded), { clothing: { owned: 15, total: 15 }, scenes: { owned: 0, total: 6 } });
  assert.equal(loaded.dog, 'milo');
  // forged ids: unknown scene, the default scene (never a piece), wrong prefix, prototype keys
  storage.setItem(KEY, JSON.stringify({ v: 1, owned: ['backdrop:volcano', 'backdrop:stage', 'backdrop:', 'Backdrop:beach', 'backdrop:garden', 'backdrop:garden', '__proto__', 'backdrop:__proto__'] }));
  assert.deepEqual(createSave(storage).load().owned, ['backdrop:garden']);
  assert.deepEqual(sanitize({ v: 1, owned: ['backdrop:volcano'] }).owned, []);
});

// ---- pass 5 economy probes: re-measured with 21 pieces (chests + shows to finish, next to the old 34) ----
test('economy with 21 pieces: the thoughtful player\'s actions to finish are reported and the ceiling moved past the old 34', () => {
  const runs = RUNS.map((seed) => ({ eyes: play(seed, false), wise: play(seed, true) }));
  const wiseActions = runs.map((r) => r.wise.chests + r.wise.shows);
  const eyes = median(runs.map((r) => r.eyes.minutes));
  const wise = median(runs.map((r) => r.wise.minutes));
  const noWait = runs.filter((r) => r.wise.minutes === 0).length;
  console.log(`# pass 5 thoughtful actions to finish: median ${median(wiseActions)} (chests ${median(runs.map((r) => r.wise.chests))}, shows ${median(runs.map((r) => r.wise.shows))} of which ${median(runs.map((r) => r.wise.paidShows))} paid); chests + paid shows median ${median(runs.map((r) => r.wise.chests + r.wise.paidShows))}, min ${Math.min(...wiseActions)}, max ${Math.max(...wiseActions)}; ${noWait}/200 without waiting; minutes eyes-closed ${eyes}, thoughtful ${wise}`);
  assert.ok(runs.every((r) => r.eyes.owned === PIECES.length && r.wise.owned === PIECES.length), 'every run owns all 21');
  const comparable = median(runs.map((r) => r.wise.chests + r.wise.paidShows)); // the same count as the old 34 (27 chests + 7 shows that paid)
  assert.ok(comparable > 34, `thoughtful finishes in ${comparable} chests + paying shows (was 34 with 15 pieces)`);
});

// ---- Pass 5, step B: drawing and screens. Scenes (scenes.js), their cache, and the pure layout/text helpers ----
import { SCENE_IDS, drawScene, createSceneCache, SCENE_W, SCENE_H } from '../src/game/style-chests/scenes.js';
import {
  revealLayout, resultLayout, revealKind, themeForScene, sceneTag, progressLine, sceneFade, juryLook, ticketsTone, resultLines,
  SCENE_TAG_W, SCENE_CHIP_W, meterHeight,
} from '../src/game/style-chests/view.js';

const CTX_METHODS = new Set(['save', 'restore', 'scale', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'quadraticCurveTo', 'bezierCurveTo', 'ellipse', 'rect', 'fill', 'stroke', 'fillRect', 'strokeRect', 'createLinearGradient', 'createRadialGradient']);
const CTX_PROPS = new Set(['fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'lineCap', 'lineJoin']);
// A mock 2d context: only the known methods exist (an unknown one throws when called), every call is logged, gradients are counted.
function mockCtx() {
  const log = [];
  const colors = { fill: new Set(), stroke: new Set(), stops: [] };
  let gradients = 0;
  const ctx = new Proxy({}, {
    get: (_, name) => {
      if (!CTX_METHODS.has(name)) return undefined;
      return (...args) => {
        log.push([name, ...args]);
        if (name === 'createLinearGradient' || name === 'createRadialGradient') {
          gradients += 1;
          const index = gradients;
          return { addColorStop: (o, c) => { assert.ok(o >= 0 && o <= 1); colors.stops.push([index, c]); } };
        }
        return undefined;
      };
    },
    set: (_, name, value) => {
      assert.ok(CTX_PROPS.has(name), `unknown ctx property ${name}`);
      if (name === 'fillStyle' && typeof value === 'string') colors.fill.add(value);
      if (name === 'strokeStyle' && typeof value === 'string') colors.stroke.add(value);
      log.push(['set:' + name, value]);
      return true;
    },
  });
  return { ctx, log, colors, gradientCount: () => gradients };
}
const bake = (id) => { const m = mockCtx(); drawScene(m.ctx, id, 960, 540); return m; };
const calls = (m) => m.log.filter(([n]) => !n.startsWith('set:'));
const hexRgb = (c) => { const h = /^#([0-9a-f]{6})$/i.exec(c)?.[1]; return h ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : null; };

test('scenes: the six ids are exactly the backdrops, in order, at the logical 960x540', () => {
  assert.deepEqual(SCENE_IDS, BACKDROPS.map((b) => b.id));
  assert.deepEqual(SCENE_IDS, ['party', 'beach', 'snow', 'garden', 'night', 'rainbow']);
  assert.deepEqual([SCENE_W, SCENE_H], [960, 540]);
});

test('scenes: every id draws without throwing, with known ctx methods only, finite numbers, inside the canvas', () => {
  for (const id of SCENE_IDS) {
    const m = bake(id);
    const list = calls(m);
    assert.ok(list.length > 80, `${id} draws something real (${list.length} calls)`);
    for (const [name, ...args] of list) {
      assert.ok(args.every((a) => Number.isFinite(a)), `${id}.${name} has a non-finite argument ${args}`);
      if (name === 'fillRect' || name === 'strokeRect' || name === 'rect') {
        const [x, y, w, h] = args;
        assert.ok(x >= -40 && y >= -40 && x + w <= 1000 && y + h <= 580, `${id}.${name} outside the canvas: ${args}`);
      } else if (name === 'arc' || name === 'ellipse') {
        assert.ok(args[0] >= -60 && args[0] <= 1020 && args[1] >= -60 && args[1] <= 600, `${id}.${name} centred outside: ${args}`);
        assert.ok(args[2] >= 0 && args[2] < 700, `${id}.${name} radius ${args[2]}`);
      } else if (['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo'].includes(name)) {
        for (let i = 0; i < args.length; i += 2) assert.ok(args[i] >= -60 && args[i] <= 1020 && args[i + 1] >= -60 && args[i + 1] <= 600, `${id}.${name} point outside: ${args}`);
      }
    }
    assert.equal(list.filter(([n]) => n === 'save').length, list.filter(([n]) => n === 'restore').length, `${id} balances save/restore`);
  }
});

test('scenes: a bake is bounded (under 1500 calls, a handful of gradients) and fills the whole canvas', () => {
  for (const id of SCENE_IDS) {
    const m = bake(id);
    assert.ok(calls(m).length < 1500, `${id}: ${calls(m).length} calls`);
    assert.ok(m.gradientCount() >= 1 && m.gradientCount() <= 12, `${id}: ${m.gradientCount()} gradients`);
    assert.ok(m.log.some(([n, x, y, w, h]) => n === 'fillRect' && x <= 0 && y <= 0 && w >= 960 && h >= 540), `${id} paints the full canvas first`);
  }
});

test('scenes: the six are clearly different (call logs and colour sets)', () => {
  const logs = SCENE_IDS.map((id) => JSON.stringify(bake(id).log));
  assert.equal(new Set(logs).size, 6);
  const palettes = SCENE_IDS.map((id) => { const m = bake(id); return new Set([...m.colors.fill, ...m.colors.stroke]); });
  palettes.forEach((a, i) => palettes.slice(i + 1).forEach((b, j) => {
    const shared = [...a].filter((c) => b.has(c)).length;
    assert.ok(shared / Math.min(a.size, b.size) < 0.4, `${SCENE_IDS[i]} and ${SCENE_IDS[i + 1 + j]} share too many colours`);
  }));
});

test('scenes: the same id baked twice gives the same calls (deterministic, no Math.random)', () => {
  const real = Math.random;
  Math.random = () => { throw new Error('scenes must not use Math.random'); };
  try { for (const id of SCENE_IDS) assert.equal(JSON.stringify(bake(id).log), JSON.stringify(bake(id).log)); } finally { Math.random = real; }
});

test('scenes: the night is dusk indigo, never near black (all UI text stays readable)', () => {
  const m = bake('night');
  const all = [...m.colors.fill, ...m.colors.stroke, ...m.colors.stops.map(([, c]) => c)];
  for (const c of all) { const rgb = hexRgb(c); if (rgb) assert.ok(Math.max(...rgb) >= 90, `${c} is too dark`); }
  const sky = m.colors.stops.filter(([i]) => i === 1).map(([, c]) => hexRgb(c));
  assert.ok(sky.length >= 2 && sky.every((rgb) => rgb && rgb[2] > rgb[1] && Math.max(...rgb) >= 130), 'the sky gradient is a bright-enough indigo');
});

test('scenes: the rainbow draws seven saturated bands, richer than the pastel default', () => {
  const m = bake('rainbow');
  const bands = [...m.colors.stroke].map(hexRgb).filter((rgb) => rgb && Math.max(...rgb) - Math.min(...rgb) >= 150);
  assert.ok(bands.length >= 7, `${bands.length} saturated stroke colours`);
  const arcs = calls(m).filter(([n, , , r]) => n === 'arc' && r > 250);
  assert.ok(arcs.length >= 7);
});

test('scenes: nothing else draws for an unknown id, and a different canvas size is just a scale', () => {
  const m = mockCtx();
  assert.equal(drawScene(m.ctx, 'stage', 960, 540), false);
  assert.equal(m.log.length, 0);
  const half = mockCtx();
  assert.equal(drawScene(half.ctx, 'beach', 480, 270), true);
  assert.deepEqual(half.log.find(([n]) => n === 'scale').slice(1), [0.5, 0.5]);
});

test('scene cache: lazy, at most one bake per frame, a baked scene is reused, unknown ids never bake', () => {
  const baked = [];
  const make = () => { const m = mockCtx(); return { width: 0, height: 0, getContext: () => m.ctx }; };
  const cache = createSceneCache({ makeCanvas: make, draw: (ctx, id) => { baked.push(id); return true; } });
  assert.equal(baked.length, 0, 'nothing is baked up front');
  assert.equal(cache.has('beach'), false);
  const beach = cache.get('beach');
  assert.ok(beach && beach.width === 960 && beach.height === 540);
  assert.equal(cache.get('snow'), null, 'a second bake in the same frame is refused');
  assert.equal(cache.get('party'), null);
  assert.deepEqual(baked, ['beach']);
  assert.equal(cache.get('beach'), beach, 'reused, even in the same frame, without baking');
  cache.beginFrame();
  assert.ok(cache.get('snow'));
  assert.equal(cache.get('garden'), null);
  cache.beginFrame();
  assert.equal(cache.get('stage'), null, 'the default stage is not a baked scene');
  assert.equal(cache.get('nope'), null);
  assert.equal(cache.has('snow'), true);
  assert.deepEqual(baked, ['beach', 'snow']);
  for (const id of SCENE_IDS) { cache.beginFrame(); cache.get(id); }
  cache.beginFrame();
  const before = baked.length;
  for (const id of SCENE_IDS) assert.ok(cache.get(id));
  assert.equal(baked.length, before, 'six scenes baked once each, then never again');
  assert.deepEqual([...baked].sort(), [...SCENE_IDS].sort());
});

// ---- runway: the scene tag, the heading plate and the dog ----
const RW_CASES = [];
for (const ts of [44, 60, 118]) for (const reserve of [0, 120, 380]) for (const bottom of [0, 20, 28]) RW_CASES.push({ ts, right: W - Math.max(20, reserve), bottom, tag: `ts ${ts} reserve ${reserve} bottom ${bottom}` });

test('runway layout: the scene tag sits under the theme stars, in the centre column, clear of the cards, meter, dog and controls', () => {
  for (const { ts, right, bottom, tag: name } of RW_CASES) {
    const l = runwayLayout({ ts, right, bottom });
    const t = l.tag;
    assert.ok(t.x >= 0 && t.y >= 0 && t.x + t.w <= W && t.y + t.h <= H - bottom, `tag inside the canvas, ${name}`);
    if (t.compact) assert.ok(t.x >= l.theme.cx + 42 && t.x + t.w <= l.heading.x + l.heading.w, `chip right of the stars, inside the plate, ${name}`);
    else assert.ok(t.y >= l.theme.starsY + 12, `tag under the stars, ${name}`);
    assert.ok(t.w > 0 && t.h >= 20, `tag has a size, ${name}`);
    for (const s of l.slots) assert.ok(!hit(t, s), `tag overlaps the ${s.slot} card, ${name}`);
    assert.ok(!hit(t, l.meter) && !hit(t, l.show), `tag overlaps the meter or Desfilar, ${name}`);
    assert.ok(t.y + t.h <= l.dog.cy - l.dog.r * 1.1, `tag above the dog, ${name}`);
    for (const c of buildControls({ screen: 'game', view: 'runway', ts, right, bottom })) assert.ok(!hit(t, c), `tag overlaps ${c.id}, ${name}`);
    assert.ok(within(l.heading, { x: 0, y: l.frame.top, w: W, h: H - bottom }), `heading plate inside, ${name}`);
    assert.ok(within(t, l.heading) && l.heading.y <= l.theme.y - 12 && l.heading.y + l.heading.h >= l.theme.starsY + 12, `the plate holds the title, the stars and the tag, ${name}`);
    for (const s of l.slots) assert.ok(!hit(l.heading, s), `heading plate overlaps the ${s.slot} card, ${name}`);
    assert.equal(t.compact, t.w < SCENE_TAG_W, `compact only when the full tag does not fit, ${name}`);
    assert.equal(t.compact, 4 * ts > 640 - SCENE_TAG_W, `full tag while it fits (ts ${ts})`);
    assert.ok(l.dog.r > 30, `the dog keeps a usable radius, ${name}`);
    if (bottom === 0 && right === 940) assert.ok(l.dog.r > 40, `dog radius on the roomy screen, ${name}`);
  }
  assert.equal(runwayLayout({ ts: 44, right: 940 }).tag.w, SCENE_TAG_W);
  assert.equal(runwayLayout({ ts: 118, right: 940 }).tag.w, SCENE_CHIP_W, 'at ts 118 only the padlock or the +3 chip fits');
});

test('runway layout: the previous geometry still holds (cards, meter above Desfilar, dog above the meter)', () => {
  for (const { ts, right, bottom, tag } of RW_CASES) {
    const l = runwayLayout({ ts, right, bottom });
    assert.ok(l.meter.y + l.meter.h <= l.show.y, tag);
    assert.ok(l.dog.cy + l.dog.r * 1.1 <= l.meter.y + 1, tag);
    assert.equal(l.slots.length, 4);
    assert.equal(l.meter.h, meterHeight(l.meter.lines, l.meter.lineH));
  }
});

test('sceneTag: owned is a lit pill with the bonus, unowned a dim pill naming what the scene gives (es and en, full and compact)', () => {
  const t = (lang, themeId, owned, compact = false) => sceneTag({ strings: lang, themeId, owned, compact });
  assert.deepEqual(t(strings.en.game, 'playa', true), { lit: true, icon: 'lit', text: 'Scene: Beach +3' });
  assert.deepEqual(t(strings.es.game, 'playa', true), { lit: true, icon: 'lit', text: 'Escenario: Playa +3' });
  assert.deepEqual(t(strings.es.game, 'playa', false), { lit: false, icon: 'lock', text: 'Escenario de la playa: +3' });
  assert.deepEqual(t(strings.en.game, 'playa', false), { lit: false, icon: 'lock', text: 'Beach scene: +3' });
  assert.deepEqual(t(strings.es.game, 'noche', true, true), { lit: true, icon: 'lit', text: '+3' });
  assert.deepEqual(t(strings.en.game, 'noche', false, true), { lit: false, icon: 'lock', text: '' });
  for (const lang of [strings.es.game, strings.en.game]) for (const theme of THEMES) for (const owned of [true, false]) {
    const tag = t(lang, theme.id, owned);
    assert.doesNotMatch(tag.text, /\{|undefined/, tag.text);
    assert.ok(tag.text.includes('+3'));
    assert.ok(tag.text.length * 9.6 + 36 <= SCENE_TAG_W, `${tag.text} fits the tag`);
  }
  assert.equal(t(strings.es.game, 'nope', false).text.includes('undefined'), false);
});

test('juryLook: the live meter counts the theme\'s own scene when owned, and equals what the show pays', () => {
  const owned = own('beach');
  const look = { bow: 'sky', wings: 'sky', collar: 'pearls', accessory: 'glasses' };
  const live = breakdown(juryLook(look, sceneFor(owned, 'playa')), 'playa');
  assert.equal(live.scene.points, SCENE_BONUS);
  assert.equal(live.score, performShow(owned, 'playa', look).score);
  const without = breakdown(juryLook(look, sceneFor(clothesOnly(), 'playa')), 'playa');
  assert.equal(without.scene.points, 0);
  assert.equal(live.score - without.score, SCENE_BONUS);
  assert.equal(breakdown(juryLook(look, sceneFor(owned, 'fiesta')), 'fiesta').scene.points, 0, 'another theme\'s scene gives nothing');
  const frozen = deepFreeze({ ...look });
  assert.deepEqual(juryLook(frozen, 'beach'), { ...look, backdrop: 'beach' });
  assert.equal('backdrop' in look, false);
});


test('sceneFade: instant under reduced motion, a smooth crossfade otherwise that always ends at 1', () => {
  const start = { id: 'stage', from: 'stage', k: 1 };
  assert.deepEqual(sceneFade(start, 'stage', 0.016, false), start);
  assert.deepEqual(sceneFade(start, 'beach', 0.016, true), { id: 'beach', from: 'beach', k: 1 });
  let f = sceneFade(start, 'beach', 0.016, false);
  assert.deepEqual([f.id, f.from, f.k], ['beach', 'stage', 0]);
  const ks = [f.k];
  for (let i = 0; i < 120 && f.k < 1; i += 1) { f = sceneFade(f, 'beach', 0.016, false); ks.push(f.k); }
  assert.equal(f.k, 1);
  assert.ok(ks.every((k, i) => i === 0 || k >= ks[i - 1]) && ks.length > 10 && ks.length < 120, 'monotonic and takes a few tenths of a second');
  const mid = sceneFade({ id: 'beach', from: 'stage', k: 0.4 }, 'snow', 0.016, false);
  assert.deepEqual([mid.id, mid.from, mid.k], ['snow', 'beach', 0]);
});

test('reveal kind: a backdrop piece is a scene, everything else is clothing; a scene belongs to one theme', () => {
  for (const p of CLOTHING_PIECES) assert.equal(revealKind(p), 'clothing', p.id);
  for (const p of BACKDROP_PIECES) assert.equal(revealKind(p), 'scene', p.id);
  assert.equal(revealKind(null), 'clothing');
  assert.deepEqual(BACKDROPS.map((b) => themeForScene(b.id)), THEMES.map((t) => t.id));
  assert.equal(themeForScene('stage'), null);
});

test('reveal layout: a framed picture on the left with the dog and the chest in it, clear of the text column and the buttons', () => {
  for (const { ts, right, bottom, tag } of RW_CASES) {
    const l = revealLayout({ ts, right, bottom });
    const p = l.scene.picture;
    assert.ok(within(p, l.panel), `picture inside the panel, ${tag}`);
    assert.ok(p.x + p.w <= l.equip.x - 10, `picture left of the text column, ${tag}`);
    assert.ok(Math.abs(p.w / p.h - 16 / 9) < 0.02, `picture keeps the 16:9 of the scene, ${tag}`);
    assert.ok(p.y >= l.panel.y + 30, `picture below the chest title, ${tag}`);
    const d = l.scene.dog;
    assert.ok(d.r >= 20 && d.cx - d.r * 1.15 >= p.x && d.cx + d.r * 1.15 <= p.x + p.w && d.cy - d.r * 1.15 >= p.y && d.cy + d.r * 1.15 <= p.y + p.h + 1, `dog stands inside the picture, ${tag}`);
    const c = l.scene.chest;
    assert.ok(c.bottom <= l.panel.y + l.panel.h && c.cx > l.panel.x && c.scale >= 0.2 && c.scale <= 0.6, `chest under the picture, ${tag}`);
    for (const b of [l.equip, l.next]) assert.ok(!hit(p, b), `picture overlaps ${b.id}, ${tag}`);
    assert.deepEqual(l.dog.r > 0, true, 'the clothing reveal keeps its dog');
  }
});

test('collection layout: five rows (four slots and the scenes), six scene cells, all clear of each other, the odds and the buttons', () => {
  for (const { ts, right, bottom, tag } of RW_CASES) {
    const l = collectionLayout({ ts, right, bottom });
    assert.deepEqual(l.rows.map((r) => r.slot), [...SLOTS, 'backdrop'], tag);
    const scenes = l.rows.at(-1);
    assert.deepEqual(scenes.cells.map((c) => c.id), BACKDROP_PIECES.map((p) => p.id), tag);
    const canvas = { x: 0, y: 0, w: W, h: H - bottom };
    for (const row of l.rows) {
      for (const c of row.cells) {
        assert.ok(within(c, canvas) && c.w > 60 && c.h > 14, `cell ${c.id} inside, ${tag}`);
        assert.ok(c.y >= row.y && c.y + c.h <= row.y + row.h + 1e-9, `cell ${c.id} inside its row, ${tag}`);
      }
      row.cells.forEach((a, i) => row.cells.slice(i + 1).forEach((b) => assert.ok(!hit(a, b), `${a.id} overlaps ${b.id}, ${tag}`)));
      assert.ok(row.y + row.h <= l.odds.y, `row ${row.slot} above the odds, ${tag}`);
    }
    l.rows.forEach((a, i) => l.rows.slice(i + 1).forEach((b) => assert.ok(a.y + a.h <= b.y + 1e-9, `rows ${a.slot} and ${b.slot} overlap, ${tag}`)));
    for (const c of scenes.cells) {
      assert.ok(within(c.thumb, c) && within(c.strip, c), `thumb and name strip inside the cell, ${tag}`);
      assert.ok(Math.abs(c.thumb.w / c.thumb.h) > 1, `thumbnail is landscape, ${tag}`);
    }
    assert.ok(l.odds.y + l.odds.h <= Math.min(l.changeDog.y, l.reset.y) && l.changeDog.y + l.changeDog.h <= H - bottom, `odds and buttons clear of the strip, ${tag}`);
    assert.ok(l.changeDog.h >= ts && l.reset.h >= ts && l.changeDog.w >= ts, `buttons keep ts, ${tag}`);
    assert.ok(!hit(l.progress, l.storage) && l.progress.x + l.progress.w <= right && l.storage.x + l.storage.w <= right + 1e-9, `header and storage note do not collide, ${tag}`);
    assert.ok(l.progress.y + l.progress.h <= l.rows[0].y + 4, `header above the grid, ${tag}`);
  }
  const roomy = collectionLayout({ ts: 44, right: 940 });
  assert.ok(roomy.rows.every((r) => r.h >= 50), 'rows stay roomy on a desktop');
  assert.deepEqual(buildControls({ screen: 'game', view: 'collection', ts: 44, right: 940 }).map((c) => c.id).slice(3), ['changeDog', 'reset', 'mute'], 'the scene cells are not controls');
});

test('collection header: clothes and scenes counted apart, es and en', () => {
  const some = { ...clothesOnly(), owned: [...CLOTHING_PIECES.slice(0, 6).map((p) => p.id), 'backdrop:beach', 'backdrop:night'] };
  assert.equal(progressLine(strings.es.game, collectionByKind(some)), 'Prendas 6/15 · Escenarios 2/6');
  assert.equal(progressLine(strings.en.game, collectionByKind(some)), 'Clothes 6/15 · Scenes 2/6');
  assert.equal(progressLine(strings.es.game, collectionByKind(newState('barbie'))), 'Prendas 0/15 · Escenarios 0/6');
  assert.equal(progressLine(strings.en.game, collectionByKind(full())), 'Clothes 15/15 · Scenes 6/6');
});

test('result: the scene line sits under the score, the tickets and the tip move down, nothing overlaps; +0 tickets are not green', () => {
  const plain = resultLines(false);
  const scene = resultLines(true);
  assert.equal(plain.scene, null);
  assert.ok(scene.score < scene.scene && scene.scene + 14 <= scene.tickets && scene.tickets + 18 <= scene.tip);
  assert.ok(plain.score + 14 <= plain.tickets && plain.tickets + 18 <= plain.tip);
  assert.equal(plain.score, scene.score, 'the score line does not jump');
  assert.equal(ticketsTone(0), 'ink');
  assert.equal(ticketsTone(-1), 'ink');
  assert.equal(ticketsTone(1), 'gain');
  assert.equal(ticketsTone(4), 'gain');
  assert.equal(ticketsTone(NaN), 'ink');
  const r = resultLayout({ ts: 44, right: 940 });
  assert.ok(r.text.y + scene.tip + 36 + 18 <= r.useLook.y, 'the tip (two lines) and the complete line stay above the buttons on a desktop');
});

test('strings pass 5b: names of the six scenes, the tag, the header, the reveal title, the shortcut and the result line (es and en)', () => {
  const es = strings.es.game;
  const en = strings.en.game;
  assert.deepEqual(es.scenes, { party: 'Fiesta', beach: 'Playa', snow: 'Nieve', garden: 'Jardín', night: 'Noche', rainbow: 'Arcoíris' });
  assert.deepEqual(en.scenes, { party: 'Party', beach: 'Beach', snow: 'Snow', garden: 'Garden', night: 'Night', rainbow: 'Rainbow' });
  assert.deepEqual(Object.keys(es.scenes), SCENE_IDS);
  assert.deepEqual(Object.keys(es.sceneOf), SCENE_IDS);
  assert.deepEqual(Object.keys(en.sceneOf), SCENE_IDS);
  assert.equal(es.sceneOf.party, 'Escenario de fiesta');
  assert.equal(es.slots.backdrop, 'Escenario');
  assert.equal(en.slots.backdrop, 'Scene');
  assert.equal(es.seeOnRunway, 'Ver en la pasarela');
  assert.equal(en.seeOnRunway, 'See on the runway');
  assert.equal(fill(es.sceneBonusLine, { n: 3 }), 'Escenario +3');
  assert.equal(fill(en.sceneBonusLine, { n: 3 }), 'Scene +3');
  assert.equal(fill(es.sceneTitle, { name: es.scenes.beach }), 'Escenario: Playa');
  assert.equal(fill(en.sceneTitle, { name: en.scenes.beach }), 'Scene: Beach');
  assert.match(strings.es.howTo, /escenario/i);
  assert.match(strings.en.howTo, /scene/i);
  for (const lang of [es, en]) for (const k of ['sceneBonusLine', 'sceneOwned', 'sceneLocked', 'sceneTitle', 'kindProgress']) assert.doesNotMatch(fill(lang[k], { n: 3, name: 'x', of: 'y', clothes: 'a', scenes: 'b' }), /\{/, k);
  assert.equal(es.progress, undefined, 'the old single-number header is gone');
});

test('the runway cards leave room for readable hints: 18-unit text for the slot, the piece and what the theme likes', () => {
  for (const [ts, right] of [[44, 960], [61, 912], [61, 800]]) {
    const l = runwayLayout({ ts, right, bottom: 0, chars: 44 });
    for (const s of l.slots) assert.ok(s.h >= RUNWAY_CARD_H, `ts ${ts}: ${s.h}`);
    assert.ok(Math.max(...l.slots.map((s) => s.y + s.h)) < l.show.y, 'above Desfilar');
    assert.ok(l.dog.r >= 60, `the pup keeps its size: ${l.dog.r}`);
  }
});

test('two lines for a long name, split near the middle; one for a short name', () => {
  const measure = (s) => s.length * 10;
  assert.deepEqual(nameLines('Moño rosa', 120, measure), ['Moño rosa']);
  assert.deepEqual(nameLines('Collar de estrellas', 120, measure), ['Collar de', 'estrellas']);
  assert.deepEqual(nameLines('Supercalifragilistico', 120, measure), ['Supercalifragilistico']);
});

test('a tab knows when another one saved, and nothing else counts as a change', () => {
  const m = new Map();
  const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const a = createSave(st);
  const b = createSave(st);
  const mine = a.load();
  assert.equal(a.changed(), false, 'nothing stored');
  b.save({ ...mine, brillos: 9 });
  assert.equal(a.changed(), true);
  assert.equal(b.changed(), false, 'its own write');
  assert.equal(a.load().brillos, 9);
  assert.equal(a.changed(), false);
  m.set(KEY, '{broken');
  assert.equal(a.changed(), false, 'a damaged save never replaces the one in memory');
  assert.equal(createSave(null).changed(), false);
});

test('erasing keeps the dog and the sound of this tab, whatever another tab saved last', () => {
  const m = new Map();
  const st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const a = createSave(st);
  const mine = { ...a.load(), dog: 'barbie', muted: true };
  createSave(st).save({ ...mine, dog: 'lula', muted: false, brillos: 4 });
  a.load();
  const erased = a.reset(mine);
  assert.deepEqual([erased.dog, erased.muted, erased.brillos], ['barbie', true, 0]);
  assert.equal(JSON.parse(m.get(KEY)).dog, 'barbie');
});
