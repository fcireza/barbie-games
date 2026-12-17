// Client script loaded on every page (an external module, as the CSP requires): favorites, covers that fail to
// load and, on the home page, the filters of the list. The favorites rules live in favorites.js.
import { createFavorites } from './favorites.js';

const $ = (id) => document.getElementById(id);
const normalize = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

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
  const q = normalize($('q').value);
  const cat = $('cat').value;
  const platform = $('platform').value;
  const decade = $('decade').value;
  let shown = 0;
  let favoriteCards = 0;
  for (const li of cards) {
    const favorite = favorites.has(li.dataset.id);
    if (favorite) favoriteCards++;
    const visible =
      (!q || li.dataset.title.includes(q)) &&
      (cat === 'all' || (cat === 'favorites' ? favorite : li.dataset.kind === cat)) &&
      (!platform || li.dataset.platforms.split('|').includes(platform)) &&
      (!decade || li.dataset.decade === decade);
    li.hidden = !visible;
    if (visible) shown++;
  }
  document.querySelector('.featured').hidden = Boolean(q || cat !== 'all' || platform || decade);
  $('empty').hidden = !(cat === 'favorites' && favoriteCards === 0);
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
const missing = (img) => img.closest('.cover')?.classList.add('no-cover');
document.addEventListener('error', (e) => e.target.matches?.('.cover img') && missing(e.target), true);
for (const img of document.querySelectorAll('.cover img')) if (img.complete && img.naturalWidth === 0) missing(img);

if (home) {
  // The header form filters live here; on other pages it submits to the home page with ?q=&cat=.
  const params = new URLSearchParams(location.search);
  $('q').value = params.get('q') ?? '';
  const cat = params.get('cat');
  if ([...$('cat').options].some((o) => o.value === cat)) $('cat').value = cat;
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
