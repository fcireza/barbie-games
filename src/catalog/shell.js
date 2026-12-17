// The page shell shared by every page: CSP, header (title, search, theme selector, language switch), favorites notice, stylesheet
// and scripts. Only Internet Archive embeds may load in frames and only its covers may load as images.

export const CSP = "default-src 'self'; frame-src https://archive.org; img-src 'self' https://archive.org";

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k]);

// The compact header. `root` is the site root seen from the page; the search form submits to the home page of the
// page's language, which applies ?q=&cat= on load.
function header(t, root, switchHref) {
  const home = `${root || './'}${t.lang === 'en' ? 'en/' : ''}`;
  const cats = [['all', t.catAll], ['original', t.catOriginal], ['catalog', t.catCatalog], ['favorites', t.catFavorites]];
  const themes = [['light', t.themeLight], ['dark', t.themeDark], ['reading', t.themeReading]];
  return `<header class="site-header">
<a class="site-title" href="${home}">${escapeHtml(t.siteTitle)}</a>
<form class="site-search" role="search" method="get" action="${home}">
<input type="search" id="q" name="q" placeholder="${escapeHtml(t.search)}" aria-label="${escapeHtml(t.search)}">
<select id="cat" name="cat" aria-label="${escapeHtml(t.category)}">${cats.map(([v, l]) => `<option value="${v}">${escapeHtml(l)}</option>`).join('')}</select>
<button type="submit">${escapeHtml(t.searchButton)}</button>
</form>
<select id="theme" class="theme-select" aria-label="${escapeHtml(t.theme)}">${themes.map(([v, l]) => `<option value="${v}">${escapeHtml(l)}</option>`).join('')}</select>
<nav class="lang-switch"><a href="${switchHref}" hreflang="${t.other.lang}" lang="${t.other.lang}">${t.other.switchLabel}</a></nav>
</header>
<p id="fav-notice" class="notice" role="status" hidden data-text="${escapeHtml(t.favUnavailable)}"></p>`;
}

export function page({ t, title, root, switchHref, body, script, module }) {
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${escapeHtml(title)}</title>
<script src="${root}theme-init.js"></script>
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
${header(t, root, switchHref)}
${body}
<script type="module" src="${root}app.js"></script>
${script ? `<script${module ? ' type="module"' : ''} src="${root}${script}"></script>` : ''}
</body>
</html>
`;
}
