import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { FLASH, FLASH_CSP, flashPage, flashSource, swfUrl } from '../src/catalog/flash.js';
import { download } from '../src/assets/download.js';
import { playFlash } from '../src/assets/flash.js';
import { initGameLauncher } from '../src/assets/game-launcher.js';
import { createCatalog } from '../src/catalog/facade.js';
import { retroPage } from '../src/catalog/retro.js';

const games = JSON.parse(await readFile(new URL('../data/games.json', import.meta.url), 'utf8'));
const SWF = 'https://cors.archive.org/cors/';

test('every listed movie belongs to a playable Flash item of the catalog and stays on the Archive', () => {
  const flash = new Set(games.flatMap((g) => g.play).filter((p) => p.emulator === 'ruffle-swf').map((p) => p.identifier));
  for (const id of Object.keys(FLASH)) {
    assert.ok(flash.has(id), id);
    assert.ok(new URL(swfUrl(id)).href.startsWith(`${SWF}${id}/`), id);
  }
});

test('only listed items have a movie, whatever the page address says', () => {
  for (const id of [null, '', 'unknown', '../x', 'constructor', '__proto__']) assert.equal(swfUrl(id), null, String(id));
});

test('a listed game plays in our Flash page and falls back to the Archive; the others go straight to the Archive', () => {
  const pages = new Map(createCatalog(games).files().map((f) => [f.path, f.html]));
  const [id] = Object.keys(FLASH);
  const game = games.find((g) => g.play.some((p) => p.identifier === id));
  const frame = (path) => pages.get(path).match(/<iframe [^>]*>/)[0];
  assert.ok(frame(`games/${game.id}/index.html`).includes(` data-src="../../${flashSource(id)}" data-fallback="https://archive.org/embed/${id}"`));
  assert.ok(frame(`en/games/${game.id}/index.html`).includes(` data-src="../../../${flashSource(id)}"`));
  assert.doesNotMatch(frame('games/barbie-1991/index.html'), /data-fallback/);
});

test('only the Flash page may compile WebAssembly and read from the Archive, and it runs no other code', () => {
  assert.match(FLASH_CSP, /script-src 'self' 'wasm-unsafe-eval'(;|$)/);
  assert.match(FLASH_CSP, /connect-src 'self' https:\/\/cors\.archive\.org(;|$)/);
  assert.ok(flashPage().html.includes(`content="${FLASH_CSP}"`));
  assert.doesNotMatch(flashPage().html, /<script(?![^>]* src=)/);
});

// Runs the Flash page with a fake Ruffle; returns what it loaded and what it told the page around it.
async function run(search, { ruffle = true, fails = false, movie = async () => new Response('FWS'), play = true } = {}) {
  const out = { sent: [], config: null };
  const movieFails = !(await movie().then((r) => r.ok, () => false));
  const player = Object.assign(new EventTarget(), {
    focus() {},
    ruffle: () => ({ load: async (config) => { out.config = config; if (fails) throw new Error('no'); if (!movieFails) player.dispatchEvent(new Event('loadeddata')); } }),
  });
  const win = Object.assign(new EventTarget(), {
    location: { search, origin: 'https://site.test' },
    fetch: movie,
    document: { body: { append() {} } },
    parent: { postMessage: (data, origin) => {
      if (data === 'player:hello') { if (play) out.play(); } else if (data.progress === undefined) out.sent.push([data, origin]);
    } },
    RufflePlayer: ruffle ? { newest: () => ({ createPlayer: () => player }) } : undefined,
  });
  out.play = () => win.dispatchEvent(Object.assign(new Event('message'), { data: 'player:play', source: win.parent, origin: 'https://site.test' }));
  const played = playFlash(win);
  if (!play) { await new Promise((resolve) => setTimeout(resolve, 20)); return out; }
  await played;
  await new Promise(setImmediate);
  return out;
}

test('the Flash page plays the movie with no access to the page and reports when it is ready', async () => {
  const [id] = Object.keys(FLASH);
  const { config, sent } = await run(`?game=${id}`);
  assert.equal(new TextDecoder().decode(config.data), 'FWS');
  assert.equal(config.swfFileName, FLASH[id]);
  assert.equal(config.base, `${SWF}${id}/`, 'the other files of a game are next to its movie');
  assert.equal(config.allowScriptAccess, false);
  assert.equal(config.allowNetworking, 'internal');
  assert.equal(config.openUrlMode, 'deny');
  assert.deepEqual(sent, [['player:ready', 'https://site.test']]);
});

test('the Flash page reports a failure when the game, Ruffle or the movie is missing', async () => {
  const [id] = Object.keys(FLASH);
  for (const [search, options] of [['?game=nope', {}], [`?game=${id}`, { ruffle: false }], [`?game=${id}`, { fails: true }],
    [`?game=${id}`, { movie: async () => new Response('', { status: 503 }) }], [`?game=${id}`, { movie: async () => { throw new TypeError('network'); } }]]) {
    assert.deepEqual((await run(search, options)).sent, [['player:failed', 'https://site.test']], search);
  }
});

test('the movie is asked for before Ruffle has run, and plays once it has', async () => {
  const [id] = Object.keys(FLASH);
  for (const loads of [true, false]) {
    const script = new EventTarget();
    const sent = [];
    const asked = [];
    let loaded = false;
    const player = Object.assign(new EventTarget(), { focus() {}, ruffle: () => ({ load: async () => { loaded = true; } }) });
    const win = Object.assign(new EventTarget(), {
      location: { search: `?game=${id}`, origin: 'https://site.test' },
      fetch: async (url) => { asked.push(url); return new Response('FWS'); },
      document: { body: { append() {} }, getElementById: (name) => (name === 'ruffle' ? script : null) },
      parent: { postMessage: (data) => { if (data !== 'player:hello' && data.progress === undefined) sent.push(data); } },
    });
    const played = playFlash(win);
    win.dispatchEvent(Object.assign(new Event('message'), { data: 'player:play', source: win.parent, origin: 'https://site.test' }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(asked, [swfUrl(id)]);
    assert.deepEqual(sent, []);
    if (loads) win.RufflePlayer = { newest: () => ({ createPlayer: () => player }) };
    script.dispatchEvent(new Event(loads ? 'load' : 'error'));
    await played;
    assert.equal(loaded, loads);
    assert.deepEqual(sent, loads ? [] : ['player:failed']);
  }
});

test('the Flash page runs our script first and does not wait for Ruffle to ask for the movie', () => {
  const scripts = flashPage().html.match(/<script[^>]*>/g).filter((tag) => /flash\.js|ruffle\.js/.test(tag));
  assert.deepEqual(scripts, ['<script src="../flash.js" defer>', '<script id="ruffle" src="../ruffle/ruffle.js" defer>']);
});

test('the pages with our own players, and only they, connect to the Archive early', () => {
  const link = '<link rel="preconnect" href="https://cors.archive.org" crossorigin>';
  assert.ok(flashPage().html.includes(link));
  assert.ok(retroPage().html.includes(link));
  let own = 0;
  for (const { path, html } of createCatalog(games).files()) {
    assert.equal(html.includes(link), html.includes('data-fallback='), path);
    if (html.includes(link)) own += 1;
  }
  assert.ok(own > 0);
});

test('a movie cut half way is asked for again, three times at most', async () => {
  const cut = () => new Response(new ReadableStream({ pull: (c) => c.error(new TypeError('cut')) }));
  for (const [cuts, asked] of [[0, 1], [2, 3], [9, 3]]) {
    let n = 0;
    const movie = download('x', { fetch: async () => (n++ < cuts ? cut() : new Response('FWS')) });
    if (cuts < 3) assert.equal(new TextDecoder().decode(await movie), 'FWS');
    else await assert.rejects(movie);
    assert.equal(n, asked);
  }
});

// One Flash player on a page; say() is a message from a frame.
function flashPlayer() {
  const el = (extra = {}) => Object.assign(new EventTarget(), { hidden: false, dataset: {}, setAttribute(k, v) { if (k === 'data-percent') this.dataset.percent = String(v); }, removeAttribute(k) { if (k === 'data-percent') delete this.dataset.percent; }, focus() {}, querySelector: () => null }, extra);
  const parts = { '.poster-play': el(), '.poster-status': el(), '.poster-slow': el(), '.poster-open': el() };
  const bar = el({ firstElementChild: { style: {} } });
  parts['.poster-progress'] = bar;
  const sent = [];
  const poster = el({ dataset: {}, querySelector: (s) => parts[s] });
  const iframe = el({ dataset: { src: 'flash/?game=a', fallback: 'https://archive.org/embed/a' }, src: '', contentWindow: { postMessage: (data, origin) => sent.push([data, origin]) }, removeAttribute() { this.src = ''; } });
  const found = { ':scope > .player-poster': poster, ':scope > iframe[data-src]': iframe, ':scope > .player-stop': el() };
  const stop = () => found[':scope > .player-stop'].dispatchEvent(new Event('click'));
  let near = null;
  const timers = [];
  const win = Object.assign(new EventTarget(), {
    navigator: {}, location: { origin: 'https://site.test' }, setTimeout: (fn, ms) => timers.push({ fn, ms }), clearTimeout: (id) => { if (id) timers[id - 1].fn = null; },
    IntersectionObserver: class { constructor(fn) { near = () => fn([{ isIntersecting: true }]); } observe() {} disconnect() {} },
  });
  initGameLauncher({ defaultView: win, querySelectorAll: () => [el({ querySelector: (s) => found[s] })], getElementById: () => null });
  const say = (data, { source = iframe.contentWindow, origin = 'https://site.test' } = {}) => win.dispatchEvent(Object.assign(new Event('message'), { data, source, origin }));
  const wait = (ms, last = 0) => { for (const t of timers.slice(0, timers.length - last)) if (t.ms <= ms) { t.fn?.(); t.fn = null; } };
  return { poster, bar, status: parts['.poster-status'], iframe, stop, sent, near: () => near(), say, wait, play: () => parts['.poster-play'].dispatchEvent(new Event('click')) };
}

test('the Flash page gets the movie ready and starts it only on Play', async () => {
  const [id] = Object.keys(FLASH);
  const page = await run(`?game=${id}`, { play: false });
  assert.equal(page.config, null);
  page.play();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(page.config.data);
  assert.deepEqual(page.sent, [['player:ready', 'https://site.test']]);
});

test('a Flash game gets ready near the screen in silence, and Play starts it at once', () => {
  const { poster, iframe, near, sent, say, play } = flashPlayer();
  near();
  assert.equal(iframe.src, 'flash/?game=a');
  say('player:hello');
  say({ progress: 40 });
  assert.equal(poster.dataset.state, undefined, 'nothing changes on the page');
  assert.deepEqual(sent, []);
  iframe.src = 'flash/?game=a#same';
  play();
  assert.equal(iframe.src, 'flash/?game=a#same', 'the frame that is ready is not loaded again');
  assert.deepEqual(sent, [['player:play', 'https://site.test']]);
  say('player:ready');
  assert.equal(poster.dataset.state, 'running');
});

test('Play before the frame answers waits for its greeting', () => {
  const { sent, say, play } = flashPlayer();
  play();
  assert.deepEqual(sent, []);
  say('player:hello');
  assert.deepEqual(sent, [['player:play', 'https://site.test']]);
});

test('a game that could not get ready goes to the Archive player on Play, not before', () => {
  const { iframe, near, say, play } = flashPlayer();
  near();
  say('player:hello');
  say('player:failed');
  assert.equal(iframe.src, 'flash/?game=a');
  play();
  assert.equal(iframe.src, 'https://archive.org/embed/a');
});

test('the poster shows how much of the game has arrived', () => {
  const { bar, status, say, play } = flashPlayer();
  play();
  say({ progress: 40 });
  assert.equal(status.dataset.percent, '40');
  assert.equal(bar.dataset.percent, '40');
  assert.equal(bar.firstElementChild.style.width, '40%');
  say('player:ready');
  assert.equal(status.dataset.percent, undefined);
  assert.equal(bar.dataset.percent, undefined);
});

test('after Stop, a late word of the old frame changes nothing', () => {
  const { poster, iframe, stop, sent, say, play } = flashPlayer();
  play();
  stop();
  for (const late of ['player:hello', { progress: 50 }, 'player:failed', 'player:ready']) say(late);
  assert.equal(poster.dataset.state, 'idle');
  assert.equal(iframe.src, '');
  assert.deepEqual(sent, []);
  play();
  assert.equal(iframe.src, 'flash/?game=a');
});

test('a Flash game keeps the poster until the movie is ready, not until the frame loads', () => {
  const { poster, iframe, say, play } = flashPlayer();
  play();
  assert.equal(iframe.src, 'flash/?game=a');
  iframe.dispatchEvent(new Event('load'));
  assert.equal(poster.dataset.state, 'loading');
  say('player:ready', { source: {} });
  say('player:ready', { origin: 'https://evil.test' });
  assert.equal(poster.dataset.state, 'loading');
  say('player:ready');
  assert.equal(poster.dataset.state, 'running');
});

test('a Flash game that fails goes to the Archive player', () => {
  const { poster, iframe, say, play } = flashPlayer();
  play();
  say('player:failed');
  assert.equal(iframe.src, 'https://archive.org/embed/a');
  iframe.dispatchEvent(new Event('load'));
  assert.equal(poster.dataset.state, 'running');
});

test('a Flash game that never answers goes to the Archive player, but one that is running stays', () => {
  const stuck = flashPlayer();
  stuck.play();
  stuck.wait(60000);
  assert.equal(stuck.iframe.src, 'flash/?game=a', 'a slow network still has time');
  stuck.wait(90000);
  assert.equal(stuck.iframe.src, 'https://archive.org/embed/a');
  const slow = flashPlayer();
  slow.play();
  slow.say({ progress: 3 });
  slow.wait(90000, 1);
  assert.equal(slow.iframe.src, 'flash/?game=a', 'news of the download starts the count again');
  slow.wait(90000);
  assert.equal(slow.iframe.src, 'https://archive.org/embed/a');
  const running = flashPlayer();
  running.play();
  running.say('player:ready');
  running.wait(90000);
  assert.equal(running.iframe.src, 'flash/?game=a');
});
