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
  const read = () => {
    try {
      return parseFavorites(storage.getItem(KEY));
    } catch {
      persistent = false;
      return null;
    }
  };
  let items = (persistent && read()) || [];
  return {
    get persistent() {
      return persistent;
    },
    list: () => [...items],
    has: (id) => items.includes(id),
    // Returns whether `id` is a favorite afterwards.
    toggle(id) {
      if (persistent) items = read() ?? items; // what another page saved meanwhile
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
