// Client script loaded on every page (an external module, as the CSP requires): favorites, covers that fail to
// load, the burger menu, the theme icons and, on the home page, the filters of the list. The favorites rules live in favorites.js and the theme rules in theme.js.
import { createFavorites } from './favorites.js';
import { activeTheme, readTheme, saveTheme } from './theme.js';
import { DELTA, isScrolled, nextState } from './header-scroll.js';
import { initFullscreen } from './fullscreen.js';
import { initPauseButton } from './pause-button.js';
import { initGameLauncher } from './game-launcher.js';
import { PAUSE_REQUEST } from '../game/pause.js';
import { cameFrom, filterCards, isFiltering, readParams, showFavoritesEmpty, showNoMatch, toSearch } from './filters.js';

const $ = (id) => document.getElementById(id);

let storage = null;
try {
  storage = window.localStorage;
} catch {
  // blocked storage: favorites stay in memory
}
const favorites = createFavorites(storage);

const home = $('count');
// Every game has one card in the page, in one of the groups; the filter reads what the build wrote on each.
const items = home ? [...document.querySelectorAll('.games .game')] : [];
const cards = items.map(({ dataset: d }) => ({ id: d.id, kind: d.kind, title: d.title, platforms: d.platforms.split('|'), consoles: d.consoles.split('|'), decade: d.decade }));
const showcase = document.querySelector('.showcase');

function apply() {
  const filter = { q: $('q').value, cat: $('cat').value, platform: $('platform').value, console: $('console').value, decade: $('decade').value, fav: $('fav').checked, favorites };
  const filtering = isFiltering(filter);
  const { visible, shown, favoriteCount } = filterCards(cards, filter);
  items.forEach((li, i) => { li.hidden = !visible[i]; });
  // A group hides when none of its cards is visible.
  for (const group of document.querySelectorAll('.game-group')) group.hidden = !group.querySelector('.game:not([hidden])');
  // Results are a plain list: the lead and the large covers go back to compact cards.
  showcase?.classList.toggle('showcase', !filtering);
  $('empty').hidden = !showFavoritesEmpty(filter, favoriteCount);
  $('no-match').hidden = !showNoMatch(filter, shown, favoriteCount);
  history.replaceState(history.state, '', `${location.pathname}${toSearch(filter)}${location.hash}`);
  const { template, all } = $('count').dataset;
  $('count').textContent = filtering ? template.replace('{shown}', shown).replace('{total}', cards.length) : all;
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
  // The header search and the panel controls filter live here; on other pages the form submits to the home page with ?q=.
  const params = readParams(location.search);
  $('q').value = params.q;
  $('cat').value = params.cat;
  $('platform').value = params.platform;
  $('decade').value = params.decade;
  $('console').value = params.console;
  $('fav').checked = params.fav;
  for (const id of ['q', 'cat', 'platform', 'console', 'decade', 'fav']) $(id).addEventListener('input', apply);
  document.querySelector('.site-search').addEventListener('submit', (e) => e.preventDefault());
  $('clear-filters').addEventListener('click', () => {
    for (const id of ['q', 'platform', 'console', 'decade']) $(id).value = '';
    $('cat').value = 'all';
    $('fav').checked = false;
    apply();
    $('q').focus(); // the button is gone
  });
}
render();

// "Volver" on a game page returns to the home page as it was left, search and filters included, when the visitor came from it.
const back = document.querySelector('.back a');
if (back && history.length > 1 && cameFrom(document.referrer, back.href)) {
  const arrived = history.length;
  back.addEventListener('click', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    // A player frame that changes its page adds entries of its own, which one step back would only undo.
    history.go(Math.min(-1, arrived - history.length - 1));
  });
}

// S6: the CSS sizes the game from the height left under --game-top; measure it. On large screens (the query of the overlay
// layout in style.css) a game sits right under its title, so --game-top is its place on the page and the whole frame fits
// with no scroll. Small screens use the height of the pinned header instead.
const wide = window.matchMedia('(min-width: 901px) and (min-height: 521px)');
const game = document.querySelector('.game-frame, .player iframe');
if (game) {
  let fullHeader = 0;
  const measure = () => {
    // Fullscreen (real or simulated) moves the game to the top of the screen; the page offset is unchanged.
    if (document.querySelector('.is-fullscreen') || document.fullscreenElement || document.webkitFullscreenElement) return;
    // On a small screen the title and hint take most of the height, so the game's own offset says nothing there about the
    // room it has once scrolled into view.
    // The header stays pinned, so the room is the viewport under the header (its full size: it shrinks while the page scrolls).
    const bar = document.querySelector('.site-header');
    if (bar && !bar.classList.contains('scrolled')) fullHeader = bar.offsetHeight;
    const top = wide.matches
      ? game.getBoundingClientRect().top + window.scrollY
      : (fullHeader || (bar ? bar.offsetHeight : 0)) + 8;
    document.documentElement.style.setProperty('--game-top', `${Math.round(top)}px`);
  };
  measure();
  window.addEventListener('resize', measure);
  window.addEventListener('load', measure);
  initFullscreen(document, window, measure);
  initPauseButton(document);
  initGameLauncher(document);
}

// The burger menu: a dialog panel over a blurred overlay. Opening locks the page scroll and moves focus into the
// panel; closing (close button, overlay, Escape) puts focus back on the burger.
const burger = $('menu-toggle');
const panel = $('menu-panel');
const overlay = $('menu-overlay');
// While it is open the rest of the page is inert, so Tab and a late focus() of the game cannot leave the panel.
const behind = [...document.body.children].filter((el) => el !== panel && el !== overlay);
function setMenu(open) {
  if (open) $('game')?.dispatchEvent(new CustomEvent(PAUSE_REQUEST, { detail: 'pause' })); // the panel covers a running game
  burger.setAttribute('aria-expanded', String(open));
  burger.setAttribute('aria-label', open ? burger.dataset.close : burger.dataset.open);
  panel.hidden = overlay.hidden = !open;
  document.documentElement.classList.toggle('menu-open', open);
  for (const el of behind) el.inert = open;
  updateHeader();
  (open ? panel : burger).focus();
}
const menuOpen = () => !panel.hidden;
burger.addEventListener('click', () => setMenu(!menuOpen()));
$('menu-close').addEventListener('click', () => setMenu(false));
overlay.addEventListener('click', () => setMenu(false));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menuOpen()) setMenu(false);
});

// The games listen to the keyboard on the window: what is typed in the search or the menu stops here.
document.addEventListener('keydown', (e) => {
  if (e.target.closest?.('.site-search, .menu-panel')) e.stopPropagation();
});

// The theme icon buttons show the mode in force (the system's until the user chooses), apply a change to the
// whole page at once and remember it.
const themeButtons = [...document.querySelectorAll('.theme-btn')];
const markTheme = (mode) => {
  for (const b of themeButtons) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
};
const showTheme = () => markTheme(activeTheme(readTheme(storage), window.matchMedia('(prefers-color-scheme: dark)').matches));
showTheme();
for (const b of themeButtons) {
  b.addEventListener('click', () => {
    document.documentElement.dataset.theme = b.dataset.mode;
    saveTheme(storage, b.dataset.mode);
    markTheme(b.dataset.mode);
  });
}

// Another tab changed the favorites or the theme, or Back restored this page as it was left: show what is saved now.
function readAgain() {
  favorites.reload();
  render();
  const theme = readTheme(storage);
  if (theme) document.documentElement.dataset.theme = theme;
  showTheme();
}
window.addEventListener('storage', readAgain);
window.addEventListener('pageshow', (e) => { if (e.persisted) readAgain(); });

// S11 adds a .scrolled class (phones shrink the header past about 10px from the top, whatever compact is).
// S10: scrolling down leaves only the search pinned; scrolling up, the top of the page or an open menu bring the full
// header back. --bar-h is the height the header slides up by (the title row plus its gap), measured on load and resize.
const header = document.querySelector('.site-header');
let lastY = window.scrollY;
function updateHeader() {
  const y = window.scrollY;
  const compact = nextState({ y, lastY, open: burger.getAttribute('aria-expanded') === 'true', compact: header.classList.contains('compact') });
  header.classList.toggle('compact', compact);
  const scrolled = isScrolled(y);
  const changed = scrolled !== header.classList.contains('scrolled');
  header.classList.toggle('scrolled', scrolled);
  if (changed) measureBar(); // the shrink changes the title row, so the slide distance is measured again
  if (Math.abs(y - lastY) >= DELTA) lastY = y;
}
const measureBar = () => header.style.setProperty('--bar-h', `${header.querySelector('.site-search').offsetTop - header.querySelector('.site-bar').offsetTop}px`);
updateHeader();
measureBar();
// With motion the sizes change over 0.2s; measure again once they settle so --bar-h matches the final layout.
header.addEventListener('transitionend', measureBar);
window.addEventListener('resize', () => {
  updateHeader();
  measureBar();
});
window.addEventListener('load', () => {
  updateHeader();
  measureBar();
});
let ticking = false;
window.addEventListener('scroll', () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    updateHeader();
  });
}, { passive: true });
