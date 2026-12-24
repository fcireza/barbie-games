import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from '../scripts/build.js';
import { SYSTEMS } from '../src/catalog/retro.js';
import { GAMES } from '../src/game/registry.js';

const HASHED = /-[A-Z0-9]{8}\.(js|css)$/;
// Served under a subpath, like GitHub Pages: a reference that climbs above it is broken even if a browser at / would forgive it.
const SITE = 'https://site.invalid/barbie-games/';

let dir;
let files;
let pages;

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'barbie-games-build-'));
  await build(pathToFileURL(`${dir}/`));
  files = (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name).slice(dir.length + 1));
  pages = await Promise.all(files.filter((f) => f.endsWith('.html')).map(async (path) => ({ path, html: await readFile(join(dir, path), 'utf8') })));
});
after(() => rm(dir, { recursive: true, force: true }));

const values = (html, name) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map(([, value]) => value);
const localRefs = (html) => [
  ...['src', 'href', 'data-game-module'].flatMap((name) => values(html, name)),
  ...values(html, 'data-game-preload').flatMap((list) => list.split(' ')),
  ...values(html, 'srcset').flatMap((list) => list.split(',').map((item) => item.trim().split(/\s+/)[0])),
].filter((ref) => !/^(https?:|mailto:|#)/.test(ref));
const script = (path) => readFile(join(dir, path), 'utf8');
const gamePage = (slug) => pages.find((p) => p.path === `play/${slug}/index.html`);
const siteFile = (page, ref) => new URL(ref, SITE + page.path).href.slice(SITE.length);

test('every local reference of every page exists in the build', async () => {
  assert.ok(pages.length > 100);
  const built = new Set(files);
  for (const page of pages) {
    for (const ref of localRefs(page.html)) {
      const url = new URL(ref, SITE + page.path);
      assert.ok(url.href.startsWith(SITE), `${page.path}: ${ref} leaves the site`);
      const file = url.pathname.slice(new URL(SITE).pathname.length).replace(/(^|\/)$/, '$1index.html');
      assert.ok(built.has(file), `${page.path}: ${ref} has no file`);
    }
  }
});

// Ruffle and EmulatorJS are published in folders with their version: their own scripts look for files by name.
const VERSIONED = /(^|\/)(ruffle|emulatorjs)\/\d+\.\d+\.\d+[^/]*\//;
const PLAYERS = ['flash/index.html', 'retro/index.html'];

test('every script and stylesheet reference is hashed or versioned, and only those are published', () => {
  for (const page of pages) for (const ref of localRefs(page.html)) if (/\.(js|css)$/.test(ref) && !VERSIONED.test(ref)) assert.match(ref, HASHED, page.path);
  for (const file of files) if (/\.(js|css)$/.test(file) && !VERSIONED.test(file)) assert.match(file, HASHED);
});

test('the imports between bundles and the images of the stylesheet exist', async () => {
  for (const file of files.filter((f) => /\.(js|css)$/.test(f) && !VERSIONED.test(f))) {
    const source = await script(file);
    const refs = file.endsWith('.css')
      ? [...source.matchAll(/url\("?([^")]+)"?\)/g)]
      : [...source.matchAll(/(?:from|import)\s*\(?"(\.[^"]+)"/g)];
    for (const [, ref] of refs) await access(new URL(ref, pathToFileURL(join(dir, file))));
  }
});

test('the theme script stays classic, in the head and before the stylesheet', async () => {
  for (const { path, html } of pages.filter((p) => !PLAYERS.includes(p.path))) assert.match(html, /<head>[^]*<script src="[^"]*theme-init-\w+\.js"><\/script>[^]*<link rel="stylesheet"[^]*<\/head>/, path);
  assert.doesNotMatch(await script(files.find((f) => f.startsWith('theme-init-'))), /\b(import|export)\b/);
});

test('every page but the gift is locked: the gate is its first script, and it points at the gift page', () => {
  assert.deepEqual(pages.filter(({ html }) => !/^[^]*?<script src="[^"]*gift-gate-\w+\.js" data-hash="[0-9a-f]{64}" data-gift="/.test(html.slice(0, html.indexOf('</script>')))).map(({ path }) => path), ['regalo/index.html']);
  for (const page of pages.filter(({ path }) => path !== 'regalo/index.html')) assert.equal(siteFile(page, values(page.html, 'data-gift')[0]), 'regalo/', page.path);
});

test('Ruffle is published with its wasm files and licences, and only the Flash page loads it', () => {
  const own = files.filter((f) => f.startsWith('ruffle/'));
  for (const kind of [/ruffle\.js$/, /\.wasm$/, /LICENSE_MIT$/, /LICENSE_APACHE$/]) assert.ok(own.some((f) => kind.test(f)), String(kind));
  assert.ok(!own.some((f) => f.endsWith('.map')));
  assert.deepEqual(pages.filter((p) => p.html.includes('ruffle.js')).map((p) => p.path), ['flash/index.html']);
});

test('EmulatorJS is published whole: its loader, script, styles, engines and licence', () => {
  const folder = files.find((f) => /^emulatorjs\/[^/]+\/loader\.js$/.test(f)).replace('loader.js', '');
  const needed = ['emulator.min.js', 'emulator.min.css', 'compression/extract7z.js', 'localization/es-ES.json', 'localization/en-US.json', 'LICENSE'];
  for (const { core } of Object.values(SYSTEMS)) needed.push(`cores/${core}-legacy-wasm.data`, `cores/reports/${core}.json`, `cores/LICENSE-${core}.txt`);
  for (const file of needed) assert.ok(files.includes(folder + file), file);
  for (const { core } of Object.values(SYSTEMS)) assert.ok(!files.includes(`${folder}cores/${core}-wasm.data`), `${core}: the engine we never load does not ship`);
});

test('a page downloads no game by itself: its files are only named in data attributes', () => {
  for (const { path, html } of pages.filter((p) => !PLAYERS.includes(p.path))) {
    assert.doesNotMatch(html, /rel="(modulepreload|preload|prefetch)"/, path);
    for (const ref of values(html, 'src')) assert.doesNotMatch(ref, /game\/|chunks\//, path);
  }
});

test('each game lists all the files its start needs, and only the kart game lists three.js', async () => {
  const isThree = async (file) => (await script(file)).includes('WebGLRenderer');
  for (const slug of ['', ...GAMES]) {
    const page = slug ? gamePage(slug) : pages.find((p) => p.path === 'play/index.html');
    const [entry] = values(page.html, 'data-game-module');
    const listed = new Set(values(page.html, 'data-game-preload')[0].split(' ').map((ref) => siteFile(page, ref)));
    const needed = new Set([siteFile(page, entry)]);
    for (const file of needed) for (const [, ref] of (await script(file)).matchAll(/(?:from|import)\s*\(?"(\.[^"]+)"/g)) needed.add(siteFile({ path: file }, ref));
    assert.deepEqual([...listed].sort(), [...needed].sort(), slug);
    const three = (await Promise.all([...listed].map(isThree))).some(Boolean);
    assert.equal(three, slug === 'kart-racer', slug);
  }
});

test('the build keeps the MIT notice of the vendored three.js, the covers and the plain image names', async () => {
  assert.match(await script('game/vendor/three/LICENSE'), /MIT License[^]*three\.js authors/i);
  for (const cover of await readdir(new URL('../src/assets/covers/', import.meta.url))) assert.ok(files.includes(`covers/${cover}`), cover);
  for (const name of ['favicon.svg', 'logo-mark.svg']) assert.ok(files.includes(name), name);
});
