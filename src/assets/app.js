// Client script loaded on every page (an external module, as the CSP requires): favorites, covers that fail to
// load, the theme selector and, on the home page, the filters of the list. The favorites rules live in favorites.js and the theme rules in theme.js.
import { createFavorites } from './favorites.js';
import { activeTheme, readTheme, saveTheme } from './theme.js';
import { isVisible, readParams, showFavoritesEmpty, showFeatured } from './filters.js';

const $ = (id) => document.getElementById(id);

let storage = null;
try {
  storage = window.localStorage;
} catch {
  // blocked storage: favorites stay in memory
}
const favorites = createFavorites(storage);

const home = $('count');
const cards = [...document.querySelectorAll('.games .game')];

function apply() {
  const filter = { q: $('q').value, cat: $('cat').value, platform: $('platform').value, decade: $('decade').value, favorites };
  let shown = 0;
  let favoriteCards = 0;
  for (const li of cards) {
    if (favorites.has(li.dataset.id)) favoriteCards++;
    const visible = isVisible(
      { id: li.dataset.id, kind: li.dataset.kind, title: li.dataset.title, platforms: li.dataset.platforms.split('|'), decade: li.dataset.decade },
      filter,
    );
    li.hidden = !visible;
    if (visible) shown++;
  }
  document.querySelector('.featured').hidden = !showFeatured(filter);
  $('empty').hidden = !showFavoritesEmpty(filter, favoriteCards);
  $('count').textContent = $('count').dataset.template.replace('{shown}', shown).replace('{total}', cards.length);
}

function render() {
  for (const button of document.querySelectorAll('.fav')) {
    const on = favorites.has(button.dataset.id);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', on ? button.dataset.remove : button.dataset.add);
  }
  const notice = $('fav-notice');
  if (!favorites.persistent) {
    notice.textContent = notice.dataset.text;
    notice.hidden = false;
  }
  if (home) apply();
}

document.addEventListener('click', (e) => {
  const button = e.target.closest?.('.fav');
  if (!button) return;
  favorites.toggle(button.dataset.id);
  render();
});

// A cover that fails to load gets a soft placeholder instead of a broken-image icon.
const markNoCover = (img) => img.closest('.cover')?.classList.add('no-cover');
document.addEventListener('error', (e) => e.target.matches?.('.cover img') && markNoCover(e.target), true);
for (const img of document.querySelectorAll('.cover img')) if (img.complete && img.naturalWidth === 0) markNoCover(img);

if (home) {
  // The header form filters live here; on other pages it submits to the home page with ?q=&cat=.
  const { q, cat } = readParams(location.search);
  $('q').value = q;
  $('cat').value = cat;
  for (const id of ['q', 'cat', 'platform', 'decade']) $(id).addEventListener('input', apply);
  document.querySelector('.site-search').addEventListener('submit', (e) => e.preventDefault());
}
render();

// S6: the CSS sizes the game from the viewport height left below the header and title; measure that offset.
const game = document.querySelector('.game-frame, .player iframe');
if (game) {
  const measure = () => {
    const top = game.getBoundingClientRect().top + window.scrollY;
    document.documentElement.style.setProperty('--game-top', `${Math.round(top)}px`);
  };
  measure();
  window.addEventListener('resize', measure);
  window.addEventListener('load', measure);
}

// The header theme selector shows the mode in force (the system's until the user chooses), applies a change to the
// whole page at once and remembers it; other open pages pick it up on their next load.
const themeSelect = $('theme');
themeSelect.value = activeTheme(readTheme(storage), window.matchMedia('(prefers-color-scheme: dark)').matches);
themeSelect.addEventListener('change', () => {
  document.documentElement.dataset.theme = themeSelect.value;
  saveTheme(storage, themeSelect.value);
});
