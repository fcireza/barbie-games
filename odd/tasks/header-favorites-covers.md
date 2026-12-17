# Header search, local favorites, mini covers and screen-fitted games

A compact header with search and category on every page, favorites stored in the browser (no login), a mini cover on
every game card, and game players that fit the screen with a minimum visible size. Branch
`feat/header-favorites-covers` from 0272257. The user's uncommitted changes in the worktree (release notes, README,
design demos) stay untouched and out of these commits. Read until `## Log`.

## Specs

- **S1 Request.** Verbatim: "Necesito que me generes un breve header con el buscador y categoria, ademas una lista fav
  que viva local/cache/etc (sin login). A cada juego de barbie agregale una mini portada en el catalogo/search
  (reutiliza la card) y valida que al jugarlo el juego se ajuste a la resolucion de la pantalla, o en caso de ser menor
  colocarle una resolucion minima visible al juego". Answers, verbatim: category → "Tipo: Originales / Catálogo /
  Favoritos"; covers → "Miniatura del Internet Archive (enlazada)"; header → "En todas las páginas"; minimum →
  "640×360 y 640×480 (recomendado)". Spanish and English pages both get everything.
- **S2 Header** (every page, es and en). A compact `<header>` at the top: the site title linking to the home page, a
  search form (`role="search"`, labelled input `q`, a category select `cat` and a submit button) and the existing
  language switch. Categories, in order: Todos / All, Juegos originales / Original games, Catálogo del Internet Archive /
  Internet Archive catalog, Favoritos / Favorites (values `all`, `original`, `catalog`, `favorites`). On the home page
  the header filters the list as you type or change the category, together with the existing platform and decade
  filters, which stay on the home page below the header. On every other page submitting the form opens the home page
  with `?q=…&cat=…`, and the home page applies those parameters on load.
- **S3 One list, one card.** The home list holds every original game (Rainbow Paws first, then the six registry games)
  and every playable catalog game exactly once, each rendered by the same card (cover, title, meta line, favorite
  button), with `data-kind` (`original` / `catalog`) and a stable `data-id` (`original:<slug>`, Rainbow Paws
  `original:rainbow-paws`, catalog games their id). The featured section stays and reuses the same card; it shows only
  while no filter is active (empty search, category `all`, no platform, no decade). The count reads "{shown} de {total}
  juegos" / "{shown} of {total} games" over the list.
- **S4 Favorites** (no login). Every card and every game or play page has a favorite `<button>` (outside the card
  link) with `aria-pressed` and the label "Agregar a favoritos" / "Add to favorites" or "Quitar de favoritos" /
  "Remove from favorites". Favorites are stored in `localStorage` under `barbie-games-favorites` as a JSON array of ids.
  Reading validates: only an array of unique strings matching `/^[a-z0-9:-]{1,120}$/`, at most 1000; anything else is
  dropped, and invalid data never throws. If storage is unavailable or throws, favorites still toggle for the current
  page and a `role="status"` notice says "No se pueden guardar favoritos en este navegador" / "Favorites can't be
  saved in this browser". The Favorites category shows only favorite cards; with none it shows "Todavía no tenés
  favoritos: tocá el corazón de un juego." / "No favorites yet: tap a game's heart." The rules live in a pure module
  tested with `node:test`.
- **S5 Mini covers.** Catalog cards show `https://archive.org/services/img/<identifier>` of the game's first playable
  Internet Archive item (`alt=""`, `loading="lazy"`, fixed width/height so the grid does not jump). Original games show
  a cover made from their own start screen (a small image in `src/assets/covers/`, our own art). A cover that fails to
  load shows a soft placeholder, never a broken-image icon (handled by script: inline handlers are blocked by the
  CSP). The CSP becomes exactly `default-src 'self'; frame-src https://archive.org; img-src 'self' https://archive.org`
  on every page; nothing else changes in it.
- **S6 Games fit the screen.** Original games (16:9 canvas) and the Internet Archive player (4:3 iframe) use the
  largest box of their aspect ratio that fits the viewport below the header (no fixed 960 px cap), and never shrink
  below 640×360 (originals) or 640×480 (player); on a smaller viewport the game keeps that minimum and the page scrolls
  to show it. The canvas keeps its 960×540 internal resolution and pointer input keeps mapping correctly. Validated with
  real Chrome screenshots at 1920×1080, 1366×768, 1024×768, 768×1024 and 390×844 for one original game and one catalog
  game.

## Tasks

- T1 [S1-S5] Header, unified card with cover and favorite button, categories, favorites module, CSP — worker A. Commit: d6f35ed (+ 43674ec fix).
- T2 [S1, S6] Screen-fitted players with minimum sizes, validated at five viewports — worker B (after T1: same stylesheet and shell). Commit: 8fe3ae9.
- T2b [S2-S5] Review follow-ups: home-filter visibility rule as a pure tested function; cover paths from the page's own root; cover size defined once; clearer names and test comments; distinct original-game covers taken from gameplay — worker (after T2). Commit: 43069ed.
- T3 [S1-S6] Integration: full tests and build, screenshots, independent verify, README section, native review. Commit: 2027c4a (README), 8f6f061 (review fixes).

## Log

- L1 (user): the request quoted in S1, plus "bien guarda en engram para retomarlo mas adelante" about redrawing the
  dogs from photos (saved as Engram topic `pending/realistic-dogs-from-photos`).
- L2 (user answers): "Tipo: Originales / Catálogo / Favoritos"; "Miniatura del Internet Archive (enlazada)"; "En todas
  las páginas"; "640×360 y 640×480 (recomendado)".
- L3 (evidence): `https://archive.org/services/img/Barbie_1984_Epyx_cr_Indy` answers 200 `image/jpeg` with no redirect,
  so `img-src https://archive.org` is enough. 149 playable catalog games (10 with more than one playable item).
- L4 (decisions): the featured section stays only while no filter is active; original games get covers from their
  own start screens; T2 runs after T1 because both edit `src/assets/style.css` and the page shell.
- L5 (evidence): T1 d6f35ed — RED (favorites module missing; 11 new site tests failing); GREEN 233/233, build 314 pages; parent screenshot of the home at 1366 px: compact header, covers from archive.org load under the new CSP, hearts on every card, "156 de 156 juegos". Native review (escalated item 2, CSP) approved with advisories: favorites `read()` hides a failure flag; original-cover path hardcodes page depth; card cover size duplicated in CSS without a link; `missing()` name; untraceable test comment; client filtering in app.js untested; home pages loaded app.js twice. The last one was real (`dist/index.html` had a module and a classic app.js tag, the classic one throwing on `import`): fixed in 43674ec with a RED→GREEN test that every page loads app.js once, as a module. Parent observation: the seven original covers look alike (all are the three-dog pick screen).
- L6 (evidence): T2 8fe3ae9 — frame and player sized with `max(640px, min(100%, (100dvh - var(--game-top) - 1rem) × ratio))`, `--game-top` measured by app.js on load/resize; the game moved above the how-to text (play pages) and above the details (catalog pages) so it fits below the header. Measured (original / catalog): 1920×1080 → 1618×910 / 1213×910; 1366×768 → 1063×598 / 797×598; 1024×768 → 992×558 / 797×598; 768×1024 → 736×414 / 736×552; 390×844 → 640×360 / 640×480 with sideways scroll. 235/235, build 314 pages; parent screenshot of Paw Valley at 1366×768 fits below the header.
- L7 (evidence): T2b 43069ed — filters.js pure module (RED: module missing; normalize, isVisible, showFeatured, showFavoritesEmpty, readParams; "arcoiris" finds "Arcoíris"), favorites storage failure handled per call site, cover root from `homeRoot(t)`, cover size linked by a CSS-vs-COVER test, `markNoCover`, seven gameplay covers (22-35 KB PNG, 224×140); 243/243; parent home screenshot: the seven original covers are distinct. README section in 2027c4a, staged alone so the user's pending README edit stays uncommitted. Native review of d6f35ed..2027c4a (escalated item 2) approved with advisories, fixed in 8f6f061: stale comment in filters.js, `--game-top` fallback and room defined once in `:root`, new test for storage failing mid-toggle (244/244). Measured after the CSS change at 1366×768: game frame 1063×598, player 797×598 (same as T2). Remaining advisory: the `--game-top` measurement in app.js has no automated browser test (covered by manual measurement).
- L8 (verify): independent verify passed S1-S6 at 43069ed+README (243/243, build 314 pages): every page has exactly the S5 CSP and no inline script/handler/style; 152 catalog card images on each home use the first playable identifier; favorites survive hostile stored data (non-JSON, objects, `<script>`, >120 chars, 5000 entries, duplicates, `__proto__`) and throwing storage; app.js never writes HTML from stored ids; in Chrome: header on every page type in es/en, accent-insensitive search, categories 7/149/156, search hand-off from game pages (hostile `cat` falls back to `all`), hearts persist across reloads and pages, empty state text exact, featured hidden while filtering, no console errors; S6 sizes match T2 at five viewports (640×360 / 640×480 with scroll below); all original games still draw and react. Not exercised: real archive.org images (network blocked by design), the decade filter and the storage-notice text in the browser. Feature closed; nothing pushed.
