// The dogs' wardrobe look and the chosen dog, shared by every original game (S3).
// Pure: storage is injected (localStorage in the browser); drawing colours live in dog.js.

import { characters } from './characters/index.js';

export const LOOK_OPTIONS = {
  bow: ['pink', 'violet', 'sky', 'mint', 'gold'],
  wings: ['rainbow', 'sky', 'rose', 'gold', 'none'],
  collar: ['none', 'pearls', 'hearts', 'stars', 'bell'],
  accessory: ['none', 'flowerCrown', 'starClip', 'scarf', 'glasses', 'sweater'],
};

export const DOGS = characters.list({ role: 'player' }).map((c) => c.id);

const DOG_KEY = 'rainbow-paws-dog';
const lookKey = (kind) => `rainbow-paws-look-${kind}`;

// A fresh copy of the character's own default look; an unknown kind gets Barbie's.
export function defaultLook(kind) {
  const id = DOGS.includes(kind) ? kind : 'barbie';
  return { ...characters.get(id).defaultLook };
}

// Accepts an object or a JSON string; every invalid or missing field falls back to the default.
export function parseLook(value, kind) {
  const base = defaultLook(kind);
  let data = value;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return base;
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return base;
  for (const key of Object.keys(LOOK_OPTIONS)) {
    const v = Object.hasOwn(data, key) ? data[key] : undefined;
    if (typeof v === 'string' && LOOK_OPTIONS[key].includes(v)) base[key] = v;
  }
  return base;
}

// Reading window.localStorage itself throws (SecurityError) when the browser blocks storage for the site.
export function getStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadLooks(storage) {
  return Object.fromEntries(DOGS.map((id) => [id, loadLook(storage, id)]));
}

export function loadLook(storage, kind) {
  try {
    return parseLook(storage.getItem(lookKey(kind)), kind);
  } catch {
    return defaultLook(kind);
  }
}

// Writes only a validated look; returns whether it was stored.
export function saveLook(storage, kind, look) {
  if (!DOGS.includes(kind)) return false;
  try {
    storage.setItem(lookKey(kind), JSON.stringify(parseLook(look, kind)));
    return true;
  } catch {
    return false;
  }
}

export function loadDog(storage) {
  try {
    const kind = storage.getItem(DOG_KEY);
    return DOGS.includes(kind) ? kind : 'barbie';
  } catch {
    return 'barbie';
  }
}

export function saveDog(storage, kind) {
  if (!DOGS.includes(kind)) return false;
  try {
    storage.setItem(DOG_KEY, kind);
    return true;
  } catch {
    return false;
  }
}
