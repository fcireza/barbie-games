import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

// A client module that app.js (or another asset) imports must be copied to dist/, or the whole page script fails to load.
test('build.js copies every client script that an asset imports', async () => {
  const build = await readFile(new URL('../scripts/build.js', import.meta.url), 'utf8');
  const dir = new URL('../src/assets/', import.meta.url);
  for (const file of (await readdir(dir)).filter((f) => f.endsWith('.js'))) {
    const source = await readFile(new URL(file, dir), 'utf8');
    for (const [, dep] of source.matchAll(/from '\.\/([\w-]+\.js)'/g)) {
      assert.ok(build.includes(`'${dep}'`), `${file} imports ${dep}, which scripts/build.js does not copy to dist/`);
    }
  }
});

test('build.js copies the LICENSE of vendored code under src/game/ so dist/ keeps its notice', async () => {
  const build = await readFile(new URL('../scripts/build.js', import.meta.url), 'utf8');
  assert.ok(build.includes("'LICENSE'"), 'scripts/build.js must copy LICENSE files found under src/game/');
});
