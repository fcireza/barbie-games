// Every character definition, registered in order (S4). Adding a character = adding one definition here.
// A new species also needs its renderer registered in index.js (drawing code lives in dog.js and creatures.js).
import { characterBuilder } from './builder.js';
import { createCharacterFactory } from './factory.js';

export const characters = createCharacterFactory();

const dog = (id) => characterBuilder(id).role('player').species('dog');
const creature = (id, species, name, es, en) => characterBuilder(id).role('creature').species(species).name({ es: name, en: name }).description({ es, en });
const lookOf = (bow) => ({ bow, wings: 'rainbow', collar: 'none', accessory: 'none' });

const DEFINITIONS = [
  dog('barbie')
    .name({ es: 'Barbie', en: 'Barbie' })
    .description({ es: 'Maltés blanca y esponjosa', en: 'White, fluffy Maltese' })
    .palette({ fur: '#fffdfa', hi: '#ffffff', shade: '#e6dff0', ear: '#f6f0fb', earShade: '#d9cfe8', bow: '#ff5fa8', eye: '#6a4a3a', blush: '255,130,175', glow: '255,190,230', rim: 'rgba(210,195,235,0.7)' })
    .parts({ bow: 'topknot' })
    .defaultLook(lookOf('pink')),
  dog('lula')
    .name({ es: 'Lula', en: 'Lula' })
    .description({ es: 'Parecida a una maltés, de pelo negro', en: 'Maltese-like, with black hair' })
    .palette({ fur: '#2c2933', hi: '#5b6288', shade: '#16141b', ear: '#1d1b24', earShade: '#0f0e13', bow: '#b45ae8', eye: '#5a4a86', blush: '255,130,190', glow: '190,150,255', rim: 'rgba(120,130,190,0.6)' })
    .parts({ bow: 'topknot' })
    .defaultLook(lookOf('violet')),
  dog('milo')
    .name({ es: 'Milo', en: 'Milo' })
    .description({ es: 'Perrito rubio y grandote, el doble de grande', en: 'Big blond pup, twice the size' })
    .palette({ fur: '#f5c35a', hi: '#ffe7a3', shade: '#d28f2c', ear: '#e8ab45', earShade: '#b97a1f', bow: '#4aa8ff', eye: '#5a3a1e', blush: '255,150,110', glow: '255,215,120', rim: 'rgba(214,160,70,0.7)' })
    .parts({ bow: 'tie' })
    .scale(2)
    .defaultLook(lookOf('sky')),
  creature('rufo', 'hedgehog', 'Rufo', 'erizo panadero', 'hedgehog baker'),
  creature('tina', 'turtle', 'Tina', 'tortuga cartera', 'mail turtle'),
  creature('lumi', 'firefly', 'Lumi', 'luciérnaga', 'firefly'),
  creature('coco', 'rabbit', 'Coco', 'conejo jardinero', 'gardener rabbit'),
  creature('olmo', 'owl', 'Olmo', 'búho bibliotecario', 'owl librarian'),
];

for (const definition of DEFINITIONS) characters.register(definition.build());
