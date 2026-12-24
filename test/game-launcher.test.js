import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initGameLauncher } from '../src/assets/game-launcher.js';

// The page of an original game, not yet clicked.
function gamePage({ connection, idle = true, readyState = 'loading' } = {}) {
  const added = [];
  const tasks = [];
  const win = Object.assign(new EventTarget(), { navigator: { connection }, setTimeout: (fn) => tasks.push(fn) });
  if (idle) win.requestIdleCallback = (fn) => tasks.push(fn);
  const button = new EventTarget();
  const poster = { dataset: {}, querySelector: (s) => (s === '.poster-play' ? button : {}) };
  const frame = { dataset: { gameModule: 'game.js', gamePreload: 'a.js b.js' }, querySelector: () => poster };
  initGameLauncher({
    defaultView: win, readyState, querySelectorAll: () => [], getElementById: () => frame,
    head: { append: (el) => added.push(`${el.rel} ${el.href}`) }, createElement: () => ({}),
  });
  return { added, button, load: () => win.dispatchEvent(new Event('load')), idle: () => tasks.splice(0).forEach((fn) => fn()) };
}

const BOTH = ['modulepreload a.js', 'modulepreload b.js'];

test('the files of a game are asked for when the page is idle after load, once', () => {
  for (const idle of [true, false]) {
    const page = gamePage({ idle });
    page.idle();
    assert.deepEqual(page.added, [], 'not before load');
    page.load();
    assert.deepEqual(page.added, [], 'not before the page is idle');
    page.idle();
    assert.deepEqual(page.added, BOTH);
    page.button.dispatchEvent(new Event('pointerenter'));
    assert.deepEqual(page.added, BOTH);
  }
});

test('a page that already loaded does not wait for load again', () => {
  const page = gamePage({ readyState: 'complete' });
  page.idle();
  assert.deepEqual(page.added, BOTH);
});

test('with data saving or a slow network, only reaching for Play asks for the files', () => {
  for (const connection of [{ saveData: true }, { effectiveType: '2g' }]) {
    for (const event of ['pointerenter', 'focus']) {
      const page = gamePage({ connection });
      page.load();
      page.idle();
      assert.deepEqual(page.added, []);
      page.button.dispatchEvent(new Event(event));
      assert.deepEqual(page.added, BOTH);
    }
  }
});
