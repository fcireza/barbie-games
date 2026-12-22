# Kart Racer (three.js)
A Mario Kart-style racer with exactly two characters (Barbie, Ken), a vehicle Factory and a racer Factory.
Slug `kart-racer`, tenth original game.

## Specs
- S1: "un juego estilo mario kart con dos personaje solamente" (exactly two playable characters).
- S2: "aplica un factory para los vehiculos, y otro para los personajes" (one factory for vehicles, one for characters).
- S3: three.js real 3D (vendored ESM; CSP forbids CDN/inline scripts).
- S4: Characters are Barbie and Ken.
- S5: Three vehicle types (kart, bike, float) with different stats; each character picks one.
- S6: Scope "Las tres opciones": race vs 3 AI rivals over 3 laps, full items (boxes, turbo, shells, obstacles) and a solo time trial.
- S7: Registered as an original game (registry, strings es/en, cover, README, tests), on branch `feat/kart-racer`.

## Tasks
- [x] T1 (S2,S4,S5) vehicle + racer factories with tests. Commit: 45afa02
- [x] T2 (S6) pure race logic: track, physics, laps, AI, items, time trial, with tests. Commit: 5bd88bc
- [x] T3 (S3) vendor three.js and render/play slice (main.js, world.js, strings). Commit: eb11b28
- [x] T4 (S7) register game, cover, README, site tests (cover is a placeholder until T5). Commit: 70beeec
- [x] T5 verify build + tests + real browser launch (Chrome headless via CDP: select, countdown, race, steer, item pickup, pause; 0 page errors; found and fixed a free first lap and an overlapping HUD). Commit: pending

## Log
- L1: usando la skill game* prepara una rama con un juego estilo mario kart con dos personaje solamente, aplica un factory para los vehiculos, y otro para los personajes
- L2: three.js 3D real; Barbie y Ken; 3 tipos y cada personaje elige; alcance: "Las tres opciones"
- L3: Slice note: the branch diff is ~5.6k lines because src/game/vendor/three/ holds the minified three.js r188 (~775 KB); authored code is about 1.1k lines.
