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
  // Home groups (S9): original games first, then the catalog games; an entry of another kind stays with the originals.
  const GROUPS = [['original', t.groupOriginal], ['catalog', t.groupCatalog]];
  const inGroup = (e, id) => (e.kind === 'catalog') === (id === 'catalog');
  const featuredCards = (id) => entries.filter((e) => inGroup(e, id)).flatMap((e) => (e.group === 'featured' ? [e.card(t)] : e.featuredCard ? [e.featuredCard(t)] : []));
  const listCards = (id) => listed.filter((e) => inGroup(e, id)).map((e) => e.card(t));
  const featured = GROUPS.map(([id, title]) => [id, title, featuredCards(id)]).filter(([, , cards]) => cards.length > 0)
    .map(([id, title, cards]) => `<div class="game-group" data-group="${id}">
<h3>${escapeHtml(title)}</h3>
<ul>
${cards.join('\n')}
</ul>
</div>`).join('\n');
  const lists = GROUPS.map(([id, title]) => [id, title, listCards(id)]).filter(([, , cards]) => cards.length > 0)
    .map(([id, title, cards]) => `<section class="game-group" data-group="${id}">
<h2>${escapeHtml(title)}</h2>
<ul class="games">
${cards.join('\n')}
</ul>
</section>`).join('\n');
  const body = `<div class="intro">
<h1>${t.siteTitle}</h1>
<p>${fill(t.summary, { n: listed.length })}</p>
</div>
<main>
<section class="featured">
<h2>${t.featured}</h2>
${featured}
</section>
<p id="count" aria-live="polite" data-template="${escapeHtml(t.count)}"></p>
<p id="empty" hidden>${escapeHtml(t.favEmpty)}</p>
${lists}
</main>
<footer><p>${t.footer}</p></footer>`;
  return page({ t, title: t.siteTitle, root: prefix ? '../' : '', switchHref: prefix ? '../' : 'en/', body, facets: { platforms, decades } });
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
