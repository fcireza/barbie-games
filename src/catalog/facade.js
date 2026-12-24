// The only entry point of the catalog: hides the entry factory, the registry, the strings,
// the home order and the page shell.
import { GAMES } from '../game/registry.js';
import { CONSOLES } from './consoles.js';
import { createEntryFactory } from './entries.js';
import { escapeHtml, fill, page } from './shell.js';
import { STRINGS } from './strings.js';

const LANGS = [
  ['', () => ({ ...STRINGS.es, other: STRINGS.en })],
  ['en/', () => ({ ...STRINGS.en, other: STRINGS.es })],
];

// The original game that opens the home page with its poster. Change it here: any slug of src/game/registry.js or 'rainbow-paws'.
export const LEAD = 'pet-home';

// The home groups in order (S5): [group of the entry, its title, the class of its list]. A `showcase` list draws large covers.
const GROUPS = [
  ['original', (t) => t.groupOriginal, 'games showcase'],
  ['fairytopia', (t) => t.groupFairytopia, 'games'],
  ['catalog', (t) => t.groupCatalog, 'games'],
];

function homePage(entries, t, prefix, lead) {
  const platforms = [...new Set(entries.flatMap((e) => e.facets?.platforms ?? []))].sort((a, b) => a.localeCompare(b));
  const decades = [...new Set(entries.map((e) => e.facets?.decade).filter(Boolean))].sort();
  const consoles = CONSOLES.filter((c) => entries.some((e) => e.facets?.consoles?.includes(c.id))); // only those with games
  const isLead = (e) => e.slug === lead;
  // Every entry is rendered once, in its group; the lead goes first in its own.
  const groups = GROUPS.map(([id, title, list]) => {
    const own = entries.filter((e) => e.group === id);
    const cards = [...own.filter(isLead).map((e) => e.card(t, { lead: true })), ...own.filter((e) => !isLead(e)).map((e) => e.card(t))];
    return cards.length === 0 ? '' : `<section class="game-group" data-group="${id}">
<h2>${escapeHtml(title(t))}</h2>
<ul class="${list}">
${cards.join('\n')}
</ul>
</section>`;
  }).filter(Boolean).join('\n');
  // The count line carries its unfiltered text in the page, so nothing moves when app.js runs.
  const all = escapeHtml(fill(t.summary, { n: entries.length }));
  const body = `<div class="intro">
<p id="count" aria-live="polite" data-template="${escapeHtml(t.count)}" data-all="${all}">${all}</p>
</div>
<main>
<p id="empty" hidden>${escapeHtml(t.favEmpty)}</p>
<div id="no-match" hidden>
<p>${escapeHtml(t.noMatch)}</p>
<button type="button" id="clear-filters" class="card-button">${escapeHtml(t.clearFilters)}</button>
</div>
${groups}
</main>
<footer><p>${t.footer}</p></footer>`;
  return page({ t, title: t.siteTitle, description: fill(t.homeDescription, { n: entries.length }), path: '', root: prefix ? '../' : '', switchHref: prefix ? '../' : 'en/', body, facets: { platforms, consoles, decades } });
}

// The sources of the site today: Rainbow Paws, each registry game, then the playable catalog games (S8).
export const defaultSources = (games) => [
  { kind: 'rainbow-paws' },
  ...GAMES.map((slug) => ({ kind: 'original-game', data: { slug } })),
  ...games.filter((g) => g.play.length > 0).map((g) => ({ kind: 'catalog-game', data: g })),
];

// options.sources replaces the default list of { kind, data }; options.factory is the entry factory that builds them
// (register a new kind on it, then list it in the sources); options.lead is the slug of the lead game.
export function createCatalog(games, { sources = defaultSources(games), factory = createEntryFactory(), lead = LEAD } = {}) {
  const entries = sources.map(({ kind, data }) => factory.create(kind, data));
  const lost = entries.find((e) => !GROUPS.some(([id]) => id === e.group));
  if (lost) throw new Error(`unknown home group "${lost.group}"`);
  if (entries.some((e) => e.slug) && !entries.some((e) => e.slug === lead)) throw new Error(`unknown lead "${lead}"`);
  return {
    // Spanish at the root, English under en/: [{ path, html }].
    files() {
      const files = [];
      for (const [prefix, makeT] of LANGS) {
        const t = makeT();
        files.push({ path: `${prefix}index.html`, html: homePage(entries, t, prefix, lead) });
        for (const entry of entries) files.push(...entry.pages(t, prefix));
      }
      return files;
    },
    home(lang) {
      const [prefix, makeT] = lang === 'en' ? LANGS[1] : LANGS[0];
      return homePage(entries, makeT(), prefix, lead);
    },
  };
}
