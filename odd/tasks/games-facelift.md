# Big visual facelift of the original games
Every original game gets its own world and a crisp, richer look. Branch `feat/games-facelift` from `feat/kart-racer` (27ba271).
Delivery: local work-unit commits, no push (`ask-on-risk` at publish time). Tests: `node --test`; build: `node scripts/build.js`.

## Specs

- **S1 Request.** Verbatim (L1): "Usa las skill de game y aplica a los juegos propios un lavado de cara grande!". The ten original
  games: Rainbow Paws, Cloud Glide, Color Workshop, Rainbow Beat, Crystal Memory, Paw Valley, Paw Wardrobe, Style Chests,
  Pet Home, Kart Racer. Skills: `game-visuals`, `game-feel`, `game-ui-ux`, plus the genre or engine skill of each game.
- **S2 Crisp canvas** (assumption: part of "lavado de cara"). The 2D games draw in logical 960x540 units on a backing store that
  follows the CSS size and the device pixel ratio, at most 2x. Pointer maths, layouts and safe areas stay in logical units.
- **S3 Shared art kit.** `src/game/art.js`: sharp canvas, sprite baker, title lettering, panels, buttons, pick cards, scene
  pieces. No new dependencies, no image files, no web fonts, CSP unchanged.
- **S4 One world per game** (assumption: art direction chosen by the agent).
  Rainbow Paws: golden-hour meadow with a far castle. Cloud Glide: floating islands and storm towers, one light per stage.
  Color Workshop: a painter's atelier. Rainbow Beat: neon night stage. Crystal Memory: glowing crystal cave.
  Paw Valley: lush textured tile map; the parts without colour read as misty, not as flat grey.
  Paw Wardrobe: boutique with mirror and spotlights. Style Chests: treasure boutique. Pet Home: furnished cosy rooms.
  Kart Racer: lit and shadowed 3D world, textured ground, detailed vehicles.
- **S5 Readability.** The player, hazards and pickups stand out from the scene. Every dog reads on its pick card (Barbie is white:
  never white on white). Text contrast at least 4.5:1. Colour is never the only signal.
- **S6 Hard rules.** Rules and existing tests stay valid. `prefers-reduced-motion` stops decorative motion, shake and flashes.
  Pause, launcher, fullscreen, touch controls, safe areas and es/en strings keep working. No per-frame gradients in big
  layers: bake them. 60 fps on the test machine.
- **S7 Evidence.** Before and after captures of each game in a real Chrome (desktop, phone, reduced motion), zero page errors.

## Tasks

- [x] T1 (S2,S3) art kit, sharp canvas, tests; Crystal Memory as the reference game. Route: inline. Commit: 6509c23
- [x] T2 (S4-S7) Rainbow Paws. Route: delegated (parallel units, disjoint surfaces). Commit: efa163e
- [x] T3 (S4-S7) Cloud Glide. Route: delegated (parallel). Commit: 40653af
- [x] T4 (S4-S7) Color Workshop. Route: delegated (parallel). Commit: 1fa3f18
- [x] T5 (S4-S7) Rainbow Beat. Route: delegated (parallel). Commit: f34d808
- [x] T6 (S4-S7) Paw Valley. Route: delegated (parallel). Commit: da5a9d8
- [x] T7 (S4-S7) Paw Wardrobe and Style Chests. Route: delegated (parallel). Style Chests done: 2162252 Wardrobe: b44e1d1
- [x] T8 (S4-S7) Pet Home. Route: delegated (parallel). Commit: 9897132
- [x] T9 (S4-S7) Kart Racer. Route: delegated (parallel). Commit: c59ec9e
- [x] T10 (S7) new covers from the new art, README, full browser sweep. Route: inline. Commit: fd645f9

## Log

- L1 (2026-12-22, user, verbatim): "Usa las skill de game y aplica a los juegos propios un lavado de cara grande!"
- L2 (analysis): baseline 854/854 tests. Captures of the ten games: all share one pale pink and blue look and the same white pick
  cards (Barbie vanishes on them), empty scenes, plain grey columns (Glide), grey checkerboard (Valley), box karts. The 2D canvases
  have a fixed 960x540 backing store that the page stretches, so everything is blurry on high-density screens.
- L3 (evidence): T1 RED (art.js missing) then 863/863. T2 and T3: 75/75 focused tests, real Chrome with zero page errors, 16.7 ms median at
  dpr 2. Levels 2-5 and stages 2-3 were captured by calling `render()` from a scratch page, not by playing up to them. Wind streaks keep
  moving under reduced motion because they tell the push direction.
- L4 (evidence): Style Chests and Pet Home: 318/318 focused tests (writer), 309/309 rerun by the parent, zero page errors, 16.7 ms median at
  dpr 2. Only the party runway scene was captured. Bought decorations (`shop.js`) keep their flat art.
- L5 (evidence): Color Workshop and Rainbow Beat: 61/61 focused tests (writer), 52/52 rerun by the parent after two fixes: notes are drawn over
  the judgement lettering, and the pot tag dot clears its name. Zero page errors, 16.7 ms median. Lane hit lights on the fast song were
  not measured against the flash threshold; reduced motion removes them.
- L6 (evidence): Paw Valley (five quests played to the ending) and Paw Wardrobe: 76/76 focused tests (writer), 67/67 rerun by the parent, zero
  page errors, 16.7 ms median. Known limit: canvas text on a 390 px phone is about 6-9 CSS px, in this and other games, as before.
- L7 (evidence): Kart Racer 863/863 (writer and parent), three tracks and three vehicles driven in Chrome. Final sweep on the real build: ten
  games on desktop and simulated phone, zero page errors, 16.7 ms median. Covers are 336x210 palette PNGs, at most 37 kB (test budget 60 kB).
  Not checked: a real phone, a gamepad, measured text contrast, flash rate of the fast song.
