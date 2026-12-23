// The default character factory (S4): every definition and renderer registered.
// Renderers are registered here, keyed by species, with the character fields each one reads;
// definitions.js has already registered the characters, so registerRenderer checks them.
import { characters } from './definitions.js';
import { drawDogCharacter } from '../dog.js';
import { CREATURE_RENDERERS } from './creatures.js';

const DOG_REQUIRES = [
  ...['fur', 'hi', 'shade', 'ear', 'earShade', 'bow', 'eye', 'blush', 'glow', 'rim'].map((k) => `palette.${k}`),
  ...['bow', 'ears', 'tail', 'face'].map((k) => `parts.${k}`),
];

characters.registerRenderer('dog', drawDogCharacter, { requires: DOG_REQUIRES });
// The creature renderers draw fixed art and read no character field.
for (const [species, render] of Object.entries(CREATURE_RENDERERS)) characters.registerRenderer(species, render, { requires: [] });

export { characters };
