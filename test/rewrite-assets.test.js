import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rewriteAssets } from '../scripts/rewrite-assets.js';

const site = {
  bundles: new Map([
    ['app.js', { file: 'app-AAAA1111.js', preload: ['app-AAAA1111.js'] }],
    ['game/kart/main.js', { file: 'game/kart/main-BBBB2222.js', preload: ['game/kart/main-BBBB2222.js', 'chunks/chunk-CCCC3333.js'] }],
  ]),
  files: new Set(['pets/a.webp', 'index.html', 'en/index.html', 'play/kart/index.html', 'favicon.svg', 'covers/a.webp', 'covers/b.webp']),
};
const rewrite = (html, path = 'play/kart/index.html') => rewriteAssets(html, path, site);

test('a bundled reference points to its hashed file, relative to the page depth', () => {
  assert.equal(rewrite('<script src="app.js"></script>', 'index.html'), '<script src="app-AAAA1111.js"></script>');
  assert.equal(rewrite('<script src="../app.js"></script>', 'en/index.html'), '<script src="../app-AAAA1111.js"></script>');
  assert.equal(rewrite('<script src="../../app.js"></script>'), '<script src="../../app-AAAA1111.js"></script>');
});

test('the game module also lists the files to preload', () => {
  assert.equal(
    rewrite('<div data-game-module="../../game/kart/main.js">'),
    '<div data-game-module="../../game/kart/main-BBBB2222.js" data-game-preload="../../game/kart/main-BBBB2222.js ../../chunks/chunk-CCCC3333.js">',
  );
});

test('other local files, pages and outside links stay as they are', () => {
  for (const html of [
    '<link href="../../favicon.svg">', '<a href="../../">', '<a href="../../en/?q=a#list">', '<a href="#game">', '<a href="?cat=x">',
    '<a href="https://archive.org/app.js">', '<a href="mailto:a@b.c">', '<img src="../../covers/a.webp" srcset="../../covers/a.webp 1x, ../../covers/b.webp 2x">',
    '<iframe data-src="https://archive.org/embed/x">', '<p>src=&quot;nope.js&quot;</p>',
  ]) assert.equal(rewrite(html), html);
});

test('a local reference with no built file fails and names the page and the reference', () => {
  for (const [html, ref] of [
    ['<script src="../../gone.js"></script>', '../../gone.js'],
    ['<div data-game-module="../../game/none/main.js">', '../../game/none/main.js'],
    ['<div data-art="../../pets/none.webp">', '../../pets/none.webp'],
    ['<img srcset="../../covers/a.webp 1x, ../../covers/c.webp 2x">', '../../covers/c.webp'],
    ['<a href="../../nowhere/">', '../../nowhere/'],
    ['<a href="../../../favicon.svg">', '../../../favicon.svg'],
  ]) assert.throws(() => rewrite(html), (e) => e.message.includes('play/kart/index.html') && e.message.includes(ref), html);
});
