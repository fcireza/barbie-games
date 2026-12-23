// Cups of Kart Racer: three races in a row with the same rivals, points by place and a medal at the end. Pure; logic.js runs them.
//
//   CUPS -> [{ id, name, tracks: [three track ids] }], the rows of the track cards. cupOf(trackId) -> the cup a track is in.
//   POINTS -> by place. newCup(id) -> { id, race: 0, points: {}, gained: {}, done: false }. award(cup, karts) -> the cup with the places counted.
//   standingsOf(cup, karts) -> the karts by points; on a tie the better place of the last race goes first.
//   readMedals(storage) / keepMedal(storage, medals, cupId, level, place) -> { [cupId]: { [level]: 1 | 2 | 3 } }, the best of each.
import { TRACKS } from './tracks.js';

const NAMES = [['flower', 'Copa Flor', 'Flower Cup'], ['star', 'Copa Estrella', 'Star Cup'], ['adventure', 'Copa Aventura', 'Adventure Cup']];
export const RACES = 3;
export const CUPS = NAMES.map(([id, es, en], i) => ({ id, name: { es, en }, tracks: TRACKS.slice(i * RACES, (i + 1) * RACES).map((t) => t.id) }));
export const POINTS = [10, 7, 5, 3];
const KEY = 'kart-racer-cups';

export const cupById = (id) => {
  const cup = CUPS.find((c) => c.id === id);
  if (!cup) throw new Error(`unknown cup "${id}"`);
  return cup;
};
export const cupOf = (trackId) => CUPS.find((c) => c.tracks.includes(trackId));
export const newCup = (id) => ({ id: cupById(id).id, race: 0, points: {}, gained: {}, done: false });

export function award(cup, karts) {
  const gained = Object.fromEntries(karts.map((k) => [k.id, POINTS[k.place - 1] ?? 0]));
  return { ...cup, gained, points: Object.fromEntries(karts.map((k) => [k.id, (cup.points[k.id] ?? 0) + gained[k.id]])) };
}

export const standingsOf = (cup, karts) => [...karts].sort((a, b) => (cup.points[b.id] ?? 0) - (cup.points[a.id] ?? 0) || a.place - b.place);

export function readMedals(storage) {
  let raw = null;
  try {
    raw = JSON.parse(storage?.getItem(KEY) ?? 'null');
  } catch {
    raw = null;
  }
  const levels = (v) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([, place]) => [1, 2, 3].includes(place)));
  return Object.fromEntries(CUPS.map((c) => [c.id, levels(raw?.[c.id])]));
}

export function keepMedal(storage, medals, cupId, level, place) {
  if (place > 3 || (medals[cupId]?.[level] ?? 9) <= place) return medals;
  const next = { ...medals, [cupId]: { ...medals[cupId], [level]: place } };
  try {
    storage?.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage may be blocked; the medal then lasts for this visit only.
  }
  return next;
}
