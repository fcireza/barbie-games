// Theme rules, pure (no DOM): the three themes, validation of the stored choice and persistence through a storage
// object. Works in Node and in the browser; the page script gives it window.localStorage.
// theme-init.js (a classic script, so it cannot import this) repeats the key and the ids; a test keeps them in step.
export const KEY = 'barbie-games-theme';
export const THEMES = ['light', 'dark', 'reading'];

// Stored text -> a theme id, or null (no stored choice) for anything else; never throws.
export function parseTheme(raw) {
  return THEMES.includes(raw) ? raw : null;
}

// The stored choice of a storage ({ getItem, setItem }); null when there is none, it is invalid, or the storage is missing or throws.
export function readTheme(storage) {
  try {
    return parseTheme(storage.getItem(KEY));
  } catch {
    return null;
  }
}

// Saves a valid id; returns whether it was kept. A missing or throwing storage returns false (the choice still applies to the page).
export function saveTheme(storage, id) {
  if (parseTheme(id) === null) return false;
  try {
    storage.setItem(KEY, id);
    return true;
  } catch {
    return false;
  }
}

// The theme in force: the stored choice, else the one the system prefers.
export function activeTheme(stored, prefersDark) {
  return stored ?? (prefersDark ? 'dark' : 'light');
}
