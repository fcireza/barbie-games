# Barbie Games catalog and play site

Catalog every Barbie video game we can find from public sources and generate a static
site where each game can be played in the browser when a legal embed exists.
Deadline: before 2026-12-24. Game files are never hosted in this repository.

## Specs

- S1: "un repositorii que levante todos los juegos e Barbie habidoa y por haber" — a repository whose collectors gather Barbie games from every era and platform into one catalog file.
- S2: "explorar hasta lo mas profundo de la web y en listar los juegos de Barbie" — several public sources (Wikipedia "List of Barbie video games", Internet Archive search API, Wikidata), via APIs and respecting robots.txt; each game records the source URLs it came from.
- S3: "para luego generar un sitio y poder jugar a los mismo en la web" — a static site generated from the catalog, with search and platform/decade filters, and a page per game.
- S4: "hay un juego se ferytopoa de pc se pjede emular en navegador" — when Internet Archive has an in-browser emulator for an item (its `emulator` metadata), the game page embeds `https://archive.org/embed/<identifier>`; items without an emulator are linked as "archived, not playable in browser". Fairytopia titles appear with whatever is actually available.
- S5: No ROM, ISO, SWF or other game file is committed or served by the site; play happens only through third-party embeds or links.
- S6: Location: "Nuevo repo en ~/dev/barbie-games".
- S7: "agrega como estelar en los juegos Barbie: Fairytopia un juegl del 2007 de pc pero quiero llevarlo a web" — the home page features Barbie: Fairytopia first, listing every Fairytopia title in the catalog with the playable ones first. Porting the PC game itself to the web is not possible without hosting Mattel's game files (S5); see L6.

## Tasks

- T1 (S6, S5) scaffold repo, README, catalog schema — inline — commit: 8a37b2d (done)
- T2 (S1, S2) Wikipedia list collector + tests — inline — commit: a685220 (done)
- T3 (S2, S4) Internet Archive collector + tests — inline — commit: 5ab1bd0 (done)
- T4 (S1, S2) Wikidata collector + merge into data/games.json + tests — inline — commit: 4ee5b76 (done)
- T5 (S3, S4, S5) static site generator + tests — inline — commit: d3affa1 (done)
- T6 (S3) GitHub Pages workflow (publishing stays the user's decision) — inline — commit: 89ca6ec (done)
- T7 (S7) featured Fairytopia section on the home page + tests — inline — commit: d3affa1 (done)

## Log

- L1 (user, original request): "tengo una loca idea para antes del 24 de diciembre. la idea? un repositorii que levante todos los juegos e Barbie habidoa y por haber. explorar hasta lo mas profundo de la web y en listar los juegos de Barbie para luego generar un sitio y poder jugar a los mismo en la web"
- L2 (user answers): "¿Qué significa 'poder jugar' en el sitio? — hay un juego se ferytopoa de pc se pjede emular en navegador"; "¿Dónde creo el proyecto? — Nuevo repo en ~/dev/barbie-games".
- L3 (decision): no hosting of copyrighted game files; play via Internet Archive embeds and external links.
- L4 (evidence, 2026-12-15): archive.org advancedsearch `title:barbie AND mediatype:software` returns 516 items, 162 with an `emulator` (125 ruffle-swf, plus gba, genesis, psx, gbcolor, dosbox, gamegear...). The Fairytopia PC game (`dvd-barbie-fairytopia-game`) is a DVD ISO with no emulator; the Flash game `fairytopia_mermadia` is playable (ruffle-swf).
- L5 (user, while resting): "me voy a descansar solicota todos los permisos que necesites"; then "agrega como estelar en los juegos Barbie: Fairytopia un juegl del 2007 de pc pero quiero llevarlo a web".
- L6 (evidence): 2007 Fairytopia candidates are "Digital Arts & Crafts Studio: Barbie Fairytopia" (2007, PC accessory CD, Barbie fandom wiki) and "Barbie Fairytopia Magic of the Rainbow – Rainbow Adventure DVD Game" (2006/2007, DVD player; archive.org `dvd-barbie-fairytopia-game`, no emulator). A web port would need Mattel's assets or a recreation of the game, both out of bounds; asked the user which game they mean and offered an original fairy-themed game as an alternative.
- L7 (evidence): first `pnpm collect` failed: Wikidata SPARQL returned 500 after ~60 s (label scan over every video game timed out). Fix: find candidate QIDs with the Wikidata search API, then query only those QIDs.
- L8 (evidence, 2026-12-16): `pnpm collect` → wikipedia 65, wikidata 49, internet archive 525 items; catalog 421 games, 149 playable. 19/19 tests pass. Clean `git archive` checkout: `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm build` succeed. Headless Chrome screenshot of the home page shows the featured Fairytopia section above the filters.
