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

## Tasks

- T1 (S6, S5) scaffold repo, README, catalog schema — inline — commit: pending
- T2 (S1, S2) Wikipedia list collector + tests — inline — commit: pending
- T3 (S2, S4) Internet Archive collector + tests — inline — commit: pending
- T4 (S1, S2) Wikidata collector + merge into data/games.json + tests — inline — commit: pending
- T5 (S3, S4, S5) static site generator + tests — inline — commit: pending
- T6 (S3) GitHub Pages workflow (publishing stays the user's decision) — inline — commit: pending

## Log

- L1 (user, original request): "tengo una loca idea para antes del 24 de diciembre. la idea? un repositorii que levante todos los juegos e Barbie habidoa y por haber. explorar hasta lo mas profundo de la web y en listar los juegos de Barbie para luego generar un sitio y poder jugar a los mismo en la web"
- L2 (user answers): "¿Qué significa 'poder jugar' en el sitio? — hay un juego se ferytopoa de pc se pjede emular en navegador"; "¿Dónde creo el proyecto? — Nuevo repo en ~/dev/barbie-games".
- L3 (decision): no hosting of copyrighted game files; play via Internet Archive embeds and external links.
- L4 (evidence, 2026-12-15): archive.org advancedsearch `title:barbie AND mediatype:software` returns 516 items, 162 with an `emulator` (125 ruffle-swf, plus gba, genesis, psx, gbcolor, dosbox, gamegear...). The Fairytopia PC game (`dvd-barbie-fairytopia-game`) is a DVD ISO with no emulator; the Flash game `fairytopia_mermadia` is playable (ruffle-swf).
