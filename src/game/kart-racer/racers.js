// Racer factory: the playable characters (exactly two: Barbie and Ken) and create(), which pairs one
// with a vehicle taken from the vehicle factory. Mirrors the shape of src/game/characters/factory.js
// without touching that shared registry (its pickers and renderers are canvas 2D).
import { vehicles as defaultVehicles } from './vehicles.js';

const FIELDS = ['id', 'name', 'palette', 'defaultVehicle'];

export function racerBuilder(id) {
  const spec = { id };
  const api = {
    name(name) { spec.name = name; return api; },
    palette(palette) { spec.palette = palette; return api; },
    defaultVehicle(vehicleId) { spec.defaultVehicle = vehicleId; return api; },
    build() {
      if (!spec.name?.es || !spec.name?.en) throw new Error(`racer "${id}": name needs es and en`);
      if (!spec.palette) throw new Error(`racer "${id}": palette is required`);
      if (!spec.defaultVehicle) throw new Error(`racer "${id}": defaultVehicle is required`);
      return Object.freeze({ id, name: Object.freeze({ ...spec.name }), palette: Object.freeze({ ...spec.palette }), defaultVehicle: spec.defaultVehicle });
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
    list: () => [...byId.values()],
    create(id, vehicleId) {
      const racer = get(id);
      return { id: racer.id, name: racer.name, palette: racer.palette, vehicle: vehicles.create(vehicleId ?? racer.defaultVehicle) };
    },
  };
}

export const racers = createRacerFactory();

racers.register(racerBuilder('barbie').name({ es: 'Barbie', en: 'Barbie' }).palette({ main: 0xff4fa3, accent: 0xffffff, hair: 0xffd75e, skin: 0xffd9bf }).defaultVehicle('kart').build());
racers.register(racerBuilder('ken').name({ es: 'Ken', en: 'Ken' }).palette({ main: 0x2f8cff, accent: 0xffffff, hair: 0xe0b341, skin: 0xf4cfae }).defaultVehicle('bike').build());
