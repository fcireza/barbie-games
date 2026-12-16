import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEntryFactory } from '../src/catalog/entries.js';
import { createCatalog } from '../src/catalog/facade.js';
import { STRINGS } from '../src/catalog/strings.js';
import { GAMES } from '../src/game/registry.js';

const game = {
  id: 'barbie-race-and-ride',
  title: 'Barbie: Race & Ride <USA>',
  year: 1999,
  platforms: ['PlayStation'],
  publisher: null,
  developer: null,
  sources: [{ name: 'internet-archive', url: 'https://archive.org/details/psx_barbierr' }],
  play: [{ provider: 'internet-archive', identifier: 'psx_barbierr', emulator: 'psx', url: 'https://archive.org/details/psx_barbierr', embedUrl: 'https://archive.org/embed/psx_barbierr' }],
  archived: [],
};
const tFor = (lang) => (lang === 'es' ? { ...STRINGS.es, other: STRINGS.en } : { ...STRINGS.en, other: STRINGS.es });

test('the entry factory creates registered kinds and names an unknown kind', () => {
  const factory = createEntryFactory();
  assert.throws(() => factory.create('nope', {}), /unknown entry kind "nope"/);
  assert.ok(factory.create('catalog-game', game).card);
  assert.ok(factory.create('original-game', { slug: '' }).pages);
});

test('a custom kind is created without editing the factory or the facade', () => {
  const factory = createEntryFactory();
  factory.register('note', (data) => ({ card: () => `<li>${data.text}</li>`, pages: (t, prefix) => [{ path: `${prefix}note.html`, html: data.text }] }));
  const entry = factory.create('note', { text: 'hi' });
  assert.equal(entry.card(tFor('es')), '<li>hi</li>');
  assert.deepEqual(entry.pages(tFor('en'), 'en/'), [{ path: 'en/note.html', html: 'hi' }]);
});

test('a catalog-game entry has a list card and a page per language', () => {
  const entry = createEntryFactory().create('catalog-game', game);
  const card = entry.card(tFor('es'));
  assert.match(card, /^<li class="game" data-title="barbie race ride usa" data-platforms="PlayStation" data-decade="1990">\n<a href="games\/barbie-race-and-ride\/">/);
  assert.match(card, /Barbie: Race &amp; Ride &lt;USA&gt;/);
  assert.match(entry.featuredCard(tFor('es')), /^<li class="featured-game"><a href="games\/barbie-race-and-ride\/">/);
  for (const [lang, prefix, year] of [['es', '', 'Año'], ['en', 'en/', 'Year']]) {
    const pages = entry.pages(tFor(lang), prefix);
    assert.deepEqual(pages.map((p) => p.path), [`${prefix}games/barbie-race-and-ride/index.html`]);
    assert.match(pages[0].html, new RegExp(`<dt>${year}</dt><dd>1999</dd>`));
    assert.match(pages[0].html, /<iframe src="https:\/\/archive\.org\/embed\/psx_barbierr"/);
  }
});

test('an original-game entry renders Rainbow Paws at play/ and a registry game at play/<slug>/', () => {
  const factory = createEntryFactory();
  const paws = factory.create('original-game', { slug: '' });
  const [slugEntry] = [factory.create('original-game', { slug: GAMES[0] })];
  assert.match(paws.card(tFor('es')), /<li class="featured-game play-card"><a href="play\/"><span class="title">Jugá Patitas del Arcoíris<\/span>/);
  assert.match(paws.card(tFor('en')), /<span class="title">Play Rainbow Paws<\/span>/);
  assert.match(slugEntry.card(tFor('en')), new RegExp(`<a href="play/${GAMES[0]}/"><span class="title">Cloud Glide</span>`));
  const [es] = paws.pages(tFor('es'), '');
  assert.equal(es.path, 'play/index.html');
  assert.match(es.html, /<script type="module" src="\.\.\/game\/main\.js">/);
  const [en] = paws.pages(tFor('en'), 'en/');
  assert.equal(en.path, 'en/play/index.html');
  assert.match(en.html, /<a href="\.\.\/\.\.\/play\/" hreflang="es"/);
  const [slugEs] = slugEntry.pages(tFor('es'), '');
  assert.equal(slugEs.path, `play/${GAMES[0]}/index.html`);
  assert.match(slugEs.html, new RegExp(`src="\\.\\./\\.\\./game/${GAMES[0]}/main\\.js"`));
  const [slugEn] = slugEntry.pages(tFor('en'), 'en/');
  assert.equal(slugEn.path, `en/play/${GAMES[0]}/index.html`);
  assert.match(slugEn.html, /<title>Cloud Glide — Barbie Games<\/title>/);
});

test('the facade lists files in the usual order and renders the home page', () => {
  const catalog = createCatalog([{ ...game, play: [] }, game]);
  const paths = catalog.files().map((f) => f.path);
  const lang = (prefix) => [`${prefix}index.html`, `${prefix}play/index.html`, ...GAMES.map((s) => `${prefix}play/${s}/index.html`), `${prefix}games/barbie-race-and-ride/index.html`];
  assert.deepEqual(paths, [...lang(''), ...lang('en/')]);
  const files = new Map(catalog.files().map((f) => [f.path, f.html]));
  assert.equal(catalog.home('es'), files.get('index.html'));
  assert.equal(catalog.home('en'), files.get('en/index.html'));
});
