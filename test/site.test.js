import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeHtml, renderSite } from '../src/site.js';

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
    'games/barbie-fairytopia-mermaidia/index.html',
    'games/barbie-race-and-ride/index.html',
    'index.html',
    'play/index.html',
  ]);
});

test('the index lists only playable games with filter data', () => {
  const html = site().get('index.html');
  assert.match(html, /<html lang="es">/);
  assert.match(html, /2 juegos para jugar en el navegador\./);
  assert.doesNotMatch(html, /Rainbow Adventure/);
  assert.match(html, /<li class="game" data-title="barbie fairytopia mermaidia" data-platforms="Web \(Flash\)" data-decade="2000">/);
  assert.match(html, /<option value="1990">Década de 1990<\/option>/);
  assert.match(html, /<p id="count" aria-live="polite" data-template="\{shown\} de \{total\} juegos"><\/p>/);
  assert.match(html, /<a href="en\/" hreflang="en" lang="en">English<\/a>/);
  assert.doesNotMatch(html, /id="playable"/);
});

test('the English index mirrors the Spanish one with its own paths', () => {
  const html = site().get('en/index.html');
  assert.match(html, /<html lang="en">/);
  assert.match(html, /2 games playable in the browser\./);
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
  const assets = new Set(['style.css', 'app.js', 'game/main.js']);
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
    for (const key of ['title', 'choose', 'barbie', 'lula', 'paused', 'gameover', 'won', 'levelComplete']) assert.ok(strings[key], key);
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

test('both home pages link to the game first in the featured section', () => {
  for (const [path, label] of [['index.html', 'Jugá Patitas del Arcoíris'], ['en/index.html', 'Play Rainbow Paws']]) {
    const featured = site().get(path).match(/<section class="featured">([\s\S]*?)<\/section>/)[1];
    assert.match(featured, new RegExp(`<a href="play/"><span class="title">${label}</span>`));
    assert.ok(featured.indexOf('href="play/"') < featured.indexOf('href="games/'));
  }
});
