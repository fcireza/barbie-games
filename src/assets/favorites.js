// Favorites rules, pure (no DOM): validation of stored data, toggling and persistence through a storage object.
// Works in Node and in the browser; the page script gives it window.localStorage.
export const KEY = 'barbie-games-favorites';
export const MAX_FAVORITES = 1000;
const ID = /^[a-z0-9:-]{1,120}$/;

// Stored text -> list of unique valid ids (at most 1000). Anything else is dropped; never throws.
export function parseFavorites(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const ids = new Set();
  for (const id of data) {
    if (typeof id === 'string' && ID.test(id)) ids.add(id);
    if (ids.size === MAX_FAVORITES) break;
  }
  return [...ids];
}

// A new list with `id` added or removed; an invalid id, or adding to a full list, leaves the list as it is.
export function toggleFavorite(list, id) {
  if (list.includes(id)) return list.filter((x) => x !== id);
  if (typeof id !== 'string' || !ID.test(id) || list.length >= MAX_FAVORITES) return list;
  return [...list, id];
}

// Favorites bound to a storage ({ getItem, setItem }). Missing or throwing storage keeps them in memory
// and `persistent` turns false.
export function createFavorites(storage) {
  let persistent = Boolean(storage);
  // The list saved in storage; throws when the storage fails, so the caller decides what a failure means.
  const readStored = () => parseFavorites(storage.getItem(KEY));
  let items = [];
  if (persistent) {
    try {
      items = readStored();
    } catch {
      persistent = false;
    }
  }
  return {
    get persistent() {
      return persistent;
    },
    list: () => [...items],
    has: (id) => items.includes(id),
    // Reads again what another page saved; a storage that fails keeps the list as it is.
    reload() {
      if (!persistent) return;
      try {
        items = readStored();
      } catch {
        persistent = false;
      }
    },
    // Returns whether `id` is a favorite afterwards.
    toggle(id) {
      if (persistent) {
        try {
          items = readStored(); // what another page saved meanwhile
        } catch {
          persistent = false;
        }
      }
      items = toggleFavorite(items, id);
      if (persistent) {
        try {
          storage.setItem(KEY, JSON.stringify(items));
        } catch {
          persistent = false;
        }
      }
      return items.includes(id);
    },
  };
}
