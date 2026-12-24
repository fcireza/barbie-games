// The page shell shared by every page: CSP, header (title, burger, search) and menu panel (language switcher and close in its header, filters, theme), favorites notice, stylesheet
// and scripts. Only Internet Archive embeds may load in frames and only its covers may load as images.

import { giftGate } from './gate.js';

export const CSP = "default-src 'self'; frame-src 'self' https://archive.org; img-src 'self' https://archive.org";

// Where the site is published. The language alternates in the head need absolute URLs; every other link is relative.
// The pages with our own players fetch their games from here.
export const ARCHIVE_PRECONNECT = '<link rel="preconnect" href="https://cors.archive.org" crossorigin>';

export const SITE_URL = 'https://fcireza.github.io/patitas-pixel/';

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k]);

const svg = (body, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
const ICONS = {
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  light: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  dark: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  reading: svg('<path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5zM12 6.5v13"/>'),
};

// S5: the Detener / Stop button of a catalog player; hidden until game-launcher.js shows it while the emulator loads or runs.
export const stopControl = (t) => `<button type="button" class="player-stop" hidden>${svg('<rect x="6" y="6" width="12" height="12" rx="1"/>')}<span>${escapeHtml(t.stop)}</span></button>`;

// S5: the fullscreen toggle (icon only; fullscreen.js flips aria-pressed and the label) and the in-game rotate hint
// that CSS shows only in fullscreen on a narrow portrait screen. Both go inside the container that goes fullscreen.
// S4: the pause toggle of the original game pages (pause-button.js flips aria-pressed and the label from the game's reports).
export const pauseControl = (t) => `<button type="button" class="pause-toggle" aria-pressed="false" aria-label="${escapeHtml(t.pause)}" data-pause="${escapeHtml(t.pause)}" data-resume="${escapeHtml(t.resume)}">${svg('<path d="M9 5v14M15 5v14"/>', 'pause-bars')}${svg('<path d="M8 5l11 7-11 7z"/>', 'pause-play')}</button>`;

// The pause card of the original games (pause-button.js shows it): Restart and Menu appear only in the games that offer them.
export const pauseCard = (t, controlsHtml) => `<div class="pause-card" role="dialog" aria-label="${escapeHtml(t.pause)}" hidden>
<div class="card-box">
<p class="card-title">${escapeHtml(t.pause)}</p>
<div class="card-buttons">
<button type="button" class="card-button" data-action="resume">${escapeHtml(t.keepPlaying)}</button>
<button type="button" class="card-button card-button-secondary" data-action="restart" hidden>${escapeHtml(t.restart)}</button>
<button type="button" class="card-button card-button-secondary" data-action="menu" hidden>${escapeHtml(t.menu)}</button>
<button type="button" class="card-button card-button-secondary" data-on="${escapeHtml(t.soundOn)}" data-off="${escapeHtml(t.soundOff)}" data-action="sound" hidden>${escapeHtml(t.soundOn)}</button>
</div>
<p class="card-text">${controlsHtml}</p>
</div>
</div>`;

// On a phone held upright, Play opens this first (turn-card.js): the games are 16:9 and unreadable at that width.
export const turnCard = (t) => `<div class="turn-card" role="dialog" aria-label="${escapeHtml(t.turnTitle)}" hidden>
<div class="card-box">
${svg('<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M17 12h.01"/>', 'turn-icon')}
<p class="card-title">${escapeHtml(t.turnTitle)}</p>
<p class="card-text">${escapeHtml(t.turnText)}</p>
<div class="card-buttons">
<button type="button" class="card-button" data-action="fullscreen">${escapeHtml(t.turnPlay)}</button>
<button type="button" class="card-button card-button-secondary" data-action="stay">${escapeHtml(t.turnStay)}</button>
</div>
</div>
</div>`;

export const fullscreenControls = (t) => `<button type="button" class="fs-toggle" aria-pressed="false" aria-label="${escapeHtml(t.fullscreen)}" data-enter="${escapeHtml(t.fullscreen)}" data-exit="${escapeHtml(t.exitFullscreen)}">${svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', 'fs-expand')}${svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>', 'fs-compress')}</button>
<div class="fs-hint">${t.rotateHint}</div>`;

// The filter controls of the panel (home page only). `facets` is { platforms, consoles: [{ id, name }], decades } built from the listed entries.
function filterControls(t, { platforms, consoles, decades }) {
  const option = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  const cats = [['all', t.catAll], ['original', t.catOriginal], ['catalog', t.catCatalog]];
  return `<div class="menu-middle">
<h3 class="menu-subtitle">${escapeHtml(t.filters)}</h3>
<div class="menu-filters">
<select id="cat" name="cat" aria-label="${escapeHtml(t.category)}">${cats.map(([v, l]) => option(v, l)).join('')}</select>
<select id="platform" name="platform" aria-label="${escapeHtml(t.platform)}"><option value="">${escapeHtml(t.allPlatforms)}</option>${platforms.map((p) => option(p, p)).join('')}</select>
<select id="console" name="console" aria-label="${escapeHtml(t.consoleLabel)}"><option value="">${escapeHtml(t.allConsoles)}</option>${consoles.map((c) => option(c.id, c.name)).join('')}</select>
<select id="decade" name="decade" aria-label="${escapeHtml(t.decadeLabel)}"><option value="">${escapeHtml(t.allDecades)}</option>${decades.map((d) => option(d, fill(t.decade, { d }))).join('')}</select>
<label class="switch"><input type="checkbox" id="fav" name="fav" role="switch"><span class="switch-track" aria-hidden="true"></span><span>${escapeHtml(t.favoritesOnly)}</span></label>
</div>
</div>
`;
}

// The two-state ESP | ENG switcher of the panel header: the current language is a marked non-link, the other the link.
function langToggle(t, switchHref) {
  const items = [['es', t.langEs], ['en', t.langEn]].map(([lang, label]) => lang === t.lang
    ? `<span aria-current="true">${escapeHtml(label)}</span>`
    : `<a href="${switchHref}" hreflang="${lang}" lang="${lang}">${escapeHtml(label)}</a>`);
  return `<div class="lang-toggle" role="group" aria-label="${escapeHtml(t.language)}">${items.join('')}</div>`;
}

// The compact header: row 1 the title and the burger, row 2 the centered search (one input + icon button). The burger
// opens the panel (dialog) that app.js shows: filters on the home page (`facets`), then theme and language everywhere.
// `root` is the site root seen from the page; the search form submits to the home page of the page's language.
// The logo: a pixel paw with a bow. Colours come from the theme (the paw takes the link colour, the bow a soft accent).
const LOGO = '<svg class="site-logo" viewBox="0 0 112 112" aria-hidden="true" focusable="false"><g class="logo-paw"><rect x="10" y="40" width="20" height="20" rx="6"/><rect x="34" y="20" width="20" height="20" rx="6"/><rect x="58" y="20" width="20" height="20" rx="6"/><rect x="82" y="40" width="20" height="20" rx="6"/><rect x="24" y="62" width="64" height="38" rx="14"/></g><g class="logo-bow"><path d="M56 12 42 4v16z"/><path d="M56 12 70 4v16z"/><circle cx="56" cy="12" r="4"/></g></svg>';

function header(t, root, switchHref, facets) {
  const home = `${root || './'}${t.lang === 'en' ? 'en/' : ''}`;
  const themes = [['light', t.themeLight], ['dark', t.themeDark], ['reading', t.themeReading]];
  return `<header class="site-header">
<div class="site-bar">
<a class="site-title" href="${home}">${LOGO}<span>${escapeHtml(t.siteTitle)}</span></a>
<button type="button" id="menu-toggle" class="burger" aria-expanded="false" aria-controls="menu-panel" aria-label="${escapeHtml(t.openMenu)}" data-open="${escapeHtml(t.openMenu)}" data-close="${escapeHtml(t.closeMenu)}"><span class="bar"></span><span class="bar"></span><span class="bar"></span></button>
</div>
<form class="site-search" role="search" method="get" action="${home}">
<input type="search" id="q" name="q" placeholder="${escapeHtml(t.search)}" aria-label="${escapeHtml(t.search)}">
<button type="submit" aria-label="${escapeHtml(t.searchButton)}">${ICONS.search}</button>
</form>
</header>
<div id="menu-overlay" class="menu-overlay" hidden></div>
<div id="menu-panel" class="menu-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(t.menu)}" tabindex="-1" hidden>
<div class="menu-head"><h2>${escapeHtml(t.menu)}</h2><div class="menu-head-end">${langToggle(t, switchHref)}<button type="button" id="menu-close" class="menu-close" aria-label="${escapeHtml(t.closeMenu)}">${svg('<path d="M6 6l12 12M18 6 6 18"/>')}</button></div></div>
${facets ? filterControls(t, facets) : ''}<div class="theme-group" role="group" aria-label="${escapeHtml(t.theme)}">${themes.map(([v, l]) => `<button type="button" class="theme-btn" data-mode="${v}" aria-pressed="false" aria-label="${escapeHtml(l)}">${ICONS[v]}</button>`).join('')}</div>
</div>
<p id="fav-notice" class="notice" role="status" hidden data-text="${escapeHtml(t.favUnavailable)}"></p>`;
}

// `path` is the page's path in Spanish, seen from the site root ('' for the home page); the English one is the same under en/.
export function page({ t, title, description, path, root, switchHref, body, script, module, facets, head = '' }) {
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}">
<link rel="alternate" hreflang="es" href="${SITE_URL}${escapeHtml(path)}">
<link rel="alternate" hreflang="en" href="${SITE_URL}en/${escapeHtml(path)}">
${giftGate(root)}<script src="${root}theme-init.js"></script>
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${root}style.css">
${head}</head>
<body>
${header(t, root, switchHref, facets)}
${body}
<script type="module" src="${root}app.js"></script>
${script ? `<script${module ? ' type="module"' : ''} src="${root}${script}"></script>` : ''}
</body>
</html>
`;
}
