// Renders the static site from the catalog. Only Internet Archive embeds may load in frames,
// and the pages link game files only through the Archive: nothing is hosted here.

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

import { GAMES } from './game/registry.js';
import * as cloudGlide from './game/cloud-glide/strings.js';
import * as colorWorkshop from './game/color-workshop/strings.js';
import * as rainbowBeat from './game/rainbow-beat/strings.js';
import * as crystalMemory from './game/crystal-memory/strings.js';
import * as pawValley from './game/paw-valley/strings.js';
import * as pawWardrobe from './game/paw-wardrobe/strings.js';

// Page text of each original game, by slug (the order of GAMES decides the home list).
const GAME_STRINGS = {
  'cloud-glide': cloudGlide,
  'color-workshop': colorWorkshop,
  'rainbow-beat': rainbowBeat,
  'crystal-memory': crystalMemory,
  'paw-valley': pawValley,
  'paw-wardrobe': pawWardrobe,
};

const CSP = "default-src 'self'; frame-src https://archive.org; img-src 'self'";

const STRINGS = {
  es: {
    lang: 'es', switchLabel: 'Español', siteTitle: 'Juegos de Barbie',
    summary: '{n} juegos para jugar en el navegador.',
    featured: 'Destacado: Barbie: Fairytopia',
    decade: 'Década de {d}', count: '{shown} de {total} juegos',
    back: 'Todos los juegos de Barbie',
    year: 'Año', platforms: 'Plataformas', publisher: 'Editora', developer: 'Desarrolladora', unknown: 'Desconocido',
    archived: 'Copias archivadas', sources: 'Fuentes',
    search: 'Buscar un título', platform: 'Plataforma', decadeLabel: 'Década',
    allPlatforms: 'Todas las plataformas', allDecades: 'Todas las décadas',
    emulator: 'Corre en el emulador de Internet Archive ({e}).', open: 'Abrir en archive.org',
    footer: 'Los juegos corren en Internet Archive; este sitio no aloja archivos de juegos. Barbie es una marca de Mattel.',
    playCard: 'Jugá Patitas del Arcoíris', playCardMeta: 'Juego original · Barbie y Lula · en el navegador',
    playTitle: 'Patitas del Arcoíris', playBack: 'Volver a Juegos de Barbie',
    howTo: 'Volá a izquierda y derecha para atrapar los cristales de los 7 colores del arcoíris y esquivá las nubes de tormenta. Juntá un cristal de cada color para pasar de nivel; tenés 3 corazones y 5 niveles.',
    controls: 'Controles: flechas ← → o A/D, o mantené apretado el lado izquierdo/derecho de la pantalla. P o Esc pausan.',
    canvasLabel: 'Juego Patitas del Arcoíris',
    game: {
      title: 'Patitas del Arcoíris', choose: 'Elegí tu perrita', barbie: 'Barbie', lula: 'Lula',
      barbieDesc: 'Maltés blanca y esponjosa', lulaDesc: 'Parecida a una maltés, de pelo negro',
      level: 'Nivel', score: 'Puntos', paused: 'Pausa', resume: 'P o Esc para seguir',
      levelComplete: '¡Nivel completo!', next: 'Enter o toque para el siguiente nivel',
      won: '¡Ganaste! Juntaste todo el arcoíris', gameover: 'Fin del juego', restart: 'Enter o toque para jugar de nuevo',
      levels: { meadow: 'Pradera de Tréboles', clouds: 'Mar de Nubes', sunset: 'Atardecer de Caramelo', night: 'Noche de Estrellas', aurora: 'Aurora Boreal' },
      hints: { clouds: '¡Cuidado con el viento!', sunset: '¡Los cristales rebotan!', night: 'Viento y más tormentas', aurora: 'Viento y cristales que rebotan' },
      colors: { red: 'rojo', orange: 'naranja', yellow: 'amarillo', green: 'verde', blue: 'azul', indigo: 'índigo', violet: 'violeta' },
    },
  },
  en: {
    lang: 'en', switchLabel: 'English', siteTitle: 'Barbie Games',
    summary: '{n} games playable in the browser.',
    featured: 'Featured: Barbie: Fairytopia',
    decade: '{d}s', count: '{shown} of {total} games',
    back: 'All Barbie games',
    year: 'Year', platforms: 'Platforms', publisher: 'Publisher', developer: 'Developer', unknown: 'Unknown',
    archived: 'Archived copies', sources: 'Sources',
    search: 'Search a title', platform: 'Platform', decadeLabel: 'Decade',
    allPlatforms: 'All platforms', allDecades: 'All decades',
    emulator: 'Runs in the Internet Archive emulator ({e}).', open: 'Open on archive.org',
    footer: 'Games run on the Internet Archive; this site hosts no game files. Barbie is a trademark of Mattel.',
    playCard: 'Play Rainbow Paws', playCardMeta: 'Original game · Barbie and Lula · in the browser',
    playTitle: 'Rainbow Paws', playBack: 'Back to Barbie Games',
    howTo: 'Fly left and right to catch crystals in the 7 colors of the rainbow and dodge the storm clouds. Collect one crystal of every color to finish a level; you have 3 hearts and 5 levels.',
    controls: 'Controls: ← → arrows or A/D, or hold the left/right side of the screen. P or Esc pauses.',
    canvasLabel: 'Rainbow Paws game',
    game: {
      title: 'Rainbow Paws', choose: 'Choose your pup', barbie: 'Barbie', lula: 'Lula',
      barbieDesc: 'White, fluffy Maltese', lulaDesc: 'Maltese-like, with black hair',
      level: 'Level', score: 'Score', paused: 'Paused', resume: 'P or Esc to resume',
      levelComplete: 'Level complete!', next: 'Enter or tap for the next level',
      won: 'You win! You collected the whole rainbow', gameover: 'Game over', restart: 'Enter or tap to play again',
      levels: { meadow: 'Clover Meadow', clouds: 'Sea of Clouds', sunset: 'Candy Sunset', night: 'Starry Night', aurora: 'Aurora Sky' },
      hints: { clouds: 'Watch out for the wind!', sunset: 'Crystals bounce!', night: 'Wind and more storms', aurora: 'Wind and bouncing crystals' },
      colors: { red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', blue: 'blue', indigo: 'indigo', violet: 'violet' },
    },
  },
};
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k]);

const SOURCE_LABELS = { wikipedia: 'Wikipedia', wikidata: 'Wikidata', 'internet-archive': 'Internet Archive' };

const searchText = (title) =>
  title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const decade = (year) => (year ? String(Math.floor(year / 10) * 10) : '');

function page({ t, title, root, switchHref, body, script, module }) {
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
<nav class="lang-switch"><a href="${switchHref}" hreflang="${t.other.lang}" lang="${t.other.lang}">${t.other.switchLabel}</a></nav>
${body}
${script ? `<script${module ? ' type="module"' : ''} src="${root}${script}"></script>` : ''}
</body>
</html>
`;
}

function details(game, t) {
  const rows = [
    [t.year, game.year ?? t.unknown],
    [t.platforms, game.platforms.join(', ') || t.unknown],
    [t.publisher, game.publisher ?? t.unknown],
    [t.developer, game.developer ?? t.unknown],
  ];
  return `<dl class="details">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join('')}</dl>`;
}

function links(items, label) {
  return items.map((item) => `<li><a href="${escapeHtml(item.url)}" rel="noopener">${escapeHtml(label(item))}</a></li>`).join('\n');
}

function gamePage(game, t, prefix) {
  // prefix is '' for Spanish and 'en/' for English; the page lives at <prefix>games/<id>/.
  const up = prefix ? '../../../' : '../../';
  const switchHref = prefix ? `${up}games/${game.id}/` : `${up}en/games/${game.id}/`;
  const players = game.play
    .map((p) => `<figure class="player">
<iframe src="${escapeHtml(p.embedUrl)}" title="${escapeHtml(game.title)} (${escapeHtml(p.emulator)})" width="800" height="600" allowfullscreen loading="lazy"></iframe>
<figcaption>${escapeHtml(fill(t.emulator, { e: p.emulator }))} <a href="${escapeHtml(p.url)}" rel="noopener">${t.open}</a></figcaption>
</figure>`)
    .join('\n');
  const archived = game.archived.length
    ? `<h2>${t.archived}</h2><ul>${links(game.archived, (a) => `archive.org/details/${a.identifier}`)}</ul>`
    : '';
  const body = `<header><a href="../../">&larr; ${t.back}</a></header>
<main>
<h1>${escapeHtml(game.title)}</h1>
${details(game, t)}
${players}
${archived}
<h2>${t.sources}</h2>
<ul>${links(game.sources, (s) => SOURCE_LABELS[s.name] ?? s.name)}</ul>
</main>`;
  return page({ t, title: `${game.title} — ${t.siteTitle}`, root: up, switchHref, body });
}

// The user's star franchise, shown above the full list (S7).
const FEATURED = /fairytopia/i;

const card = (g) => `<a href="games/${g.id}/"><span class="title">${escapeHtml(g.title)}</span>
<span class="meta">${escapeHtml([g.year, g.platforms.join(', ')].filter(Boolean).join(' · '))}</span></a>`;

const gameCard = (slug, t) => {
  const g = GAME_STRINGS[slug][t.lang];
  return `<li class="featured-game play-card"><a href="play/${slug}/"><span class="title">${escapeHtml(g.title)}</span>
<span class="meta">${escapeHtml(g.card)}</span></a></li>`;
};

function indexPage(games, t, prefix) {
  const platforms = [...new Set(games.flatMap((g) => g.platforms))].sort((a, b) => a.localeCompare(b));
  const decades = [...new Set(games.map((g) => decade(g.year)).filter(Boolean))].sort();
  const option = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  const items = games
    .map((g) => `<li class="game" data-title="${escapeHtml(searchText(g.title))}" data-platforms="${escapeHtml(g.platforms.join('|'))}" data-decade="${decade(g.year)}">
${card(g)}</li>`)
    .join('\n');
  const featured = games.filter((g) => FEATURED.test(g.title));
  const playCard = `<li class="featured-game play-card"><a href="play/"><span class="title">${escapeHtml(t.playCard)}</span>
<span class="meta">${escapeHtml(t.playCardMeta)}</span></a></li>`;
  const body = `<header>
<h1>${t.siteTitle}</h1>
<p>${fill(t.summary, { n: games.length })}</p>
</header>
<main>
<section class="featured">
<h2>${t.featured}</h2>
<ul>
${[playCard, ...GAMES.map((slug) => gameCard(slug, t)), ...featured.map((g) => `<li class="featured-game">${card(g)}</li>`)].join('\n')}
</ul>
</section>
<form class="filters" role="search">
<input type="search" id="q" placeholder="${t.search}" aria-label="${t.search}">
<select id="platform" aria-label="${t.platform}"><option value="">${t.allPlatforms}</option>${platforms.map((p) => option(p, p)).join('')}</select>
<select id="decade" aria-label="${t.decadeLabel}"><option value="">${t.allDecades}</option>${decades.map((d) => option(d, fill(t.decade, { d }))).join('')}</select>
</form>
<p id="count" aria-live="polite" data-template="${escapeHtml(t.count)}"></p>
<ul class="games">
${items}
</ul>
</main>
<footer><p>${t.footer}</p></footer>`;
  return page({ t, title: t.siteTitle, root: prefix ? '../' : '', switchHref: prefix ? '../' : 'en/', body, script: 'app.js' });
}

// The original browser games (src/game/): one page per language, the script loaded as an external module (CSP).
// `slug` is '' for Rainbow Paws (play/) and the game folder for the others (play/<slug>/).
function playPage(t, prefix, { slug, script, title, howTo, controls, canvasLabel, game }) {
  const depth = (prefix ? 2 : 1) + (slug ? 1 : 0);
  const root = '../'.repeat(depth);
  const here = slug ? `play/${slug}/` : 'play/';
  const switchHref = prefix ? `${root}${here}` : `${root}en/${here}`;
  const body = `<header><a href="${slug ? '../../' : '../'}">&larr; ${t.playBack}</a></header>
<main class="play">
<h1>${escapeHtml(title)}</h1>
<p>${howTo}</p>
<p>${controls}</p>
<div class="game-frame" id="game" data-strings="${escapeHtml(JSON.stringify(game))}">
<canvas id="game-canvas" width="960" height="540" tabindex="0" aria-label="${escapeHtml(canvasLabel)}"></canvas>
</div>
</main>
<footer><p>${t.footer}</p></footer>`;
  return page({ t, title: `${title} — ${t.siteTitle}`, root, switchHref, body, script, module: true });
}

// Returns [{ path, html }]: Spanish at the root, English under en/. Only playable games are built (S8).
export function renderSite(catalog) {
  const games = catalog.filter((g) => g.play.length > 0);
  const files = [];
  for (const [prefix, t] of [['', { ...STRINGS.es, other: STRINGS.en }], ['en/', { ...STRINGS.en, other: STRINGS.es }]]) {
    files.push({ path: `${prefix}index.html`, html: indexPage(games, t, prefix) });
    files.push({ path: `${prefix}play/index.html`, html: playPage(t, prefix, { script: 'game/main.js', title: t.playTitle, howTo: t.howTo, controls: t.controls, canvasLabel: t.canvasLabel, game: t.game }) });
    for (const slug of GAMES) {
      const g = GAME_STRINGS[slug][t.lang];
      files.push({ path: `${prefix}play/${slug}/index.html`, html: playPage(t, prefix, { slug, script: `game/${slug}/main.js`, ...g }) });
    }
    for (const g of games) files.push({ path: `${prefix}games/${g.id}/index.html`, html: gamePage(g, t, prefix) });
  }
  return files;
}
