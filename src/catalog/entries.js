// Entry factory: each kind of catalog entry knows its home-page card and its pages.
// An entry is { group, card(t, { lead }), pages(t, prefix) } plus, optionally, facets { platforms, consoles, decade } (the home
// filters) and slug (originals: what the lead is chosen by). `group` is the home group that shows it, 'original',
// 'fairytopia' or 'catalog'; the home page renders each entry once, in that group.
// A new kind is registered with register(kind, create) and added to the sources given to createCatalog(),
// so the home page and the files include it without editing the factory or the facade logic.
import { normalize } from '../assets/filters.js'; // the same rule the home page applies to what you type
import { ORIGINAL_COVER, POSTER, card, favButton, homeRoot } from './card.js';
import { flashSource, swfUrl } from './flash.js';
import { consolesOf } from './consoles.js';
import { cartridge, retroSource } from './retro.js';
import { ARCHIVE_PRECONNECT, escapeHtml, fill, fullscreenControls, page, pauseCard, pauseControl, stopControl, turnCard } from './shell.js';
import { CARD_LINES, GAME_STRINGS } from './strings.js';

// The user's star franchise: its own group, above the rest of the catalog (S7).
const FAIRYTOPIA = /fairytopia/i;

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

// Our own player for an Archive item, { kind, src, note }, or null when the Archive's player runs it.
function ownPlayer(id, t) {
  if (swfUrl(id)) return { kind: 'flash', src: flashSource(id), note: t.flashEmulator };
  if (cartridge(id)) return { kind: 'retro', src: retroSource(id, t.lang), note: t.retroEmulator };
  return null;
}

// A player may run and keep its saves, but not open windows or take the visitor to another page.
const SANDBOX = 'allow-scripts allow-same-origin allow-pointer-lock allow-downloads';

function gamePage(game, t, prefix) {
  // prefix is '' for Spanish and 'en/' for English; the page lives at <prefix>games/<id>/.
  const up = prefix ? '../../../' : '../../';
  const switchHref = prefix ? `${up}games/${game.id}/` : `${up}en/games/${game.id}/`;
  const players = game.play
    .map((p, i) => [p, i, ownPlayer(p.identifier, t)])
    .map(([p, i, own]) => `<figure class="player"${own ? ` data-own="${own.kind}"` : ''}>
<div class="game-poster player-poster" data-state="idle" data-loading="${escapeHtml(t.loadingEmulator)}">
<img class="poster-art" src="https://archive.org/services/img/${escapeHtml(p.identifier)}" alt=""${i > 0 ? ' loading="lazy"' : ''}>
<div class="poster-body">
<p class="poster-title">${escapeHtml(game.title)}</p>
<button type="button" class="poster-play">${escapeHtml(t.play)}</button>
<p class="poster-status" role="status" aria-live="polite"></p>
<div class="poster-progress" aria-hidden="true"><span></span></div>
<p class="poster-slow" hidden>${escapeHtml(t.slow)}</p>
<a class="poster-open" href="${escapeHtml(p.url)}" rel="noopener" hidden>${t.open}</a>
</div>
</div>
<iframe ${own ? `data-src="${up}${escapeHtml(own.src)}" data-fallback="${escapeHtml(p.embedUrl)}"` : `data-src="${escapeHtml(p.embedUrl)}"`} title="${escapeHtml(game.title)} (${escapeHtml(p.emulator)})" width="800" height="600" allow="autoplay; fullscreen; gamepad" allowfullscreen sandbox="${SANDBOX}"></iframe>
${stopControl(t)}
${fullscreenControls(t)}
<figcaption>${escapeHtml(own ? own.note : fill(t.emulator, { e: p.emulator }))} <a href="${escapeHtml(p.url)}" rel="noopener">${t.open}</a></figcaption>
</figure>`)
    .join('\n');
  const hint = players ? `<p class="rotate-hint">${t.rotateHint}</p>\n` : '';
  const archived = game.archived.length
    ? `<h2>${t.archived}</h2><ul>${links(game.archived, (a) => `archive.org/details/${a.identifier}`)}</ul>`
    : '';
  const body = `<p class="back"><a href="../../">&larr; ${t.back}</a></p>
<main class="play play-catalog">
<div class="title-row">
<h1>${escapeHtml(game.title)}</h1>
${favButton(t, game.id)}
</div>
${hint}${players}
<section class="about-game">
${details(game, t)}
${archived}
<h2>${t.sources}</h2>
<ul>${links(game.sources, (s) => SOURCE_LABELS[s.name] ?? s.name)}</ul>
</section>
</main>`;
  const facts = [game.year, game.platforms.join(', ')].filter(Boolean).join(', ');
  const description = fill(t.catalogDescription, { title: game.title, facts: facts && ` (${facts})` });
  return page({ t, title: `${game.title} — ${t.siteTitle}`, description, path: `games/${game.id}/`, root: up, switchHref, body, head: game.play.some((p) => ownPlayer(p.identifier, t)) ? `${ARCHIVE_PRECONNECT}\n` : '' });
}

const coverUrl = (game) => `https://archive.org/services/img/${game.play[0].identifier}`;

// A playable item of data/games.json. Its cover is the Internet Archive thumbnail of its first playable item.
function catalogGame(game) {
  return {
    kind: 'catalog',
    group: FAIRYTOPIA.test(game.title) ? 'fairytopia' : 'catalog',
    facets: { platforms: game.platforms, consoles: consolesOf(game), decade: decade(game.year) },
    card: (t) =>
      card(t, {
        kind: 'catalog',
        id: game.id,
        href: `games/${game.id}/`,
        title: game.title,
        meta: [game.year, game.platforms.join(', ')].filter(Boolean).join(' · '),
        cover: coverUrl(game),
        filter: ` data-title="${escapeHtml(normalize(game.title))}" data-platforms="${escapeHtml(game.platforms.join('|'))}" data-decade="${decade(game.year)}" data-consoles="${consolesOf(game).join('|')}"`,
      }),
    pages: (t, prefix) => [{ path: `${prefix}games/${game.id}/index.html`, html: gamePage(game, t, prefix) }],
  };
}

const MODELS = ['pet-home', 'kart-racer']; // the games that play with the 3D models of the dogs

// The original browser games (src/game/): one page per language, the game module is imported by game-launcher.js after the Jugar click (data-game-module; the CSP forbids inline scripts).
// `dir` is the folder under the site root ('play/' or 'play/<slug>/').
function playPage(t, prefix, { dir, script, slug, id, title, line, howTo, controls, controlsTouch, canvasLabel, game }) {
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
<p class="rotate-hint">${t.rotateHint}</p>
<div class="game-frame" id="game" data-strings="${escapeHtml(JSON.stringify(game))}" data-game-module="${root}${script}"${MODELS.includes(slug) ? ` data-art="${root}pets/barbie.webp"` : ''}>
<div class="game-poster" data-state="idle" data-loading="${escapeHtml(t.loading)}" data-load-error="${escapeHtml(t.loadError)}" data-play="${escapeHtml(t.play)}" data-retry="${escapeHtml(t.retry)}">
<img class="poster-art" src="${root}covers/${slug}-poster.webp" alt="" width="${POSTER.width}" height="${POSTER.height}">
<div class="poster-body">
<p class="poster-title">${escapeHtml(title)}</p>
<button type="button" class="poster-play">${escapeHtml(t.play)}</button>
<p class="poster-status" role="status" aria-live="polite"></p>
</div>
</div>
<canvas id="game-canvas" width="960" height="540" tabindex="0" aria-label="${escapeHtml(canvasLabel)}"></canvas>
<p class="game-controls">${controlsHtml}</p>
${pauseCard(t, controlsHtml)}
${slug === 'paw-wardrobe' ? '' : turnCard(t)}
${pauseControl(t)}
${fullscreenControls(t)}
</div>
<section class="instructions">
<h2>${escapeHtml(t.howToPlay)}</h2>
<p>${howTo}</p>
<p>${controlsHtml}</p>
</section>
</main>
<footer><p>${t.footer}</p></footer>`;
  return page({ t, title: `${title} — ${t.siteTitle}`, description: fill(t.playDescription, { title, line }), path: dir, root, switchHref, body });
}

// An original browser game at `dir`. `slug` makes its favorite id (original:<slug>), its cover (covers/<slug>.webp) and its
// poster (covers/<slug>-poster.webp). `strings(t)` resolves its texts for a language:
// { title, line, howTo, controls, controlsTouch (optional), canvasLabel, game }; `line` is the one line under the card title.
function playEntry({ slug, dir, script, strings }) {
  const id = `original:${slug}`;
  return {
    kind: 'original',
    group: 'original',
    slug,
    facets: { platforms: [], decade: '' },
    card: (t, { lead = false } = {}) => {
      const { title, line } = strings(t);
      return card(t, {
        kind: 'original',
        id,
        href: dir,
        title,
        meta: line,
        cover: `${homeRoot(t)}covers/${slug}${lead ? '-poster' : ''}.webp`,
        size: lead ? POSTER : ORIGINAL_COVER,
        lead,
        filter: ` data-title="${escapeHtml(normalize(title))}" data-platforms="" data-decade="" data-consoles=""`,
      });
    },
    pages: (t, prefix) => [{ path: `${prefix}${dir}index.html`, html: playPage(t, prefix, { dir, script, slug, id, ...strings(t) }) }],
  };
}

// Rainbow Paws at play/; its strings are the site strings.
const rainbowPaws = () =>
  playEntry({
    slug: 'rainbow-paws',
    dir: 'play/',
    script: 'game/main.js',
    strings: (t) => ({ title: t.playTitle, line: CARD_LINES['rainbow-paws'][t.lang], howTo: t.howTo, controls: t.controls, controlsTouch: t.controlsTouch, canvasLabel: t.canvasLabel, game: t.game }),
  });

// A registry game at play/<slug>/; its strings are GAME_STRINGS[slug].
const originalGame = ({ slug }) =>
  playEntry({
    slug,
    dir: `play/${slug}/`,
    script: `game/${slug}/main.js`,
    strings: (t) => ({ ...GAME_STRINGS[slug][t.lang], line: CARD_LINES[slug][t.lang] }),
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
