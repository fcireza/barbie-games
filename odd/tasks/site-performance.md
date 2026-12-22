# Site performance, shared game runtime and home redesign
Branch `feat/site-performance` from main (4797cb6). Delivery: local work-unit commits, no push (`ask-on-risk` at publish time).
Tests: `node --test`; build: `node scripts/build.js`.

## Specs

- **S1 Request.** Verbatim (L1, L2): "aplica un juicio al sitio, que mejorarias en la arquitectura? para su fluidez, performance
  y design", then "hazlo, en varios agentes, cada uno se encarga de algo y lo unifica". Scope (assumption): the five
  points of the audit answered in between, S2 to S6.
- **S2 Shared runtime.** `src/game/runtime.js` owns the frame loop, dt, canvas fit, safe-area measuring and sleeping. The ten games
  use it: none calls `requestAnimationFrame` for its loop or measures layout per frame. A paused game stops redrawing.
  Rules, looks, saves, pause, keyboard, touch and gamepad behaviour stay the same.
- **S3 Covers.** Each original game has `src/assets/covers/<slug>.webp` (672x420, cards) and `<slug>-poster.webp`
  (1280x720, start screen), both from real gameplay. The PNG covers go away.
- **S4 Build.** Minified, content-hashed bundles; the start of a page needs no import waterfall; a game still loads only on Play and
  three.js only for the kart game. CSP unchanged. The source keeps running unbundled in `node --test`.
- **S5 Home hierarchy.** One large lead game, a few featured ones with larger covers, then the catalog; no list repeats every original
  game right after the featured block. Search, filters, favorites and both languages keep working.
- **S6 Game page.** On desktop the game comes before the instructions and fits a 1280x900 window without scrolling.

## Tasks

- [x] T1 (S2) runtime and tests. Route: inline. Commit: a1244c7
- [x] T2 (S2) Rainbow Paws, Cloud Glide, Color Workshop, Rainbow Beat, Crystal Memory. Route: delegated (parallel units). Commit: d97c100
- [x] T3 (S2) Paw Valley, Paw Wardrobe, Style Chests, Pet Home, Kart Racer. Route: delegated (parallel units). Commit: a248f61
- [x] T4 (S3) covers at two sizes. Route: delegated (parallel units). Commit: 44825ae, c8e17fb (cards at 672x420)
- [x] T5 (S4) bundled build. Route: delegated (parallel units). Commit: c89df54
- [x] T6 (S5,S6) home and game page. Route: delegated (parallel units). Commit: c8e17fb, 3e92a0a
- [x] T7 unify: README, full suite, browser sweep, before and after frame cost. Route: inline. Commit: c8e17fb, this commit

## Log

- L1 (2026-12-22): "aplica un juicio al sitio, que mejorarias en la arquitectura? para su fluidez, performance y design"
- L2 (2026-12-22): "hazlo, en varios agentes, cada uno se encarga de algo y lo unifica"
- The parent owns git, README.md, `test/site.test.js` conflicts and this file. Workers share the tree with disjoint surfaces.
- Evidence: `node --test` 885 pass; 320 pages built; ten games swept in Chrome with no page errors or missing files. Paused: 60 fps
  before, 0 now (1 in Pet Home and Style Chests). Active play: 60 fps and about the same main-thread time before and after.
- Independent verification (Risk: item 5, new build dependency and deploy output): no blockers. Accepted: the kart game stays awake
  in pause while a gamepad is connected, because pads have no button events. Open: the Paw Wardrobe options panel sits below the fold at 1280x900.
- Not checked: Safari, Firefox, real phones, a physical gamepad, the GitHub Actions run.
- Native assessment of main..c8e17fb: medium, `under_budget`, no review due.
- L3 (2026-12-22): "puedes mejorar la carga y petformance de los jiegos emulados?" Done: 0a1883f, the first emulator loads before the click.
- L4 (2026-12-22): "no podemos bajar una ves soña el emulador y cachearlo en el localhost?", then "si" to a pilot of about five Flash
  games on our own Ruffle. Measured: the Archive serves 14.6 MB of Ruffle uncompressed at about 160 KB/s; GitHub Pages gzips wasm (5 MB).
  Pilot: Mermaidia, Chef Princess, Mermaid Dressup, Swan Lake Dress Up, Camping Princess start in 3 to 12 s locally. Rejected: Cakery
  Bakery (several files, stuck), Mash Up (its item lacks a file), Autumn Shopping and Groom and Glam (4 to 8 MB movies the Archive cuts).
  The CORS address ignores ranges and the download address has no CORS header, so a cut movie can only start again.
  Pending: independent verification (Risk: items 2 and 5) and the user's decision before more games.
- L5 (2026-12-22): "si" to extending it to the single-file Flash games of up to 3 MB. 87 tried one by one in Chrome: 83 kept (median
  4.6 s to start, local engine), 4 dropped because they stay empty or loading (two Barbie.com home pages, Mash Up, Mariposa and the Fairy Princess).
  Checked by a capture of the first screen, not by playing. Pending: independent verification (Risk: items 2 and 5).
- Independent verification of the Flash player: no blockers; script access, links and other hosts held against a crafted movie. Fixed its two
  minor findings: a movie that never answers now goes to the Archive's player after 90 s, and one player runs at a time.
  Not checked: Safari, Firefox, phones, data saving and slow networks in a browser, whole games.
- L6 (2026-12-22): "los emuladores de MYME tiene una demora aun" and "tambien que el juego y su contenedor se adapte a la pantallas".
  Cause: each MAME engine of the Archive is 4.4 to 4.8 MB. 24 Game Boy, GBA, Genesis and Game Gear items now run on our own EmulatorJS (1 MB
  engines): Game Girl starts in 2.2 s (24 s before) and 0.4 s on a second visit. All 26 candidates were tried; two damaged copies stay with
  the Archive. GBA cartridges (4 to 8 MB) took 6 to 35 s, the Archive's speed. PlayStation (77 to 437 MB discs), MS-DOS, C64, Atari and
  MC-10 keep the Archive's player. Catalog games now sit under the title, fit large windows whole, and give touch screens room for controls.
  Checked at seven sizes with no sideways overflow. Pending: independent verification (Risk: items 2 and 5: 'unsafe-eval' in the console page).
- Independent verification of the console player: hosts, storage, CSP, build and deploy held. It found two blockers, both fixed and
  rechecked in Chrome with real clicks and touches: touch controls did not show, and the keyboard was dead until a click on the game. Its minor
  finding is fixed too: an emulator error now goes to the Archive's player at once (2.5 s in the check, 90 s before).
  Not checked: Safari, a real phone, a physical gamepad, tampered IndexedDB, whole games.
- L7 (2026-12-22): "explora un juicio para la carga de los emuladores, juego a juego, cada emulador. Veamos como mejorar los tiempos de carga", then
  "si, con todos". Audit of 162 files: the wait is the Archive sending the game (medians 2.7 s Flash, 3 s Genesis, 7 s GBA; 15 cut), not the emulator (0.1 to 0.6 s).
  Done: games get ready while the visitor reads, stay in the browser (last 40), show their percent, and 23 more Flash games run on our Ruffle
  (106 in all; Snowgirl Glam Up lacks a file). After 5 s of reading, Play to game took 0.3 to 0.5 s for small games and 2.1 s for a 4 MB one.
