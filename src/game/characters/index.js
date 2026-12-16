// The default character factory (S4): every definition and renderer registered.
import { characters } from './definitions.js';
import { drawDogCharacter } from '../dog.js';
import { CREATURE_RENDERERS } from './creatures.js';

characters.registerRenderer('dog', drawDogCharacter);
for (const [species, render] of Object.entries(CREATURE_RENDERERS)) characters.registerRenderer(species, render);

export { characters };
