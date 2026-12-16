import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWikipediaList } from '../src/sources/wikipedia.js';

// Trimmed copy of the real table markup (rowspan groups, plainlist platforms, references).
const html = `
<h2>History</h2><table class="wikitable"><tr><th>Other</th></tr><tr><td>ignored</td></tr></table>
<p>† = Denotes film tie-in</p>
<table class="wikitable sortable"><tbody>
<tr><th>Title</th><th>Year</th><th>Platform</th><th>Publisher</th><th>Developer</th><th>Genre</th><th>Ref.</th></tr>
<tr>
<td rowspan="2"><i><a href="/wiki/Adventures_with_Barbie:_Ocean_Discovery">Adventures with Barbie: Ocean Discovery</a></i></td>
<td>1997</td><td><a href="/wiki/Microsoft_Windows">Windows</a></td>
<td rowspan="2"><a href="/wiki/Mattel_Media">Mattel Media</a></td>
<td>Gorilla Systems</td><td rowspan="2">Action</td><td><sup class="reference">[12]</sup></td></tr>
<tr><td>1999</td><td>Game Boy Color</td><td>Realtime Associates</td><td><sup class="reference">[13]</sup></td></tr>
<tr>
<td><i><a href="/wiki/Barbie_(1984_video_game)">Barbie</a></i></td><td>1984</td><td>Commodore 64</td>
<td>Epyx</td><td>A. Eddy Goldfarb &amp; Associates</td><td>Simulation</td><td></td></tr>
<tr>
<td><i>Barbie &amp; Her Sisters: Puppy Rescue</i> †</td><td>2015</td>
<td><div class="plainlist"><ul><li>Nintendo 3DS</li><li>Wii</li></ul></div></td>
<td>Little Orbit</td><td>Torus Games</td><td>Action-adventure</td><td></td></tr>
</tbody></table>`;

const page = 'https://en.wikipedia.org/wiki/List_of_Barbie_video_games';

test('parseWikipediaList reads one game per title, merging rowspan releases', () => {
  assert.deepEqual(parseWikipediaList(html), [
    {
      title: 'Adventures with Barbie: Ocean Discovery',
      year: 1997,
      platforms: ['Windows', 'Game Boy Color'],
      publisher: 'Mattel Media',
      developer: 'Gorilla Systems, Realtime Associates',
      sources: [
        { name: 'wikipedia', url: page },
        { name: 'wikipedia', url: 'https://en.wikipedia.org/wiki/Adventures_with_Barbie:_Ocean_Discovery' },
      ],
    },
    {
      title: 'Barbie',
      year: 1984,
      platforms: ['Commodore 64'],
      publisher: 'Epyx',
      developer: 'A. Eddy Goldfarb & Associates',
      sources: [
        { name: 'wikipedia', url: page },
        { name: 'wikipedia', url: 'https://en.wikipedia.org/wiki/Barbie_(1984_video_game)' },
      ],
    },
    {
      title: 'Barbie & Her Sisters: Puppy Rescue',
      year: 2015,
      platforms: ['Nintendo 3DS', 'Wii'],
      publisher: 'Little Orbit',
      developer: 'Torus Games',
      sources: [{ name: 'wikipedia', url: page }],
    },
  ]);
});

test('parseWikipediaList fails loudly when the table layout changes', () => {
  assert.throws(() => parseWikipediaList('<p>no table</p>'), /List of Barbie video games table not found/);
});
