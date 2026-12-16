// Generates the static site in dist/ from data/games.json.
import { mkdir, readFile, rm, writeFile, copyFile } from 'node:fs/promises';
import { renderGame, renderIndex } from '../src/site.js';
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
await writeFile(new URL('index.html', dist), renderIndex(games));
for (const asset of ['style.css', 'app.js']) await copyFile(new URL(`src/assets/${asset}`, root), new URL(asset, dist));
for (const game of games) {
  const dir = new URL(`games/${game.id}/`, dist);
  await mkdir(dir, { recursive: true });
  await writeFile(new URL('index.html', dir), renderGame(game));
}
console.log(`built ${games.length} game pages in dist/`);
