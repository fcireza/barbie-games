// Home-page filter rules, pure (no DOM): text normalization, which cards are visible and how many, when a
// filter is active and the empty states show, the ?q=&cat=&platform=&console=&decade=&fav=1 address of a filtered list and whether
// a visitor came from a page.
// Favorites-only (`fav`) is a switch apart from the category: it combines with q, cat, platform and decade.
// Works in Node and in the browser; app.js only wires the DOM to it.
export const CATEGORIES = ['all', 'original', 'catalog'];

// Lower case, no accents or punctuation, single spaces: "Arcoíris!" -> "arcoiris". src/catalog/entries.js imports
// this same function to write each card's search text at build time, so both sides compare like with like.
export const normalize = (text) =>
  String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Is one card visible? `card` is { title (normalized), kind, id, platforms: [], consoles: [], decade }; `favorites` has has(id).
export function isVisible(card, { q = '', cat = 'all', platform = '', console = '', decade = '', fav = false, favorites }) {
  const text = normalize(q);
  if (text && !card.title.includes(text)) return false;
  if (cat !== 'all' && card.kind !== cat) return false;
  if (fav && !favorites.has(card.id)) return false;
  if (platform && !card.platforms.includes(platform)) return false;
  if (console && !card.consoles.includes(console)) return false;
  return !decade || card.decade === decade;
}

// Is any filter active? While none is, the home page shows the originals with large covers; a filtered list is all compact cards.
export const isFiltering = ({ q = '', cat = 'all', platform = '', console = '', decade = '', fav = false }) =>
  Boolean(normalize(q) || cat !== 'all' || platform || console || decade || fav);

// The filter applied to the cards of the page, where every game has one card: { visible: one boolean per card, in order,
// shown: how many are visible, favoriteCount: how many are favorites whatever the rest of the filter }.
export function filterCards(cards, filter) {
  const visible = cards.map((card) => isVisible(card, filter));
  return { visible, shown: visible.filter(Boolean).length, favoriteCount: cards.filter((card) => filter.favorites.has(card.id)).length };
}

// The favorites empty state shows with favorites-only on when no card is a favorite.
export const showFavoritesEmpty = ({ fav }, favoriteCount) => fav === true && favoriteCount === 0;

// { q, cat, platform, console, decade, fav } from a query string such as location.search; an unknown or missing cat falls
// back to 'all', missing text values to '', and fav is true only for fav=1.
export function readParams(search) {
  const params = new URLSearchParams(search);
  const cat = params.get('cat');
  return {
    q: params.get('q') ?? '',
    cat: CATEGORIES.includes(cat) ? cat : 'all',
    platform: params.get('platform') ?? '',
    console: params.get('console') ?? '',
    decade: params.get('decade') ?? '',
    fav: params.get('fav') === '1',
  };
}

// The reverse of readParams: the query string of a filter, '' when nothing is set.
export function toSearch({ q = '', cat = 'all', platform = '', console = '', decade = '', fav = false }) {
  const set = { q: q.trim() && q, cat: cat !== 'all' && cat, platform, console, decade, fav: fav && '1' };
  const params = new URLSearchParams(Object.entries(set).filter(([, value]) => value)).toString();
  return params && `?${params}`;
}

// Nothing is visible and the favorites empty state does not say why.
export const showNoMatch = (filter, shown, favoriteCount) => shown === 0 && !showFavoritesEmpty(filter, favoriteCount);

// Is `referrer` the page at `href`, whatever its query?
export function cameFrom(referrer, href) {
  if (!referrer) return false;
  const from = new URL(referrer);
  const to = new URL(href);
  return from.origin === to.origin && from.pathname.replace(/index\.html$/, '') === to.pathname.replace(/index\.html$/, '');
}
