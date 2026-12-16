# Rainbow Paws: original art and five original levels

Upgrade the original browser game (`src/game/`) with richer canvas art and 5 themed levels with new mechanics.
Branch `feat/fairy-dogs-game`; commits stay local until the user asks to push. Read until `## Log`.

## Specs

- **S1 Originality.** The user asked "Puedes replicar el ARTE y NIveles del original?"; recreating Fairytopia's art or
  levels was declined. Everything stays original: no Fairytopia/Mattel names, characters, story, art, music,
  scenery or level designs. Dogs stay Barbie (white Maltese, pink bow) and Lula (black-haired Maltese-like, violet bow).
- **S2 Art.** Chosen option: "Arte y niveles originales". Its art half, verbatim: "Rediseñar los perritos, fondos y
  cristales con arte propio más detallado (canvas, sin imágenes externas)." Storm clouds and the HUD follow the same
  style. All drawing is canvas code in `src/game/main.js`; no image files, fonts or third-party requests; the page CSP
  `default-src 'self'; frame-src https://archive.org; img-src 'self'` and "no inline script" still hold.
- **S3 Levels.** Its levels half, verbatim: "Pasar de 3 a 5 niveles con temas propios (pradera, nubes, aurora…) y
  mecánicas nuevas, como viento o cristales que rebotan." Contract (exported from `src/game/logic.js`):

  | # | `theme` | ES name | EN name | speed | wind | bounce | cloudEvery |
  |---|---|---|---|---|---|---|---|
  | 1 | `meadow` | Pradera de Tréboles | Clover Meadow | 150 | 0 | no | 1.6 |
  | 2 | `clouds` | Mar de Nubes | Sea of Clouds | 180 | 120 | no | 1.5 |
  | 3 | `sunset` | Atardecer de Caramelo | Candy Sunset | 210 | 0 | yes | 1.4 |
  | 4 | `night` | Noche de Estrellas | Starry Night | 240 | 150 | no | 1.2 |
  | 5 | `aurora` | Aurora Boreal | Aurora Sky | 270 | 150 | yes | 1.2 |

  - `export const LEVELS = [{ theme, speed, wind, bounce, cloudEvery }, …]`; `MAX_LEVEL = LEVELS.length` (5);
    `LEVEL_SPEEDS = LEVELS.map((l) => l.speed)` stays exported. Crystals still spawn every 0.9 s.
  - **Wind:** `state.wind` is the signed current wind in px/s (0 on windless levels). On a windy level it starts at
    `+level.wind` (to the right) and flips sign every `WIND_PERIOD = 3` seconds (`state.windIn` countdown, reset by
    `selectCharacter` and `nextLevel`). While playing, the dog moves by `wind * dt` on top of player input and stays
    inside the same edge margins as today.
  - **Bounce:** every crystal has `vx` (px/s). On bounce levels `vx = ±BOUNCE_SPEED_X` (90), sign from
    `random() < 0.5 ? -1 : 1`; otherwise `vx = 0`. Crystals move by `vx * dt` and reflect off the side walls
    (`x < r` or `x > width - r` flips `vx` and clamps `x`). Clouds never move sideways.
  - Win after completing level 5. Hearts (3), 7 colors, pause, scoring and determinism with injected `random` are
    unchanged.
  - Page strings (`src/site.js`, ES and EN `data-strings`) gain `levels: { meadow, clouds, sunset, night, aurora }`
    with the names above and `hints` for the next level shown on the "level complete" screen:
    clouds "¡Cuidado con el viento!" / "Watch out for the wind!", sunset "¡Los cristales rebotan!" /
    "Crystals bounce!", night "Viento y más tormentas" / "Wind and more storms", aurora "Viento y cristales que
    rebotan" / "Wind and bouncing crystals". Any page text or README line that says 3 levels says 5.
- **S4 Demo.** The user, verbatim: "Cuando termines todo, hacete una Demo en design". After S1-S3 ship, build a
  design demo under `design/<slug>/` with the gentle-design skill showing the dogs and the 5 levels, and open it on
  the canvas.

## Tasks

- T1 [S1, S3] Levels and mechanics in `logic.js`, tests, `site.js` strings, README — worker A (parallel with T2). Commit: 47d906a (64/64 tests, build OK).
- T2 [S1, S2] Redraw dogs, crystals, storm clouds, 5 themed backgrounds, wind streaks and HUD in `main.js` — worker B (parallel with T1). Commit: 8ff9714.
- T3 [S1-S3] Integrate, run tests and build, visual check of every level, independent verify. Commit: 0c63901 (visual fixes).
- T4 [S4] Design demo with gentle-design, opened on the canvas. Commit: ab45775.

## Log

- L1 (user): "Puedes replicar el ARTE y NIveles del original?" — declined as a recreation of an existing game;
  offered original alternatives. The user picked "Arte y niveles originales" ("Las dos cosas. Es un trabajo grande:
  lo planifico con un documento ODD y commits por partes.").
- L2 (user): "Cuando termines todo, hacete una Demo en design".
- L3 (slice boundary): before this feature, the branch already holds the CI/release and repo-fix commits
  032ef1e..fe1858f (release workflow, Pages by hand, keyboard fix, link test, release-script hardening); both native
  reviews approved. This feature starts a new slice.
- L4 (evidence): T1 done in 47d906a. RED was a load error (missing `LEVELS`, `WIND_PERIOD`, `BOUNCE_SPEED_X` exports); GREEN 64/64; `pnpm build` 302 pages. Design system synced read-only from `src/assets/style.css` into `design/system.md` and `design/system.html` (gentle-design gate before the demo).
- L5 (evidence): T2 done in 8ff9714 (main.js +570/-113; `start()` input handling byte-identical; fake-canvas smoke run 720 renders without errors). Native review of fe1858f..8ff9714 (lenses reliability, readability; escalated item 6) approved with 6 non-blocking advisories (duplicate hex parsers, magic numbers, module-level wind-streak state, implicit windless invariant, star cache keyed by name only, single wind flip when dt > 3 s — unreachable because main.js clamps dt to 0.05 s).
- L6 (evidence): independent verify passed S1, S2, S3 (64/64 tests, build OK, CSP unchanged, no images/fonts/network/inline script, every theme reads as its name in Chrome headless screenshots, aurora render ~0.2 ms/frame). Two advisory visual defects fixed and re-screenshotted: the won title touched its panel edges (text now shrinks to fit; same for card descriptions) and the HUD panel turned grey on dark skies (more opaque).
- L7 (evidence): T4 design demo written to `design/rainbow-paws-demo/` with three artboards (1440x900): `01-galeria-de-niveles.html` (5 live level scenes with mechanics, not playable), `02-demo-jugable.html` (the real game playable with a side panel that highlights the current level), `03-ficha-de-personajes.html` (Barbie and Lula at r=150 with callouts, 7 gems, storm cloud). Each inlines `src/game/logic.js` and `src/game/main.js` from 0c63901; 02 adds one marked line to dispatch the game state to its panel. Opening it on the canvas is the parent's step.
- L8 (evidence): T4 committed in ab45775; canvas opened for `rainbow-paws-demo`. Parent spot-checked 01 and 03 in Chrome headless (5 live level scenes with mechanics; both dogs with callouts, 7 gems and the storm cloud). The level-1 hint in 01 ("Para entrar en calor: sin viento ni rebotes") is demo-only copy; the game has no level-1 hint. Feature closed; nothing pushed.
