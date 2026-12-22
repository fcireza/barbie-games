// Generates the static site in dist/ from data/games.json.
import { mkdir, readFile, readdir, rm, writeFile, copyFile } from 'node:fs/promises';
import { renderSite } from '../src/site.js';
import { validateGame } from '../src/schema.js';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const games = JSON.parse(await readFile(new URL('data/games.json', root), 'utf8'));

const invalid = games.flatMap((g) => validateGame(g).map((e) => `${g.id}: ${e}`));
if (invalid.length) {
  console.error(invalid.join('\n'));
  process.exit(1);
}

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
const pages = renderSite(games);
for (const { path, html } of pages) {
  const file = new URL(path, dist);
  await mkdir(new URL('./', file), { recursive: true });
  await writeFile(file, html);
}
for (const asset of ['style.css', 'favicon.svg', 'logo-mark.svg', 'app.js', 'fullscreen.js', 'pause-button.js', 'launcher-state.js', 'game-launcher.js', 'favorites.js', 'filters.js', 'theme.js', 'theme-init.js', 'header-scroll.js']) await copyFile(new URL(`src/assets/${asset}`, root), new URL(asset, dist));
// The covers of the original games.
await mkdir(new URL('covers/', dist), { recursive: true });
for (const cover of await readdir(new URL('src/assets/covers/', root))) await copyFile(new URL(`src/assets/covers/${cover}`, root), new URL(`covers/${cover}`, dist));
await mkdir(new URL('game/', dist), { recursive: true });
// Every .js under src/game/, keeping the game subfolders, plus the LICENSE of vendored code (MIT asks for its notice).
for (const file of await readdir(new URL('src/game/', root), { recursive: true })) {
  if (!file.endsWith('.js') && file.split('/').at(-1) !== 'LICENSE') continue;
  await mkdir(new URL('./', new URL(`game/${file}`, dist)), { recursive: true });
  await copyFile(new URL(`src/game/${file}`, root), new URL(`game/${file}`, dist));
}
console.log(`built ${pages.length} pages in dist/`);
