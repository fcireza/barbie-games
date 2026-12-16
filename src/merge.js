import { slugify, titleKey } from './schema.js';

// Different sources name the same platform differently.
const PLATFORM_ALIASES = {
  'Microsoft Windows': 'Windows',
  DOS: 'MS-DOS',
  'Nintendo Entertainment System': 'NES',
  'Super Nintendo Entertainment System': 'SNES',
  'Classic Mac OS': 'Macintosh',
  'Mega Drive': 'Sega Genesis',
};
const normalizePlatform = (p) => PLATFORM_ALIASES[p] ?? p;

const unionBy = (key) => (a, b) => [...a, ...b.filter((x) => !a.some((y) => key(y) === key(x)))];
const unionSources = unionBy((s) => s.url);
const unionItems = unionBy((p) => p.identifier);
const unionValues = (a, b) => [...new Set([...a, ...b])];

function toGame(entry) {
  return {
    title: entry.title,
    year: entry.year ?? null,
    platforms: unionValues([], (entry.platforms ?? []).map(normalizePlatform)),
    publisher: entry.publisher ?? null,
    developer: entry.developer ?? null,
    sources: unionSources([], entry.sources ?? []),
    play: entry.play ?? [],
    archived: entry.archived ?? [],
  };
}

function absorb(game, entry) {
  const other = toGame(entry);
  game.year ??= other.year;
  game.publisher ??= other.publisher;
  game.developer ??= other.developer;
  game.platforms = unionValues(game.platforms, other.platforms);
  game.sources = unionSources(game.sources, other.sources);
  game.play = unionItems(game.play, other.play);
  game.archived = unionItems(game.archived, other.archived);
}

// Same title key: one candidate merges; several are told apart by platform; otherwise a new game.
function pickCandidate(candidates, entry) {
  if (candidates.length === 1) return candidates[0];
  const platforms = (entry.platforms ?? []).map(normalizePlatform);
  return candidates.find((g) => g.platforms.some((p) => platforms.includes(p)));
}

function assignIds(games) {
  const bySlug = Map.groupBy(games, (g) => slugify(g.title));
  const used = new Set();
  for (const [slug, group] of bySlug) {
    for (const game of group) {
      let id = group.length === 1 ? slug : `${slug}-${game.year ?? 'unknown'}`;
      for (let n = 2; used.has(id); n++) id = `${slug}-${n}`;
      used.add(id);
      game.id = id;
    }
  }
}

// Wikipedia is the curated base; Wikidata and Internet Archive enrich it or add new games.
export function mergeCatalog({ wikipedia, wikidata, archive }) {
  const games = [];
  const index = new Map();
  const add = (entry, { mergeAmbiguous }) => {
    const key = titleKey(entry.title);
    const candidates = index.get(key) ?? [];
    const target = mergeAmbiguous ? pickCandidate(candidates, entry) : undefined;
    if (target) return absorb(target, entry);
    const game = toGame(entry);
    games.push(game);
    index.set(key, [...candidates, game]);
  };
  wikipedia.forEach((e) => add(e, { mergeAmbiguous: false }));
  [...wikidata, ...archive].forEach((e) => add(e, { mergeAmbiguous: true }));

  games.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999) || titleKey(a.title).localeCompare(titleKey(b.title)));
  assignIds(games);
  return games.map(({ id, ...rest }) => ({ id, ...rest }));
}
