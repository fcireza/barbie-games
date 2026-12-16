// Catalog record shape shared by collectors, merge and the site generator.
//
// Game {
//   id: string            URL-safe slug, unique in the catalog
//   title: string
//   year: number | null
//   platforms: string[]
//   publisher: string | null
//   developer: string | null
//   sources: { name: string, url: string }[]           where the record came from
//   play: { provider, identifier, emulator, url, embedUrl }[]   in-browser emulation (Internet Archive)
//   archived: { provider, identifier, url }[]          preserved copies without a browser emulator
// }

const stripAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

export function slugify(text) {
  return stripAccents(String(text))
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Key used to match the same game across sources.
export function titleKey(title) {
  return stripAccents(String(title))
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(pc cd rom|cd rom|pc game|pc)\b/g, ' ')
    .trim()
    .replace(/^barbie\s+/, '')
    .replace(/\s+/g, ' ');
}

const ARCHIVE_EMBED = /^https:\/\/archive\.org\/embed\/[A-Za-z0-9._-]+$/;

export function validateGame(game) {
  const errors = [];
  if (typeof game.id !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(game.id)) errors.push('id must be a non-empty slug');
  if (typeof game.title !== 'string' || !game.title.trim()) errors.push('title must be a non-empty string');
  if (game.year !== null && !(Number.isInteger(game.year) && game.year >= 1980 && game.year <= 2100)) {
    errors.push('year must be null or between 1980 and 2100');
  }
  if (!Array.isArray(game.platforms)) errors.push('platforms must be an array');
  if (!Array.isArray(game.sources) || game.sources.length === 0) errors.push('sources must list at least one source');
  (game.play ?? []).forEach((p, i) => {
    if (!ARCHIVE_EMBED.test(p.embedUrl ?? '')) errors.push(`play[${i}].embedUrl must be https://archive.org/embed/<identifier>`);
  });
  if (!Array.isArray(game.archived)) errors.push('archived must be an array');
  return errors;
}
