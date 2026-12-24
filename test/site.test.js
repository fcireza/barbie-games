import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, renderSite } from '../src/site.js';
import { LEAD, createCatalog } from '../src/catalog/facade.js';
import { filterCards } from '../src/assets/filters.js';
import { GAMES } from '../src/game/registry.js';
import { GIFT_KEY_HASH } from '../src/catalog/gate.js';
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
  assert.match(html, /12 juegos para jugar en el navegador\./);
  assert.doesNotMatch(html, /Rainbow Adventure/);
  assert.match(html, /<li class="game" data-kind="catalog" data-id="barbie-fairytopia-mermaidia" data-title="barbie fairytopia mermaidia" data-platforms="Web \(Flash\)" data-decade="2000" data-consoles="">/);
  assert.match(html, /<option value="1990">Década de 1990<\/option>/);
  assert.match(html, /<p id="count" aria-live="polite" data-template="\{shown\} de \{total\} juegos" data-all="12 juegos para jugar en el navegador\.">12 juegos para jugar en el navegador\.<\/p>/);
  assert.match(html, /<a href="en\/" hreflang="en" lang="en">ENG<\/a>/);
  assert.doesNotMatch(html, /id="playable"/);
});

test('the home page has no big title before the games, only the count line, written in the page so nothing moves when the script runs', () => {
  for (const path of ['index.html', 'en/index.html']) {
    const html = site().get(path);
    assert.doesNotMatch(html, /<h1>/, path);
    assert.match(html, /<div class="intro">\s*<p id="count"[^>]*>\d+ /, path);
  }
});

const GROUP_TITLES = { es: ['Propios', 'Fairytopia', 'Juegos de Barbie'], en: ['Originals', 'Fairytopia', 'Barbie games'] };
const ORIGINAL_SLUGS = ['rainbow-paws', ...GAMES];
// The home order: the lead, the other originals in registry order, the Fairytopia picks, then the rest of the catalog.
const HOME_IDS = [...[LEAD, ...ORIGINAL_SLUGS.filter((s) => s !== LEAD)].map((s) => `original:${s}`), 'barbie-fairytopia-mermaidia', 'barbie-race-and-ride'];
const groupsOf = (html) => [...html.matchAll(/<section class="game-group" data-group="([^"]+)">\s*<h2>([^<]+)<\/h2>\s*<ul class="([^"]+)">([\s\S]*?)<\/ul>\s*<\/section>/g)]
  .map(([, id, title, cls, body]) => ({ id, title, cls, cards: body.match(/<li\b[\s\S]*?<\/li>/g) }));
const idOf = (card) => card.match(/data-id="([^"]+)"/)[1];

test('the home page has three groups, originals, Fairytopia and catalog, each with its title, and every game exists exactly once (S5)', () => {
  for (const [path, lang] of [['index.html', 'es'], ['en/index.html', 'en']]) {
    const html = site().get(path);
    const groups = groupsOf(html);
    assert.deepEqual(groups.map((g) => g.id), ['original', 'fairytopia', 'catalog'], path);
    assert.deepEqual(groups.map((g) => g.title), GROUP_TITLES[lang], path);
    assert.ok(groups[0].cards.every((c) => c.includes('data-kind="original"')), path);
    assert.ok([...groups[1].cards, ...groups[2].cards].every((c) => c.includes('data-kind="catalog"')), path);
    assert.deepEqual(groups[1].cards.map(idOf), ['barbie-fairytopia-mermaidia'], path);
    assert.deepEqual(groups.map((g) => g.cls), ['games showcase', 'games', 'games'], `${path}: only the originals get the large covers`);
    assert.deepEqual([...html.matchAll(/<li class="game[^"]*" data-kind="[^"]+" data-id="([^"]+)"/g)].map((m) => m[1]), HOME_IDS, `${path}: no game is repeated`);
  }
});

test('the lead is one large card, first on the page: eager poster with its size, one line of text and a call to play (S5, S3)', () => {
  for (const [path, root, call] of [['index.html', '', 'Jugar'], ['en/index.html', '../', 'Play']]) {
    const html = site().get(path);
    assert.equal(html.split('class="game game-lead"').length - 1, 1, path);
    const [lead, ...others] = groupsOf(html)[0].cards;
    assert.equal(idOf(lead), `original:${LEAD}`, path);
    assert.ok(lead.includes(`<img src="${root}covers/${LEAD}-poster.webp" alt="" fetchpriority="high" width="1280" height="720">`), path);
    assert.match(lead, /<span class="title">[^<]+<\/span>\s*<span class="meta">[^<]+<\/span>/, path);
    assert.ok(lead.includes(`<span class="lead-play">${call}</span></span></a>`), `${path}: the call sits inside the card's one link`);
    assert.equal(lead.match(/<a /g).length, 1, path);
    assert.equal(others.length, ORIGINAL_SLUGS.length - 1, path);
    for (const card of others) {
      assert.ok(card.includes(`<img src="${root}covers/${idOf(card).slice('original:'.length)}.webp" alt="" loading="lazy" width="672" height="420">`), `${path} ${idOf(card)}`);
      assert.doesNotMatch(card, /lead-play|fetchpriority/, path);
    }
    assert.equal(html.split('fetchpriority').length - 1, 1, `${path}: one high-priority image`);
  }
});

test('the lead is one constant: any original can take its place and the rest keep their order', () => {
  for (const lead of ['rainbow-paws', 'kart-racer']) {
    const ids = groupsOf(createCatalog([playable], { lead }).home('es'))[0].cards.map(idOf);
    assert.deepEqual(ids, [lead, ...ORIGINAL_SLUGS.filter((s) => s !== lead)].map((s) => `original:${s}`));
  }
  assert.throws(() => createCatalog([playable], { lead: 'nope' }), /unknown lead "nope"/);
});

// The cards of a rendered page as app.js reads them from the DOM.
const unhtml = (raw) => raw.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const cardData = (html) => groupsOf(html).flatMap((g) => g.cards).map((li) => {
  const at = (name) => unhtml(li.match(new RegExp(` data-${name}="([^"]*)"`))[1]);
  return { id: at('id'), kind: at('kind'), title: at('title'), platforms: at('platforms').split('|'), decade: at('decade'), name: unhtml(li.match(/<span class="title">([^<]+)</)[1]) };
});

test('a search for its title finds every original game exactly once, and no filter shows a game twice (S5)', () => {
  for (const path of ['index.html', 'en/index.html']) {
    const cards = cardData(site().get(path));
    const favorites = new Set(['original:kart-racer', `original:${LEAD}`, 'barbie-fairytopia-mermaidia']);
    const found = (filter) => {
      const { visible, shown } = filterCards(cards, { favorites, ...filter });
      const ids = cards.filter((_, i) => visible[i]).map((c) => c.id);
      assert.equal(new Set(ids).size, ids.length, `${path} ${JSON.stringify(filter)}: a game shows twice`);
      assert.equal(shown, ids.length, `${path}: the count is the number of games`);
      return ids;
    };
    for (const card of cards.filter((c) => c.kind === 'original')) assert.equal(found({ q: card.name }).filter((id) => id === card.id).length, 1, `${path}: ${card.name}`);
    assert.equal(found({}).length, 12);
    assert.deepEqual(found({ cat: 'original' }), HOME_IDS.slice(0, 10));
    assert.deepEqual(found({ cat: 'catalog' }), HOME_IDS.slice(10));
    assert.deepEqual(found({ q: 'fairytopia' }), ['barbie-fairytopia-mermaidia']);
    assert.deepEqual(found({ platform: 'PlayStation', decade: '1990' }), ['barbie-race-and-ride']);
    assert.deepEqual(found({ fav: true }), HOME_IDS.filter((id) => favorites.has(id)));
  }
});

test('the line under a title is short and does not repeat "original" or "in the browser" (S5)', () => {
  for (const path of ['index.html', 'en/index.html']) {
    for (const card of groupsOf(site().get(path))[0].cards) {
      const line = unhtml(card.match(/<span class="meta">([^<]+)</)[1]);
      assert.ok(line.length <= 34, `${path}: "${line}"`);
      assert.doesNotMatch(line, /original|navegador|browser|·/i, path);
    }
  }
});

test('every page has a description in its language and absolute alternates for both languages', () => {
  const base = 'https://fcireza.github.io/patitas-pixel/';
  const seen = { es: new Set(), en: new Set() };
  for (const [path, html] of site()) {
    const head = html.match(/<head>([\s\S]*?)<\/head>/)[1];
    const lang = path.startsWith('en/') ? 'en' : 'es';
    const description = head.match(/<meta name="description" content="([^"]+)">/)?.[1];
    assert.ok(description, path);
    assert.ok(description.length <= 200, `${path}: ${description.length} characters`);
    assert.match(description, lang === 'es' ? /en el navegador/ : /in the browser/, path);
    assert.ok(!seen[lang].has(description), `${path}: its own description`);
    seen[lang].add(description);
    const page = path.replace(/^en\//, '').replace(/index\.html$/, '');
    assert.deepEqual([...head.matchAll(/<link rel="alternate" hreflang="(\w+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]), [['es', `${base}${page}`], ['en', `${base}en/${page}`]], path);
  }
});

test('the English index mirrors the Spanish one with its own paths', () => {
  const html = site().get('en/index.html');
  assert.match(html, /<html lang="en">/);
  assert.match(html, /12 games playable in the browser\./);
  assert.match(html, /<option value="1990">1990s<\/option>/);
  assert.match(html, /href="\.\.\/style\.css"/);
  assert.match(html, /src="\.\.\/app\.js"/);
  assert.match(html, /href="games\/barbie-race-and-ride\/"/);
  assert.match(html, /<a href="\.\.\/" hreflang="es" lang="es">ESP<\/a>/);
});

test('game pages embed the Internet Archive emulator in each language', () => {
  const es = site().get('games/barbie-race-and-ride/index.html');
  assert.match(es, /<iframe data-src="https:\/\/archive\.org\/embed\/psx_barbierr"/);
  assert.match(es, /Content-Security-Policy" content="default-src 'self'; frame-src 'self' https:\/\/archive\.org/);
  assert.match(es, /<h1>Barbie: Race &amp; Ride &lt;USA&gt;<\/h1>/);
  assert.match(es, /<dt>Año<\/dt><dd>1999<\/dd>/);
  assert.match(es, /<a href="\.\.\/\.\.\/">&larr; Volver<\/a>/);
  assert.match(es, /<a href="\.\.\/\.\.\/en\/games\/barbie-race-and-ride\/" hreflang="en" lang="en">ENG<\/a>/);

  const en = site().get('en/games/barbie-race-and-ride/index.html');
  assert.match(en, /<dt>Year<\/dt><dd>1999<\/dd>/);
  assert.match(en, /href="\.\.\/\.\.\/\.\.\/style\.css"/);
  assert.match(en, /<a href="\.\.\/\.\.\/">&larr; Back<\/a>/);
  assert.match(en, /<a href="\.\.\/\.\.\/\.\.\/games\/barbie-race-and-ride\/" hreflang="es" lang="es">ESP<\/a>/);
});

test('game pages link archived copies and sources, and every link is relative or https', () => {
  const pages = site();
  const assets = new Set(['style.css', 'favicon.svg', 'app.js', 'favorites.js', 'theme-init.js', 'gift-gate.js', 'game/main.js', ...GAMES.map((slug) => `game/${slug}/main.js`), ...ORIGINAL_SLUGS.flatMap((slug) => [`covers/${slug}.webp`, `covers/${slug}-poster.webp`])]);
  for (const [path, html] of pages) {
    for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (url.startsWith('https://')) continue;
      assert.ok(!/^([a-z]+:|\/)/i.test(url), `${path}: unexpected link ${url}`);
      const target = new URL(url, `https://site.test/${path}`).pathname.slice(1);
      const file = target === '' || target.endsWith('/') ? `${target}index.html` : target;
      if (file === 'regalo/index.html' || file === 'flash/index.html' || file === 'retro/index.html') continue; // added by the build (test/flash.test.js, test/retro.test.js)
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

test('the Spanish play page has the canvas, the game module path, a back link and the language switch', () => {
  const html = site().get('play/index.html');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /<title>Patitas del Arcoíris — Patitas Pixel<\/title>/);
  assert.match(html, /<canvas id="game-canvas" width="960" height="540"/);
  assert.match(html, /data-game-module="\.\.\/game\/main\.js"/);
  assert.doesNotMatch(html, /<script[^>]*game\/main\.js/);
  assert.match(html, /href="\.\.\/style\.css"/);
  assert.match(html, /<a href="\.\.\/">&larr; Volver<\/a>/);
  assert.match(html, /<a href="\.\.\/en\/play\/" hreflang="en" lang="en">ENG<\/a>/);
  assert.match(html, /Volá a izquierda y derecha/);
  assert.match(html, /Content-Security-Policy" content="default-src 'self'/);
});

test('the English play page mirrors it with its own paths', () => {
  const html = site().get('en/play/index.html');
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<title>Rainbow Paws — Patitas Pixel<\/title>/);
  assert.match(html, /data-game-module="\.\.\/\.\.\/game\/main\.js"/);
  assert.doesNotMatch(html, /<script[^>]*game\/main\.js/);
  assert.match(html, /href="\.\.\/\.\.\/style\.css"/);
  assert.match(html, /<a href="\.\.\/">&larr; Back<\/a>/);
  assert.match(html, /<a href="\.\.\/\.\.\/play\/" hreflang="es" lang="es">ESP<\/a>/);
  assert.match(html, /Fly left and right/);
});

test('play pages have no inline script and pass the game strings as escaped data', () => {
  for (const path of ['play/index.html', 'en/play/index.html']) {
    const html = site().get(path);
    assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]).filter((t) => !/ src="/.test(t)), []);
    const raw = html.match(/data-strings="([^"]*)"/)?.[1];
    assert.ok(raw, 'data-strings missing');
    const strings = JSON.parse(raw.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
    for (const key of ['title', 'choose', 'gameover', 'won', 'levelComplete']) assert.ok(strings[key], key);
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

const unescape = (raw) => raw.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const TITLES = {
  'cloud-glide': ['Vuelo entre Nubes', 'Cloud Glide'],
  'color-workshop': ['Taller de Colores', 'Color Workshop'],
  'rainbow-beat': ['Ritmo del Arcoíris', 'Rainbow Beat'],
  'crystal-memory': ['Memoria de Cristales', 'Crystal Memory'],
  'paw-valley': ['Valle de las Patitas', 'Paw Valley'],
  'paw-wardrobe': ['Vestidor de Patitas', 'Paw Wardrobe'],
  'style-chests': ['Cofres de Estilo', 'Style Chests'],
  'pet-home': ['Casa de Patitas', 'Paw Home'],
  'kart-racer': ['Karts de Ensueño', 'Dream Karts'],
};

test('the registry lists the nine original games after Rainbow Paws, in order', () => {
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
      assert.match(html, /Content-Security-Policy" content="default-src 'self'; frame-src 'self' https:\/\/archive\.org; img-src 'self' https:\/\/archive\.org"/);
      assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]), [`<script src="${root}gift-gate.js" data-hash="${GIFT_KEY_HASH}" data-gift="${root}regalo/">`, `<script src="${root}theme-init.js">`, `<script type="module" src="${root}app.js">`]);
      assert.match(html, new RegExp(`<div class="game-frame" id="game" data-strings="[^"]*" data-game-module="${root}game/${slug}/main.js"${['pet-home', 'kart-racer'].includes(slug) ? ` data-art="${root}pets/barbie.webp"` : ''}>`));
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

test('both home pages name every original game with its title and one line of text', () => {
  for (const path of ['index.html', 'en/index.html']) {
    const html = site().get(path);
    const i = path.startsWith('en') ? 1 : 0;
    for (const slug of GAMES) assert.match(html, new RegExp(`<a href="play/${slug}/"><span class="cover"><img [^>]*></span><span class="text"><span class="title">${TITLES[slug][i]}</span>\\s*<span class="meta">[^<]+</span>`));
    assert.match(html, new RegExp(`<a href="play/"><span class="cover"><img [^>]*></span><span class="text"><span class="title">${['Patitas del Arcoíris', 'Rainbow Paws'][i]}</span>`));
  }
});

// --- Header, unified card, favorites and covers ---
const CSP_VALUE = "default-src 'self'; frame-src 'self' https://archive.org; img-src 'self' https://archive.org";
const CATEGORIES = {
  es: [['all', 'Todos'], ['original', 'Juegos originales'], ['catalog', 'Catálogo del Internet Archive']],
  en: [['all', 'All'], ['original', 'Original games'], ['catalog', 'Internet Archive catalog']],
};
const listOf = (html) => groupsOf(html).flatMap((g) => g.cards);
const multi = { ...racer, id: 'barbie-two-players', title: 'Barbie Two Players', play: [{ ...racer.play[0], identifier: 'first_item' }, { ...racer.play[0], identifier: 'second_item' }] };
const siteWithMulti = () => new Map(renderSite([archivedOnly, racer, playable, multi]).map((f) => [f.path, f.html]));

test('the CSP is exactly our own and the Internet Archive frames plus archive.org images, on every page', () => {
  for (const [path, html] of site()) {
    assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="${CSP_VALUE}">`), path);
  }
});

const MENU = {
  es: { menu: 'Menú', open: 'Abrir el menú', close: 'Cerrar el menú', search: 'Buscar', fav: 'Solo favoritos', theme: 'Tema', modes: ['Claro', 'Oscuro', 'Lectura'] },
  en: { menu: 'Menu', open: 'Open the menu', close: 'Close the menu', search: 'Search', fav: 'Favorites only', theme: 'Theme', modes: ['Light', 'Dark', 'Reading'] },
};
const headerOf = (html) => html.match(/<header class="site-header">([\s\S]*?)<\/header>/)?.[1];
const panelOf = (html) => html.match(/<div id="menu-panel"[^>]*>[\s\S]*?<\/div>\s*<p id="fav-notice"/)?.[0];
const isHome = (path) => path === 'index.html' || path === 'en/index.html';

test('every page has the header: title and burger on row 1, one centered search control on row 2', () => {
  for (const [path, html] of site()) {
    const lang = path.startsWith('en/') ? 'en' : 'es';
    const m = MENU[lang];
    const header = headerOf(html);
    assert.ok(header, `${path}: header missing`);
    assert.ok(html.indexOf('<header class="site-header">') < html.indexOf('<main'), path);
    const bar = header.match(/<div class="site-bar">([\s\S]*?)<\/div>/)[1];
    assert.match(bar, /^\s*<a class="site-title" href="[^"]*"><svg class="site-logo"[\s\S]*?<\/svg><span>[^<]+<\/span><\/a>/, path);
    assert.match(bar, new RegExp(`<button type="button" id="menu-toggle" class="burger" aria-expanded="false" aria-controls="menu-panel" aria-label="${m.open}"[^>]*>(<span class="bar"></span>){3}</button>`), path);
    assert.ok(header.indexOf('class="site-bar"') < header.indexOf('class="site-search"'), path);
    assert.match(header, /<form class="site-search" role="search" method="get" action="[^"]*">/);
    assert.match(header, /<input type="search" id="q" name="q"[^>]* aria-label="[^"]+"/);
    assert.doesNotMatch(header, /<select|id="cat"|id="theme"/, `${path}: filters and theme live in the panel`);
    assert.match(header, new RegExp(`<button type="submit" aria-label="${m.search}"><svg [^>]*aria-hidden="true"[\\s\\S]*?</svg></button>`), path);
    assert.equal(header.match(/<button type="submit"[^>]*>([\s\S]*?)<\/button>/)[1].replace(/<svg[\s\S]*?<\/svg>/, '').trim(), '', `${path}: the search button shows no word`);
    assert.doesNotMatch(header, /hreflang/, path);
  }
});

test('every page has the burger panel: a labelled dialog with a header, a close button and an overlay, hidden at first', () => {
  for (const [path, html] of site()) {
    const m = MENU[path.startsWith('en/') ? 'en' : 'es'];
    assert.match(html, /<div id="menu-overlay" class="menu-overlay" hidden><\/div>/, path);
    const panel = panelOf(html);
    assert.ok(panel, `${path}: panel missing`);
    assert.match(panel, new RegExp(`^<div id="menu-panel" class="menu-panel" role="dialog" aria-modal="true" aria-label="${m.menu}" tabindex="-1" hidden>`), path);
    assert.match(panel, new RegExp(`<h2>${m.menu}</h2><div class="menu-head-end">[\\s\\S]*?<button type="button" id="menu-close" class="menu-close" aria-label="${m.close}">`), path);
    assert.ok(html.indexOf('id="menu-toggle"') < html.indexOf('id="menu-panel"'), path);
  }
});

test('on the home page the panel holds the category, platform, decade and favorites-only controls, then theme and language', () => {
  for (const path of ['index.html', 'en/index.html']) {
    const lang = path.startsWith('en/') ? 'en' : 'es';
    const html = site().get(path);
    const panel = panelOf(html);
    const cat = panel.match(/<select id="cat" name="cat" aria-label="[^"]+">[\s\S]*?<\/select>/)[0];
    assert.deepEqual([...cat.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map((m) => [m[1], m[2]]), CATEGORIES[lang]);
    assert.match(panel, /<select id="platform" name="platform" aria-label="[^"]+"><option value="">[^<]+<\/option>(<option value="[^"]+">[^<]+<\/option>)+<\/select>/);
    assert.match(panel, /<option value="1990">(Década de 1990|1990s)<\/option>/);
    assert.match(panel, new RegExp(`<label class="switch"><input type="checkbox" id="fav" name="fav" role="switch"><span class="switch-track" aria-hidden="true"></span><span>${MENU[lang].fav}</span></label>`));
    assert.ok(panel.indexOf('id="decade"') < panel.indexOf('class="theme-group"') && panel.indexOf('class="menu-head"') < panel.indexOf('id="cat"'));
    assert.match(panel, new RegExp(`<h3 class="menu-subtitle">${lang === 'es' ? 'Filtros' : 'Filters'}</h3>\\s*<div class="menu-filters">`));
    assert.ok(panel.indexOf('class="menu-subtitle"') < panel.indexOf('id="cat"'));
    assert.doesNotMatch(html.replace(panel, ''), /id="(platform|decade|cat|fav)"|<div class="filters">/, 'the controls live only in the panel');
    assert.match(html, /<p id="count" aria-live="polite"/);
    assert.match(html, /<p id="empty" hidden>/);
  }
});

test('the panel header holds the ESP | ENG switcher left of the X: the current language is not a link', () => {
  for (const [path, html] of site()) {
    const lang = path.startsWith('en/') ? 'en' : 'es';
    const panel = panelOf(html);
    assert.doesNotMatch(html, /lang-switch/, path);
    const head = panel.match(/<div class="menu-head">[\s\S]*?<\/button><\/div><\/div>/)[0];
    const sw = head.match(/<div class="lang-toggle" role="group" aria-label="(Idioma|Language)">([\s\S]*?)<\/div>/);
    assert.ok(sw, path);
    assert.equal(sw[1], lang === 'es' ? 'Idioma' : 'Language');
    assert.ok(head.indexOf('class="lang-toggle"') < head.indexOf('id="menu-close"'), path);
    const items = [...sw[2].matchAll(/<(a|span)\b([^>]*)>(ESP|ENG)<\/\1>/g)];
    assert.deepEqual(items.map((m) => m[3]), ['ESP', 'ENG'], path);
    const cur = items.find((m) => m[3] === (lang === 'es' ? 'ESP' : 'ENG'));
    const oth = items.find((m) => m !== cur);
    assert.equal(cur[1], 'span', path);
    assert.match(cur[2], /aria-current="true"/);
    assert.equal(oth[1], 'a', path);
    assert.match(oth[2], new RegExp(`href="[^"]+" hreflang="${lang === 'es' ? 'en' : 'es'}" lang="${lang === 'es' ? 'en' : 'es'}"`));
    assert.doesNotMatch(oth[2], /aria-current/);
  }
});

test('on every other page the panel holds only the theme group, with no filters, subtitle or bottom language link', () => {
  for (const [path, html] of site()) {
    if (isHome(path)) continue;
    const panel = panelOf(html);
    assert.doesNotMatch(panel, /<select|type="checkbox"|id="(cat|platform|decade|fav)"/, path);
    assert.match(panel, /class="theme-group"/, path);
    assert.doesNotMatch(panel, /menu-subtitle|menu-filters/, path);
    assert.match(panel, /<\/div>\s*<div class="theme-group"[^>]*>(<button[\s\S]*?<\/button>){3}<\/div>\s*<\/div>\s*<p id="fav-notice"/, path);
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

test('each card has cover, title, meta, a favorite button outside the link, data-kind and data-id', () => {
  for (const [path, label] of [['index.html', ['Agregar a favoritos', 'Quitar de favoritos']], ['en/index.html', ['Add to favorites', 'Remove from favorites']]]) {
    for (const card of listOf(site().get(path))) {
      const link = card.match(/<a href="[^"]+">[\s\S]*?<\/a>/)[0];
      const id = card.match(/data-id="([^"]+)"/)[1];
      assert.match(card, /^<li class="game( game-lead)?" data-kind="(original|catalog)" data-id="[^"]+"/);
      assert.match(link, /<span class="cover"><img src="[^"]+" alt="" (loading="lazy"|fetchpriority="high") width="\d+" height="\d+"><\/span>/);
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
  assert.match(card('original:rainbow-paws'), /<img src="covers\/rainbow-paws\.webp" alt=""/);
  assert.match(card('original:cloud-glide'), /<img src="covers\/cloud-glide\.webp" alt=""/);
  assert.match(siteWithMulti().get('en/index.html'), /<img src="\.\.\/covers\/paw-valley\.webp"/);
});

test('the home page keeps the empty-state text and the count outside the panel', () => {
  const es = site().get('index.html');
  assert.match(es, /<p id="empty" hidden>Todavía no tenés favoritos: tocá el corazón de un juego\.<\/p>/);
  assert.match(site().get('en/index.html'), /<p id="empty" hidden>No favorites yet: tap a game&#39;s heart\.<\/p>/);
});

test('the home page has a hidden no-match message with a button that clears search and filters, in its language (S8)', () => {
  assert.match(site().get('index.html'), /<div id="no-match" hidden>\s*<p>[^<]+<\/p>\s*<button type="button" id="clear-filters" class="card-button">Limpiar búsqueda y filtros<\/button>\s*<\/div>/);
  assert.match(site().get('en/index.html'), /<div id="no-match" hidden>\s*<p>No games match\.<\/p>\s*<button type="button" id="clear-filters" class="card-button">Clear search and filters<\/button>/);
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

// The card cover is 672x420 and the poster 1280x720 (src/catalog/card.js); the bounds keep the home page light.
test('each original game has a card cover and a poster in src/assets/covers, small enough for the page', async () => {
  const { stat } = await import('node:fs/promises');
  for (const slug of ORIGINAL_SLUGS) {
    for (const [file, max] of [[`${slug}.webp`, 60_000], [`${slug}-poster.webp`, 250_000]]) {
      const { size } = await stat(new URL(`../src/assets/covers/${file}`, import.meta.url));
      assert.ok(size > 0 && size < max, `${file} is ${size} bytes`);
    }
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

test('an original game comes right after its title row, with the instructions below, and a catalog player too, with its details below (S6)', () => {
  let checked = 0;
  for (const [path, html] of site()) {
    const play = /(^|\/)play\/(.+\/)?index\.html$/.test(path);
    const catalog = /(^|\/)games\/[^/]+\/index\.html$/.test(path) && html.includes('<iframe');
    if (!play && !catalog) continue;
    checked++;
    const at = (needle, from) => html.indexOf(needle, from);
    const head = [at('<p class="back">'), at('<div class="title-row">'), at('</h1>'), at('class="fav"')];
    let order;
    if (play) {
      const frame = at('<div class="game-frame"');
      assert.match(html, /<div class="game-frame" id="game"[^>]*>\s*<div class="game-poster" data-state="idle"[^>]*>[^]*?<\/div>\s*<\/div>\s*<canvas id="game-canvas" width="960" height="540"/, path);
      assert.match(html, /<\/h1>\s*<button [^>]*class="fav"[^>]*><\/button>\s*<\/div>\s*<p class="rotate-hint">[^<]+<\/p>\s*<div class="game-frame"/, `${path}: only the phone hint between the title and the game`);
      const how = html.match(/<div class="fs-hint">[^<]+<\/div>\s*<\/div>\s*<section class="instructions">\s*<h2>(Cómo se juega|How to play)<\/h2>\s*<p>[^]+?<\/p>\s*<p>[^]+?<\/p>\s*<\/section>\s*<\/main>/);
      assert.ok(how, `${path}: the instructions right after the frame`);
      assert.equal(how[1], path.startsWith('en/') ? 'How to play' : 'Cómo se juega', path);
      order = [...head, at('class="rotate-hint"'), frame, how.index];
    } else {
      assert.match(html, /<figure class="player"[^>]*>\s*<div class="game-poster player-poster" data-state="idle"[^>]*>[^]*?<\/div>\s*<\/div>\s*<iframe /, path);
      order = [...head, at('class="rotate-hint"'), at('<figure class="player"'), at('<dl class="details">'), at('<h2>', at('<dl class="details">'))];
    }
    assert.ok(order.every((n, i) => n >= 0 && (i === 0 || n > order[i - 1])), `${path}: ${order}`);
  }
  assert.ok(checked >= 2 * (GAMES.length + 3), 'original games and catalog players in both languages');
});

test('every game page has the back link "← Volver" / "← Back" to the language home (S2)', () => {
  let checked = 0;
  for (const [path, html] of site()) {
    if (!/(^|\/)play\/(.+\/)?index\.html$/.test(path) && !/(^|\/)games\/[^/]+\/index\.html$/.test(path)) continue;
    checked++;
    const en = path.startsWith('en/');
    const depth = path.split('/').length - 1 - (en ? 1 : 0);
    assert.ok(html.includes(`<p class="back"><a href="${'../'.repeat(depth)}">&larr; ${en ? 'Back' : 'Volver'}</a></p>`), path);
  }
  assert.ok(checked >= 2 * (GAMES.length + 3));
});

test('on game pages the title and its favorite button share a title row, the button outside any link (S3)', () => {
  const button = (id, add, remove) => `<button type="button" class="fav" data-id="${id}" aria-pressed="false" aria-label="${add}" data-add="${add}" data-remove="${remove}">`;
  const row = (html) => html.match(/<div class="title-row">([\s\S]*?)<\/div>/)?.[1];
  const cases = [
    ['games/barbie-race-and-ride/index.html', 'barbie-race-and-ride', 'Agregar a favoritos', 'Quitar de favoritos'],
    ['en/games/barbie-race-and-ride/index.html', 'barbie-race-and-ride', 'Add to favorites', 'Remove from favorites'],
    ['play/index.html', 'original:rainbow-paws', 'Agregar a favoritos', 'Quitar de favoritos'],
    ['en/play/index.html', 'original:rainbow-paws', 'Add to favorites', 'Remove from favorites'],
    ...GAMES.flatMap((slug) => [[`play/${slug}/index.html`, `original:${slug}`, 'Agregar a favoritos', 'Quitar de favoritos'], [`en/play/${slug}/index.html`, `original:${slug}`, 'Add to favorites', 'Remove from favorites']]),
  ];
  for (const [path, id, add, remove] of cases) {
    const inner = row(site().get(path));
    assert.ok(inner, path);
    assert.match(inner, /^\s*<h1>[^<]*<\/h1>\s*<button /, path);
    assert.ok(inner.includes(button(id, add, remove)), path);
    assert.doesNotMatch(inner, /<a /, path);
  }
  assert.doesNotMatch(site().get('index.html'), /title-row/);
});

test('every page has the theme as three icon buttons (light, dark, reading) with aria-pressed and no mode word', () => {
  for (const [path, html] of site()) {
    const m = MENU[path.startsWith('en/') ? 'en' : 'es'];
    assert.doesNotMatch(html, /id="theme"|<select[^>]*theme/, path);
    const group = panelOf(html).match(new RegExp(`<div class="theme-group" role="group" aria-label="${m.theme}">([\\s\\S]*?)</div>`))?.[1];
    assert.ok(group, `${path}: theme group missing`);
    const buttons = [...group.matchAll(/<button type="button" class="theme-btn" data-mode="(\w+)" aria-pressed="false" aria-label="([^"]+)">([\s\S]*?)<\/button>/g)];
    assert.deepEqual(buttons.map((b) => [b[1], b[2]]), [['light', m.modes[0]], ['dark', m.modes[1]], ['reading', m.modes[2]]], path);
    for (const b of buttons) assert.match(b[3], /^<svg [^>]*aria-hidden="true"[\s\S]*<\/svg>$/, `${path}: icon only`);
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
    const game = html.indexOf('class="game-frame"') >= 0 ? html.indexOf('class="game-frame"') : html.indexOf('<figure class="player"');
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
  assert.match(css, /@media \(min-width: 901px\) and \(min-height: 521px\) \{[^]*?\.pause-toggle \{ position: absolute/); // the overlay is the large-screen override (T23)
  assert.match(css, /\.rotate-hint \{[^}]*\}\s*@media \(min-width: 640px\), \(orientation: landscape\) \{\s*\.rotate-hint \{ display: none; \}/);
  assert.match(css, /\n\.games \{[^}]*minmax\(min\(300px, 100%\), 1fr\)/);
  assert.doesNotMatch(css, /max\(640px/);
});

// --- S8 page-level touch wording ---
// The two paragraphs below an original game: what to do, then the controls.
const instructionsOf = (html) => [...html.match(/<section class="instructions">([^]*?)<\/section>/)[1].matchAll(/<p>([^]*?)<\/p>/g)].map((m) => m[1]);
const KEY_WORDS = /\b(Enter|Esc|Space|Espacio|P|E|M|A\/D|W|WASD|D F J K|1|2|3|keys?|teclas?|arrows?|flechas?)\b|[↑←→↓]/i;
test('every original game page has the key and the touch wording of the controls, in the paragraph and in the strip, and the touch one names no keys (S8)', () => {
  let checked = 0;
  for (const [path, html] of site()) {
    if (!/(^|\/)play\/(.+\/)?index\.html$/.test(path)) continue;
    checked++;
    const lang = path.startsWith('en/') ? 'en' : 'es';
    const variants = (h) => h.match(/^<span class="for-keys">([^]*?)<\/span><span class="for-touch">([^]*?)<\/span>$/);
    const how = instructionsOf(html);
    const paragraph = variants(how[1]);
    const strip = variants(html.match(/<p class="game-controls">([^]*?)<\/p>/)[1]);
    assert.ok(paragraph && strip, `${path}: both variants in the paragraph and in the strip`);
    assert.deepEqual(strip.slice(1), paragraph.slice(1), `${path}: the strip carries the same two variants`);
    const [, keys, touch] = paragraph;
    assert.match(keys, lang === 'en' ? /^Controls: / : /^Controles: /, path);
    assert.match(touch, lang === 'en' ? /^Controls: / : /^Controles: /, path);
    assert.notEqual(keys, touch, path);
    assert.doesNotMatch(touch, KEY_WORDS, `${path}: the touch wording names no keys`);
  }
  assert.equal(checked, 2 * (GAMES.length + 1));
});

// --- S5 fullscreen toggle and S6 controls overlay ---
const FS = {
  es: { enter: 'Pantalla completa', exit: 'Salir de pantalla completa', hint: 'Girá el teléfono para ver el juego más grande.' },
  en: { enter: 'Fullscreen', exit: 'Exit fullscreen', hint: 'Turn your phone sideways for a bigger game.' },
};
const PAUSE = {
  es: { pause: 'Pausa', resume: 'Reanudar' },
  en: { pause: 'Pause', resume: 'Resume' },
};
const toggle = (lang) => `<button type="button" class="fs-toggle" aria-pressed="false" aria-label="${FS[lang].enter}" data-enter="${FS[lang].enter}" data-exit="${FS[lang].exit}">`;

test('every original game frame has the fullscreen toggle and the controls overlay with the page controls text (S5, S6)', () => {
  let checked = 0;
  for (const [path, html] of site()) {
    const frame = html.match(/<div class="game-frame"[^>]*>([\s\S]*?)<div class="fs-hint">/)?.[1];
    if (!frame) continue;
    checked++;
    const lang = path.startsWith('en/') ? 'en' : 'es';
    assert.match(frame, /<\/div>\s*<canvas [^>]*><\/canvas>\s*<p class="game-controls">/, `${path}: overlay right after the canvas`);
    const overlay = frame.match(/<p class="game-controls">([^]*?)<\/p>/)[1];
    const plain = (h) => h.replace(/<[^>]+>/g, '');
    const how = instructionsOf(html);
    assert.equal(how.length, 2, path);
    assert.equal(overlay, how[1], `${path}: same controls text as the paragraph below the game`);
    assert.match(plain(overlay), lang === 'en' ? /^Controls: / : /^Controles: /, path);
    assert.equal(frame.split(toggle(lang)).length - 1, 1, `${path}: one toggle`);
    const pause = frame.match(/<button type="button" class="pause-toggle"[^>]*>([^]*?)<\/button>/);
    assert.ok(pause, `${path}: pause button`);
    assert.ok(pause[0].startsWith(`<button type="button" class="pause-toggle" aria-pressed="false" aria-label="${PAUSE[lang].pause}" data-pause="${PAUSE[lang].pause}" data-resume="${PAUSE[lang].resume}">`), path);
    assert.equal((pause[1].match(/<svg [^>]*aria-hidden="true"/g) ?? []).length, 2, `${path}: pause and play icons`);
    assert.doesNotMatch(pause[1].replace(/<svg[^]*?<\/svg>/g, ''), /\S/, path);
    assert.ok(frame.indexOf('class="game-controls"') < frame.indexOf('class="pause-toggle"'), `${path}: pause after the canvas and controls`);
    assert.ok(frame.indexOf('class="pause-toggle"') < frame.indexOf('class="fs-toggle"'), `${path}: pause before the fullscreen toggle`);
        const button = frame.match(/<button type="button" class="fs-toggle"[^>]*>([^]*?)<\/button>/)[1];
    assert.equal((button.match(/<svg [^>]*aria-hidden="true"/g) ?? []).length, 2, `${path}: expand and compress icons, no text`);
    assert.doesNotMatch(button.replace(/<svg[^]*?<\/svg>/g, ''), /\S/, path);
    assert.ok(html.includes(`<div class="fs-hint">${FS[lang].hint}</div>\n</div>`), `${path}: in-game rotate hint last in the frame`);
  }
  assert.ok(checked >= 2 * GAMES.length + 2);
});

test('every original game has a hidden pause card with its controls, and the turn card too except Paw Wardrobe, which plays upright', () => {
  let checked = 0;
  for (const [path, html] of site()) {
    if (!html.includes('id="game-canvas"')) continue;
    checked++;
    const es = !path.startsWith('en/');
    const card = html.match(/<div class="pause-card" role="dialog" aria-label="[^"]+" hidden>([^]*?)<\/div>\n<\/div>/)?.[1];
    assert.ok(card, path);
    assert.deepEqual([...card.matchAll(/data-action="(\w+)"( hidden)?>([^<]+)</g)].map((m) => [m[1], Boolean(m[2]), m[3]]),
      es ? [['resume', false, 'Seguir'], ['restart', true, 'Reiniciar'], ['menu', true, 'Menú'], ['sound', true, 'Sonido: sí']] : [['resume', false, 'Keep playing'], ['restart', true, 'Restart'], ['menu', true, 'Menu'], ['sound', true, 'Sound: on']], path);
    assert.ok(card.includes(html.match(/<p class="game-controls">([^]*?)<\/p>/)[1]), `${path}: the same controls`);
    assert.equal(/<div class="turn-card"[^>]* hidden>/.test(html), !path.includes('paw-wardrobe'), path);
  }
  assert.equal(checked, 20);
});

test('every catalog player figure has the fullscreen toggle and no controls overlay (S5, S6)', () => {
  let checked = 0;
  for (const [path, html] of site()) {
    for (const figure of html.matchAll(/<figure class="player"[^>]*>([^]*?)<\/figure>/g)) {
      checked++;
      const lang = path.startsWith('en/') ? 'en' : 'es';
      assert.match(figure[1], /<\/div>\s*<\/div>\s*<iframe [^>]*><\/iframe>\s*<button type="button" class="player-stop" hidden>[^]*?<\/button>\s*<button type="button" class="fs-toggle"/, path);
      assert.ok(figure[1].includes(toggle(lang)), path);
      assert.doesNotMatch(figure[1], /game-controls|pause-toggle/, path);
      assert.ok(figure[1].includes(`<div class="fs-hint">${FS[lang].hint}</div>`), path);
    }
  }
  assert.ok(checked >= 4);
});

test('the toggle and the controls overlay exist only on game pages', () => {
  for (const [path, html] of site()) {
    if (html.includes('class="game-frame"') || html.includes('<figure class="player"')) continue;
    assert.doesNotMatch(html, /fs-toggle|game-controls|fs-hint|pause-toggle/, path);
  }
});

// S2, S3 (T14a): the start screen of every original game.
test('every original game page starts with a poster: cover, title, Play button and a polite status, and loads no game script', () => {
  const T = { es: { play: 'Jugar', loading: 'Cargando…', loadError: 'No se pudo cargar el juego.', retry: 'Reintentar' }, en: { play: 'Play', loading: 'Loading…', loadError: 'The game could not be loaded.', retry: 'Retry' } };
  const pages = [['', 'play/', 'rainbow-paws', 0, 'game/main.js']].concat(GAMES.filter((g) => g !== 'rainbow-paws').map((g) => ['', `play/${g}/`, g, 0, `game/${g}/main.js`]));
  let checked = 0;
  for (const prefix of ['', 'en/']) {
    const lang = prefix ? 'en' : 'es';
    for (const [, dir, slug, , script] of pages) {
      const path = `${prefix}${dir}index.html`;
      const html = site().get(path);
      const root = '../'.repeat(dir.split('/').length - 1 + (prefix ? 1 : 0));
      checked++;
      const frame = html.match(/<div class="game-frame"[^>]*>/)[0];
      assert.ok(frame.includes(`data-game-module="${root}${script}"`), `${path}: module path`);
      const poster = html.match(/<div class="game-poster" data-state="idle"([^>]*)>([^]*?)<canvas /);
      assert.ok(poster, `${path}: poster before the canvas`);
      for (const [k, v] of [['loading', T[lang].loading], ['load-error', T[lang].loadError], ['play', T[lang].play], ['retry', T[lang].retry]]) assert.ok(poster[1].includes(` data-${k}="${v}"`), `${path}: data-${k}`);
      assert.ok(poster[2].includes(`<img class="poster-art" src="${root}covers/${slug}-poster.webp" alt="" width="1280" height="720">`), `${path}: same-origin poster with its size`);
      const title = poster[2].match(/<p class="poster-title">([^<]+)<\/p>/)?.[1];
      assert.ok(title && html.includes(`<h1>${title}</h1>`), `${path}: poster title is the game title`);
      assert.ok(poster[2].includes(`<button type="button" class="poster-play">${T[lang].play}</button>`), `${path}: Play button`);
      assert.ok(poster[2].includes('<p class="poster-status" role="status" aria-live="polite"></p>'), `${path}: status`);
      assert.ok(html.includes('<p class="game-controls">'), `${path}: controls strip`);
      assert.deepEqual([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]).filter((s) => /game\//.test(s)), [], `${path}: no game script tag`);
    }
  }
  assert.equal(checked, 2 * (GAMES.length + 1));
});

// S2, S3, S5 (T14b): the click-to-load poster of every catalog player.
test('every catalog player has a poster with the cover, title and Jugar, a data-src iframe and a hidden Detener button, in both languages', () => {
  const T = {
    es: { play: 'Jugar', loading: 'Cargando emulador…', slow: 'Tarda más de lo normal…', open: 'Abrir en archive.org', stop: 'Detener' },
    en: { play: 'Play', loading: 'Loading emulator…', slow: 'Taking longer than usual…', open: 'Open on archive.org', stop: 'Stop' },
  };
  let checked = 0;
  for (const [path, html] of site()) {
    const lang = path.startsWith('en/') ? 'en' : 'es';
    for (const [i, figure] of [...html.matchAll(/<figure class="player"[^>]*>([^]*?)<\/figure>/g)].entries()) {
      checked++;
      const f = figure[1];
      const iframe = f.match(/<iframe [^>]*>/)[0];
      assert.match(iframe, / data-(src|fallback)="https:\/\/archive\.org\/embed\/[^"]+"/, path);
      assert.doesNotMatch(iframe, /\ssrc=/, `${path}: the page itself loads no emulator; the launcher does`);
      assert.match(iframe, / title="[^"]+" width="800" height="600" allow="autoplay; fullscreen; gamepad" allowfullscreen sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-downloads">/, path);
      const id = iframe.match(/embed\/([^"]+)"/)[1];
      const poster = f.match(/<div class="game-poster player-poster" data-state="idle"([^>]*)>([^]*?)<iframe /);
      assert.ok(poster, `${path}: poster before the iframe`);
      assert.ok(poster[1].includes(` data-loading="${T[lang].loading}"`), `${path}: loading text`);
      assert.ok(poster[2].includes(`<img class="poster-art" src="https://archive.org/services/img/${id}" alt=""${i > 0 ? ' loading="lazy"' : ''}>`), `${path}: cover`);
      assert.match(poster[2], /<p class="poster-title">[^<]+<\/p>/, path);
      assert.ok(poster[2].includes(`<button type="button" class="poster-play">${T[lang].play}</button>`), `${path}: Play`);
      assert.ok(poster[2].includes('<p class="poster-status" role="status" aria-live="polite"></p>'), `${path}: status`);
      assert.ok(poster[2].includes('<div class="poster-progress" aria-hidden="true"><span></span></div>'), `${path}: progress bar`);
      assert.ok(poster[2].includes(`<p class="poster-slow" hidden>${T[lang].slow}</p>`), `${path}: slow hint hidden`);
      const caption = f.match(/<figcaption>[^]*?<a href="([^"]+)"/)[1];
      assert.ok(poster[2].includes(`<a class="poster-open" href="${caption}" rel="noopener" hidden>${T[lang].open}</a>`), `${path}: same link as the caption`);
      const stop = f.match(/<button type="button" class="player-stop" hidden>([^]*?)<\/button>/);
      assert.ok(stop, `${path}: Stop hidden by default`);
      assert.ok(stop[1].replace(/<svg[^]*?<\/svg>/g, '').trim() === `<span>${T[lang].stop}</span>`, `${path}: icon and word`);
      assert.ok(f.indexOf('class="player-stop"') < f.indexOf('class="fs-toggle"'), path);
      assert.match(f, /<figcaption>[^]*<a href="https:\/\/archive\.org\/details\/[^"]+" rel="noopener">/, `${path}: caption link`);
    }
    assert.doesNotMatch(html, /<iframe[^>]* src="/, path);
  }
  assert.ok(checked >= 4);
});

// Brand: the site is called Patitas Pixel in both languages; the header shows its logo (a pixel paw with a bow) next to the name.
test('every page header shows the Patitas Pixel logo and name, in both languages', () => {
  for (const [path, html] of site()) {
    const brand = html.match(/<a class="site-title" href="[^"]*">([\s\S]*?)<\/a>/)?.[1];
    assert.ok(brand, path);
    assert.match(brand, /^<svg class="site-logo"[^>]*aria-hidden="true"[^>]*focusable="false">/, path);
    assert.match(brand, /<span>Patitas Pixel<\/span>$/, path);
  }
});

test('every page links the SVG favicon from the site root, next to the theme script', () => {
  for (const [path, html] of site()) {
    const root = html.match(/<script src="([^"]*)theme-init\.js">/)[1];
    assert.ok(html.includes(`<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">`), path);
  }
});

test('the favicon is a standalone SVG that the build copies to dist', async () => {
  const { readFile } = await import('node:fs/promises');
  const svg = await readFile(new URL('../src/assets/favicon.svg', import.meta.url), 'utf8');
  assert.match(svg, /^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*viewBox="0 0 \d+ \d+"/);
  const build = await readFile(new URL('../scripts/build.js', import.meta.url), 'utf8');
  assert.ok(build.includes("'favicon.svg'"));
});
