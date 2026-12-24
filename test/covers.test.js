// The covers follow one pattern (design/covers/pattern.js): every game has one and every pet is whole in it. The race cover is drawn by the
// game itself, so only the eye can check where its pets are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { CARD, COVERS, SIZE, lineUp } from '../design/covers/pattern.js';
import { GAMES } from '../src/game/registry.js';
import { characters } from '../src/game/characters/index.js';

const PLAYERS = characters.list({ role: 'player' });
const made = JSON.parse(readFileSync(new URL('../design/covers/made.json', import.meta.url), 'utf8'));

test('every original game has its cover in the pattern', () => {
  assert.deepEqual(Object.keys(COVERS).sort(), ['rainbow-paws', ...GAMES].sort());
});

test('the covers on the site were made with the pets there are now', () => {
  assert.deepEqual(made.pets, PLAYERS.map((p) => p.id), 'a pet was added or removed: run node design/covers/make.js');
  assert.deepEqual(Object.keys(made.files).sort(), Object.keys(COVERS).flatMap((slug) => [slug, `${slug}-poster`]).sort());
  for (const [name, hash] of Object.entries(made.files)) {
    const file = readFileSync(new URL(`../src/assets/covers/${name}.webp`, import.meta.url));
    assert.equal(createHash('sha256').update(file).digest('hex').slice(0, 16), hash, `${name}.webp is not the one that was made`);
  }
});

const faceOf = (p, q) => Math.min(p.r, q.r) * 0.6; // this far apart, the face of the one behind shows

test('every pet fits in the part that the card shows, with the big ones behind', () => {
  for (const [slug, { line, make }] of Object.entries(COVERS)) {
    if (make) continue;
    const row = lineUp(PLAYERS, line);
    assert.deepEqual(row.map((p) => p.id).sort(), PLAYERS.map((p) => p.id).sort(), slug);
    for (const { id, x, y, r } of row) {
      assert.ok(x - r >= CARD.x && x + r <= CARD.x + CARD.w, `${slug}: ${id} is cut at a side`);
      assert.ok(y - r * 2.3 >= 0 && y + r * 0.13 <= SIZE.h, `${slug}: ${id} is cut above or below`);
    }
    row.forEach((p, i) => { for (const q of row.slice(i + 1)) assert.ok(Math.abs(p.x - q.x) > faceOf(p, q), `${slug}: ${p.id} hides ${q.id}`); });
    assert.ok(row.every((p, i) => i === 0 || p.y >= row[i - 1].y), `${slug}: drawn from back to front`);
  }
});

test('lineUp takes any number of pets', () => {
  const pet = (id, scale) => ({ id, scale });
  assert.deepEqual(lineUp([]), []);
  assert.equal(lineUp([pet('a', 1)])[0].x, SIZE.w / 2);
  assert.equal(lineUp([pet('a', 2)])[0].x, SIZE.w / 2);
  const six = lineUp([pet('a', 1), pet('b', 2), pet('c', 1), pet('d', 2), pet('e', 1), pet('f', 1)]);
  assert.deepEqual(six.map((p) => p.id), ['b', 'd', 'a', 'e', 'f', 'c'], 'the big ones, then the front row from left to right');
  assert.equal(lineUp(PLAYERS).at(-2).id, 'michi', 'the smallest is in the middle of the front row');
  for (let small = 0; small <= 6; small += 1) for (let big = 0; big <= 6 - small; big += 1) {
    const row = lineUp([...Array(small).fill(pet('s', 1)), ...Array(big).fill(pet('b', 2))]);
    const xs = row.map((p) => Math.round(p.x));
    assert.equal(new Set(xs).size, small + big, `${small} small and ${big} big: nobody stands right behind another`);
  }
});
