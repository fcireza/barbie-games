// Fetches every source, merges them and writes data/games.json.
// A failing source aborts the run so a partial catalog never replaces a complete one.
import { readFile, writeFile } from 'node:fs/promises';
import { collectWikipedia } from '../src/sources/wikipedia.js';
import { collectWikidata } from '../src/sources/wikidata.js';
import { collectArchive } from '../src/sources/archive.js';
import { mergeCatalog } from '../src/merge.js';
import { validateGame } from '../src/schema.js';
import { awaitingReview } from '../src/review.js';

const OUTPUT = new URL('../data/games.json', import.meta.url);

const wikipedia = await collectWikipedia();
console.log(`wikipedia: ${wikipedia.length} games`);
const wikidata = await collectWikidata();
console.log(`wikidata: ${wikidata.length} games`);
const archive = await collectArchive();
console.log(`internet archive: ${archive.length} items`);

const games = mergeCatalog({ wikipedia, wikidata, archive });
const invalid = games.flatMap((g) => validateGame(g).map((e) => `${g.id}: ${e}`));
if (invalid.length) {
  console.error(invalid.join('\n'));
  process.exit(1);
}

await writeFile(OUTPUT, `${JSON.stringify(games, null, 2)}\n`);
console.log(`catalog: ${games.length} games, ${games.filter((g) => g.play.length).length} playable in the browser`);

const review = JSON.parse(await readFile(new URL('../data/review.json', import.meta.url), 'utf8'));
const waiting = awaitingReview(games, review);
if (waiting.length) {
  console.log(`not published until someone plays them and adds them to data/review.json (approved or hidden): ${waiting.length}`);
  for (const { title, identifier } of waiting) console.log(`  ${identifier}  "${title}"`);
}
