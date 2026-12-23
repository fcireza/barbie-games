// Casa de Patitas tricks (S8). Pure: no DOM, no clock, the random is injected. Sit, give the paw and spin are learnt by practice
// and kept in the save's optional `tricks` { sit, paw, spin } (0..PRACTICES; an older save reads as zeros). They belong to the pet:
// `adopt` and `reset` start again. Practising never changes needs or cooldowns; learning one gives LEARN_HEARTS once.
//
//   tricksOf(state) -> { sit, paw, spin }, always sane
//   practise(state, id, random) -> { state, ok, reason: null|'asleep'|'unknown', count, learnt (this very time), act }.
//       act is what she does: the trick, or while she is still learning sometimes a funny try (FUNNY), which counts all the same.
//   trickShow(act, age, reduced) -> { pose, t, dur }: the rig pose `age` seconds into `act`, the time to draw it with and how long
//       the whole show lasts. Under reduced motion each is one still pose.
import { HEARTS_MAX } from './data.js';

export const TRICKS = ['sit', 'paw', 'spin'];
export const PRACTICES = 5;
export const LEARN_HEARTS = 3;
export const FUNNY_CHANCE = 0.4;
export const FUNNY = ['tilt', 'flop', 'hop']; // she tilts her head, lies down or jumps about

export const tricksOf = (state) => Object.fromEntries(TRICKS.map((id) => {
  const n = state?.tricks?.[id];
  return [id, Number.isFinite(n) ? Math.min(PRACTICES, Math.max(0, Math.floor(n))) : 0];
}));

export function practise(state, id, random = Math.random) {
  const counts = tricksOf(state);
  const refuse = (reason) => ({ state, ok: false, reason, count: counts[id] ?? 0, learnt: false, act: null });
  if (!TRICKS.includes(id)) return refuse('unknown');
  if (state.asleep) return refuse('asleep');
  if (counts[id] >= PRACTICES) return { state, ok: true, reason: null, count: PRACTICES, learnt: false, act: id };
  const count = counts[id] + 1;
  const learnt = count >= PRACTICES;
  const act = !learnt && random() < FUNNY_CHANCE ? FUNNY[Math.min(FUNNY.length - 1, Math.floor(random() * FUNNY.length))] : id;
  const next = { ...state, tricks: { ...counts, [id]: count } };
  if (learnt) next.hearts = Math.min(HEARTS_MAX, state.hearts + LEARN_HEARTS);
  return { state: next, ok: true, reason: null, count, learnt, act };
}

// act -> [seconds it lasts, [[from this second on, pose], ...], the still pose of reduced motion]
const SHOWS = {
  sit: [2.8, [[0, 'stand'], [0.8, 'idle'], [1.3, 'happy']], 'happy'],
  paw: [2.8, [[0, 'idle'], [0.4, 'paw']], 'paw'],
  spin: [3, [[0, 'stand'], [0.2, 'spin'], [2.2, 'happy']], 'spin'],
  tilt: [2.2, [[0, 'beg']], 'beg'],
  flop: [2.2, [[0, 'rest']], 'rest'],
  hop: [2, [[0, 'play']], 'play'],
};
const STILL_S = 1.8;

export function trickShow(act, age, reduced = false) {
  const [dur, steps, still] = SHOWS[act] ?? SHOWS.tilt;
  if (reduced) return { pose: still, t: 0, dur: STILL_S };
  const [from, pose] = steps.findLast(([at]) => age >= at) ?? steps[0];
  return { pose, t: age - from, dur };
}
