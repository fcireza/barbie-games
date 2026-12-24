// Generates the static site in dist/ from data/games.json: pages, minified bundles with hashed names, and images.
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as esbuild from 'esbuild';
import { renderSite } from '../src/site.js';
import { flashPage } from '../src/catalog/flash.js';
import { giftPage } from '../src/catalog/gift.js';
import { SYSTEMS, retroPage } from '../src/catalog/retro.js';
import { validateGame } from '../src/schema.js';
import { publishable } from '../src/review.js';
import { GAMES } from '../src/game/registry.js';
import { rewriteAssets } from './rewrite-assets.js';

const root = new URL('../', import.meta.url);

// What the site is made of. Bundles: name in the pages -> source. The pages load the first group; the games load on Play.
const PAGE_BUNDLES = {
  'app.js': 'src/assets/app.js',
  'theme-init.js': 'src/assets/theme-init.js',
  'style.css': 'src/assets/style.css',
  'flash.js': 'src/assets/flash.js',
  'retro.js': 'src/assets/retro.js',
  'own-player.css': 'src/assets/own-player.css',
  'gift-gate.js': 'src/assets/gift-gate.js',
  'gift.js': 'src/assets/gift.js',
  'gift.css': 'src/assets/gift.css',
};
const GAME_BUNDLES = Object.fromEntries(['game/main.js', ...GAMES.map((slug) => `game/${slug}/main.js`)].map((name) => [name, `src/${name}`]));
const IMAGES = ['favicon.svg', 'logo-mark.svg']; // copied with their own names, like the covers

// The oldest browsers with everything the source already uses: color-mix() and :has() in the CSS, structuredClone() in the games.
const TARGET = ['chrome111', 'edge111', 'firefox121', 'safari16.4'];

// Bundles the entries into `dist` and returns name -> { file, preload }, where preload lists the file and all it imports.
async function bundle(entries, dist, options) {
  const { metafile } = await esbuild.build({
    absWorkingDir: fileURLToPath(root),
    entryPoints: Object.entries(entries).map(([name, source]) => ({ in: source, out: name.replace(/\.\w+$/, '') })),
    outdir: fileURLToPath(dist),
    entryNames: '[dir]/[name]-[hash]',
    chunkNames: 'chunks/[name]-[hash]',
    bundle: true,
    minify: true,
    metafile: true,
    target: TARGET,
    external: ['*.svg'],
    logLevel: 'warning',
    ...options,
  });
  const sitePath = (output) => relative(fileURLToPath(dist), fileURLToPath(new URL(output, root))).replaceAll('\\', '/');
  const outputs = Object.entries(metafile.outputs);
  return new Map(Object.entries(entries).map(([name, source]) => {
    const [entry] = outputs.find(([, output]) => output.entryPoint === source);
    const preload = new Set([entry]);
    for (const output of preload) for (const dep of metafile.outputs[output].imports) if (!dep.external) preload.add(dep.path);
    return [name, { file: sitePath(entry), preload: [...preload].map(sitePath) }];
  }));
}

// EmulatorJS and the engines we use, in a folder with their version. Its loader asks for one minified script and stylesheet
// that the package does not carry, so they are made here from its sources: the same files its own build joins.
async function buildEmulatorJs(dist) {
  const from = new URL('node_modules/@emulatorjs/', root);
  const data = new URL('emulatorjs/data/', from);
  const { version } = JSON.parse(await readFile(new URL('emulatorjs/package.json', from), 'utf8'));
  const folder = `emulatorjs/${version}/`;
  const to = new URL(folder, dist);
  for (const sub of ['compression/', 'cores/reports/', 'localization/']) await mkdir(new URL(sub, to), { recursive: true });
  const sources = ['emulator', 'nipplejs', 'shaders', 'storage', 'gamepad', 'GameManager', 'socket.io.min', 'compression'];
  const code = (await Promise.all(sources.map((name) => readFile(new URL(`src/${name}.js`, data), 'utf8')))).join('\n;\n');
  await writeFile(new URL('emulator.min.js', to), (await esbuild.transform(code, { minify: true, target: TARGET })).code);
  const css = await readFile(new URL('emulator.css', data), 'utf8');
  await writeFile(new URL('emulator.min.css', to), (await esbuild.transform(css, { loader: 'css', minify: true, target: TARGET })).code);
  for (const file of ['loader.js', 'version.json', 'compression/extract7z.js', 'localization/es-ES.json', 'localization/en-US.json']) await copyFile(new URL(file, data), new URL(file, to));
  await copyFile(new URL('emulatorjs/LICENSE', from), new URL('LICENSE', to));
  for (const core of new Set(Object.values(SYSTEMS).map((system) => system.core))) {
    const engine = new URL(`core-${core}/`, from);
    for (const file of [`${core}-wasm.data`, `${core}-legacy-wasm.data`]) await copyFile(new URL(file, engine), new URL(`cores/${file}`, to));
    await copyFile(new URL(`src/assets/licenses/${core}.txt`, root), new URL(`cores/LICENSE-${core}.txt`, to)); // the packages carry none
    await copyFile(new URL(`reports/${core}.json`, engine), new URL(`cores/reports/${core}.json`, to));
  }
  return folder;
}

// Builds the site into `dist` (a directory URL), replacing what was there, and returns the number of pages.
export async function build(dist) {
  const games = JSON.parse(await readFile(new URL('data/games.json', root), 'utf8'));
  const invalid = games.flatMap((g) => validateGame(g).map((e) => `${g.id}: ${e}`));
  if (invalid.length) throw new Error(invalid.join('\n'));

  const review = JSON.parse(await readFile(new URL('data/review.json', root), 'utf8'));

  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });

  const bundles = new Map([
    ...await bundle(PAGE_BUNDLES, dist, { format: 'iife' }), // one file each: theme-init.js is a classic script
    ...await bundle(GAME_BUNDLES, dist, { format: 'esm', splitting: true }), // shared code and three.js become chunks
  ]);

  // Files copied as they are: site path -> source. The vendored code needs its LICENSE next to it (MIT asks for the notice).
  const covers = await readdir(new URL('src/assets/covers/', root));
  const pets = await readdir(new URL('src/assets/pets/', root));
  const licenses = (await readdir(new URL('src/game/', root), { recursive: true })).filter((file) => /(^|[\\/])LICENSE$/.test(file));
  const copies = new Map([
    ...IMAGES.map((file) => [file, `src/assets/${file}`]),
    ...covers.map((file) => [`covers/${file}`, `src/assets/covers/${file}`]),
    ...pets.map((file) => [`pets/${file}`, `src/assets/pets/${file}`]),
    ...licenses.map((file) => [`game/${file}`, `src/game/${file}`]),
  ]);
  for (const [path, source] of copies) {
    await mkdir(new URL('./', new URL(path, dist)), { recursive: true });
    await copyFile(new URL(source, root), new URL(path, dist));
  }

  // Ruffle, the Flash emulator, as its package ships it (the wasm files already have hashed names; no source map). The folder
  // carries the version, so an old cached script never asks for the files of a new one.
  const ruffle = new URL('node_modules/@ruffle-rs/ruffle/', root);
  const { version } = JSON.parse(await readFile(new URL('package.json', ruffle), 'utf8'));
  await mkdir(new URL(`ruffle/${version}/`, dist), { recursive: true });
  const ruffleFiles = await readdir(ruffle);
  for (const file of ruffleFiles.filter((name) => /\.(js|wasm)$|^LICENSE/.test(name))) {
    await copyFile(new URL(file, ruffle), new URL(`ruffle/${version}/${file}`, dist));
  }
  bundles.set('ruffle/ruffle.js', { file: `ruffle/${version}/ruffle.js`, preload: [] });
  // The build of the engine that every browser we support picks; the page asks for it together with the movie.
  bundles.set('ruffle/ruffle.wasm', { file: `ruffle/${version}/${ruffleFiles.find((name) => /^ruffle_web_bg\..*\.wasm$/.test(name))}`, preload: [] });

  bundles.set('emulatorjs/loader.js', { file: `${await buildEmulatorJs(dist)}loader.js`, preload: [] });

  const pages = [...renderSite(publishable(games, review)), flashPage(), retroPage(), giftPage()];
  const files = new Set([...copies.keys(), ...pages.map(({ path }) => path)]);
  for (const { path, html } of pages) {
    const file = new URL(path, dist);
    await mkdir(new URL('./', file), { recursive: true });
    await writeFile(file, rewriteAssets(html, path, { bundles, files }));
  }
  return pages.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`built ${await build(new URL('dist/', root))} pages in dist/`);
}
