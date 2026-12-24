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
    .palette({ fur: '#fffaf3', hi: '#ffffff', shade: '#e3d9e6', ear: '#fffaf3', earShade: '#efe0cc', earInner: '#eba9a4', paw: '#f7ecdd', nose: '#4a2f2e', bow: '#ff5fa8', eye: '#6a4a3a', blush: '255,130,175', glow: '255,190,230', rim: 'rgba(210,195,235,0.7)' })
    .parts({ bow: 'topknot', ears: 'windy', tail: 'tuft', face: 'stained', collar: '#f0609c', wink: true })
    .defaultLook(lookOf('pink')),
  dog('lula')
    .name({ es: 'Lula', en: 'Lula' })
    .description({ es: 'Casi maltés, de pelo negro', en: 'Maltese-like, with black hair' })
    .palette({ fur: '#2c2a30', hi: '#4d4b58', shade: '#17161a', ear: '#38363f', earShade: '#1b1a1f', paw: '#35323a', muzzle: '#6b4a3a', beard: '#a9a3a1', chest: '#45424b', bow: '#b45ae8', eye: '#5a4a86', blush: '255,130,190', glow: '190,150,255', rim: 'rgba(120,130,190,0.6)' })
    .parts({ bow: 'topknot', ears: 'folded', tail: 'curl', face: 'bearded' })
    .defaultLook(lookOf('violet')),
  dog('milo')
    .name({ es: 'Milo', en: 'Milo' })
    .description({ es: 'Rubio, el doble de grande', en: 'Big blond pup, twice the size' })
    .palette({ fur: '#e9c68a', hi: '#f8e2b4', shade: '#c79a58', ear: '#d29a52', earShade: '#e2b878', paw: '#f0dcb6', face: '#f6e6c6', faceHi: '#fff6e2', faceShade: '#dcc092', bow: '#4aa8ff', eye: '#5a3a1e', blush: '255,150,110', glow: '255,215,120', rim: 'rgba(214,160,70,0.7)' })
    .parts({ bow: 'tie', ears: 'long', tail: 'plume', face: 'clipped' })
    .scale(2)
    .defaultLook(lookOf('sky')),
  characterBuilder('michi').role('player').species('cat')
    .name({ es: 'Michi', en: 'Michi' })
    .description({ es: 'Gatita atigrada, de pelo largo', en: 'Long-haired tabby cat' })
    .palette({ fur: '#b0936c', hi: '#dcc49c', shade: '#7f6646', ear: '#a08258', earShade: '#6b5338', earInner: '#e3bfae', paw: '#c9b08a', chest: '#dfcdae', face: '#e2d2b6', faceHi: '#f6ecda', stripe: '#3b2e22', nose: '#b5675a', bow: '#ffc83a', eye: '#c2b04a', blush: '255,140,120', glow: '255,225,170', rim: 'rgba(80,60,38,0.55)' })
    .parts({ bow: 'tie', ears: 'pointed', tail: 'long', face: 'tabby' })
    .defaultLook(lookOf('gold')),
  dog('chapo')
    .name({ es: 'Chapó', en: 'Chapó' })
    .description({ es: 'Pastor alemán, grandote', en: 'Big German Shepherd' })
    .palette({ fur: '#c07a3c', hi: '#e2a765', shade: '#8a5122', ear: '#3a302c', earShade: '#231d1b', earInner: '#6d564b', paw: '#d3a26c', saddle: '#38302d', saddleHi: '#5d514b', saddleShade: '#1e1918', lid: '#2c2523', lidLine: '#c08a6a', bow: '#ff6a4a', eye: '#8a5426', blush: '255,140,110', glow: '255,205,140', rim: 'rgba(80,46,22,0.55)' })
    .parts({ bow: 'tie', ears: 'pointed', tail: 'plume', face: 'masked' })
    .scale(2)
    .defaultLook(lookOf('mint')),
  creature('rufo', 'hedgehog', 'Rufo', 'erizo panadero', 'hedgehog baker'),
  creature('tina', 'turtle', 'Tina', 'tortuga cartera', 'mail turtle'),
  creature('lumi', 'firefly', 'Lumi', 'luciérnaga', 'firefly'),
  creature('coco', 'rabbit', 'Coco', 'conejo jardinero', 'gardener rabbit'),
  creature('olmo', 'owl', 'Olmo', 'búho bibliotecario', 'owl librarian'),
];

for (const definition of DEFINITIONS) characters.register(definition.build());
