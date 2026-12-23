// Style Chests save (S6). Pure: storage is injected ({ getItem, setItem }; may be null or throw).
// Key 'barbie-games-closet', JSON { v: 1, ...state } (state shape: see logic.js).
//
//   createSave(storage) -> { load(), changed(), save(state), reset(), persistent }
//     load()   -> a validated state (wrong shape or version -> fresh state); never throws
//     changed() -> boolean: another tab saved a valid state since this one last read or wrote
//     save(s)  -> boolean: whether it reached storage (the memory copy is always updated)
//     reset({ dog, muted }) -> a fresh state (keeps that dog and sound setting, by default the last saved ones), saved; returns it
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
  let known = null; // the stored text this tab last read or wrote
  const read = () => {
    known = storage.getItem(KEY);
    return parseSave(known) ?? newState(current.dog);
  };
  const write = (state) => {
    if (!persistent) return false;
    try {
      const raw = JSON.stringify({ v: VERSION, ...state });
      storage.setItem(KEY, raw);
      known = raw;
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
    changed() {
      if (!persistent) return false;
      try {
        const raw = storage.getItem(KEY);
        return raw !== known && parseSave(raw) !== null;
      } catch {
        return false;
      }
    },
    save(state) {
      current = sanitize({ v: VERSION, ...state }) ?? newState(current.dog);
      return write(current);
    },
    reset({ dog, muted } = current) {
      current = { ...newState(dog), muted }; // erasing progress keeps the sound setting
      write(current);
      return structuredClone(current);
    },
  };
}
