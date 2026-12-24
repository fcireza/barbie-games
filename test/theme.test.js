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

test('the reading theme keeps the same typeface as the other themes (only size and line height change)', () => {
  assert.doesNotMatch(block(":root[data-theme='reading']"), /font-family/);
});

test('the reading theme changes only the colours: same type size, line height and measure as the other themes', () => {
  const body = block(":root[data-theme='reading']");
  assert.doesNotMatch(body, /font-size|line-height|font-family/);
  assert.doesNotMatch(css, /\[data-theme='reading'\][^{]*\b(p|dd)\b[^{]*\{/);
});

test('colours appear only in the palette blocks, never as literals in the rules', () => {
  const rules = css.replace(/:root(\[[^\]]*\])? \{[^}]*\}/g, '').replace(/:root:not\(\[data-theme\]\) \{[^}]*\}/g, '');
  assert.doesNotMatch(rules.replace(/\/\*[\s\S]*?\*\//g, ''), /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|(?<![-\w])(white|black)(?![-\w])/i);
});

test('the pick screen stacks in narrow frames, with the button at the side in low ones (S7)', async () => {
  const css = await readFile(new URL('../src/assets/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.pet-picker \{[^}]*container-type: size;/);
  const narrow = css.match(/@container \(max-width: 560px\) \{\n[^]*?\n\}/)[0];
  assert.match(narrow, /\.pet-picker \.pet-about, \.pet-picker \.pet-hint \{ display: none; \}/);
  assert.match(narrow, /\.game-frame canvas\.pet-turn \{[^}]*height: calc\(100cqh - 68px\);/);
  assert.match(narrow, /\.pet-picker \.pet-pick \{[^}]*min-height: 44px;/);
  const low = css.match(/@container \(max-width: 560px\) and \(max-height: 179px\) \{\n[^]*?\n\}/)[0];
  assert.match(low, /\.game-frame canvas\.pet-turn \{[^}]*height: calc\(100cqh - 24px\); \}/);
  assert.match(low, /\.pet-act \{ grid-area: 2 \/ 4 \/ 3 \/ -1; \}/);
});

test('placeholder text uses the themed muted ink (ink at 0.75), so it meets AA in every theme', () => {
  const rule = css.match(/::placeholder\s*\{([^}]*)\}/);
  assert.ok(rule, 'a ::placeholder rule exists');
  assert.match(rule[1], /color:\s*var\(--ink\)/);
  assert.match(rule[1], /opacity:\s*0\.75/);
});

// --- The header and the burger panel (S3, S5, S7) ---
// The overlay layout lives in one query that only large screens match (small screens are the base: a column with a bar).
const LARGE = '@media (min-width: 901px) and (min-height: 521px)';
const large = css.slice(css.indexOf(`${LARGE} {`) + LARGE.length + 3, css.indexOf('\n}\n', css.indexOf(`${LARGE} {`)));
const largeRule = (selector) => {
  const start = large.search(new RegExp(`(^|\\n)  ${selector.replace(/[.[\]()]/g, '\\$&')} \\{`));
  assert.ok(start >= 0, `${selector} rule missing from the large-screen query`);
  return large.slice(large.indexOf('{', start) + 1, large.indexOf('}', start));
};
const rule = (selector) => {
  const start = css.search(new RegExp(`(^|\\n)${selector.replace(/[.[\]()]/g, '\\$&')} \\{`));
  assert.ok(start >= 0, `${selector} rule missing`);
  return css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
};

test('the header search is one centered control capped near 36rem; the input keeps 5px, the buttons 999px', () => {
  assert.match(rule('.site-search'), /max-width:\s*36rem/);
  assert.match(rule('.site-search'), /margin:[^;]*auto/);
  assert.match(rule(".site-search input[type='search']"), /border-radius:\s*5px 0 0 5px/);
  assert.match(rule(".site-search button[type='submit']"), /border-radius:\s*0 5px 5px 0/);
});

test('the burger, close, theme and switch controls are at least 44px and have a visible focus ring', () => {
  // On phones the burger is 5px smaller (39px) at the user's request; from 641px wide it is back to 44px.
  assert.match(rule('.burger'), /width:\s*39px;\s*height:\s*39px/);
  assert.match(css.match(/@media \(min-width: 641px\) \{([\s\S]*?)\n\}\n/)[1], /\.burger \{[^}]*width:\s*44px;\s*height:\s*44px/);
  assert.match(rule('.theme-btn'), /min-width:\s*44px;\s*min-height:\s*44px/);
  assert.match(rule('.switch'), /min-height:\s*44px/);
  const focus = css.match(/([^{}]*):focus-visible[^{]*\{([^}]*)\}/g).join('\n');
  for (const part of ['.burger', '.menu-close', '.theme-btn', '.lang-toggle', '.switch:has(input:focus-visible)', '.menu-panel select']) assert.ok(focus.includes(part), `${part} focus ring`);
});

test('the open burger turns into an X and the pressed theme button is marked with the accent', () => {
  assert.match(css, /\.burger\[aria-expanded='true'\] \.bar:nth-child\(1\) \{[^}]*rotate\(45deg\)/);
  assert.match(css, /\.burger\[aria-expanded='true'\] \.bar:nth-child\(3\) \{[^}]*rotate\(-45deg\)/);
  assert.match(rule(".theme-btn[aria-pressed='true']"), /background:\s*var\(--accent\);\s*color:\s*var\(--on-accent\)/);
});

test('the overlay is a blurred dim of --bg and the panel a 16px floating card; the page scroll locks while open', () => {
  assert.match(rule('.menu-overlay'), /color-mix\(in srgb, var\(--bg\)/);
  assert.match(rule('.menu-overlay'), /backdrop-filter:\s*blur\(/);
  assert.match(rule('.menu-panel'), /position:\s*fixed;[^}]*border-radius:\s*16px/);
  assert.match(rule('html.menu-open'), /overflow:\s*hidden/);
});

test('the menu card is almost full height, a flex column with the filters on top and the theme buttons pinned at the bottom', () => {
  assert.match(rule('.menu-panel'), /top:\s*0\.75rem;[^}]*bottom:\s*0\.75rem/);
  assert.match(rule('.menu-panel'), /display:\s*flex;\s*flex-direction:\s*column/);
  assert.match(rule('.menu-panel'), /max-height:\s*calc\(100dvh/);
  assert.doesNotMatch(rule('.menu-middle'), /flex:\s*1|justify-content:\s*center/);
  assert.match(rule('.menu-middle'), /align-items:\s*center/);
  assert.match(rule('.theme-group'), /justify-content:\s*center/);
  assert.match(rule('.theme-group'), /margin-top:\s*auto/);
});

test('the close X is a smaller visible circle with a hit area of at least 44px', () => {
  assert.match(rule('.menu-close'), /min-width:\s*44px;\s*min-height:\s*44px/);
  assert.match(rule('.menu-close svg'), /width:\s*16px;\s*height:\s*16px/);
  assert.match(rule('.menu-close::before'), /width:\s*28px;\s*height:\s*28px/);
});

test('the language switcher marks the current item and keeps 44px targets', () => {
  assert.match(rule(".lang-toggle [aria-current='true']"), /background:\s*var\(--accent\);\s*color:\s*var\(--on-accent\)/);
  assert.match(rule('.lang-toggle'), /height:\s*28px/);
  assert.match(rule('.lang-toggle a::after'), /height:\s*44px/);
  assert.doesNotMatch(rule('.lang-toggle a, .lang-toggle span'), /min-height:\s*44px/);
});

test('from 641px wide the header is one grid row: title left, search centered and capped, burger right; phones keep two rows', () => {
  const m = css.match(/@media \(min-width: 641px\) \{([\s\S]*?)\n\}\n/);
  assert.ok(m, 'desktop header media query missing');
  const inner = m[1];
  assert.match(inner, /\.site-header \{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*1fr minmax\(0, 36rem\) 1fr/);
  assert.match(inner, /\.site-bar \{[^}]*display:\s*contents/);
  assert.match(inner, /\.site-search \{[^}]*grid-column:\s*2/);
  assert.match(inner, /\.burger \{[^}]*grid-column:\s*3[^}]*justify-self:\s*end/);
  assert.doesNotMatch(css.replace(m[0], ''), /grid-template-columns:\s*1fr minmax\(0, 36rem\)/);
});

test('each home group has a title style and the Fairytopia group its tinted panel', () => {
  assert.match(css, /\.game-group h2 \{[^}]*color:\s*var\(--accent\)/);
  assert.match(css, /\.game-group\[data-group='fairytopia'\] \{[^}]*background:\s*var\(--tint\)/);
});

test('the large covers exist only under .showcase, so a filtered list falls back to the compact cards (S5)', () => {
  for (const line of css.split('\n').filter((l) => /game-lead|lead-play/.test(l) && l.includes('{'))) {
    assert.ok(line.includes('.showcase') || /^\.lead-play \{ display: none; \}$/.test(line), line);
  }
  assert.match(rule('.showcase .cover'), /width:\s*100%[^}]*aspect-ratio:\s*16 \/ 10/);
  assert.match(rule('.showcase .lead-play'), /min-height:\s*44px[^}]*background:\s*var\(--accent\);\s*color:\s*var\(--on-accent\)/);
  assert.match(rule('.game a:focus-visible'), /outline:\s*3px solid var\(--ink\)/);
});

test('the header is sticky below the overlay, opaque and ruled', () => {
  assert.match(rule('.site-header'), /position:\s*sticky;\s*top:\s*0;\s*z-index:\s*9/);
  assert.match(rule('.site-header'), /background:\s*var\(--bg\)/);
  assert.match(rule('.site-header'), /border-bottom:\s*2px solid var\(--tint\)/);
});

test('the panel animates only when the user does not ask for reduced motion', () => {
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/, '');
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{[^}]*\.menu-panel[^}]*animation:/);
  assert.doesNotMatch(outside.replace(/@keyframes[^}]*\{[^}]*\}[^}]*\}/, ''), /animation:|transition:/);
});

// --- Direction-aware header (S10) ---
const desktop = css.match(/@media \(min-width: 641px\) \{[\s\S]*?\n\}\n/)[0];
const motion = css.match(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/)[0];

test('a compact header slides up by the title row (--bar-h) and keeps its height in the flow', () => {
  assert.match(rule('.site-header.compact'), /transform:\s*translateY\(calc\(-1 \* var\(--bar-h,\s*3\.25rem\)\)\)/);
  assert.doesNotMatch(rule('.site-header.compact'), /position:|height:|margin|padding|display:/);
});

test('on phones the hidden title row cannot be focused or clicked', () => {
  assert.match(rule('.site-header.compact .site-bar'), /visibility:\s*hidden/);
});

test('from 641px a compact header does not move; only the title and the burger hide', () => {
  assert.match(desktop, /\.site-header\.compact \{[^}]*transform:\s*none/);
  assert.match(desktop, /\.site-header\.compact \.site-title,\s*\.site-header\.compact \.burger \{[^}]*visibility:\s*hidden/);
});

test('the slide moves only when motion is allowed', () => {
  assert.match(motion, /\.site-header \{[^}]*transition:\s*transform 0\.2s ease/);
  assert.match(motion, /\.site-header\.compact \.site-bar \{[^}]*transition:\s*visibility 0s 0\.2s/);
  const outside = css.replace(motion, '');
  assert.doesNotMatch(outside.replace(/@keyframes[^}]*\{[^}]*\}[^}]*\}/, ''), /animation:|transition:/);
});

// --- Shrinking header on phones (S11) ---
const phones = css.match(/@media not all and \(min-width: 641px\) \{([\s\S]*?)\n\}\n/)[1];

test('on phones a scrolled header gets a smaller title, burger, search and padding; desktop is untouched', () => {
  assert.match(phones, /\.site-header\.scrolled \{[^}]*padding:/);
  assert.match(phones, /\.site-header\.scrolled \.site-title \{[^}]*font-size:\s*0\.95rem/);
  assert.match(phones, /\.site-header\.scrolled \.burger \{[^}]*width:\s*32px;\s*height:\s*32px/);
  assert.match(phones, /\.site-header\.scrolled \.site-search input\[type='search'\],\s*\.site-header\.scrolled \.site-search button\[type='submit'\] \{[^}]*min-height:\s*36px/);
  assert.doesNotMatch(desktop, /scrolled/);
  assert.doesNotMatch(css.replace(phones, '').replace(motion, ''), /\.scrolled/);
});

test('the shrink keeps the joined 5px search control and only the burger box changes size', () => {
  assert.doesNotMatch(phones, /scrolled[^{]*\{[^}]*border-radius/);
  assert.doesNotMatch(phones, /scrolled[^{]*\.bar[^{]*\{[^}]*(width|height)/);
});

test('the scrolled sizes animate only when motion is allowed, and without colours', () => {
  assert.match(motion, /\.site-header \{[^}]*transition:[^;}]*padding 0\.2s ease/);
  assert.match(motion, /\.site-title \{[^}]*transition:\s*font-size 0\.2s ease/);
  assert.match(motion, /\.burger \{[^}]*transition:\s*width 0\.2s ease,\s*height 0\.2s ease/);
  assert.match(motion, /min-height 0\.2s ease/);
  assert.doesNotMatch(phones, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
});

// Same specificity, so the later rule wins: the wide-viewport header block must come after the base burger and compact
// rules it overrides, or phones' sizes and the slide leak onto desktop.
test('the min-width: 641px header block comes after the base burger and compact rules', () => {
  const wide = css.indexOf('@media (min-width: 641px) {');
  for (const base of ['.burger {', '.site-header.compact {', '.site-header.compact .site-bar {']) {
    assert.ok(css.indexOf(`\n${base}`) < wide, `${base} must come before the wide-viewport block`);
  }
});

test('the back link has no underline, a hover and focus-visible effect with tokens, and the arrow nudge only when motion is allowed (S2)', () => {
  assert.match(rule('.back a'), /text-decoration:\s*none/);
  const effect = rule('.back a:hover, .back a:focus-visible');
  assert.match(effect, /background:\s*var\(--tint\)/);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\) \{[^@]*\.back a:hover, \.back a:focus-visible \{[^}]*transform:\s*translateX\(-/);
  assert.doesNotMatch(rule('.back a:hover, .back a:focus-visible'), /transform/);
});

test('the title row puts the title left and the favorite at the far right; the old main > h1 / main > .fav rules are gone (S3)', () => {
  const row = rule('.title-row');
  assert.match(row, /display:\s*flex/);
  assert.match(row, /align-items:\s*center/);
  assert.match(row, /justify-content:\s*space-between/);
  assert.doesNotMatch(css, /main > h1|main > \.fav/);
});

// --- S5 fullscreen and S6 controls overlay ---
test('on small screens the controls strip is a faint one-line text below the canvas, in the flow and never taking input (S6)', () => {
  const o = rule('.game-frame p.game-controls');
  assert.doesNotMatch(o, /position:\s*absolute/);
  assert.match(o, /grid-row:\s*3/);
  assert.match(o, /pointer-events:\s*none/);
  assert.match(o, /max-width:\s*none/);
  assert.match(o, /font-size:\s*(0?\.\d+rem|clamp\()/);
  assert.match(o, /color:\s*var\(--ink\)/);
  assert.match(o, /opacity:\s*0?\.[5-9]/);
  assert.doesNotMatch(o, /display:\s*none|visibility/);
  for (const [name, p] of Object.entries(palettes)) assert.ok(ratio(p['--ink'], p['--bg']) >= 4.5, `${name}: strip text on its own background`);
});

test('on large screens the controls strip is a translucent token overlay at the bottom of the frame that never takes input (S6)', () => {
  assert.match(rule('.game-frame'), /position:\s*relative/);
  const o = largeRule('.game-frame p.game-controls');
  assert.match(o, /position:\s*absolute/);
  assert.match(o, /left:\s*0/);
  assert.match(o, /right:\s*0/);
  assert.match(o, /bottom:\s*0/);
  assert.match(o, /opacity:\s*1/);
  const alpha = o.match(/background:\s*color-mix\(in srgb,\s*var\(--bg\)\s*(\d+)%,\s*transparent\)/);
  assert.ok(alpha, 'background is --bg mixed with transparent');
  assert.ok(Number(alpha[1]) <= 60, 'low alpha');
});

test('the pause toggle is a 44px icon button left of the fullscreen toggle with token colours, a visible focus ring and one icon per state (S4)', () => {
  const b = rule('.pause-toggle');
  assert.doesNotMatch(b, /position:\s*absolute/);
  assert.match(b, /grid-row:\s*1/);
  assert.match(b, /grid-column:\s*2/);
  const o = largeRule('.pause-toggle');
  assert.match(o, /position:\s*absolute/);
  assert.match(o, /top:\s*0\.5rem/);
  assert.match(o, /right:\s*4rem/);
  assert.match(b, /width:\s*44px/);
  assert.match(b, /height:\s*44px/);
  assert.match(b, /background:\s*var\(--surface\)/);
  assert.match(b, /color:\s*var\(--accent\)/);
  assert.match(rule('.pause-toggle:focus-visible'), /outline:\s*3px solid var\(--ink\)/);
  assert.match(rule(".pause-toggle[aria-pressed='false'] .pause-play, .pause-toggle[aria-pressed='true'] .pause-bars"), /display:\s*none/);
});

test('the fullscreen toggle is a 44px icon button in the top-right corner with token colours and a visible focus ring (S5)', () => {
  const b = rule('.fs-toggle');
  assert.doesNotMatch(b, /position:\s*absolute/);
  assert.match(b, /grid-row:\s*1/);
  assert.match(b, /grid-column:\s*3/);
  const o = largeRule('.fs-toggle');
  assert.match(o, /position:\s*absolute/);
  assert.match(o, /top:\s*0\.5rem/);
  assert.match(o, /right:\s*0\.5rem/);
  assert.match(b, /width:\s*44px/);
  assert.match(b, /height:\s*44px/);
  assert.match(b, /background:\s*var\(--surface\)/);
  assert.match(b, /color:\s*var\(--accent\)/);
  assert.match(rule('.fs-toggle:focus-visible'), /outline:\s*3px solid var\(--ink\)/);
  assert.match(rule(".fs-toggle[aria-pressed='false'] .fs-compress, .fs-toggle[aria-pressed='true'] .fs-expand"), /display:\s*none/);
  assert.match(rule('.player'), /position:\s*relative/);
  for (const [name, p] of Object.entries(palettes)) {
    assert.ok(ratio(p['--accent'], p['--surface']) >= 3, `${name}: icon on its button`);
    assert.ok(ratio(p['--ink'], p['--surface']) >= 3, `${name}: focus ring on its gap`);
  }
});

test('real and simulated fullscreen fit the game by aspect ratio, above the header, with no rotation (S5)', () => {
  const fit = rule('.game-frame:fullscreen, .game-frame.is-fullscreen, .player:fullscreen, .player.is-fullscreen');
  assert.match(fit, /position:\s*fixed/);
  assert.match(fit, /inset:\s*0/);
  assert.match(fit, /z-index:\s*1[2-9]/);
  assert.match(fit, /display:\s*grid/);
  assert.match(fit, /place-items:\s*center/);
  assert.match(fit, /background:\s*var\(--player-bg\)/);
  assert.match(fit, /border-radius:\s*0/);
  assert.match(rule('.game-frame:fullscreen canvas, .game-frame.is-fullscreen canvas'), /width:\s*min\(100vw, calc\(100dvh \* 16 \/ 9\)\)[^}]*aspect-ratio:\s*16 \/ 9/);
  assert.match(rule('.player:fullscreen iframe, .player.is-fullscreen iframe'), /width:\s*min\(100vw, calc\(100dvh \* 4 \/ 3\)\)[^}]*aspect-ratio:\s*4 \/ 3/);
  assert.match(rule('html.fs-lock'), /overflow:\s*hidden/);
  assert.doesNotMatch(css.match(/\.game-frame:fullscreen[^]*?(?=\n\/\* Paw)/)[0], /rotate\(|transform/);
});

test('the in-game rotate hint shows only in fullscreen on narrow portrait screens (S5)', () => {
  assert.match(rule('.fs-hint'), /display:\s*none/);
  assert.match(css, /@media \(orientation: portrait\) and \(pointer: coarse\) \{\s*\.is-fullscreen \.fs-hint \{[^}]*display:\s*block/);
});

// --- S2/S3 start screen of the original games ---
test('the poster fills the frame with a full-bleed cover under a --bg scrim, below the pause and fullscreen buttons (S2)', () => {
  const p = rule('.game-poster');
  assert.match(p, /position:\s*absolute/);
  assert.match(p, /inset:\s*0/);
  assert.match(p, /display:\s*grid/);
  assert.match(p, /place-items:\s*center/);
  assert.match(rule('.poster-art'), /object-fit:\s*cover/);
  assert.match(rule('.game-poster::before'), /background:\s*color-mix\(in srgb,\s*var\(--bg\)/);
  assert.match(rule('.poster-body'), /background:\s*color-mix\(in srgb,\s*var\(--bg\) (8|9)\d%/);
  assert.doesNotMatch(p, /z-index/);
  assert.match(rule('.game-poster ~ p.game-controls'), /display:\s*none/);
  assert.match(largeRule('.game-frame'), /aspect-ratio:\s*16 \/ 9/);
  for (const [name, t] of Object.entries(palettes)) {
    assert.ok(ratio(t['--ink'], t['--bg']) >= 4.5, `${name}: title and status on the panel`);
    assert.ok(ratio(t['--on-accent'], t['--accent']) >= 4.5, `${name}: Play label on the button`);
  }
});

test('the Play button is at least 44px, token coloured, with a visible focus ring (S2)', () => {
  const b = rule('.poster-play');
  assert.match(b, /min-height:\s*44px/);
  assert.match(b, /background:\s*var\(--accent\)/);
  assert.match(b, /color:\s*var\(--on-accent\)/);
  assert.match(rule('.poster-play:focus-visible'), /outline:\s*3px solid var\(--ink\)/);
});

test('the loading spinner is a static ring that turns only when motion is allowed (S3)', () => {
  const ring = rule(".game-poster[data-state='loading'] .poster-status::before");
  assert.match(ring, /border-radius:\s*50%/);
  assert.doesNotMatch(ring, /animation/);
  assert.match(motion, /\.game-poster\[data-state='loading'\] \.poster-status::before \{ animation: poster-spin/);
});

// --- S3/S5 (T14b) the catalog player poster, loading scene and Detener ---
test('the player poster covers the 4:3 box above the iframe, blurs the cover and hides when asked (L4)', () => {
  const p = rule('.player-poster');
  assert.match(p, /aspect-ratio:\s*4 \/ 3/);
  assert.match(p, /width:\s*min\(100%, calc\(\(var\(--game-room\) - 44px\) \* 4 \/ 3\)\)/);
  assert.match(largeRule('.player-poster'), /width:\s*min\(100%, calc\(var\(--game-room\) \* 4 \/ 3\)\)/);
  assert.match(p, /z-index:\s*1/);
  assert.match(rule('.player-poster .poster-art'), /filter:\s*blur\(/);
  assert.match(rule(".player-poster[data-state='running']"), /opacity:\s*0/);
  assert.match(rule('.game-poster[hidden]'), /display:\s*none/);
  assert.match(rule('.player:fullscreen .player-poster, .player.is-fullscreen .player-poster'), /min\(100vw, calc\(100dvh \* 4 \/ 3\)\)/);
  assert.match(motion, /\.player-poster \{ transition: opacity/);
});

test('the progress bar shows only while loading, is static and animates only when motion is allowed (L4)', () => {
  assert.match(rule('.poster-progress'), /display:\s*none/);
  assert.match(rule(".game-poster[data-state='loading'] .poster-progress"), /display:\s*block/);
  assert.match(rule('.poster-progress span'), /background:\s*var\(--accent\)/);
  assert.doesNotMatch(rule('.poster-progress span'), /animation/);
  assert.match(motion, /\.poster-progress span \{ width: 40%; animation: poster-slide/);
});

test('the Detener button is at least 44px, token coloured, focus visible and clear of the fullscreen toggle (S5)', () => {
  const b = rule('.player-stop');
  assert.match(b, /min-height:\s*44px/);
  assert.doesNotMatch(b, /position:\s*absolute/);
  assert.match(b, /grid-row:\s*1/);
  assert.match(b, /justify-self:\s*start/);
  assert.match(b, /background:\s*var\(--surface\)/);
  assert.match(b, /color:\s*var\(--accent\)/);
  assert.match(b, /z-index:\s*2/);
  assert.match(largeRule('.player-stop'), /position:\s*absolute;\s*top:\s*0\.5rem;\s*left:\s*0\.5rem/);
  assert.match(rule('.player-stop:focus-visible'), /outline:\s*3px solid var\(--ink\)/);
  assert.match(rule('.player-stop[hidden]'), /display:\s*none/);
  assert.match(rule('.player .fs-toggle'), /z-index:\s*2/);
  assert.match(rule('.poster-open'), /min-height:\s*44px/);
});

test('the header logo scales with the title text and uses only theme colours', () => {
  assert.match(rule('.site-title'), /display:\s*inline-flex[^}]*align-items:\s*center/);
  assert.match(rule('.site-title'), /white-space:\s*nowrap/);
  assert.match(rule('.site-logo'), /width:\s*1\.5em;\s*height:\s*1\.5em/);
  assert.match(rule('.logo-paw'), /fill:\s*currentColor/);
  assert.match(rule('.logo-bow'), /fill:\s*var\(--accent\)/);
});

// The menu card carries the logo as a faint watermark behind its content: the logo is only a mask (alpha), the colour is the
// accent token, so it follows the theme; it never takes a click and sits behind the controls.
test('the menu panel has the logo as a faint, click-through watermark behind its content', () => {
  const r = rule('.menu-panel::before');
  assert.match(r, /content:\s*''/);
  assert.match(r, /position:\s*absolute/);
  assert.match(r, /z-index:\s*-1/);
  assert.match(r, /pointer-events:\s*none/);
  assert.match(r, /background:\s*var\(--accent\)/);
  const opacity = Number(r.match(/opacity:\s*([\d.]+)/)?.[1]);
  assert.ok(opacity > 0 && opacity <= 0.12, `watermark opacity ${opacity}`);
  // A same-origin file, never a data: URI: the pages' CSP (img-src 'self' https://archive.org) blocks data: images.
  assert.match(r, /-webkit-mask:\s*url\(['"]?logo-mark\.svg['"]?\)/);
  assert.match(r, /(?<!-webkit-)mask:\s*url\(['"]?logo-mark\.svg['"]?\)/);
  assert.doesNotMatch(r, /data:/);
});

test('the watermark mask is a colourless SVG that the build copies to dist', async () => {
  const { readFile } = await import('node:fs/promises');
  const svg = await readFile(new URL('../src/assets/logo-mark.svg', import.meta.url), 'utf8');
  assert.match(svg, /^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*viewBox="0 0 112 112"/);
  assert.doesNotMatch(svg, /fill=|stroke=|#[0-9a-f]{3,6}\b/i);
  const build = await readFile(new URL('../scripts/build.js', import.meta.url), 'utf8');
  assert.ok(build.includes("'logo-mark.svg'"));
});

// A 3-line strip on a small phone frame covered the character names of the select screens: the strip stays one line and
// shrinks with the viewport (the same text is in the paragraph above the game).
test('the controls strip stays on one line and shrinks on small screens', () => {
  const r = rule('.game-frame p.game-controls');
  assert.match(r, /white-space:\s*nowrap/);
  assert.match(r, /overflow:\s*hidden/);
  assert.match(r, /text-overflow:\s*ellipsis/);
  assert.match(r, /font-size:\s*clamp\(/);
});

// S8: the page renders a key and a touch wording of the controls; display: none keeps the inactive one out of the reading order.
test('the touch wording of the controls shows only when the primary pointer is coarse, the key wording otherwise (S8)', () => {
  assert.match(rule('.for-touch'), /display:\s*none/);
  const q = css.match(/@media \(pointer: coarse\) \{([^]*?)\n\}/)?.[1];
  assert.ok(q, 'pointer: coarse query');
  assert.match(q, /\.for-keys \{\s*display:\s*none;?\s*\}/);
  assert.match(q, /\.for-touch \{\s*display:\s*inline;?\s*\}/);
});

test('the wardrobe marks the chosen option with a check as well as the accent, and the hovered one with the accent border; no motion', () => {
  assert.match(css, /\.wardrobe-option:has\(input:checked\)::before\s*\{[^}]*content:\s*'\\2713'/);
  assert.match(css, /\.wardrobe-option:hover\s*\{[^}]*border-color:\s*var\(--accent\)/);
  assert.doesNotMatch(css.match(/\.wardrobe-option[^\n]*/g).join('\n'), /transition|transform|animation/);
});

test('the wardrobe keeps the pet in view while choosing: options beside the preview in landscape, the preview pinned in portrait', () => {
  const landscape = css.match(/@media \(min-width: 641px\) and \(orientation: landscape\) \{\n  \.play:has\(> \.wardrobe\)([^]*?)\n\}/)?.[1];
  assert.ok(landscape, 'landscape wardrobe query');
  assert.match(landscape, /display:\s*grid/);
  assert.match(landscape, /\.wardrobe-groups \{[^}]*grid-column:\s*2;[^}]*max-height:\s*var\(--game-room\);[^}]*overflow-y:\s*auto/);
  const portrait = css.match(/@media \(orientation: portrait\), not all and \(min-width: 641px\) \{([^]*?)\n\}/)?.[1];
  assert.ok(portrait, 'portrait wardrobe query');
  // Pinning must not apply in fullscreen, where the frame is position: fixed.
  assert.match(portrait, /\.game-frame:not\(\.is-fullscreen\) \{[^}]*position:\s*sticky;[^}]*top:\s*0/);
});

test('the wardrobe offers no fullscreen, which would hide its options, but always a way out of it', () => {
  assert.match(css, /\.play:has\(> \.wardrobe\) \.game-frame:not\(\.is-fullscreen\) \.fs-toggle \{[^}]*display:\s*none/);
});

// --- S6 (T23) chrome outside the canvas on small frames ---
test('small screens: the frame is a column (44px bar, canvas, strip) sized so the whole of it fits --game-room', () => {
  assert.match(css, /--game-chrome:\s*calc\(44px \+ [^;]+\);/);
  const f = rule('.game-frame');
  assert.match(f, /display:\s*grid/);
  assert.match(f, /grid-template-rows:\s*44px auto auto/);
  assert.match(f, /width:\s*min\(100%, calc\(\(var\(--game-room\) - var\(--game-chrome\)\) \* 16 \/ 9\)\)/);
  assert.doesNotMatch(f, /aspect-ratio/);
  const c = rule('.game-frame canvas');
  assert.match(c, /grid-row:\s*2/);
  assert.match(c, /aspect-ratio:\s*16 \/ 9/);
  assert.doesNotMatch(c, /height:\s*100%/);
  const poster = rule('.game-poster');
  assert.match(poster, /grid-area:\s*2 \/ 1 \/ 3 \/ -1/); // covers the canvas row only, not the bar
  assert.match(rule('.game-poster ~ p.game-controls'), /display:\s*none/);
});

test('small screens: the emulator player has the same bar, Detener on the left and fullscreen on the right', () => {
  const p = rule('.player');
  assert.match(p, /display:\s*grid/);
  assert.match(p, /grid-template-rows:\s*44px auto/);
  assert.match(p, /width:\s*min\(100%, calc\(\(var\(--game-room\) - 44px\) \* 4 \/ 3\)\)/);
  assert.match(rule('.player iframe'), /grid-row:\s*2/);
  assert.match(rule('.player iframe'), /width:\s*min\(100%, calc\(\(var\(--game-room\) - 44px\) \* 4 \/ 3\)\)/);
  assert.match(rule('.player .fs-toggle'), /grid-column:\s*2;[^}]*justify-self:\s*end/);
  assert.match(rule('.player-stop'), /grid-column:\s*1/);
});

test('large screens (wide and tall) keep the overlay layout and the original sizing formulas', () => {
  assert.ok(css.includes(`${LARGE} {`));
  const f = largeRule('.game-frame');
  assert.match(f, /display:\s*block/);
  assert.match(f, /width:\s*min\(100%, calc\(var\(--game-room\) \* 16 \/ 9\)\)/);
  assert.match(largeRule('.game-frame canvas'), /height:\s*100%/);
  assert.match(largeRule('.player'), /display:\s*block/);
  assert.match(largeRule('.player'), /width:\s*min\(100%, calc\(var\(--game-room\) \* 4 \/ 3\)\)/);
  assert.match(largeRule('.player iframe'), /width:\s*min\(100%, calc\(var\(--game-room\) \* 4 \/ 3\)\)/);
  assert.match(largeRule('.game-poster'), /grid-area:\s*auto/);
  assert.doesNotMatch(css, /@media \(max-width/);
});

test('fullscreen (real and simulated) overrides the column back to the overlay layout on any screen size', () => {
  const sel = (n) => `.game-frame:fullscreen ${n}, .game-frame.is-fullscreen ${n}`;
  assert.match(rule('.game-frame:fullscreen, .game-frame.is-fullscreen, .player:fullscreen, .player.is-fullscreen'), /grid-template:\s*none/);
  for (const n of ['.pause-toggle', '.fs-toggle']) {
    const r = rule(`.game-frame:fullscreen ${n}, .game-frame.is-fullscreen ${n}, .player:fullscreen ${n}, .player.is-fullscreen ${n}`);
    assert.match(r, /position:\s*absolute/);
    assert.match(r, /grid-area:\s*auto/);
    assert.match(r, /top:\s*0\.5rem/);
  }
  assert.match(rule('.game-frame:fullscreen .pause-toggle, .game-frame.is-fullscreen .pause-toggle, .player:fullscreen .pause-toggle, .player.is-fullscreen .pause-toggle'), /right:\s*4rem/);
  assert.match(rule('.game-frame:fullscreen .fs-toggle, .game-frame.is-fullscreen .fs-toggle, .player:fullscreen .fs-toggle, .player.is-fullscreen .fs-toggle'), /right:\s*0\.5rem/);
  assert.match(rule('.player:fullscreen .player-stop, .player.is-fullscreen .player-stop'), /position:\s*absolute;[^}]*left:\s*0\.5rem/);
  const strip = rule(sel('p.game-controls').replace(/p\.game-controls/g, 'p.game-controls'));
  assert.match(strip, /position:\s*absolute/);
  assert.match(strip, /bottom:\s*0/);
  assert.match(strip, /background:\s*color-mix\(in srgb,\s*var\(--bg\)\s*50%/);
  assert.match(rule(sel('.game-poster')), /grid-area:\s*auto/);
  assert.match(rule(sel('canvas')), /grid-area:\s*auto/);
  assert.match(rule('.player:fullscreen iframe, .player.is-fullscreen iframe'), /grid-area:\s*auto/);
});
