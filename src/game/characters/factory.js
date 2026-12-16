// Character factory (S3): registry of built characters plus a renderer registry per species.
// Games depend on this API, not on the species drawing code.

// A field path such as 'palette.fur' counts as present when it resolves to a non-empty value.
const present = (character, path) => {
  const value = path.split('.').reduce((o, key) => o?.[key], character);
  return value !== undefined && value !== null && value !== '';
};

const FIELDS = ['id', 'role', 'species', 'name', 'description', 'palette', 'parts', 'scale', 'defaultLook'];

export function createCharacterFactory() {
  const byId = new Map();
  const renderers = new Map();
  // A bad definition must fail when it is registered, never when it is drawn.
  const check = (character, renderer) => {
    for (const path of renderer.requires) {
      if (!present(character, path)) throw new Error(`character "${character.id}": ${path} is required by the ${renderer.species} renderer`);
    }
  };
  const get = (id) => {
    const c = byId.get(id);
    if (!c) throw new Error(`unknown character "${id}"`);
    return c;
  };
  const render = (ctx, id, x, y, r, scaled, time, look) => {
    const c = get(id);
    const renderer = renderers.get(c.species);
    if (!renderer) throw new Error(`no renderer for species "${c.species}"`);
    renderer.fn(ctx, c, x, y, scaled ? r * c.scale : r, time, look);
  };
  return {
    register(character) {
      if (!character || typeof character !== 'object' || !Object.isFrozen(character) || !FIELDS.every((f) => Object.hasOwn(character, f))) {
        throw new Error('register needs a character made by characterBuilder().build()');
      }
      if (byId.has(character.id)) throw new Error(`duplicate character "${character.id}"`);
      const renderer = renderers.get(character.species);
      if (renderer) check(character, renderer);
      byId.set(character.id, character);
      return character;
    },
    get,
    list({ role } = {}) {
      const all = [...byId.values()];
      return role ? all.filter((c) => c.role === role) : all;
    },
    // `requires` lists the dotted character fields (e.g. 'palette.fur') the renderer reads.
    registerRenderer(species, fn, { requires = [] } = {}) {
      const renderer = { species, fn, requires };
      for (const character of byId.values()) if (character.species === species) check(character, renderer);
      renderers.set(species, renderer);
    },
    // draw: `r` is the base radius, the character's scale is applied (characters shown together).
    draw(ctx, id, x, y, r, time, look) {
      render(ctx, id, x, y, r, true, time, look);
    },
    // drawFitted: `r` is the drawn radius whatever the scale (a single character fitted to its frame).
    drawFitted(ctx, id, x, y, r, time, look) {
      render(ctx, id, x, y, r, false, time, look);
    },
  };
}
