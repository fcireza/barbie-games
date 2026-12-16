import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeCatalog } from '../src/merge.js';
import { parseWikidataBindings } from '../src/sources/wikidata.js';

const wp = (title, year, platforms) => ({
  title, year, platforms, publisher: 'Mattel', developer: null,
  sources: [{ name: 'wikipedia', url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}` }],
});
const ia = (identifier, title, emulator, platform) => ({
  title, year: null, platforms: emulator ? [platform] : [],
  sources: [{ name: 'internet-archive', url: `https://archive.org/details/${identifier}` }],
  play: emulator ? [{ provider: 'internet-archive', identifier, emulator, url: `https://archive.org/details/${identifier}`, embedUrl: `https://archive.org/embed/${identifier}` }] : [],
  archived: emulator ? [] : [{ provider: 'internet-archive', identifier, url: `https://archive.org/details/${identifier}` }],
});

test('parseWikidataBindings reads SPARQL rows into games', () => {
  assert.deepEqual(parseWikidataBindings([{
    item: { value: 'http://www.wikidata.org/entity/Q1' },
    itemLabel: { value: 'Barbie: Vacation Adventure' },
    year: { value: '1994' },
    platforms: { value: 'Super Nintendo Entertainment System|DOS' },
    publisher: { value: 'Hi Tech Expressions' },
    article: { value: 'https://en.wikipedia.org/wiki/Barbie:_Vacation_Adventure' },
  }]), [{
    title: 'Barbie: Vacation Adventure',
    year: 1994,
    platforms: ['Super Nintendo Entertainment System', 'DOS'],
    publisher: 'Hi Tech Expressions',
    developer: null,
    sources: [
      { name: 'wikidata', url: 'https://www.wikidata.org/wiki/Q1' },
      { name: 'wikipedia', url: 'https://en.wikipedia.org/wiki/Barbie:_Vacation_Adventure' },
    ],
  }]);
});

test('mergeCatalog joins the same game across sources by title', () => {
  const games = mergeCatalog({
    wikipedia: [wp('Barbie: Race & Ride', 1999, ['PlayStation'])],
    wikidata: [{ ...wp('Barbie Race and Ride', 1999, ['Microsoft Windows']), sources: [{ name: 'wikidata', url: 'https://www.wikidata.org/wiki/Q9' }] }],
    archive: [ia('psx_barbierr', 'Barbie - Race & Ride (USA)', 'psx', 'PlayStation')],
  });
  assert.equal(games.length, 1);
  assert.equal(games[0].id, 'barbie-race-and-ride');
  assert.equal(games[0].title, 'Barbie: Race & Ride');
  assert.deepEqual(games[0].platforms, ['PlayStation', 'Windows']);
  assert.deepEqual(games[0].sources.map((s) => s.name), ['wikipedia', 'wikidata', 'internet-archive']);
  assert.deepEqual(games[0].play.map((p) => p.identifier), ['psx_barbierr']);
});

test('mergeCatalog keeps same-titled games apart and gives them unique ids', () => {
  const games = mergeCatalog({
    wikipedia: [wp('Barbie', 1984, ['Commodore 64']), wp('Barbie', 1991, ['MS-DOS', 'NES'])],
    wikidata: [],
    archive: [ia('barbie-dos', 'Barbie', 'dosbox', 'MS-DOS')],
  });
  assert.deepEqual(games.map((g) => g.id), ['barbie-1984', 'barbie-1991']);
  assert.deepEqual(games[1].play.map((p) => p.identifier), ['barbie-dos']);
  assert.deepEqual(games[0].play, []);
});

test('mergeCatalog adds archive-only games and groups copies of the same title', () => {
  const games = mergeCatalog({
    wikipedia: [],
    wikidata: [],
    archive: [
      ia('fairytopia_mermadia', 'Barbie Fairytopia Mermaidia', 'ruffle-swf', 'Web (Flash)'),
      ia('dvd-barbie-fairytopia-game', 'Barbie: Fairytopia: Rainbow Adventure Game', null),
      ia('k3b-fairytopia', 'Barbie Fairytopia: Rainbow Adventure Game', null),
    ],
  });
  assert.deepEqual(games.map((g) => [g.id, g.play.length, g.archived.length]), [
    ['barbie-fairytopia-mermaidia', 1, 0],
    ['barbie-fairytopia-rainbow-adventure-game', 0, 2],
  ]);
});
