import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEntryFactory } from '../src/catalog/entries.js';
import { createCatalog, defaultSources } from '../src/catalog/facade.js';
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
  assert.ok(factory.create('rainbow-paws').pages);
});

test('a new kind added to the sources renders on the home page and produces its pages through createCatalog', () => {
  const factory = createEntryFactory();
  factory.register('note', (data) => ({
    group: data.group,
    card: () => `<li class="note">${data.text}</li>`,
    pages: (t, prefix) => [{ path: `${prefix}note-${data.text}.html`, html: data.text }],
  }));
  const sources = [...defaultSources([game]), { kind: 'note', data: { text: 'hi', group: 'fairytopia' } }, { kind: 'note', data: { text: 'yo', group: 'catalog' } }];
  const catalog = createCatalog([game], { factory, sources });
  const files = new Map(catalog.files().map((f) => [f.path, f.html]));
  assert.equal(files.get('note-hi.html'), 'hi');
  assert.equal(files.get('en/note-yo.html'), 'yo');
  const group = (html, id) => html.match(new RegExp(`<section class="game-group" data-group="${id}">[\\s\\S]*?</section>`))[0];
  const home = catalog.home('es');
  assert.match(group(home, 'fairytopia'), /<li class="note">hi<\/li>/);
  assert.match(group(home, 'catalog'), /<li class="note">yo<\/li>/);
  assert.equal(home.split('<li class="note">').length - 1, 2, 'each entry renders once');
  assert.equal(home, files.get('index.html'));
  assert.throws(() => createCatalog([], { factory, sources: [{ kind: 'nope' }] }), /unknown entry kind "nope"/);
  assert.throws(() => createCatalog([], { factory, sources: [...defaultSources([]), { kind: 'note', data: { text: 'x', group: 'nowhere' } }] }), /unknown home group "nowhere"/, 'no entry is dropped in silence');
});

test('the Fairytopia group picks catalog games by their own data, not by position, and takes them out of the catalog group', () => {
  const star = { ...game, id: 'fairytopia-x', title: 'Barbie Fairytopia' };
  const home = createCatalog([{ ...game, play: [] }, game, star]).home('es');
  const group = (id) => home.match(new RegExp(`<section class="game-group" data-group="${id}">[\\s\\S]*?</section>`))[0];
  assert.match(group('fairytopia'), /games\/fairytopia-x\//);
  assert.doesNotMatch(group('fairytopia'), /games\/barbie-race-and-ride\//);
  assert.match(group('catalog'), /games\/barbie-race-and-ride\//);
  assert.doesNotMatch(group('catalog'), /games\/fairytopia-x\//);
  assert.doesNotMatch(createCatalog([game]).home('es'), /data-group="fairytopia"/, 'an empty group is not rendered');
});

test('a catalog-game entry has one card and a page per language', () => {
  const entry = createEntryFactory().create('catalog-game', game);
  const card = entry.card(tFor('es'));
  assert.match(card, /^<li class="game" data-kind="catalog" data-id="barbie-race-and-ride" data-title="barbie race ride usa" data-platforms="PlayStation" data-decade="1990" data-consoles="psx">\n<a href="games\/barbie-race-and-ride\/">/);
  assert.match(card, /Barbie: Race &amp; Ride &lt;USA&gt;/);
  assert.equal(entry.group, 'catalog');
  assert.equal(createEntryFactory().create('catalog-game', { ...game, title: 'Barbie Fairytopia' }).group, 'fairytopia');
  for (const [lang, prefix, year] of [['es', '', 'Año'], ['en', 'en/', 'Year']]) {
    const pages = entry.pages(tFor(lang), prefix);
    assert.deepEqual(pages.map((p) => p.path), [`${prefix}games/barbie-race-and-ride/index.html`]);
    assert.match(pages[0].html, new RegExp(`<dt>${year}</dt><dd>1999</dd>`));
    assert.match(pages[0].html, /<iframe data-src="https:\/\/archive\.org\/embed\/psx_barbierr"/);
  }
});

test('an original-game entry renders Rainbow Paws at play/ and a registry game at play/<slug>/', () => {
  const factory = createEntryFactory();
  const paws = factory.create('rainbow-paws');
  const [slugEntry] = [factory.create('original-game', { slug: GAMES[0] })];
  assert.match(paws.card(tFor('es')), /<li class="game" data-kind="original" data-id="original:rainbow-paws"[^>]*>\n<a href="play\/"><span class="cover"><img src="covers\/rainbow-paws\.webp"[^]*<span class="title">Patitas del Arcoíris<\/span>/);
  assert.match(paws.card(tFor('en')), /<img src="\.\.\/covers\/rainbow-paws\.webp"[^]*<span class="title">Rainbow Paws<\/span>/);
  assert.match(slugEntry.card(tFor('en')), new RegExp(`<a href="play/${GAMES[0]}/">[^]*<span class="title">Cloud Glide</span>`));
  const [es] = paws.pages(tFor('es'), '');
  assert.equal(es.path, 'play/index.html');
  assert.match(es.html, /data-game-module="\.\.\/game\/main\.js"/);
  const [en] = paws.pages(tFor('en'), 'en/');
  assert.equal(en.path, 'en/play/index.html');
  assert.match(en.html, /<a href="\.\.\/\.\.\/play\/" hreflang="es"/);
  const [slugEs] = slugEntry.pages(tFor('es'), '');
  assert.equal(slugEs.path, `play/${GAMES[0]}/index.html`);
  assert.match(slugEs.html, new RegExp(`data-game-module="\\.\\./\\.\\./game/${GAMES[0]}/main\\.js"`));
  const [slugEn] = slugEntry.pages(tFor('en'), 'en/');
  assert.equal(slugEn.path, `en/play/${GAMES[0]}/index.html`);
  assert.match(slugEn.html, /<title>Cloud Glide — Patitas Pixel<\/title>/);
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

test('every page loads app.js exactly once, as a module', () => {
  for (const { path, html } of createCatalog([game]).files()) {
    const tags = html.match(/<script[^>]*\bsrc="[^"]*app\.js"[^>]*>/g) ?? [];
    assert.equal(tags.length, 1, `${path}: ${tags.join(' ')}`);
    assert.match(tags[0], /type="module"/, path);
  }
});
