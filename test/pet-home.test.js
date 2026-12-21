import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NEEDS, MAX, FLOOR, WARN_AT, REFUSE_ABOVE, DECAY_PER_HOUR, ASLEEP_DECAY_FACTOR, SLEEP_REFILL_PER_HOUR, CATCHUP_CAP_MS,
  ACTIONS, WAKE_COST_LOVE, STAGES, DEFAULT_NAMES,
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
  assert.deepEqual(p, newPet({ dog: 'lula', now: at(3, 12), tzMin: TZ }));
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
