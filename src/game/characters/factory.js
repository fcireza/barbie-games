// Character factory (S3): registry of built characters plus a renderer registry per species.
// Games depend on this API, not on the species drawing code.

const FIELDS = ['id', 'role', 'species', 'name', 'description', 'palette', 'parts', 'scale', 'defaultLook'];

export function createCharacterFactory() {
  const byId = new Map();
  const renderers = new Map();
  const get = (id) => {
    const c = byId.get(id);
    if (!c) throw new Error(`unknown character "${id}"`);
    return c;
  };
  return {
    register(character) {
      if (!character || typeof character !== 'object' || !Object.isFrozen(character) || !FIELDS.every((f) => Object.hasOwn(character, f))) {
        throw new Error('register needs a character made by characterBuilder().build()');
      }
      if (byId.has(character.id)) throw new Error(`duplicate character "${character.id}"`);
      byId.set(character.id, character);
      return character;
    },
    get,
    list({ role } = {}) {
      const all = [...byId.values()];
      return role ? all.filter((c) => c.role === role) : all;
    },
    registerRenderer(species, fn) {
      renderers.set(species, fn);
    },
    draw(ctx, id, x, y, r, time, look) {
      const c = get(id);
      const render = renderers.get(c.species);
      if (!render) throw new Error(`no renderer for species "${c.species}"`);
      render(ctx, c, x, y, r * c.scale, time, look);
    },
  };
}
