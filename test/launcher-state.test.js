import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SLOW_MS, nextState } from '../src/assets/launcher-state.js';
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
    querySelectorAll: () => [],
    getElementById: () => frame,
    createElement: () => ({}),
    head: { append: (...links) => head.push(...links) },
  };
  return { doc, button, head };
}

test('the files of a game are requested when the player reaches for Play, once, and not when the page opens', () => {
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
