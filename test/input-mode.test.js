import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInputMode, hintFor } from '../src/game/input-mode.js';

// A tiny EventTarget-like doc: addEventListener / dispatch with a plain event object.
function fakeDoc({ coarse = false } = {}) {
  const handlers = {};
  return {
    defaultView: { matchMedia: (q) => ({ matches: coarse && /pointer:\s*coarse/.test(q) }) },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    removeEventListener(type, fn) { handlers[type] = (handlers[type] || []).filter((f) => f !== fn); },
    fire(type, event = {}) { for (const fn of handlers[type] || []) fn(event); },
  };
}

test('hintFor picks the touch text when touch is on and falls back to the plain text', () => {
  const s = { select: 'Enter to start', selectTouch: 'Tap to start', other: 'Plain' };
  assert.equal(hintFor(s, 'select', true), 'Tap to start');
  assert.equal(hintFor(s, 'select', false), 'Enter to start');
  assert.equal(hintFor(s, 'other', true), 'Plain', 'no touch variant: use the plain text');
  assert.equal(hintFor(s, 'missing', true), '');
});

test('a coarse-pointer device starts in touch mode, a desktop starts in keyboard mode', () => {
  assert.equal(createInputMode(fakeDoc({ coarse: true })).touch(), true);
  assert.equal(createInputMode(fakeDoc({ coarse: false })).touch(), false);
});

test('a touch pointerdown switches to touch, a key press or a mouse click switches back (hybrid devices)', () => {
  const doc = fakeDoc();
  const mode = createInputMode(doc);
  doc.fire('pointerdown', { pointerType: 'touch' });
  assert.equal(mode.touch(), true);
  doc.fire('keydown', { key: 'Enter' });
  assert.equal(mode.touch(), false);
  doc.fire('pointerdown', { pointerType: 'touch' });
  doc.fire('pointerdown', { pointerType: 'mouse' });
  assert.equal(mode.touch(), false);
  doc.fire('pointerdown', { pointerType: 'pen' });
  assert.equal(mode.touch(), true, 'a pen is a pointing device without keys: treat it as touch');
});

test('hint() reads the current mode and dispose() stops listening', () => {
  const doc = fakeDoc({ coarse: true });
  const mode = createInputMode(doc);
  const s = { go: 'Press Enter', goTouch: 'Tap' };
  assert.equal(mode.hint(s, 'go'), 'Tap');
  doc.fire('keydown', { key: 'a' });
  assert.equal(mode.hint(s, 'go'), 'Press Enter');
  mode.dispose();
  doc.fire('pointerdown', { pointerType: 'touch' });
  assert.equal(mode.touch(), false, 'disposed: no longer updated');
});

// Regression: Rainbow Paws declared the input mode as `input` in start() and again `const input = {...}` (the key state) in
// its frame function, so `shownStrings(strings, input, ...)` got the key state and threw "input.hint is not a function" on
// every frame: an empty canvas. A name taken by createInputMode must not be declared twice in the same file.
test('no game file redeclares the variable that holds its input mode', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const dir = new URL('../src/game/', import.meta.url);
  const files = ['main.js', ...(await readdir(dir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => `${d.name}/main.js`)];
  let checked = 0;
  for (const file of files) {
    let source;
    try { source = await readFile(new URL(file, dir), 'utf8'); } catch { continue; }
    const name = source.match(/(?:const|let|var)\s+(\w+)\s*=\s*createInputMode\(/)?.[1];
    if (!name) continue;
    checked++;
    const declarations = source.match(new RegExp(`(?:const|let|var)\\s+${name}\\b`, 'g')) || [];
    assert.equal(declarations.length, 1, `${file}: "${name}" is declared ${declarations.length} times`);
  }
  assert.ok(checked >= 5, `only ${checked} games use the input mode`);
});
