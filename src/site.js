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

const CSP = "default-src 'self'; frame-src https://archive.org; img-src 'self'";

const SOURCE_LABELS = { wikipedia: 'Wikipedia', wikidata: 'Wikidata', 'internet-archive': 'Internet Archive' };

const searchText = (title) =>
  title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const decade = (year) => (year ? String(Math.floor(year / 10) * 10) : '');

function page({ title, root, body, script }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
${body}
${script ? `<script src="${root}${script}"></script>` : ''}
</body>
</html>
`;
}

function details(game) {
  const rows = [
    ['Year', game.year ?? 'Unknown'],
    ['Platforms', game.platforms.join(', ') || 'Unknown'],
    ['Publisher', game.publisher ?? 'Unknown'],
    ['Developer', game.developer ?? 'Unknown'],
  ];
  return `<dl class="details">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join('')}</dl>`;
}

function links(items, label) {
  return items.map((item) => `<li><a href="${escapeHtml(item.url)}" rel="noopener">${escapeHtml(label(item))}</a></li>`).join('\n');
}

export function renderGame(game) {
  const players = game.play
    .map((p) => `<figure class="player">
<iframe src="${escapeHtml(p.embedUrl)}" title="${escapeHtml(game.title)} (${escapeHtml(p.emulator)})" width="800" height="600" allowfullscreen loading="lazy"></iframe>
<figcaption>Runs in the Internet Archive emulator (${escapeHtml(p.emulator)}). <a href="${escapeHtml(p.url)}" rel="noopener">Open on archive.org</a></figcaption>
</figure>`)
    .join('\n');
  const notPlayable = game.play.length
    ? ''
    : `<p class="notice">Not playable in the browser: no in-browser emulator is available for this game.</p>`;
  const archived = game.archived.length
    ? `<h2>Archived copies</h2><ul>${links(game.archived, (a) => `archive.org/details/${a.identifier}`)}</ul>`
    : '';
  const body = `<header><a href="../../">&larr; All Barbie games</a></header>
<main>
<h1>${escapeHtml(game.title)}</h1>
${details(game)}
${players}
${notPlayable}
${archived}
<h2>Sources</h2>
<ul>${links(game.sources, (s) => SOURCE_LABELS[s.name] ?? s.name)}</ul>
</main>`;
  return page({ title: `${game.title} — Barbie Games`, root: '../../', body });
}

// The user's star franchise, shown above the full list (S7).
const FEATURED = { title: 'Barbie: Fairytopia', match: /fairytopia/i };

const card = (g) => `<a href="games/${g.id}/"><span class="title">${escapeHtml(g.title)}</span>
<span class="meta">${escapeHtml([g.year, g.platforms.join(', ')].filter(Boolean).join(' · '))}</span>
${g.play.length ? '<span class="badge">Play</span>' : ''}</a>`;

export function renderIndex(games) {
  const playable = games.filter((g) => g.play.length).length;
  const platforms = [...new Set(games.flatMap((g) => g.platforms))].sort((a, b) => a.localeCompare(b));
  const decades = [...new Set(games.map((g) => decade(g.year)).filter(Boolean))].sort();
  const option = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
  const items = games
    .map((g) => `<li class="game" data-title="${escapeHtml(searchText(g.title))}" data-platforms="${escapeHtml(g.platforms.join('|'))}" data-decade="${decade(g.year)}" data-playable="${g.play.length > 0}">
${card(g)}</li>`)
    .join('\n');
  const featured = games.filter((g) => FEATURED.match.test(g.title)).sort((a, b) => b.play.length - a.play.length);
  const body = `<header>
<h1>Barbie Games</h1>
<p>${games.length} games, ${playable} playable in the browser.</p>
</header>
<main>
${featured.length ? `<section class="featured">
<h2>Featured: ${escapeHtml(FEATURED.title)}</h2>
<ul>
${featured.map((g) => `<li class="featured-game">${card(g)}</li>`).join('\n')}
</ul>
</section>` : ''}
<form class="filters" role="search">
<input type="search" id="q" placeholder="Search a title" aria-label="Search a title">
<select id="platform" aria-label="Platform"><option value="">All platforms</option>${platforms.map((p) => option(p, p)).join('')}</select>
<select id="decade" aria-label="Decade"><option value="">All decades</option>${decades.map((d) => option(d, `${d}s`)).join('')}</select>
<label><input type="checkbox" id="playable"> Playable only</label>
</form>
<p id="count" aria-live="polite"></p>
<ul class="games">
${items}
</ul>
</main>
<footer><p>Games run on the Internet Archive; this site hosts no game files. Barbie is a trademark of Mattel.</p></footer>`;
  return page({ title: 'Barbie Games', root: '', body, script: 'app.js' });
}
