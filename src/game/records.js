// Personal bests shared by the original games: one localStorage entry, { game: { field: number } }. Storage is injected.
// Anything damaged reads as "no record"; with storage blocked the records last for this visit.
export const RECORDS_KEY = 'barbie-games-records';

const isScore = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isPlain = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

function readAll(storage) {
  try {
    const data = JSON.parse(storage?.getItem(RECORDS_KEY) ?? '{}');
    return isPlain(data) ? data : {};
  } catch {
    return {};
  }
}

export function createRecords(storage, game) {
  const visit = {}; // what this page has seen, for blocked storage
  const best = (field) => {
    const all = readAll(storage);
    const mine = Object.hasOwn(all, game) && isPlain(all[game]) ? all[game] : {};
    const stored = Object.hasOwn(mine, field) ? mine[field] : null;
    if (isScore(stored)) return stored;
    return Object.hasOwn(visit, field) ? visit[field] : null;
  };
  return {
    best,
    // Keeps the better value. `isNew` is true only when it beats an earlier result: a first game is not "a new record".
    submit(field, value, { lower = false } = {}) {
      const old = best(field);
      if (!isScore(value)) return { best: old, isNew: false };
      if (old !== null && (lower ? value >= old : value <= old)) return { best: old, isNew: false };
      visit[field] = value;
      try {
        const all = readAll(storage);
        storage?.setItem(RECORDS_KEY, JSON.stringify({ ...all, [game]: { ...(isPlain(all[game]) ? all[game] : {}), [field]: value } }));
      } catch {
        // blocked or full: the record stays for this visit
      }
      return { best: value, isNew: old !== null };
    },
  };
}
