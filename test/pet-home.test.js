import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NEEDS, MAX, FLOOR, WARN_AT, REFUSE_ABOVE, DECAY_PER_HOUR, ASLEEP_DECAY_FACTOR, SLEEP_REFILL_PER_HOUR, CATCHUP_CAP_MS,
  ACTIONS, WAKE_COST_LOVE, STAGES, DEFAULT_NAMES, ARRIVAL_NEEDS,
} from '../src/game/pet-home/data.js';
import {
  newPet, adopt, localHour, isNight, dayKey, advance, act, toBed, wake, mood, stage, warnings, intent, cooldownLeft,
  nextWarningIn, careDaysCount, cleanName,
} from '../src/game/pet-home/logic.js';
import { createSave, parseSave, sanitize, KEY } from '../src/game/pet-home/save.js';

const TZ = -180; // Montevideo: local = UTC - 3 h
const HOUR = 3600 * 1000;
const MIN = 60 * 1000;
const DAY = 24 * HOUR;
const opts = { tzMin: TZ };
// Local midnight of 2026-01-05 (UTC-3), then local clock helpers.
const MIDNIGHT = Date.UTC(2026, 0, 5, 3, 0, 0);
const at = (day, h, m = 0) => MIDNIGHT + day * DAY + h * HOUR + m * MIN;
const deepFreeze = (o) => { Object.values(o).forEach((v) => typeof v === 'object' && v && deepFreeze(v)); return Object.freeze(o); };
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg ?? ''} ${a} !~ ${b}`);
const fresh = (now, dog = 'barbie') => newPet({ dog, now, tzMin: TZ });
const withNeeds = (s, needs) => ({ ...s, needs: { ...s.needs, ...needs } });
const memoryStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };

test('data: the numbers fixed by the owner', () => {
  assert.deepEqual(NEEDS, ['food', 'play', 'sleep', 'clean', 'love']);
  assert.deepEqual([MAX, FLOOR, WARN_AT, REFUSE_ABOVE, WAKE_COST_LOVE], [100, 10, 30, 85, 10]);
  assert.deepEqual(DECAY_PER_HOUR, { food: 8, play: 9, sleep: 4.4, clean: 3, love: 6 }); // owner rev 2
  assert.deepEqual([ASLEEP_DECAY_FACTOR, SLEEP_REFILL_PER_HOUR, CATCHUP_CAP_MS], [0.25, 12.5, DAY]);
  assert.deepEqual(ACTIONS, {
    feed: { need: 'food', amount: 50, cooldownMs: 20000 },
    play: { need: 'play', amount: 45, cooldownMs: 15000, costs: { sleep: 6, food: 3 } },
    pet: { need: 'love', amount: 35, cooldownMs: 5000 },
    wash: { need: 'clean', amount: 70, cooldownMs: 30000 },
  });
  assert.deepEqual(STAGES.map((s) => [s.id, s.below]), [['cachorra', 3], ['joven', 10], ['adulta', Infinity]]);
});

test('clock helpers use the explicit timezone, not the machine one', () => {
  assert.equal(localHour(at(0, 7, 30), TZ), 7.5);
  assert.equal(dayKey(at(0, 23, 30), TZ), '2026-01-05');
  assert.equal(dayKey(at(1, 0, 30), TZ), '2026-01-06'); // 03:30 UTC of Jan 6... local midnight, not UTC
  assert.equal(dayKey(at(0, 23, 30) + 1, TZ), '2026-01-05');
  assert.deepEqual([[6, 59], [7, 0], [21, 59], [22, 0], [0, 0], [3, 0]].map(([h, m]) => isNight(at(0, h, m), TZ)), [true, false, false, true, true, true]);
  assert.equal(dayKey(Date.UTC(2026, 0, 5, 1), 0), '2026-01-05');
  assert.equal(dayKey(Date.UTC(2026, 0, 5, 1), -180), '2026-01-04');
  assert.equal(typeof localHour(at(0, 12), undefined), 'number'); // default tz from the machine does not throw
});

test('newPet: all needs 100, awake by day, asleep at night, unknown dog -> barbie, name sanitised', () => {
  const p = newPet({ dog: 'milo', name: 'Pochi', now: at(0, 12), tzMin: TZ });
  assert.deepEqual(p.needs, { food: 100, play: 100, sleep: 100, clean: 100, love: 100 });
  assert.deepEqual([p.dog, p.name, p.asleep, p.lastSeen, p.bornAt, p.hearts, p.careDays, p.cooldowns], ['milo', 'Pochi', false, at(0, 12), at(0, 12), 0, [], {}]);
  assert.equal(fresh(at(0, 23)).asleep, true);
  assert.equal(newPet({ dog: 'cat', now: 5, tzMin: TZ }).dog, 'barbie');
  assert.equal(newPet({ dog: 'lula', now: 5, tzMin: TZ }).name, DEFAULT_NAMES.lula);
  assert.equal(cleanName('  a\u0000b\nc  '.padEnd(40, 'x'), 'milo').length <= 16, true);
  assert.equal(cleanName('\u0001\u0002', 'milo'), 'Milo');
  assert.equal(cleanName(42, 'lula'), 'Lula');
});

test('adopt keeps nothing of the old pet', () => {
  const old = { ...fresh(at(0, 12)), hearts: 50, careDays: ['2026-01-01'], name: 'Vieja' };
  const p = adopt(old, 'lula', at(3, 12), opts);
  assert.deepEqual(p, { ...newPet({ dog: 'lula', now: at(3, 12), tzMin: TZ }), needs: ARRIVAL_NEEDS });
  assert.equal(adopt(old, 'zzz', 0, opts).dog, 'barbie');
});

// Table-driven: awake decay over 1, 5 and 10 hours (09:00 on, never reaching the 22:00 night).
for (const hours of [1, 5, 10]) {
  test(`needs decay per the table over ${hours} awake hour(s) (floored at ${FLOOR})`, () => {
    const start = fresh(at(0, 9));
    const { state, summary } = advance(start, at(0, 9) + hours * HOUR, opts);
    for (const n of NEEDS) near(state.needs[n], Math.max(FLOOR, MAX - DECAY_PER_HOUR[n] * hours), `${n} after ${hours} h`);
    assert.equal(summary.appliedMs, hours * HOUR);
    assert.equal(summary.sleptMs, 0);
    assert.equal(state.lastSeen, at(0, 9) + hours * HOUR);
    assert.equal(state.asleep, false);
  });
}

test('the FLOOR holds forever: 30 days advanced in 1 h and 11 h steps', () => {
  let s = fresh(at(0, 12));
  let t = at(0, 12);
  for (let i = 0; i < 30 * 24; i++) {
    t += HOUR;
    s = advance(s, t, opts).state;
    for (const n of NEEDS) assert.ok(s.needs[n] >= FLOOR && s.needs[n] <= MAX, `${n}=${s.needs[n]}`);
  }
  for (const [n, v] of Object.entries(s.needs)) assert.ok(v >= FLOOR, n);
  let big = fresh(at(0, 12));
  for (let i = 1; i <= 30; i++) big = advance(big, at(i, 12), opts).state;
  for (const n of NEEDS) assert.ok(big.needs[n] >= FLOOR && big.needs[n] <= MAX);
});

test('a 7-day absence applies only 24 h and reports droppedMs', () => {
  const s = fresh(at(0, 12));
  const { state, summary } = advance(s, at(7, 12), opts);
  assert.equal(summary.awayMs, 7 * DAY);
  assert.equal(summary.appliedMs, DAY);
  assert.equal(summary.droppedMs, 6 * DAY);
  const day = advance(s, at(1, 12), opts).state;
  assert.deepEqual(state.needs, day.needs); // a week is no worse than a day
  assert.deepEqual(summary.before, s.needs);
  assert.deepEqual(summary.after, state.needs);
  assert.equal(state.lastSeen, at(7, 12));
});

test('segments split at 22:00 and 07:00: 21:00 -> 08:00 sleeps exactly 9 h', () => {
  const s = withNeeds(fresh(at(0, 21)), { sleep: 50 });
  const { state, summary } = advance(s, at(1, 8), opts);
  assert.equal(summary.sleptMs, 9 * HOUR);
  assert.equal(summary.appliedMs, 11 * HOUR);
  const D = DECAY_PER_HOUR;
  const f = ASLEEP_DECAY_FACTOR;
  near(state.needs.food, 100 - D.food * 2 - D.food * f * 9); // 2 awake hours (21-22 and 07-08), 9 asleep
  near(state.needs.play, 100 - D.play * 2 - D.play * f * 9);
  near(state.needs.clean, 100 - D.clean * 2 - D.clean * f * 9);
  near(state.needs.love, 100 - D.love * 2 - D.love * f * 9);
  near(state.needs.sleep, MAX - D.sleep * 1); // refilled to 100 well before 07:00, awake again for the last hour
  assert.equal(state.asleep, false);
  assert.equal(advance(s, at(0, 23), opts).state.asleep, true);
  assert.equal(advance(s, at(0, 23), opts).summary.wasAsleepAtReturn, true);
});

test('while asleep sleep refills +12.5/h (8 h to full) and the rest decays at 25%', () => {
  const s = withNeeds(fresh(at(0, 23)), { sleep: FLOOR });
  const { state } = advance(s, at(1, 3), opts);
  near(state.needs.sleep, FLOOR + 12.5 * 4);
  near(state.needs.food, 100 - DECAY_PER_HOUR.food * ASLEEP_DECAY_FACTOR * 4);
  assert.equal(advance(s, at(1, 7), opts).state.needs.sleep, MAX);
});

test('wake at night keeps it awake until 07:00 and costs 10 love', () => {
  const asleep = advance(fresh(at(0, 21)), at(0, 23), opts).state;
  assert.equal(asleep.asleep, true);
  const w = wake(asleep, at(0, 23), opts);
  assert.equal(w.ok, true);
  assert.equal(w.reason, null);
  assert.equal(w.state.asleep, false);
  assert.equal(w.state.awakeOverride, true);
  near(w.state.needs.love, asleep.needs.love - WAKE_COST_LOVE);
  const later = advance(w.state, at(1, 5), opts).state;
  assert.equal(later.asleep, false);
  near(later.needs.sleep, w.state.needs.sleep - DECAY_PER_HOUR.sleep * 6); // awake rates all night
  const morning = advance(later, at(1, 7, 30), opts).state;
  assert.equal(morning.awakeOverride, false);
  assert.equal(morning.asleep, false);
  // the next night it sleeps by schedule again
  assert.equal(advance(morning, at(1, 23), opts).state.asleep, true);
  assert.equal(wake(w.state, at(0, 23, 5), opts).reason, 'awake');
  assert.equal(wake(w.state, at(0, 23, 5), opts).ok, false);
});

test('wake by day (a nap) is free; love never drops below the floor', () => {
  const napping = toBed(fresh(at(0, 12)), at(0, 12));
  const w = wake(napping, at(0, 12, 5), opts);
  assert.equal(w.ok, true);
  assert.equal(w.state.needs.love, MAX);
  assert.equal(w.state.awakeOverride, false);
  const low = withNeeds({ ...fresh(at(0, 23)), asleep: true }, { love: 14 });
  assert.equal(wake(low, at(0, 23), opts).state.needs.love, FLOOR);
});

test('toBed clears the override and the pet sleeps again until 07:00', () => {
  const w = wake(advance(fresh(at(0, 21)), at(0, 23), opts).state, at(0, 23), opts).state;
  const bed = toBed(w, at(0, 23, 10));
  assert.deepEqual([bed.asleep, bed.awakeOverride, bed.sleepSince], [true, false, at(0, 23, 10)]);
  const s = advance(bed, at(1, 3), opts);
  assert.equal(s.state.asleep, true);
  assert.equal(s.summary.sleptMs, 4 * HOUR); // 23:00 -> 03:00
  assert.equal(advance(bed, at(1, 7, 1), opts).state.asleep, false);
});

test('a nap by day ends alone when sleep is full', () => {
  const s = toBed(withNeeds(fresh(at(0, 12)), { sleep: 50 }), at(0, 12));
  const { state, summary } = advance(s, at(0, 20), opts);
  assert.equal(state.asleep, false);
  assert.equal(summary.sleptMs, 4 * HOUR); // 50 -> 100 at 12.5/h
  near(state.needs.sleep, MAX - DECAY_PER_HOUR.sleep * 4); // then awake again for the remaining 4 h
});

test('clock set back changes nothing but lastSeen', () => {
  const s = advance(fresh(at(0, 12)), at(0, 18), opts).state;
  const r = advance(s, at(0, 15), opts);
  assert.deepEqual({ ...r.state, lastSeen: 0 }, { ...s, lastSeen: 0 });
  assert.equal(r.state.lastSeen, at(0, 15));
  assert.equal(r.summary.appliedMs, 0);
  assert.equal(r.summary.awayMs, 0);
  assert.equal(r.summary.droppedMs, 0);
  assert.deepEqual(r.summary.before, r.summary.after);
});

test('actions restore the right amount and pay their costs; hearts count', () => {
  let s = withNeeds(fresh(at(0, 12)), { food: 30, play: 40, clean: 20, love: 50, sleep: 70 });
  let r = act(s, 'feed', at(0, 12), opts);
  assert.deepEqual([r.ok, r.reason, r.gained, r.heart, r.cooldownLeftMs], [true, null, 50, true, 20000]);
  assert.equal(r.state.needs.food, 80);
  assert.equal(r.state.hearts, 1);
  s = r.state;
  r = act(s, 'play', at(0, 12), opts);
  assert.deepEqual([r.state.needs.play, r.state.needs.sleep, r.state.needs.food, r.gained], [85, 64, 77, 45]);
  s = r.state;
  r = act(s, 'pet', at(0, 12), opts);
  assert.equal(r.state.needs.love, 85);
  r = act(r.state, 'wash', at(0, 12), opts);
  assert.equal(r.state.needs.clean, 90);
  assert.equal(r.state.hearts, 4);
  assert.equal(r.state.stats.actions, 4);
  // gained is what was really added (cap at MAX)
  const top = act(withNeeds(fresh(0), { food: 80 }), 'feed', 0, opts);
  assert.deepEqual([top.ok, top.gained, top.state.needs.food], [true, 20, 100]);
  // play cannot push other needs below the floor
  const low = act(withNeeds(fresh(0), { play: 20, sleep: 12, food: 11 }), 'play', 0, opts).state;
  assert.deepEqual([low.needs.sleep, low.needs.food], [FLOOR, FLOOR]);
});

test('actions refuse above 85 with "full" (85 itself is allowed) and change nothing', () => {
  const s = withNeeds(fresh(at(0, 12)), { food: 86 });
  const r = act(s, 'feed', at(0, 12), opts);
  assert.deepEqual([r.ok, r.reason, r.gained, r.heart, r.careDay, r.cooldownLeftMs], [false, 'full', 0, false, false, 0]);
  assert.equal(r.state, s);
  assert.equal(act(withNeeds(s, { food: 85 }), 'feed', at(0, 12), opts).ok, true);
  for (const [a, need] of [['play', 'play'], ['pet', 'love'], ['wash', 'clean']]) {
    assert.equal(act(fresh(0), a, 0, opts).reason, 'full', a + ' ' + need);
  }
});

test('cooldown is respected and reported; unknown action is refused', () => {
  const s = withNeeds(fresh(at(0, 12)), { food: 20 });
  const a = act(s, 'feed', at(0, 12), opts).state;
  const b = withNeeds(a, { food: 20 });
  const r = act(b, 'feed', at(0, 12) + 5000, opts);
  assert.deepEqual([r.ok, r.reason, r.cooldownLeftMs], [false, 'cooldown', 15000]);
  assert.equal(r.state, b);
  assert.equal(cooldownLeft(b, 'feed', at(0, 12) + 5000), 15000);
  assert.equal(cooldownLeft(b, 'pet', at(0, 12)), 0);
  assert.equal(act(b, 'feed', at(0, 12) + 20000, opts).ok, true);
  assert.equal(cooldownLeft(b, 'feed', at(0, 12) - 10 * MIN), 20000); // clock set back: never more than the cooldown
  assert.equal(act(s, 'dance', 0, opts).reason, 'unknown');
  assert.equal(cooldownLeft(b, 'toString', 0), 0);
});

test('asleep refuses every action; wake is the only way', () => {
  const s = toBed(withNeeds(fresh(at(0, 12)), { food: 20 }), at(0, 12));
  for (const a of Object.keys(ACTIONS)) {
    const r = act(s, a, at(0, 12), opts);
    assert.deepEqual([r.ok, r.reason, r.state === s, r.heart], [false, 'asleep', true, false]);
  }
  assert.equal(act(wake(s, at(0, 12), opts).state, 'feed', at(0, 12), opts).ok, true);
});

// Spends `n` successful actions at `now` on a pet that needs everything (all needs low, cooldowns ignored by using distinct times).
const careTimes = (state, times, tz = opts) => {
  let s = state;
  const results = [];
  for (const t of times) {
    const need = NEEDS.filter((n) => n !== 'sleep').sort((a, b) => s.needs[a] - s.needs[b])[0];
    const action = Object.keys(ACTIONS).find((k) => ACTIONS[k].need === need);
    const r = act(s, action, t, tz);
    results.push(r);
    s = r.state;
  }
  return { state: s, results };
};
const low = (s) => withNeeds({ ...s, asleep: false }, { food: 10, play: 10, clean: 10, love: 10 });

test('a care day needs 4 successes on one local day; the day flips at LOCAL midnight', () => {
  let s = low(fresh(at(0, 10)));
  const { state, results } = careTimes(s, [at(0, 10), at(0, 10, 1), at(0, 10, 2), at(0, 10, 3)]);
  assert.deepEqual(results.map((r) => r.careDay), [false, false, false, true]);
  assert.deepEqual(state.careDays, ['2026-01-05']);
  assert.equal(careDaysCount(state), 1);
  // a 5th the same day does not add another or report careDay again
  const fifth = act(withNeeds(state, { love: 20 }), 'pet', at(0, 10, 4), opts);
  assert.deepEqual([fifth.ok, fifth.careDay, fifth.state.careDays.length], [true, false, 1]);
  // refusals do not count
  s = low(fresh(at(0, 10)));
  const split = careTimes(s, [at(0, 10), at(0, 10, 1)]).state;
  assert.equal(careDaysCount(split), 0);
  // 23:30 and 00:30 local belong to different days even though both are 02:30 / 03:30 UTC of a different date than the key
  const d1 = careTimes(low(fresh(at(0, 23))), [at(0, 23, 29), at(0, 23, 30), at(0, 23, 31), at(1, 0, 30)]);
  assert.equal(careDaysCount(d1.state), 0);
  assert.deepEqual([d1.state.stats.todayKey, d1.state.stats.todayCount], ['2026-01-06', 1]);
  const d2 = careTimes(low(fresh(at(0, 23))), [at(0, 23, 29), at(0, 23, 30), at(0, 23, 31), at(0, 23, 32)]);
  assert.deepEqual(d2.state.careDays, ['2026-01-05']);
});

test('stage transitions at 3 and 10 care days', () => {
  const days = (n) => ({ ...fresh(0), careDays: Array.from({ length: n }, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')}`) });
  assert.deepEqual([0, 2, 3, 9, 10, 25].map((n) => stage(days(n))), ['cachorra', 'cachorra', 'joven', 'joven', 'adulta', 'adulta']);
  // via real actions: the 3rd care day moves it, and advance reports the change
  let s = low(fresh(at(0, 10)));
  for (let d = 0; d < 3; d++) {
    s = advance(low(s), at(d, 10), opts).state;
    s = careTimes(low(s), [at(d, 10), at(d, 10, 1), at(d, 10, 2), at(d, 10, 3)]).state;
  }
  assert.equal(stage(s), 'joven');
  assert.equal(advance(s, at(2, 12), opts).summary.stageAfter, 'joven');
  assert.equal(advance(days(2), 1, opts).summary.stageBefore, 'cachorra');
});

test('mood table: every branch', () => {
  const m = (needs, asleep = false) => mood({ ...withNeeds(fresh(0), needs), asleep });
  assert.equal(m({}), 'feliz');
  assert.equal(m({ food: 60 }), 'feliz');
  assert.equal(m({ food: 59 }), 'contenta');
  assert.equal(m({ food: 31 }), 'contenta');
  assert.equal(m({ food: 30 }), 'tristona');
  assert.equal(m({ love: 10 }), 'tristona');
  assert.equal(m({ food: 10 }, true), 'dormida'); // asleep wins over sad
  assert.equal(m({}, true), 'dormida');
});

test('warnings: needs <= 30, lowest first, ties by need order; intent exposes what the pet seeks', () => {
  const s = withNeeds(fresh(0), { food: 25, play: 12, sleep: 30, clean: 31, love: 12 });
  assert.deepEqual(warnings(s), ['play', 'love', 'food', 'sleep']);
  assert.deepEqual(warnings(fresh(0)), []);
  assert.equal(intent(s), 'play');
  assert.equal(intent(fresh(0)), 'idle');
  assert.equal(intent({ ...s, asleep: true }), 'sleep');
});

test('nextWarningIn matches a brute-force advance (day, and across the night)', () => {
  for (const [start, setup] of [[at(0, 12), {}], [at(0, 9), { play: 60 }], [at(0, 20), {}], [at(0, 6, 30), { food: 90, play: 90, love: 90, sleep: 100 }]]) {
    const s = withNeeds(fresh(start), setup);
    const awake = advance({ ...s, asleep: false, awakeOverride: false }, start, opts).state;
    const n = nextWarningIn(awake, start, opts);
    let found = null;
    for (let step = 0; step <= 40 * 3600; step += 1) {
      if (warnings(advance(awake, start + step * 1000, opts).state).length) { found = step * 1000; break; }
      if (step > 12 * 3600 && n === null) break;
    }
    assert.notEqual(n, null);
    assert.ok(Math.abs(n - found) <= 1000, `${start}: nextWarningIn ${n} vs brute ${found}`);
  }
  assert.equal(nextWarningIn(withNeeds(fresh(at(0, 12)), { love: 30 }), at(0, 12), opts), null);
  assert.equal(nextWarningIn(toBed(fresh(at(0, 12)), at(0, 12)), at(0, 12), opts), null);
});

test('immutability: frozen inputs do not throw and are unchanged', () => {
  const s = deepFreeze(withNeeds(fresh(at(0, 12)), { food: 20, love: 20 }));
  const snap = structuredClone(s);
  advance(s, at(0, 13), opts);
  advance(s, at(9, 13), opts);
  advance(s, at(0, 11), opts);
  for (const a of Object.keys(ACTIONS)) act(s, a, at(0, 12), opts);
  toBed(s, 1);
  wake(toBed(s, 1), 2, opts);
  mood(s); stage(s); warnings(s); intent(s); cooldownLeft(s, 'feed', 1); nextWarningIn(s, at(0, 12), opts); adopt(s, 'milo', 1, opts);
  assert.deepEqual(s, snap);
  const r = act(s, 'feed', at(0, 12), opts);
  assert.notEqual(r.state, s);
  assert.notEqual(r.state.needs, s.needs);
  assert.notEqual(r.state.careDays, s.careDays);
  assert.equal(s.hearts, 0);
});

// ---------------------------------------------------------------- save
test('save: round trip keeps the pet (cooldowns dropped), key and version', () => {
  const storage = memoryStorage();
  const api = createSave(storage);
  assert.equal(api.persistent, true);
  const now = at(3, 12);
  const first = api.load(now);
  assert.deepEqual(first, newPet({ now }));
  const s = act(withNeeds({ ...fresh(at(3, 11)), name: 'Reina', dog: 'lula', careDays: ['2026-01-06', '2026-01-07'], hearts: 12 }, { food: 20 }), 'feed', at(3, 11), opts).state;
  assert.equal(api.save(s), true);
  const stored = JSON.parse(storage.m.get(KEY));
  assert.equal(stored.v, 1);
  assert.equal(KEY, 'barbie-games-pet');
  const back = createSave(storage).load(now);
  assert.deepEqual(back, { ...s, cooldowns: {} });
  assert.equal(back.hearts, 13);
});

test('save: corrupted JSON, wrong version and wrong shape -> a fresh pet, never throws', () => {
  const now = at(0, 12);
  for (const raw of ['{not json', 'null', '[]', '"x"', '{"v":2,"dog":"milo","needs":{}}', '{"v":1}', '{"v":1,"needs":[]}', '{"dog":"milo"}', '']) {
    const st = memoryStorage();
    st.m.set(KEY, raw);
    const api = createSave(st);
    assert.deepEqual(api.load(now), newPet({ now }), raw);
    assert.equal(api.persistent, true);
  }
  assert.equal(parseSave('{x', now), null);
  assert.equal(sanitize({ v: 1 }, now), null);
});

test('save: out-of-range numbers, forged dog, name, careDays and hearts are cleaned', () => {
  const now = at(5, 12);
  const raw = {
    v: 1, dog: 'dragon', name: '\u0007Linda\u0000 con un nombre larguisimo', asleep: 'yes',
    needs: { food: -50, play: 9999, sleep: 'x', clean: NaN, love: 55.5 },
    lastSeen: now - HOUR, bornAt: now + DAY, hearts: 1e9, careDays: ['2026-01-02', '2026-01-02', 'nope', '2026-13-40', 5, '2026-02-30', '2026-01-01'],
    cooldowns: { feed: now }, stats: { actions: -3, wakes: 'x', todayKey: 'bad', todayCount: 99 },
  };
  const s = sanitize(raw, now);
  assert.deepEqual(s.needs, { food: FLOOR, play: MAX, sleep: MAX, clean: MAX, love: 55.5 });
  assert.equal(s.dog, 'barbie');
  assert.equal(s.name.length <= 16 && !/[\u0000-\u001f]/.test(s.name), true);
  assert.equal(s.name, 'Linda con un nom');
  assert.equal(s.asleep, false);
  assert.equal(s.hearts, 99999);
  assert.deepEqual(s.careDays, ['2026-01-01', '2026-01-02']);
  assert.deepEqual(s.cooldowns, {});
  assert.equal(s.bornAt, s.lastSeen);
  assert.deepEqual(s.stats, { actions: 0, wakes: 0, todayKey: null, todayCount: 0 });
  const many = sanitize({ ...raw, careDays: Array.from({ length: 500 }, (_, i) => dayKey(Date.UTC(2024, 0, 1) + i * DAY, 0)) }, now);
  assert.equal(many.careDays.length, 400);
  assert.equal(many.careDays.at(-1), dayKey(Date.UTC(2024, 0, 1) + 499 * DAY, 0));
  assert.equal(sanitize({ ...raw, hearts: -4 }, now).hearts, 0);
  assert.equal(sanitize({ ...raw, name: '' , dog: 'milo' }, now).name, 'Milo');
  assert.equal(sanitize({ ...raw, name: 12 }, now).name, 'Barbie');
});

test('save: lastSeen in the future is clamped to now; bornAt is sane', () => {
  const now = at(5, 12);
  const base = { v: 1, needs: {}, dog: 'milo' };
  assert.equal(sanitize({ ...base, lastSeen: now + 10 * DAY, bornAt: at(1, 1) }, now).lastSeen, now);
  assert.equal(sanitize({ ...base, lastSeen: now + 10 * DAY, bornAt: at(1, 1) }, now).bornAt, at(1, 1));
  assert.equal(sanitize({ ...base, lastSeen: 'x' }, now).lastSeen, now);
  assert.equal(sanitize({ ...base, lastSeen: -5 }, now).lastSeen, now);
  assert.equal(sanitize({ ...base, lastSeen: at(4, 1), bornAt: -1 }, now).bornAt, at(4, 1));
  const st = memoryStorage();
  st.m.set(KEY, JSON.stringify({ v: 1, ...fresh(now + DAY), dog: 'milo' }));
  const back = createSave(st).load(now);
  assert.equal(back.lastSeen, now);
  assert.equal(advance(back, now, opts).summary.awayMs, 0);
});

test('save: throwing and null storage fall back to memory with persistent false', () => {
  const now = at(0, 12);
  const nul = createSave(null);
  assert.equal(nul.persistent, false);
  const p = nul.load(now);
  assert.deepEqual(p, newPet({ now }));
  assert.equal(nul.save({ ...p, hearts: 7 }), false);
  assert.equal(nul.load(now).hearts, 7);
  assert.equal(nul.reset('milo', now).dog, 'milo');
  assert.equal(nul.load(now).dog, 'milo');

  const boom = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); } };
  const api = createSave(boom);
  assert.equal(api.persistent, true);
  assert.deepEqual(api.load(now), newPet({ now }));
  assert.equal(api.persistent, false);
  assert.equal(api.save({ ...p, hearts: 3 }), false);
  assert.equal(api.load(now).hearts, 3);

  const writeOnly = { getItem: () => null, setItem() { throw new Error('quota'); } };
  const w = createSave(writeOnly);
  assert.equal(w.save(p), false);
  assert.equal(w.persistent, false);
  assert.equal(w.save(undefined), false); // garbage never throws
  assert.deepEqual(w.reset('lula', now).dog, 'lula');
});

test('save: reset replaces the stored pet', () => {
  const st = memoryStorage();
  const api = createSave(st);
  api.save({ ...fresh(at(0, 12)), hearts: 40 });
  const r = api.reset('lula', at(1, 12));
  assert.deepEqual([r.dog, r.hearts, r.bornAt], ['lula', 0, at(1, 12)]);
  assert.equal(JSON.parse(st.m.get(KEY)).dog, 'lula');
  assert.equal(api.load(at(1, 12)).dog, 'lula');
});

// ---------------------------------------------------------------- pacing simulations
const log = (...a) => console.log('PACING', ...a);

// A caretaker at a visit: advance, wake a daytime nap, spend a few minutes doing what is needed (a need under `threshold`) and
// allowed, then put the pet to bed for a nap by day when its sleep is under `nap` (sleep has no action: only the bed refills it).
function visit(state, t, threshold, nap = 40, tz = opts) {
  let s = advance(state, t, tz).state;
  const startMood = mood(s);
  const startNeeds = { ...s.needs };
  if (s.asleep && !isNight(t, TZ)) s = wake(s, t, tz).state;
  let ok = 0;
  for (let i = 0; i < 80; i++) { // up to ~6.5 min, a step of 5 s
    s = advance(s, t + i * 5000, tz).state;
    for (const [name, a] of Object.entries(ACTIONS)) {
      if (s.needs[a.need] < threshold) {
        const r = act(s, name, t + i * 5000, tz);
        if (r.ok) { s = r.state; ok++; }
      }
    }
  }
  const end = t + 80 * 5000;
  if (s.needs.sleep < nap && !isNight(end, TZ)) s = toBed(s, end);
  return { state: s, ok, startMood, startNeeds };
}

test('PACING 1: a fresh pet at 12:00 with no care shows its first warning in 5-9 hours', () => {
  const s = fresh(at(0, 12));
  const n = nextWarningIn(s, at(0, 12), opts);
  const hours = n / HOUR;
  let t = at(0, 12);
  let cur = s;
  while (!warnings(cur).length) { t += MIN; cur = advance(cur, t, opts).state; }
  log(`first warning after ${hours.toFixed(2)} h (nextWarningIn), ${((t - at(0, 12)) / HOUR).toFixed(2)} h (brute force, 1 min steps), need: ${warnings(cur)[0]}`);
  assert.ok(hours >= 5 && hours <= 9, `${hours}`);
  assert.ok(Math.abs(t - at(0, 12) - n) <= MIN);
  assert.equal(warnings(cur)[0], 'play');
});

// 3 visits a day (08:00, 15:00, 20:00); the last one is followed by the bed at 22:00.
function routine(days, threshold, nap = 40) {
  let s = fresh(at(0, 8));
  const out = { successes: [], visits: [], stageByDay: [] };
  for (let d = 0; d < days; d++) {
    let day = 0;
    for (const [h, last] of [[8, false], [15, false], [20, true]]) {
      const v = visit(s, at(d, h), threshold, nap);
      s = v.state;
      day += v.ok;
      if (d >= 1) out.visits.push({ d, h, mood: v.startMood, needs: v.startNeeds });
      if (last) { s = toBed(advance(s, at(d, 22), opts).state, at(d, 22)); }
    }
    out.successes.push(day);
    out.stageByDay.push(stage(s));
  }
  out.final = s;
  out.avg = out.successes.reduce((a, b) => a + b, 0) / days;
  return out;
}

// Both policies over 14 days: stages, effort per day and the mood at the start of every visit after day 1.
// DESIGN FINDING (owner, rev 2): the first policies (lazy = act on needs < 50, nap < 40; diligent = nap < 40) were MEASURED to leave
// sad visits with these numbers: a need left near 50 at 08:00 loses 56-63 points by 15:00, and four plays a day cost 6 sleep each. The
// constants are fine; the player must act BEFORE a need is low and nap when sleep < 60-70. So the screen has to warn early (a 'soon'
// tier above WARN_AT), not only when the pet is already sad.
const policies = [
  ['lazy (act on needs < 70, nap < 70)', 70, 70, 12],
  ['diligent (act on needs < 85, nap < 60)', 85, 60, 16],
];
for (const [label, threshold, nap, maxAvg] of policies) {
  const run = () => {
    const r = routine(14, threshold, nap);
    const sad = r.visits.filter((v) => v.mood === 'tristona');
    const lowest = r.visits.reduce((a, v) => (Math.min(...Object.values(v.needs)) < Math.min(...Object.values(a.needs)) ? v : a));
    log(`${label}: actions per day ${JSON.stringify(r.successes)}; average ${r.avg.toFixed(2)}, min ${Math.min(...r.successes)}, max ${Math.max(...r.successes)}; ` +
      `tristona at ${sad.length}/${r.visits.length} visits (hours ${[...new Set(sad.map((v) => v.h))]}); lowest need at a visit start ${Math.min(...Object.values(lowest.needs)).toFixed(1)} (day ${lowest.d}, ${lowest.h}:00)`);
    log(`${label}: stage end of day 3 = ${r.stageByDay[2]}, day 10 = ${r.stageByDay[9]}; care days ${careDaysCount(r.final)}; hearts per day ${(r.final.hearts / 14).toFixed(2)} (total ${r.final.hearts})`);
    assert.equal(sad.length, 0, `${sad.length} sad visits, e.g. ${JSON.stringify(sad[0])}`);
    assert.ok(r.avg <= maxAvg, `average ${r.avg}`);
    assert.deepEqual(r.stageByDay.slice(0, 3), ['cachorra', 'cachorra', 'joven']);
    assert.equal(r.stageByDay[8], 'joven');
    assert.equal(r.stageByDay[9], 'adulta');
    assert.equal(r.final.hearts, r.successes.reduce((a, b) => a + b, 0));
    assert.ok(r.successes.every((n) => n >= 4)); // every day is a care day
  };
  test(`PACING 2: 3 visits a day for 14 days, ${label}: never tristona at a visit, <= ${maxAvg} actions a day, stages on time`, run);
}

test('PACING 3: neglect (3 days away): floor holds, tristona, at most 5 actions bring it back', () => {
  const start = at(0, 12);
  const s = fresh(start);
  const back = advance(s, at(3, 12), opts);
  for (const n of NEEDS) assert.ok(back.state.needs[n] >= FLOOR, n);
  assert.equal(mood(back.state), 'tristona');
  assert.equal(back.summary.droppedMs, 2 * DAY);
  let cur = back.state;
  let t = at(3, 12);
  const trail = [];
  let firstGood = null;
  for (let i = 1; i <= 5; i++) {
    const need = NEEDS.filter((n) => n !== 'sleep').sort((a, b) => cur.needs[a] - cur.needs[b])[0];
    const name = Object.keys(ACTIONS).find((k) => ACTIONS[k].need === need);
    let r = act(cur, name, t, opts);
    while (!r.ok) { t += 1000; r = act(cur, name, t, opts); }
    cur = r.state;
    trail.push(`${name}->${mood(cur)}`);
    if (!firstGood && mood(cur) !== 'tristona') firstGood = i;
  }
  log(`neglect: needs after the return ${JSON.stringify(Object.fromEntries(NEEDS.map((n) => [n, +back.state.needs[n].toFixed(1)])))} mood ${mood(back.state)}`);
  log(`neglect: ${trail.join(', ')}; first non-tristona after ${firstGood} actions; after 5 actions mood = ${mood(cur)}, needs ${JSON.stringify(Object.fromEntries(NEEDS.map((n) => [n, +cur.needs[n].toFixed(1)])))}`);
  assert.ok(['contenta', 'feliz'].includes(mood(cur)), mood(cur));
  assert.ok(firstGood !== null && firstGood <= 5);
});

test('PACING 4: no farming: 100 feed attempts within one minute give at most 3 successes', () => {
  let s = withNeeds(fresh(at(0, 12)), { food: 10 });
  let ok = 0;
  for (let i = 0; i < 100; i++) {
    const r = act(s, 'feed', at(0, 12) + Math.floor((i * 59 * 1000) / 99), opts);
    s = r.state;
    if (r.ok) ok++;
  }
  log(`farming: ${ok} successes out of 100 feed attempts in 59 s, hearts ${s.hearts}`);
  assert.ok(ok <= 3 && ok >= 1);
  assert.ok(s.hearts <= ok);
  assert.equal(s.hearts, ok);
  // and with a fed-up pet: the 'full' refusal stops it even without the cooldown
  let full = fresh(at(0, 12));
  let n = 0;
  for (let i = 0; i < 100; i++) { const r = act(full, 'feed', at(0, 12) + i * 60000, opts); full = r.state; if (r.ok) n++; }
  assert.equal(n, 0);
});

test('PACING 5: hearts per day equal the successful actions of both routines', () => {
  for (const threshold of [50, 85]) {
    const r = routine(7, threshold, 60);
    const perDay = r.final.hearts / 7;
    log(`hearts per day in the 3-visit routine (threshold ${threshold}): ${perDay.toFixed(2)} (days: ${JSON.stringify(r.successes)})`);
    assert.equal(r.final.hearts, r.successes.reduce((a, b) => a + b, 0));
    assert.ok(perDay >= 4 && perDay <= 16);
  }
});

// =====================================================================================================================
// T33: the first playable slice. rig.js (art slot), view.js (pure layout and timing), strings.js. Written before the code.
// =====================================================================================================================
import {
  POSES, STAGE_SCALE, stageScale, poseFor, poseTransform, createRig,
} from '../src/game/pet-home/rig.js';
import {
  W, H, ROOMS, ROOM_OBJECT, PET_HOLD_S, WAKE_WINDOW_S, NIGHT_DARK, controlUnits, fill, needTier, barFill, warnPulse, PULSE_HZ,
  layout, controlsOf, hitTarget, moveRoom, petStep, offlineSummary, nightTint, soonHint, wantsRoom, refuseText, wakeTap, tapReset,
  arcAt, wrapText, fitText, approach, stepCounter, roomTier, estimateTextWidth, selectLayout, hitCard, SHOW_AWAY_MS,
} from '../src/game/pet-home/view.js';
import * as petStrings from '../src/game/pet-home/strings.js';
import { LOOK_OPTIONS } from '../src/game/look.js';

// ---- a context that records instead of drawing ----
function fakeCtx(stats) {
  const store = {};
  return new Proxy(store, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => { stats.gradients += 1; return { addColorStop() {} }; };
      if (p === 'measureText') return (s) => ({ width: String(s).length * 6 });
      if (p === 'getContext') return undefined;
      return (...args) => { stats.calls.push([String(p), ...args]); };
    },
    set(t, p, v) { t[p] = v; return true; },
  });
}
function fakeCanvasMaker(stats) {
  const made = [];
  const makeCanvas = () => {
    const c = { width: 0, height: 0, getContext: () => fakeCtx(stats) };
    made.push(c);
    return c;
  };
  return { makeCanvas, made };
}
const newStats = () => ({ gradients: 0, calls: [] });

// ---- rig.js ----
test('rig: the poses of the art slot (the seven of the first slice, then walk, beg and rest) and the stage scales (cachorra 0.78, joven 0.92, adulta 1)', () => {
  assert.deepEqual(POSES, ['idle', 'eat', 'sleep', 'happy', 'sad', 'wash', 'play', 'walk', 'beg', 'rest', 'stand', 'paw', 'spin']);
  assert.deepEqual(STAGE_SCALE, { cachorra: 0.78, joven: 0.92, adulta: 1 });
  assert.equal(stageScale('cachorra'), 0.78);
  assert.equal(stageScale('adulta'), 1);
  assert.equal(stageScale('abuela'), 1, 'an unknown stage draws full size');
});

test('rig: poseFor maps (mood, asleep, action) to a pose; sleep wins, an action wins over the mood', () => {
  assert.equal(poseFor({ mood: 'contenta' }), 'idle');
  assert.equal(poseFor({ mood: 'tristona' }), 'sad');
  assert.equal(poseFor({ mood: 'dormida', asleep: true }), 'sleep');
  assert.equal(poseFor({ mood: 'contenta', asleep: true }), 'sleep', 'asleep wins even with a stale mood');
  assert.equal(poseFor({ mood: 'tristona', asleep: true, action: 'feed' }), 'sleep', 'no animation plays over sleep');
  assert.equal(poseFor({ mood: 'tristona', action: 'feed' }), 'eat');
  assert.equal(poseFor({ mood: 'contenta', action: 'play' }), 'play');
  assert.equal(poseFor({ mood: 'contenta', action: 'pet' }), 'happy');
  assert.equal(poseFor({ mood: 'contenta', action: 'wash' }), 'wash');
  assert.equal(poseFor({ mood: 'contenta', action: 'nonsense' }), 'idle');
  assert.equal(poseFor({}), 'idle');
  assert.equal(poseFor(), 'idle');
});

test('rig: a happy (feliz) pet hops now and then, a calm one never does', () => {
  const hops = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17].filter((t) => poseFor({ mood: 'feliz' }, t) === 'happy');
  assert.ok(hops.length >= 1 && hops.length <= 4, `hops at ${hops}`);
  for (let t = 0; t < 40; t += 0.25) assert.equal(poseFor({ mood: 'feliz' }, t, { calm: true }), 'idle');
  for (let t = 0; t < 40; t += 0.25) assert.equal(poseFor({ mood: 'contenta' }, t), 'idle');
});

test('rig: poseTransform is deterministic, finite and every pose keeps its feet on the ground line', () => {
  for (const pose of POSES) for (let t = 0; t < 12; t += 0.37) {
    const a = poseTransform(pose, t);
    assert.deepEqual(a, poseTransform(pose, t));
    for (const k of ['sx', 'sy', 'dx', 'dy', 'rot']) assert.ok(Number.isFinite(a[k]), `${pose} ${k}`);
    assert.ok(a.sx > 0.5 && a.sx < 1.5 && a.sy > 0.5 && a.sy < 1.5, `${pose} scale ${a.sx} ${a.sy}`);
    assert.ok(a.dy <= 0.0001 || pose === 'sad' || pose === 'sleep' || pose === 'rest', `${pose} never sinks below the floor (dy ${a.dy})`);
    assert.ok(a.eyes === 'open' || a.eyes === 'closed');
  }
  assert.deepEqual(poseTransform('nonsense', 1), poseTransform('idle', 1), 'an unknown pose is idle');
});

test('rig: idle breathes (a small y-scale oscillation around 1), happy and play hop, eat bobs its head', () => {
  const ys = []; for (let t = 0; t < 4; t += 0.05) ys.push(poseTransform('idle', t).sy);
  assert.ok(Math.max(...ys) > 1.005 && Math.max(...ys) <= 1.05 && Math.min(...ys) < 1 && Math.min(...ys) >= 0.95, `${Math.min(...ys)}..${Math.max(...ys)}`);
  for (const pose of ['happy', 'play']) {
    const dys = []; for (let t = 0; t < 3; t += 0.02) dys.push(poseTransform(pose, t).dy);
    assert.ok(Math.min(...dys) <= -0.15, `${pose} rises at least 0.15 r (${Math.min(...dys)})`);
    assert.ok(Math.max(...dys) <= 1e-9, `${pose} never goes under the floor`);
  }
  const rots = []; for (let t = 0; t < 3; t += 0.02) rots.push(poseTransform('eat', t).rot);
  assert.ok(Math.max(...rots) > 0.04 && Math.min(...rots) < -0.0 + 1e-9 && Math.max(...rots) < 0.3, 'a head-bob rotation');
});

test('rig: sad is lower and narrower than idle; sleep is a lying squash with closed eyes and floating Zs', () => {
  const idle = poseTransform('idle', 0.5);
  const sad = poseTransform('sad', 0.5);
  assert.ok(sad.dy > idle.dy, 'lower');
  assert.ok(sad.sx < idle.sx && sad.sx >= 0.85, 'slightly narrower');
  assert.equal(sad.eyes, 'open');
  const sleep = poseTransform('sleep', 0.5);
  assert.ok(sleep.sy < 0.8 && sleep.sx > 1.05, `squash ${sleep.sx} x ${sleep.sy}`);
  assert.equal(sleep.eyes, 'closed');
  assert.equal(sleep.zs, true);
  for (const pose of POSES.filter((p) => p !== 'sleep')) assert.equal(poseTransform(pose, 0.5).zs, false, pose);
});

test('rig: idle blinks briefly (closed eyes) and reduced motion holds every pose still', () => {
  const closed = []; for (let t = 0; t < 12; t += 0.02) if (poseTransform('idle', t).eyes === 'closed') closed.push(t);
  assert.ok(closed.length > 0 && closed.length * 0.02 < 12 * 0.1, 'a blink is short and rare');
  for (const pose of POSES) {
    const base = poseTransform(pose, 0, { reduced: true });
    for (let t = 0.3; t < 6; t += 0.77) assert.deepEqual(poseTransform(pose, t, { reduced: true }), base, `${pose} moves under reduced motion`);
  }
  assert.ok(poseTransform('sad', 0, { reduced: true }).dy > poseTransform('idle', 0, { reduced: true }).dy, 'the pose still reads when still');
  assert.equal(poseTransform('sleep', 0, { reduced: true }).eyes, 'closed');
});

test('rig: drawPet draws every pose, stage and mood, bakes sprites once and creates no gradient after the bake', () => {
  const stats = newStats();
  const { makeCanvas, made } = fakeCanvasMaker(stats);
  const rig = createRig({ makeCanvas });
  const ctx = fakeCtx(stats);
  const look = { bow: 'gold', wings: 'sky', collar: 'bell', accessory: 'starClip' };
  for (const dog of ['barbie', 'lula', 'milo']) for (const stage of ['cachorra', 'joven', 'adulta']) for (const pose of POSES) {
    rig.drawPet(ctx, { dog, look, pose, t: 1.3, stage, mood: 'contenta' }, 400, 400, 100);
  }
  const baked = made.length;
  assert.ok(baked >= 3 && baked <= 3 * 3 * 2 * 2, `${baked} canvases`);
  const before = stats.gradients;
  for (let i = 0; i < 120; i++) rig.drawPet(ctx, { dog: 'lula', look, pose: i % 2 ? 'sleep' : 'idle', t: i / 60, stage: 'joven', mood: 'dormida' }, 400, 400, 100);
  assert.equal(made.length, baked, 'no new sprite in steady frames');
  assert.equal(stats.gradients, before, 'no gradient per frame');
  assert.ok(stats.calls.some((c) => c[0] === 'drawImage'));
});

test('rig: unknown look parts and unknown dogs are ignored; pose may be omitted (the mood decides)', () => {
  const stats = newStats();
  const { makeCanvas } = fakeCanvasMaker(stats);
  const rig = createRig({ makeCanvas });
  const ctx = fakeCtx(stats);
  assert.doesNotThrow(() => rig.drawPet(ctx, { dog: 'barbie', look: { bow: 'neon', halo: 'gold', wings: 7, collar: null, extra: { a: 1 } }, t: 0, stage: 'adulta', mood: 'tristona' }, 100, 100, 60));
  assert.doesNotThrow(() => rig.drawPet(ctx, { dog: 'rufo', look: undefined, pose: 'idle', t: 0 }, 100, 100, 60));
  assert.doesNotThrow(() => rig.drawPet(ctx, {}, 100, 100, 60));
  assert.doesNotThrow(() => rig.drawPet(ctx, { dog: 'milo', pose: 'sleep', t: NaN }, 100, 100, NaN));
  assert.doesNotThrow(() => rig.drawPet(ctx, { dog: 'milo', pose: 'sleep', t: 0 }, 100, 100, 0));
});

test('rig: sleep draws the closed-eye variant and the Zs; awake poses draw the open one; prewarm bakes one variant per call', () => {
  const stats = newStats();
  const { makeCanvas, made } = fakeCanvasMaker(stats);
  const rig = createRig({ makeCanvas });
  const ctx = fakeCtx(stats);
  const args = { dog: 'barbie', look: {}, stage: 'adulta', mood: 'contenta' };
  rig.drawPet(ctx, { ...args, pose: 'idle', t: 1 }, 300, 300, 80);
  assert.equal(made.length, 1);
  stats.calls.length = 0;
  rig.drawPet(ctx, { ...args, pose: 'sleep', t: 1 }, 300, 300, 80);
  assert.equal(made.length, 2, 'the closed-eye variant is a second sprite');
  assert.ok(stats.calls.some((c) => c[0] === 'fillText' && c[1] === 'Z'), 'the Z glyphs are drawn by the rig');
  const warm = createRig({ makeCanvas: fakeCanvasMaker(newStats()).makeCanvas });
  assert.equal(warm.prewarm({ ...args, r: 80 }), true, 'one baked, one still missing');
  assert.equal(warm.prewarm({ ...args, r: 80 }), false, 'both variants ready');
  assert.equal(warm.prewarm({ ...args, r: 80 }), false);
});

// ---- view.js: tiers, bars, pulse ----
test('view: need tiers by value: >= 60 ok, 31..59 pronto, <= 30 warn (the floor 10 is warn, not a failure)', () => {
  assert.deepEqual([100, 85, 60].map(needTier), ['ok', 'ok', 'ok']);
  assert.deepEqual([59.9, 45, 30.1].map(needTier), ['pronto', 'pronto', 'pronto']);
  assert.deepEqual([30, 29.9, 10].map(needTier), ['warn', 'warn', 'warn']);
  assert.equal(needTier(NaN), 'ok', 'a broken number never shows an alarm');
  assert.equal(needTier(60), 'ok');
});

test('view: the bar fill is the value over 100 and never empty at the floor', () => {
  assert.equal(barFill(100), 1);
  assert.equal(barFill(10), 0.1);
  assert.equal(barFill(55), 0.55);
  assert.equal(barFill(250), 1);
  assert.equal(barFill(-5), 0);
  assert.equal(barFill(NaN), 0);
});

test('view: the warn pulse is gentle (at most 3 peaks per second), stays in 0..1 and is constant under reduced motion', () => {
  assert.ok(PULSE_HZ > 0 && PULSE_HZ <= 3);
  let peaks = 0;
  let prev = warnPulse(0, false);
  let rising = true;
  for (let t = 0.001; t <= 10; t += 0.001) {
    const v = warnPulse(t, false);
    assert.ok(v >= 0 && v <= 1);
    if (rising && v < prev) { peaks += 1; rising = false; } else if (!rising && v > prev) rising = true;
    prev = v;
  }
  assert.ok(peaks <= 3 * 10 && peaks >= 5, `${peaks} peaks in 10 s`);
  for (const t of [0, 0.3, 1.7, 99]) assert.equal(warnPulse(t, true), 1);
  assert.equal(warnPulse(NaN, false), 1);
});

// ---- view.js: layout sweeps ----
const SWEEP = [];
for (const ts of [44, 60, 118]) for (const right of [960, 940, 850, 840, 580, 576]) for (const bottom of [0, 20, 28]) for (const room of ROOMS) SWEEP.push({ ts, right, bottom, room });
const inside = (r, bottom = 0) => r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= W + 1e-9 && r.y + r.h <= H - bottom + 1e-9;
const overlap = (a, b) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9;
const tag = (s) => `ts ${s.ts} right ${s.right} bottom ${s.bottom} ${s.room}`;

test('view: controlUnits is 44 CSS px at the current scale and never below 44', () => {
  assert.equal(controlUnits(960), 44);
  assert.equal(controlUnits(480), 88);
  assert.equal(controlUnits(2000), 44);
  assert.equal(controlUnits(0), 44);
  assert.equal(controlUnits(NaN), 44);
  assert.equal(fill('Hola {name}, {n} {x}', { name: 'Lula', n: 3 }), 'Hola Lula, 3 {x}');
});

test('layout: every rect is inside the canvas above the bottom reserve, and the top row stays left of the page buttons', () => {
  for (const s of SWEEP) {
    const l = layout(s);
    const rects = [...l.rooms, l.hearts, l.panel, l.hint, l.status, l.stage, l.object, l.reset, l.toast, l.pet.rect, ...l.rows.flatMap((r) => [r.icon, r.label, r.bar])];
    for (const r of rects) assert.ok(inside(r, s.bottom), `${r.id ?? ''} ${JSON.stringify(r)} outside at ${tag(s)}`);
    for (const r of [...l.rooms, l.hearts]) assert.ok(r.x + r.w <= s.right + 1e-9, `${r.id ?? 'hearts'} passes the page buttons at ${tag(s)}`);
    assert.ok(l.toast.x + l.toast.w <= s.right + 1e-9, `toast passes the page buttons at ${tag(s)}`);
    assert.ok(l.stage.x + l.stage.w <= s.right + 1e-9);
    assert.ok(l.floorY <= H - s.bottom && l.floorY > l.stage.y, tag(s));
  }
});

test('layout: room buttons, the room object and the reset button are at least ts and clear of each other and of the pet', () => {
  for (const s of SWEEP) {
    const l = layout(s);
    const list = controlsOf(l);
    assert.deepEqual(list.map((c) => c.id), ['room:sala', 'room:cocina', 'room:bano', 'room:dormitorio', 'room:jardin', 'shop', 'sound', ROOM_OBJECT[s.room], ...(s.room === 'sala' ? ['jar'] : []), 'reset']);
    const narrowest = Math.min(s.ts, Math.floor((s.right - 20 - 4 * 4) / 5)); // only the five room buttons may be narrower than ts
    for (const c of list) assert.ok(c.w >= (c.id.startsWith('room:') ? narrowest : s.ts) - 1e-9 && c.h >= s.ts - 1e-9, `${c.id} ${c.w}x${c.h} too small at ${tag(s)}`);
    list.forEach((a, i) => list.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${a.id} overlaps ${b.id} at ${tag(s)}`)));
    for (const spot of [l.pet.home, l.pet.near]) {
      const rect = { x: spot - 0.95 * l.pet.r, y: l.pet.rect.y, w: 1.9 * l.pet.r, h: l.pet.rect.h };
      for (const c of list) assert.ok(!overlap(rect, c), `the pet at x ${Math.round(spot)} overlaps ${c.id} at ${tag(s)}`);
      assert.ok(rect.x >= l.stage.x - 1e-9 && rect.x + rect.w <= l.stage.x + l.stage.w + 1e-9, `the pet leaves the stage at ${tag(s)}`);
    }
    assert.ok(l.pet.r >= 28 && l.pet.r <= 130, `r ${l.pet.r} at ${tag(s)}`);
  }
});

test('layout: the panel has five rows in NEEDS order, the hint sits under it, nothing in the left column overlaps', () => {
  for (const s of SWEEP) {
    const l = layout(s);
    assert.deepEqual(l.rows.map((r) => r.need), NEEDS);
    l.rows.forEach((r, i) => {
      assert.ok(r.y >= l.panel.y - 1e-9 && r.y + r.h <= l.panel.y + l.panel.h + 1e-9, `row ${r.need} outside the panel at ${tag(s)}`);
      if (i) assert.ok(r.y >= l.rows[i - 1].y + l.rows[i - 1].h - 1e-9, 'rows do not overlap');
      assert.ok(r.bar.w >= 60 && r.bar.h >= 8, `bar ${r.bar.w}x${r.bar.h}`);
      assert.ok(r.icon.x + r.icon.w <= r.label.x + 1e-9 && r.label.x + r.label.w <= r.bar.x + 1e-9, 'icon, label, bar in a row');
      assert.ok(r.bar.x + r.bar.w <= l.panel.x + l.panel.w + 1e-9);
    });
    assert.ok(!overlap(l.panel, l.hint) && !overlap(l.panel, l.stage) && !overlap(l.hint, l.stage), tag(s));
    assert.ok(!overlap(l.panel, l.reset) && !overlap(l.hint, l.reset) && !overlap(l.stage, l.reset), tag(s));
    assert.ok(!overlap(l.toast, l.reset) && !overlap(l.toast, l.stage), tag(s));
    assert.ok(!overlap(l.status, l.pet.rect), `the status line overlaps the pet at ${tag(s)}`);
    assert.ok(!overlap(l.hearts, l.stage) && !overlap(l.hearts, l.panel), tag(s));
    for (const r of l.rooms) assert.ok(!overlap(r, l.panel) && !overlap(r, l.hearts) && !overlap(r, l.stage), `${r.id} ${tag(s)}`);
  }
});

test('layout: the bowl is on the left of the Cocina and the ball on the right of the Sala; the pet walks to the near edge', () => {
  const k = layout({ ts: 44, right: 940, bottom: 0, room: 'cocina' });
  const a = layout({ ts: 44, right: 940, bottom: 0, room: 'sala' });
  assert.equal(k.object.id, 'bowl');
  assert.equal(a.object.id, 'ball');
  assert.ok(k.object.x < k.pet.home && a.object.x > a.pet.home);
  assert.ok(Math.abs(k.pet.near - k.object.x - k.object.w) < Math.abs(k.pet.home - k.object.x - k.object.w), 'near is closer to the bowl than home');
  assert.ok(Math.abs(a.pet.near - a.object.x) < Math.abs(a.pet.home - a.object.x));
  assert.equal(layout({ ts: 44, right: 940, room: 'nonsense' }).object.id, 'ball', 'an unknown room is the Sala');
});

test('layout: a smaller pet is the same layout, and NaN or tiny inputs never throw or produce NaN', () => {
  for (const s of [{ ts: NaN, right: NaN, bottom: NaN }, { ts: 0, right: 0, bottom: 0 }, { ts: 44, right: 100, bottom: 500 }, {}]) {
    const l = layout(s);
    for (const r of [...l.rooms, l.hearts, l.panel, l.stage, l.object, l.reset, l.toast, l.pet.rect]) for (const k of ['x', 'y', 'w', 'h']) assert.ok(Number.isFinite(r[k]), `${k} in ${JSON.stringify(s)}`);
    assert.ok(Number.isFinite(l.pet.r) && Number.isFinite(l.floorY));
  }
});

test('hitTarget: controls answer first, then the pet; outside, NaN and null answer null', () => {
  for (const room of ROOMS) {
    const l = layout({ ts: 44, right: 940, bottom: 0, room });
    for (const c of controlsOf(l)) assert.equal(hitTarget(l, { x: c.x + c.w / 2, y: c.y + c.h / 2 }), c.id);
    const p = l.pet.rect;
    assert.equal(hitTarget(l, { x: l.pet.home, y: p.y + p.h / 2 }), 'pet');
    assert.equal(hitTarget(l, { x: l.pet.home, y: p.y - 5 }), null);
    assert.equal(hitTarget(l, { x: 1, y: 530 }), null);
    assert.equal(hitTarget(l, { x: NaN, y: 3 }), null);
    assert.equal(hitTarget(l, null), null);
  }
  const l = layout({ ts: 44, right: 940, bottom: 0, room: 'sala' });
  assert.equal(hitTarget(l, { x: l.pet.near, y: l.pet.rect.y + 40 }, l.pet.near), 'pet', 'the pet hit box follows the pet when it walks');
  assert.equal(hitTarget(l, { x: l.pet.walk[0], y: l.pet.rect.y + 40 }, l.pet.near), null, 'and leaves the place it left');
});

test('moveRoom: arrows step through the five rooms and stop at the ends', () => {
  assert.deepEqual(ROOMS, ['sala', 'cocina', 'bano', 'dormitorio', 'jardin']);
  assert.equal(moveRoom('sala', 1), 'cocina');
  assert.equal(moveRoom('cocina', 1), 'bano');
  assert.equal(moveRoom('bano', 1), 'dormitorio');
  assert.equal(moveRoom('dormitorio', -1), 'bano');
  assert.equal(moveRoom('cocina', -1), 'sala');
  assert.equal(moveRoom('dormitorio', 1), 'jardin');
  assert.equal(moveRoom('jardin', 1), 'jardin');
  assert.equal(moveRoom('sala', -1), 'sala');
  assert.equal(moveRoom('nonsense', 1), 'cocina');
  assert.equal(moveRoom('sala', 0), 'sala');
});

// ---- petting by dragging ----
test('petStep: 0.9 s of continuous drag over the pet fires one pet, and only one per drag', () => {
  assert.equal(PET_HOLD_S, 0.9);
  let acc = { t: 0, done: false };
  let fired = 0;
  let r;
  for (let i = 0; i < 100; i++) { r = petStep(acc, { down: true, over: true }, 0.05); acc = r.acc; if (r.fire) fired += 1; }
  assert.equal(fired, 1, '5 s of the same drag gives a single pet');
  const early = petStep({ t: 0, done: false }, { down: true, over: true }, 0.85);
  assert.equal(early.fire, false);
  assert.ok(Math.abs(early.progress - 0.85 / 0.9) < 1e-9);
  assert.equal(petStep(early.acc, { down: true, over: true }, 0.05).fire, true);
});

test('petStep: leaving the pet or releasing resets the accumulator, a new drag can fire again', () => {
  let r = petStep({ t: 0, done: false }, { down: true, over: true }, 0.8);
  const left = petStep(r.acc, { down: true, over: false }, 0.05);
  assert.deepEqual(left.acc, { t: 0, done: false });
  assert.equal(left.progress, 0);
  r = petStep(left.acc, { down: true, over: true }, 0.8);
  assert.equal(r.fire, false, 'the 0.8 s before leaving do not count');
  const up = petStep(r.acc, { down: false, over: true }, 0.05);
  assert.deepEqual(up.acc, { t: 0, done: false });
  let a = { t: 0, done: false }; let fired = 0;
  for (let drag = 0; drag < 3; drag++) {
    for (let i = 0; i < 30; i++) { const s = petStep(a, { down: true, over: true }, 0.05); a = s.acc; if (s.fire) fired += 1; }
    a = petStep(a, { down: false, over: false }, 0.05).acc;
  }
  assert.equal(fired, 3);
  assert.equal(petStep({ t: 0, done: false }, { down: true, over: true }, NaN).fire, false);
  assert.equal(petStep({ t: 0, done: false }, { down: true, over: true }, -1).acc.t, 0);
  assert.equal(petStep(undefined, { down: true, over: true }, 0.1).acc.t, 0.1);
});

test('wakeTap: the first tap at night warns and arms for 4 s, a second tap inside the window wakes', () => {
  assert.equal(WAKE_WINDOW_S, 4);
  const first = wakeTap(0, 10);
  assert.deepEqual(first, { wake: false, armedUntil: 14 });
  assert.deepEqual(wakeTap(first.armedUntil, 13.9), { wake: true, armedUntil: 0 });
  assert.deepEqual(wakeTap(first.armedUntil, 14.1), { wake: false, armedUntil: 18.1 }, 'after the window the warning starts again');
  assert.deepEqual(wakeTap(NaN, 5), { wake: false, armedUntil: 9 });
});

test('tapReset: two taps to adopt another dog, the first arms 3.5 s', () => {
  const a = tapReset(0, 1000);
  assert.deepEqual(a, { fire: false, armedUntil: 4500 });
  assert.deepEqual(tapReset(a.armedUntil, 4000), { fire: true, armedUntil: 0 });
  assert.equal(tapReset(a.armedUntil, 4600).fire, false);
});

// ---- day and night ----
const hr = (h, m = 0) => h + m / 60;
test('nightTint: 0 by day, 0.45 at the darkest, smooth around 22:00 and 07:00 and never above 0.45', () => {
  assert.equal(NIGHT_DARK, 0.45);
  for (const h of [8, 12, 15, 19, 20]) assert.equal(nightTint(h), 0, `${h}`);
  for (const h of [23.5, 0, 3, 5.5]) assert.equal(nightTint(h), 0.45, `${h}`);
  const around22 = nightTint(22);
  assert.ok(around22 > 0.1 && around22 < 0.35, `22:00 is mid-ramp (${around22})`);
  const around7 = nightTint(7);
  assert.ok(around7 > 0.1 && around7 < 0.35, `07:00 is mid-ramp (${around7})`);
  let prev = -1;
  for (let h = 20; h <= 24; h += 0.01) { const v = nightTint(h); assert.ok(v >= prev - 1e-12, `rising ${h}`); assert.ok(v <= 0.45 + 1e-12); prev = v; }
  prev = 1;
  for (let h = 5; h <= 9; h += 0.01) { const v = nightTint(h); assert.ok(v <= prev + 1e-12, `falling ${h}`); prev = v; }
  for (let h = 0; h < 24; h += 0.05) { const a = nightTint(h); assert.ok(a >= 0 && a <= 0.45 + 1e-12); assert.ok(Math.abs(a - nightTint(h + 0.01)) < 0.02, `no jump at ${h}`); }
  assert.ok(Math.abs(nightTint(24) - nightTint(0)) < 1e-9, 'wraps at midnight');
  assert.equal(nightTint(NaN), 0);
});

test('nightTint: under reduced motion the change is instant at 22:00 and 07:00', () => {
  assert.equal(nightTint(hr(21, 59), true), 0);
  assert.equal(nightTint(hr(22), true), 0.45);
  assert.equal(nightTint(hr(23), true), 0.45);
  assert.equal(nightTint(hr(6, 59), true), 0.45);
  assert.equal(nightTint(hr(7), true), 0);
  assert.equal(nightTint(12, true), 0);
  assert.equal(nightTint(NaN, true), 0);
});

// ---- hints, refusals, rooms ----
const S = petStrings.localize(petStrings.es.game, 'f'); // the Spanish of a female dog (Barbie, Lula)
const SM = petStrings.localize(petStrings.es.game, 'm'); // and of Milo
const SEN = petStrings.localize(petStrings.en.game, 'f');
test('soonHint: names the lowest need under 60 (pronto) or at 30 (now); nothing when all is fine or asleep', () => {
  const needs = (o) => ({ food: 100, play: 100, sleep: 100, clean: 100, love: 100, ...o });
  assert.equal(soonHint(needs({}), S, false), null);
  assert.equal(soonHint(needs({ food: 60 }), S, false), null, '60 is ok');
  const soon = soonHint(needs({ food: 59, play: 45 }), S, false);
  assert.deepEqual([soon.need, soon.tier, soon.text], ['play', 'pronto', 'Va a querer jugar pronto']);
  const now = soonHint(needs({ food: 20 }), S, false);
  assert.deepEqual([now.need, now.tier, now.text], ['food', 'warn', 'Tiene hambre']);
  assert.equal(soonHint(needs({ food: 40, play: 40 }), S, false).need, 'food', 'ties go by NEEDS order');
  assert.equal(soonHint(needs({ food: 10 }), S, true), null, 'a sleeping pet asks for nothing');
  assert.equal(soonHint(needs({ food: 40 }), SEN, false).text, 'Will be hungry soon');
  for (const n of NEEDS) for (const lang of [S, SEN]) assert.ok(lang.soon[n] && lang.now[n], n);
});

test('wantsRoom and roomTier: hunger points to the Cocina, boredom to the Sala, dirt to the Baño, sleep to the Dormitorio', () => {
  assert.equal(wantsRoom('food'), 'cocina');
  assert.equal(wantsRoom('play'), 'sala');
  assert.equal(wantsRoom('clean'), 'bano');
  assert.equal(wantsRoom('sleep'), 'dormitorio');
  for (const i of ['love', 'idle', undefined]) assert.equal(wantsRoom(i), null);
  const needs = { food: 20, play: 50, sleep: 100, clean: 100, love: 100 };
  assert.equal(roomTier('cocina', needs), 'warn');
  assert.equal(roomTier('sala', needs), 'pronto');
  assert.equal(roomTier('sala', { ...needs, play: 90 }), 'ok');
  assert.equal(roomTier('nonsense', needs), 'ok');
});

test('refuseText: the soft toast of each refusal reason', () => {
  assert.equal(refuseText(S, 'feed', 'full'), 'No tiene hambre');
  assert.equal(refuseText(S, 'cooldown', 'cooldown'), 'Esperá un momento');
  assert.equal(refuseText(S, 'feed', 'cooldown'), 'Esperá un momento');
  assert.equal(refuseText(S, 'feed', 'asleep'), 'Está durmiendo');
  assert.equal(refuseText(S, 'play', 'full'), S.refuse.full.play);
  assert.equal(refuseText(S, 'pet', 'full'), S.refuse.full.pet);
  assert.equal(refuseText(S, 'feed', 'unknown'), null);
  assert.equal(refuseText(S, 'feed', null), null);
  assert.equal(refuseText(SEN, 'feed', 'full'), 'Not hungry');
});

// ---- offline summary ----
const wake730 = (days, hours) => at(days, hours);
test('offlineSummary: slept all night (21:00 to 07:30): says how long she slept and how she is', () => {
  const s0 = { ...fresh(at(0, 21)), needs: { food: 40, play: 70, sleep: 70, clean: 90, love: 90 } };
  const { summary } = advance(s0, wake730(1, 7.5), opts);
  assert.ok(summary.sleptMs >= 8 * HOUR);
  const text = offlineSummary(summary, S);
  assert.match(text, /^Mientras no estabas: durmió 9 h, /);
  assert.match(text, /, (tiene|quiere|va a|necesita|está)/, text);
  assert.doesNotMatch(text, /[{}]|undefined|NaN/);
  const en = offlineSummary(summary, SEN);
  assert.match(en, /^While you were away: slept 9 h, /);
});

test('offlineSummary: the example of the spec, hungry after a night of sleep', () => {
  const summary = { awayMs: 10 * HOUR, appliedMs: 10 * HOUR, droppedMs: 0, sleptMs: 7 * HOUR, lowest: 'food', after: { food: 25, play: 80, sleep: 90, clean: 90, love: 90 } };
  assert.equal(offlineSummary(summary, S), 'Mientras no estabas: durmió 7 h, tiene hambre');
  assert.equal(offlineSummary(summary, SEN), 'While you were away: slept 7 h, is hungry');
  assert.equal(offlineSummary({ ...summary, after: { ...summary.after, food: 80 } }, S), 'Mientras no estabas: durmió 7 h, está contenta');
});

test('offlineSummary: 3 days away with the 24 h cap says how many days, not the capped 24 h', () => {
  const s0 = fresh(at(0, 12));
  const { summary } = advance(s0, at(3, 12), opts);
  assert.equal(summary.droppedMs, 2 * DAY);
  const es = offlineSummary(summary, S);
  assert.match(es, /^Pasaron 3 días: /);
  assert.match(es, /tiene hambre|quiere jugar|tiene sueño|necesita un baño|quiere mimos|va a /);
  assert.match(offlineSummary(summary, SEN), /^3 days passed: /);
  assert.doesNotMatch(es, /[{}]|undefined|NaN/);
});

test('offlineSummary: no time passed (or a quick reload) gives no toast', () => {
  const s0 = fresh(at(0, 12));
  assert.equal(SHOW_AWAY_MS, 10 * MIN);
  assert.equal(offlineSummary(advance(s0, at(0, 12), opts).summary, S), null);
  assert.equal(offlineSummary(advance(s0, at(0, 12, 5), opts).summary, S), null, '5 minutes is a reload, not an absence');
  assert.notEqual(offlineSummary(advance(s0, at(0, 12, 20), opts).summary, S), null);
  assert.equal(offlineSummary(advance(s0, at(0, 11), opts).summary, S), null, 'a clock set back');
  assert.equal(offlineSummary(null, S), null);
  assert.equal(offlineSummary({}, S), null);
});

test('offlineSummary: a nap shorter than 30 minutes is not mentioned', () => {
  const summary = { awayMs: 3 * HOUR, appliedMs: 3 * HOUR, droppedMs: 0, sleptMs: 10 * MIN, lowest: 'play', after: { food: 90, play: 20, sleep: 90, clean: 90, love: 90 } };
  assert.equal(offlineSummary(summary, S), 'Mientras no estabas: quiere jugar');
});

// ---- text fitting and small reducers ----
test('wrapText and fitText: greedy words, the result fits its box or reaches the smallest size', () => {
  assert.deepEqual(wrapText('uno dos tres', 1000, 16), ['uno dos tres']);
  const lines = wrapText('uno dos tres cuatro cinco seis', estimateTextWidth('uno dos tres', 16), 16);
  assert.ok(lines.length >= 2 && lines.join(' ') === 'uno dos tres cuatro cinco seis');
  for (const l of lines) assert.ok(estimateTextWidth(l, 16) <= estimateTextWidth('uno dos tres', 16) + 1e-9);
  assert.deepEqual(wrapText('', 100, 16), []);
  // a lone unit never ends up alone on the last line
  const nap = wrapText('Durmiendo: despierta en ~5 h', 242, 14);
  assert.deepEqual(nap, ['Durmiendo: despierta en', '~5 h']);
  assert.deepEqual(wrapText('Durmiendo: despierta en ~25 min', 242, 14).slice(-1), ['~25 min']);
  assert.equal(wrapText('uno dos tres cuatro cinco seis', 100, 16).join(' '), 'uno dos tres cuatro cinco seis');
  const f = fitText('Está durmiendo: tocá de nuevo para despertarla (se pone gruñona)', 324, 44);
  assert.ok(f.lines.length * f.size * 1.2 <= 44 + 1e-9 && f.size >= 11, JSON.stringify(f));
  for (const l of f.lines) assert.ok(estimateTextWidth(l, f.size) <= 324 + 1e-9);
  assert.equal(fitText('Hola', 324, 44).lines.length, 1);
});

test('approach and stepCounter: smooth, never overshoot, finish exactly', () => {
  assert.equal(approach(0, 10, 0.1, 5) > 0, true);
  assert.equal(approach(0, 10, 100, 5), 10);
  assert.equal(approach(10, 10, 0.1, 5), 10);
  assert.equal(approach(3, NaN, 0.1, 5), 3);
  near(stepCounter(0, 5, 0.1, 6), 0.6);
  assert.equal(stepCounter(4.8, 5, 0.1, 6), 5);
  assert.equal(stepCounter(9, 5, 0.1, 6), 5, 'the counter never counts down slowly: it snaps to a lower value');
});

test('arcAt: a ball arcs from A to B with the peak in the middle', () => {
  const from = { x: 100, y: 400 };
  const to = { x: 300, y: 400 };
  assert.deepEqual(arcAt(0, 1, from, to, 120), from);
  assert.deepEqual(arcAt(1, 1, from, to, 120), to);
  assert.deepEqual(arcAt(2, 1, from, to, 120), to, 'clamped');
  const mid = arcAt(0.5, 1, from, to, 120);
  assert.equal(mid.x, 200);
  assert.equal(mid.y, 400 - 120);
  assert.deepEqual(arcAt(-1, 1, from, to, 120), from);
  assert.deepEqual(arcAt(0.5, 0, from, to, 120), to, 'a zero duration lands at once');
});

test('pick screen: five cards (Barbie, Lula, Milo, Michi, Chapó) inside the canvas and hit-testable', () => {
  const cards = selectLayout();
  assert.deepEqual(cards.map((c) => c.id), ['barbie', 'lula', 'milo', 'michi', 'chapo']);
  for (const c of cards) {
    assert.ok(inside(c), c.id);
    assert.equal(hitCard(cards, { x: c.cx, y: c.cy }), c.id);
  }
  assert.equal(hitCard(cards, { x: 5, y: 5 }), null);
  assert.equal(hitCard(cards, { x: NaN, y: 5 }), null);
});

// ---- strings ----
// A gendered es phrase is ONE leaf ({ f, m }); en has a plain string at the same path.
const leavesOf = (o, path = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !petStrings.isGendered(v) ? leavesOf(v, `${path}${k}.`) : [[`${path}${k}`, v]]));
const formsOf = (v) => (petStrings.isGendered(v) ? [v.f, v.m] : [v]);
test('strings: es and en have the same keys, no empty text, the page fields and the titles', () => {
  assert.deepEqual(leavesOf(petStrings.es).map(([k]) => k), leavesOf(petStrings.en).map(([k]) => k));
  for (const lang of [petStrings.es, petStrings.en]) {
    for (const [k, v] of leavesOf(lang)) for (const form of formsOf(v)) assert.ok(typeof form === 'string' && form.trim(), `${k} is empty`);
    for (const key of ['title', 'card', 'howTo', 'controls', 'controlsTouch', 'canvasLabel']) assert.equal(typeof lang[key], 'string', key);
    assert.equal(lang.game.title, lang.title);
    assert.deepEqual(Object.keys(lang.game.needs), NEEDS);
    assert.deepEqual(Object.keys(lang.game.soon), NEEDS);
    assert.deepEqual(Object.keys(lang.game.now), NEEDS);
    assert.deepEqual(Object.keys(lang.game.moods).sort(), ['contenta', 'dormida', 'feliz', 'tristona']);
    assert.deepEqual(Object.keys(lang.game.stages), STAGES.map((s) => s.id));
    assert.deepEqual(Object.keys(lang.game.rooms), ROOMS);
  }
  assert.equal(petStrings.es.title, 'Casa de Patitas');
  assert.equal(petStrings.en.title, 'Paw Home');
  assert.equal(petStrings.es.game.refuse.cooldown, 'Esperá un momento');
  assert.equal(petStrings.es.game.refuse.asleep, 'Está durmiendo');
  assert.equal(petStrings.es.game.refuse.full.feed, 'No tiene hambre');
});

test('strings: every *Touch text names no key and has a plain twin', () => {
  const KEYS = /\b(Enter|Esc|Escape|Space|Espacio|WASD|A\/D|P|E|M|flechas?|arrows?|teclas?|keys?|click|clic)\b|[←→↑↓]/i;
  let touch = 0;
  for (const lang of [petStrings.es, petStrings.en]) {
    for (const [k, v] of leavesOf(lang)) {
      if (!k.endsWith('Touch')) continue;
      touch += 1;
      for (const form of formsOf(v)) assert.doesNotMatch(form, KEYS, `${k}: ${form}`);
      assert.ok(leavesOf(lang).some(([plain]) => plain === k.slice(0, -5)), `${k} has no plain twin`);
    }
  }
  assert.ok(touch >= 6, `only ${touch} touch strings`);
  assert.doesNotMatch(petStrings.es.game.resetConfirm + petStrings.en.game.resetConfirm, KEYS, 'the reset is tapped on every device');
  assert.doesNotMatch(petStrings.es.game.back + petStrings.en.game.back, KEYS, 'Volver is tapped on every device');
  assert.doesNotMatch(petStrings.es.controlsTouch + petStrings.en.controlsTouch, KEYS);
});

test('strings: every line the game draws fits its box at the smallest layout (toast 324 x 44, hint 250 x 34)', () => {
  const l = layout({ ts: 44, right: 576, bottom: 0, room: 'sala' });
  const toasts = (g) => [
    g.refuse.cooldown, g.refuse.asleep, ...Object.values(g.refuse.full), g.wakeWarn, g.woke, g.storageOff, g.resetConfirm, g.refuse.full.wash, g.refuse.full.nap, g.napStart, g.napWake, g.spongeTip,
    g.sleeping.replace('{h}', '12'), g.sleepingMin.replace('{m}', '55'),
    offlineSummary({ awayMs: 10 * HOUR, appliedMs: 10 * HOUR, droppedMs: 0, sleptMs: 7 * HOUR, lowest: 'clean', after: { food: 80, play: 80, sleep: 90, clean: 25, love: 90 } }, g),
    offlineSummary({ awayMs: 9 * DAY, appliedMs: DAY, droppedMs: 8 * DAY, sleptMs: 9 * HOUR, lowest: 'clean', after: { food: 10, play: 10, sleep: 90, clean: 25, love: 10 } }, g),
  ];
  for (const g of [S, SM, SEN]) {
    for (const t of toasts(g)) {
      const f = fitText(t, l.toast.w, l.toast.h);
      assert.ok(f.lines.length * f.size * 1.2 <= l.toast.h + 1e-9 && f.size >= 11, `toast does not fit: ${t} ${JSON.stringify(f)}`);
    }
    const hints = [...Object.values(g.soon), ...Object.values(g.now), g.hintSala, g.hintSalaTouch, g.hintCocina, g.hintCocinaTouch, g.hintBano, g.hintBanoTouch, g.hintDormitorio, g.hintDormitorioTouch, g.sleeping.replace('{h}', '12'), g.sleepingMin.replace('{m}', '55')];
    for (const t of hints) {
      const f = fitText(t, l.hint.w, l.hint.h, 15);
      assert.ok(f.lines.length * f.size * 1.2 <= l.hint.h + 1e-9 && f.size >= 11, `hint does not fit: ${t} ${JSON.stringify(f)}`);
    }
  }
});

test('strings: the look options the pet wears come from look.js (a sanity check of the shared module)', () => {
  assert.deepEqual(Object.keys(LOOK_OPTIONS), ['bow', 'wings', 'collar', 'accessory']);
});

// =====================================================================================================================
// T35: the Baño and the Dormitorio (the clean need had no way back), the four-room bar, gendered Spanish, the adoption
// cancel. Written before the code. Pure pieces only: the drawing and the wiring of main.js are replayed in a browser.
// =====================================================================================================================
import { canAct, canNap, wakesIn } from '../src/game/pet-home/logic.js';
import {
  SCRUB_HOLD_S, SCRUB_PRESSES, ROOM_LABEL_W, BUBBLE_MAX, SLEEP_DARK, scrubStep, pressStep, stepBubbles, staticBubbles, sleepLine, roomDark,
  pickScreen, hitPick,
} from '../src/game/pet-home/view.js';

// ---- logic: canAct, canNap, wakesIn ----
test('canAct: answers like act (same reasons, same order) and never touches the state', () => {
  const s0 = deepFreeze(withNeeds(fresh(at(0, 12)), { clean: 20, food: 95 }));
  assert.deepEqual(canAct(s0, 'wash', at(0, 12), opts), { ok: true, reason: null, cooldownLeftMs: ACTIONS.wash.cooldownMs });
  assert.deepEqual(canAct(s0, 'feed', at(0, 12), opts), { ok: false, reason: 'full', cooldownLeftMs: 0 });
  assert.deepEqual(canAct(s0, 'dance', at(0, 12), opts), { ok: false, reason: 'unknown', cooldownLeftMs: 0 });
  assert.equal(s0.hearts, 0);
  assert.deepEqual(s0.cooldowns, {});
  const washed = act(s0, 'wash', at(0, 12), opts).state;
  assert.deepEqual(canAct(withNeeds(washed, { clean: 20 }), 'wash', at(0, 12, 0) + 10000, opts), { ok: false, reason: 'cooldown', cooldownLeftMs: 20000 });
  assert.equal(canAct(toBed(s0, at(0, 12)), 'wash', at(0, 12), opts).reason, 'asleep');
});

test('wash: one wash takes clean 20 above the 85 line and a second one is refused as full; a neglected pet needs two', () => {
  const s0 = withNeeds(fresh(at(0, 12)), { clean: 20 });
  const a = act(s0, 'wash', at(0, 12), opts);
  assert.ok(a.ok && a.state.needs.clean === 90 && a.state.needs.clean > REFUSE_ABOVE);
  assert.equal(act(a.state, 'wash', at(0, 12) + 31000, opts).reason, 'full');
  // the blocking defect of slice 1: three days away leave clean at the floor and nothing could restore it
  let away = fresh(at(0, 12)); // the player comes back every 6 h and never washes: the floor holds from about 1.4 days on
  for (let t = at(0, 18); t <= at(4, 12); t += 6 * HOUR) away = advance(away, t, opts).state;
  assert.equal(away.needs.clean, FLOOR);
  assert.equal(mood(away), 'tristona');
  const w1 = act(away, 'wash', at(3, 12), opts);
  assert.equal(w1.state.needs.clean, FLOOR + 70);
  const w2 = act(w1.state, 'wash', at(3, 12) + 31000, opts);
  assert.ok(w2.ok && w2.state.needs.clean === 100);
});

test('canNap: allowed up to sleep 85, refused above it as full, and already asleep first', () => {
  const s = fresh(at(0, 14));
  assert.deepEqual(canNap(withNeeds(s, { sleep: 50 })), { ok: true, reason: null });
  assert.equal(canNap(withNeeds(s, { sleep: 85 })).ok, true, '85 itself is allowed');
  assert.deepEqual(canNap(withNeeds(s, { sleep: 86 })), { ok: false, reason: 'full' });
  assert.deepEqual(canNap(withNeeds(s, { sleep: 100 })), { ok: false, reason: 'full' });
  assert.deepEqual(canNap(toBed(withNeeds(s, { sleep: 100 }), at(0, 14))), { ok: false, reason: 'asleep' });
  const frozen = deepFreeze(withNeeds(s, { sleep: 40 }));
  assert.equal(canNap(frozen).ok, true);
});

test('wakesIn: time until she wakes by herself: sleep full by day, 07:00 at night, the night when the nap reaches 22:00', () => {
  const awake = fresh(at(0, 14));
  assert.equal(wakesIn(awake, at(0, 14), opts), null);
  const nap = (h, sleep) => toBed(withNeeds(fresh(at(0, h)), { sleep }), at(0, h));
  assert.equal(wakesIn(nap(14, 50), at(0, 14), opts), 4 * HOUR);
  assert.equal(wakesIn(nap(14, 100), at(0, 14), opts), 0);
  assert.equal(wakesIn(nap(14, 10), at(0, 14), opts), Math.round(7.2 * HOUR), 'full at 21:12, before the night');
  assert.equal(wakesIn(nap(17, 10), at(0, 17), opts), 14 * HOUR, 'a nap that is still going at 22:00 sleeps the night: 07:00');
  const night = { ...fresh(at(0, 23)), asleep: true, sleepSince: at(0, 23) };
  assert.equal(wakesIn(night, at(0, 23), opts), 8 * HOUR);
  assert.equal(wakesIn({ ...night, needs: { ...night.needs, sleep: 100 } }, at(0, 23), opts), 8 * HOUR, 'full sleep does not wake her at night');
  const s3 = { ...night, asleep: true };
  assert.equal(wakesIn(s3, at(1, 3), opts), 4 * HOUR);
  assert.equal(wakesIn({ ...night, asleep: false }, at(0, 3), opts), null);
});

test('wakesIn matches a minute-by-minute advance (naps by day, across 22:00, and at night)', () => {
  for (const [h, sleep] of [[10, 30], [14, 50], [14, 10], [16, 20], [17, 10], [20, 60]]) {
    const start = at(0, h);
    const s0 = toBed(withNeeds(fresh(start), { sleep }), start);
    const expected = wakesIn(s0, start, opts);
    let s = s0;
    let woke = null;
    for (let i = 1; i <= 20 * 60 && woke === null; i++) { s = advance(s, start + i * MIN, opts).state; if (!s.asleep) woke = i * MIN; }
    assert.ok(woke !== null, `${h}:00 sleep ${sleep}: she never woke`);
    assert.ok(Math.abs(woke - expected) <= 2 * MIN, `${h}:00 sleep ${sleep}: wakesIn ${expected / MIN} min, brute force ${woke / MIN} min`);
  }
});

test('a nap through the real main loop (a 1 s tick) equals one big advance, and ends alone with sleepSince cleared', () => {
  const start = at(0, 14);
  const s0 = toBed(withNeeds(fresh(start), { sleep: 30 }), start);
  assert.equal(s0.sleepSince, start);
  const big = advance(s0, start + 3 * HOUR, opts).state;
  let tick = s0;
  for (let i = 1; i <= 3 * 3600; i++) tick = advance(tick, start + i * 1000, opts).state;
  for (const n of NEEDS) near(tick.needs[n], big.needs[n], n);
  near(tick.needs.sleep, 30 + 3 * SLEEP_REFILL_PER_HOUR, 'sleep rises 12.5 per hour in real time');
  near(tick.needs.food, 100 - 3 * DECAY_PER_HOUR.food * ASLEEP_DECAY_FACTOR, 'the rest decays at 25%');
  assert.deepEqual([tick.asleep, tick.sleepSince], [true, start]);
  const later = advance(tick, start + 6 * HOUR, opts).state; // full at 19:36: she wakes at the next 15 min step of a big catch-up
  assert.deepEqual([later.asleep, later.sleepSince], [false, null]);
  assert.ok(later.needs.sleep >= 98, `${later.needs.sleep}`);
  let wake1s = advance(toBed(withNeeds(fresh(start), { sleep: 99.99 }), start), start, opts).state;
  for (let i = 1; i <= 5 && wake1s.asleep; i++) wake1s = advance(wake1s, start + i * 1000, opts).state;
  assert.deepEqual([wake1s.asleep, wake1s.sleepSince], [false, null], 'with the 1 s tick she wakes within a second or two of being full');
});

test('a nap survives a page close: saved asleep, the return keeps refilling and the summary counts the sleep', () => {
  const start = at(0, 14);
  const st = memoryStorage();
  const api = createSave(st);
  api.save(toBed(withNeeds(fresh(start), { sleep: 30 }), start));
  const back = advance(api.load(start + 2 * HOUR), start + 2 * HOUR, opts);
  assert.equal(back.state.asleep, true);
  near(back.state.needs.sleep, 55);
  assert.equal(back.summary.sleptMs, 2 * HOUR);
  assert.equal(back.summary.wasAsleepAtReturn, true);
});

// ---- view: scrubbing the sponge ----
test('scrubStep: 1.5 s of continuous scrubbing over the pet fires one wash, like petStep fires one pet', () => {
  assert.equal(SCRUB_HOLD_S, 1.5);
  let acc = { t: 0, done: false };
  let fired = 0;
  for (let i = 0; i < 100; i++) { const r = scrubStep(acc, { down: true, over: true }, 0.05); acc = r.acc; if (r.fire) fired += 1; }
  assert.equal(fired, 1, 'a long scrub gives a single wash');
  const early = scrubStep({ t: 0, done: false }, { down: true, over: true }, 1.4);
  assert.equal(early.fire, false);
  assert.ok(Math.abs(early.progress - 1.4 / 1.5) < 1e-9);
  assert.equal(scrubStep(early.acc, { down: true, over: true }, 0.1).fire, true);
  assert.equal(petStep({ t: 0, done: false }, { down: true, over: true }, 1.0).fire, true, 'the 0.9 s pet drag is untouched');
});

test('scrubStep: leaving her or letting go starts over; a new scrub can fire again; bad dt never fires', () => {
  const half = scrubStep({ t: 0, done: false }, { down: true, over: true }, 1.2);
  assert.deepEqual(scrubStep(half.acc, { down: true, over: false }, 0.05).acc, { t: 0, done: false });
  assert.deepEqual(scrubStep(half.acc, { down: false, over: true }, 0.05).acc, { t: 0, done: false });
  assert.equal(scrubStep(scrubStep(half.acc, { down: true, over: false }, 0.05).acc, { down: true, over: true }, 1.2).fire, false, 'the 1.2 s before leaving do not count');
  let a = { t: 0, done: false };
  let fired = 0;
  for (let drag = 0; drag < 3; drag++) {
    for (let i = 0; i < 40; i++) { const s = scrubStep(a, { down: true, over: true }, 0.05); a = s.acc; if (s.fire) fired += 1; }
    a = scrubStep(a, { down: false, over: false }, 0.05).acc;
  }
  assert.equal(fired, 3);
  assert.equal(scrubStep({ t: 0, done: false }, { down: true, over: true }, NaN).fire, false);
  assert.equal(scrubStep(undefined, { down: true, over: true }, 0.1).acc.t, 0.1);
});

test('pressStep: three key presses in a row (each within 1.2 s of the last) fire one wash; a pause starts over', () => {
  assert.equal(SCRUB_PRESSES, 3);
  let acc = { n: 0, last: -Infinity, done: false };
  const fires = [];
  for (const t of [0, 0.5, 1.0]) { const r = pressStep(acc, t); acc = r.acc; fires.push(r.fire); }
  assert.deepEqual(fires, [false, false, true]);
  assert.equal(pressStep(acc, 1.1).fire, false, 'a fourth press right after does not fire again');
  assert.equal(pressStep(acc, 1.1).acc.n, 1, 'it starts a new count');
  const slow = [0, 2, 4].map((t) => { const r = pressStep(acc, t); acc = r.acc; return r.fire; });
  assert.deepEqual(slow, [false, false, false], 'presses 2 s apart never add up');
  const first = pressStep(undefined, 5);
  assert.deepEqual([first.fire, first.acc.n, first.progress], [false, 1, 1 / 3]);
  assert.equal(pressStep(first.acc, NaN).fire, false);
});

test('bubbles: a bounded list that rises and expires, none without a rate, three still bubbles for reduced motion', () => {
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const area = { x: 300, y: 200, w: 200, h: 250 };
  let st = { list: [], carry: 0 };
  let maxLen = 0;
  for (let i = 0; i < 400; i++) { st = stepBubbles(st, 1 / 60, { rate: 400, area, rand }); maxLen = Math.max(maxLen, st.list.length); }
  assert.ok(maxLen <= BUBBLE_MAX && maxLen >= 10, `${maxLen} bubbles`);
  for (const b of st.list) assert.ok(b.x >= area.x - 30 && b.x <= area.x + area.w + 30 && b.r > 0 && b.age < b.life);
  const y0 = st.list.map((b) => b.y);
  const later = stepBubbles(st, 0.1, { rate: 0, area, rand });
  later.list.forEach((b) => { const i = st.list.findIndex((o) => o.id === b.id); assert.ok(b.y < y0[i], 'rises'); });
  let calm = later;
  for (let i = 0; i < 400; i++) calm = stepBubbles(calm, 0.1, { rate: 0, area, rand });
  assert.equal(calm.list.length, 0, 'everything expires once the scrubbing stops');
  const frozen = deepFreeze({ list: [], carry: 0 });
  assert.doesNotThrow(() => stepBubbles(frozen, 0.1, { rate: 10, area, rand }));
  assert.deepEqual(stepBubbles(frozen, NaN, { rate: 10, area, rand }).list, []);
  const still = staticBubbles(area);
  assert.equal(still.length, 3);
  for (const b of still) assert.ok(b.x >= area.x && b.x <= area.x + area.w && b.y >= area.y && b.y <= area.y + area.h && b.r > 0);
  assert.deepEqual(staticBubbles(area), still, 'deterministic');
});

// ---- view: the nap line, the dark room, the bar ----
test('sleepLine: "Durmiendo: despierta en ~N h" from the rules (minutes under an hour), nothing for bad input', () => {
  assert.equal(sleepLine(4 * HOUR, S), 'Durmiendo: despierta en ~4 h');
  assert.equal(sleepLine(8.4 * HOUR, S), 'Durmiendo: despierta en ~8 h');
  assert.equal(sleepLine(8.6 * HOUR, S), 'Durmiendo: despierta en ~9 h');
  assert.equal(sleepLine(20 * MIN, S), 'Durmiendo: despierta en ~20 min');
  assert.equal(sleepLine(3 * MIN, S), 'Durmiendo: despierta en ~5 min');
  assert.equal(sleepLine(0, S), 'Durmiendo: despierta en ~1 min');
  assert.equal(sleepLine(58 * MIN, S), 'Durmiendo: despierta en ~1 h');
  assert.equal(sleepLine(4 * HOUR, SEN), 'Sleeping: wakes up in ~4 h');
  for (const bad of [NaN, null, undefined, -5, Infinity]) assert.equal(sleepLine(bad, S), null);
});

test('roomDark: the night tint, plus a sleeping pet dims the Dormitorio (and only it), never above the night', () => {
  assert.equal(SLEEP_DARK, 0.3);
  assert.equal(roomDark('sala', 12, true), 0);
  assert.equal(roomDark('dormitorio', 12, false), 0);
  assert.equal(roomDark('dormitorio', 12, true), 0.3);
  assert.equal(roomDark('dormitorio', 2, true), NIGHT_DARK);
  assert.equal(roomDark('bano', 2, false), NIGHT_DARK);
  assert.equal(roomDark('dormitorio', 12, true, true), 0.3, 'a still tint under reduced motion');
  for (let h = 0; h < 24; h += 0.25) for (const room of ROOMS) assert.ok(roomDark(room, h, true) <= NIGHT_DARK + 1e-12);
});

test('roomTier: each room shows the worst tier of the needs that live there (Sala play and love)', () => {
  const needs = (o) => ({ food: 100, play: 100, sleep: 100, clean: 100, love: 100, ...o });
  assert.equal(roomTier('sala', needs({ love: 20 })), 'warn');
  assert.equal(roomTier('sala', needs({ play: 50, love: 20 })), 'warn', 'the worst of the two');
  assert.equal(roomTier('sala', needs({ love: 45 })), 'pronto');
  assert.equal(roomTier('cocina', needs({ love: 20, food: 90 })), 'ok');
  assert.equal(roomTier('bano', needs({ clean: 25 })), 'warn');
  assert.equal(roomTier('bano', needs({ clean: 50 })), 'pronto');
  assert.equal(roomTier('dormitorio', needs({ sleep: 25 })), 'warn');
  assert.equal(roomTier('dormitorio', needs({ clean: 25, sleep: 90 })), 'ok');
});

test('layout: the five-room bar: buttons >= ts (as wide as the row allows when five of ts cannot fit), labels only when they fit, clear of the page buttons, hearts, panel, status and toast', () => {
  let labelled = 0;
  let icons = 0;
  for (const s of SWEEP) {
    const l = layout(s);
    assert.deepEqual(l.rooms.map((r) => r.id), ['room:sala', 'room:cocina', 'room:bano', 'room:dormitorio', 'room:jardin'], tag(s));
    assert.deepEqual(l.rooms.map((r) => r.room), ROOMS);
    const narrowest = Math.min(s.ts, Math.floor((s.right - 20 - 4 * 4) / 5)); // five of ts (>= 118) do not fit beside the widest page buttons
    l.rooms.forEach((r, i) => {
      assert.ok(r.w >= narrowest - 1e-9 && r.h >= s.ts - 1e-9, `${r.id} ${r.w}x${r.h} at ${tag(s)}`);
      assert.ok(inside(r, s.bottom), `${r.id} outside at ${tag(s)}`);
      assert.ok(r.x + r.w <= s.right + 1e-9, `${r.id} passes the page buttons at ${tag(s)}`);
      assert.ok(r.x >= 20 - 1e-9, tag(s));
      if (i) assert.ok(r.x >= l.rooms[i - 1].x + l.rooms[i - 1].w + 4 - 1e-9, `${r.id} touches its neighbour at ${tag(s)}`);
      for (const other of [l.hearts, l.panel, l.hint, l.status, l.stage, l.toast, l.reset, l.object, l.pet.rect]) assert.ok(!overlap(r, other), `${r.id} overlaps something at ${tag(s)}`);
    });
    assert.equal(typeof l.labels, 'boolean');
    if (l.labels) { labelled += 1; for (const r of l.rooms) assert.ok(r.w >= ROOM_LABEL_W - 1e-9, `a label needs ${ROOM_LABEL_W} wide at ${tag(s)}`); } else { icons += 1; for (const r of l.rooms) assert.ok(Math.abs(r.w - narrowest) < 1e-9, `icon-only buttons are square at ${tag(s)}`); }
    assert.ok(!overlap(l.hearts, l.stage) && !overlap(l.hearts, l.panel) && !overlap(l.hearts, l.hint) && !overlap(l.hearts, l.toast), tag(s));
    assert.ok(l.hearts.x + l.hearts.w <= s.right + 1e-9 && l.hearts.x >= 0 && inside(l.hearts, s.bottom), `hearts ${tag(s)}`);
    assert.ok(l.panel.y + l.panel.h <= l.reset.y + 1e-9 + 8, `the panel reaches the reset row at ${tag(s)}`);
    assert.ok(l.hint.y + l.hint.h <= l.reset.y + 1e-9, `the hint reaches the reset row at ${tag(s)}`);
  }
  assert.ok(labelled > 0 && icons > 0, `both modes are used by the sweep (${labelled} labelled, ${icons} icon-only)`);
  assert.equal(layout({ ts: 44, right: 960, bottom: 0, room: 'sala' }).labels, true, 'a wide screen shows the names');
  assert.equal(layout({ ts: 44, right: 580, bottom: 0, room: 'sala' }).labels, false, 'a narrow one shows icons only');
});

test('layout: each room has its object: sponge (Baño) and lamp (Dormitorio) at least ts, on the right like the ball', () => {
  assert.deepEqual(ROOM_OBJECT, { sala: 'ball', cocina: 'bowl', bano: 'sponge', dormitorio: 'lamp', jardin: 'can' });
  for (const s of SWEEP.filter((x) => x.room === 'bano' || x.room === 'dormitorio')) {
    const l = layout(s);
    assert.equal(l.object.id, ROOM_OBJECT[s.room]);
    assert.ok(l.object.w >= s.ts - 1e-9 && l.object.h >= s.ts - 1e-9);
    assert.ok(l.object.x > l.pet.home, `the ${l.object.id} is on the right of the pet at ${tag(s)}`);
    assert.ok(!overlap(l.object, l.pet.rect) && !overlap(l.object, l.status) && !overlap(l.object, l.toast), tag(s));
  }
});

test('hitTarget: the sponge and the lamp are controls; the pet answers in the Baño and the Dormitorio too', () => {
  for (const room of ['bano', 'dormitorio']) {
    const l = layout({ ts: 44, right: 940, bottom: 0, room });
    for (const c of controlsOf(l)) assert.equal(hitTarget(l, { x: c.x + c.w / 2, y: c.y + c.h / 2 }), c.id);
    assert.equal(hitTarget(l, { x: l.pet.home, y: l.pet.rect.y + l.pet.rect.h / 2 }), 'pet');
  }
});

// ---- view: the adoption cancel ----
test('pickScreen: without a pet the screen is the old one; with a pet a Volver button >= ts sits clear of the cards, the hint and the bottom reserve', () => {
  for (const ts of [44, 60, 118]) for (const right of [960, 840, 580]) for (const bottom of [0, 20, 28]) {
    const tagp = `ts ${ts} right ${right} bottom ${bottom}`;
    const first = pickScreen({ ts, right, bottom, cancel: false });
    assert.equal(first.cancel, null, 'the first visit has no cancel');
    assert.deepEqual(first.cards, selectLayout(first.cards[0].h), 'the first visit has the same cards (shorter only when the bottom row needs the room)');
    assert.deepEqual(first.cards.map((c) => c.h), pickScreen({ ts, right, bottom, cancel: true }).cards.map((c) => c.h), 'Volver does not move the cards');
    const p = pickScreen({ ts, right, bottom, cancel: true });
    assert.equal(p.cancel.id, 'cancel');
    assert.ok(p.cancel.w >= ts - 1e-9 && p.cancel.h >= ts - 1e-9, `cancel ${p.cancel.w}x${p.cancel.h} at ${tagp}`);
    assert.ok(inside(p.cancel, bottom) && p.cancel.x + p.cancel.w <= right + 1e-9, `cancel outside at ${tagp}`);
    assert.equal(p.cards.length, 5);
    for (const c of p.cards) {
      assert.ok(inside(c, bottom), `${c.id} outside at ${tagp}`);
      assert.ok(!overlap(c, p.cancel), `${c.id} overlaps Volver at ${tagp}`);
      assert.ok(c.h >= 150, `cards stay usable (${c.h}) at ${tagp}`);
    }
    for (const x of [p, first]) { assert.ok(inside(x.hint, bottom) && x.hint.w > 100, `hint at ${tagp}`); for (const c of x.cards) assert.ok(!overlap(c, x.hint), tagp); }
    assert.ok(!overlap(p.hint, p.cancel), `the hint overlaps Volver at ${tagp}`);
    assert.equal(hitPick(p, { x: p.cancel.x + p.cancel.w / 2, y: p.cancel.y + p.cancel.h / 2 }), 'cancel');
    for (const c of p.cards) assert.equal(hitPick(p, { x: c.cx, y: c.y + 20 }), c.id);
    assert.equal(hitPick(first, { x: 30, y: first.hint.y + 5 }), null, 'no cancel on the first visit');
    assert.equal(hitPick(p, { x: NaN, y: 3 }), null);
    assert.equal(hitPick(p, null), null);
  }
  assert.deepEqual(pickScreen({ ts: 44, right: 960, bottom: 0, cancel: false }).cards, selectLayout(), 'at the usual size the first visit is exactly the old pick screen');
  assert.doesNotThrow(() => pickScreen({ ts: NaN, right: NaN, bottom: NaN, cancel: true }));
  assert.doesNotThrow(() => pickScreen());
});

// ---- rig: the wash pose ----
test('rig: the wash pose shakes the head and shimmers with drops; no other pose does; reduced motion keeps still drops', () => {
  const w = Array.from({ length: 21 }, (_, i) => poseTransform('wash', i * 0.05));
  assert.ok(Math.max(...w.map((x) => x.rot)) > 0.05 && Math.min(...w.map((x) => x.rot)) < -0.05, 'a head shake both ways');
  for (const x of w) assert.equal(x.drops, true);
  for (const pose of POSES.filter((p) => p !== 'wash')) assert.equal(poseTransform(pose, 0.5).drops, false, pose);
  const still = [0, 1.3, 7].map((t) => poseTransform('wash', t, { reduced: true }));
  for (const x of still) { assert.deepEqual(x, still[0]); assert.equal(x.drops, true); }
  const stats = newStats();
  const { makeCanvas } = fakeCanvasMaker(stats);
  const rig = createRig({ makeCanvas });
  const ctx = fakeCtx(stats);
  rig.drawPet(ctx, { dog: 'lula', look: {}, pose: 'idle', t: 1, stage: 'adulta' }, 300, 400, 90); // bakes the sprite
  stats.calls.length = 0;
  rig.drawPet(ctx, { dog: 'lula', look: {}, pose: 'idle', t: 1, stage: 'adulta' }, 300, 400, 90);
  const arcs = () => stats.calls.filter((c) => c[0] === 'arc' || c[0] === 'ellipse').length;
  assert.equal(arcs(), 0, 'a steady idle frame is one blit');
  stats.calls.length = 0;
  rig.drawPet(ctx, { dog: 'lula', look: {}, pose: 'wash', t: 1, stage: 'adulta' }, 300, 400, 90);
  assert.ok(arcs() >= 4, 'the water drops are drawn by the rig');
  const g = stats.gradients;
  for (let i = 0; i < 60; i++) rig.drawPet(ctx, { dog: 'lula', look: {}, pose: 'wash', t: i / 30, stage: 'adulta' }, 300, 400, 90);
  assert.equal(stats.gradients, g, 'no gradient per frame');
});

// ---- strings: gendered Spanish ----
test('genderOf: Milo and Chapó are male dogs, Barbie, Lula and Michi (and anything else) are female', () => {
  for (const dog of ['milo', 'chapo']) assert.equal(petStrings.genderOf(dog), 'm', dog);
  for (const dog of ['barbie', 'lula', 'michi', 'rufo', undefined, null, 5]) assert.equal(petStrings.genderOf(dog), 'f', String(dog));
});

test('strings: every gendered Spanish phrase has both forms, the words of the spec are right, and English stays neutral', () => {
  const es = petStrings.es.game;
  const gendered = leavesOf(es).filter(([, v]) => petStrings.isGendered(v));
  assert.ok(gendered.length >= 12, `${gendered.length} gendered phrases`);
  for (const [k, v] of gendered) { assert.ok(v.f.trim() && v.m.trim(), k); assert.deepEqual(Object.keys(v).sort(), ['f', 'm'], k); }
  const pairs = {
    'stages.cachorra': ['cachorra', 'cachorro'], 'stages.joven': ['joven', 'joven'], 'stages.adulta': ['adulta', 'adulto'],
    'moods.feliz': ['feliz', 'feliz'], 'moods.contenta': ['contenta', 'contento'], 'moods.tristona': ['tristona', 'tristón'], 'moods.dormida': ['dormida', 'dormido'],
    woke: ['Se despertó gruñona', 'Se despertó gruñón'], contented: ['está contenta', 'está contento'],
    'refuse.full.wash': ['Ya está limpia', 'Ya está limpio'],
    kitten: ['gatita', 'gatito'],
  };
  for (const [path, [f, m]] of Object.entries(pairs)) {
    const v = path.split('.').reduce((o, k) => o[k], es);
    assert.deepEqual([v.f, v.m], [f, m], path);
  }
  assert.deepEqual([es.reset, petStrings.en.game.reset], ['Adoptar otra mascota', 'Adopt another pet']);
  assert.match(es.wakeWarn.f, /despertarla.*gruñona/);
  assert.match(es.wakeWarn.m, /despertarlo.*gruñón/);
  // no feminine leftover in the male forms, no masculine ending in the female ones
  const textOf = (g) => leavesOf(petStrings.localize(es, g)).map(([, v]) => v).join('\n');
  const FEM = /gruñona|dormida|cachorra|adulta|tristona|contenta|limpia|despertarla|acostarla|acariciala|\bella\b|perrita/i;
  const maleText = textOf('m');
  assert.doesNotMatch(maleText, FEM, maleText.match(FEM)?.[0]);
  const femaleText = textOf('f');
  assert.doesNotMatch(femaleText, /gruñón|dormido|cachorro|adulto|tristón|contento|limpio|despertarlo|acostarlo|\bél\b/i);
  // English: plain strings (never a { f, m }), and no gendered pronoun for the pup
  assert.equal(leavesOf(petStrings.en).filter(([, v]) => petStrings.isGendered(v)).length, 0);
  for (const [k, v] of leavesOf(petStrings.en)) assert.doesNotMatch(v, /\b(she|her|hers|he|him|his)\b/i, `en ${k}: ${v}`);
  // the page text names the pet as a "mascota" (it is shown before a dog is chosen)
  for (const key of ['howTo', 'controls', 'controlsTouch']) assert.doesNotMatch(petStrings.es[key], /perrita|tristona|cachorra|dormida/i, key);
});

test('the first stage of a cat is a kitten; dogs stay puppies', () => {
  const word = (lang, dog, species) => petStrings.forSpecies(deepFreeze(petStrings.localize(petStrings[lang].game, petStrings.genderOf(dog))), species).stages.cachorra;
  assert.deepEqual([word('es', 'michi', 'cat'), word('en', 'michi', 'cat')], ['gatita', 'kitten']);
  assert.equal(petStrings.forSpecies(petStrings.localize(petStrings.es.game, 'm'), 'cat').stages.cachorra, 'gatito');
  assert.deepEqual([word('es', 'lula', 'dog'), word('es', 'milo', 'dog'), word('en', 'lula', 'dog')], ['cachorra', 'cachorro', 'puppy']);
  assert.equal(DEFAULT_NAMES.michi, 'Michi');
  assert.equal(DEFAULT_NAMES.chapo, 'Chapó');
  const main = readFileSync(new URL('../src/game/pet-home/main.js', import.meta.url), 'utf8');
  assert.match(main, /forSpecies\(localize\(rawStrings, genderOf\(state\.dog\)\), characters\.get\(state\.dog\)\.species\)/);
});

test('localize: picks one form, leaves plain text alone, never mutates its input and handles bad genders', () => {
  const src = deepFreeze({ a: { f: 'ella', m: 'él' }, b: 'igual', c: { d: { f: 'F', m: 'M' }, e: ['x', { f: 'f', m: 'm' }] } });
  assert.deepEqual(petStrings.localize(src, 'm'), { a: 'él', b: 'igual', c: { d: 'M', e: ['x', 'm'] } });
  assert.deepEqual(petStrings.localize(src, 'f'), { a: 'ella', b: 'igual', c: { d: 'F', e: ['x', 'f'] } });
  assert.equal(petStrings.localize(src, 'zzz').a, 'ella', 'an unknown gender is the female form');
  assert.equal(petStrings.localize(null, 'f'), null);
  assert.equal(petStrings.localize('x', 'm'), 'x');
  const milo = petStrings.localize(petStrings.es.game, petStrings.genderOf('milo'));
  assert.equal(fill(milo.status, { name: 'Milo', stage: milo.stages.cachorra, mood: milo.moods.dormida }), 'Milo · cachorro · dormido');
  const lula = petStrings.localize(petStrings.es.game, petStrings.genderOf('lula'));
  assert.equal(fill(lula.status, { name: 'Lula', stage: lula.stages.adulta, mood: lula.moods.contenta }), 'Lula · adulta · contenta');
  assert.equal(offlineSummary({ awayMs: 10 * HOUR, appliedMs: 10 * HOUR, droppedMs: 0, sleptMs: 0, lowest: 'food', after: { food: 80, play: 80, sleep: 80, clean: 80, love: 80 } }, milo), 'Mientras no estabas: está contento');
});

test('strings: the new refusals and lines are the ones of the spec', () => {
  assert.equal(refuseText(S, 'wash', 'full'), 'Ya está limpia');
  assert.equal(refuseText(SM, 'wash', 'full'), 'Ya está limpio');
  assert.equal(refuseText(S, 'nap', 'full'), 'No tiene sueño');
  assert.equal(refuseText(SEN, 'nap', 'full'), 'Not sleepy');
  assert.equal(refuseText(S, 'nap', 'asleep'), 'Está durmiendo');
  assert.equal(petStrings.es.game.rooms.bano, 'Baño');
  assert.equal(petStrings.es.game.rooms.dormitorio, 'Dormitorio');
  assert.equal(S.back, 'Volver');
  assert.equal(SEN.back, 'Back');
  for (const g of [S, SM, SEN]) for (const key of ['hintBano', 'hintBanoTouch', 'hintDormitorio', 'hintDormitorioTouch', 'napStart', 'napWake', 'spongeTip', 'sleeping', 'sleepingMin']) assert.ok(typeof g[key] === 'string' && g[key], key);
});

// =====================================================================================================================
// Game-loop pass 1: the pet is ALIVE. behavior.js (pure state machine), view.js floorRect / spots / hit box at her position, rig
// poses walk, beg and rest, facing and gaze.
// =====================================================================================================================
import {
  createBehavior, stepBehavior, callTo, placeAt, enterRoom, lookAt, poseHint, isSettled, STATES, SEEK, WALK_SPEED, TROT_SPEED,
  MAX_STEP_DT, ARRIVE_R, SEEK_BELOW, HOLD_S, HOP_S, MIN_WANDER,
} from '../src/game/pet-home/behavior.js';
import { floorRect, floorSpots, toFloor, fromFloor, petRect } from '../src/game/pet-home/view.js';

const rngOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const FULL = { food: 100, play: 100, sleep: 100, clean: 100, love: 100 };
const DT = 1 / 60;
// A behaviour context for a room at the usual layout (ts 44, right 940): the real floor rectangle and the real spots.
const roomCtx = (room, over = {}) => {
  const l = layout({ ts: 44, right: 940, bottom: 0, room });
  return { room, needs: { ...FULL }, asleep: false, busy: false, pointer: null, reduced: false, objects: floorSpots(l), floor: floorRect(l), ...over };
};
const isoD = (a, b, ctx) => Math.hypot(a.x - b.x, (a.y - b.y) * (ctx.floor.h / ctx.floor.w));
// Runs `steps` steps of `dt`; `ctxAt(i, b)` may return a changed context; `each(b, prev, i)` observes every step.
function simulate(b0, steps, ctxAt, random, each, dt = DT) {
  let b = b0;
  for (let i = 0; i < steps; i += 1) {
    const prev = b;
    b = stepBehavior(b, dt, typeof ctxAt === 'function' ? ctxAt(i, b) : ctxAt, random);
    if (each) each(b, prev, i);
  }
  return b;
}
const MOVING = new Set(['wander', 'seek', 'follow', 'greet', 'sleepSpot']);

// ---- view.js: the floor ----
test('floorRect: the paws walk inside the stage, clear of the bar, panel, hint, status, bottom row and the room object, at every size', () => {
  for (const s of SWEEP) {
    const l = layout(s);
    const f = floorRect(l);
    for (const k of ['x', 'y', 'w', 'h']) assert.ok(Number.isFinite(f[k]), `${k} at ${tag(s)}`);
    assert.ok(f.w >= 0.4 * l.pet.r && f.h >= 0, `a floor to walk on: ${f.w}x${f.h} (r ${l.pet.r}) at ${tag(s)}`);
    assert.ok(inside(f, s.bottom), `the floor leaves the canvas at ${tag(s)}`);
    assert.ok(Math.abs(f.y + f.h - l.pet.feetY) < 1e-9, 'the front line is where she always stood');
    for (const other of [...l.rooms, l.hearts, l.panel, l.hint, l.status, l.reset, l.toast, l.object]) assert.ok(!overlap(f, other), `the floor overlaps ${other.id ?? 'a panel'} at ${tag(s)}`);
    // the whole body at the four corners: on the stage, under the status plate, clear of everything the player touches
    for (const nx of [0, 1]) for (const ny of [0, 1]) {
      const p = fromFloor(f, { x: nx, y: ny });
      const body = petRect(l, p.x, p.y);
      assert.ok(body.x >= l.stage.x - 1e-9 && body.x + body.w <= l.stage.x + l.stage.w + 1e-9, `the body leaves the stage at ${tag(s)} corner ${nx},${ny}`);
      for (const other of [...l.rooms, l.hearts, l.panel, l.hint, l.status, l.reset, l.toast, l.object]) assert.ok(!overlap(body, other), `the body overlaps ${other.id ?? 'a panel'} at ${tag(s)} corner ${nx},${ny}`);
    }
  }
});

test('floorSpots: home is the middle of the front line, the bowl, the ball and the lamp are on the near edge, the tub is home; toFloor and fromFloor round trip', () => {
  for (const room of ROOMS) {
    const l = layout({ ts: 44, right: 940, bottom: 0, room });
    const f = floorRect(l);
    const sp = floorSpots(l);
    assert.ok(Math.abs(sp.home.x - 0.5) < 1e-9 && Math.abs(sp.home.y - 1) < 1e-9, room);
    const object = { sala: 'ball', cocina: 'bowl', bano: 'sponge', dormitorio: 'lamp', jardin: 'can' }[room];
    for (const k of ['bowl', 'ball', 'sponge', 'lamp', 'can']) assert.equal(sp[k] !== null, k === object, `${k} in ${room}`);
    if (room === 'bano') assert.deepEqual(sp.sponge, sp.home, 'in the Baño she waits in the tub');
    else { const near = sp[object]; assert.ok(Math.abs(near.x - (room === 'cocina' ? 0 : 1)) < 1e-9 && Math.abs(near.y - 1) < 1e-9, `${object} spot ${JSON.stringify(near)}`); }
    const p = { x: f.x + 0.3 * f.w, y: f.y + 0.6 * f.h };
    const back = fromFloor(f, toFloor(f, p));
    assert.ok(Math.abs(back.x - p.x) < 1e-9 && Math.abs(back.y - p.y) < 1e-9);
  }
  assert.deepEqual(toFloor({ x: 5, y: 5, w: 0, h: 0 }, { x: 9, y: 9 }), { x: 0.5, y: 1 }, 'a flat floor still answers');
});

test('hitTarget: the pet is hit where she IS now (x and y), controls still win, and her old spot answers null', () => {
  const l = layout({ ts: 44, right: 940, bottom: 0, room: 'sala' });
  const f = floorRect(l);
  const spot = fromFloor(f, { x: 0.15, y: 0 }); // far left and at the back of the floor
  const rect = petRect(l, spot.x, spot.y);
  assert.ok(rect.y < l.pet.rect.y - 10, 'the back of the floor is higher');
  assert.equal(hitTarget(l, { x: spot.x, y: rect.y + rect.h / 2 }, spot.x, spot.y), 'pet');
  assert.equal(hitTarget(l, { x: spot.x, y: rect.y + 5 }, spot.x, spot.y), 'pet');
  assert.equal(hitTarget(l, { x: spot.x, y: rect.y + 5 }), null, 'without her position the old home box answers: her head is above it');
  assert.equal(hitTarget(l, { x: l.pet.home, y: l.pet.feetY }, spot.x, spot.y), null, 'her old standing place is empty');
  assert.equal(hitTarget(l, { x: spot.x, y: rect.y - 3 }, spot.x, spot.y), null, 'above the head');
  assert.equal(hitTarget(l, { x: spot.x, y: spot.y + 0.4 * l.pet.r }, spot.x, spot.y), null, 'under the paws');
  assert.equal(petRect(l).y, l.pet.rect.y, 'the default is the old box');
  const ball = l.object;
  assert.equal(hitTarget(l, { x: ball.x + ball.w / 2, y: ball.y + ball.h / 2 }, ball.x + ball.w / 2, ball.y + ball.h), 'ball', 'a control wins over the pet');
  assert.equal(hitTarget(l, { x: spot.x, y: rect.y + 5 }, NaN, NaN) === 'pet' || hitTarget(l, { x: spot.x, y: rect.y + 5 }, NaN, NaN) === null, true, 'a NaN position never throws');
});

// ---- behavior.js: the machine ----
test('behavior: the constants of the spec (0.18 walk, 0.3 trot, seek under 60, idle and rest 2-6 s) and the state data', () => {
  assert.deepEqual([WALK_SPEED, TROT_SPEED, SEEK_BELOW, MAX_STEP_DT], [0.18, 0.3, 60, 0.1]);
  assert.deepEqual(HOLD_S, [2, 6]);
  assert.deepEqual(Object.keys(STATES).sort(), ['fetch', 'follow', 'greet', 'idle', 'rest', 'seek', 'sleepSpot', 'wander']);
  assert.deepEqual(SEEK, {
    cocina: [{ need: 'food', object: 'bowl' }], sala: [{ need: 'play', object: 'ball' }], bano: [{ need: 'clean', object: 'sponge' }], dormitorio: [{ need: 'sleep', object: 'lamp' }],
  });
  const b = createBehavior({ x: 0.2, y: 0.5, facing: -1 });
  for (const k of ['state', 'x', 'y', 'tx', 'ty', 'facing', 'timer', 'speed', 'lookX', 'lookY']) assert.ok(k in b, k);
  assert.deepEqual([b.state, b.x, b.y, b.facing], ['idle', 0.2, 0.5, -1]);
  assert.deepEqual(createBehavior({ x: NaN, y: 9, facing: 0 }).y, 1, 'a bad point is clamped');
});

test('behavior: 5000 seeded steps in each room (needs, sleep and busy flicker): she never leaves the floor, never beats the speed cap, never moves busy or asleep, faces her way', () => {
  for (const room of ROOMS) for (const seed of [1, 2, 3]) {
    const random = rngOf(seed * 7919);
    const plan = rngOf(seed * 104729 + 5);
    let asleep = false;
    let busy = false;
    let needs = { ...FULL };
    const ctxAt = (i, b) => {
      if (i % 400 === 0) { asleep = plan() < 0.2; busy = plan() < 0.2; needs = { food: plan() * 100, play: plan() * 100, sleep: plan() * 100, clean: plan() * 100, love: plan() * 100 }; if (plan() < 0.4) needs = { ...FULL }; }
      return roomCtx(room, { asleep, busy, needs, pointer: plan() < 0.5 ? { x: plan() * 3 - 1, y: plan() * 3 - 1, down: plan() < 0.5 } : null });
    };
    const ctx0 = roomCtx(room);
    let b = createBehavior({ x: 0.5, y: 1 });
    for (let i = 0; i < 5000; i += 1) {
      const prev = b;
      const c = ctxAt(i, b);
      b = stepBehavior(b, DT, c, random);
      const tag2 = `${room} seed ${seed} step ${i} ${b.state}`;
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && b.x >= 0 && b.x <= 1 && b.y >= 0 && b.y <= 1, `off the floor: ${tag2} ${b.x},${b.y}`);
      assert.ok(Math.abs(b.lookX) <= 1 && Math.abs(b.lookY) <= 1, `look ${tag2}`);
      const moved = isoD(b, prev, ctx0);
      const cap = (b.state === 'follow' || b.state === 'greet' ? TROT_SPEED : WALK_SPEED) * DT * (1 + 1e-9) + (b.arrived && !prev.arrived ? ARRIVE_R : 0); // the last snap is at most ARRIVE_R
      if (prev.state === b.state) assert.ok(moved <= cap + 1e-12, `too fast (${moved / DT} floor widths/s): ${tag2}`);
      assert.ok(moved <= TROT_SPEED * DT * (1 + 1e-9) + ARRIVE_R + 1e-12 || room === 'bano' || (b.state === 'sleepSpot' && b.arrived) || prev.state === 'sleepSpot', `a step of ${moved}: ${tag2}`);
      if (c.busy && !c.asleep) assert.ok(b.x === prev.x && b.y === prev.y, `moved while busy: ${tag2}`);
      if (isSettled(prev) && c.asleep) assert.ok(b.x === prev.x && b.y === prev.y, `moved asleep: ${tag2}`);
      if (room === 'bano') assert.ok(Math.abs(b.x - 0.5) < 1e-9 && Math.abs(b.y - 1) < 1e-9, `left the tub: ${tag2}`);
      if (b.x - prev.x > 0.0005 && !c.asleep) assert.equal(b.facing, 1, `facing right: ${tag2}`);
      if (prev.x - b.x > 0.0005 && !c.asleep) assert.equal(b.facing, -1, `facing left: ${tag2}`);
    }
  }
});

test('behavior: the same seed and inputs give the same life; another seed another; the input state is never changed', () => {
  const run = (seed) => { const out = []; simulate(createBehavior(), 3000, () => roomCtx('sala'), rngOf(seed), (b) => out.push(`${b.state}:${b.x.toFixed(5)}:${b.y.toFixed(5)}:${b.facing}`)); return out.join('|'); };
  assert.equal(run(11), run(11));
  assert.notEqual(run(11), run(12));
  const frozen = deepFreeze(createBehavior({ x: 0.3 }));
  const c = deepFreeze(roomCtx('cocina', { needs: { ...FULL, food: 10 }, pointer: { x: 0.2, y: 0.4, down: false } }));
  const next = stepBehavior(frozen, DT, c, rngOf(1));
  assert.notEqual(next, frozen);
  assert.equal(frozen.state, 'idle');
  assert.equal(callTo(frozen, { x: 0.9, y: 0.5 }, c).state, 'follow');
  assert.equal(frozen.state, 'idle');
  assert.equal(placeAt(frozen, 0.9, 0.9).x, 0.9);
  assert.equal(frozen.x, 0.3);
  assert.equal(enterRoom(frozen, c).state, 'greet');
  assert.doesNotThrow(() => stepBehavior(null, DT, null, null));
  assert.doesNotThrow(() => stepBehavior({ state: 'nonsense', x: NaN }, NaN, {}, () => NaN));
});

test('behavior: dt is clamped: a hidden tab (a 60 s step) moves her no further than one clamped step, and NaN or negative dt moves nothing', () => {
  const c = roomCtx('sala');
  const wander = { ...createBehavior({ x: 0.1, y: 0.5 }), state: 'wander', tx: 0.9, ty: 0.5, arrived: false };
  const far = stepBehavior(wander, 60, c, rngOf(1));
  assert.ok(isoD(far, wander, c) <= WALK_SPEED * MAX_STEP_DT + 1e-9, `moved ${isoD(far, wander, c)}`);
  assert.ok(far.x < 0.2, 'she did not teleport');
  for (const dt of [NaN, -5, Infinity, undefined, 0]) {
    const same = stepBehavior(wander, dt, c, rngOf(1));
    assert.ok(Math.abs(same.x - wander.x) < 1e-12 && Math.abs(same.y - wander.y) < 1e-12 || dt === Infinity, `dt ${dt}`);
  }
  assert.ok(isoD(stepBehavior(wander, Infinity, c, rngOf(1)), wander, c) <= WALK_SPEED * MAX_STEP_DT + 1e-9, 'an infinite dt is a clamped step too, or none');
});

test('behavior: arrival snaps and stops: after she gets there the position changes by less than 0.001 per step for 60 steps (wander, seek, follow)', () => {
  const stillAfter = (b, c, label) => {
    assert.equal(b.arrived, true, label);
    let p = b;
    for (let i = 0; i < 60; i += 1) {
      const n = stepBehavior(p, DT, c, () => 0.99); // 0.99: the timers never end in this window, no new walk starts
      assert.ok(Math.abs(n.x - p.x) < 0.001 && Math.abs(n.y - p.y) < 0.001, `${label} jitters at step ${i}`);
      p = n;
    }
  };
  // follow
  let c = roomCtx('sala');
  let b = callTo(createBehavior({ x: 0.1, y: 0.4 }), { x: 0.8, y: 0.9 }, c);
  let steps = 0;
  const trail = [];
  while (b.state === 'follow' && steps < 2000) { b = stepBehavior(b, DT, c, rngOf(1)); trail.push(b.x); steps += 1; }
  assert.equal(b.state, 'idle'); stillAfter(b, c, 'follow');
  assert.ok(trail.every((x, i) => i === 0 || x >= trail[i - 1] - 1e-12), 'no oscillation: x only grows on the way to the right');
  // seek
  c = roomCtx('cocina', { needs: { ...FULL, food: 20 } });
  b = simulate(createBehavior({ x: 0.9, y: 0.5 }), 900, c, rngOf(2));
  assert.equal(b.state, 'seek'); stillAfter(b, c, 'seek');
  // wander: the first time a wander ends
  c = roomCtx('sala');
  b = createBehavior({ x: 0.5, y: 1 });
  let seen = false;
  const r = rngOf(3);
  for (let i = 0; i < 5000 && !seen; i += 1) { const prev = b; b = stepBehavior(b, DT, c, r); if (prev.state === 'wander' && b.state !== 'wander') seen = true; }
  assert.ok(seen, 'a wander ended'); stillAfter(b, c, 'wander');
});

test('behavior: wander picks a new point only after 2-6 s of idle or rest, never the same spot twice in a row, and always far enough', () => {
  const c = roomCtx('sala');
  const r = rngOf(42);
  let b = createBehavior();
  let calm = 0;
  let lastTarget = null;
  const gaps = [];
  let starts = 0;
  for (let i = 0; i < 60 * 60 * 5; i += 1) {
    const prev = b;
    b = stepBehavior(b, DT, c, r);
    if (b.state === 'idle' || b.state === 'rest') calm += DT; // standing
    if (b.state === 'wander' && prev.state !== 'wander') {
      starts += 1;
      gaps.push(calm);
      assert.ok(isoD({ x: b.tx, y: b.ty }, prev, c) >= MIN_WANDER - 1e-9, `a wander of ${isoD({ x: b.tx, y: b.ty }, prev, c)}`);
      if (lastTarget) assert.ok(isoD({ x: b.tx, y: b.ty }, lastTarget, c) >= MIN_WANDER / 2 - 1e-9, 'the same spot twice');
      assert.ok(b.tx >= 0 && b.tx <= 1 && b.ty >= 0 && b.ty <= 1);
      lastTarget = { x: b.tx, y: b.ty };
      calm = 0;
    }
  }
  assert.ok(starts > 20, `she wandered ${starts} times in 5 minutes`);
  // each stand lasted one or two holds (idle, then maybe a rest): 2 to 12 s, never under 2 s
  for (const g of gaps.slice(1)) assert.ok(g >= HOLD_S[0] - 2 * DT && g <= 2 * HOLD_S[1] + 4 * DT, `stood ${g} s`);
  // one hold, measured exactly: idle ends between 2 and 6 s
  for (const u of [0, 0.5, 0.999]) {
    let s = createBehavior();
    s = { ...s, state: 'rest', timer: HOLD_S[0] + u * (HOLD_S[1] - HOLD_S[0]) };
    const t0 = s.timer;
    let t = 0;
    while (s.state === 'rest' && t < 10) { s = stepBehavior(s, DT, c, () => 0.9); t += DT; }
    assert.ok(Math.abs(t - t0) < 2 * DT + 1e-9, `rest of ${t0} s lasted ${t}`);
    assert.equal(s.state, 'wander', 'after a rest she walks');
  }
});

test('behavior: a calm pet: in 10 simulated minutes per room she spends at least 50% of the time idle or resting and does not pace', () => {
  for (const room of ROOMS) for (const seed of [5, 6]) {
    const c = roomCtx(room);
    const r = rngOf(seed);
    const time = {};
    let flips = 0;
    let dirNow = 0;
    simulate(createBehavior(), 60 * 600, c, r, (b, prev) => {
      time[b.state] = (time[b.state] ?? 0) + DT;
      const dx = b.x - prev.x;
      if (Math.abs(dx) > 1e-6) { const dir = Math.sign(dx); if (dirNow && dir !== dirNow) flips += 1; dirNow = dir; }
    });
    const calm = ((time.idle ?? 0) + (time.rest ?? 0)) / 600;
    assert.ok(calm >= 0.5, `${room} seed ${seed}: calm ${(calm * 100).toFixed(0)}%`);
    assert.ok(flips / 10 <= 6, `${room} seed ${seed}: ${flips / 10} direction flips a minute`);
  }
});

test('behavior: seek: the lowest need under 60 that lives in the room sends her to that object and she waits there begging; with none she wanders', () => {
  const cases = [
    ['cocina', 'food', 'bowl'], ['sala', 'play', 'ball'], ['bano', 'clean', 'sponge'], ['dormitorio', 'sleep', 'lamp'],
  ];
  for (const [room, need, object] of cases) {
    const c = roomCtx(room, { needs: { ...FULL, [need]: 30 } });
    const spot = c.objects[object];
    for (const start of [{ x: 0.95, y: 0.2 }, { x: 0.02, y: 1 }, { x: 0.5, y: 0.5 }]) {
      let b = createBehavior(start);
      let t = 0;
      while (t < 12 && !(b.state === 'seek' && b.arrived)) { b = stepBehavior(b, DT, c, rngOf(9)); t += DT; }
      assert.equal(b.state, 'seek', `${room} ${need} from ${JSON.stringify(start)}`);
      assert.ok(isoD(b, spot, c) < 1e-9, `${room}: she stands at the ${object}`);
      assert.equal(poseHint(b), 'beg', 'waiting, begging');
      assert.ok(t <= 5.6 + 0.2, `${room}: ${t.toFixed(1)} s from ${JSON.stringify(start)}`);
      const later = simulate(b, 600, c, rngOf(9)); // she keeps waiting there
      assert.ok(later.state === 'seek' && later.x === b.x && later.y === b.y);
      // fed (the need is back over 60): she goes back to normal
      const fed = stepBehavior(later, DT, { ...c, needs: { ...FULL } }, rngOf(9));
      assert.equal(fed.state, 'idle');
    }
  }
  // a need that does not live in the room does not move her: food 5 in the Sala, play 5 in the Cocina, love 5 anywhere
  for (const [room, needs] of [['sala', { food: 5 }], ['cocina', { play: 5, love: 5 }], ['sala', { love: 5 }], ['dormitorio', { food: 5, play: 5, clean: 5, love: 5 }]]) {
    const c = roomCtx(room, { needs: { ...FULL, ...needs } });
    let seeks = 0;
    simulate(createBehavior(), 3000, c, rngOf(4), (b) => { if (b.state === 'seek') seeks += 1; });
    assert.equal(seeks, 0, `${room} ${JSON.stringify(needs)} does not seek`);
  }
  // the lowest wins when several needs are low, and only needs of the room count: Sala play 55 + food 5 -> the ball; the exact edge is 60
  const sala = roomCtx('sala', { needs: { ...FULL, food: 5, play: 55 } });
  assert.equal(simulate(createBehavior({ x: 0.2, y: 1 }), 900, sala, rngOf(1)).state, 'seek');
  const edge = roomCtx('cocina', { needs: { ...FULL, food: 60 } });
  assert.notEqual(stepBehavior(createBehavior(), DT, edge, rngOf(1)).state, 'seek', '60 is not under 60');
  assert.equal(stepBehavior(createBehavior(), DT, { ...edge, needs: { ...FULL, food: 59.9 } }, rngOf(1)).state, 'seek');
  // the walk to the bowl from the far side is under 6 s at the walk speed
  let b = createBehavior({ x: 1, y: 1 });
  const c = roomCtx('cocina', { needs: { ...FULL, food: 20 } });
  let t = 0;
  while (!(b.state === 'seek' && b.arrived) && t < 20) { b = stepBehavior(b, DT, c, rngOf(1)); t += DT; }
  assert.ok(t < 6.2, `the bowl from the far side took ${t.toFixed(2)} s`);
});

test('behavior: follow: a touch on the floor turns her and she trots there (never over 0.3), then she is idle again', () => {
  const c = roomCtx('sala');
  const b0 = createBehavior({ x: 0.5, y: 1, facing: 1 });
  const left = callTo(b0, { x: 0.05, y: 0.4 }, c);
  assert.equal(left.state, 'follow');
  assert.equal(left.facing, -1, 'she turns toward the touch at once');
  assert.deepEqual([left.tx, left.ty], [0.05, 0.4]);
  let b = left;
  let t = 0;
  let top = 0;
  while (b.state === 'follow' && t < 10) { const p = b; b = stepBehavior(b, DT, c, rngOf(3)); top = Math.max(top, isoD(b, p, c) / DT); t += DT; }
  assert.equal(b.state, 'idle');
  assert.ok(top <= TROT_SPEED + 1e-6 && top > WALK_SPEED, `trot ${top}`);
  assert.ok(t < 3.2, `${t} s`);
  assert.deepEqual([b.x, b.y], [0.05, 0.4]);
  assert.equal(poseHint(left), 'walk');
  assert.equal(callTo(b0, { x: 7, y: -3 }, c).tx, 1, 'a touch outside the floor goes to its nearest edge');
  assert.equal(callTo(b0, { x: NaN, y: 1 }, c).state, 'idle', 'a bad touch is ignored');
  assert.equal(callTo(b0, { x: 0.9, y: 1 }, { ...c, asleep: true }).state, 'idle', 'asleep she does not come');
  const bath = roomCtx('bano');
  const turned = callTo(createBehavior({ x: 0.5, y: 1 }), { x: 0.1, y: 1 }, bath);
  assert.deepEqual([turned.state, turned.facing], ['idle', -1], 'in the tub she only turns');
  const calm = callTo(b0, { x: 0.1, y: 1 }, { ...c, reduced: true });
  assert.deepEqual([calm.state, calm.facing], ['idle', -1], 'reduced motion: she only turns');
});

test('behavior: busy (eating, playing, being petted or scrubbed) freezes her and her timers; she picks up where she was', () => {
  const c = roomCtx('sala');
  let b = { ...createBehavior({ x: 0.2, y: 0.6 }), state: 'wander', tx: 0.9, ty: 0.6, arrived: false };
  b = simulate(b, 30, c, rngOf(1));
  const frozen = simulate(b, 600, { ...c, busy: true }, rngOf(1));
  assert.deepEqual([frozen.x, frozen.y, frozen.state, frozen.timer], [b.x, b.y, b.state, b.timer]);
  assert.equal(frozen.speed, 0);
  const idle = { ...createBehavior(), timer: 3 };
  assert.equal(simulate(idle, 600, { ...c, busy: true }, rngOf(1)).timer, 3, 'the hold does not run down busy');
  const after = simulate(frozen, 600, c, rngOf(1));
  assert.ok(after.x > frozen.x, 'she walks on afterwards');
});

test('behavior: asleep: she goes to her sleep spot (the bed or the floor spot), lies there and does not move until she wakes; reduced motion puts her there at once', () => {
  for (const room of ROOMS) {
    const c = roomCtx(room, { asleep: true });
    const home = c.objects.home;
    let b = createBehavior({ x: 0.95, y: 0.2 });
    let t = 0;
    while (!isSettled(b) && t < 12) { b = stepBehavior(b, DT, c, rngOf(5)); t += DT; }
    assert.ok(isSettled(b), room);
    assert.ok(isoD(b, home, c) < 1e-9, `${room}: she lies on the sleep spot`);
    assert.equal(b.state, 'sleepSpot');
    assert.equal(poseHint(b), 'rest');
    const later = simulate(b, 5000, { ...c, pointer: { x: 0.1, y: 0.1, down: true } }, rngOf(5));
    assert.deepEqual([later.x, later.y], [b.x, b.y], 'she never moves asleep');
    assert.equal(later.lookX, 0, 'her head does not follow a finger asleep');
    assert.equal(callTo(later, { x: 0.9, y: 1 }, c).state, 'sleepSpot', 'a touch does not call a sleeping pet');
    const up = stepBehavior(later, DT, { ...c, asleep: false }, rngOf(5));
    assert.equal(up.state, 'idle', 'awake again');
    assert.ok(!isSettled(up));
    const snap = stepBehavior(createBehavior({ x: 0.95, y: 0.2 }), DT, { ...c, reduced: true }, rngOf(5));
    assert.ok(isSettled(snap) && isoD(snap, home, c) < 1e-9, 'reduced: no walk to bed');
  }
  assert.equal(poseHint(stepBehavior(createBehavior({ x: 0.95, y: 0.2 }), DT, roomCtx('sala', { asleep: true }), rngOf(1))), 'walk', 'on the way to bed she walks');
});

test('behavior: the Baño: she stays in the tub spot whatever happens; she still rests and begs for the sponge', () => {
  const home = roomCtx('bano').objects.home;
  for (const needs of [FULL, { ...FULL, clean: 20 }]) {
    const c = roomCtx('bano', { needs });
    const seen = new Set();
    simulate(createBehavior({ x: 0.1, y: 0.3 }), 5000, (i) => ({ ...c, pointer: i % 90 < 45 ? { x: 0.9, y: 0.5, down: false } : null }), rngOf(8), (b) => {
      assert.ok(Math.abs(b.x - home.x) < 1e-9 && Math.abs(b.y - home.y) < 1e-9, `${b.state} left the tub at ${b.x},${b.y}`);
      seen.add(poseHint(b));
    });
    if (needs.clean < 60) assert.deepEqual([...seen], ['beg'], 'dirty: she waits for the sponge'); else { assert.ok(seen.has('idle') && seen.has('rest') && !seen.has('walk'), [...seen].join()); }
  }
});

test('behavior: reduced motion keeps her still: she neither wanders nor trots nor hops, but looks toward the finger by a small head offset', () => {
  const c = roomCtx('sala', { reduced: true });
  const start = createBehavior({ x: 0.3, y: 0.8 });
  let b = enterRoom(start, c);
  assert.equal(b.state, 'idle', 'no greeting hop');
  const states = new Set();
  b = simulate(b, 6000, (i) => ({ ...c, pointer: i % 200 < 100 ? { x: 0.9, y: 0.2, down: i % 50 < 25 } : { x: -0.5, y: 0.5, down: false } }), rngOf(2), (n) => states.add(n.state));
  assert.deepEqual([b.x, b.y], [0.3, 0.8]);
  assert.deepEqual([...states], ['idle']);
  assert.equal(stepBehavior(b, DT, { ...c, pointer: { x: 0.9, y: 0.8 } }, rngOf(1)).lookX, 1, 'she looks right at once');
  assert.equal(stepBehavior(b, DT, { ...c, pointer: { x: -4, y: 0.8 } }, rngOf(1)).lookX, -1);
  assert.equal(stepBehavior(b, DT, c, rngOf(1)).lookX, 0, 'no finger: no gaze wandering either');
  // what she needs still puts her there, once, with a snap, and then she is still
  const hungry = roomCtx('cocina', { reduced: true, needs: { ...FULL, food: 10 } });
  const there = stepBehavior(createBehavior({ x: 0.9, y: 0.8 }), DT, hungry, rngOf(1));
  assert.ok(isoD(there, hungry.objects.bowl, hungry) < 1e-9);
  assert.deepEqual(simulate(there, 3000, hungry, rngOf(1)).x, there.x);
  // reduced switched on in the middle of a walk: she stops where she is
  const mid = simulate({ ...createBehavior({ x: 0.1, y: 1 }), state: 'wander', tx: 0.9, ty: 1, arrived: false }, 20, roomCtx('sala'), rngOf(1));
  const halted = stepBehavior(mid, DT, c, rngOf(1));
  assert.deepEqual([halted.state, halted.x], ['idle', mid.x]);
});

test('behavior: greet: opening a room she trots to the middle (or to what she needs) and hops once; asleep she is on her spot; in the Baño she hops in the tub', () => {
  const c = roomCtx('sala');
  let b = enterRoom(createBehavior({ x: 0.95, y: 1 }), c);
  assert.equal(b.state, 'greet');
  assert.deepEqual([b.tx, b.ty], [0.5, 0.7]);
  const poses = [];
  let t = 0;
  let top = 0;
  while (b.state === 'greet' && t < 10) { const p = b; b = stepBehavior(b, DT, c, rngOf(1)); poses.push(poseHint(b)); top = Math.max(top, isoD(b, p, c) / DT); t += DT; }
  assert.equal(b.state, 'idle');
  assert.ok(poses[0] === 'walk' && poses.includes('beg'), 'she walks in, then hops');
  assert.ok(top <= TROT_SPEED + 1e-6 && top > WALK_SPEED, 'a trot');
  assert.ok(isoD(b, { x: 0.5, y: 0.7 }, c) < 1e-9);
  assert.ok(t <= 0.5 / 0.2 + HOP_S + 0.5, `${t} s`);
  const hungry = roomCtx('cocina', { needs: { ...FULL, food: 20 } });
  assert.deepEqual([enterRoom(createBehavior(), hungry).tx, enterRoom(createBehavior(), hungry).ty], [hungry.objects.bowl.x, hungry.objects.bowl.y], 'hungry she greets at the bowl');
  const night = enterRoom(createBehavior({ x: 0.9, y: 0.3 }), roomCtx('dormitorio', { asleep: true }));
  assert.ok(isSettled(night) && isoD(night, roomCtx('dormitorio').objects.home, c) < 1e-9);
  const bath = roomCtx('bano');
  let tub = enterRoom(createBehavior({ x: 0.9, y: 0.3 }), bath);
  tub = simulate(tub, 10, bath, rngOf(1));
  assert.deepEqual([tub.x, tub.y], [0.5, 1], 'in the tub');
  assert.equal(poseHint(tub), 'beg', 'the hop');
  assert.equal(simulate(tub, 120, bath, rngOf(1)).state, 'idle');
  assert.equal(poseHint(enterRoom(createBehavior(), roomCtx('sala', { reduced: true }))), 'idle');
});

test('lookAt: -1..1 toward the finger with a dead zone around her; no finger or a bad one is 0; the idle gaze stays small and moves her head, not her feet', () => {
  const b = createBehavior({ x: 0.5, y: 1 });
  assert.equal(lookAt(b, null), 0);
  assert.equal(lookAt(b, { x: NaN, y: 0 }), 0);
  assert.equal(lookAt(b, { x: 0.51, y: 0 }), 0, 'inside the dead zone');
  assert.equal(lookAt(b, { x: 5, y: 0 }), 1);
  assert.equal(lookAt(b, { x: -5, y: 0 }), -1);
  const mid = lookAt(b, { x: 0.65, y: 0 });
  assert.ok(mid > 0.2 && mid < 0.8, `${mid}`);
  assert.ok(lookAt(b, { x: 0.7, y: 0 }) > mid, 'it grows with the distance');
  let g = createBehavior();
  const looks = new Set();
  const c = roomCtx('sala');
  g = simulate(g, 1200, c, rngOf(6), (n) => { looks.add(Math.round(n.lookX * 10)); assert.ok(Math.abs(n.lookX) <= 0.71 + 1e-9 && Math.abs(n.lookY) <= 0.51 + 1e-9, 'a small gaze'); });
  assert.ok(looks.size > 3, 'she looks around while she stands');
  // the head turn is eased: a finger appearing does not snap the head
  const first = stepBehavior(createBehavior(), DT, { ...c, pointer: { x: 1, y: 1 } }, rngOf(1));
  assert.ok(first.lookX > 0 && first.lookX < 0.5, `eased: ${first.lookX}`);
});

test('poseHint: idle, walk (any step on the way), rest, beg (waiting at what she needs, or the greet hop)', () => {
  const at = (state, arrived, extra = {}) => ({ ...createBehavior(), state, arrived, ...extra });
  assert.equal(poseHint(at('idle', true)), 'idle');
  assert.equal(poseHint(at('rest', true)), 'rest');
  assert.equal(poseHint(at('wander', false)), 'walk');
  assert.equal(poseHint(at('follow', false)), 'walk');
  assert.equal(poseHint(at('seek', false)), 'walk');
  assert.equal(poseHint(at('seek', true)), 'beg');
  assert.equal(poseHint(at('greet', false)), 'walk');
  assert.equal(poseHint(at('greet', true, { hop: true })), 'beg');
  assert.equal(poseHint(at('sleepSpot', true)), 'rest');
  assert.equal(poseHint(null), 'idle');
  assert.ok(['idle', 'walk', 'rest', 'beg'].includes(poseHint(at('nonsense', true))));
  for (const state of Object.keys(STATES)) for (const arrived of [true, false]) assert.ok(POSES.includes(poseHint(at(state, arrived))), `${state} ${arrived} is a rig pose`);
});

// ---- rig.js: walk, beg, rest, facing, gaze ----
test('rig: walk bobs and leans toward its facing, beg bounces with a head tilt, rest sits low and still; reduced motion keeps their still versions', () => {
  const dys = (pose, n = 60) => Array.from({ length: n }, (_, i) => poseTransform(pose, i / 30).dy);
  const walk = dys('walk');
  assert.ok(Math.max(...walk) - Math.min(...walk) > 0.05, 'the bob is visible (>= 0.05 r)');
  assert.ok(Math.max(...walk) <= 0, 'it never sinks');
  assert.ok(poseTransform('walk', 0.3, { facing: 1 }).rot > 0.04 && poseTransform('walk', 0.3, { facing: -1 }).rot < -0.04, 'the lean follows the facing');
  const beg = dys('beg');
  assert.ok(Math.max(...beg) - Math.min(...beg) > 0.05 && Math.max(...beg) <= 0);
  assert.ok(Math.abs(poseTransform('beg', 1).rot) > 0.06, 'a head tilt');
  assert.equal(Math.sign(poseTransform('beg', 1, { facing: -1 }).rot), -1);
  const rest = poseTransform('rest', 1);
  const idle = poseTransform('idle', 1);
  assert.ok(rest.sy < idle.sy - 0.08 && rest.dy > 0, 'sitting is lower');
  assert.equal(rest.eyes, 'open');
  for (const pose of ['walk', 'beg', 'rest']) {
    const still = [0, 0.7, 9.1].map((t) => poseTransform(pose, t, { reduced: true, facing: -1 }));
    for (const x of still) assert.deepEqual(x, still[0], `${pose} holds still`);
  }
  assert.deepEqual(poseTransform('walk', 0.3), poseTransform('walk', 0.3, { facing: 1, gaze: 0 }), 'the defaults');
});

test('rig: the gaze turns the head a hair toward the finger (sideways shift and a lean about the paws); asleep it does nothing; bad values are 0', () => {
  for (const pose of POSES.filter((p) => p !== 'sleep')) {
    const a = poseTransform(pose, 0.4);
    const r = poseTransform(pose, 0.4, { gaze: 1 });
    const l = poseTransform(pose, 0.4, { gaze: -1 });
    assert.ok(r.dx > a.dx && l.dx < a.dx && r.rot > a.rot && l.rot < a.rot, pose);
    assert.ok(r.dx - a.dx <= 0.05 && r.rot - a.rot <= 0.05, `${pose}: only a few pixels`);
    assert.deepEqual(poseTransform(pose, 0.4, { gaze: NaN }), a);
    assert.deepEqual(poseTransform(pose, 0.4, { gaze: 9 }), r, 'clamped to 1');
  }
  assert.deepEqual(poseTransform('sleep', 0.4, { gaze: 1 }), poseTransform('sleep', 0.4));
});

test('rig: facing -1 mirrors the sprite with a canvas scale (no new bake), the Zs and the drops stay put, an eye patch bake is shared', () => {
  const stats = newStats();
  const { makeCanvas, made } = fakeCanvasMaker(stats);
  const rig = createRig({ makeCanvas });
  const ctx = fakeCtx(stats);
  const scaleX = (opts) => {
    stats.calls.length = 0;
    rig.drawPet(ctx, { dog: 'milo', look: {}, t: 1, stage: 'adulta', ...opts }, 300, 400, 90);
    return [stats.calls.filter((c) => c[0] === 'scale').map((c) => c[1]).pop()]; // the last: the blit (the bake scales its own canvas)
  };
  const right = scaleX({ pose: 'walk', facing: 1 });
  const bakes = made.length;
  const left = scaleX({ pose: 'walk', facing: -1 });
  assert.equal(made.length, bakes, 'the mirror is a canvas scale, not a new bake');
  assert.ok(right[0] > 0 && left[0] < 0 && Math.abs(Math.abs(left[0]) - right[0]) < 1e-9, `${right} ${left}`);
  assert.ok(scaleX({ pose: 'walk' })[0] > 0, 'no facing is facing right');
  assert.ok(scaleX({ pose: 'walk', facing: 'x' })[0] > 0);
  assert.ok(scaleX({ pose: 'walk', facing: 0 })[0] > 0);
  const zs = (opts) => { stats.calls.length = 0; rig.drawPet(ctx, { dog: 'milo', look: {}, pose: 'sleep', t: 1, stage: 'adulta', ...opts }, 300, 400, 90); return stats.calls.filter((c) => c[0] === 'fillText').map((c) => [c[1], c[2], c[3]]); };
  assert.deepEqual(zs({ facing: -1 }), zs({ facing: 1 }));
  assert.equal(zs({ facing: -1 }).length, 3);
  assert.ok(zs({ facing: -1 }).every((z) => z[0] === 'Z'));
  rig.drawPet(ctx, { dog: 'milo', look: {}, pose: 'walk', gaze: 1, facing: -1, t: 1 }, 300, 400, 90);
  const g = stats.gradients;
  for (let i = 0; i < 60; i += 1) rig.drawPet(ctx, { dog: 'milo', look: {}, pose: ['walk', 'beg', 'rest', 'idle'][i % 4], gaze: Math.sin(i), facing: i % 2 ? 1 : -1, t: i / 30 }, 300, 400, 90);
  assert.equal(stats.gradients, g, 'no gradient per frame with the new poses');
  assert.ok(made.length <= bakes + 2, `a handful of bakes (open and closed eyes), not one per pose or facing: ${made.length}`);
});

// =====================================================================================================================
// Pass 2 of the game loop: the hearts shop. shop.js (pure rules), the optional `owned` of the save, the shop button and panel in the
// layout, the decor placement and its painters. Tests first for every pure piece.
// =====================================================================================================================
import {
  CATALOG, PRICES, itemOf, ownedIds as ownedOf, decorOf, canBuy, buy, nextGoal, missing as missingFor, drawItem,
} from '../src/game/pet-home/shop.js';
import { VERSION } from '../src/game/pet-home/save.js';
import { shopLayout, shopControlsOf, hitShop, decorRects, goalHint, dropCounter, GOAL_REACH, floorRect as floorOf } from '../src/game/pet-home/view.js';

const IDS = CATALOG.map((i) => i.id);
const rich = (hearts, extra = {}) => ({ ...fresh(at(0, 12)), hearts, ...extra });
const SHOP_SWEEP = [];
for (const ts of [44, 52, 60, 80, 100, 118, 132]) for (const right of [960, 940, 850, 840, 580, 576]) for (const bottom of [0, 20, 28]) for (const room of ROOMS) SHOP_SWEEP.push({ ts, right, bottom, room });

test('shop: the catalog has 12 items, 3 per room, prices 6, 12 and 24 hearts, unique ids and a kind each', () => {
  assert.equal(CATALOG.length, 12);
  assert.deepEqual(PRICES, [6, 12, 24]);
  assert.equal(new Set(IDS).size, 12);
  assert.deepEqual(CATALOG.filter((i) => i.room === 'jardin'), [], 'the garden takes no decorations');
  for (const room of ROOMS.filter((id) => id !== 'jardin')) {
    const list = CATALOG.filter((i) => i.room === room);
    assert.deepEqual(list.map((i) => i.price), PRICES, room);
    assert.ok(list.every((i) => i.id.startsWith(`${room}:`)), room);
    assert.ok(list.filter((i) => i.kind === 'flat').length <= 1 && list.filter((i) => i.kind === 'floor').length <= 1 && list.filter((i) => i.kind === 'wall').length <= 2, room);
  }
  for (const it of CATALOG) { assert.deepEqual(Object.keys(it).sort(), ['id', 'kind', 'price', 'room']); assert.ok(['wall', 'floor', 'flat'].includes(it.kind), it.id); }
  assert.deepEqual(CATALOG.filter((i) => i.room === 'sala').map((i) => i.id), ['sala:plant', 'sala:picture', 'sala:rug']);
  assert.deepEqual(CATALOG.filter((i) => i.room === 'cocina').map((i) => i.id), ['cocina:curtains', 'cocina:basket', 'cocina:cake']);
  assert.deepEqual(CATALOG.filter((i) => i.room === 'bano').map((i) => i.id), ['bano:duck', 'bano:plant', 'bano:mat']);
  assert.deepEqual(CATALOG.filter((i) => i.room === 'dormitorio').map((i) => i.id), ['dormitorio:light', 'dormitorio:teddy', 'dormitorio:garland']);
});

test('shop: itemOf knows the twelve ids and nothing else (no prototype names, no non-strings)', () => {
  for (const id of IDS) assert.equal(itemOf(id).id, id);
  for (const bad of ['', 'sala', 'sala:ghost', 'toString', '__proto__', 'constructor', 'hasOwnProperty', 42, null, undefined, {}, [], ['sala:plant'], true]) assert.equal(itemOf(bad), null, String(bad));
});

test('shop: canBuy says ok, unknown, owned or poor (with the hearts missing) and changes nothing', () => {
  const s = deepFreeze(rich(10));
  assert.deepEqual(canBuy(s, 'sala:plant'), { ok: true, reason: null, missing: 0 });
  assert.deepEqual(canBuy(s, 'sala:picture'), { ok: false, reason: 'poor', missing: 2 });
  assert.deepEqual(canBuy(s, 'nope'), { ok: false, reason: 'unknown', missing: 0 });
  assert.deepEqual(canBuy(deepFreeze(rich(99, { owned: ['sala:rug'] })), 'sala:rug'), { ok: false, reason: 'owned', missing: 0 });
  assert.deepEqual(canBuy(rich(6), 'sala:plant'), { ok: true, reason: null, missing: 0 }, 'exactly the price is enough');
  assert.deepEqual(canBuy(rich(5), 'sala:plant'), { ok: false, reason: 'poor', missing: 1 });
  assert.equal(missingFor(rich(2), 'sala:picture'), 10);
  assert.equal(missingFor(rich(99), 'sala:picture'), 0);
  assert.equal(missingFor(rich(99), 'zzz'), 0);
});

test('shop: buy spends the price, adds the id, keeps everything else and never mutates the input', () => {
  const s = deepFreeze(rich(20, { careDays: ['2026-01-01'] }));
  const r = buy(s, 'sala:picture');
  assert.equal(r.ok, true);
  assert.equal(r.reason, null);
  assert.equal(r.state.hearts, 8);
  assert.deepEqual(r.state.owned, ['sala:picture']);
  assert.deepEqual({ ...r.state, hearts: 20, owned: [] }, { ...s, owned: [] }, 'nothing else of the pet changes');
  assert.equal(s.hearts, 20);
  assert.deepEqual(s.owned, []);
  const r2 = buy(r.state, 'sala:plant');
  assert.deepEqual([r2.ok, r2.state.hearts, r2.state.owned], [true, 2, ['sala:picture', 'sala:plant']]);
  const exact = buy(rich(6), 'sala:plant');
  assert.deepEqual([exact.ok, exact.state.hearts], [true, 0], 'hearts may reach exactly 0');
});

test('shop: poor, owned and unknown refuse with the SAME state object, hearts never go negative', () => {
  const s = rich(5);
  for (const [id, reason] of [['sala:plant', 'poor'], ['cocina:cake', 'poor'], ['ghost', 'unknown'], [undefined, 'unknown'], [null, 'unknown'], [7, 'unknown'], ['__proto__', 'unknown']]) {
    const r = buy(s, id); // 5 hearts: even the cheapest item (6) is out of reach
    assert.deepEqual([r.ok, r.reason], [false, reason], String(id));
    assert.equal(r.state, s, `${id} returns the same state`);
  }
  const mine = rich(99, { owned: ['sala:rug'] });
  assert.deepEqual([buy(mine, 'sala:rug').ok, buy(mine, 'sala:rug').reason, buy(mine, 'sala:rug').state === mine], [false, 'owned', true]);
  const poor = buy(rich(0), 'sala:plant');
  assert.deepEqual([poor.ok, poor.reason, poor.state.hearts], [false, 'poor', 0]);
  for (const hearts of [-5, NaN, undefined, '9', null]) { // a damaged heart count buys nothing and is never made worse
    const bad = { ...fresh(at(0, 12)), hearts };
    const r = buy(bad, 'sala:plant');
    assert.equal(r.ok, false, String(hearts));
    assert.equal(r.state, bad, String(hearts));
  }
});

test('shop: a double tap never spends twice (the second answers owned and changes nothing)', () => {
  const s = rich(30);
  const first = buy(s, 'sala:plant');
  const second = buy(first.state, 'sala:plant');
  assert.deepEqual([first.ok, second.ok, second.reason], [true, false, 'owned']);
  assert.equal(second.state, first.state);
  assert.deepEqual([second.state.hearts, second.state.owned], [24, ['sala:plant']]);
  // ten rapid taps on every item with plenty of hearts: each id is owned once and the total spent is the sum of the prices
  let st = rich(500);
  for (let i = 0; i < 10; i += 1) for (const id of IDS) st = buy(st, id).state;
  assert.equal(st.hearts, 500 - CATALOG.reduce((a, b) => a + b.price, 0));
  assert.deepEqual([...st.owned].sort(), [...IDS].sort());
});

test('shop: owned and decorOf read a state without the field (a v0.13.0 pet) as empty and ignore junk', () => {
  const old = fresh(at(0, 12));
  delete old.owned;
  assert.deepEqual(ownedOf(old), []);
  assert.deepEqual(ownedOf(null), []);
  assert.deepEqual(decorOf(old, 'sala'), []);
  assert.equal(buy({ ...old, hearts: 6 }, 'sala:plant').state.owned.length, 1, 'buying on an old shape works');
  assert.deepEqual(ownedOf({ owned: ['sala:rug', 'x', 3, 'sala:rug', null, 'cocina:cake', {}] }), ['sala:rug', 'cocina:cake']);
  assert.deepEqual(ownedOf({ owned: 'sala:rug' }), []);
  const mine = { owned: ['dormitorio:teddy', 'sala:rug', 'sala:plant'] };
  assert.deepEqual(decorOf(mine, 'sala').map((i) => i.id), ['sala:plant', 'sala:rug'], 'catalog order');
  assert.deepEqual(decorOf(mine, 'dormitorio').map((i) => i.id), ['dormitorio:teddy']);
  assert.deepEqual(decorOf(mine, 'cocina'), []);
  assert.deepEqual(decorOf(mine, 'attic'), []);
});

test('shop: nextGoal is the cheapest unowned item (ties by catalog order) and null when the house is complete', () => {
  assert.equal(nextGoal(rich(0)).id, 'sala:plant');
  assert.equal(nextGoal({ ...rich(0), owned: ['sala:plant'] }).id, 'cocina:curtains');
  assert.equal(nextGoal({ ...rich(0), owned: ['sala:plant', 'cocina:curtains', 'bano:duck', 'dormitorio:light'] }).id, 'sala:picture');
  const allBut = { ...rich(0), owned: IDS.filter((id) => id !== 'bano:mat') };
  assert.deepEqual([nextGoal(allBut).id, nextGoal(allBut).price], ['bano:mat', 24]);
  assert.equal(nextGoal({ ...rich(0), owned: IDS }), null);
  assert.equal(nextGoal({ ...rich(0), owned: ['junk'] }).id, 'sala:plant');
});

test('save: owned round trips, an absent owned reads as [], and VERSION stays 1', () => {
  assert.equal(VERSION, 1);
  const st = memoryStorage();
  const api = createSave(st);
  const now = at(0, 12);
  const s = { ...fresh(now), hearts: 9, owned: ['sala:plant', 'bano:duck'] };
  assert.equal(api.save(s), true);
  const raw = JSON.parse(st.m.get(KEY));
  assert.equal(raw.v, 1);
  assert.deepEqual(raw.owned, ['sala:plant', 'bano:duck']);
  assert.deepEqual(createSave(st).load(now).owned, ['sala:plant', 'bano:duck']);
  assert.deepEqual(parseSave(JSON.stringify(raw), now).owned, ['sala:plant', 'bano:duck']);
  // without the field
  const noOwned = { ...fresh(now) };
  delete noOwned.owned;
  const st2 = memoryStorage();
  createSave(st2).save(noOwned);
  assert.deepEqual(createSave(st2).load(now).owned, []);
  assert.deepEqual(parseSave(JSON.stringify({ v: 1, ...noOwned }), now).owned, []);
  assert.deepEqual(sanitize({ v: 1, ...noOwned, owned: undefined }, now).owned, []);
});

test('save: the exact v0.13.0 save shape keeps loading (needs, hearts, care days, stats) with owned []', () => {
  const now = at(5, 12);
  const v013 = {
    v: 1, dog: 'lula', name: 'Estrella', needs: { food: 61.5, play: 40, sleep: 88, clean: 72.25, love: 55 }, asleep: false, sleepSince: null,
    awakeOverride: false, lastSeen: at(5, 11), bornAt: at(0, 10), hearts: 37, careDays: ['2026-01-05', '2026-01-06', '2026-01-08'], cooldowns: {},
    stats: { actions: 41, wakes: 2, todayKey: '2026-01-10', todayCount: 6 },
  };
  const st = memoryStorage();
  st.setItem(KEY, JSON.stringify(v013));
  const loaded = createSave(st).load(now);
  assert.deepEqual(loaded, { dog: 'lula', name: 'Estrella', needs: v013.needs, asleep: false, sleepSince: null, awakeOverride: false, lastSeen: at(5, 11), bornAt: at(0, 10), hearts: 37, careDays: v013.careDays, cooldowns: {}, owned: [], stats: v013.stats });
  assert.deepEqual(parseSave(JSON.stringify(v013), now).owned, []);
  // a pet that has slept ten hours since the save still catches up and keeps its hearts
  const back = advance(loaded, now + 10 * HOUR, opts).state;
  assert.equal(back.hearts, 37);
  assert.deepEqual(back.owned, []);
});

test('save: owned is sanitized (unknown ids, duplicates, non-strings dropped, order kept) over a thousand random junk values', () => {
  const now = at(0, 12);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const junk = () => pick([
    () => rnd() * 1e9, () => -rnd(), () => NaN, () => Infinity, () => null, () => undefined, () => true, () => '', () => 'sala:plant', () => 'SALA:PLANT', () => ' sala:plant',
    () => 'x'.repeat(Math.floor(rnd() * 5000)), () => ({ id: 'sala:plant' }), () => [], () => [['sala:plant']], () => 'toString', () => '__proto__', () => Symbol.iterator.toString(),
    () => pick(IDS), () => pick(IDS), () => `${pick(ROOMS)}:${pick(['plant', 'teddy', 'zz'])}`,
  ])();
  for (let i = 0; i < 1000; i += 1) {
    const value = pick([
      () => junk(),
      () => Array.from({ length: Math.floor(rnd() * 30) }, junk),
      () => ({ length: 3, 0: 'sala:plant' }),
      () => Array.from({ length: 200 }, () => pick(IDS)),
    ])();
    const out = sanitize({ v: 1, needs: {}, owned: value }, now);
    assert.ok(Array.isArray(out.owned), `case ${i}`);
    assert.ok(out.owned.every((id) => typeof id === 'string' && IDS.includes(id)), `case ${i}: ${JSON.stringify(out.owned)}`);
    assert.equal(new Set(out.owned).size, out.owned.length, `case ${i} has duplicates`);
    assert.ok(out.owned.length <= 12);
    if (Array.isArray(value)) assert.deepEqual(out.owned, [...new Set(value.filter((v) => IDS.includes(v)))], `case ${i} keeps first-seen order`);
    else assert.deepEqual(out.owned, [], `case ${i}`);
    assert.equal(sanitize({ v: 1, needs: {}, owned: out.owned }, now).owned.join(), out.owned.join(), 'idempotent');
  }
  // the junk must not touch the rest of the pet
  const out = sanitize({ v: 1, needs: {}, hearts: 12, owned: [1, 2] }, now);
  assert.deepEqual([out.hearts, out.owned], [12, []]);
});

test('a pet that just arrived wants every care, so the first session has something to do, day or night', () => {
  for (const hour of [12, 23, 3]) {
    let p = adopt(null, 'lula', at(0, hour), opts);
    assert.equal(p.asleep, false, `awake at ${hour}`);
    assert.deepEqual(warnings(p), [], 'she arrives wanting, not suffering');
    for (const [i, action] of ['feed', 'play', 'wash', 'pet'].entries()) {
      const r = act(p, action, at(0, hour, i), opts);
      assert.equal(r.ok, true, `${action} at ${hour}: ${r.reason}`);
      p = r.state;
    }
    assert.equal(careDaysCount(p), 1, 'the four cares make her first care day');
  }
});

test('a pet adopted at night stays up until morning, then follows the usual hours', () => {
  const p = adopt(null, 'barbie', at(0, 23), opts);
  assert.equal(p.awakeOverride, true);
  assert.equal(advance(p, at(1, 2), opts).state.asleep, false);
  assert.equal(advance(p, at(1, 23), opts).state.asleep, true, 'the next night she sleeps');
  assert.equal(adopt(null, 'barbie', at(0, 12), opts).awakeOverride, false, 'by day there is nothing to override');
  assert.equal(toBed(p, at(0, 23, 5)).asleep, true, 'the lamp still puts her to bed');
});

test('adopt and reset keep the house but not the hearts (the hearts were never kept: only the decor now is)', () => {
  const old = { ...fresh(at(0, 12)), hearts: 50, careDays: ['2026-01-01'], name: 'Vieja', owned: ['sala:rug', 'bano:duck'] };
  const p = adopt(old, 'milo', at(3, 12), opts);
  assert.deepEqual(p, { ...newPet({ dog: 'milo', now: at(3, 12), tzMin: TZ }), needs: ARRIVAL_NEEDS, owned: ['sala:rug', 'bano:duck'] });
  assert.equal(p.hearts, 0);
  assert.deepEqual(old.owned, ['sala:rug', 'bano:duck'], 'the old state is untouched');
  assert.deepEqual(adopt({ ...old, owned: 'junk' }, 'lula', 1, opts).owned, []);
  assert.deepEqual(newPet({ now: 5, tzMin: TZ }).owned, []);
  assert.deepEqual(newPet({ now: 5, tzMin: TZ, owned: ['sala:plant', 'zzz'] }).owned, ['sala:plant']);
  // the save: reset keeps what was stored
  const st = memoryStorage();
  const api = createSave(st);
  api.save({ ...fresh(at(0, 12)), hearts: 40, owned: ['cocina:cake'] });
  const r = api.reset('lula', at(1, 12));
  assert.deepEqual([r.dog, r.hearts, r.owned], ['lula', 0, ['cocina:cake']]);
  assert.deepEqual(JSON.parse(st.m.get(KEY)).owned, ['cocina:cake']);
  assert.deepEqual(createSave(null).reset('milo', 1).owned, []);
});

test('the care actions keep owned untouched (a heart per success, the house stays)', () => {
  const s = { ...withNeeds(fresh(at(0, 12)), { food: 30 }), owned: ['sala:plant'] };
  const r = act(s, 'feed', at(0, 12, 1), opts);
  assert.equal(r.ok, true);
  assert.deepEqual([r.state.hearts, r.state.owned], [1, ['sala:plant']]);
  assert.deepEqual(advance(r.state, at(0, 15), opts).state.owned, ['sala:plant']);
  const copy = act({ ...withNeeds(fresh(at(0, 12)), { food: 30 }) }, 'feed', at(0, 12, 1), opts);
  assert.equal(copy.ok, true);
});

// ---- layout: the shop button, the panel, the decor ----
test('layout: the shop button is a control >= ts next to the hearts, inside the canvas, clear of everything and of the page buttons', () => {
  const seen = new Set();
  for (const s of SHOP_SWEEP) {
    const l = layout(s);
    const b = l.shop;
    assert.equal(b.id, 'shop');
    assert.ok(b.w >= s.ts - 1e-9 && b.h >= s.ts - 1e-9, `shop ${b.w}x${b.h} at ${tag(s)}`);
    assert.ok(inside(b, s.bottom), `shop outside at ${tag(s)}`);
    assert.ok(b.x + b.w <= l.right + 1e-9, `shop passes the page buttons at ${tag(s)}`);
    for (const [name, other] of [...l.rooms.map((r) => [r.id, r]), ['hearts', l.hearts], ['panel', l.panel], ['hint', l.hint], ['status', l.status], ['stage', l.stage], ['object', l.object], ['reset', l.reset], ['toast', l.toast], ['pet', l.pet.rect]]) {
      assert.ok(!overlap(b, other), `shop overlaps ${name} at ${tag(s)}`);
    }
    for (const [name, other] of [...l.rooms.map((r) => [r.id, r]), ['panel', l.panel], ['hint', l.hint], ['reset', l.reset], ['toast', l.toast]]) assert.ok(!overlap(l.hearts, other), `hearts overlap ${name} at ${tag(s)}`);
    assert.ok(inside(l.hearts, s.bottom) && l.hearts.x + l.hearts.w <= l.right + 1e-9, `hearts at ${tag(s)}`);
    assert.ok(l.panel.y + l.panel.h <= l.reset.y + 8 + 1e-9 && l.hint.y + l.hint.h <= l.reset.y + 1e-9, `left column reaches the reset row at ${tag(s)}`);
    assert.ok(l.toast.w > 60 && inside(l.toast, s.bottom), `toast at ${tag(s)}`);
    const where = l.shop.y === l.rooms[0].y ? 'bar' : l.shop.y === l.reset.y ? 'bottom' : 'under';
    seen.add(where);
    if (where === 'bar') assert.ok(Math.abs(b.x + b.w + 8 - l.hearts.x) < 1e-9, `the button touches the hearts at ${tag(s)}`);
    if (where === 'under') assert.ok(Math.abs(b.x - (l.hearts.x + l.hearts.w + 8)) < 1e-9 && b.y <= l.hearts.y + 1e-9, tag(s));
  }
  assert.deepEqual([...seen].sort(), ['bar', 'bottom', 'under'], 'the sweep uses the three places');
  assert.equal(controlsOf(layout({ ts: 44, right: 960, bottom: 0, room: 'sala' })).some((c) => c.id === 'shop'), true);
  const wide = layout({ ts: 44, right: 960, bottom: 0, room: 'sala' });
  assert.equal(hitTarget(wide, { x: wide.shop.x + wide.shop.w / 2, y: wide.shop.y + wide.shop.h / 2 }), 'shop');
  assert.equal(layout({ ts: 44, right: 960, bottom: 0, room: 'sala' }).labels, true);
  assert.equal(layout({ ts: 44, right: 580, bottom: 0, room: 'sala' }).labels, false);
});

test('shopLayout: three item cells and a close button >= ts, inside a panel that sits on the stage, never over the bar, hearts, needs panel or hint', () => {
  let grid = 0;
  let row = 0;
  for (const s of SHOP_SWEEP) {
    const l = layout(s);
    const sl = shopLayout(l);
    const p = sl.panel;
    assert.ok(inside(p, s.bottom) && p.x + p.w <= l.right + 1e-9, `panel outside at ${tag(s)}`);
    assert.ok(p.x === l.stage.x && p.y === l.stage.y && p.w === l.stage.w && p.h >= l.stage.h - 1e-9, `panel is the stage at ${tag(s)}`);
    for (const [name, other] of [...l.rooms.map((r) => [r.id, r]), ['hearts', l.hearts], ['needs panel', l.panel], ['hint', l.hint]]) assert.ok(!overlap(p, other), `shop panel overlaps ${name} at ${tag(s)}`);
    if (l.shop.y !== l.reset.y) assert.ok(!overlap(p, l.shop), `the panel covers the shop button at ${tag(s)}`);
    if (l.sound.y !== l.reset.y) assert.ok(!overlap(p, l.sound), `the panel covers the speaker at ${tag(s)}`);
    assert.equal(sl.items.length, 3);
    assert.deepEqual(sl.items.map((i) => i.id), ['buy:0', 'buy:1', 'buy:2']);
    const list = shopControlsOf(sl);
    assert.deepEqual(list.map((c) => c.id), ['buy:0', 'buy:1', 'buy:2', 'shop-close']);
    for (const c of list) {
      assert.ok(c.w >= s.ts - 1e-9 && c.h >= s.ts - 1e-9, `${c.id} ${c.w}x${c.h} too small at ${tag(s)}`);
      assert.ok(c.x >= p.x - 1e-9 && c.y >= p.y - 1e-9 && c.x + c.w <= p.x + p.w + 1e-9 && c.y + c.h <= p.y + p.h + 1e-9, `${c.id} leaves the panel at ${tag(s)}`);
    }
    list.forEach((a, i) => list.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${a.id} overlaps ${b.id} at ${tag(s)}`)));
    assert.ok(inside(sl.note, s.bottom) && sl.note.w > 100 && sl.note.h >= 20, tag(s));
    for (const c of list) assert.ok(!overlap(sl.note, c), `${c.id} overlaps the note at ${tag(s)}`);
    if (sl.title) assert.ok(!overlap(sl.title, sl.close) && sl.title.w > 40, tag(s));
    for (const it of sl.items) {
      for (const part of [it.art, it.label, it.status]) assert.ok(part.x >= it.x - 1e-9 && part.x + part.w <= it.x + it.w + 1e-9 && part.y >= it.y - 1e-9 && part.y + part.h <= it.y + it.h + 1e-9, `${it.id} part outside at ${tag(s)}`);
      assert.ok(it.art.w >= 24 && it.art.h >= 24, `${it.id} art ${it.art.w}x${it.art.h} at ${tag(s)}`);
      assert.ok(!overlap(it.art, it.label) && !overlap(it.label, it.status) && !overlap(it.art, it.status), tag(s));
    }
    if (sl.cols === 3) row += 1; else { grid += 1; assert.equal(sl.cols, 2); assert.equal(sl.title, null); }
  }
  assert.ok(row > 0 && grid > 0, `both arrangements are used (${row} rows, ${grid} grids)`);
  const l = layout({ ts: 44, right: 960, bottom: 0, room: 'sala' });
  const sl = shopLayout(l);
  assert.equal(sl.panel.h, l.stage.h, 'at the usual size the panel is exactly the stage');
  assert.equal(sl.cols, 3);
});

test('hitShop: a control wins over the panel, the panel swallows the rest, outside is null', () => {
  const l = layout({ ts: 44, right: 960, bottom: 0, room: 'cocina' });
  const sl = shopLayout(l);
  for (const c of shopControlsOf(sl)) assert.equal(hitShop(sl, { x: c.x + c.w / 2, y: c.y + c.h / 2 }), c.id);
  assert.equal(hitShop(sl, { x: sl.panel.x + 1, y: sl.panel.y + sl.panel.h - 1 }), 'panel');
  assert.equal(hitShop(sl, { x: 5, y: 5 }), null);
  for (const bad of [null, undefined, {}, { x: NaN, y: 1 }]) assert.equal(hitShop(sl, bad), null);
  assert.equal(hitShop(null, { x: 1, y: 1 }), null);
});

test('decorRects: the three props of a room sit on the stage, clear of every control, the status plate, and (wall and floor ones) the floor rectangle', () => {
  for (const s of SHOP_SWEEP) {
    const l = layout(s);
    const rects = decorRects(l);
    const here = CATALOG.filter((i) => i.room === s.room);
    assert.deepEqual(Object.keys(rects).sort(), here.map((i) => i.id).sort(), tag(s));
    const f = floorOf(l);
    const controls = controlsOf(l);
    for (const it of here) {
      const r = rects[it.id];
      assert.ok(r.w >= 12 && r.h >= 8, `${it.id} too small ${r.w}x${r.h} at ${tag(s)}`);
      assert.ok(inside(r, s.bottom) && r.x >= l.stage.x - 1e-9 && r.x + r.w <= l.stage.x + l.stage.w + 1e-9 && r.y >= l.stage.y - 1e-9 && r.y + r.h <= l.stage.y + l.stage.h + 1e-9, `${it.id} leaves the stage at ${tag(s)}`);
      for (const c of controls) assert.ok(!overlap(r, c), `${it.id} covers ${c.id} at ${tag(s)}`);
      for (const [name, other] of [['status', l.status], ['hearts', l.hearts], ['needs panel', l.panel], ['hint', l.hint], ['toast', l.toast]]) assert.ok(!overlap(r, other), `${it.id} covers ${name} at ${tag(s)}`);
      if (it.kind !== 'flat') assert.ok(!overlap(r, f), `${it.id} covers the floor rectangle at ${tag(s)}`);
      else assert.ok(r.x >= f.x - 1e-9 && r.x + r.w <= f.x + f.w + 1e-9, `the rug stays inside the floor at ${tag(s)}`);
    }
    const wall = here.filter((i) => i.kind === 'wall').map((i) => rects[i.id]);
    if (wall.length === 2) assert.ok(!overlap(wall[0], wall[1]), `wall props overlap at ${tag(s)}`);
    for (const a of here) for (const b of here) if (a.id < b.id && a.kind !== 'flat' && b.kind !== 'flat') assert.ok(!overlap(rects[a.id], rects[b.id]), `${a.id} and ${b.id} overlap at ${tag(s)}`);
  }
});

test('drawItem: every item is drawn at its place in every layout and in its shop preview, without throwing and without a gradient or an image', () => {
  const stats = newStats();
  const ctx = fakeCtx(stats);
  const seen = new Set();
  for (const s of SWEEP) {
    const l = layout(s);
    const rects = decorRects(l);
    for (const [id, r] of Object.entries(rects)) { drawItem(ctx, id, r); seen.add(id); }
    for (const it of shopLayout(l).items) drawItem(ctx, IDS[it.i], it.art);
  }
  assert.deepEqual([...seen].sort(), [...IDS].sort());
  assert.equal(stats.gradients, 0, 'no gradient in a frame');
  assert.ok(stats.calls.length > 1000);
  assert.equal(stats.calls.some((c) => c[0] === 'drawImage' || c[0] === 'createPattern'), false);
  // unknown ids and empty rectangles draw nothing and do not throw
  const before = stats.calls.length;
  for (const bad of ['zzz', null, 5, '__proto__', 'toString']) drawItem(ctx, bad, { x: 0, y: 0, w: 50, h: 50 });
  for (const r of [null, undefined, { x: 0, y: 0, w: 0, h: 10 }, { x: 0, y: 0, w: NaN, h: 5 }, { x: 0, y: 0, w: 10, h: -2 }]) drawItem(ctx, 'sala:rug', r);
  assert.equal(stats.calls.length, before);
  // the painters stay inside the rectangle they are given (a flat fill every time: coordinates are numbers)
  for (const id of IDS) {
    const st = newStats();
    drawItem(fakeCtx(st), id, { x: 100, y: 100, w: 80, h: 80 });
    for (const c of st.calls) for (const a of c.slice(1)) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${id} ${c[0]} ${a}`);
    const xs = st.calls.filter((c) => c[0] === 'fillRect' || c[0] === 'strokeRect' || c[0] === 'moveTo' || c[0] === 'lineTo').map((c) => c[1]);
    assert.ok(xs.every((x) => x >= 90 && x <= 190), `${id} paints outside its box`);
  }
});

test('goalHint: the cheapest unowned item once it is within reach, nothing when it is far or the house is done', () => {
  const S2 = petStrings.localize(petStrings.es.game, 'f');
  const E2 = petStrings.localize(petStrings.en.game, 'f');
  assert.equal(GOAL_REACH, 5);
  assert.equal(goalHint(rich(0), S2), null, 'six hearts away: out of reach');
  assert.equal(goalHint(rich(1), S2), 'Meta: Planta. Te faltan 5');
  assert.equal(goalHint(rich(5), E2), 'Goal: Plant. 1 to go');
  assert.equal(goalHint(rich(6), S2), '¡Ya podés comprar: Planta!');
  assert.equal(goalHint(rich(40), E2), 'You can buy: Plant!');
  assert.equal(goalHint({ ...rich(40), owned: ['sala:plant'] }, S2), '¡Ya podés comprar: Cortinas!');
  assert.equal(goalHint({ ...rich(500), owned: IDS }, S2), null);
  assert.equal(goalHint(rich(10), {}), null);
  assert.equal(goalHint(rich(10), null), null);
  assert.equal(goalHint(rich(3), S2, 3), 'Meta: Planta. Te faltan 3');
  assert.equal(goalHint(rich(2), S2, 3), null, 'a smaller reach is honoured');
});

test('dropCounter: the hearts counter ticks down after a purchase, a higher target shows at once, bad steps do not move it', () => {
  assert.equal(dropCounter(20, 14, 0.5, 8), 16);
  assert.equal(dropCounter(20, 14, 10, 8), 14);
  assert.equal(dropCounter(14, 14, 1, 8), 14);
  assert.equal(dropCounter(10, 15, 0.01, 8), 15);
  assert.equal(dropCounter(20, 14, -1, 8), 20);
  assert.equal(dropCounter(20, 14, NaN, 8), 20);
});

test('strings: the shop texts exist in es and en for all twelve items, the touch hint names no key, and every line fits its box', () => {
  for (const lang of [petStrings.es, petStrings.en]) {
    const sh = lang.game.shop;
    assert.deepEqual(Object.keys(sh.items).sort(), [...IDS].sort());
    for (const key of ['open', 'title', 'close', 'buy', 'owned', 'poor', 'bought', 'ownedNote', 'poorNote', 'poorOne', 'roomDone', 'pick', 'hint', 'hintTouch', 'goal', 'goalReady']) assert.ok(sh[key], key);
    assert.match(sh.title, /\{room\}/);
    assert.match(sh.poor, /\{n\}/);
    assert.match(sh.goal, /\{item\}.*\{n\}|\{n\}.*\{item\}/);
  }
  assert.match(petStrings.es.controls, /tienda/);
  assert.match(petStrings.en.controls, /shop/);
  assert.match(petStrings.es.controlsTouch, /bolsa/);
  assert.match(petStrings.en.controlsTouch, /bag/);
  // the gendered confirmation exists for both dogs
  assert.match(petStrings.localize(petStrings.es.game, 'f').shop.bought, /ella/);
  assert.match(petStrings.localize(petStrings.es.game, 'm').shop.bought, /él/);
  // fit: the hint box (250 x 34), the note (24 high) and a cell label at the smallest layout
  const l = layout({ ts: 44, right: 576, bottom: 0, room: 'sala' });
  const sl = shopLayout(l);
  for (const g of [S, SM, SEN]) {
    const sh = g.shop;
    for (const room of ROOMS) for (const t of [goalHint(rich(2), g), goalHint(rich(40), g)]) {
      const f = fitText(t, l.hint.w, l.hint.h, 15);
      assert.ok(f.lines.length * f.size * 1.2 <= l.hint.h + 1e-9 && f.size >= 11, `hint does not fit: ${t} ${room}`);
    }
    for (const t of [sh.bought, sh.ownedNote, sh.poorNote.replace('{n}', '28'), sh.poorOne, sh.roomDone, sh.pick]) {
      const f = fitText(t, sl.note.w, sl.note.h, 16);
      assert.ok(f.lines.length * f.size * 1.2 <= sl.note.h + 1e-9 && f.size >= 11, `note does not fit: ${t} ${JSON.stringify(f)}`);
    }
    for (const t of Object.values(sh.items)) {
      const f = fitText(t, sl.items[0].label.w, sl.items[0].label.h, 16);
      assert.ok(f.lines.length * f.size * 1.2 <= sl.items[0].label.h + 1e-9 && f.size >= 11, `item name does not fit: ${t} ${JSON.stringify(f)}`);
    }
    for (const room of ROOMS) {
      const f = fitText(fill(sh.title, { room: g.rooms[room] }), sl.title?.w ?? 160, 44, 20);
      assert.ok(f.size >= 11, room);
    }
  }
});

// =====================================================================================================================
// T38 (loop pass 3): synthesized sound with a mute. sound.js (pure data + an injected AudioContext), the speaker button, the M key.
// =====================================================================================================================
import { readFileSync } from 'node:fs';
import {
  CUES, CUE_NAMES, KEY as SOUND_KEY, MAX_VOICES, MASTER_LEVEL, MAX_CUE_S, FREQ_MIN, FREQ_MAX, MAX_VOICE_DB, MAX_TREM_HZ, WAVES,
  voicesFor, totalDuration, peakVoices, masterGain, loadMuted, saveMuted, createSound,
} from '../src/game/pet-home/sound.js';

// A context that counts instead of sounding: every oscillator remembers when it starts and stops.
function fakeAudio({ state = 'suspended', failCreate = false, failOsc = false, bare = false } = {}) {
  const log = { ctxs: 0, oscs: 0, gains: [], spans: [], resumes: 0, suspends: 0, targets: [], waves: [] };
  const param = (v = 0) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(x) { log.targets.push(x); } });
  const node = () => ({ connect() {}, disconnect() {} });
  const create = () => {
    if (failCreate) throw new Error('no audio');
    log.ctxs += 1;
    if (bare) return {};
    const ctx = {
      currentTime: 0,
      state,
      destination: node(),
      createGain() { const g = { ...node(), gain: param(1) }; log.gains.push(g); return g; },
      createDynamicsCompressor() { return { ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }; },
      createOscillator() {
        if (failOsc) throw new Error('no oscillator');
        log.oscs += 1;
        const span = { start: NaN, stop: NaN };
        log.spans.push(span);
        const o = { ...node(), type: 'sine', frequency: param(440), start(t) { span.start = t; }, stop(t) { span.stop = t; } };
        return new Proxy(o, { set(t, k, v) { if (k === 'type') log.waves.push(v); t[k] = v; return true; } });
      },
      resume() { log.resumes += 1; ctx.state = 'running'; return Promise.resolve(); },
      suspend() { log.suspends += 1; ctx.state = 'suspended'; return Promise.resolve(); },
    };
    log.ctx = ctx;
    return ctx;
  };
  return { create, log };
}
const soundWith = (extra = {}, audioOpts = {}) => {
  const audio = fakeAudio(audioOpts);
  const t = { now: 0 };
  const flags = { paused: false, hidden: false };
  const storage = extra.storage ?? memoryStorage();
  const sound = createSound({ createContext: audio.create, storage, clock: () => t.now, isPaused: () => flags.paused, isHidden: () => flags.hidden, ...extra });
  return { sound, audio, log: audio.log, t, flags, storage };
};
const maxOverlap = (spans) => Math.max(0, ...spans.map((a) => spans.filter((b) => b.start <= a.start + 1e-9 && a.start < b.stop - 1e-9).length));

test('sound: the cue table is data and sane: known names, finite numbers, soft waves, each cue under 1.2 s, a throttle each', () => {
  assert.deepEqual(CUE_NAMES, ['feed', 'eatDone', 'pet', 'play', 'wash', 'buy', 'cant', 'greet', 'sleep', 'wake', 'levelUp', 'goal', 'heart']);
  assert.equal(SOUND_KEY, 'barbie-games-pet-sound');
  assert.equal(MASTER_LEVEL, 0.18);
  assert.equal(MAX_VOICES, 4);
  for (const name of CUE_NAMES) {
    const cue = CUES[name];
    assert.ok(Number.isFinite(cue.throttle) && cue.throttle > 0 && cue.throttle <= 5, `${name} throttle`);
    const voices = voicesFor(name);
    assert.ok(voices.length >= 1, name);
    for (const v of voices) {
      assert.ok(WAVES.includes(v.wave), `${name}: ${v.wave} is not a soft wave`);
      for (const k of ['freq', 'start', 'dur', 'gainDb']) assert.ok(Number.isFinite(v[k]), `${name}.${k}`);
      assert.ok(v.freq >= FREQ_MIN && v.freq <= FREQ_MAX, `${name} freq ${v.freq}`);
      if (v.slideTo) assert.ok(v.slideTo >= FREQ_MIN && v.slideTo <= FREQ_MAX, `${name} slideTo`);
      assert.ok(v.dur > 0 && v.start >= 0 && v.gainDb <= MAX_VOICE_DB && v.gainDb >= -40, `${name} voice ${JSON.stringify(v)}`);
      if (v.trem) assert.ok(v.trem.hz > 0 && v.trem.hz <= MAX_TREM_HZ && v.trem.depth >= 0 && v.trem.depth < 1, `${name} tremolo`);
    }
    assert.ok(totalDuration(name) > 0 && totalDuration(name) < MAX_CUE_S, `${name} lasts ${totalDuration(name)} s`);
    assert.ok(peakVoices(name) <= MAX_VOICES, `${name} needs ${peakVoices(name)} voices at once`);
  }
  assert.deepEqual(voicesFor('nope'), []);
  assert.deepEqual(voicesFor('constructor'), [], 'no prototype names');
  assert.ok(voicesFor('wash', { variant: 2 })[0].freq > voicesFor('wash', { variant: 0 })[0].freq, 'variants shift the pitch up');
  assert.equal(masterGain(false), 0.18);
  assert.equal(masterGain(true), 0);
});

test('sound: nothing exists before the first gesture; the first gesture creates ONE graph at master 0.18 and resumes it', () => {
  const { sound, log } = soundWith();
  assert.equal(sound.play('pet'), false);
  assert.deepEqual([log.ctxs, log.oscs, log.resumes], [0, 0, 0], 'no context, no node, before a gesture');
  sound.unlock();
  assert.deepEqual([log.ctxs, log.resumes, log.gains.length], [1, 1, 1]);
  assert.equal(log.gains[0].gain.value, 0.18);
  sound.unlock();
  sound.unlock();
  assert.deepEqual([log.ctxs, log.resumes], [1, 1], 'a later gesture neither rebuilds nor resumes a running graph');
  assert.equal(sound.play('feed'), true);
  assert.ok(log.oscs >= 1);
});

test('sound: at most 4 voices sound at once and the newest are the ones dropped', () => {
  const { sound, log, t } = soundWith();
  sound.unlock();
  const asked = ['pet', 'play', 'buy', 'feed', 'eatDone', 'goal', 'greet'];
  let total = 0;
  asked.forEach((name, i) => { t.now = i * 0.001; total += voicesFor(name).length; sound.play(name); });
  assert.ok(total > MAX_VOICES * 2, 'the test asks for many more voices than the cap');
  assert.ok(maxOverlap(log.spans) <= MAX_VOICES, `${maxOverlap(log.spans)} voices at once`);
  assert.ok(log.oscs < total, 'some voices were dropped');
  assert.ok(log.oscs >= MAX_VOICES, 'the cap fills before dropping');
  // the first cue asked (the purr, two voices) kept both of its voices: the newest lost, not the oldest
  assert.equal(log.spans.slice(0, 2).every((sp) => Math.abs(sp.start - 0.01) < 1e-9 || Math.abs(sp.start - 0.03) < 1e-9), true);
});

test('sound: every cue is throttled: 1000 pet calls inside one second make at most 2 voices, then it purrs again after a second', () => {
  const { sound, log, t } = soundWith();
  sound.unlock();
  for (let i = 0; i < 1000; i += 1) { t.now = i / 1000; sound.play('pet'); }
  assert.ok(log.oscs >= 1 && log.oscs <= 2, `${log.oscs} oscillators`);
  t.now = 1.0;
  assert.equal(sound.play('pet'), true);
  assert.equal(log.oscs, 4);
  const w = soundWith();
  w.sound.unlock();
  for (let i = 0; i < 1000; i += 1) { w.t.now = i / 1000; w.sound.play('wash'); }
  assert.ok(w.log.oscs <= Math.ceil(1 / CUES.wash.throttle), `wash made ${w.log.oscs} blips in a second`);
  for (const name of CUE_NAMES) {
    const x = soundWith();
    x.sound.unlock();
    for (let i = 0; i < 500; i += 1) { x.t.now = i / 500; x.sound.play(name); }
    assert.ok(x.log.oscs <= voicesFor(name).length * Math.ceil(1 / CUES[name].throttle), `${name} is not throttled`);
  }
  const b = soundWith();
  b.sound.unlock();
  b.t.now = 5;
  b.sound.play('feed');
  b.t.now = 1; // a clock that goes backwards never locks a cue out forever
  assert.equal(b.sound.play('feed'), true);
});

test('sound: muted creates no oscillator at all, even for 1000 calls of every cue, and unmuting brings it back', () => {
  const storage = memoryStorage();
  saveMuted(storage, true);
  const { sound, log, t } = soundWith({ storage });
  assert.equal(sound.muted, true);
  sound.unlock();
  for (let i = 0; i < 1000; i += 1) { t.now = i; for (const name of CUE_NAMES) assert.equal(sound.play(name), false); }
  assert.deepEqual([log.oscs, log.ctxs], [0, 0]);
  assert.equal(sound.toggleMute(), false, 'a click or key unmutes');
  assert.equal(log.ctxs, 1, 'the graph is made by that gesture');
  assert.equal(sound.play('buy'), true);
  assert.ok(log.oscs > 0);
  const before = log.oscs;
  assert.equal(sound.toggleMute(), true);
  assert.equal(log.targets.at(-1), 0, 'the master ramps to 0');
  t.now += 10;
  assert.equal(sound.play('buy'), false);
  assert.equal(log.oscs, before);
  sound.toggleMute();
  assert.equal(log.targets.at(-1), 0.18, 'and back to 0.18');
});

test('sound: nothing plays while the tab is hidden or the game is paused, and the graph is suspended and resumed with them', () => {
  const { sound, log, t, flags } = soundWith();
  sound.unlock();
  flags.hidden = true;
  sound.sync();
  assert.equal(log.suspends, 1);
  for (let i = 0; i < 50; i += 1) { t.now += 5; assert.equal(sound.play('buy'), false); }
  assert.equal(log.oscs, 0);
  flags.hidden = false;
  flags.paused = true;
  for (let i = 0; i < 50; i += 1) { t.now += 5; assert.equal(sound.play('feed'), false); }
  assert.equal(log.oscs, 0);
  sound.sync();
  assert.equal(log.suspends, 2);
  flags.paused = false;
  sound.sync();
  assert.equal(log.ctx.state, 'running');
  assert.equal(sound.play('feed'), true);
  assert.ok(log.oscs > 0);
});

test('sound: a missing, throwing or broken AudioContext never throws and the game stays silent', () => {
  const cases = [
    soundWith({}, { failCreate: true }),
    soundWith({ createContext: undefined }),
    soundWith({ createContext: () => null }),
    soundWith({ createContext: () => { throw new TypeError('AudioContext is not a constructor'); } }),
    soundWith({}, { bare: true }),
    soundWith({}, { failOsc: true }),
    soundWith({ isPaused: () => { throw new Error('x'); }, isHidden: () => { throw new Error('y'); } }),
    soundWith({ storage: null }),
    soundWith({ storage: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } } }),
  ];
  for (const c of cases) {
    assert.doesNotThrow(() => {
      c.sound.unlock();
      for (const name of CUE_NAMES) c.sound.play(name, { variant: 1, delay: 0.1 });
      c.sound.play('nope');
      c.sound.play(undefined);
      c.sound.sync();
      c.sound.toggleMute();
      c.sound.toggleMute();
      c.sound.sync();
    });
  }
  assert.equal(cases[0].log.oscs, 0);
  assert.equal(cases[0].sound.play('feed'), false);
  assert.doesNotThrow(() => createSound());
});

test('sound: the mute is saved in its OWN key as { muted }, an unreadable value means sound ON, and the pet save is never touched', () => {
  const storage = memoryStorage();
  const { sound } = soundWith({ storage });
  assert.equal(sound.muted, false);
  sound.toggleMute();
  assert.equal(storage.getItem(SOUND_KEY), '{"muted":true}');
  assert.deepEqual([...storage.m.keys()], [SOUND_KEY], 'only the sound key was written (the pet save and its version are untouched)');
  assert.equal(soundWith({ storage }).sound.muted, true, 'a later visit starts muted');
  sound.toggleMute();
  assert.equal(storage.getItem(SOUND_KEY), '{"muted":false}');
  assert.equal(soundWith({ storage }).sound.muted, false);
  assert.equal(loadMuted(null), false);
  for (const junk of [null, undefined, '', 'x', '{', '[]', 'null', '0', 'true', '"muted"', '{}', '{"muted":"true"}', '{"muted":1}', '{"muted":null}', '[true]', '{"muted":false}']) {
    assert.equal(loadMuted({ getItem: () => junk }), false, `junk ${junk}`);
  }
  assert.equal(loadMuted({ getItem() { throw new Error('blocked'); } }), false);
  assert.equal(saveMuted({ setItem() { throw new Error('full'); } }, true), false);
  assert.equal(saveMuted(null, true), false);
  assert.equal(saveMuted(storage, 'yes'), true);
  assert.equal(storage.getItem(SOUND_KEY), '{"muted":false}', 'only a real true mutes');
});

test('layout: the speaker is a control >= ts with its own id, inside the canvas, clear of everything, in the same three places as the shop button', () => {
  const seen = new Set();
  for (const s of SHOP_SWEEP) {
    const l = layout(s);
    const b = l.sound;
    assert.equal(b.id, 'sound');
    assert.ok(b.w >= s.ts - 1e-9 && b.h >= s.ts - 1e-9, `speaker ${b.w}x${b.h} at ${tag(s)}`);
    assert.ok(inside(b, s.bottom) && b.x + b.w <= l.right + 1e-9, `speaker outside or past the page buttons at ${tag(s)}`);
    for (const [name, other] of [...l.rooms.map((r) => [r.id, r]), ['shop', l.shop], ['hearts', l.hearts], ['panel', l.panel], ['hint', l.hint], ['status', l.status], ['stage', l.stage], ['object', l.object], ['reset', l.reset], ['toast', l.toast], ['pet', l.pet.rect]]) {
      assert.ok(!overlap(b, other), `speaker overlaps ${name} at ${tag(s)}`);
    }
    assert.ok(l.toast.w > 60 && l.reset.w >= s.ts - 1e-9 && inside(l.reset, s.bottom), `toast ${l.toast.w} or reset ${l.reset.w} at ${tag(s)}`);
    assert.ok(l.panel.y + l.panel.h <= l.reset.y + 8 + 1e-9 && l.hint.y + l.hint.h <= l.reset.y + 1e-9, `left column at ${tag(s)}`);
    seen.add(b.y === l.rooms[0].y ? 'bar' : b.y === l.reset.y ? 'bottom' : 'under');
    if (b.y === l.rooms[0].y) assert.ok(Math.abs(b.x + b.w + 8 - l.shop.x) < 1e-9, `the speaker touches the shop button at ${tag(s)}`);
    const list = controlsOf(l);
    assert.ok(list.some((c) => c.id === 'sound'));
    assert.equal(hitTarget(l, { x: b.x + b.w / 2, y: b.y + b.h / 2 }), 'sound', tag(s));
  }
  assert.ok(seen.has('bar') && seen.has('bottom'), `the sweep uses the bar and the bottom row (${[...seen]})`);
  const wide = layout({ ts: 44, right: 960, bottom: 0, room: 'sala' });
  assert.equal(wide.sound.y, wide.rooms[0].y, 'at the usual size the speaker is on the bar, next to the shop button');
  assert.equal(wide.reset.w, 220, 'the reset button keeps its width when nothing is pushed down');
  assert.equal(wide.labels, true, 'the room names still show at the usual size');
});

test('sound: M and the speaker are wired, named in the help text (es and en) and in the README, with their own strings', () => {
  const main = readFileSync(new URL('../src/game/pet-home/main.js', import.meta.url), 'utf8');
  assert.match(main, /k === 'm'/, 'the M key');
  assert.match(main, /id === 'sound'/, 'the speaker button');
  assert.match(main, /createSound\(/);
  assert.match(main, /sound\.unlock\(\)/, 'the audio is unlocked by a gesture');
  for (const lang of [petStrings.es, petStrings.en]) {
    assert.match(lang.controls, /\bM\b/);
    assert.ok(lang.game.soundOn && lang.game.soundOff && lang.game.soundHint && lang.game.soundHintTouch);
    assert.notEqual(lang.game.soundOn, lang.game.soundOff);
  }
  assert.match(petStrings.es.controlsTouch, /parlante/);
  assert.match(petStrings.en.controlsTouch, /speaker/);
  const l = layout({ ts: 44, right: 576, bottom: 0, room: 'sala' });
  for (const g of [S, SM, SEN]) {
    for (const key of ['soundOn', 'soundOff']) for (const hint of [g.soundHint, g.soundHintTouch]) {
      const f = fitText(`${g[key]}. ${hint}`, l.toast.w, l.toast.h, 18);
      assert.ok(f.lines.length * f.size * 1.2 <= l.toast.h + 1e-9 && f.size >= 11, `sound toast does not fit: ${g[key]}. ${hint}`);
    }
  }
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /barbie-games-pet-sound/);
  assert.match(readme, /Casa de Patitas[\s\S]*?\bM\b[\s\S]*?speaker|speaker[\s\S]*?\bM\b/);
});

// =====================================================================================================================
// T39 (loop pass 4): the daily gift with a gentle streak. gift.js (pure, injected clock), the optional `gift` of the save, the gift
// button of the layout, the wiring (G key, tap) and the strings. Written before the code.
// =====================================================================================================================
import {
  giftDay, giftStatus, claimGift, giftHearts, giftOf, isDayKey, GIFT_BASE, GIFT_BONUS, GIFT_BONUS_EVERY, GIFT_EXTRA_MAX, GIFT_STREAK_MAX,
} from '../src/game/pet-home/gift.js';
import { HEARTS_MAX } from '../src/game/pet-home/data.js';

const withGift = (s, day, streak) => ({ ...s, gift: { day, streak } });
const dayAt = (n) => dayKey(at(n, 12), TZ); // the local key of day n after 2026-01-05

test('gift: the table of hearts: 3, 3, 4, 4, 4, 4 and a 6-heart bonus on every 7th day (tuned from 3..7 + 10, see the economy test)', () => {
  assert.deepEqual([GIFT_BASE, GIFT_EXTRA_MAX, GIFT_BONUS, GIFT_BONUS_EVERY, GIFT_STREAK_MAX], [3, 1, 6, 7, 9999]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 21, 700].map(giftHearts), [3, 3, 4, 4, 4, 4, 10, 4, 4, 4, 10, 10, 10]);
  for (const bad of [0, -3, NaN, undefined, null, '4', Infinity]) assert.equal(giftHearts(bad), 3, `${bad} reads as day 1`);
  assert.equal(giftHearts(2.9), giftHearts(2));
});

test('giftDay is the local day key of logic.js (the one of the care days), at midnight and one tick either side', () => {
  assert.equal(giftDay(at(0, 23, 59) + 59999, TZ), '2026-01-05');
  assert.equal(giftDay(at(1, 0), TZ), '2026-01-06');
  assert.equal(giftDay(at(1, 0) - 1, TZ), '2026-01-05');
  for (const t of [at(0, 0), at(0, 12), at(3, 23, 59), at(40, 0, 1)]) assert.equal(giftDay(t, TZ), dayKey(t, TZ));
  assert.equal(typeof giftDay(at(0, 12)), 'string'); // the machine zone by default
  assert.equal(giftDay(NaN, TZ), null);
  assert.equal(giftDay('x', TZ), null);
});

test('giftDay across a daylight saving change: consecutive local days stay consecutive keys (23 h and 25 h days)', () => {
  const was = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York'; // 2026-03-08 has 23 h, 2026-11-01 has 25 h
    const keys = [];
    for (let d = 0; d < 4; d += 1) keys.push(giftDay(Date.UTC(2026, 2, 7 + d, 12), undefined));
    assert.deepEqual(keys, ['2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10']);
    assert.equal(giftDay(Date.UTC(2026, 2, 8, 4, 59), undefined), '2026-03-07'); // 23:59 EST
    assert.equal(giftDay(Date.UTC(2026, 2, 8, 5, 0), undefined), '2026-03-08'); // 00:00 EST
    assert.equal(giftDay(Date.UTC(2026, 2, 9, 3, 59), undefined), '2026-03-08'); // 23:59 EDT: the day was only 23 h long
    assert.equal(giftDay(Date.UTC(2026, 2, 9, 4, 0), undefined), '2026-03-09');
    assert.equal(giftDay(Date.UTC(2026, 10, 2, 4, 59), undefined), '2026-11-01'); // the 25 h day ends at 23:59 EST
    assert.equal(giftDay(Date.UTC(2026, 10, 2, 5, 0), undefined), '2026-11-02');
    // a claim every local evening across the spring change is a streak without a gap
    let s = fresh(Date.UTC(2026, 2, 7, 12));
    const seen = [];
    for (let d = 0; d < 4; d += 1) { const r = claimGift(s, Date.UTC(2026, 2, 8 + d - 1, 23, 30)); s = r.state; seen.push(r.streak); }
    assert.deepEqual(seen, [1, 2, 3, 4]);
  } finally {
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
  }
});

test('giftStatus: the first ever gift is ready, day 1, 3 hearts; nothing is changed or read from the clock', () => {
  const s = deepFreeze(fresh(at(0, 12)));
  assert.deepEqual(giftStatus(s, at(0, 12), opts), { ready: true, streak: 0, nextStreak: 1, hearts: 3 });
  assert.deepEqual(giftStatus({}, at(0, 12), opts), { ready: true, streak: 0, nextStreak: 1, hearts: 3 }); // not even a pet
  assert.deepEqual(giftStatus(null, at(0, 12), opts), { ready: true, streak: 0, nextStreak: 1, hearts: 3 });
});

test('claimGift: the first claim gives 3 hearts and streak 1, never mutates, and a repeat the same local day is refused as "already"', () => {
  const s = deepFreeze({ ...fresh(at(0, 8)), hearts: 5 });
  const r = claimGift(s, at(0, 9), opts);
  assert.deepEqual([r.ok, r.hearts, r.streak, r.reason], [true, 3, 1, null]);
  assert.deepEqual([r.state.hearts, r.state.gift], [8, { day: '2026-01-05', streak: 1 }]);
  assert.equal(s.gift, undefined);
  assert.equal(r.state.owned.length, 0);
  const again = claimGift(r.state, at(0, 9, 1), opts);
  assert.deepEqual([again.ok, again.hearts, again.streak, again.reason], [false, 0, 1, 'already']);
  assert.equal(again.state, r.state, 'a refusal returns the SAME state');
  for (let i = 0; i < 20; i += 1) assert.equal(claimGift(again.state, at(0, 10 + (i % 13), i), opts).state, r.state, 'idempotent on repeat taps');
  assert.deepEqual(giftStatus(r.state, at(0, 23, 59), opts), { ready: false, streak: 1, nextStreak: 2, hearts: 3 });
});

test('claimGift: it can be claimed at any hour, asleep or not, and the pet is untouched', () => {
  for (const [h, m] of [[0, 5], [3, 0], [6, 59], [12, 0], [23, 59]]) {
    const s = fresh(at(0, h, m));
    const r = claimGift(s, at(0, h, m), opts);
    assert.equal(r.ok, true, `${h}:${m}`);
    assert.deepEqual({ ...r.state, hearts: 0, gift: undefined }, { ...s, gift: undefined }, 'only the hearts and the gift change');
  }
  const sleeping = { ...fresh(at(0, 23)), asleep: true };
  assert.equal(sleeping.asleep, true);
  assert.equal(claimGift(sleeping, at(0, 23), opts).ok, true);
});

test('the streak grows one a day on consecutive local days and the hearts follow the table (3 3 4 4 4 4 10, then 4 ... 10 on day 14)', () => {
  let s = fresh(at(0, 12));
  const got = [];
  const hearts = [];
  for (let d = 0; d < 15; d += 1) {
    const r = claimGift(s, at(d, d % 2 ? 23 : 0, d % 2 ? 59 : 1), opts); // a claim at 00:01 one day, at 23:59 the next: still one a day
    assert.equal(r.ok, true, `day ${d}`);
    s = r.state;
    got.push(r.streak);
    hearts.push(r.hearts);
  }
  assert.deepEqual(got, Array.from({ length: 15 }, (_, i) => i + 1));
  assert.deepEqual(hearts, [3, 3, 4, 4, 4, 4, 10, 4, 4, 4, 4, 4, 4, 10, 4]);
  assert.equal(s.hearts, hearts.reduce((a, b) => a + b, 0));
  assert.equal(hearts[6], 10, 'day 7 has the bonus');
  assert.equal(hearts[13], 10, 'day 14 has the bonus');
});

test('a missed day is soft: the streak becomes max(1, half of it); after 1, 2 and 10 missed days, and it never takes hearts or touches the pet', () => {
  const table = [[1, 1], [2, 1], [3, 1], [4, 2], [7, 3], [10, 5], [31, 15], [9999, 4999]];
  for (const missed of [1, 2, 10]) for (const [streak, soft] of table) {
    const s = { ...withGift(fresh(at(0, 12)), dayAt(0), streak), hearts: 40 };
    const day = 1 + missed; // `missed` whole days without a claim
    const st = giftStatus(s, at(day, 12), opts);
    assert.deepEqual([st.ready, st.streak, st.nextStreak], [true, streak, soft], `missed ${missed}, streak ${streak}`);
    const r = claimGift(s, at(day, 12), opts);
    assert.deepEqual([r.ok, r.streak, r.state.gift], [true, soft, { day: dayAt(day), streak: soft }]);
    assert.ok(r.hearts >= 3 && r.state.hearts === 40 + r.hearts, 'hearts only ever go up');
    assert.deepEqual({ ...r.state, hearts: 0, gift: 0 }, { ...s, hearts: 0, gift: 0 }, 'nothing else changes');
  }
  // the very next day keeps the streak (no miss)
  assert.equal(claimGift(withGift(fresh(at(0, 12)), dayAt(0), 5), at(1, 12), opts).streak, 6);
  // a week away and back: streak 8 halves to 4, and a day-7 bonus is earned at the new count, not at the old one
  const back = claimGift(withGift(fresh(at(0, 12)), dayAt(0), 8), at(8, 12), opts);
  assert.deepEqual([back.streak, back.hearts], [4, 4]);
});

test('hearts add through the cap: the number reported is what was really added, and a full counter still keeps the streak', () => {
  const s = { ...withGift(fresh(at(0, 12)), dayAt(0), 6), hearts: HEARTS_MAX - 2 }; // day 7 would give 10
  const r = claimGift(s, at(1, 12), opts);
  assert.deepEqual([r.ok, r.streak, r.hearts, r.state.hearts], [true, 7, 2, HEARTS_MAX]);
  const full = claimGift({ ...s, hearts: HEARTS_MAX }, at(1, 12), opts);
  assert.deepEqual([full.ok, full.streak, full.hearts, full.state.hearts, full.state.gift.streak], [true, 7, 0, HEARTS_MAX, 7]);
  assert.equal(giftStatus({ ...s, hearts: HEARTS_MAX }, at(1, 12), opts).hearts, 10, 'the status shows the table; the claim reports what was added');
});

test('a clock moved back never allows a second claim in the same day, nor a negative anything', () => {
  const s0 = withGift(fresh(at(5, 12)), dayAt(5), 4);
  for (const t of [at(5, 0), at(4, 12), at(0, 12), at(-30, 12), 0, -1e12]) {
    const st = giftStatus(s0, t, opts);
    assert.equal(st.ready, false, `a clock at ${t}`);
    assert.ok(st.streak === 4 && st.nextStreak === 5 && st.hearts >= 0);
    const r = claimGift(s0, t, opts);
    assert.deepEqual([r.ok, r.hearts, r.streak, r.reason], [false, 0, 4, 'already']);
    assert.equal(r.state, s0);
  }
  // claim, set the clock back a day, claim again: refused; set it forward again: the next day is the normal next day
  const a = claimGift(fresh(at(10, 12)), at(10, 12), opts).state;
  assert.equal(claimGift(a, at(9, 12), opts).ok, false);
  assert.equal(claimGift(a, at(11, 12), opts).streak, 2);
  // a clock far in the future then back: the claim of that future day blocks the real days until they catch up (nothing is ever given twice)
  const future = claimGift(a, at(50, 12), opts).state;
  assert.equal(claimGift(future, at(11, 12), opts).ok, false);
  assert.equal(giftStatus(future, at(11, 12), opts).ready, false);
});

test('giftStatus after a claim: not ready, tomorrow is streak + 1 with the hearts of that day', () => {
  const s = withGift(fresh(at(0, 12)), dayAt(0), 6);
  assert.deepEqual(giftStatus(s, at(0, 20), opts), { ready: false, streak: 6, nextStreak: 7, hearts: 10 });
  assert.deepEqual(giftStatus(withGift(s, dayAt(0), 1), at(0, 20), opts), { ready: false, streak: 1, nextStreak: 2, hearts: 3 });
});

test('giftOf reads only a real day with a streak 1..9999 (floor); isDayKey is a real calendar day', () => {
  assert.deepEqual(giftOf({ day: '2026-01-05', streak: 3.9 }), { day: '2026-01-05', streak: 3 });
  assert.deepEqual(giftOf({ day: '2026-01-05', streak: 0 }), { day: '2026-01-05', streak: 1 });
  assert.deepEqual(giftOf({ day: '2026-01-05', streak: -4 }), { day: '2026-01-05', streak: 1 });
  assert.deepEqual(giftOf({ day: '2026-01-05', streak: 1e9 }), { day: '2026-01-05', streak: 9999 });
  for (const bad of [null, undefined, 3, 'x', [], {}, { day: '2026-02-30', streak: 2 }, { day: '2026-1-5', streak: 2 }, { day: 20260105, streak: 2 }, { day: '2026-01-05', streak: NaN }, { day: '2026-01-05' }, { day: '2026-01-05', streak: '3' }]) assert.equal(giftOf(bad), null, JSON.stringify(bad));
  assert.deepEqual([isDayKey('2026-02-28'), isDayKey('2028-02-29'), isDayKey('2026-02-29'), isDayKey('2026-13-01'), isDayKey(' 2026-01-01'), isDayKey(5)], [true, true, false, false, false, false]);
});

test('save: gift round trips, an absent gift stays absent (the exact v0.13.0 shape and the shop-era shape load with none), VERSION stays 1', () => {
  assert.equal(VERSION, 1);
  const now = at(3, 12);
  const st = memoryStorage();
  const api = createSave(st);
  const s = { ...fresh(now), hearts: 9, owned: ['sala:plant'] };
  api.save(s);
  assert.equal('gift' in JSON.parse(st.m.get(KEY)), false, 'no gift written until one is claimed');
  assert.equal('gift' in createSave(st).load(now), false);
  const claimed = claimGift(s, now, opts).state;
  api.save(claimed);
  const raw = JSON.parse(st.m.get(KEY));
  assert.deepEqual([raw.v, raw.gift], [1, { day: dayAt(3), streak: 1 }]);
  assert.deepEqual(createSave(st).load(now).gift, { day: dayAt(3), streak: 1 });
  assert.deepEqual(parseSave(JSON.stringify(raw), now).gift, { day: dayAt(3), streak: 1 });
  // the exact v0.13.0 save and the shop-era one (with `owned`) are loaded with no gift and nothing else different
  const v013 = {
    v: 1, dog: 'lula', name: 'Estrella', needs: { food: 61.5, play: 40, sleep: 88, clean: 72.25, love: 55 }, asleep: false, sleepSince: null,
    awakeOverride: false, lastSeen: at(2, 11), bornAt: at(0, 10), hearts: 37, careDays: ['2026-01-05', '2026-01-06', '2026-01-08'], cooldowns: {},
    stats: { actions: 41, wakes: 2, todayKey: '2026-01-10', todayCount: 6 },
  };
  const shopEra = { ...v013, owned: ['sala:plant', 'bano:duck'] };
  for (const [save, owned] of [[v013, []], [shopEra, ['sala:plant', 'bano:duck']]]) {
    const store = memoryStorage();
    store.setItem(KEY, JSON.stringify(save));
    const loaded = createSave(store).load(now);
    assert.equal('gift' in loaded, false);
    assert.deepEqual(loaded.owned, owned);
    assert.equal(loaded.hearts, 37);
    assert.equal(giftStatus(loaded, now, opts).ready, true, 'an old save has its first gift waiting');
    assert.equal('gift' in parseSave(JSON.stringify(save), now), false);
  }
});

test('save: a gift day in the future beyond tomorrow (a clock jump) is dropped; today, yesterday and tomorrow are kept', () => {
  const now = at(20, 12);
  const mk = (day) => sanitize({ v: 1, needs: {}, gift: { day, streak: 5 } }, now);
  assert.ok(mk(dayKey(now)).gift && mk(dayKey(now - DAY)).gift && mk(dayKey(now + DAY)).gift);
  assert.equal('gift' in mk(dayKey(now + 3 * DAY)), false);
  assert.equal('gift' in mk('2999-01-01'), false);
  assert.deepEqual(mk('2001-01-01').gift, { day: '2001-01-01', streak: 5 }, 'an old day is a missed streak, not junk');
});

test('save: gift is sanitized over a thousand random junk values (a bad day is dropped, the streak is 1..9999) and never touches the rest', () => {
  const now = at(0, 12);
  let seed = 98765;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const junk = () => pick([
    () => rnd() * 1e12, () => -rnd() * 1e6, () => NaN, () => Infinity, () => null, () => undefined, () => true, () => '', () => '2026-01-05', () => '2026-02-30', () => 'x'.repeat(Math.floor(rnd() * 3000)),
    () => ({ day: '2026-01-05' }), () => [], () => [1, 2], () => '__proto__', () => '2026-01-0' + Math.floor(rnd() * 10), () => '2026-' + Math.floor(rnd() * 20) + '-01',
  ])();
  for (let i = 0; i < 1000; i += 1) {
    const value = pick([() => junk(), () => ({ day: junk(), streak: junk() }), () => ({ day: '2026-01-04', streak: junk() }), () => ({ day: junk(), streak: 4 }), () => ({ __proto__: { day: '2026-01-05', streak: 2 } })])();
    const out = sanitize({ v: 1, needs: {}, hearts: 12, gift: value }, now);
    assert.equal(out.hearts, 12);
    if ('gift' in out) {
      assert.ok(isDayKey(out.gift.day), `case ${i}: ${JSON.stringify(out.gift)}`);
      assert.ok(Number.isInteger(out.gift.streak) && out.gift.streak >= 1 && out.gift.streak <= 9999, `case ${i}`);
      assert.deepEqual(Object.keys(out.gift).sort(), ['day', 'streak']);
      assert.deepEqual(sanitize({ v: 1, needs: {}, gift: out.gift }, now).gift, out.gift, 'idempotent');
    }
    const st = giftStatus(out, now, opts); // whatever survives, the status is sane
    assert.ok(Number.isInteger(st.streak) && st.streak >= 0 && st.nextStreak >= 1 && st.hearts >= 3);
  }
});

test('adopt and reset keep the gift and the streak (they are the player\'s, like the house); a plain new pet has none', () => {
  const now = at(4, 12);
  const s = { ...claimGift(fresh(now), now, opts).state, owned: ['sala:plant'], hearts: 20 };
  const other = adopt(s, 'milo', now, opts);
  assert.deepEqual(other.gift, s.gift);
  assert.deepEqual([other.hearts, other.owned], [0, ['sala:plant']]);
  assert.notEqual(other.gift, s.gift, 'a copy, not the same object');
  assert.equal('gift' in adopt(fresh(now), 'lula', now, opts), false);
  assert.equal('gift' in newPet({ now }), false);
  const st = memoryStorage();
  const api = createSave(st);
  api.save(s);
  assert.deepEqual(api.reset('lula', now).gift, s.gift);
  assert.deepEqual(JSON.parse(st.m.get(KEY)).gift, s.gift);
  // and the claim of the same day is still refused for the new pet
  assert.equal(claimGift(adopt(s, 'milo', now, opts), now, opts).ok, false);
});

test('the care rules keep the gift untouched (act, advance, wake, toBed copy the state)', () => {
  const now = at(2, 12);
  let s = claimGift(fresh(now), now, opts).state;
  s = advance(s, now + 3 * HOUR, opts).state;
  s = act(withNeeds(s, { food: 20 }), 'feed', now + 3 * HOUR, opts).state;
  s = toBed(s, now + 3 * HOUR);
  assert.deepEqual(s.gift, { day: dayAt(2), streak: 1 });
});

test('ECONOMY: the gift is about a quarter to a third of the care hearts at streak 1-3 and never dominates, even for a streak that never breaks', () => {
  const rows = [];
  for (const care of [9, 11, 13]) {
    const pct = [1, 2, 3].map((n) => Math.round((100 * giftHearts(n)) / care));
    rows.push(`care ${care}/day: streak 1-3 = ${[1, 2, 3].map(giftHearts).join(',')} hearts = ${pct.join('%, ')}%`);
    for (const p of pct) assert.ok(p >= 20 && p <= 45, `${care}: ${pct}`);
  }
  for (const [from, to, max] of [[1, 7, 0.55], [8, 14, 0.55], [1, 365, 0.55]]) {
    let sum = 0;
    for (let n = from; n <= to; n += 1) sum += giftHearts(n);
    const perDay = sum / (to - from + 1);
    rows.push(`streak ${from}-${to}: ${perDay.toFixed(2)} hearts a day = ${Math.round((100 * perDay) / 11)}% of care (11/day)`);
    assert.ok(perDay / 9 <= max + 1e-9 && perDay >= 3, `${from}-${to}: ${perDay}`);
  }
  console.log('GIFT ECONOMY\n  ' + rows.join('\n  '));
  // the shop (168 hearts for the 12 items) still needs most of two weeks of care with the gift added on a perfect streak
  let hearts = 0;
  let days = 0;
  while (hearts < 168) { days += 1; hearts += 11 + giftHearts(days); }
  assert.ok(days >= 9 && days <= 14, `${days} days to buy the whole house with a perfect streak`);
});

// ---- the gift button in the layout ----
const GIFT_SWEEP = [];
for (const ts of [44, 52, 60, 80, 100, 118, 132]) for (const right of [960, 940, 850, 840, 580, 576]) for (const bottom of [0, 20, 28]) for (const room of ROOMS) GIFT_SWEEP.push({ ts, right, bottom, room });

test('layout: without a ready gift the layout is exactly the old one (no gift rect, no control), for every size of the sweep', () => {
  for (const s of GIFT_SWEEP) {
    const plain = layout(s);
    assert.equal(plain.gift, null, tag(s));
    assert.deepEqual(layout({ ...s, gift: false }), plain, tag(s));
    assert.equal(controlsOf(plain).some((c) => c.id === 'gift'), false);
  }
});

test('layout: the gift button (only when ready) is >= ts, inside the canvas, clear of every other rect and of the page buttons at every size', () => {
  const where = new Set();
  for (const s of GIFT_SWEEP) {
    const l = layout({ ...s, gift: true });
    const g = l.gift;
    assert.ok(g && g.id === 'gift', tag(s));
    assert.ok(g.w >= s.ts - 1e-9 && g.h >= s.ts - 1e-9, `gift ${g.w}x${g.h} at ${tag(s)}`);
    assert.ok(inside(g, s.bottom), `gift outside at ${tag(s)}`);
    assert.ok(g.x + g.w <= l.right + 1e-9, `gift passes the page buttons at ${tag(s)}`);
    for (const [name, other] of [...l.rooms.map((r) => [r.id, r]), ['hearts', l.hearts], ['shop', l.shop], ['sound', l.sound], ['panel', l.panel], ['hint', l.hint], ['status', l.status], ['stage', l.stage], ['object', l.object], ['reset', l.reset], ['toast', l.toast], ['pet', l.pet.rect]]) {
      assert.ok(!overlap(g, other), `gift overlaps ${name} at ${tag(s)}`);
    }
    // everything else still holds with the gift in place
    for (const [a, b] of [[l.shop, l.sound], [l.shop, l.hearts], [l.sound, l.hearts], [l.reset, l.shop], [l.reset, l.sound], [l.toast, l.shop], [l.toast, l.sound], [l.toast, l.reset]]) assert.ok(!overlap(a, b), `${JSON.stringify(a)} ${JSON.stringify(b)} at ${tag(s)}`);
    for (const r of [...l.rooms, l.hearts, l.shop, l.sound, l.reset, l.toast]) assert.ok(inside(r, s.bottom) && r.x + r.w <= l.right + 1e-9, `${r.id ?? ''} at ${tag(s)}`);
    assert.ok(l.toast.w >= 0 && l.toast.w === l.toast.w, `toast width at ${tag(s)}`);
    assert.ok(l.panel.y + l.panel.h <= l.reset.y + 8 + 1e-9 && l.hint.y + l.hint.h <= l.reset.y + 1e-9, `left column at ${tag(s)}`);
    where.add(g.y === l.rooms[0].y ? 'bar' : g.y === l.reset.y ? 'bottom' : 'under');
    // the controls list has it once, after the shop and the speaker, in the focus order
    const ids = controlsOf(l).map((c) => c.id);
    assert.equal(ids.filter((id) => id === 'gift').length, 1);
    assert.ok(ids.indexOf('gift') > ids.indexOf('sound'), tag(s));
    assert.equal(hitTarget(l, { x: g.x + g.w / 2, y: g.y + g.h / 2 }), 'gift', `a tap on the gift at ${tag(s)}`);
    // the old controls are where they were without the gift (the room bar, the hearts, the shop, the reset button keep their place)
    const old = layout(s);
    assert.deepEqual([l.rooms, l.hearts, l.panel, l.hint, l.stage, l.status, l.object, l.pet], [old.rooms, old.hearts, old.panel, old.hint, old.stage, old.status, old.object, old.pet], `the layout moved at ${tag(s)}`);
    if (old.shop.y !== old.reset.y) assert.deepEqual(l.shop, old.shop, `the shop button moved at ${tag(s)}`); // (in the bottom row it follows the reset button, which gives width up)
  }
  assert.ok(where.has('bar') && where.has('bottom'), `the sweep uses the bar and the bottom row (${[...where]})`);
});

test('layout: the gift sits next to the hearts and the shop on the bar when the room bar leaves room, else under the bar or in the bottom row', () => {
  const wide = layout({ ts: 44, right: 960, bottom: 0, room: 'sala', gift: true });
  assert.equal(wide.gift.y, wide.rooms[0].y);
  assert.ok(wide.gift.x + wide.gift.w <= wide.sound.x, 'left of the speaker');
  assert.equal(wide.sound.x, layout({ ts: 44, right: 960, bottom: 0, room: 'sala' }).sound.x, 'the speaker does not move');
  const tight = layout({ ts: 118, right: 576, bottom: 28, room: 'sala', gift: true });
  assert.equal(tight.gift.y, tight.reset.y, 'in the bottom row after the reset button');
});

test('strings: the gift lines exist in es and en with the same keys; the touch hint names no key; the bubble fits its box', () => {
  for (const lang of [petStrings.es, petStrings.en]) {
    const g = lang.game.gift;
    for (const key of ['open', 'got', 'next', 'hint', 'hintTouch']) assert.equal(typeof g[key], 'string', key);
    assert.match(g.got, /\{n\}/);
    assert.match(g.got, /\{k\}/);
    assert.match(g.next, /\{k\}/);
    assert.doesNotMatch(g.hintTouch, /\b(G|Enter|Space|Espacio|tecla|key)\b/);
    assert.match(g.hint, /\bG\b/);
    assert.match(lang.controls, /\bG\b/);
    assert.match(lang.controlsTouch, /regalo|gift/i);
  }
  assert.equal(petStrings.es.game.gift.got, '+{n}, racha {k}');
  assert.equal(petStrings.en.game.gift.got, '+{n}, streak {k}');
  const l = layout({ ts: 44, right: 576, bottom: 0, room: 'sala' });
  for (const g of [S, SM, SEN]) {
    const bubble = fill(g.gift.got, { n: 17, k: 9999 });
    assert.ok(estimateTextWidth(bubble, 22) <= 300, bubble);
    const f = fitText(fill(g.gift.next, { k: 9999 }), l.hint.w, l.hint.h, 15);
    assert.ok(f.lines.length * f.size * 1.2 <= l.hint.h + 1e-9 && f.size >= 11, `the hint does not fit: ${g.gift.next}`);
    for (const t of [g.gift.hint, g.gift.hintTouch]) {
      const h = fitText(t, l.hint.w, l.hint.h, 15);
      assert.ok(h.lines.length * h.size * 1.2 <= l.hint.h + 1e-9 && h.size >= 11, `the hint does not fit: ${t}`);
    }
  }
  assert.deepEqual(Object.keys(petStrings.es.game.gift).sort(), Object.keys(petStrings.en.game.gift).sort());
});

test('gift wiring in main.js: the G key and a tap on the button claim through claimGift, reuse the existing cues, honour reduced motion, never auto-claim on load', () => {
  const main = readFileSync(new URL('../src/game/pet-home/main.js', import.meta.url), 'utf8');
  assert.match(main, /from '\.\/gift\.js'/);
  assert.match(main, /k === 'g'/, 'the G key');
  assert.match(main, /id === 'gift'/, 'the button');
  assert.match(main, /claimGift\(/);
  assert.match(main, /giftStatus\(/);
  assert.match(main, /gift: ui\.giftReady|gift: giftReady/, 'the layout is asked for the button only when it is ready');
  assert.match(main, /sound\.play\('goal'|sound\.play\('buy'/, 'an existing cue');
  const cues = [...main.matchAll(/sound\.play\('([a-zA-Z]+)'/g)].map((m) => m[1]);
  for (const cue of cues) assert.ok(CUE_NAMES.includes(cue), `unknown cue ${cue}`);
  assert.equal(main.match(/claimGift\(/g).length, 1, 'one place claims: the player');
  const loadPart = main.slice(main.indexOf('const t0 = Date.now()'), main.indexOf('const ui = {'));
  assert.doesNotMatch(loadPart, /claimGift/, 'no claim while loading');
  assert.match(main, /reduced/);
  for (const lang of [petStrings.es, petStrings.en]) assert.ok(lang.game.gift.open);
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /daily gift/i);
  assert.match(readme, /gift\.js/);
});

test('a tab knows when another one saved the pet, and nothing else counts as a change', () => {
  const st = memoryStorage();
  const now = 1_700_000_000_000;
  const a = createSave(st);
  const b = createSave(st);
  a.load(now);
  assert.equal(a.changed(now), false, 'nothing stored');
  b.save({ ...fresh(now), hearts: 7 });
  assert.equal(a.changed(now), true);
  assert.equal(b.changed(now), false, 'its own write');
  assert.equal(a.load(now).hearts, 7);
  assert.equal(a.changed(now), false);
  st.setItem(KEY, '{broken');
  assert.equal(a.changed(now), false, 'a damaged save never replaces the pet in memory');
  st.m.delete(KEY);
  assert.equal(a.changed(now), false, 'nor does an erased one');
  assert.equal(createSave(null).changed(now), false);
});

test('rig: closed eyes have the colour of the fur around them: Chapó a dark lid with a light line, the others their fur and a dark line', async () => {
  const { characters } = await import('../src/game/characters/index.js');
  const inks = (dog) => { // every plain colour the sleeping drawing uses
    const seen = new Set();
    const g = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; if (typeof v === 'string') seen.add(`${k} ${v}`); return true; } });
    createRig({ makeCanvas: () => ({ getContext: () => g }) }).drawPet(g, { dog, look: {}, pose: 'sleep', t: 1, stage: 'adulta', reduced: true }, 300, 400, 90);
    return seen;
  };
  const chapo = characters.get('chapo').palette;
  assert.ok(inks('chapo').has(`fillStyle ${chapo.lid}`) && inks('chapo').has(`strokeStyle ${chapo.lidLine}`));
  assert.ok(!inks('chapo').has(`fillStyle ${chapo.fur}`), 'no tan patch on the mask');
  assert.ok(inks('michi').has(`fillStyle ${characters.get('michi').palette.fur}`) && inks('michi').has('strokeStyle #2a1a24'));
});

test('rig: Barbie winks for a moment while she idles or begs, never under reduced motion; the others do not', async () => {
  const { SHEETS } = await import('../src/game/pets/sheet.js');
  const { WINK_EVERY, WINK_FOR } = await import('../src/game/dog.js');
  const cellAt = (dog, t, opts = {}) => { // which cell of the sheet a fresh rig paints
    const stats = newStats();
    const sheet = { sheet: true };
    const rig = createRig({ makeCanvas: fakeCanvasMaker(stats).makeCanvas, art: () => sheet });
    rig.drawPet(fakeCtx(stats), { dog, look: {}, pose: 'idle', stage: 'adulta', t, ...opts }, 300, 400, 90);
    const [, , sx, sy] = stats.calls.find((c) => c[0] === 'drawImage' && c[1] === sheet);
    const { cell, cols, poses } = SHEETS[dog];
    return Object.keys(poses).find((k) => poses[k].cell === (sy / cell) * cols + sx / cell);
  };
  const during = WINK_EVERY - WINK_FOR / 2;
  assert.equal(cellAt('barbie', during), 'idleWink');
  assert.equal(cellAt('barbie', 1), 'idle');
  assert.equal(cellAt('barbie', during, { pose: 'beg' }), 'begWink');
  assert.equal(cellAt('barbie', during, { reduced: true }), 'idle');
  assert.notEqual(cellAt('barbie', during, { pose: 'sad' }), 'idleWink');
  for (const id of ['milo', 'lula', 'michi', 'chapo']) assert.equal(cellAt(id, during), 'idle', id);
});

test('rig: every dog is drawn from its sheet once it is there, before that the drawn dog stays', async () => {
  const { artSprite } = await import('../src/game/pet-home/rig.js');
  const { ART } = await import('../src/game/pets/barbie-art.js');
  const { idleWink, begWink, ...shared } = ART.poses; // only Barbie winks
  assert.ok(idleWink && begWink);
  for (const id of ['milo', 'lula', 'michi', 'chapo']) {
    const other = (await import(`../src/game/pets/${id}-art.js`)).ART;
    assert.deepEqual(Object.keys(other.poses), Object.keys(shared));
    assert.deepEqual(Object.keys(other.bows), Object.keys(ART.bows));
  }
  const { LOOK_OPTIONS } = await import('../src/game/look.js');
  for (const pose of POSES) for (const eyes of ['open', 'closed']) assert.ok(ART.poses[artSprite(pose, 1, { eyes })], pose);
  assert.equal(artSprite('idle', 1, { eyes: 'closed' }), 'idleBlink');
  assert.notEqual(artSprite('walk', 0.2), artSprite('walk', 0.6), 'she steps');
  assert.equal(artSprite('walk', 0.2, { reduced: true }), artSprite('walk', 0.6, { reduced: true }));
  assert.deepEqual(Object.keys(ART.bows).sort(), [...LOOK_OPTIONS.bow].sort(), 'a bow for every colour of the wardrobe');

  const stats = newStats();
  const { makeCanvas } = fakeCanvasMaker(stats);
  const ctx = fakeCtx(stats);
  let sheet = null;
  const rig = createRig({ makeCanvas, art: (dog) => (dog === 'lula' ? null : sheet) }); // hers never comes
  const opts = { dog: 'barbie', look: {}, pose: 'idle', t: 1, stage: 'adulta' };
  const uses = () => stats.calls.filter((c) => c[0] === 'drawImage' && c[1] === sheet).length;
  rig.drawPet(ctx, opts, 300, 400, 90);
  sheet = { sheet: true };
  assert.equal(uses(), 0);
  rig.drawPet(ctx, opts, 300, 400, 90);
  assert.equal(uses(), 2, 'her and her bow');
  rig.drawPet(ctx, opts, 300, 400, 90);
  assert.equal(uses(), 2, 'baked once');
  rig.drawPet(ctx, { ...opts, dog: 'lula' }, 300, 400, 90);
  assert.equal(uses(), 2);
  rig.drawPet(ctx, { ...opts, dog: 'milo' }, 300, 400, 90);
  assert.equal(uses(), 4, 'him and his bow tie');
  let frames = 1;
  while (rig.prewarm({ dog: 'barbie', look: {}, stage: 'adulta', r: 90 })) frames += 1;
  assert.ok(frames >= Object.keys(ART.poses).length - 2, 'one sprite per call');
});
