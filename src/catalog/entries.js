// Entry factory: each kind of catalog entry knows its home-page card and its pages.
// An entry is { group, card(t), pages(t, prefix) } plus, optionally, facets { platforms, decade }
// (the home filters) and, for the featured section, an optional featuredCard(t). `group` says where the
// home page shows it: 'featured' (card in the featured section) or 'list' (card in the main game list).
// A new kind is registered with register(kind, create) and added to the sources given to createCatalog(),
// so the home page and the files include it without editing the factory or the facade logic.
import { normalize } from '../assets/filters.js'; // the same rule the home page applies to what you type
import { card, favButton, homeRoot } from './card.js';
import { escapeHtml, fill, fullscreenControls, page, pauseControl, stopControl } from './shell.js';
import { GAME_STRINGS } from './strings.js';

// The user's star franchise, shown above the full list (S7).
const FEATURED = /fairytopia/i;

const SOURCE_LABELS = { wikipedia: 'Wikipedia', wikidata: 'Wikidata', 'internet-archive': 'Internet Archive' };

export const decade = (year) => (year ? String(Math.floor(year / 10) * 10) : '');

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
<div class="game-poster player-poster" data-state="idle" data-loading="${escapeHtml(t.loadingEmulator)}">
<img class="poster-art" src="https://archive.org/services/img/${escapeHtml(p.identifier)}" alt="">
<div class="poster-body">
<p class="poster-title">${escapeHtml(game.title)}</p>
<button type="button" class="poster-play">${escapeHtml(t.play)}</button>
<p class="poster-status" role="status" aria-live="polite"></p>
<div class="poster-progress" aria-hidden="true"><span></span></div>
<p class="poster-slow" hidden>${escapeHtml(t.slow)}</p>
<a class="poster-open" href="${escapeHtml(p.url)}" rel="noopener" hidden>${t.open}</a>
</div>
</div>
<iframe data-src="${escapeHtml(p.embedUrl)}" title="${escapeHtml(game.title)} (${escapeHtml(p.emulator)})" width="800" height="600" allowfullscreen></iframe>
${stopControl(t)}
${fullscreenControls(t)}
<figcaption>${escapeHtml(fill(t.emulator, { e: p.emulator }))} <a href="${escapeHtml(p.url)}" rel="noopener">${t.open}</a></figcaption>
</figure>`)
    .join('\n');
  const hint = players ? `<p class="rotate-hint">${t.rotateHint}</p>\n` : '';
  const archived = game.archived.length
    ? `<h2>${t.archived}</h2><ul>${links(game.archived, (a) => `archive.org/details/${a.identifier}`)}</ul>`
    : '';
  const body = `<p class="back"><a href="../../">&larr; ${t.back}</a></p>
<main>
<div class="title-row">
<h1>${escapeHtml(game.title)}</h1>
${favButton(t, game.id)}
</div>
${details(game, t)}
${archived}
<h2>${t.sources}</h2>
<ul>${links(game.sources, (s) => SOURCE_LABELS[s.name] ?? s.name)}</ul>
${hint}${players}
</main>`;
  return page({ t, title: `${game.title} — ${t.siteTitle}`, root: up, switchHref, body });
}


const coverUrl = (game) => `https://archive.org/services/img/${game.play[0].identifier}`;

// A playable item of data/games.json. Its cover is the Internet Archive thumbnail of its first playable item.
function catalogGame(game) {
  const entry = {
    kind: 'catalog',
    group: 'list',
    facets: { platforms: game.platforms, decade: decade(game.year) },
    card: (t) =>
      card(t, {
        kind: 'catalog',
        id: game.id,
        href: `games/${game.id}/`,
        title: game.title,
        meta: [game.year, game.platforms.join(', ')].filter(Boolean).join(' · '),
        cover: coverUrl(game),
        filter: ` data-title="${escapeHtml(normalize(game.title))}" data-platforms="${escapeHtml(game.platforms.join('|'))}" data-decade="${decade(game.year)}"`,
      }),
    pages: (t, prefix) => [{ path: `${prefix}games/${game.id}/index.html`, html: gamePage(game, t, prefix) }],
  };
  if (FEATURED.test(game.title)) entry.featuredCard = entry.card;
  return entry;
}

// The original browser games (src/game/): one page per language, the game module is imported by game-launcher.js after the Jugar click (data-game-module; the CSP forbids inline scripts).
// `dir` is the folder under the site root ('play/' or 'play/<slug>/').
function playPage(t, prefix, { dir, script, slug, id, title, howTo, controls, controlsTouch, canvasLabel, game }) {
  const controlsHtml = controlsTouch ? `<span class="for-keys">${controls}</span><span class="for-touch">${controlsTouch}</span>` : controls;
  const depth = dir.split('/').length - 1;
  const root = '../'.repeat(depth + (prefix ? 1 : 0));
  const switchHref = prefix ? `${root}${dir}` : `${root}en/${dir}`;
  const body = `<p class="back"><a href="${'../'.repeat(depth)}">&larr; ${t.playBack}</a></p>
<main class="play">
<div class="title-row">
<h1>${escapeHtml(title)}</h1>
${favButton(t, id)}
</div>
<p>${howTo}</p>
<p>${controlsHtml}</p>
<p class="rotate-hint">${t.rotateHint}</p>
<div class="game-frame" id="game" data-strings="${escapeHtml(JSON.stringify(game))}" data-game-module="${root}${script}">
<div class="game-poster" data-state="idle" data-loading="${escapeHtml(t.loading)}" data-load-error="${escapeHtml(t.loadError)}" data-play="${escapeHtml(t.play)}" data-retry="${escapeHtml(t.retry)}">
<img class="poster-art" src="${root}covers/${slug}.png" alt="">
<div class="poster-body">
<p class="poster-title">${escapeHtml(title)}</p>
<button type="button" class="poster-play">${escapeHtml(t.play)}</button>
<p class="poster-status" role="status" aria-live="polite"></p>
</div>
</div>
<canvas id="game-canvas" width="960" height="540" tabindex="0" aria-label="${escapeHtml(canvasLabel)}"></canvas>
<p class="game-controls">${controlsHtml}</p>
${pauseControl(t)}
${fullscreenControls(t)}
</div>
</main>
<footer><p>${t.footer}</p></footer>`;
  return page({ t, title: `${title} — ${t.siteTitle}`, root, switchHref, body });
}

// An original browser game at `dir`, listed in the home list and featured. `slug` makes its favorite id
// (original:<slug>) and its cover (covers/<slug>.png). `strings(t)` resolves its texts for a language:
// { cardTitle, cardMeta, title, howTo, controls, controlsTouch (optional), canvasLabel, game }.
function playEntry({ slug, dir, script, strings }) {
  const id = `original:${slug}`;
  const entry = {
    kind: 'original',
    group: 'list',
    facets: { platforms: [], decade: '' },
    card: (t) => {
      const { cardTitle, cardMeta } = strings(t);
      return card(t, {
        kind: 'original',
        id,
        href: dir,
        title: cardTitle,
        meta: cardMeta,
        cover: `${homeRoot(t)}covers/${slug}.png`,
        filter: ` data-title="${escapeHtml(normalize(cardTitle))}" data-platforms="" data-decade=""`,
      });
    },
    pages: (t, prefix) => {
      const { cardTitle, cardMeta, ...text } = strings(t);
      return [{ path: `${prefix}${dir}index.html`, html: playPage(t, prefix, { dir, script, slug, id, ...text }) }];
    },
  };
  entry.featuredCard = entry.card;
  return entry;
}

// Rainbow Paws at play/; its strings are the site strings.
const rainbowPaws = () =>
  playEntry({
    slug: 'rainbow-paws',
    dir: 'play/',
    script: 'game/main.js',
    strings: (t) => ({ cardTitle: t.playCard, cardMeta: t.playCardMeta, title: t.playTitle, howTo: t.howTo, controls: t.controls, controlsTouch: t.controlsTouch, canvasLabel: t.canvasLabel, game: t.game }),
  });

// A registry game at play/<slug>/; its strings are GAME_STRINGS[slug].
const originalGame = ({ slug }) =>
  playEntry({
    slug,
    dir: `play/${slug}/`,
    script: `game/${slug}/main.js`,
    strings: (t) => {
      const { card, ...rest } = GAME_STRINGS[slug][t.lang];
      return { cardTitle: rest.title, cardMeta: card, ...rest };
    },
  });

export function createEntryFactory() {
  const kinds = new Map();
  const factory = {
    register(kind, create) {
      kinds.set(kind, create);
      return factory;
    },
    create(kind, data) {
      const create = kinds.get(kind);
      if (!create) throw new Error(`unknown entry kind "${kind}"`);
      return create(data);
    },
  };
  return factory.register('catalog-game', catalogGame).register('rainbow-paws', rainbowPaws).register('original-game', originalGame);
}
