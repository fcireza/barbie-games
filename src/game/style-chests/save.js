// Style Chests save (S6). Pure: storage is injected ({ getItem, setItem }; may be null or throw).
// Key 'barbie-games-closet', JSON { v: 1, ...state } (state shape: see logic.js).
//
//   createSave(storage) -> { load(), save(state), reset(), persistent }
//     load()   -> a validated state (wrong shape or version -> fresh state); never throws
//     save(s)  -> boolean: whether it reached storage (the memory copy is always updated)
//     reset()  -> a fresh state (keeps the current dog and the sound setting), saved; returns it
//     persistent (getter) -> false once storage is missing or has failed (memory fallback)
//   parseSave(raw) -> validated state or null (null: not JSON, wrong shape or version)
import { DOGS } from '../look.js';
import { THEMES, PIECE_BY_ID, PITY, MAX_COUNT } from './data.js';
import { newState } from './logic.js';

export const KEY = 'barbie-games-closet';
export const VERSION = 1;

const count = (value, fallback, max = MAX_COUNT) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value))) : fallback;

// Validates any parsed value into a state; null when it is not a v1 save object.
export function sanitize(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.v !== VERSION || !Array.isArray(data.owned)) return null;
  const fresh = newState(DOGS.includes(data.dog) ? data.dog : 'barbie');
  const owned = [...new Set(data.owned.filter((id) => typeof id === 'string' && Object.hasOwn(PIECE_BY_ID, id)))];
  const stars = { ...fresh.stars };
  const given = data.stars && typeof data.stars === 'object' && !Array.isArray(data.stars) ? data.stars : {};
  for (const t of THEMES) stars[t.id] = count(given[t.id], 0, 3);
  return {
    owned,
    tickets: count(data.tickets, fresh.tickets),
    brillos: count(data.brillos, 0),
    pityRare: count(data.pityRare, 0, PITY.rare - 1),
    pityMagic: count(data.pityMagic, 0, PITY.magic - 1),
    stars,
    dog: fresh.dog,
    muted: data.muted === true, // optional: a save without it loads with the sound on
    refillAt: typeof data.refillAt === 'number' && Number.isFinite(data.refillAt) && data.refillAt >= 0 ? data.refillAt : 0,
  };
}

export function parseSave(raw) {
  try {
    return sanitize(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function createSave(storage) {
  let persistent = Boolean(storage);
  let current = newState('barbie');
  const read = () => parseSave(storage.getItem(KEY)) ?? newState(current.dog);
  const write = (state) => {
    if (!persistent) return false;
    try {
      storage.setItem(KEY, JSON.stringify({ v: VERSION, ...state }));
      return true;
    } catch {
      persistent = false;
      return false;
    }
  };
  return {
    get persistent() {
      return persistent;
    },
    load() {
      if (persistent) {
        try {
          current = read();
        } catch {
          persistent = false;
        }
      }
      return structuredClone(current);
    },
    save(state) {
      current = sanitize({ v: VERSION, ...state }) ?? newState(current.dog);
      return write(current);
    },
    reset() {
      current = { ...newState(current.dog), muted: current.muted }; // erasing progress keeps the sound setting
      write(current);
      return structuredClone(current);
    },
  };
}
