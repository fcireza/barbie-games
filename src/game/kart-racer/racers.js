// Racer factory: the playable characters (the shared pets Barbie, Lula, Milo, Michi and Chapó) and create(), which pairs one
// with a vehicle taken from the vehicle factory. Mirrors the shape of src/game/characters/factory.js
// without touching that shared registry (its pickers and renderers are canvas 2D).
import { vehicles as defaultVehicles } from './vehicles.js';
import { characters } from '../characters/index.js';

const FIELDS = ['id', 'characterId', 'name', 'palette', 'defaultVehicle'];

export function racerBuilder(id) {
  const spec = { id };
  const api = {
    characterId(characterId) { spec.characterId = characterId; return api; },
    name(name) { spec.name = name; return api; },
    palette(palette) { spec.palette = palette; return api; },
    defaultVehicle(vehicleId) { spec.defaultVehicle = vehicleId; return api; },
    guest() { spec.guest = true; return api; }, // drives as a rival only
    build() {
      if (!spec.name?.es || !spec.name?.en) throw new Error(`racer "${id}": name needs es and en`);
      if (!spec.characterId) throw new Error(`racer "${id}": characterId is required`);
      if (!spec.palette) throw new Error(`racer "${id}": palette is required`);
      if (!spec.defaultVehicle) throw new Error(`racer "${id}": defaultVehicle is required`);
      return Object.freeze({ id, characterId: spec.characterId, name: Object.freeze({ ...spec.name }), palette: Object.freeze({ ...spec.palette }), defaultVehicle: spec.defaultVehicle, guest: spec.guest === true });
    },
  };
  return api;
}

export function createRacerFactory({ vehicles = defaultVehicles } = {}) {
  const byId = new Map();
  const get = (id) => {
    const r = byId.get(id);
    if (!r) throw new Error(`unknown racer "${id}"`);
    return r;
  };
  return {
    register(racer) {
      if (!racer || !Object.isFrozen(racer) || !FIELDS.every((f) => Object.hasOwn(racer, f))) {
        throw new Error('register needs a racer made by racerBuilder().build()');
      }
      if (byId.has(racer.id)) throw new Error(`duplicate racer "${racer.id}"`);
      byId.set(racer.id, racer);
      return racer;
    },
    get,
    list: () => [...byId.values()].filter((r) => !r.guest), // who can be chosen
    guests: () => [...byId.values()].filter((r) => r.guest),
    create(id, vehicleId) {
      const racer = get(id);
      return { id: racer.id, characterId: racer.characterId, name: racer.name, palette: racer.palette, vehicle: vehicles.create(vehicleId ?? racer.defaultVehicle) };
    },
  };
}

export const racers = createRacerFactory();

// A kart colour scheme from a character's CSS-hex palette: the bow colours the kart, the highlight is the trim.
const rgb = (css) => parseInt(css.slice(1), 16);
const DEFAULT_VEHICLES = { barbie: 'kart', lula: 'float', milo: 'bike', michi: 'unicorn', chapo: 'rocket' };
for (const { id, name, palette } of characters.list({ role: 'player' })) {
  racers.register(racerBuilder(id).characterId(id).name(name)
    .palette({ main: rgb(palette.bow), accent: rgb(palette.hi), hair: rgb(palette.ear), skin: rgb(palette.fur) })
    .defaultVehicle(DEFAULT_VEHICLES[id]).build());
}

// Coco the rabbit of Paw Valley completes the grid, so no pet races against its own twin.
export const GUEST_LOOK = { bow: 'mint', wings: 'gold', collar: 'none', accessory: 'none' };
racers.register(racerBuilder('coco').characterId('coco').name(characters.get('coco').name)
  .palette({ main: 0x2fae78, accent: 0xfff2dc, hair: 0xb98a5e, skin: 0xe6cba6 }).defaultVehicle('buggy').guest().build());
