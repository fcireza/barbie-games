// Casa de Patitas rules (S3-S6). Pure: no DOM, never reads Date.now. Every function takes `now` in ms and returns NEW objects
// (inputs are never mutated; frozen input is fine). The local timezone is the option `tzMin` (minutes EAST of UTC, e.g. -180 for
// Montevideo); when omitted it is `-new Date(now).getTimezoneOffset()`. Callers always `advance` to `now` BEFORE `act`/`wake`/`toBed`.
//
// State (plain data, JSON friendly; the save adds { v: 1 }):
//   { dog, name, needs: { food, play, sleep, clean, love } (each FLOOR..MAX), asleep: boolean, sleepSince: ms|null,
//     awakeOverride: boolean (set by `wake` at night: stays awake until 07:00 or `toBed`), lastSeen: ms, bornAt: ms,
//     hearts, careDays: ['YYYY-MM-DD', ...] (ascending, unique), cooldowns: { feed|play|pet|wash: ms of the last success },
//     stats: { actions, wakes, todayKey: 'YYYY-MM-DD'|null, todayCount },
//     owned: string[] (decor ids bought with hearts, see shop.js; optional: a v0.13.0 save has none and reads as []),
//     gift: { day: 'YYYY-MM-DD', streak } (the daily gift, see gift.js; optional: absent until the first claim; the player's, so `adopt` keeps it),
//     tricks: { sit, paw, spin } (what she learnt, see tricks.js; optional: absent until the first practice; the pet's, so `adopt` drops it),
//     garden: { day: 'YYYY-MM-DD', water } (the flower bed, see garden.js; optional: absent until the first watering; the player's) }
//
// API
//   newPet({ dog, name, now, tzMin, owned, gift, garden }) -> state (unknown dog -> 'barbie'; all needs 100; awake unless it is night; owned [] by
//       default; `gift` is kept as a copy only when it is { day: string, streak: number }, `garden` when { day: string, water: number },
//       else the key is absent)
//   adopt(state, dog, now, { tzMin }) -> a brand new pet that keeps ONLY the house (`owned`: the decor stays, the hearts do not, as the
//       hearts never did) the daily gift with its streak and the flower bed (the player's, like the house); everything else of `state` is dropped
//   localHour(now, tzMin) -> 0 <= hours < 24 (fractional), isNight(now, tzMin) -> 22:00 <= t < 07:00, dayKey(now, tzMin) -> 'YYYY-MM-DD'
//   advance(state, now, { tzMin }) -> { state, summary }. Applies the time from lastSeen to now in segments (<= 15 min, split at
//       22:00 and 07:00 local). At most CATCHUP_CAP_MS is applied: when more passed, the LAST 24 h before `now` are simulated (so the
//       pet is in the right place of the schedule at `now`) and the rest is dropped. now <= lastSeen: nothing changes but lastSeen.
//       At 22:00 the pet falls asleep (unless awakeOverride), at 07:00 it wakes; a pet put to bed by day (`toBed`) wakes alone
//       when sleep is full. Needs stay within FLOOR..MAX.
//       summary = { awayMs, appliedMs, droppedMs, sleptMs, before, after, lowest: needId, wasAsleepAtReturn, stageBefore, stageAfter }
//       (before/after are needs copies; lowest is the lowest need after, ties by NEEDS order).
//   act(state, action, now, { tzMin }) -> { state, ok, reason: null|'cooldown'|'full'|'asleep'|'unknown', gained, heart, careDay,
//       cooldownLeftMs }. action: 'feed'|'play'|'pet'|'wash'. Checked in that order: asleep, cooldown, full (need > REFUSE_ABOVE).
//       On success: need restored (gained = points really added), costs paid (play), +1 heart, cooldown starts (cooldownLeftMs =
//       the action cooldown). careDay is true only when this success made the local day reach CARE_DAY_ACTIONS. A refusal returns
//       the SAME state object, gained 0, heart false, careDay false.
//   canAct(state, action, now, { tzMin }) -> { ok, reason, cooldownLeftMs }: what `act` would answer, without changing anything (the
//       Baño asks it when the sponge first touches the pet, so a clean pet is refused at once and not after 1.5 s of scrubbing)
//   canNap(state) -> { ok, reason: null|'asleep'|'full' }: the bed is refused when she is already asleep, or when sleep is above
//       REFUSE_ABOVE (85: 'no tiene sueño'). Nothing else gates `toBed`, which stays the one function that puts her to bed.
//   wakesIn(state, now, { tzMin }) -> ms until she wakes by herself, or null when she is awake: by day the moment sleep is full
//       (sleep refills SLEEP_REFILL_PER_HOUR); at night 07:00; a nap still going at 22:00 sleeps the whole night.
//   toBed(state, now) -> state (asleep, awakeOverride false)
//   wake(state, now, { tzMin }) -> { state, ok, reason: null|'awake' }. At night: stays awake until 07:00 and costs WAKE_COST_LOVE love
//       (never below FLOOR); by day (a nap) it costs nothing.
//   mood(state) -> 'dormida'|'tristona'|'feliz'|'contenta';  stage(state) -> 'cachorra'|'joven'|'adulta';  careDaysCount(state)
//   warnings(state) -> need ids with value <= WARN_AT, lowest first (ties by NEEDS order)
//   intent(state) -> 'sleep' | a need id (the lowest one at or under WARN_AT: the pet "seeks" it) | 'idle'. Data for the view's own
//       behaviour (wander, walk to the bowl...); this module has no behaviour.
//   cooldownLeft(state, action, now) -> ms left (0..cooldownMs; a clock set back never gives more than the cooldown)
//   nextWarningIn(state, now, { tzMin }) -> ms until some need first reaches WARN_AT following the real schedule (night included),
//       or null when one already is, the pet is asleep, or none does within 72 h
//   cleanName(name, dog) -> a name of <= NAME_MAX chars without control characters (default per dog when empty/not a string)
import { DOGS } from '../look.js';
import { ownedIds as ownedOf } from './shop.js';
import {
  NEEDS, MAX, FLOOR, WARN_AT, REFUSE_ABOVE, DECAY_PER_HOUR, ASLEEP_DECAY_FACTOR, SLEEP_REFILL_PER_HOUR, CATCHUP_CAP_MS,
  SEGMENT_MS, NIGHT_START, NIGHT_END, ACTIONS, WAKE_COST_LOVE, CARE_DAY_ACTIONS, STAGES, MOOD_SAD_AT, MOOD_HAPPY_AT,
  DEFAULT_NAMES, NAME_MAX, ARRIVAL_NEEDS,
} from './data.js';

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
const WARN_HORIZON_MS = 72 * HOUR;

const offsetOf = (now, opts) => (Number.isFinite(opts?.tzMin) ? opts.tzMin : -new Date(now).getTimezoneOffset());
const timeOfDay = (now, tz) => (((now + tz * 60000) % DAY) + DAY) % DAY;

export function localHour(now, tzMin) {
  return timeOfDay(now, offsetOf(now, { tzMin })) / HOUR;
}

export function isNight(now, tzMin) {
  const h = localHour(now, tzMin);
  return h >= NIGHT_START || h < NIGHT_END;
}

export function dayKey(now, tzMin) {
  return new Date(now + offsetOf(now, { tzMin }) * 60000).toISOString().slice(0, 10);
}

export function cleanName(name, dog) {
  const fallback = DEFAULT_NAMES[DOGS.includes(dog) ? dog : 'barbie'];
  if (typeof name !== 'string') return fallback;
  // eslint-disable-next-line no-control-regex
  const clean = [...name.replace(/[\u0000-\u001f\u007f-\u009f]/g, '')].slice(0, NAME_MAX).join('').trim();
  return clean || fallback;
}

export function newPet({ dog, name, now, tzMin, owned, gift, garden } = {}) {
  const kind = DOGS.includes(dog) ? dog : 'barbie';
  const asleep = isNight(now, offsetOf(now, { tzMin }));
  return {
    dog: kind,
    name: cleanName(name, kind),
    needs: Object.fromEntries(NEEDS.map((n) => [n, MAX])),
    asleep,
    sleepSince: asleep ? now : null,
    awakeOverride: false,
    lastSeen: now,
    bornAt: now,
    hearts: 0,
    careDays: [],
    cooldowns: {},
    stats: { actions: 0, wakes: 0, todayKey: null, todayCount: 0 },
    owned: ownedOf({ owned }),
    ...(gift && typeof gift.day === 'string' && Number.isFinite(gift.streak) ? { gift: { day: gift.day, streak: gift.streak } } : {}),
    ...(garden && typeof garden.day === 'string' && Number.isFinite(garden.water) ? { garden: { day: garden.day, water: garden.water } } : {}),
  };
}

export function adopt(state, dog, now, opts) {
  const pet = newPet({ dog, now, tzMin: opts?.tzMin, owned: ownedOf(state), gift: state?.gift, garden: state?.garden });
  // She arrives wanting every care, and at night she stays up to meet her family (until 07:00, like a pet that was woken).
  return { ...pet, needs: { ...ARRIVAL_NEEDS }, asleep: false, sleepSince: null, awakeOverride: isNight(now, offsetOf(now, opts)) };
}

const copy = (s) => ({ ...s, needs: { ...s.needs }, careDays: [...s.careDays], cooldowns: { ...s.cooldowns }, stats: { ...s.stats }, ...(Array.isArray(s.owned) ? { owned: [...s.owned] } : {}) });
const clampNeed = (v) => Math.min(MAX, Math.max(FLOOR, v));

export const careDaysCount = (state) => state.careDays.length;

export function stage(state) {
  const n = careDaysCount(state);
  return STAGES.find((s) => n < s.below).id;
}

export function mood(state) {
  if (state.asleep) return 'dormida';
  const values = NEEDS.map((n) => state.needs[n]);
  if (values.some((v) => v <= MOOD_SAD_AT)) return 'tristona';
  return values.every((v) => v >= MOOD_HAPPY_AT) ? 'feliz' : 'contenta';
}

const lowestOf = (needs) => NEEDS.reduce((best, n) => (needs[n] < needs[best] ? n : best), NEEDS[0]);

export function warnings(state) {
  return NEEDS.filter((n) => state.needs[n] <= WARN_AT).sort((a, b) => state.needs[a] - state.needs[b] || NEEDS.indexOf(a) - NEEDS.indexOf(b));
}

export function intent(state) {
  if (state.asleep) return 'sleep';
  return warnings(state)[0] ?? 'idle';
}

// Points per hour (signed) of a need in the given sleep state.
const rateOf = (need, asleep) => {
  if (!asleep) return -DECAY_PER_HOUR[need];
  return need === 'sleep' ? SLEEP_REFILL_PER_HOUR : -DECAY_PER_HOUR[need] * ASLEEP_DECAY_FACTOR;
};

// ms from `t` (local time-of-day tod) to the next 07:00 / 22:00 boundary.
const untilBoundary = (t, tz) => {
  const tod = timeOfDay(t, tz);
  const a = NIGHT_END * HOUR;
  const b = NIGHT_START * HOUR;
  return (tod < a ? a : tod < b ? b : DAY + a) - tod;
};

// Walks [from, to) in segments. With `probe` it stops at the first need reaching WARN_AT and returns { hit: ms }.
function walk(state, from, to, tz, probe = false) {
  const needs = { ...state.needs };
  let { asleep, sleepSince, awakeOverride } = state;
  let slept = 0;
  let prevNight = isNight(from, tz);
  if (prevNight) {
    if (!awakeOverride && !asleep) { asleep = true; sleepSince = from; }
  } else if (awakeOverride) awakeOverride = false;
  for (let t = from; t < to;) {
    const night = isNight(t, tz);
    if (night !== prevNight) {
      prevNight = night;
      awakeOverride = false;
      asleep = night;
      sleepSince = night ? t : null;
    }
    if (asleep && !night && needs.sleep >= MAX) { asleep = false; sleepSince = null; }
    const end = Math.min(to, t + SEGMENT_MS, t + untilBoundary(t, tz));
    const ms = end - t;
    for (const n of NEEDS) {
      const rate = rateOf(n, asleep);
      if (probe && rate < 0) {
        const hours = (needs[n] - WARN_AT) / -rate;
        if (hours * HOUR <= ms) return { hit: t - from + Math.max(0, hours * HOUR) };
      }
      needs[n] = clampNeed(needs[n] + (rate * ms) / HOUR);
    }
    if (asleep) slept += ms;
    t = end;
  }
  return { needs, asleep, sleepSince, awakeOverride, slept };
}

export function advance(state, now, opts) {
  const tz = offsetOf(now, opts);
  const before = { ...state.needs };
  const stageBefore = stage(state);
  const away = Math.max(0, now - state.lastSeen);
  const applied = Math.min(away, CATCHUP_CAP_MS);
  const next = copy(state);
  let slept = 0;
  if (applied > 0) {
    const r = walk(state, now - applied, now, tz);
    next.needs = r.needs;
    next.asleep = r.asleep;
    next.sleepSince = r.sleepSince;
    next.awakeOverride = r.awakeOverride;
    slept = r.slept;
  }
  next.lastSeen = now; // a clock set back also lands here: nothing else changes
  return {
    state: next,
    summary: {
      awayMs: away, appliedMs: applied, droppedMs: away - applied, sleptMs: slept, before, after: { ...next.needs },
      lowest: lowestOf(next.needs), wasAsleepAtReturn: next.asleep, stageBefore, stageAfter: stage(next),
    },
  };
}

export function cooldownLeft(state, action, now) {
  const a = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : null;
  const last = state.cooldowns[action];
  if (!a || typeof last !== 'number') return 0;
  return Math.min(a.cooldownMs, Math.max(0, last + a.cooldownMs - now));
}

export function act(state, action, now, opts) {
  const refuse = (reason, cooldownLeftMs = 0) => ({ state, ok: false, reason, gained: 0, heart: false, careDay: false, cooldownLeftMs });
  if (!Object.hasOwn(ACTIONS, action)) return refuse('unknown');
  const a = ACTIONS[action];
  if (state.asleep) return refuse('asleep');
  const left = cooldownLeft(state, action, now);
  if (left > 0) return refuse('cooldown', left);
  if (state.needs[a.need] > REFUSE_ABOVE) return refuse('full');
  const tz = offsetOf(now, opts);
  const next = copy(state);
  const old = next.needs[a.need];
  next.needs[a.need] = Math.min(MAX, old + a.amount);
  for (const [n, cost] of Object.entries(a.costs ?? {})) next.needs[n] = clampNeed(next.needs[n] - cost);
  next.hearts = state.hearts + 1;
  next.cooldowns[action] = now;
  const key = dayKey(now, tz);
  next.stats.actions += 1;
  if (next.stats.todayKey !== key) { next.stats.todayKey = key; next.stats.todayCount = 0; }
  next.stats.todayCount += 1;
  let careDay = false;
  if (next.stats.todayCount >= CARE_DAY_ACTIONS && !next.careDays.includes(key)) {
    next.careDays.push(key);
    careDay = true;
  }
  return { state: next, ok: true, reason: null, gained: next.needs[a.need] - old, heart: true, careDay, cooldownLeftMs: a.cooldownMs };
}

export function canAct(state, action, now, opts) {
  const r = act(state, action, now, opts);
  return { ok: r.ok, reason: r.reason, cooldownLeftMs: r.cooldownLeftMs };
}

export function canNap(state) {
  if (state.asleep) return { ok: false, reason: 'asleep' };
  if (state.needs.sleep > REFUSE_ABOVE) return { ok: false, reason: 'full' };
  return { ok: true, reason: null };
}

export function wakesIn(state, now, opts) {
  if (!state.asleep) return null;
  const tz = offsetOf(now, opts);
  const toBoundary = untilBoundary(now, tz); // night: the next 07:00; day: the next 22:00
  if (isNight(now, tz)) return toBoundary;
  const toFull = Math.round(Math.max(0, (MAX - state.needs.sleep) / SLEEP_REFILL_PER_HOUR) * HOUR);
  return toFull < toBoundary ? toFull : toBoundary + (24 - NIGHT_START + NIGHT_END) * HOUR;
}

export function toBed(state, now) {
  const next = copy(state);
  next.awakeOverride = false;
  if (!next.asleep) { next.asleep = true; next.sleepSince = now; }
  return next;
}

export function wake(state, now, opts) {
  if (!state.asleep) return { state, ok: false, reason: 'awake' };
  const next = copy(state);
  next.asleep = false;
  next.sleepSince = null;
  next.stats.wakes += 1;
  if (isNight(now, offsetOf(now, opts))) {
    next.awakeOverride = true;
    next.needs.love = clampNeed(next.needs.love - WAKE_COST_LOVE);
  }
  return { state: next, ok: true, reason: null };
}

export function nextWarningIn(state, now, opts) {
  if (state.asleep || warnings(state).length > 0) return null;
  const r = walk(state, now, now + WARN_HORIZON_MS, offsetOf(now, opts), true);
  return r.hit === undefined ? null : Math.ceil(r.hit);
}
