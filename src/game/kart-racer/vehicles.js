// Vehicle factory: a registry of vehicle types built with vehicleBuilder(), and create() that hands out
// a fresh instance per racer. The race rules read `stats`; the renderer reads `model`.
// Stats (arbitrary units): topSpeed (u/s), accel (u/s^2), grip (0-10, turn rate when fast), weight (bump push).

const FIELDS = ['id', 'name', 'stats', 'model'];
const STATS = ['topSpeed', 'accel', 'grip', 'weight'];

export function vehicleBuilder(id) {
  const spec = { id };
  const api = {
    name(name) { spec.name = name; return api; },
    stats(stats) { spec.stats = stats; return api; },
    model(model) { spec.model = model; return api; },
    build() {
      if (!spec.name?.es || !spec.name?.en) throw new Error(`vehicle "${id}": name needs es and en`);
      if (!spec.stats) throw new Error(`vehicle "${id}": stats are required`);
      for (const key of STATS) {
        if (!(spec.stats[key] > 0)) throw new Error(`vehicle "${id}": stats.${key} must be a positive number`);
      }
      if (!spec.model) throw new Error(`vehicle "${id}": model is required`);
      return Object.freeze({ id, name: Object.freeze({ ...spec.name }), stats: Object.freeze({ ...spec.stats }), model: Object.freeze({ ...spec.model }) });
    },
  };
  return api;
}

export function createVehicleFactory() {
  const byId = new Map();
  const get = (id) => {
    const v = byId.get(id);
    if (!v) throw new Error(`unknown vehicle "${id}"`);
    return v;
  };
  return {
    register(vehicle) {
      if (!vehicle || !Object.isFrozen(vehicle) || !FIELDS.every((f) => Object.hasOwn(vehicle, f))) {
        throw new Error('register needs a vehicle made by vehicleBuilder().build()');
      }
      if (byId.has(vehicle.id)) throw new Error(`duplicate vehicle "${vehicle.id}"`);
      byId.set(vehicle.id, vehicle);
      return vehicle;
    },
    get,
    list: () => [...byId.values()],
    // A fresh, mutable instance: its stats can be changed (a boost, a slowdown) without touching the type.
    create(id) {
      const v = get(id);
      return { type: v.id, name: v.name, stats: { ...v.stats }, model: { ...v.model } };
    },
  };
}

export const vehicles = createVehicleFactory();

// kart: balanced. bike: fast and twitchy, light. float: slow to top speed but grips and shoves rivals.
vehicles.register(vehicleBuilder('kart').name({ es: 'Kart', en: 'Kart' }).stats({ topSpeed: 34, accel: 22, grip: 6, weight: 5 }).model({ body: 0xff4fa3, shape: 'kart' }).build());
vehicles.register(vehicleBuilder('bike').name({ es: 'Moto', en: 'Bike' }).stats({ topSpeed: 40, accel: 18, grip: 4, weight: 3 }).model({ body: 0x35c2ff, shape: 'bike' }).build());
vehicles.register(vehicleBuilder('float').name({ es: 'Carroza', en: 'Float' }).stats({ topSpeed: 30, accel: 26, grip: 8, weight: 8 }).model({ body: 0xffc233, shape: 'float' }).build());
