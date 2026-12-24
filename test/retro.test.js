import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { RETRO, RETRO_CSP, SYSTEMS, cartridge, retroPage, retroSource } from '../src/catalog/retro.js';
import { playRetro } from '../src/assets/retro.js';
import { createCatalog } from '../src/catalog/facade.js';

const games = JSON.parse(await readFile(new URL('../data/games.json', import.meta.url), 'utf8'));
const css = await readFile(new URL('../src/assets/style.css', import.meta.url), 'utf8');

test('every listed cartridge belongs to a playable console item of its system and stays on the Archive', () => {
  const ARCHIVE = { gb: ['gbcolor'], gba: ['gba'], segaMD: ['genesis', 'megadriv'], segaGG: ['gamegear'] };
  const emulators = new Map(games.flatMap((g) => g.play).map((p) => [p.identifier, p.emulator]));
  for (const [id, [system]] of Object.entries(RETRO)) {
    assert.ok(ARCHIVE[system].includes(emulators.get(id)), `${id}: ${emulators.get(id)} as ${system}`);
    const game = cartridge(id);
    assert.equal(game.core, SYSTEMS[system].core);
    assert.ok(new URL(game.url).href.startsWith(`https://cors.archive.org/cors/${id}/`), id);
  }
});

test('only listed items have a cartridge, whatever the page address says', () => {
  for (const id of [null, '', 'unknown', '../x', 'constructor', '__proto__']) assert.equal(cartridge(id), null, String(id));
});

test('a listed game plays in our console page, in the language of the page, with the Archive as fallback', () => {
  const pages = new Map(createCatalog(games).files().map((f) => [f.path, f.html]));
  const figure = (path) => pages.get(path).match(/<figure class="player"[^>]*>[^]*?<iframe [^>]*>/)[0];
  for (const [prefix, up, lang] of [['', '../../', 'es'], ['en/', '../../../', 'en']]) {
    const html = figure(`${prefix}games/barbie-game-girl/index.html`);
    assert.match(html, /^<figure class="player" data-own="retro">/);
    assert.ok(html.includes(` data-src="${up}${retroSource('barbie-game-girl', lang).replace('&', '&amp;')}" data-fallback="https://archive.org/embed/barbie-game-girl"`), html);
  }
  assert.doesNotMatch(figure('games/barbie-race-and-ride/index.html'), /data-own|data-fallback/);
});

test('the console page reaches only our site and the Archive, and has no inline script', () => {
  assert.match(RETRO_CSP, /connect-src 'self' blob: https:\/\/cors\.archive\.org(;|$)/);
  assert.ok(retroPage().html.includes(`content="${RETRO_CSP}"`));
  assert.doesNotMatch(retroPage().html, /<script(?![^>]* src=)/);
});

// Runs the console page without EmulatorJS; returns the page, what it asked for and what it told the page around it.
async function run(search, { movie = async () => new Response('ROM'), touch = false, play = true } = {}) {
  const out = { sent: [], asked: [], script: null };
  const game = {};
  const win = Object.assign(new EventTarget(), {
    matchMedia: (query) => ({ matches: touch && query === '(pointer: coarse)' }),
    MutationObserver: class { constructor(fn) { out.change = fn; } observe(target) { assert.equal(target, game); } disconnect() { out.change = () => {}; } },
    location: { search, origin: 'https://site.test' },
    setInterval: (fn) => { out.every = fn; },
    fetch: (url) => { out.asked.push(url); return movie(url); },
    File,
    parent: { postMessage: (data, origin) => {
      if (data === 'player:hello') { if (play) out.play(); } else if (data.progress === undefined) out.sent.push([data, origin]);
    } },
    document: {
      baseURI: 'https://site.test/retro/',
      body: { dataset: { emulator: '../emulatorjs/1.0.0/loader.js' }, append: (el) => { out.script = el; } },
      createElement: () => new EventTarget(),
      querySelector: (s) => (s === '#game' ? game : s === '#game .ejs_error_text' && out.error ? {} : null),
    },
  });
  out.play = () => win.dispatchEvent(Object.assign(new Event('message'), { data: 'player:play', source: win.parent, origin: 'https://site.test' }));
  const played = playRetro(win);
  if (play) await played; else await new Promise((resolve) => setTimeout(resolve, 20));
  return Object.assign(out, { win });
}

test('the console page hands the cartridge to EmulatorJS and reports when the game starts', async () => {
  const page = await run('?game=barbie_groovy-games&lang=es');
  const { win, asked, script, sent } = page;
  for (const url of ['https://site.test/emulatorjs/1.0.0/cores/mgba-legacy-wasm.data', 'https://site.test/emulatorjs/1.0.0/cores/reports/mgba.json', 'https://site.test/emulatorjs/1.0.0/emulator.min.js', cartridge('barbie_groovy-games').url]) assert.equal(asked.filter((u) => u === url).length, 1, url);
  assert.equal(script.src, 'https://site.test/emulatorjs/1.0.0/loader.js');
  assert.ok(!asked.some((u) => u.endsWith('/mgba-wasm.data')), 'the engine the emulator never loads is not asked for');
  assert.equal(win.EJS_forceLegacyCores, true, 'no saved setting can ask for an engine we do not ship');
  assert.equal(win.EJS_core, 'mgba');
  assert.equal(win.EJS_controlScheme, 'gba');
  assert.equal(win.EJS_gameUrl.name, 'barbie_groovy-games.gba');
  assert.equal(await win.EJS_gameUrl.text(), 'ROM');
  assert.equal(win.EJS_language, 'es-ES');
  assert.deepEqual(sent, []);
  let saves = 0;
  win.EJS_emulator = { gameManager: { saveSaveFiles: () => { saves += 1; } } };
  win.EJS_onGameStart();
  assert.deepEqual(sent, [['player:ready', 'https://site.test']]);
  page.every();
  assert.equal(saves, 1, 'the battery save is written while playing, not only on exit');
});

test('the console page reports a failure when the game is not listed, its cartridge does not arrive or the emulator is missing', async () => {
  const failed = [['player:failed', 'https://site.test']];
  assert.deepEqual((await run('?game=nope')).sent, failed);
  assert.deepEqual((await run('?game=barbie-game-girl', { movie: async () => new Response('', { status: 503 }) })).sent, failed);
  const { script, sent } = await run('?game=barbie-game-girl');
  script.dispatchEvent(new Event('error'));
  assert.deepEqual(sent, failed);
});

test('the frame adapts: all the room of a touch screen for the controls, the whole screen in fullscreen', () => {
  assert.match(css, /@media \(pointer: coarse\) \{\n  \.player\[data-own='retro'\][^@]*\.player\[data-own='retro'\] iframe[^{]*\{ aspect-ratio: auto; height: min\(/);
  assert.match(css, /\.player\[data-own\]:fullscreen iframe, \.player\[data-own\]\.is-fullscreen iframe \{ width: 100vw; height: 100dvh; aspect-ratio: auto; \}/);
});

test('the console page gets the game ready and starts the emulator only on Play', async () => {
  const page = await run('?game=barbie-game-girl', { play: false });
  assert.ok(page.asked.includes(cartridge('barbie-game-girl').url));
  assert.equal(page.script, null);
  page.play();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(page.script);
});

test('a touch screen gets the touch controls, and only a touch screen', async () => {
  for (const touch of [true, false]) {
    const { win } = await run('?game=barbie-game-girl', { touch });
    const shown = [];
    let closed = 0;
    win.EJS_emulator = { toggleVirtualGamepad: (show) => shown.push(show), getSettingValue: () => null, menu: { close: () => { closed += 1; } } };
    win.EJS_onGameStart();
    await new Promise((resolve) => setTimeout(resolve));
    assert.equal(closed, 1, 'the menu of the emulator does not open over the game');
    assert.deepEqual(shown, touch ? [true] : []);
  }
  const { win } = await run('?game=barbie-game-girl', { touch: true });
  win.EJS_emulator = { toggleVirtualGamepad: () => assert.fail('the player turned them off'), getSettingValue: (name) => (name === 'virtual-gamepad' ? 'disabled' : null) };
  win.EJS_onGameStart();
});

test('the keyboard reaches the game as soon as the frame has the focus', async () => {
  const { win } = await run('?game=barbie-game-girl');
  let focused = 0;
  win.dispatchEvent(new Event('focus'));
  win.EJS_emulator = { elements: { parent: { focus: () => { focused += 1; } } } };
  win.dispatchEvent(new Event('focus'));
  assert.equal(focused, 1);
});

test('an error of the emulator is reported at once', async () => {
  const page = await run('?game=barbie-game-girl');
  page.change();
  assert.deepEqual(page.sent, []);
  page.error = true;
  page.change();
  page.change();
  assert.deepEqual(page.sent, [['player:failed', 'https://site.test']]);
});
