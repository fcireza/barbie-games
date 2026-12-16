// Fluent builder for characters (S2): build() validates and returns a deep-frozen plain object.

const ID = /^[a-z][a-z0-9-]*$/;
const ROLES = ['player', 'creature'];

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

const copy = (value) => structuredClone(value);

export function characterBuilder(id) {
  const data = { role: undefined, species: '', name: {}, description: {}, palette: {}, parts: {}, scale: 1, defaultLook: {} };
  const fail = (field, rule) => {
    throw new Error(`character "${id}": ${field} ${rule}`);
  };
  const builder = {
    role(v) { data.role = v; return builder; },
    species(v) { data.species = v; return builder; },
    name(v) { data.name = copy(v); return builder; },
    description(v) { data.description = copy(v); return builder; },
    palette(v) { data.palette = copy(v); return builder; },
    parts(v) { data.parts = copy(v); return builder; },
    scale(v) { data.scale = v; return builder; },
    defaultLook(v) { data.defaultLook = copy(v); return builder; },
    build() {
      if (typeof id !== 'string' || !ID.test(id)) fail('id', 'is invalid');
      if (!ROLES.includes(data.role)) fail('role', 'must be "player" or "creature"');
      if (typeof data.species !== 'string' || !data.species) fail('species', 'is required');
      for (const lang of ['es', 'en']) {
        if (typeof data.name?.[lang] !== 'string' || !data.name[lang]) fail(`name.${lang}`, 'is required');
      }
      if (typeof data.scale !== 'number' || !Number.isFinite(data.scale) || data.scale <= 0) fail('scale', 'must be a finite number above 0');
      return deepFreeze({ id, role: data.role, species: data.species, name: copy(data.name), description: copy(data.description), palette: copy(data.palette), parts: copy(data.parts), scale: data.scale, defaultLook: copy(data.defaultLook) });
    },
  };
  return builder;
}
