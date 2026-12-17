import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { KEY, THEMES, activeTheme, parseTheme, readTheme, saveTheme } from '../src/assets/theme.js';

const memory = (initial) => {
  const data = new Map(initial === undefined ? [] : [[KEY, initial]]);
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};
const throwing = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); } };

test('the three themes and the storage key', () => {
  assert.deepEqual(THEMES, ['light', 'dark', 'reading']);
  assert.equal(KEY, 'barbie-games-theme');
});

test('parseTheme accepts only the three ids; anything else is no stored choice', () => {
  for (const id of THEMES) assert.equal(parseTheme(id), id);
  for (const bad of [null, undefined, '', 'Dark', ' dark', 'sepia', '"dark"', '["dark"]', 7, {}, ['dark']]) assert.equal(parseTheme(bad), null);
});

test('readTheme returns the stored id, or null when missing, invalid, with no storage or when storage throws', () => {
  assert.equal(readTheme(memory('reading')), 'reading');
  assert.equal(readTheme(memory()), null);
  assert.equal(readTheme(memory('neon')), null);
  assert.equal(readTheme(null), null);
  assert.equal(readTheme(throwing), null);
});

test('saveTheme stores a valid id and reports whether it was kept; invalid ids and failing storage leave things as they are', () => {
  const storage = memory();
  assert.equal(saveTheme(storage, 'dark'), true);
  assert.equal(storage.data.get('barbie-games-theme'), 'dark');
  assert.equal(saveTheme(storage, 'neon'), false);
  assert.equal(storage.data.get(KEY), 'dark');
  assert.equal(saveTheme(null, 'dark'), false);
  assert.equal(saveTheme(throwing, 'dark'), false);
});

test('activeTheme is the stored choice, else the system one (dark or light)', () => {
  assert.equal(activeTheme('reading', true), 'reading');
  assert.equal(activeTheme('light', true), 'light');
  assert.equal(activeTheme(null, true), 'dark');
  assert.equal(activeTheme(null, false), 'light');
});

// theme-init.js is a classic script: run it against a fake page.
async function runInit(storage) {
  const code = await readFile(new URL('../src/assets/theme-init.js', import.meta.url), 'utf8');
  const attrs = new Map();
  const document = { documentElement: { setAttribute: (k, v) => attrs.set(k, v) } };
  vm.runInNewContext(code, { document, localStorage: storage, window: { localStorage: storage } });
  return attrs;
}

test('theme-init.js sets data-theme from a stored choice and nothing otherwise, never throwing', async () => {
  assert.equal((await runInit(memory('dark'))).get('data-theme'), 'dark');
  assert.equal((await runInit(memory('reading'))).get('data-theme'), 'reading');
  assert.equal((await runInit(memory('light'))).get('data-theme'), 'light');
  assert.equal((await runInit(memory('neon'))).size, 0);
  assert.equal((await runInit(memory())).size, 0);
  assert.equal((await runInit(throwing)).size, 0);
  assert.equal((await runInit(undefined)).size, 0);
});

// --- Palettes in style.css ---
const css = await readFile(new URL('../src/assets/style.css', import.meta.url), 'utf8');
const block = (selector) => {
  const start = css.indexOf(`${selector} {`);
  assert.ok(start >= 0, `${selector} block missing`);
  return css.slice(start + selector.length + 2, css.indexOf('\n}', start));
};
const tokens = (body) => Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const PALETTE_KEYS = ['--bg', '--surface', '--tint', '--ink', '--accent', '--on-accent'];
const palettes = {
  light: tokens(block(':root')),
  dark: tokens(block(":root[data-theme='dark']")),
  reading: tokens(block(":root[data-theme='reading']")),
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// `fg` at the given opacity over `bg`, as a hex colour (the .meta text is drawn at 0.75 opacity).
const over = (fg, bg, alpha) => '#' + rgb(fg).map((v, i) => Math.round(v * alpha + rgb(bg)[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('');

for (const [name, p] of Object.entries(palettes)) {
  test(`${name} palette defines every colour token as a hex value`, () => {
    for (const key of [...PALETTE_KEYS, '--tint-2', '--frame-bg', '--player-bg']) assert.match(p[key] ?? '', /^#[0-9a-f]{6}$/i, key);
  });

  test(`${name} palette meets WCAG AA: text and links 4.5:1, borders, focus ring and heart 3:1`, () => {
    for (const bg of [p['--bg'], p['--surface'], p['--tint']]) {
      assert.ok(ratio(p['--ink'], bg) >= 4.5, `ink on ${bg}`);
      assert.ok(ratio(p['--accent'], bg) >= 4.5, `accent (links, headings) on ${bg}`);
      assert.ok(ratio(over(p['--ink'], bg, 0.75), bg) >= 4.5, `muted text on ${bg}`);
    }
    assert.ok(ratio(p['--on-accent'], p['--accent']) >= 4.5, 'text on accent buttons');
    for (const bg of [p['--bg'], p['--surface'], p['--tint']]) assert.ok(ratio(p['--accent'], bg) >= 3, `accent border / heart on ${bg}`);
    for (const bg of [p['--bg'], p['--surface']]) assert.ok(ratio(p['--ink'], bg) >= 3, `focus ring on ${bg}`);
  });
}

test('the dark palette also applies with no stored choice when the system prefers dark', () => {
  const media = css.match(/@media \(prefers-color-scheme: dark\) \{\s*:root:not\(\[data-theme\]\) \{([^}]*)\}/);
  assert.ok(media, 'media block missing');
  assert.deepEqual(tokens(media[1]), palettes.dark);
});

test('the reading palette has larger text, a taller line height and a comfortable measure', () => {
  const body = block(":root[data-theme='reading']");
  assert.match(body, /font-size:\s*1\.125rem/);
  assert.match(body, /line-height:\s*1\.7/);
  assert.match(css, /\[data-theme='reading'\][^{]*\bp\b[^{]*\{[^}]*max-width:\s*\d+ch/);
});

test('colours appear only in the palette blocks, never as literals in the rules', () => {
  const rules = css.replace(/:root(\[[^\]]*\])? \{[^}]*\}/g, '').replace(/:root:not\(\[data-theme\]\) \{[^}]*\}/g, '');
  assert.doesNotMatch(rules.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|(?<![-\w])(white|black)(?![-\w])/i);
});

test('placeholder text uses the themed muted ink (ink at 0.75), so it meets AA in every theme', () => {
  const rule = css.match(/::placeholder\s*\{([^}]*)\}/);
  assert.ok(rule, 'a ::placeholder rule exists');
  assert.match(rule[1], /color:\s*var\(--ink\)/);
  assert.match(rule[1], /opacity:\s*0\.75/);
});
