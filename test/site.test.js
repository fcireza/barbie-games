import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, renderGame, renderIndex } from '../src/site.js';

const playable = {
  id: 'barbie-fairytopia-mermaidia',
  title: 'Barbie Fairytopia Mermaidia',
  year: 2006,
  platforms: ['Web (Flash)'],
  publisher: null,
  developer: null,
  sources: [{ name: 'internet-archive', url: 'https://archive.org/details/fairytopia_mermadia' }],
  play: [{ provider: 'internet-archive', identifier: 'fairytopia_mermadia', emulator: 'ruffle-swf', url: 'https://archive.org/details/fairytopia_mermadia', embedUrl: 'https://archive.org/embed/fairytopia_mermadia' }],
  archived: [],
};
const archivedOnly = {
  id: 'barbie-fairytopia-rainbow-adventure-game',
  title: 'Barbie: Fairytopia: Rainbow Adventure <Game>',
  year: null,
  platforms: [],
  publisher: 'Mattel',
  developer: null,
  sources: [{ name: 'internet-archive', url: 'https://archive.org/details/dvd-barbie-fairytopia-game' }],
  play: [],
  archived: [{ provider: 'internet-archive', identifier: 'dvd-barbie-fairytopia-game', url: 'https://archive.org/details/dvd-barbie-fairytopia-game' }],
};

test('escapeHtml escapes markup characters', () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});

test('renderGame embeds the Internet Archive emulator for playable games', () => {
  const html = renderGame(playable);
  assert.match(html, /<iframe src="https:\/\/archive\.org\/embed\/fairytopia_mermadia"/);
  assert.match(html, /Content-Security-Policy" content="default-src 'self'; frame-src https:\/\/archive\.org/);
  assert.match(html, /href="\.\.\/\.\.\/"/);
});

test('renderGame lists archived copies without an iframe when no emulator exists', () => {
  const html = renderGame(archivedOnly);
  assert.doesNotMatch(html, /<iframe/);
  assert.match(html, /Not playable in the browser/);
  assert.match(html, /href="https:\/\/archive\.org\/details\/dvd-barbie-fairytopia-game"/);
  assert.match(html, /Rainbow Adventure &lt;Game&gt;/);
});

test('renderIndex lists every game with filter data and only relative or https links', () => {
  const html = renderIndex([playable, archivedOnly]);
  assert.match(html, /2 games, 1 playable in the browser/);
  assert.match(html, /<li class="game" data-title="barbie fairytopia mermaidia" data-platforms="Web \(Flash\)" data-decade="2000" data-playable="true">/);
  assert.match(html, /data-decade="" data-playable="false"/);
  assert.match(html, /<option value="Web \(Flash\)">Web \(Flash\)<\/option>/);
  assert.match(html, /<option value="2000">2000s<\/option>/);
  assert.match(html, /href="games\/barbie-fairytopia-mermaidia\/"/);
  for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    assert.ok(/^(https:\/\/|games\/|style\.css$|app\.js$)/.test(url), `unexpected link ${url}`);
  }
});

test('renderIndex features Barbie: Fairytopia first, playable titles before archived ones', () => {
  const other = { ...archivedOnly, id: 'barbie-race-and-ride', title: 'Barbie: Race & Ride' };
  const html = renderIndex([archivedOnly, other, playable]);
  const featured = html.match(/<section class="featured">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(featured, 'featured section missing');
  assert.ok(html.indexOf('<section class="featured">') < html.indexOf('<ul class="games">'));
  assert.match(featured, /<h2>Featured: Barbie: Fairytopia<\/h2>/);
  const ids = [...featured.matchAll(/href="games\/([^/]+)\/"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['barbie-fairytopia-mermaidia', 'barbie-fairytopia-rainbow-adventure-game']);
});
