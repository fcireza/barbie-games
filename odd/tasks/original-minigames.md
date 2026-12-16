# Original mini-games and a repository-wide demo

Six new original browser games starring Barbie and Lula (the fairy dogs of Rainbow Paws), one per mechanic the user
asked for, plus a repository-level design demo. Branch `feat/original-minigames` (stacked on `feat/fairy-dogs-game`);
commits stay local until the user asks to push. Read until `## Log`.

## Specs

- **S1 Originality.** The user asked "replica sin ser el personaje a Barbie Fairytopia: La magia del arcoiris" and then
  "Lo mas fiel al juego mencionado anteriormente"; both were declined because they recreate an existing Mattel game.
  The user then said "Hazlos, todos" about these mechanics, verbatim: "Volar esquivando obstáculos.", "Juntar colores
  o cristales para armar algo.", "Minijuegos de ritmo o de memoria.", "Explorar y ayudar a criaturas.", "Vestir o
  personalizar a la protagonista." Everything is original: no Fairytopia/Mattel names, characters, story, worlds,
  level designs, art, music or look. The protagonists are the existing dogs Barbie (white Maltese, pink bow) and Lula
  (black-haired Maltese-like, violet bow).
- **S2 Shared rules for every game.**
  - Canvas 960x540 drawn with code; no image files, fonts beyond `system-ui`, network requests or inline scripts. The
    page CSP stays `default-src 'self'; frame-src https://archive.org; img-src 'self'`.
  - One page per language: `play/<slug>/` (Spanish) and `en/play/<slug>/` (English), same shell as the Rainbow Paws
    page (canvas `width="960" height="540" tabindex="0"` with an `aria-label`, `data-strings` JSON on the container,
    the script loaded as an external module). Rainbow Paws keeps `play/` and `en/play/` unchanged.
  - Rules live in a pure module `src/game/<slug>/logic.js` (injected `random`, no DOM, tested with `node:test` in
    `test/<slug>.test.js`); drawing and input live in `src/game/<slug>/main.js`; page and game strings live in
    `src/game/<slug>/strings.js` exporting `{ es, en }`.
  - Keyboard and pointer/touch both work. Keydown handling ignores Ctrl/Meta/Alt and never hijacks Enter/Space on a
    focused link or button (same guard as Rainbow Paws). Real-time games pause with P or Esc.
  - Games that show a dog start on a screen where ←/→ (or a tap) picks Barbie or Lula; the choice is saved with
    `saveDog` and preselected next time with `loadDog` (S3).
- **S3 Shared infrastructure (T1).**
  - `src/game/dog.js` exports `drawDog(ctx, kind, x, y, r, time, look)` moved out of `src/game/main.js` with its
    helpers; `main.js` imports it and still exports `drawDog`. Without `look`, Rainbow Paws draws exactly as before.
  - `src/game/look.js` (pure, tested in `test/look.test.js`): `LOOK_OPTIONS` = `{ bow: [pink, violet, sky, mint,
    gold], wings: [rainbow, sky, rose, gold], collar: [none, pearls, hearts, stars, bell], accessory: [none,
    flowerCrown, starClip, scarf, glasses] }` (ids; drawing colors live in `dog.js`); `defaultLook(kind)` (barbie →
    bow pink, lula → bow violet, wings rainbow, collar none, accessory none); `parseLook(value, kind)` returns a valid
    look for any input (unknown keys or values fall back to the default, never throws); `loadLook(storage, kind)` /
    `saveLook(storage, kind, look)` use key `rainbow-paws-look-<kind>` and validate on read; `loadDog(storage)` /
    `saveDog(storage, kind)` use key `rainbow-paws-dog` (default `barbie`). Storage failures (missing or throwing
    `localStorage`) fall back to defaults without throwing.
  - Rainbow Paws draws each dog with `loadLook(localStorage, kind)`.
  - `src/game/registry.js` lists the six games in this order with their slug: `cloud-glide`, `color-workshop`,
    `rainbow-beat`, `crystal-memory`, `paw-valley`, `paw-wardrobe`. `src/site.js` builds both pages for each from its
    `strings.js`, and the home page's featured section lists Rainbow Paws first, then the six games in that order.
  - `scripts/build.js` copies every `.js` under `src/game/` (recursively) to `dist/game/` keeping the folders.
  - Each game's `strings.js` page fields: `title`, `card` (home card meta line), `howTo` (one paragraph), `controls`,
    `canvasLabel`, plus `game` (the `data-strings` object). T1 writes the page fields for all six
    games from S4-S9, in the voice of the existing Rainbow Paws strings (Spanish with voseo, plain English); each game
    task extends `game` and may refine its own page fields. Until its task lands, each game's `main.js` draws a title screen with its name.
- **S4 Vuelo entre Nubes / Cloud Glide** (`cloud-glide`), "Volar esquivando obstáculos": side-scrolling flight. Hold
  ↑, W, Space or press the screen to rise; release to sink. Storm-cloud columns with a gap scroll in from the right;
  stars float in the gaps and add points. 3 hearts with a short invulnerability after a hit; touching the top or bottom
  edge also costs a heart. Three stages (dawn, afternoon, night) of increasing speed; reaching the end of stage 3 wins.
  Score and best score (saved under `cloud-glide-best`).
- **S5 Taller de Colores / Color Workshop** (`color-workshop`), "Juntar colores o cristales para armar algo": mix
  paint drops in a bowl to make each rainbow color in order and build a rainbow bridge piece by piece. Pots: red,
  yellow, blue. Recipes (counts of drops, any order): red = 1 red; orange = 1 red + 1 yellow; yellow = 1 yellow;
  green = 1 yellow + 1 blue; blue = 1 blue; indigo = 2 blue + 1 red; violet = 1 red + 1 blue. "Mezclar"/"Mix" checks
  the bowl: a match adds the next bridge stripe; a mismatch empties the bowl and counts a mistake. "Vaciar"/"Empty"
  empties without a mistake. Seven stripes win; 3 stars for 0 mistakes, 2 for 1–2, 1 for more. The bowl shows the
  current mixed color.
- **S6 Ritmo del Arcoíris / Rainbow Beat** (`rainbow-beat`), "Minijuegos de ritmo": four lanes (D F J K or ← ↓ ↑ →,
  or tap a lane); notes fall to a hit line. Timing judged Perfect / Good / Miss with fixed windows; combo and score;
  each hit fills the rainbow meter. Three original songs of rising difficulty, each a deterministic note chart in
  `logic.js` played with a Web Audio synthesizer in `main.js` (audio starts only after a user gesture; M mutes). A song
  passes with at least 70% of notes hit. The dog dances at the side.
- **S7 Memoria de Cristales / Crystal Memory** (`crystal-memory`), "Minijuegos de memoria": flip two face-down cards;
  equal gems stay face up, different ones flip back after a short delay. Three boards: 4x3, 4x4, 6x4 cards (pairs drawn from 12 faces: the 7 rainbow gems, Barbie and
  Lula portrait cards, and three charms — star, heart, moon — each with its name under it). Moves counted; stars by moves. Arrow keys move a cursor,
  Enter/Space flips; a tap flips.
- **S8 Valle de las Patitas / Paw Valley** (`paw-valley`), "Explorar y ayudar a criaturas": top-down valley the dog
  walks with arrows/WASD (or by tapping a destination). Five original creatures each ask for help with a short quest:
  Rufo the hedgehog baker (find his lost spoon), Tina the mail turtle (deliver a letter to the owl), Lumi the firefly
  (light 3 lanterns), Coco the gardener rabbit (find 3 seeds), Olmo the owl librarian (return his book). Talk with E,
  Enter or a tap when next to a creature; dialogue in a panel. Each finished quest paints color back into part of the
  valley; all five win. Walls, trees and water block movement; collision and quest state are in `logic.js`.
- **S9 Vestidor de Patitas / Paw Wardrobe** (`paw-wardrobe`), "Vestir o personalizar a la protagonista": pick the dog,
  then the bow, wings, collar and accessory from `LOOK_OPTIONS` with accessible DOM controls (radio groups with labels)
  next to a live canvas preview. "Guardar"/"Save" calls `saveLook`; "Restablecer"/"Reset" restores `defaultLook`. The
  saved look appears in every game that draws that dog.
- **S10 Demo.** The user, verbatim: "Y genera una Demo a nivel repositorio, general". A gentle-design demo under
  `design/barbie-games-overview/` covering the whole repository (catalog site, original games, how the repo works),
  opened on the canvas.

## Tasks

- T1 [S1-S3] Shared dog art, look module, registry, pages, build, tests, README — worker. Commit: b744b06.
- T2 [S1, S2, S4] Cloud Glide — worker (parallel). Commit: d9ae802.
- T3 [S1, S2, S5] Color Workshop — worker (parallel). Commit: 0d2504a.
- T4 [S1, S2, S6] Rainbow Beat — worker (parallel). Commit: f92fc3f.
- T5 [S1, S2, S7] Crystal Memory — worker (parallel). Commit: c70382f.
- T6 [S1, S2, S8] Paw Valley — worker (parallel). Commit: cae202d.
- T7 [S1-S3, S9] Paw Wardrobe — worker (parallel). Commit: eed7d32.
- T8 [S1-S9] Integrate, full tests and build, Chrome screenshots of every game, independent verify. Commit: no code change (verify passed S1-S9; review records in L9-L10).
- T9 [S10] Repository-wide demo with gentle-design, opened on the canvas. Commit: 72d41db.

## Log

- L1 (user): "replica sin ser el personaje a Barbie Fairytopia: La magia del arcoiris" — declined as a recreation;
  offered original games of the genre.
- L2 (user): "Lo mas fiel al juego mencionado anteriormente" — declined again; the Internet Archive has no playable
  copy of that game (only the film, soundtrack and books), so the catalog cannot embed it. Offered to build the
  mechanics the user liked as original games.
- L3 (user): "Hazlos, todos. Y genera una Demo a nivel repositorio, general".
- L4 (decision): one page per game; "ritmo o de memoria" became two games; the wardrobe look is shared by every game.
  New branch `feat/original-minigames` from 0d038d9 to keep this slice reviewable apart from `feat/fairy-dogs-game`.
- L5 (evidence): T1 in b744b06 — RED `ERR_MODULE_NOT_FOUND` for look.js/registry.js; GREEN 80/80, build 314 pages; drawDog without a look produced identical recorded canvas calls across 36 kind/radius/time cases. Parent added `getStorage()` (RED: missing export) because reading `window.localStorage` throws SecurityError when the browser blocks storage. T2-T7 launched as six parallel workers with disjoint surfaces; they run only their own tests and never `pnpm build` (parallel builds race on dist/).
- L6 (incident): all six game workers stopped on the account's 5-hour quota (reset 13:30); none was active afterwards. The user said "sigue"; each was resumed in its own session with the state of its files. Partial work was kept.
- L7 (spec change, T5): S7 listed 9 faces but the 6x4 board needs 12 pairs; the worker added three original charm faces (star, heart, moon). S7 rewritten accordingly.
- L8 (evidence): T2-T7 committed (d9ae802, 0d2504a, f92fc3f, c70382f, cae202d, eed7d32). Each worker observed RED (module not found) except Paw Valley, whose logic preceded its tests; its 23 tests were each shown to fail against 11 deliberately broken copies of logic.js. Every worker took and looked at Chrome screenshots of its own game. Full suite 167/167, build 314 pages. Worker choices to review: Color Workshop caps the bowl at 6 drops and Esc returns to the dog pick; Rainbow Beat songs Nube/Brisa/Aurora at 84/108/132 BPM with 36/56/88 notes; Crystal Memory star thresholds per board; Paw Valley carries one item at a time on a 32x18 map. Cosmetic note from the wardrobe: Barbie's default rainbow and sky wings look faint on the pastel preview backdrop.
- L9 (review): native review of 0d038d9..HEAD stopped in preflight with lens_context_budget_exceeded (no authority created, retry of the same candidate cannot succeed). Plan: review the item-3 commit b744b06 alone once the T9 worker no longer reads the tree.
- L10 (review): native review of b744b06 alone (base 6389463, lenses risk and reliability, escalated item 3) approved with no findings. The six game commits are new code each verified by its writer and by the T8 independent verify; they were not natively reviewed one by one.
- L11 (design, T9/S10): `design/barbie-games-overview/` with three 1440x900 artboards: `01-recorrido-del-sitio.html` (site tour: home, catalog game page, play page), `02-sala-de-juegos.html` (the 7 original games live, drawn by their own render/draw code) and `03-como-funciona.html` (pipeline, releases, folders, 167 tests, constraints). Not chosen for implementation yet; the three are alternative views of the same repository.
- L12 (evidence): T9 committed in 72d41db; canvas opened for `barbie-games-overview`. Parent spot-checked 02 in Chrome headless (all 7 games drawn by their own code with name, mechanic, controls and counts). Feature closed; nothing pushed.
