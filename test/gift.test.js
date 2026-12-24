import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { renderSite } from '../src/site.js';
import { CSP } from '../src/catalog/shell.js';
import { GIFT_KEY_HASH, giftPage } from '../src/catalog/gift.js';
import { blend, lookCell } from '../src/assets/gift-look.js';
import { keyHash, opens } from '../src/assets/gift-key.js';

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

test('the key is compared by its SHA-256, ignoring capitals and spaces around it', async () => {
  assert.equal(await keyHash('  Clave Ñandú '), sha256('clave ñandú'));
  assert.equal(await opens(' CLAVE ', sha256('clave')), true);
  assert.equal(await opens('otra', sha256('clave')), false);
});

test('while no key is set, nothing opens the gift', async () => {
  assert.equal(await opens('', ''), false);
  assert.equal(await opens('clave', ''), false);
});

test('the gift page asks for the key, keeps the strict CSP and stays out of search engines', () => {
  const { path, html } = giftPage();
  assert.equal(path, 'regalo/index.html');
  assert.ok(html.includes(`content="${CSP}"`));
  assert.ok(html.includes('<meta name="robots" content="noindex">'));
  assert.ok(html.includes(`data-hash="${GIFT_KEY_HASH}"`));
  assert.match(GIFT_KEY_HASH, /^([0-9a-f]{64})?$/);
  assert.match(html, /<input id="gift-key"[^>]* inputmode="numeric"/);
  assert.match(html, /<meta name="viewport" content="[^"]*interactive-widget=resizes-content"/, 'the keyboard shrinks the page instead of covering it');
  assert.match(html, /<p id="gift-hint"[^>]*>Pista: Una gran fecha<\/p>/);
  assert.match(html, /<label for="gift-key">/);
  assert.doesNotMatch(html, /<input[^>]* name=/, 'a form sent without the script must not put the key in the address');
  assert.match(html, /<div id="gift-inside" hidden>[^]*<a [^>]*href="\.\.\/"/);
  assert.doesNotMatch(html, /<script(?![^>]* src=)|style="/);
});

test('Barbie looks towards the point: her column follows it sideways, her row up and down, inside the grid', () => {
  assert.equal(lookCell(0, 0, 200).col, 7);
  assert.deepEqual(lookCell(-1e6, -1e6, 200), { col: 0, row: 0 });
  assert.deepEqual(lookCell(1e6, 1e6, 200), { col: 14, row: 6 });
  const cols = [-400, -80, 0, 80, 400].map((dx) => lookCell(dx, 0, 200).col);
  assert.deepEqual(cols, [...new Set(cols)].sort((a, b) => a - b));
});

test('at rest one head shows; between cells the ones around are blended and add up to one', () => {
  assert.deepEqual(blend({ col: 7, row: 2 }), [{ col: 7, row: 2, weight: 1 }]);
  const cells = blend({ col: 3.25, row: 4.5 });
  assert.deepEqual(cells.map(({ col, row }) => [col, row]), [[3, 4], [4, 4], [3, 5], [4, 5]]);
  assert.deepEqual(cells.map(({ weight }) => weight), [0.375, 0.125, 0.375, 0.125]);
});

test('only the two home pages load the gate, and it points at the gift page', () => {
  const gated = renderSite([]).filter(({ html }) => html.includes('gift-gate.js'));
  assert.deepEqual(gated.map(({ path }) => path).sort(), ['en/index.html', 'index.html']);
  for (const { path, html } of gated) {
    const root = path === 'index.html' ? '' : '../';
    assert.ok(html.includes(`<script src="${root}gift-gate.js" data-hash="${GIFT_KEY_HASH}" data-gift="${root}regalo/"></script>`));
  }
});

test('the gate sends to the gift unless this key opened it; with blocked storage it lets the visitor in', async () => {
  const code = await readFile(new URL('../src/assets/gift-gate.js', import.meta.url), 'utf8');
  const visit = (getItem) => {
    let to = null;
    const document = { currentScript: { dataset: { hash: 'new', gift: 'regalo/' } }, documentElement: {} };
    runInNewContext(code, { document, window: { localStorage: { getItem }, location: { replace: (url) => { to = url; } } } });
    return to;
  };
  assert.equal(visit(() => null), 'regalo/');
  assert.equal(visit(() => 'old'), 'regalo/');
  assert.equal(visit((name) => (name === 'patitas-pixel-gift' ? 'new' : null)), null);
  assert.equal(visit(() => { throw new Error('blocked'); }), null);
});
