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
- **S3 Covers.** Each original game has `src/assets/covers/<slug>.webp` (336x210, cards) and `<slug>-poster.webp`
  (1280x720, start screen), both from real gameplay. The PNG covers go away.
- **S4 Build.** Minified, content-hashed bundles; the start of a page needs no import waterfall; a game still loads only on Play and
  three.js only for the kart game. CSP unchanged. The source keeps running unbundled in `node --test`.
- **S5 Home hierarchy.** One large lead game, a few featured ones with larger covers, then the catalog; no list repeats every original
  game right after the featured block. Search, filters, favorites and both languages keep working.
- **S6 Game page.** On desktop the game comes before the instructions and fits a 1280x900 window without scrolling.

## Tasks

- [x] T1 (S2) runtime and tests. Route: inline.
- [ ] T2 (S2) Rainbow Paws, Cloud Glide, Color Workshop, Rainbow Beat, Crystal Memory. Route: delegated (parallel units).
- [ ] T3 (S2) Paw Valley, Paw Wardrobe, Style Chests, Pet Home, Kart Racer. Route: delegated (parallel units).
- [ ] T4 (S3) covers at two sizes. Route: delegated (parallel units).
- [ ] T5 (S4) bundled build. Route: delegated (parallel units).
- [ ] T6 (S5,S6) home and game page. Route: delegated (parallel units).
- [ ] T7 unify: README, full suite, browser sweep, before and after frame cost. Route: inline.

## Log

- L1 (2026-12-22): "aplica un juicio al sitio, que mejorarias en la arquitectura? para su fluidez, performance y design"
- L2 (2026-12-22): "hazlo, en varios agentes, cada uno se encarga de algo y lo unifica"
- The parent owns git, README.md, `test/site.test.js` conflicts and this file. Workers share the tree with disjoint surfaces.
