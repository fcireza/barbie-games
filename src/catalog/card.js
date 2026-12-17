// The one card of the site: cover, title, meta line and favorite button. The home list and the featured section
// render it with this function; `kind` is 'original' or 'catalog', `id` the stable favorite id.
import { escapeHtml } from './shell.js';

export const COVER = { width: 112, height: 70 };

// The favorite button; the page script toggles aria-pressed and the label between data-add and data-remove.
export const favButton = (t, id) =>
  `<button type="button" class="fav" data-id="${escapeHtml(id)}" aria-pressed="false" aria-label="${escapeHtml(t.favAdd)}" data-add="${escapeHtml(t.favAdd)}" data-remove="${escapeHtml(t.favRemove)}"></button>`;

export const card = (t, { kind, id, href, title, meta, cover, filter = '' }) => `<li class="game" data-kind="${kind}" data-id="${escapeHtml(id)}"${filter}>
<a href="${escapeHtml(href)}"><span class="cover"><img src="${escapeHtml(cover)}" alt="" loading="lazy" width="${COVER.width}" height="${COVER.height}"></span><span class="text"><span class="title">${escapeHtml(title)}</span>
<span class="meta">${escapeHtml(meta)}</span></span></a>
${favButton(t, id)}
</li>`;
