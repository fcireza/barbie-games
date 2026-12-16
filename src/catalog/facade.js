// The only entry point of the catalog: hides the entry factory, the registry, the strings,
// the featured selection and the page shell.
import { GAMES } from '../game/registry.js';
import { createEntryFactory } from './entries.js';
import { escapeHtml, fill, page } from './shell.js';
import { STRINGS } from './strings.js';

const LANGS = [
  ['', () => ({ ...STRINGS.es, other: STRINGS.en })],
  ['en/', () => ({ ...STRINGS.en, other: STRINGS.es })],
];

function homePage(entries, t, prefix) {
  const listed = entries.filter((e) => e.group === 'list');
  const platforms = [...new Set(listed.flatMap((e) => e.facets?.platforms ?? []))].sort((a, b) => a.localeCompare(b));
  const decades = [...new Set(listed.map((e) => e.facets?.decade).filter(Boolean))].sort();
  const option = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  const items = listed.map((e) => e.card(t)).join('\n');
  const featured = entries.flatMap((e) => (e.group === 'featured' ? [e.card(t)] : e.featuredCard ? [e.featuredCard(t)] : []));
  const body = `<header>
<h1>${t.siteTitle}</h1>
<p>${fill(t.summary, { n: listed.length })}</p>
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

// The sources of the site today: Rainbow Paws, each registry game, then the playable catalog games (S8).
export const defaultSources = (games) => [
  { kind: 'rainbow-paws' },
  ...GAMES.map((slug) => ({ kind: 'original-game', data: { slug } })),
  ...games.filter((g) => g.play.length > 0).map((g) => ({ kind: 'catalog-game', data: g })),
];

// options.sources replaces the default list of { kind, data }; options.factory is the entry factory that builds them
// (register a new kind on it, then list it in the sources).
export function createCatalog(games, { sources = defaultSources(games), factory = createEntryFactory() } = {}) {
  const entries = sources.map(({ kind, data }) => factory.create(kind, data));
  return {
    // Spanish at the root, English under en/: [{ path, html }].
    files() {
      const files = [];
      for (const [prefix, makeT] of LANGS) {
        const t = makeT();
        files.push({ path: `${prefix}index.html`, html: homePage(entries, t, prefix) });
        for (const entry of entries) files.push(...entry.pages(t, prefix));
      }
      return files;
    },
    home(lang) {
      const [prefix, makeT] = lang === 'en' ? LANGS[1] : LANGS[0];
      return homePage(entries, makeT(), prefix);
    },
  };
}
