// Entry factory: each kind of catalog entry knows its home-list card and its pages.
// A new kind is added with register(kind, create), without editing the factory or the facade.
import { escapeHtml, fill, page } from './shell.js';
import { GAME_STRINGS } from './strings.js';

const SOURCE_LABELS = { wikipedia: 'Wikipedia', wikidata: 'Wikidata', 'internet-archive': 'Internet Archive' };

const searchText = (title) =>
  title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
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


const card = (g) => `<a href="games/${g.id}/"><span class="title">${escapeHtml(g.title)}</span>
<span class="meta">${escapeHtml([g.year, g.platforms.join(', ')].filter(Boolean).join(' · '))}</span></a>`;

// A playable item of data/games.json.
function catalogGame(game) {
  return {
    card: () => `<li class="game" data-title="${escapeHtml(searchText(game.title))}" data-platforms="${escapeHtml(game.platforms.join('|'))}" data-decade="${decade(game.year)}">
${card(game)}</li>`,
    featuredCard: () => `<li class="featured-game">${card(game)}</li>`,
    pages: (t, prefix) => [{ path: `${prefix}games/${game.id}/index.html`, html: gamePage(game, t, prefix) }],
  };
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


// An original browser game: Rainbow Paws (slug '') at play/, each registry slug at play/<slug>/.
function originalGame({ slug }) {
  const strings = (t) => (slug ? GAME_STRINGS[slug][t.lang] : { title: t.playTitle, howTo: t.howTo, controls: t.controls, canvasLabel: t.canvasLabel, game: t.game });
  return {
    card: (t) => {
      const [title, meta] = slug ? [GAME_STRINGS[slug][t.lang].title, GAME_STRINGS[slug][t.lang].card] : [t.playCard, t.playCardMeta];
      return `<li class="featured-game play-card"><a href="play/${slug ? `${slug}/` : ''}"><span class="title">${escapeHtml(title)}</span>
<span class="meta">${escapeHtml(meta)}</span></a></li>`;
    },
    pages: (t, prefix) => {
      const { title, howTo, controls, canvasLabel, game } = strings(t);
      const path = `${prefix}play/${slug ? `${slug}/` : ''}index.html`;
      return [{ path, html: playPage(t, prefix, { slug, script: slug ? `game/${slug}/main.js` : 'game/main.js', title, howTo, controls, canvasLabel, game }) }];
    },
  };
}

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
  return factory.register('catalog-game', catalogGame).register('original-game', originalGame);
}
