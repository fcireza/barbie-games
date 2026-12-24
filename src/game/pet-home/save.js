// Casa de Patitas save (S7). Pure: storage is injected ({ getItem, setItem }; may be null or throw). Key 'barbie-games-pet',
// JSON { v: 1, ...state } (state shape: see logic.js). `now` (ms) is always injected.
//
//   createSave(storage) -> { load(now), changed(now), save(state), reset(dog, now), persistent }
//     load(now)       -> a validated state; never throws. Wrong shape/version or nothing stored -> a fresh pet (newPet).
//                        The caller then runs `advance(state, now)` to catch up.
//     changed(now)    -> boolean: another tab saved a valid pet since this one last read or wrote
//     save(state)     -> boolean: whether it reached storage (the memory copy is always updated)
//     reset(dog, now) -> a fresh pet of that dog (unknown -> 'barbie'), saved; returns it
//     persistent      -> getter, false once storage is missing or has failed (memory fallback)
//   sanitize(data, now) -> validated state or null (not a v1 object)
//   parseSave(raw, now) -> validated state or null (not JSON, wrong shape or version)
// Validation: unknown dog -> 'barbie'; needs clamped to FLOOR..MAX (missing -> MAX); lastSeen in the future (or not a number)
// -> now; bornAt not a sane time (<= lastSeen) -> lastSeen; cooldowns dropped; careDays only real 'YYYY-MM-DD', unique, ascending,
// the last 400; hearts 0..99999; name via cleanName; owned (optional: absent in a v0.13.0 save -> []) keeps only known decor ids
// (shop.js CATALOG), unique, in order, whatever else is there (non-array, numbers, objects, duplicates) is dropped. VERSION stays 1: the
// field is additive and optional, so every older save loads as it is. reset(dog) keeps the house (`owned`) like logic.adopt.
// gift (the daily gift, gift.js; optional like `owned`: the v0.13.0 and the shop-era shapes have none and load with no `gift` key) is kept
// only as { day, streak }: a real 'YYYY-MM-DD' (a bad one drops the whole field), the streak floored and clamped 1..9999, and a day
// beyond TOMORROW (a clock jump) dropped, so one wrong clock cannot block the gift for months. reset(dog) keeps the gift like logic.adopt.
// tricks (tricks.js; optional and additive like the others) is kept only as { sit, paw, spin } 0..5 and only when something was
// practised. They belong to the pet: reset(dog) drops them like logic.adopt. VERSION stays 1.
// garden (garden.js; optional and additive) is kept only as { day, water }: a real day not beyond tomorrow (else the field is
// dropped, like the gift) and water 0..21. reset(dog) keeps it like logic.adopt.
import { DOGS } from '../look.js';
import { NEEDS, MAX, FLOOR, CARE_DAYS_KEEP, HEARTS_MAX } from './data.js';
import { newPet, cleanName, dayKey } from './logic.js';
import { giftOf, isDayKey } from './gift.js';
import { ownedIds as ownedOf } from './shop.js';
import { tricksOf } from './tricks.js';
import { gardenOf } from './garden.js';

export const KEY = 'barbie-games-pet';
export const VERSION = 1;

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const count = (v, max = Number.MAX_SAFE_INTEGER) => (isNum(v) ? Math.min(max, Math.max(0, Math.floor(v))) : 0);
const validDay = isDayKey;
const DAY_MS = 24 * 3600 * 1000;
// the garden of the save: like the gift, a day beyond tomorrow is dropped
const gardenOfSave = (data, now) => {
  const g = gardenOf(data);
  return g.day && g.day <= dayKey(now + DAY_MS) ? g : null;
};
// the gift of the save: a real day not beyond tomorrow, a streak 1..9999 (see gift.js giftOf); null otherwise
const giftOfSave = (value, now) => {
  const g = giftOf(value);
  return g && g.day <= dayKey(now + DAY_MS) ? g : null;
};

export function sanitize(data, now) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || data.v !== VERSION) return null;
  if (!data.needs || typeof data.needs !== 'object' || Array.isArray(data.needs)) return null;
  const dog = DOGS.includes(data.dog) ? data.dog : 'barbie';
  const needs = {};
  for (const n of NEEDS) needs[n] = isNum(data.needs[n]) ? Math.min(MAX, Math.max(FLOOR, data.needs[n])) : MAX;
  const lastSeen = isNum(data.lastSeen) && data.lastSeen >= 0 && data.lastSeen <= now ? data.lastSeen : now;
  const bornAt = isNum(data.bornAt) && data.bornAt >= 0 && data.bornAt <= lastSeen ? data.bornAt : lastSeen;
  const careDays = [...new Set((Array.isArray(data.careDays) ? data.careDays : []).filter(validDay))].sort().slice(-CARE_DAYS_KEEP);
  const st = data.stats && typeof data.stats === 'object' && !Array.isArray(data.stats) ? data.stats : {};
  const asleep = data.asleep === true;
  const gift = giftOfSave(data.gift, now);
  const tricks = tricksOf(data);
  const garden = gardenOfSave(data, now);
  return {
    dog,
    name: cleanName(data.name, dog),
    needs,
    asleep,
    sleepSince: asleep && isNum(data.sleepSince) && data.sleepSince >= 0 && data.sleepSince <= lastSeen ? data.sleepSince : null,
    awakeOverride: data.awakeOverride === true,
    lastSeen,
    bornAt,
    hearts: count(data.hearts, HEARTS_MAX),
    careDays,
    cooldowns: {},
    owned: ownedOf(data),
    ...(gift ? { gift } : {}),
    ...(garden ? { garden } : {}),
    ...(Object.values(tricks).some(Boolean) ? { tricks } : {}),
    stats: {
      actions: count(st.actions),
      wakes: count(st.wakes),
      todayKey: validDay(st.todayKey) ? st.todayKey : null,
      todayCount: validDay(st.todayKey) ? count(st.todayCount, 1000) : 0,
    },
  };
}

export function parseSave(raw, now) {
  try {
    return sanitize(JSON.parse(raw), now);
  } catch {
    return null;
  }
}

export function createSave(storage) {
  let persistent = Boolean(storage);
  let current = null; // memory copy (also the fallback)
  let known = null; // the stored text this tab last read or wrote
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
    load(now) {
      if (persistent) {
        try {
          known = storage.getItem(KEY);
          current = parseSave(known, now) ?? newPet({ now });
        } catch {
          persistent = false;
        }
      }
      if (!current) current = newPet({ now });
      else current = sanitize({ v: VERSION, ...current }, now) ?? newPet({ now });
      return structuredClone(current);
    },
    changed(now) {
      if (!persistent) return false;
      try {
        const raw = storage.getItem(KEY);
        return raw !== known && parseSave(raw, now) !== null;
      } catch {
        return false;
      }
    },
    save(state) {
      const ref = isNum(state?.lastSeen) ? state.lastSeen : 0;
      const clean = sanitize({ v: VERSION, ...state }, ref);
      if (!clean) return false;
      current = { ...clean, cooldowns: {} };
      return write(current);
    },
    reset(dog, now) {
      current = newPet({ dog, now, owned: ownedOf(current), gift: current?.gift, garden: current?.garden });
      write(current);
      return structuredClone(current);
    },
  };
}
