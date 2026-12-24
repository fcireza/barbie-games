import { test } from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { frameAt, PETS, stepPet } from '../src/game/pet-picker.js';
import { DOGS } from '../src/game/look.js';
import { SHEETS } from '../src/game/pets/sheet.js';

test('a turn has 36 pictures and dragging to the right goes through them backwards', () => {
  assert.equal(frameAt(0), 0);
  assert.equal(frameAt(Math.PI / 18), 35);
  assert.equal(frameAt(-Math.PI / 18), 1);
  assert.equal(frameAt(Math.PI), 18);
  assert.equal(frameAt(Math.PI * 200.5), frameAt(Math.PI * 0.5));
  for (let a = -20; a < 20; a += 0.37) assert.ok(frameAt(a) >= 0 && frameAt(a) < 36);
});

test('the keys go round the pets, like the arrows on the screen', () => {
  assert.equal(stepPet(0, 1), 1);
  assert.equal(stepPet(0, -1), PETS.length - 1);
  assert.equal(stepPet(PETS.length - 1, 1), 0);
});

test('the picker shows the pets of the wardrobe in the same order, and every pet with a 3D model has its turn', async () => {
  assert.deepEqual(PETS, DOGS);
  for (const id of Object.keys(SHEETS)) await access(new URL(`../src/assets/pets/turn-${id}.webp`, import.meta.url));
});
