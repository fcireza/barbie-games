import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, renderSite } from '../src/site.js';
import { GAMES } from '../src/game/registry.js';
import { es as cloudEs, en as cloudEn } from '../src/game/cloud-glide/strings.js';

const playable = {
  id: 'barbie-fairytopia-mermaidia',
  title: 'Barbie Fairytopia Mermaidia',
  year: 2006,
  platforms: ['Web (Flash)'],
  publisher: null,
  developer: null,
  sources: [{ name: 'internet-archive', url: 'https://archive.org/details/fairytopia_mermadia' }],
  play: [{ provider: 'internet-archive', identifier: 'fairytopia_mermadia', emulator: 'ruffle-swf', url: 'https://archive.org/details/fairytopia_mermadia', embedUrl: 'https://archive.org/embed/fairytopia_mermadia' }],
  archived: [{ provider: 'internet-archive', identifier: 'fairytopia-iso', url: 'https://archive.org/details/fairytopia-iso' }],
};
const racer = {
  ...playable,
  id: 'barbie-race-and-ride',
  title: 'Barbie: Race & Ride <USA>',
  year: 1999,
  platforms: ['PlayStation'],
  play: [{ ...playable.play[0], identifier: 'psx_barbierr', emulator: 'psx', embedUrl: 'https://archive.org/embed/psx_barbierr' }],
  archived: [],
};
const archivedOnly = {
  ...playable,
  id: 'barbie-fairytopia-rainbow-adventure-game',
  title: 'Barbie: Fairytopia: Rainbow Adventure Game',
  play: [],
};

const site = () => new Map(renderSite([archivedOnly, racer, playable]).map((f) => [f.path, f.html]));

test('escapeHtml escapes markup characters', () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
});

test('renderSite builds Spanish at the root and English under en/, only for playable games', () => {
  assert.deepEqual([...site().keys()].sort(), [
    'en/games/barbie-fairytopia-mermaidia/index.html',
    'en/games/barbie-race-and-ride/index.html',
    'en/index.html',
    'en/play/index.html',
    ...GAMES.map((slug) => `en/play/${slug}/index.html`),
    'games/barbie-fairytopia-mermaidia/index.html',
    'games/barbie-race-and-ride/index.html',
    'index.html',
    'play/index.html',
    ...GAMES.map((slug) => `play/${slug}/index.html`),
  ].sort());
});

test('the index lists only playable games with filter data', () => {
  const html = site().get('index.html');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /9 juegos para jugar en el navegador\./);
  assert.doesNotMatch(html, /Rainbow Adventure/);
  assert.match(html, /<li class="game" data-kind="catalog" data-id="barbie-fairytopia-mermaidia" data-title="barbie fairytopia mermaidia" data-platforms="Web \(Flash\)" data-decade="2000">/);
  assert.match(html, /<option value="1990">Década de 1990<\/option>/);
  assert.match(html, /<p id="count" aria-live="polite" data-template="\{shown\} de \{total\} juegos"><\/p>/);
  assert.match(html, /<a href="en\/" hreflang="en" lang="en">English<\/a>/);
  assert.doesNotMatch(html, /id="playable"/);
});

test('the English index mirrors the Spanish one with its own paths', () => {
  const html = site().get('en/index.html');
  assert.match(html, /<html lang="en">/);
  assert.match(html, /9 games playable in the browser\./);
  assert.match(html, /<option value="1990">1990s<\/option>/);
  assert.match(html, /href="\.\.\/style\.css"/);
  assert.match(html, /src="\.\.\/app\.js"/);
  assert.match(html, /href="games\/barbie-race-and-ride\/"/);
  assert.match(html, /<a href="\.\.\/" hreflang="es" lang="es">Español<\/a>/);
});

test('the index features playable Fairytopia games before the list', () => {
  const html = site().get('index.html');
  const featured = html.match(/<section class="featured">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(featured, 'featured section missing');
  assert.ok(html.indexOf('<section class="featured">') < html.indexOf('<ul class="games">'));
  assert.match(featured, /<h2>Destacado: Barbie: Fairytopia<\/h2>/);
  assert.deepEqual([...featured.matchAll(/href="games\/([^/]+)\/"/g)].map((m) => m[1]), ['barbie-fairytopia-mermaidia']);
});

test('game pages embed the Internet Archive emulator in each language', () => {
  const es = site().get('games/barbie-race-and-ride/index.html');
  assert.match(es, /<iframe src="https:\/\/archive\.org\/embed\/psx_barbierr"/);
  assert.match(es, /Content-Security-Policy" content="default-src 'self'; frame-src https:\/\/archive\.org/);
  assert.match(es, /<h1>Barbie: Race &amp; Ride &lt;USA&gt;<\/h1>/);
  assert.match(es, /<dt>Año<\/dt><dd>1999<\/dd>/);
  assert.match(es, /<a href="\.\.\/\.\.\/">&larr; Todos los juegos de Barbie<\/a>/);
  assert.match(es, /<a href="\.\.\/\.\.\/en\/games\/barbie-race-and-ride\/" hreflang="en" lang="en">English<\/a>/);

  const en = site().get('en/games/barbie-race-and-ride/index.html');
  assert.match(en, /<dt>Year<\/dt><dd>1999<\/dd>/);
  assert.match(en, /href="\.\.\/\.\.\/\.\.\/style\.css"/);
  assert.match(en, /<a href="\.\.\/\.\.\/">&larr; All Barbie games<\/a>/);
  assert.match(en, /<a href="\.\.\/\.\.\/\.\.\/games\/barbie-race-and-ride\/" hreflang="es" lang="es">Español<\/a>/);
});

test('game pages link archived copies and sources, and every link is relative or https', () => {
  const pages = site();
  const assets = new Set(['style.css', 'app.js', 'favorites.js', 'theme-init.js', 'game/main.js', 'covers/rainbow-paws.png', ...GAMES.flatMap((slug) => [`game/${slug}/main.js`, `covers/${slug}.png`])]);
  for (const [path, html] of pages) {
    for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (url.startsWith('https://')) continue;
      assert.ok(!/^([a-z]+:|\/)/i.test(url), `${path}: unexpected link ${url}`);
      const target = new URL(url, `https://site.test/${path}`).pathname.slice(1);
      const file = target === '' || target.endsWith('/') ? `${target}index.html` : target;
      assert.ok(pages.has(file) || assets.has(file), `${path}: broken link ${url}`);
    }
  }
  const html = site().get('games/barbie-fairytopia-mermaidia/index.html');
  assert.match(html, /<h2>Copias archivadas<\/h2>/);
  assert.match(html, /href="https:\/\/archive\.org\/details\/fairytopia-iso"/);
});

test('renderSite also emits the play pages in both languages', () => {
  const paths = [...site().keys()];
  assert.ok(paths.includes('play/index.html'));
  assert.ok(paths.includes('en/play/index.html'));
});

test('the Spanish play page has the canvas, an external module script, a back link and the language switch', () => {
  const html = site().get('play/index.html');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /<title>Patitas del Arcoíris — Juegos de Barbie<\/title>/);
  assert.match(html, /<canvas id="game-canvas" width="960" height="540"/);
  assert.match(html, /<script type="module" src="\.\.\/game\/main\.js"><\/script>/);
  assert.match(html, /href="\.\.\/style\.css"/);
  assert.match(html, /<a href="\.\.\/">&larr; Volver a Juegos de Barbie<\/a>/);
  assert.match(html, /<a href="\.\.\/en\/play\/" hreflang="en" lang="en">English<\/a>/);
  assert.match(html, /Volá a izquierda y derecha/);
  assert.match(html, /Content-Security-Policy" content="default-src 'self'/);
});

test('the English play page mirrors it with its own paths', () => {
  const html = site().get('en/play/index.html');
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>Rainbow Paws — Barbie Games<\/title>/);
  assert.match(html, /<script type="module" src="\.\.\/\.\.\/game\/main\.js"><\/script>/);
  assert.match(html, /href="\.\.\/\.\.\/style\.css"/);
  assert.match(html, /<a href="\.\.\/">&larr; Back to Barbie Games<\/a>/);
  assert.match(html, /<a href="\.\.\/\.\.\/play\/" hreflang="es" lang="es">Español<\/a>/);
  assert.match(html, /Fly left and right/);
});

test('play pages have no inline script and pass the game strings as escaped data', () => {
  for (const path of ['play/index.html', 'en/play/index.html']) {
    const html = site().get(path);
    assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]).filter((t) => !/ src="/.test(t)), []);
    const raw = html.match(/data-strings="([^"]*)"/)?.[1];
    assert.ok(raw, 'data-strings missing');
    const strings = JSON.parse(raw.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
    for (const key of ['title', 'choose', 'paused', 'gameover', 'won', 'levelComplete']) assert.ok(strings[key], key);
    for (const key of ['barbie', 'lula', 'barbieDesc', 'lulaDesc']) assert.equal(key in strings, false, `${key} is read from the character definitions`);
    assert.equal(Object.keys(strings.colors).length, 7);
    const es = path === 'play/index.html';
    assert.deepEqual(strings.levels, es
      ? { meadow: 'Pradera de Tréboles', clouds: 'Mar de Nubes', sunset: 'Atardecer de Caramelo', night: 'Noche de Estrellas', aurora: 'Aurora Boreal' }
      : { meadow: 'Clover Meadow', clouds: 'Sea of Clouds', sunset: 'Candy Sunset', night: 'Starry Night', aurora: 'Aurora Sky' });
    assert.deepEqual(strings.hints, es
      ? { clouds: '¡Cuidado con el viento!', sunset: '¡Los cristales rebotan!', night: 'Viento y más tormentas', aurora: 'Viento y cristales que rebotan' }
      : { clouds: 'Watch out for the wind!', sunset: 'Crystals bounce!', night: 'Wind and more storms', aurora: 'Wind and bouncing crystals' });
    assert.match(html, es ? /5 niveles/ : /5 levels/);
  }
});

test('Cloud Glide strings no longer carry per-dog names', () => {
  for (const { game } of [cloudEs, cloudEn]) assert.deepEqual(['barbie', 'lula'].filter((k) => k in game), []);
});

test('both home pages link to the game first in the featured section', () => {
  for (const [path, label] of [['index.html', 'Jugá Patitas del Arcoíris'], ['en/index.html', 'Play Rainbow Paws']]) {
    const featured = site().get(path).match(/<section class="featured">([\s\S]*?)<\/section>/)[1];
    assert.match(featured, new RegExp(`<a href="play/">[^]*?<span class="title">${label}</span>`));
    assert.match(featured, path === 'index.html' ? /Barbie, Lula y Milo/ : /Barbie, Lula and Milo/);
    assert.ok(featured.indexOf('href="play/"') < featured.indexOf('href="games/'));
  }
});

const unescape = (raw) => raw.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const TITLES = {
  'cloud-glide': ['Vuelo entre Nubes', 'Cloud Glide'],
  'color-workshop': ['Taller de Colores', 'Color Workshop'],
  'rainbow-beat': ['Ritmo del Arcoíris', 'Rainbow Beat'],
  'crystal-memory': ['Memoria de Cristales', 'Crystal Memory'],
  'paw-valley': ['Valle de las Patitas', 'Paw Valley'],
  'paw-wardrobe': ['Vestidor de Patitas', 'Paw Wardrobe'],
};

test('the registry lists the six original games in order', () => {
  assert.deepEqual(GAMES, Object.keys(TITLES));
});

test('every original game has a Spanish and an English page with the shared shell', () => {
  for (const slug of GAMES) {
    for (const [prefix, lang, i] of [['', 'es', 0], ['en/', 'en', 1]]) {
      const path = `${prefix}play/${slug}/index.html`;
      const html = site().get(path);
      assert.ok(html, `${path} missing`);
      const root = prefix ? '../../../' : '../../';
      assert.match(html, new RegExp(`<html lang="${lang}">`));
      assert.match(html, /Content-Security-Policy" content="default-src 'self'; frame-src https:\/\/archive\.org; img-src 'self' https:\/\/archive\.org"/);
      assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]), [`<script src="${root}theme-init.js">`, `<script type="module" src="${root}app.js">`, `<script type="module" src="${root}game/${slug}/main.js">`]);
      assert.match(html, /<canvas id="game-canvas" width="960" height="540" tabindex="0" aria-label="[^"]+"><\/canvas>/);
      assert.match(html, new RegExp(`<title>${TITLES[slug][i]} — `));
      const raw = html.match(/<div class="game-frame" id="game" data-strings="([^"]*)"/)?.[1];
      assert.ok(raw, `${path}: data-strings missing`);
      assert.equal(JSON.parse(unescape(raw)).title, TITLES[slug][i]);
      const other = prefix ? `${root}play/${slug}/` : `${root}en/play/${slug}/`;
      assert.match(html, new RegExp(`<a href="${other.replace(/\//g, '\\/')}" hreflang="${lang === 'es' ? 'en' : 'es'}"`));
      assert.match(html, /<a href="\.\.\/\.\.\/">&larr; /);
    }
  }
});

test('the page canvas label and strings come from the game strings module', () => {
  assert.match(site().get('play/cloud-glide/index.html'), new RegExp(`aria-label="${escapeHtml(cloudEs.canvasLabel)}"`));
  assert.match(site().get('en/play/cloud-glide/index.html'), new RegExp(`aria-label="${escapeHtml(cloudEn.canvasLabel)}"`));
  assert.ok(site().get('play/cloud-glide/index.html').includes(`data-strings="${escapeHtml(JSON.stringify(cloudEs.game))}"`));
});

test('both home pages list the original games in registry order after Rainbow Paws', () => {
  for (const path of ['index.html', 'en/index.html']) {
    const featured = site().get(path).match(/<section class="featured">([\s\S]*?)<\/section>/)[1];
    assert.deepEqual([...featured.matchAll(/href="play\/([^"]*)"/g)].map((m) => m[1]), ['', ...GAMES.map((s) => `${s}/`)]);
    const i = path.startsWith('en') ? 1 : 0;
    for (const slug of GAMES) assert.match(featured, new RegExp(`<a href="play/${slug}/"><span class="cover">[^]*?<span class="title">${TITLES[slug][i]}</span>\\s*<span class="meta">[^<]+</span></span></a>`));
  }
});

// --- Header, unified card, favorites and covers ---
const CSP_VALUE = "default-src 'self'; frame-src https://archive.org; img-src 'self' https://archive.org";
const CATEGORIES = {
  es: [['all', 'Todos'], ['original', 'Juegos originales'], ['catalog', 'Catálogo del Internet Archive'], ['favorites', 'Favoritos']],
  en: [['all', 'All'], ['original', 'Original games'], ['catalog', 'Internet Archive catalog'], ['favorites', 'Favorites']],
};
const listOf = (html) => html.match(/<ul class="games">([\s\S]*?)<\/ul>/)[1].match(/<li\b[\s\S]*?<\/li>/g);
const featuredOf = (html) => html.match(/<section class="featured">([\s\S]*?)<\/section>/)[1].match(/<li\b[\s\S]*?<\/li>/g);
const multi = { ...racer, id: 'barbie-two-players', title: 'Barbie Two Players', play: [{ ...racer.play[0], identifier: 'first_item' }, { ...racer.play[0], identifier: 'second_item' }] };
const siteWithMulti = () => new Map(renderSite([archivedOnly, racer, playable, multi]).map((f) => [f.path, f.html]));

test('the CSP is exactly the Internet Archive frame plus archive.org images, on every page', () => {
  for (const [path, html] of site()) {
    assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="${CSP_VALUE}">`), path);
  }
});

test('every page has the compact header with the title, search form, four categories and the language switch', () => {
  for (const [path, html] of site()) {
    const lang = path.startsWith('en/') ? 'en' : 'es';
    const header = html.match(/<header class="site-header">([\s\S]*?)<\/header>/)?.[1];
    assert.ok(header, `${path}: header missing`);
    assert.ok(html.indexOf('<header class="site-header">') < html.indexOf('<main'), path);
    assert.match(header, /<a class="site-title" href="[^"]*">/);
    assert.match(header, /<form class="site-search" role="search" method="get" action="[^"]*">/);
    assert.match(header, /<input type="search" id="q" name="q"[^>]* aria-label="[^"]+"/);
    assert.match(header, /<select id="cat" name="cat" aria-label="[^"]+">/);
    const cat = header.match(/<select id="cat"[\s\S]*?<\/select>/)[0];
    assert.deepEqual([...cat.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]), CATEGORIES[lang]);
    assert.match(header, /<button type="submit">/);
    assert.match(header, new RegExp(`hreflang="${lang === 'es' ? 'en' : 'es'}"`));
  }
});

test('the header search submits to the home page of the same language', () => {
  const action = (path) => site().get(path).match(/class="site-search"[^>]*action="([^"]*)"/)[1];
  assert.equal(action('index.html'), './');
  assert.equal(action('play/index.html'), '../');
  assert.equal(action('games/barbie-race-and-ride/index.html'), '../../');
  assert.equal(action('en/index.html'), '../en/');
  assert.equal(action('en/play/index.html'), '../../en/');
  assert.equal(action('en/games/barbie-race-and-ride/index.html'), '../../../en/');
  assert.equal(action('play/cloud-glide/index.html'), '../../');
  assert.equal(action('en/play/cloud-glide/index.html'), '../../../en/');
});

test('every page loads the client script as an external module and has no inline handlers or styles', () => {
  for (const [path, html] of site()) {
    const root = '../'.repeat(path.split('/').length - 1);
    assert.ok(html.includes(`<script type="module" src="${root}app.js"></script>`), path);
    assert.doesNotMatch(html, /\son[a-z]+=|\sstyle=|<style/i, path);
    assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]).filter((s) => !/ src="/.test(s)), [], path);
  }
});

test('the home list holds every original game and every playable catalog game once, in order', () => {
  for (const [path, lang] of [['index.html', 'es'], ['en/index.html', 'en']]) {
    const cards = listOf(site().get(path));
    const ids = cards.map((c) => c.match(/data-id="([^"]+)"/)[1]);
    assert.deepEqual(ids, ['original:rainbow-paws', ...GAMES.map((s) => `original:${s}`), 'barbie-race-and-ride', 'barbie-fairytopia-mermaidia']);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(cards.filter((c) => c.includes('data-kind="original"')).length, 7);
    assert.equal(cards.filter((c) => c.includes('data-kind="catalog"')).length, 2);
    assert.ok(site().get(path).includes(lang === 'es' ? 'data-template="{shown} de {total} juegos"' : 'data-template="{shown} of {total} games"'));
  }
});

test('each list card has cover, title, meta, a favorite button outside the link, data-kind and data-id', () => {
  for (const [path, label] of [['index.html', ['Agregar a favoritos', 'Quitar de favoritos']], ['en/index.html', ['Add to favorites', 'Remove from favorites']]]) {
    for (const card of listOf(site().get(path))) {
      const link = card.match(/<a href="[^"]+">[\s\S]*?<\/a>/)[0];
      const id = card.match(/data-id="([^"]+)"/)[1];
      assert.match(card, /^<li class="game" data-kind="(original|catalog)" data-id="[^"]+"/);
      assert.match(link, /<span class="cover"><img src="[^"]+" alt="" loading="lazy" width="\d+" height="\d+"><\/span>/);
      assert.match(link, /<span class="title">[^<]+<\/span>/);
      assert.match(link, /<span class="meta">[^<]*<\/span>/);
      assert.doesNotMatch(link, /<button/);
      assert.ok(card.includes(`<button type="button" class="fav" data-id="${id}" aria-pressed="false" aria-label="${label[0]}" data-add="${label[0]}" data-remove="${label[1]}">`), `${path} ${id}`);
    }
  }
});

test('catalog covers use the first playable Internet Archive item; original covers are our own images', () => {
  const html = siteWithMulti().get('index.html');
  const card = (id) => listOf(html).find((c) => c.includes(`data-id="${id}"`));
  assert.match(card('barbie-two-players'), /<img src="https:\/\/archive\.org\/services\/img\/first_item" alt="" loading="lazy"/);
  assert.match(card('barbie-race-and-ride'), /src="https:\/\/archive\.org\/services\/img\/psx_barbierr"/);
  assert.match(card('original:rainbow-paws'), /<img src="covers\/rainbow-paws\.png" alt=""/);
  assert.match(card('original:cloud-glide'), /<img src="covers\/cloud-glide\.png" alt=""/);
  assert.match(siteWithMulti().get('en/index.html'), /<img src="\.\.\/covers\/paw-valley\.png"/);
});

test('the featured section reuses the very same card as the list', () => {
  for (const path of ['index.html', 'en/index.html']) {
    const html = site().get(path);
    const list = listOf(html);
    const featured = featuredOf(html);
    assert.deepEqual(featured.map((c) => c.match(/data-id="([^"]+)"/)[1]), ['original:rainbow-paws', ...GAMES.map((s) => `original:${s}`), 'barbie-fairytopia-mermaidia']);
    for (const card of featured) assert.ok(list.includes(card), 'featured card differs from the list card');
  }
});

test('the home page has the platform and decade filters below the header and the empty-state text', () => {
  const es = site().get('index.html');
  assert.match(es, /<select id="platform"/);
  assert.match(es, /<select id="decade"/);
  assert.ok(es.indexOf('class="site-header"') < es.indexOf('id="platform"'));
  assert.match(es, /<p id="empty" hidden>Todavía no tenés favoritos: tocá el corazón de un juego\.<\/p>/);
  assert.match(site().get('en/index.html'), /<p id="empty" hidden>No favorites yet: tap a game&#39;s heart\.<\/p>/);
});

test('every page has the hidden storage notice with role=status in its language', () => {
  assert.match(site().get('index.html'), /<p id="fav-notice" class="notice" role="status" hidden data-text="No se pueden guardar favoritos en este navegador"><\/p>/);
  assert.match(site().get('en/games/barbie-race-and-ride/index.html'), /<p id="fav-notice" class="notice" role="status" hidden data-text="Favorites can&#39;t be saved in this browser"><\/p>/);
});

test('game and play pages have a favorite button with the game id outside any link', () => {
  const button = (id, add, remove) => `<button type="button" class="fav" data-id="${id}" aria-pressed="false" aria-label="${add}" data-add="${add}" data-remove="${remove}">`;
  assert.ok(site().get('games/barbie-race-and-ride/index.html').includes(button('barbie-race-and-ride', 'Agregar a favoritos', 'Quitar de favoritos')));
  assert.ok(site().get('en/games/barbie-race-and-ride/index.html').includes(button('barbie-race-and-ride', 'Add to favorites', 'Remove from favorites')));
  assert.ok(site().get('play/index.html').includes(button('original:rainbow-paws', 'Agregar a favoritos', 'Quitar de favoritos')));
  for (const slug of GAMES) assert.ok(site().get(`en/play/${slug}/index.html`).includes(button(`original:${slug}`, 'Add to favorites', 'Remove from favorites')), slug);
});

// A cover is a small thumbnail (2x the 112x70 card size). The bound keeps seven of them light for the home page.
const COVER_MAX_BYTES = 60_000;
test('each original game has its own cover image in src/assets/covers, small enough for a thumbnail', async () => {
  const { stat } = await import('node:fs/promises');
  for (const slug of ['rainbow-paws', ...GAMES]) {
    const { size } = await stat(new URL(`../src/assets/covers/${slug}.png`, import.meta.url));
    assert.ok(size > 0 && size < COVER_MAX_BYTES, `${slug}.png is ${size} bytes`);
  }
});

test('the stylesheet sizes .cover with the same width and height as the cover markup', async () => {
  const { readFile } = await import('node:fs/promises');
  const { COVER } = await import('../src/catalog/card.js');
  const css = await readFile(new URL('../src/assets/style.css', import.meta.url), 'utf8');
  const rule = css.match(/\.cover \{([^}]*)\}/)[1];
  assert.match(rule, new RegExp(`width: ${COVER.width}px`));
  assert.match(rule, new RegExp(`height: ${COVER.height}px`));
});

test('every play page has the game frame before the how-to text and every catalog page its player before the details', () => {
  const pages = site();
  for (const [path, html] of pages) {
    if (/(^|\/)play\/(.+\/)?index\.html$/.test(path)) {
      assert.match(html, /<div class="game-frame" id="game"[^>]*>\s*<canvas id="game-canvas" width="960" height="540"/, path);
      assert.ok(html.indexOf('class="game-frame"') < html.indexOf('<p>', html.indexOf('</h1>')), path);
    }
    if (/(^|\/)games\/[^/]+\/index\.html$/.test(path) && html.includes('<iframe')) {
      assert.match(html, /<figure class="player">\s*<iframe /, path);
      assert.ok(html.indexOf('<figure class="player">') < html.indexOf('<dl'), path);
    }
  }
});

const THEME_OPTIONS = {
  es: ['Tema', [['light', 'Claro'], ['dark', 'Oscuro'], ['reading', 'Lectura']]],
  en: ['Theme', [['light', 'Light'], ['dark', 'Dark'], ['reading', 'Reading']]],
};

test('every page has the labelled theme selector (light, dark, reading) in the header', () => {
  for (const [path, html] of site()) {
    const lang = path.startsWith('en/') ? 'en' : 'es';
    const header = html.match(/<header class="site-header">([\s\S]*?)<\/header>/)[1];
    const [label, options] = THEME_OPTIONS[lang];
    const select = header.match(/<select id="theme" class="theme-select" aria-label="([^"]+)">([\s\S]*?)<\/select>/);
    assert.ok(select, `${path}: theme selector missing`);
    assert.equal(select[1], label, path);
    assert.deepEqual([...select[2].matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]), options, path);
    assert.ok(!/<form[^>]*>[^]*id="theme"[^]*<\/form>/.test(header.match(/<form[\s\S]*?<\/form>/)[0]), `${path}: selector must not sit in the search form`);
  }
});

test('every page loads theme-init.js in the head, before the stylesheet', () => {
  for (const [path, html] of site()) {
    const root = '../'.repeat(path.split('/').length - 1);
    const head = html.match(/<head>([\s\S]*?)<\/head>/)[1];
    const init = `<script src="${root}theme-init.js"></script>`;
    assert.ok(head.includes(init), path);
    assert.ok(head.indexOf(init) < head.indexOf('<link rel="stylesheet"'), path);
  }
});

test('every game page has the rotate hint before the game, in its language, and archive-only pages have none', () => {
  const hint = { es: 'Girá el teléfono para ver el juego más grande.', en: 'Turn your phone sideways for a bigger game.' };
  let games = 0;
  for (const [path, html] of site()) {
    const lang = path.startsWith('en/') ? 'en' : 'es';
    const game = html.indexOf('class="game-frame"') >= 0 ? html.indexOf('class="game-frame"') : html.indexOf('<figure class="player">');
    if (game < 0) {
      assert.ok(!html.includes('rotate-hint'), path);
      continue;
    }
    games++;
    assert.equal(html.split('class="rotate-hint"').length - 1, 1, path);
    assert.ok(html.includes(`<p class="rotate-hint">${hint[lang]}</p>`), path);
    assert.ok(html.indexOf('rotate-hint') < game, path);
  }
  assert.ok(games >= 2 * (GAMES.length + 3), 'original games and catalog players in both languages');
});

test('style.css is mobile-first: no max-width media query, the hint shows only on narrow portrait screens, the grid column is capped by its container', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../src/assets/style.css', import.meta.url), 'utf8');
  assert.ok(!css.includes('@media (max-width'));
  assert.match(css, /@media \(min-width: 641px\)/);
  assert.match(css, /\.rotate-hint \{[^}]*\}\s*@media \(min-width: 640px\), \(orientation: landscape\) \{\s*\.rotate-hint \{ display: none; \}/);
  assert.match(css, /\.games, \.featured ul \{[^}]*minmax\(min\(300px, 100%\), 1fr\)/);
  assert.doesNotMatch(css, /max\(640px/);
});
