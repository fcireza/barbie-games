import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

// The drawing and wiring in each game's main.js have no harness, so a name that main.js uses but never imported only
// fails in a real browser (ReferenceError on every frame: Rainbow Paws and Style Chests both shipped that way with all
// unit tests green). This static check catches it: every name that a sibling module or a shared helper EXPORTS and that
// main.js uses must be imported by main.js (or declared in it).
const GAME_DIR = new URL('../src/game/', import.meta.url);
const SHARED = ['feel.js', 'safe-area.js', 'input-mode.js', 'pause.js', 'look.js', 'dog.js', 'art.js'];

const exportsOf = (source) => {
  const names = new Set();
  for (const m of source.matchAll(/export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of source.matchAll(/export\s*\{([^}]*)\}/g)) for (const part of m[1].split(',')) { const n = part.trim().split(/\s+as\s+/).pop(); if (n) names.add(n); }
  return names;
};
const importedNames = (source) => {
  const names = new Set();
  for (const m of source.matchAll(/import\s+([^;]*?)\s+from\s+['"][^'"]+['"]/gs)) {
    const clause = m[1];
    const braces = clause.match(/\{([^}]*)\}/s)?.[1] ?? '';
    for (const part of braces.split(',')) { const n = part.trim().split(/\s+as\s+/).pop(); if (n) names.add(n); }
    const star = clause.match(/\*\s+as\s+([\w$]+)/)?.[1]; if (star) names.add(star);
    const def = clause.replace(/\{[^}]*\}/s, '').replace(/\*\s+as\s+[\w$]+/, '').replace(/,/g, '').trim(); if (def) names.add(def);
  }
  return names;
};
const stripNoise = (source) => source
  .replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1 ')
  .replace(/`(?:[^`\\]|\\.)*`/g, (t) => t.replace(/\$\{/g, '\u0001{').replace(/[^\u0001{}]+/g, (x) => (/[\u0001]/.test(x) ? x : ' ')))   // keep only the ${...} parts of a template
  .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
  .replace(/"(?:[^"\\\n]|\\.)*"/g, '""');

async function read(url) { try { return await readFile(url, 'utf8'); } catch { return null; } }

async function gameFolders() {
  const out = [{ main: 'main.js', dir: '', siblings: ['logic.js', 'strings.js'] }];
  for (const d of await readdir(GAME_DIR, { withFileTypes: true })) {
    if (d.isDirectory() && d.name !== 'characters') {
      // Every sibling module of the game (logic, strings, view, data, save, sound, scenes...), not a fixed list.
      const siblings = (await readdir(new URL(`${d.name}/`, GAME_DIR))).filter((f) => f.endsWith('.js') && f !== 'main.js');
      out.push({ main: `${d.name}/main.js`, dir: `${d.name}/`, siblings });
      if (siblings.includes('draw.js')) out.push({ main: `${d.name}/draw.js`, dir: `${d.name}/`, siblings: siblings.filter((f) => f !== 'draw.js') });
    }
  }
  return out;
}

test('every name a game main.js uses from a sibling or shared module is imported (no ReferenceError only a browser would show)', async () => {
  let games = 0;
  for (const g of await gameFolders()) {
    const raw = await read(new URL(g.main, GAME_DIR));
    if (!raw) continue;
    games++;
    const code = stripNoise(raw.replace(/^import [\s\S]*?;\n/gm, ''));
    const imported = importedNames(raw);
    const candidates = new Map();
    for (const file of [...g.siblings.map((f) => g.dir + f), ...SHARED]) {
      const src = await read(new URL(file, GAME_DIR));
      if (src) for (const name of exportsOf(src)) if (!candidates.has(name)) candidates.set(name, file);
    }
    const missing = [];
    for (const [name, file] of candidates) {
      if (imported.has(name)) continue;
      if (!new RegExp(`(?<![\\w$]|(?<!\\.\\.)\\.)${name.replace(/\$/g, '\\$')}(?![\\w$])`).test(code)) continue;       // not used in main.js
      if (new RegExp(`(?:const|let|var|function\\*?|class)\\s+${name.replace(/\$/g, '\\$')}\\b`).test(code)) continue; // declared locally
      if (new RegExp(`[(,{]\\s*${name.replace(/\$/g, '\\$')}\\s*[,)}=]`).test(code) && new RegExp(`\\(([^)]*\\b${name.replace(/\$/g, '\\$')}\\b[^)]*)\\)\\s*=>`).test(code)) continue; // arrow parameter of the same name
      if (new RegExp(`function\\s*\\w*\\s*\\([^)]*\\b${name.replace(/\$/g, '\\$')}\\b`).test(code)) continue;            // function parameter
      missing.push(`${name} (exported by ${file})`);
    }
    assert.deepEqual(missing, [], `${g.main} uses names it never imports: ${missing.join(', ')}`);
  }
  assert.ok(games >= 8, `checked ${games} games`);
});
