# Character Factory + Builder, catalog Factory + Facade, and Milo

SOLID refactor: characters (dogs and Paw Valley creatures) are built with a Builder and created by a Factory; the site
catalog and the original-games menu sit behind a Factory and a Facade. Milo, a new big blond dog, proves that adding a
character needs one definition. Branch `feat/character-factory` (stacked on `feat/original-minigames`); commits stay
local until the user asks to push. Read until `## Log`.

## Specs

- **S1 Request.** Verbatim: "Aplica un Factory con build para fregar personajes con solid / Y para el menú/catálogo un
  Factory con facade". Answers, verbatim: «solid» → "Principios SOLID"; characters → "Perritas y criaturas del Valle";
  menu/catalog → "Ambos"; new character → "Si un perrito llamado Milo, rubio, el doble de tamaño que las otras dos";
  size → "Es el tamaño del perro, tanto visual como en el juego". Plain JavaScript, no new dependencies. Everything stays
  original (no Mattel/Fairytopia content). Behaviour not named here must not change.
- **S2 Character Builder** (`src/game/characters/builder.js`). `characterBuilder(id)` returns a fluent builder with
  `role('player' | 'creature')`, `species(name)`, `name({ es, en })`, `description({ es, en })`, `palette(object)`,
  `parts(object)` (e.g. `{ bow: 'topknot' | 'tie' }`), `scale(number)` (default 1), `defaultLook(partialLook)` and
  `build()`. `build()` throws an `Error` whose message names the character and the field (for example
  `character "milo": name.en is required`) when the id does not match `/^[a-z][a-z0-9-]*$/`, the role is not one of the
  two, the species is empty, `name.es`/`name.en` is empty, or the scale is not a finite number above 0. It returns a
  deep-frozen plain object `{ id, role, species, name, description, palette, parts, scale, defaultLook }`.
- **S3 Character Factory** (`src/game/characters/factory.js`). `createCharacterFactory()` returns
  `{ register, get, list, registerRenderer, draw }`:
  - `register(character)` accepts only built characters (frozen, with the S2 fields) and rejects a duplicate id, both
    with an `Error`; `get(id)` returns it or throws `unknown character "<id>"`; `list({ role })` returns characters in
    registration order, filtered by role when given.
  - `registerRenderer(species, fn)`; `draw(ctx, id, x, y, r, time, look)` calls the species renderer with
    `(ctx, character, x, y, r * character.scale, time, look)` and throws for a species with no renderer.
  - Games depend on this API, not on species drawing code (dependency inversion); a new character or species is added
    by registering it, without editing the factory or the games (open/closed).
- **S4 Default characters** (`src/game/characters/index.js` exports `characters`, the factory with every definition and
  renderer registered).
  - Players, in this order: `barbie` (white fluffy Maltese, pink top-knot bow, scale 1, name "Barbie", description
    "Maltés blanca y esponjosa" / "White, fluffy Maltese"); `lula` (black-haired Maltese-like, violet top-knot bow,
    scale 1, "Lula", "Parecida a una maltés, de pelo negro" / "Maltese-like, with black hair"); `milo` (new: a male
    fluffy blond pup with golden fur, a bow tie at the neck instead of a top-knot bow, default bow `sky`, scale 2,
    "Milo", "Perrito rubio y grandote, el doble de grande" / "Big blond pup, twice the size").
  - Creatures, scale 1, names and roles moved unchanged from `src/game/paw-valley/strings.js`: `rufo` (hedgehog baker),
    `tina` (mail turtle), `lumi` (firefly), `coco` (gardener rabbit), `olmo` (owl librarian).
  - Renderers: `dog` (from `src/game/dog.js`, reading palette and parts from the character) and one per creature species
    (moved from `drawCreature` in `src/game/paw-valley/main.js`, one function per species, no id `if/else` chain).
  - Barbie and Lula draw exactly as before (recorded canvas calls identical for several radii and times, with and
    without a look).
- **S5 Looks** (`src/game/look.js`). `DOGS` is derived from the factory's players (`['barbie', 'lula', 'milo']`);
  `defaultLook(kind)` returns that character's `defaultLook` (unknown kind → Barbie's); new `loadLooks(storage)` returns
  `{ [id]: loadLook(storage, id) }` for every player. Storage keys and validation are unchanged.
- **S6 Size** ("tanto visual como en el juego").
  - Visual: where characters appear together (pick screens, results screens) each is drawn at base radius × scale, so
    Milo is twice Barbie and Lula; single-character frames (memory card portraits, wardrobe preview) fit the character
    to its frame.
  - Pick screens are data-driven: one card per player from `characters.list({ role: 'player' })`, laid out by
    `pickLayout(players, area)` (`src/game/characters/pick.js`), which picks a base radius so the largest character
    fits; ←/→ and taps move across N cards. Adding a player needs no game change.
  - Hitboxes scale with `character.scale`:
    - Rainbow Paws: dog radius `DOG_RADIUS × scale` and edge margin `DOG_EDGE_MARGIN × scale`; drawn size and offset
      scale too.
    - Cloud Glide: dog radius `DOG_R × scale` (hitbox 0.8 of it); gap height `GAP + 2 × DOG_R × HITBOX × (scale − 1)`,
      so Milo has the same clearance as the small dogs; the top/bottom limits use the scaled radius.
    - Paw Valley: dog radius `DOG_RADIUS × scale`; collision samples the box edges at least every `TILE / 2`, so a thin
      obstacle between corners still blocks; talk and pickup ranges grow by the extra radius; every creature, item,
      lantern and seed stays reachable at scale 1 and 2 (widen the map where the big dog cannot pass, such as the book
      pocket around tiles (12–13, 2)).
    - Color Workshop, Rainbow Beat, Crystal Memory and Paw Wardrobe have no hitbox: the visual rule only.
- **S7 Catalog Factory + Facade** (`src/catalog/`).
  - `entries.js`: `createEntryFactory()` with `register(kind, create)` and `create(kind, data)`; kinds `catalog-game`
    (a playable item of `data/games.json`) and `original-game` (Rainbow Paws at `play/`, each registry slug at
    `play/<slug>/`). Each entry exposes `card(t)` (its home-list HTML) and `pages(t, prefix)` (`[{ path, html }]`).
  - `shell.js` (page shell, CSP, `escapeHtml`), `strings.js` (site strings in es/en, including Rainbow Paws' page and
    game strings), `facade.js`: `createCatalog(games)` returning `{ files(), home(lang) }`, hiding the entry factory,
    the registry, the strings, the featured selection and the shell.
  - `src/site.js` keeps exporting `renderSite(catalog)` and `escapeHtml` (used by `scripts/build.js` and tests) as thin
    delegates to the facade.
  - For the same `data/games.json`, `renderSite` produces byte-identical files (all 314) to the previous commit, checked
    by comparing a full build against a build of the parent commit.
- **S8 Names and docs.** Games read character names and descriptions from the definitions (`document.documentElement.lang`
  picks es/en) instead of per-dog string keys. Texts that list the dogs say "Barbie, Lula y Milo" / "Barbie, Lula and
  Milo". README gains an "Architecture" section: how to add a character (one definition) and an entry kind.
- **S9 Verification.** Test-first per rule through public APIs; the full suite and build pass; Chrome screenshots of
  every pick screen with three dogs, Milo playing Rainbow Paws, Cloud Glide (wider gap) and Paw Valley (bridge and book
  pocket); an independent verify.

## Tasks

- T1 [S1-S5] Character builder, factory, definitions, renderers (Milo art), looks — worker A, parallel with T2. Commit: c19a002.
- T2 [S1, S7] Catalog entry factory, shell, strings and facade; byte-identical site — worker B, parallel with T1. Commit: ec95e26.
- T1b [S2-S4] Builder/factory validate the fields each renderer needs at registration (named errors), renderers registered by species explicitly, no duplicated layout constant in tests — worker (with T2b). Commit: bdf2e81.
- T2b [S7] Facade open to new entry kinds, no index coupling, no empty-slug sentinel; output still byte-identical — worker. Commit: 1b45fa3.
- T3 [S4-S6, S8] Rainbow Paws and Cloud Glide adopt the factory, scaled hitboxes — worker C (after T1, T2). Commit: 9b8db17.
- T4 [S4-S6, S8] Paw Valley adopts the factory (creatures, big-dog collision, map) — worker D (after T1). Commit: bc52719.
- T5 [S4-S6, S8] Color Workshop, Rainbow Beat, Crystal Memory, Paw Wardrobe adopt the factory — worker E (after T1). Commit: 2f6de2b.
- T5b [S3, S6, S8] `pickLayout` cards expose `base` and the factory gets `drawFitted` so no caller divides by scale; neutral pick titles — worker (with T6). Commit: 53056f0.
- T6 [S8] README architecture section — worker (with T5b). Commit: b459e21.
- T7 [S1-S9] Integration: full tests and build, screenshots, independent verify, native reviews. Commit: fba4c26 (pick-card fix after verify).

## Log

- L1 (user): "Aplica un Factory con build para fregar personajes con solid / Y para el menú/catálogo un Factory con
  facade". "fregar" read as "agregar" (add characters).
- L2 (user answers): "Principios SOLID"; "Perritas y criaturas del Valle"; "Ambos"; "Si un perrito llamado Milo,
  rubio, el doble de tamaño que las otras dos".
- L3 (user): "Es el tamaño del perro, tanto visual como en el juego" (asked whether 2x was visual only or also the
  hitbox).
- L4 (decisions): Builder + Factory with species renderers (strategy) so a new character is one definition; pick
  screens become data-driven; single-character frames fit their frame; Milo wears a bow tie; Cloud Glide's gap and
  Paw Valley's ranges grow with the scale so Milo stays playable; `renderSite` keeps its signature and output.
  Branch `feat/character-factory` from 0573733.
- L5 (evidence): T2 in ec95e26 — RED module not found; 21/21 site+catalog tests; `diff -r` of the full build against a build of 5a28dba: identical outside dist/game/ (316 files each). Native review approved with three readability advisories: the factory comment and the custom-kind test claim the facade is open to new kinds but `createCatalog` hardcodes its groups; the featured filter couples entry and data arrays by index; Rainbow Paws uses an empty-slug sentinel with branches. Follow-up T2b fixes them.
- L6 (evidence): T1 in c19a002 — RED module not found / missing `loadLooks`; 54/54 focused, full suite 183/183, build copies src/game/characters/. Barbie and Lula drawings identical to before (180 recorded-call comparisons, 0 differences). `drawDog` keeps its signature; only `characters.draw` applies the scale. `definitions.js` breaks an import cycle. Known intermediate state until T3-T5: pick screens still show two dogs and Crystal Memory's pick screen throws with three players.
- L7 (review): T1 (c19a002) native review approved with three advisories: creature species silently equals the id and the comment names the wrong file for renderers; a test repeats pick.js's 2.4 fit constant; build()/register() do not check the palette/parts a dog renderer needs, so a bad definition fails only at draw time. Follow-up T1b.
- L8 (evidence): T1b bdf2e81 and T2b 1b45fa3 — renderer field requirements checked at registration in either order (named errors), creature species explicit, FIT exported; the facade composes entries from `{ kind, data }` sources with entry groups, Rainbow Paws is its own `rainbow-paws` kind (a third kind beyond S7's two), featured selection from each entry's own data; all 314 HTML pages identical to 27094b8 (only dist/game/characters/*.js copies differ). Recorded-call comparison vs c19a002: 0 differences.
- L9 (evidence): T3 9b8db17 (Rainbow Paws + Cloud Glide; Milo radius and margin ×2, Cloud Glide gap GAP + 2·DOG_R·0.8·(scale−1)); T4 bc52719 (Paw Valley: grid-sampled collision every ≤ TILE/2, ranges + extra radius, three trees removed at (12,3), (19,3), (19,9) so Milo reaches the book, a seed and the east side; reachability flood at r 9 and 18); T5 2f6de2b (four games; Crystal Memory has 13 faces with Milo's portrait). Full suite 208/208, build 314 pages. Every worker observed RED first and looked at Chrome screenshots. Design smell found by three workers: `pickLayout` returns the scaled radius and `characters.draw` scales again, so every caller divides by the scale (one first drew Milo 4x); some Spanish pick titles still say "perrita". Follow-up T5b.
- L10 (evidence): T5b 53056f0 — RED 2 failing (drawFitted, base × scale); GREEN 209/209, build 314 pages; no main.js divides by a scale (grep); before/after Chrome screenshots of five pick screens, the Crystal Memory header and the wardrobe match except the intended strings (card portraits not seen face-up). Spanish pick titles neutral ("Elegí con quién jugar", "cambiar de personaje", wardrobe group "Personaje"); English kept ("pup" fits Milo). T6 b459e21: README Architecture section.
- L11 (verify): T7 independent verify passed S1-S5 and S7-S9; S6 logic passes (Milo radius 60/margin 128, Cloud Glide gap 205.2 vs 170, Paw Valley everything reachable at scale 1 and 2) with cosmetic issues: Milo's paws overlap his name on the pick cards of Color Workshop, Rainbow Beat and Paw Valley and his wing tips touch the card border in Color Workshop and Rainbow Beat. Open/closed proven: a fourth dog from one definition showed on pick screens with no game edit (only tests pinning three players failed, as expected), and a new catalog kind rendered through createCatalog without editing facade.js. Advisory: Paw Valley's pick title hardcodes the three names. Site diff vs 0573733: 16 HTML files, only the intended S8 strings. Follow-up T7b fixes the card overlaps and the title.
- L12 (evidence): T7b fba4c26 — pick cards of Color Workshop, Rainbow Beat and Paw Valley get a text band below the dog like Rainbow Paws and Cloud Glide; Paw Valley title "Elegí con quién jugar" / "Choose who to play". 209/209, build 314 pages; parent screenshot of the built Rainbow Beat page shows Milo twice the size, paws above his name. Native reviews: T1 and T2 approved (item 3); 1b45fa3..HEAD assessed medium, not due. Feature closed; nothing pushed.
