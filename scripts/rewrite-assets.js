// Points the local references of a rendered page to the built files. Pure: the pages are rendered with the source names
// (app.js, game/<slug>/main.js), and only the build knows the hashed ones.
const REFERENCE = /(\s)(src|href|srcset|data-game-module|data-emulator|data-art)="([^"]*)"/g;
const SITE = 'https://site.invalid/site/'; // a subpath, so that a reference that climbs above the site is caught

// `site.bundles` maps a source name to { file, preload } (preload: every file its start needs); `site.files` holds the
// other files of the site. Paths are relative to the site root. A local reference that is in neither throws.
export function rewriteAssets(html, page, { bundles, files }) {
  const root = '../'.repeat(page.split('/').length - 1);

  // The bundle behind a reference, or undefined when the reference can stay as it is.
  const lookup = (ref) => {
    const url = new URL(ref, SITE + page);
    if (url.origin !== new URL(SITE).origin) return undefined;
    const path = url.href.startsWith(SITE) ? decodeURIComponent(url.pathname.slice(new URL(SITE).pathname.length)) : null;
    const bundle = bundles.get(path);
    if (!bundle && !files.has(path === '' || path?.endsWith('/') ? `${path}index.html` : path)) {
      throw new Error(`${page}: "${ref}" has no built file`);
    }
    return bundle;
  };

  return html.replace(REFERENCE, (match, space, name, value) => {
    if (name === 'srcset') {
      for (const candidate of value.split(',')) lookup(candidate.trim().split(/\s+/)[0]);
      return match;
    }
    const bundle = lookup(value);
    if (!bundle) return match;
    const preload = name === 'data-game-module' ? ` data-game-preload="${bundle.preload.map((file) => root + file).join(' ')}"` : '';
    return `${space}${name}="${root}${bundle.file}"${preload}`;
  });
}
