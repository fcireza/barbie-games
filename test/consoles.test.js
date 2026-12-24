import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCatalog } from '../src/catalog/facade.js';
import { consolesOf } from '../src/catalog/consoles.js';

const games = JSON.parse(await readFile(new URL('../data/games.json', import.meta.url), 'utf8'));
const game = (...emulators) => ({ play: emulators.map((emulator) => ({ emulator })) });

test('a game is on the consoles it is played on, or on PC; Flash and other computers are none', () => {
  assert.deepEqual(consolesOf(game('gbcolor')), ['gb']);
  assert.deepEqual(consolesOf(game('dosbox', 'gamegear', 'megadriv')), ['genesis', 'gamegear', 'pc']);
  assert.deepEqual(consolesOf(game('ruffle-swf', 'vice-resid')), []);
});

test('the menu offers the consoles that have games, and each one leaves some, in both languages', () => {
  for (const [lang, label, all] of [['es', 'Consola o PC', 'Todas las consolas y PC'], ['en', 'Console or PC', 'All consoles and PC']]) {
    const html = createCatalog(games).home(lang);
    const [, options] = html.match(new RegExp(`<select id="console" name="console" aria-label="${label}"><option value="">${all}</option>(.*?)</select>`));
    const ids = [...options.matchAll(/<option value="([^"]+)">[^<]+<\/option>/g)].map((m) => m[1]);
    assert.deepEqual(ids, ['gb', 'gba', 'genesis', 'gamegear', 'psx', 'atari', 'pc']);
    const cards = [...html.matchAll(/<li class="game[^>]* data-consoles="([^"]*)"/g)].map((m) => m[1].split('|'));
    for (const id of ids) assert.ok(cards.some((c) => c.includes(id)), id);
  }
});
