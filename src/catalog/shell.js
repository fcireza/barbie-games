// The page shell shared by every page: CSP, language switch, stylesheet and optional script.
// Only Internet Archive embeds may load in frames.

export const CSP = "default-src 'self'; frame-src https://archive.org; img-src 'self'";

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k]);

export function page({ t, title, root, switchHref, body, script, module }) {
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
<nav class="lang-switch"><a href="${switchHref}" hreflang="${t.other.lang}" lang="${t.other.lang}">${t.other.switchLabel}</a></nav>
${body}
${script ? `<script${module ? ' type="module"' : ''} src="${root}${script}"></script>` : ''}
</body>
</html>
`;
}
