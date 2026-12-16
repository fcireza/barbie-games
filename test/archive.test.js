import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseArchiveDocs } from '../src/sources/archive.js';

test('parseArchiveDocs marks items with an emulator as playable embeds', () => {
  assert.deepEqual(
    parseArchiveDocs([
      { identifier: 'psx_barbierr', title: 'Barbie - Race & Ride (USA)', emulator: 'psx', date: '1999-01-01T00:00:00Z' },
      { identifier: 'fairytopia_mermadia', title: 'Barbie Fairytopia Mermaidia', emulator: ['ruffle-swf'] },
    ]),
    [
      {
        title: 'Barbie - Race & Ride (USA)',
        year: 1999,
        platforms: ['PlayStation'],
        sources: [{ name: 'internet-archive', url: 'https://archive.org/details/psx_barbierr' }],
        play: [{
          provider: 'internet-archive',
          identifier: 'psx_barbierr',
          emulator: 'psx',
          url: 'https://archive.org/details/psx_barbierr',
          embedUrl: 'https://archive.org/embed/psx_barbierr',
        }],
        archived: [],
      },
      {
        title: 'Barbie Fairytopia Mermaidia',
        year: null,
        platforms: ['Web (Flash)'],
        sources: [{ name: 'internet-archive', url: 'https://archive.org/details/fairytopia_mermadia' }],
        play: [{
          provider: 'internet-archive',
          identifier: 'fairytopia_mermadia',
          emulator: 'ruffle-swf',
          url: 'https://archive.org/details/fairytopia_mermadia',
          embedUrl: 'https://archive.org/embed/fairytopia_mermadia',
        }],
        archived: [],
      },
    ],
  );
});

test('parseArchiveDocs lists items without an emulator as archived only', () => {
  const [game] = parseArchiveDocs([
    { identifier: 'dvd-barbie-fairytopia-game', title: 'Barbie: Fairytopia: Rainbow Adventure Game', year: '2006' },
  ]);
  assert.equal(game.year, 2006);
  assert.deepEqual(game.platforms, []);
  assert.deepEqual(game.play, []);
  assert.deepEqual(game.archived, [{
    provider: 'internet-archive',
    identifier: 'dvd-barbie-fairytopia-game',
    url: 'https://archive.org/details/dvd-barbie-fairytopia-game',
  }]);
});

test('parseArchiveDocs skips items whose title does not mention Barbie and unsafe identifiers', () => {
  assert.deepEqual(parseArchiveDocs([
    { identifier: 'ken-game', title: 'Ken Surf', emulator: 'gba' },
    { identifier: 'bad/../id', title: 'Barbie Hack', emulator: 'gba' },
  ]), []);
});
