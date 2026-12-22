// The one card of the site: cover, title, meta line and favorite button. Every group of the home page renders it with
// this function; `kind` is 'original' or 'catalog', `id` the stable favorite id. style.css draws it compact, or with a
// large cover on top inside a `.showcase` list, so the same markup serves both looks.
import { escapeHtml } from './shell.js';

// Cover size in CSS pixels. style.css sizes `.cover` with the same numbers (the CSP forbids inline styles, so the
// markup and the stylesheet each carry them); a test in test/site.test.js fails when they differ.
export const COVER = { width: 112, height: 70 };
// The files of an original game (src/assets/covers/): <slug>.webp for its card, <slug>-poster.webp for the lead and the start screen.
export const ORIGINAL_COVER = { width: 672, height: 420 }; // twice the showcase card, for sharp screens
export const POSTER = { width: 1280, height: 720 };

// The site root as seen from the home page of the language: '' for Spanish, '../' under en/. Cards sit on that
// page, so their own files (covers/<slug>.webp) are reached from there.
export const homeRoot = (t) => (t.lang === 'en' ? '../' : '');

// The favorite button; the page script toggles aria-pressed and the label between data-add and data-remove.
export const favButton = (t, id) =>
  `<button type="button" class="fav" data-id="${escapeHtml(id)}" aria-pressed="false" aria-label="${escapeHtml(t.favAdd)}" data-add="${escapeHtml(t.favAdd)}" data-remove="${escapeHtml(t.favRemove)}"></button>`;

// `lead` makes it the lead of the home page: its image loads first and a call to play closes the text (inside the
// card's one link, so it adds no second target).
export const card = (t, { kind, id, href, title, meta, cover, size = COVER, lead = false, filter = '' }) => `<li class="game${lead ? ' game-lead' : ''}" data-kind="${kind}" data-id="${escapeHtml(id)}"${filter}>
<a href="${escapeHtml(href)}"><span class="cover"><img src="${escapeHtml(cover)}" alt="" ${lead ? 'fetchpriority="high"' : 'loading="lazy"'} width="${size.width}" height="${size.height}"></span><span class="text"><span class="title">${escapeHtml(title)}</span>
<span class="meta">${escapeHtml(meta)}</span>${lead ? `\n<span class="lead-play">${escapeHtml(t.play)}</span>` : ''}</span></a>
${favButton(t, id)}
</li>`;
