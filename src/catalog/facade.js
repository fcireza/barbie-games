// The only entry point of the catalog: hides the entry factory, the registry, the strings,
// the featured selection and the page shell.
import { GAMES } from '../game/registry.js';
import { createEntryFactory, decade } from './entries.js';
import { escapeHtml, fill, page } from './shell.js';
import { STRINGS } from './strings.js';

// The user's star franchise, shown above the full list (S7).
const FEATURED = /fairytopia/i;

const LANGS = [
  ['', () => ({ ...STRINGS.es, other: STRINGS.en })],
  ['en/', () => ({ ...STRINGS.en, other: STRINGS.es })],
];

function homePage(games, entries, t, prefix) {
  const platforms = [...new Set(games.flatMap((g) => g.platforms))].sort((a, b) => a.localeCompare(b));
  const decades = [...new Set(games.map((g) => decade(g.year)).filter(Boolean))].sort();
  const option = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  const items = entries.games.map((e) => e.card(t)).join('\n');
  const featured = [
    entries.paws.card(t),
    ...entries.originals.map((e) => e.card(t)),
    ...entries.games.filter((e, i) => FEATURED.test(games[i].title)).map((e) => e.featuredCard(t)),
  ];
  const body = `<header>
<h1>${t.siteTitle}</h1>
<p>${fill(t.summary, { n: games.length })}</p>
</header>
<main>
<section class="featured">
<h2>${t.featured}</h2>
<ul>
${featured.join('\n')}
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

// Only playable games are built (S8).
export function createCatalog(allGames) {
  const games = allGames.filter((g) => g.play.length > 0);
  const factory = createEntryFactory();
  const entries = {
    paws: factory.create('original-game', { slug: '' }),
    originals: GAMES.map((slug) => factory.create('original-game', { slug })),
    games: games.map((g) => factory.create('catalog-game', g)),
  };
  return {
    // Spanish at the root, English under en/: [{ path, html }].
    files() {
      const files = [];
      for (const [prefix, makeT] of LANGS) {
        const t = makeT();
        files.push({ path: `${prefix}index.html`, html: homePage(games, entries, t, prefix) });
        for (const entry of [entries.paws, ...entries.originals, ...entries.games]) files.push(...entry.pages(t, prefix));
      }
      return files;
    },
    home(lang) {
      const [prefix, makeT] = lang === 'en' ? LANGS[1] : LANGS[0];
      return homePage(games, entries, makeT(), prefix);
    },
  };
}
