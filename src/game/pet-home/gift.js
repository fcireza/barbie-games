// Casa de Patitas daily gift (loop pass 4). Pure: no DOM, never reads Date.now. Every function takes `now` in ms (injected) and returns
// NEW objects; the input state is never mutated (frozen input is fine). Opening the game on a new local day is a small happy moment:
// a few hearts and a gentle streak. It never punishes: missing a day softens the streak, it never takes hearts or hurts the pet.
//
// The day is the one of the care days: `giftDay` IS logic.js `dayKey` (the local calendar day, midnight and daylight saving safe: it is
// asked per instant, and two days are compared as calendar dates, never as 24 h spans). `opts.tzMin` is the same option as in logic.js
// (minutes EAST of UTC; the machine zone when omitted).
//
// State (optional, additive; the save version stays 1; an older save has none and reads as "no gift claimed yet"):
//   gift: { day: 'YYYY-MM-DD' (the local day of the last claim), streak: 1..9999 (consecutive local days claimed, counting that one) }
//
// API
//   giftDay(now, tzMin) -> 'YYYY-MM-DD' | null (not a usable time)
//   giftHearts(streak) -> the hearts of that streak day: GIFT_BASE + min(floor((streak - 1) / 2), GIFT_EXTRA_MAX), plus GIFT_BONUS on every
//       GIFT_BONUS_EVERY-th day. A streak that is not a positive number reads as day 1. Table: 3, 3, 4, 4, 4, 4, 10, 4, ... 10 on day 14
//   giftStatus(state, now, opts) -> { ready, streak, nextStreak, hearts }: `streak` is the current one (0 before the first claim);
//       `nextStreak` is what a claim gives now (ready) or tomorrow (not ready: streak + 1); `hearts` is the table value of nextStreak
//   claimGift(state, now, opts) -> { ok, state, hearts, streak, reason: null | 'already' | 'clock' }. One claim per local day: a repeat
//       (or a clock set back to a day already claimed, or before it) returns the SAME state, 0 hearts, the current streak and 'already'.
//       Streak: the next consecutive day continues it (+1); any missed day, one or ten, makes it max(1, floor(streak / 2)) (soft: the
//       claim of that day counts as that value); the first claim ever is day 1. `hearts` is what was really added through HEARTS_MAX
//       (the number the player sees); at the cap a claim still counts for the streak and adds 0.
//   giftOf(value) -> { day, streak } (a copy; streak floored and clamped 1..GIFT_STREAK_MAX) | null when it is not a real day with a number
//   isDayKey(value) -> true for a real calendar day 'YYYY-MM-DD'
//
// ECONOMY (not the first draft: see the test 'ECONOMY'). The first table (3, 4, 5, 6, 7 and +10 every 7th day) paid 33-56% of the care
// hearts (9-13 a day) at streak 1-3 and 77% on a streak that never breaks: the gift would have dominated care. Now 3, 3, 4, 4, 4, 4 and
// +6 on the 7th day: 23-44% at streak 1-3 and about 45% in the long run, so care stays the main source of hearts.
import { dayKey } from './logic.js';
import { HEARTS_MAX } from './data.js';

export const GIFT_BASE = 3;
export const GIFT_EXTRA_MAX = 1; // hearts above the base the streak can earn (one more every 2 streak days)
export const GIFT_BONUS = 6;
export const GIFT_BONUS_EVERY = 7;
export const GIFT_STREAK_MAX = 9999;

const DAY_MS = 24 * 3600 * 1000;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export function isDayKey(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function giftDay(now, tzMin) {
  if (!isNum(now)) return null;
  try {
    return dayKey(now, tzMin);
  } catch {
    return null; // a time past the Date range
  }
}

export function giftHearts(streak) {
  const n = isNum(streak) && streak >= 1 ? Math.min(GIFT_STREAK_MAX, Math.floor(streak)) : 1;
  return GIFT_BASE + Math.min(Math.floor((n - 1) / 2), GIFT_EXTRA_MAX) + (n % GIFT_BONUS_EVERY === 0 ? GIFT_BONUS : 0);
}

export function giftOf(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { day, streak } = value;
  if (!isDayKey(day) || !isNum(streak)) return null;
  return { day, streak: Math.min(GIFT_STREAK_MAX, Math.max(1, Math.floor(streak))) };
}

// whole calendar days from key a to key b (negative when b is earlier): dates, not 24 h spans, so a 23 h or 25 h day counts as one
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

// What a claim would do: { today, last, claimable, next (the streak it gives, or tomorrow's when not claimable), reason }
function plan(state, now, opts) {
  const today = giftDay(now, opts?.tzMin);
  const last = giftOf(state?.gift);
  const after = last ? Math.min(GIFT_STREAK_MAX, last.streak + 1) : 1;
  if (!today) return { today, last, claimable: false, next: after, reason: 'clock' };
  if (!last) return { today, last, claimable: true, next: 1, reason: null };
  const gap = daysBetween(last.day, today);
  if (gap <= 0) return { today, last, claimable: false, next: after, reason: 'already' };
  return { today, last, claimable: true, next: gap === 1 ? after : Math.max(1, Math.floor(last.streak / 2)), reason: null };
}

export function giftStatus(state, now, opts) {
  const p = plan(state, now, opts);
  return { ready: p.claimable, streak: p.last ? p.last.streak : 0, nextStreak: p.next, hearts: giftHearts(p.next) };
}

export function claimGift(state, now, opts) {
  const p = plan(state, now, opts);
  if (!p.claimable) return { ok: false, state, hearts: 0, streak: p.last ? p.last.streak : 0, reason: p.reason };
  const have = isNum(state?.hearts) ? Math.max(0, state.hearts) : 0;
  const added = Math.max(0, Math.min(giftHearts(p.next), HEARTS_MAX - have));
  return {
    ok: true,
    state: { ...state, hearts: have + added, gift: { day: p.today, streak: p.next } },
    hearts: added,
    streak: p.next,
    reason: null,
  };
}
