import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugify, titleKey, validateGame } from '../src/schema.js';

test('slugify builds URL-safe ids', () => {
  assert.equal(slugify("Barbie: Fairytopia – Rainbow Adventure!"), 'barbie-fairytopia-rainbow-adventure');
  assert.equal(slugify("Barbie Rock n' Harmony"), 'barbie-rock-n-harmony');
});

test('titleKey ignores case, punctuation, accents and a leading "Barbie"', () => {
  assert.equal(titleKey('Barbie: Race & Ride'), titleKey('barbie race and ride'));
  assert.equal(titleKey('Barbie - Race & Ride (USA)'), titleKey('Barbie: Race & Ride'));
  assert.equal(titleKey('Barbie Princesa'), titleKey('barbie princésa'));
});

test('titleKey drops archive labels: parenthesized notes and PC CD-ROM suffixes', () => {
  assert.equal(titleKey('Barbie Fashion Designer ( 1996)'), 'fashion designer');
  assert.equal(titleKey('BARBIE FASHION DESIGNER PC CD-ROM'), 'fashion designer');
  assert.equal(titleKey('Barbie Super Model (+10 Trainer) [Hack]'), 'super model');
  assert.equal(titleKey('Barbie Adventure: Riding Club (PC Game)'), 'adventure riding club');
});

const valid = {
  id: 'barbie-race-ride',
  title: 'Barbie: Race & Ride',
  year: 1999,
  platforms: ['PlayStation'],
  publisher: 'Mattel Interactive',
  developer: 'Runecraft',
  sources: [{ name: 'wikipedia', url: 'https://en.wikipedia.org/wiki/Barbie:_Race_%26_Ride' }],
  play: [{ provider: 'internet-archive', identifier: 'psx_barbierr', emulator: 'psx', url: 'https://archive.org/details/psx_barbierr', embedUrl: 'https://archive.org/embed/psx_barbierr' }],
  archived: [],
};

test('validateGame accepts a complete game', () => {
  assert.deepEqual(validateGame(valid), []);
});

test('validateGame reports each broken field', () => {
  const errors = validateGame({ ...valid, id: '', year: 1800, sources: [], play: [{ ...valid.play[0], embedUrl: 'http://evil.example/x.swf' }] });
  assert.deepEqual(errors, [
    'id must be a non-empty slug',
    'year must be null or between 1980 and 2100',
    'sources must list at least one source',
    'play[0].embedUrl must be https://archive.org/embed/<identifier>',
  ]);
});
