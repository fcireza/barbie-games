# Game presentation, loading and pause

Third feature on branch `feat/header-menu`: a start screen with a loading state for every game, and a pause button.
Read until `## Log`.

## Specs

- **S1 Request.** Verbatim (L1): "mejorame la presentacion y carha de los videojuegos. asi coml un boton para pausar
  los mismos". Answers, verbatim: loading → "Portada + botón Jugar (recomendado)"; pause → "Módulo compartido, editando
  cada juego"; catalog → "«Detener»: vuelve a la portada".
- **S2 Start screen (poster).** Every game page (the 7 original games and the Internet Archive catalog players, es and
  en) shows first a poster inside the game area: the cover image (originals: `src/assets/covers/<slug>.png`, Rainbow
  Paws `rainbow-paws.png`; catalog: the Internet Archive cover URL already used by the home card), the game title and a
  large "Jugar" / "Play" button (>= 44px, focus visible). Nothing of the game runs or loads before the click: originals
  load and start their `main.js` only after it (dynamic `import()` of the same-origin module named by a `data-` attribute
  on the game container; the page no longer lists the game script as a `<script>` tag); the catalog iframe gets its
  `src` only after it. The poster stays accessible without JS as a readable block (button disabled/hidden is fine).
- **S3 Loading state.** After the click the poster shows "Cargando…" / "Loading…" (`aria-busy`, a small spinner that
  stops under reduced motion) until the original game has started (its first frame) or the iframe fired `load`; then the
  poster is removed and focus goes to the canvas (originals) or stays on the frame. An import failure shows a clear
  retry message with a "Reintentar"/"Retry" button instead of a blank frame.
  **Emulator loading presentation (L4).** For the Internet Archive players the loading state is richer: the poster
  becomes a loading scene (the cover blurred as a backdrop, the title, a clear "Cargando emulador…" / "Loading
  emulator…" line, an animated progress indicator that is a static bar under reduced motion) that stays over the
  iframe until it fires `load`, then fades out (no fade under reduced motion). If `load` has not fired after about 20
  seconds it adds a hint line ("Tarda más de lo normal…" / "Taking longer than usual…") and an "Abrir en archive.org"
  link; the emulator keeps loading behind it.
- **S4 Pause button, originals.** A pause toggle button in the game area (next to the fullscreen toggle, icon only,
  >= 44px, accessible name "Pausa"/"Reanudar" ("Pause"/"Resume"), `aria-pressed`) works for ALL 7 original games.
  The 4 games that already pause (rainbow-paws, cloud-glide, rainbow-beat, paw-valley) keep their own P/Esc behavior
  and overlay, and the button drives that same state. The 3 that do not (color-workshop, crystal-memory, paw-wardrobe)
  get a simple pause: the frame stops updating/drawing animations and a "Pausa" overlay is drawn; paw-wardrobe pauses
  its preview animation only. Shared module `src/game/pause.js` (pure, no DOM where possible, unit-tested): each game
  calls it with its own `isPaused` / `pause` / `resume`; it listens for page requests (a `game:pause-request` event on
  the game container with detail `toggle|pause|resume`), reports state back (`game:pause-state`) so the page button
  reflects it, and pauses automatically when the tab becomes hidden. rainbow-beat keeps suspending its audio.
- **S5 Catalog players.** No pause. Once started, a "Detener" / "Stop" button (icon + the word, >= 44px) unloads the
  emulator (clears the iframe `src`) and shows the poster again with "Jugar". The fullscreen toggle keeps working.
- **S6 Quality.** Esc in fullscreen and the games' own Esc must not fight (one Esc = one action; exit fullscreen when
  in fullscreen, otherwise the game's pause); strings in es and en; colours are tokens; reduced motion respected;
  existing tests that pinned the old markup are updated, nothing else regresses; README and the design system document
  it.

## Tasks

- [x] T11 (S4) Shared `src/game/pause.js` + page pause button + strings + event protocol + tests (no game wiring yet). Commit: 9cadfc2
- [x] T12 (S4) Wire the 4 games that already pause (rainbow-paws, cloud-glide, rainbow-beat, paw-valley). Commit: ec389bc
- [x] T13 (S4) Add pause to color-workshop, crystal-memory and paw-wardrobe. Commit: e09bfed
- [x] T14a (S2, S3, S6) Poster + Jugar + Cargando for the original games (dynamic import of the game module). Commit: 649a167
- [x] T14b (S2, S3, S5, S6, L4) Catalog emulator: click-to-load poster, richer loading scene, slow-load hint, Detener. Commit: 3f73bd6
- [x] T15 (S6) README, design system and demo refresh. Commit: eead820

## Log

- L1 (user): "mejorame la presentacion y carha de los videojuegos. asi coml un boton para pausar los mismos"
- L2 (answers): poster + Jugar button; shared pause module editing each game; catalog gets "Detener" back to the cover.
- L3 (evidence, explore): 7 independent rAF loops; no loading screen today (games start in their own select screens);
  pause exists in 4 games (rainbow-paws `status:'paused'`, cloud-glide, rainbow-beat `ui.screen='paused'` +
  audio suspend, paw-valley `view.paused`), none in color-workshop, crystal-memory, paw-wardrobe; only rainbow-beat
  pauses on blur; the game script is one external module per page (entries.js, shell.js:93); catalog iframe is
  `loading="lazy"` with no facade; tests pin the frame as `<canvas>`, `.game-controls`, one `.fs-toggle`, ending with
  `.fs-hint`, and the iframe `src` regexes (test/site.test.js ~159-190, 480-510, 597-625; test/catalog.test.js:71).
- L4 (user): "los juegos de emulador. mientras caega el mismo se puede mejorar la oresentacion? del emulador" (added to S3: a richer loading scene for emulator games).
- L5 (verification): headless Chrome via CDP, no console errors on the 7 play pages; the pause button is a no-op on menu screens (by design) and pauses paw-wardrobe; in cloud-glide after starting a run it goes Pausa -> Reanudar (aria-pressed true) -> Pausa. Real bug found while testing the catalog player: moving the description before the game made --game-top (measured from the game's own offset) collapse the emulator to 25x19 px on phones; fixed in c427822 by measuring from the pinned header.
- L6 (verification): Chrome via CDP on the 7 play pages: poster idle with title and Jugar, no game script tag, controls strip hidden; after Jugar the poster is removed, focus is on the canvas, the controls strip shows, no console errors. The worker could not observe RED first (implementation before tests); test/catalog.test.js pins were updated by the parent.
- L7 (verification): Chrome via CDP on a catalog page: iframes have data-src and no src until Jugar; Jugar -> running (archive.org answered quickly), Detener visible and clearing the iframe back to the idle poster; no console errors. Not exercised: the 20 s slow hint (the load was fast) and the emulator's own scaling inside the cross-origin iframe, which the site cannot change.
