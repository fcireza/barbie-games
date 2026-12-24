import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SLOW_MS, nextState, shouldPreload } from '../src/assets/launcher-state.js';
import { initGameLauncher } from '../src/assets/game-launcher.js';

test('the start screen goes idle -> loading -> running, or loading -> error -> loading on retry', () => {
  assert.equal(nextState('idle', 'play'), 'loading');
  assert.equal(nextState('loading', 'loaded'), 'running');
  assert.equal(nextState('loading', 'failed'), 'error');
  assert.equal(nextState('error', 'retry'), 'loading');
});

test('any other event leaves the state unchanged', () => {
  const states = ['idle', 'loading', 'running', 'error'];
  const events = ['play', 'loaded', 'failed', 'retry', 'stop'];
  const valid = new Set(['idle:play', 'loading:loaded', 'loading:failed', 'error:retry', 'loading:stop', 'running:stop']);
  for (const s of states) for (const e of events) if (!valid.has(`${s}:${e}`)) assert.equal(nextState(s, e), s, `${s} + ${e}`);
  assert.equal(nextState('running', 'play'), 'running');
  assert.equal(nextState('idle', 'unknown'), 'idle');
});

test('stop sends a loading or running player back to idle, and Play starts it again (S5)', () => {
  assert.equal(nextState('loading', 'stop'), 'idle');
  assert.equal(nextState('running', 'stop'), 'idle');
  assert.equal(nextState('idle', 'stop'), 'idle');
  assert.equal(nextState(nextState('running', 'stop'), 'play'), 'loading');
});

test('the slow-load hint comes after 20 seconds (L4)', () => {
  assert.equal(SLOW_MS, 20000);
});

// The page of a game with the parts the launcher touches; `head` collects the <link> elements it adds.
function gamePage(dataset) {
  const head = [];
  const button = new EventTarget();
  const poster = { querySelector: (s) => (s === '.poster-play' ? button : {}) };
  const frame = { dataset, querySelector: () => poster };
  const doc = {
    defaultView: { navigator: { connection: { saveData: true } } },
    querySelectorAll: () => [],
    getElementById: () => frame,
    createElement: () => ({}),
    head: { append: (...links) => head.push(...links) },
  };
  return { doc, button, head };
}

test('the files of a game are requested when the player reaches for Play, once, and with data saving not when the page opens', () => {
  for (const intent of ['pointerenter', 'focus']) {
    const { doc, button, head } = gamePage({ gameModule: 'main.js', gamePreload: 'main.js chunk.js' });
    initGameLauncher(doc);
    assert.deepEqual(head, []);
    button.dispatchEvent(new Event(intent));
    assert.deepEqual(head, [{ rel: 'modulepreload', href: 'main.js' }, { rel: 'modulepreload', href: 'chunk.js' }]);
    button.dispatchEvent(new Event('pointerenter'));
    button.dispatchEvent(new Event('focus'));
    assert.equal(head.length, 2);
  }
});

test('the unbundled page, which lists no files, requests nothing ahead', () => {
  const { doc, button, head } = gamePage({ gameModule: 'main.js' });
  initGameLauncher(doc);
  button.dispatchEvent(new Event('pointerenter'));
  assert.deepEqual(head, []);
});

test('an emulator loads ahead of the click unless the visitor saves data or the network is slow', () => {
  assert.equal(shouldPreload(undefined), true, 'browsers without the Network Information API (Safari, Firefox)');
  assert.equal(shouldPreload({ saveData: false, effectiveType: '4g' }), true);
  assert.equal(shouldPreload({ saveData: true, effectiveType: '4g' }), false);
  for (const effectiveType of ['slow-2g', '2g', '3g']) assert.equal(shouldPreload({ effectiveType }), false, effectiveType);
});

// A page with emulator players; `near` reports a player as close to the screen, `observed` lists the watched ones.
function playerPage(count, connection) {
  const page = { observed: [], near: null, focused: 0 };
  const el = (extra = {}) => Object.assign(new EventTarget(), { hidden: false, dataset: {}, setAttribute() {}, removeAttribute() {}, focus() {}, querySelector: () => null }, extra);
  page.players = Array.from({ length: count }, (_, i) => {
    const parts = { '.poster-play': el(), '.poster-status': el(), '.poster-slow': el(), '.poster-open': el() };
    const poster = el({ dataset: { loading: 'Loading' }, querySelector: (s) => parts[s] });
    const iframe = el({ dataset: { src: `https://archive.org/embed/${i}` }, src: '', focus: () => { page.focused += 1; }, removeAttribute() { this.src = ''; } });
    const stop = el({ hidden: true });
    const bySelector = { ':scope > .player-poster': poster, ':scope > iframe[data-src]': iframe, ':scope > .player-stop': stop };
    return { figure: el({ querySelector: (s) => bySelector[s] }), play: parts['.poster-play'], poster, iframe, stop };
  });
  const win = {
    navigator: { connection },
    setTimeout: () => 0,
    clearTimeout() {},
    IntersectionObserver: class {
      constructor(fn) { page.near = () => fn([{ isIntersecting: true }]); }
      observe(target) { page.observed.push(target); }
      disconnect() { page.observed = []; }
    },
  };
  initGameLauncher({ defaultView: win, querySelectorAll: () => page.players.map((p) => p.figure), getElementById: () => null });
  return page;
}

test('only the first emulator of a page loads by itself, when it comes near the screen, without taking the focus', () => {
  const page = playerPage(2);
  const [first, second] = page.players;
  assert.deepEqual(page.observed, [first.figure]);
  assert.equal(first.iframe.src, '');
  page.near();
  assert.equal(first.iframe.src, 'https://archive.org/embed/0');
  assert.equal(second.iframe.src, '');
  first.iframe.dispatchEvent(new Event('load'));
  assert.equal(first.poster.dataset.state, 'running');
  assert.equal(page.focused, 0);
});

test('Play still loads any emulator and gives it the focus, and a stopped one stays stopped', () => {
  const page = playerPage(2);
  const [first, second] = page.players;
  second.play.dispatchEvent(new Event('click'));
  assert.equal(second.iframe.src, 'https://archive.org/embed/1');
  second.iframe.dispatchEvent(new Event('load'));
  assert.equal(page.focused, 1);
  first.play.dispatchEvent(new Event('click'));
  first.stop.dispatchEvent(new Event('click'));
  page.near();
  assert.equal(first.iframe.src, '');
});

test('one emulator runs at a time: starting another stops it, and none loads by itself meanwhile', () => {
  const page = playerPage(2);
  const [first, second] = page.players;
  second.play.dispatchEvent(new Event('click'));
  page.near();
  assert.equal(first.iframe.src, '');
  first.play.dispatchEvent(new Event('click'));
  assert.equal(first.iframe.src, 'https://archive.org/embed/0');
  assert.equal(second.iframe.src, '');
  assert.equal(second.poster.dataset.state, 'idle');
  assert.equal(second.stop.hidden, true);
});

test('with data saving on, an emulator waits for Play', () => {
  const page = playerPage(1, { saveData: true });
  assert.deepEqual(page.observed, []);
  page.players[0].play.dispatchEvent(new Event('click'));
  assert.equal(page.players[0].iframe.src, 'https://archive.org/embed/0');
});
