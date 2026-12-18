// Home-page filter rules, pure (no DOM): text normalization, which cards are visible, when the featured section
// and the favorites empty state show, and the ?q=&cat=&platform=&decade=&fav=1 hand-off from other pages.
// Favorites-only (`fav`) is a switch apart from the category: it combines with q, cat, platform and decade.
// Works in Node and in the browser; app.js only wires the DOM to it.
export const CATEGORIES = ['all', 'original', 'catalog'];

// Lower case, no accents or punctuation, single spaces: "Arcoíris!" -> "arcoiris". src/catalog/entries.js imports
// this same function to write each card's search text at build time, so both sides compare like with like.
export const normalize = (text) =>
  String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Is one card visible? `card` is { title (normalized), kind, id, platforms: [], decade }; `favorites` has has(id).
export function isVisible(card, { q = '', cat = 'all', platform = '', decade = '', fav = false, favorites }) {
  const text = normalize(q);
  if (text && !card.title.includes(text)) return false;
  if (cat !== 'all' && card.kind !== cat) return false;
  if (fav && !favorites.has(card.id)) return false;
  if (platform && !card.platforms.includes(platform)) return false;
  return !decade || card.decade === decade;
}

// The featured section shows only while no filter is active.
export const showFeatured = ({ q = '', cat = 'all', platform = '', decade = '', fav = false }) =>
  !(normalize(q) || cat !== 'all' || platform || decade || fav);

// The favorites empty state shows with favorites-only on when no card is a favorite.
export const showFavoritesEmpty = ({ fav }, favoriteCount) => fav === true && favoriteCount === 0;

// { q, cat, platform, decade, fav } from a query string such as location.search; an unknown or missing cat falls
// back to 'all', missing text values to '', and fav is true only for fav=1.
export function readParams(search) {
  const params = new URLSearchParams(search);
  const cat = params.get('cat');
  return {
    q: params.get('q') ?? '',
    cat: CATEGORIES.includes(cat) ? cat : 'all',
    platform: params.get('platform') ?? '',
    decade: params.get('decade') ?? '',
    fav: params.get('fav') === '1',
  };
}
