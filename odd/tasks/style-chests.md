# Style Chests: a dress-up and luck game of our own

Eighth original game of Patitas Pixel. Branch `feat/style-chests` from main (09eb2cc). Commits stay local until the user
asks for a push. Read until `## Log`.

## Specs

- **S1 Request.** Verbatim (L1): "con la nueva skill de game, hazme un juego pripio de vestimenta y luck". Answers,
  verbatim: "luck" → "Las dos cosas" (look and chance); format → "Cofres y colección". Skills: `game-loop` leads, with
  `rpg` (items, rarity), `save-systems`, `game-feel`, `game-ui-ux`, `game-visuals`, `input-systems`, `performance-optimization`.
- **S2 Concept.** "Cofres de Estilo" (es) / "Style Chests" (en), slug `style-chests`, a canvas game 960x540 like the
  others, played by Barbie, Lula or Milo. Core loop: open chests (luck) -> get a clothing piece of a rarity -> grow a
  collection -> put a look together from what you own for a themed runway show -> the jury gives 1-3 stars -> stars are
  tickets for more chests. Win/long-term goal: complete the collection (every piece owned) and earn 3 stars on every theme.
- **S3 Pieces.** The collectibles are the existing look options in `src/game/look.js` (`LOOK_OPTIONS`: bow pink, violet,
  sky, mint, gold; wings rainbow, sky, rose, gold; collar none, pearls, hearts, stars, bell; accessory none, flowerCrown,
  starClip, scarf, glasses). The player always owns the defaults (bow pink, wings rainbow, collar none, accessory none);
  the other 15 are collectible. Each piece has a fixed rarity in a data table (common, rare, magic) that must cover every
  non-default option id (a test enforces it, so adding an option to look.js without a rarity fails). Drawing a piece
  on the character uses the existing look/character code (do not edit look.js or characters/); a piece is shown in the
  chest reveal as the dog wearing it, not as an abstract icon.
- **S4 Luck rules** (pure, in `logic.js`, tested; `rollChest(state, random)` with an injected random). Base odds common
  70%, rare 25%, magic 5%. Fairness: a pity counter guarantees at least a rare after 7 chests without one and a magic after
  20 chests without one (the counters reset when the tier drops). A duplicate gives sparkles ("brillos": 1 common, 3 rare, 6
  magic); every 5 brillos auto-convert into 1 chest ticket (the conversion is shown). While some pieces are missing, a
  roll prefers an unowned piece of the rolled rarity (a duplicate only when that rarity is fully owned). Never soft-locks:
  a runway show is always playable and always pays at least 1 ticket, so tickets never run out for good.
- **S5 Runway** (pure, tested). 6 themes (for example fiesta, playa, nieve, jardín, noche, arcoíris) each with `likes` per
  slot (lists of option ids). Score of a look = per filled non-default slot: +2 if it matches the theme, +1 for rare, +2
  for magic; +2 when all four slots hold non-default pieces. Stars: score >= 9 -> 3, >= 5 -> 2, else 1 (tickets =
  stars). Tests: with the full collection every theme can reach 3 stars; with only the defaults every theme gives 1 star;
  the score is deterministic.
- **S6 Persistence.** Own save in `localStorage` under `barbie-games-closet`: `{ v: 1, owned: [...], tickets, brillos,
  pityRare, pityMagic, stars: { theme: n }, dog }`, validated on read (unknown ids dropped, numbers clamped to sane
  ranges, wrong shape = fresh save), memory fallback when storage is blocked (same pattern as `favorites.js`/`look.js`).
  New player starts with 5 tickets. A "Borrar progreso" action needs two taps (confirm). It does not touch the shared look
  of the other games, except an optional button "Usar este look en todos los juegos" ONLY if `look.js` already exports a
  simple saver; skip it otherwise and say so.
- **S7 Screens and controls.** Three views with a tab bar (Cofres | Colección | Pasarela): (a) Chests: 3 chests on a
  shelf, ticket and brillos counters, a pity bar for the next guaranteed rare, tap a chest (or Enter) to open it, a reveal
  with the rarity effect and the dog wearing the piece, "Equipar" shortcut; (b) Collection: grid by slot, owned pieces
  with a rarity border, unowned as silhouettes with a "?" and the odds hint, progress "9/15"; (c) Runway: theme card with
  its likes shown as small hints, four slot pickers (previous/next or tap the piece) from owned pieces, "Desfilar", a result
  with stars and tickets earned, then the next theme. Touch first: every control >= 44 CSS px at the current scale (use
  the `touchSize` pattern), no keyboard needed, plus keyboard (arrows, Enter, Tab-less: same as other games). Text that
  names keys has a `<key>Touch` variant shown through `src/game/input-mode.js`.
- **S8 Page contract (same as the other 7 games).** `#game` container with `data-strings`, poster launcher (dynamic import
  of `game/style-chests/main.js`), `bindPause`/`sync` from `src/game/pause.js` (pause freezes animations; the menus stay
  readable), fullscreen, controls strip and the `controls` and `controlsTouch` paragraph, HUD clear of the page buttons via
  `src/game/safe-area.js`, shared helpers `src/game/feel.js` (easing, trauma, hit-stop, `reducedMotion()`), reduced motion
  (no shake or flash, instant reveal), CSP intact (no inline script, no `data:` images), nothing flashes more than 3 times a
  second, strings in `src/game/style-chests/strings.js` in es and en with parity tests, `*Touch` strings naming no keys.
- **S9 Feel and performance.** Chest opening: anticipation (squash), lid pop with `easeOutBack`, a burst by rarity (magic
  gets a longer sparkle shower, never a full-screen flash), floating "+n brillos" on duplicates, a count-up on tickets, the
  pity bar filling smoothly. Static layers (shelf, backdrop, chest sprites per rarity, slot frames) pre-rendered once; no
  gradient created per frame in the draw loop.
- **S10 Registration and docs.** Add the slug to `src/game/registry.js` (the game becomes the 8th), a cover
  `src/assets/covers/style-chests.png` (224x140, a screenshot of the game rendered by headless Chrome), the home card and
  play page strings, and update every test and doc that counts the original games (tests pin "7"; README; the demo
  artboards under `design/` mention 7 and are refreshed by the parent later). Conventional Commits, tests with the behavior.

## Tasks

- [x] T29 (S3-S6) Pure rules, data and save: `src/game/style-chests/{data,logic,save}.js` + `test/style-chests.test.js`. Commit: 7a92d83
- [x] T30 (S7-S10) The game: `main.js` (canvas, three views, reveal effects), `strings.js`, registry, cover, page strings, count updates. Commit: dd48698, 04c1ed4, 78a8cad, a4bf2c7
- [x] T31 Parent verification in headless Chrome (desktop, phone portrait and landscape, touch, reduced motion), design tour and README, merge. Commit: 0cff38c

## Log

- L1 (user): "con la nueva skill de game, hazme un juego pripio de vestimenta y luck"
- L2 (answers): luck = both look and chance; format = chests and collection.
- L3 (evidence): look options in src/game/look.js:6-11; registry in src/game/registry.js (6 slugs + Rainbow Paws separate);
  games are added per `odd/tasks/original-minigames.md`; shared modules available: feel.js, safe-area.js, input-mode.js,
  pause.js; a game's main.js exposes nothing, it runs `start()` at import; the poster launcher imports it dynamically.
- L4 (T29 result): rules, data, save and 24 tests; the worker wrote code before tests (no RED run), 463 tests pass. A 2000-chest simulation completes the collection (15/15). Effective rates with the pity guarantee are about rare 26% and magic 8-9%, above the nominal 70/25/5: the in-game odds text must say 'probabilidades base' and mention the guarantee. First worker launch failed because Homebrew bumped node to 26.15.1_1 and the harness kept the old path; a symlink /opt/homebrew/Cellar/node/26.15.1 -> 26.15.1_1 was created with the user's OK (remove it later).
- L5 (T30 result): canvas game with select-dog, chests, collection, runway, own save; 481 tests; the worker read only the first ~2.5 KB of each skill file and ran a mock-context script (no pixels).
- L6 (T31 verification, headless Chrome via CDP on a clean worktree build, no console errors in any run): desktop select, chests (3 chests, pity bar, counters), reveal with the dog wearing the piece, collection (silhouettes with '?', progress, base odds and the pity note), runway, a show (1 star, +1 ticket, save written), 'Ir a la Pasarela' when out of tickets (no soft-lock), landscape phone with touch, portrait phone with touch wording, reduced motion (reveal appears at once).
- L7 (defects found by running it): (1) on desktop the page controls strip (an overlay over the bottom of the canvas) covered Desfilar, Cambiar de perro and Borrar progreso: fixed with a measured bottom reserve (`reservedBottom`, `measureReserveBottom` in safe-area.js, threaded through view.js layouts), 78a8cad; (2) the shelf hint touched the shelf edge: moved; (3) locked pieces showed the rarity twice: now '???', a4bf2c7. Test-harness lessons: pick the dog before clicking tabs; with persistent Chrome profile the save persists between runs; the site CSP blocks injected <style> (use el.style.setProperty); Read of a screenshot may be served from cache, so write each capture to a new filename.
- L8 (not verified): a real phone, a magic reveal by eye, a 3-star show, 'Usar este look en todos los juegos' end to end, fullscreen, the pause overlay of this game. The game has no sound. The demo tour under design/ still says seven games (its generator script lived in /tmp and was lost): not regenerated.

## Loop journal (skill game-loop, effort Overdrive: cap 16 passes; the checkpoint helper needs Python 3.10+, this machine has 3.9.6, so the count lives here)

- Brief: a dress-up and luck game of our own: open chests, collect, build a look, show it on a themed runway. The moment worth showing a friend: opening a chest and seeing your dog wear the new piece; the reason to come back: chase the pieces and 3 stars on every theme.
- Best build so far: P0 baseline, commit db1b2fc. Budget used: 0 of 16.
- Eyes-closed probe (reproducible: simulate with the real rules, never choose a look, open a chest whenever possible): 500 of 500 runs got all 15 pieces, median 47 taps (fastest 25, slowest 75), 29 chests and 20 shows on average. Cause: a runway show always pays >= 1 ticket and costs nothing, so tickets are free and infinite; dressing up has no effect on progress; the 3 chests are identical (no decision); nothing explains why a look earns its stars; no sound; the collection is exhausted in about two minutes.
- Backlog, most consequential first: P1 economy (shows pay stars-1, first show per theme guaranteed >= 1, free ticket every 2 minutes up to 3 so nobody is stuck); P2 explain the stars (per-slot breakdown on the result); P3 chest tiers (a real decision: cost vs odds); P4 first-run guidance; P5 sound (synthesized, with a mute); P6 endgame and sets; P7 first-visit hitch when baking portraits; P8 portrait-phone legibility. Re-rank after every replay.

### Pass 1 (economy): KEPT. Budget used: 1 of 16. Best build: d53212f.
- Change: runway tickets are paid only when the player IMPROVES the stars of a theme (milestones 1 star = 1 ticket, 2 = +1, 3 = +2; 24 in total, once); a free ticket every 3 minutes while holding fewer than 3; start with 5. UI: free-ticket countdown, an explanation when a show pays 0.
- Evidence: simulation with the real rules (200 seeded runs): eyes-closed player waits a median of 54 minutes for the 15 pieces (before: free and infinite, 47 taps); a thoughtful player (best owned look per theme) waits a median of 6 minutes. 24 tickets is the hard cap from shows (random-look probe). The first attempt (stars minus 1 per show) was measured, found farmable (2 stars refunded a chest), and replaced inside the same pass.
- Replay in real Chrome: the first replay FOUND A CRASH (`formatClock` used but never imported in main.js; 497 unit tests were green). Fixed, and a static test now checks every game's main.js for names it uses but never imports (it caught the bug when written red first). Second replay: no console errors; no-tickets state shows 'Ticket gratis en 2:56' and the hint; a show that pays 0 explains why.
- Not verified: the real passage of 3 minutes (the countdown reaching 0 in the browser), a phone.
- Newcomer observation that decides pass 2: on the runway nothing says WHY a look gets 1, 2 or 3 stars (the jury's score and thresholds are invisible), so dressing is guessing instead of a feedback loop.

### Pass 2 (live jury meter): KEPT. Budget used: 2 of 16. Best build: a0f826c.
- Change: on the Runway, each slot card shows a check badge and '+n' when its current piece is liked by the theme or adds rarity points; a meter shows the live score with ticks at 5 and 9 (the 2 and 3 star marks) and text 'Jurado: N puntos · M más para K estrellas'; the result shows 'Puntaje N'. Pure `breakdown` checked against `scoreLook` over all 500 combinations of the 6 themes.
- Evidence: replayed in real Chrome (desktop and landscape phone, no console errors). Defaulted look reads 0 points; one liked piece 3 points with the bar filling; a full liked look 14 and the result paid Tickets +4 (0 -> 3 stars, 1+1+2).
- Defect found only in the browser: the layout reserved one text line but the drawing wrote two, so the second line overlapped the bar and the star ticks and the max text was hidden. The first layout test checked only the meter rect. Fixed with a pure `meterGeometry` and a geometry test over all ts, reserves and line counts (a0f826c); re-replayed: one line above the bar on desktop, two lines above it on the phone.
- Not verified: portrait phone, a magic reveal.
- Decision for pass 3: the three chests are identical, so luck has no decision. Make them three tiers with different cost and odds.

### Pass 3 (chest tiers): KEPT. Budget used: 3 of 16. Best build: 01a079b.
- Change: the three chests are tiers: Madera 1 ticket (70/25/5), Plata 2 tickets (0/85/15), Oro 4 tickets (0/50/50); each shows its cost plate and 'Pieza nueva: N%' (exact chance of a new piece); the reveal names the tier; unaffordable chests fade and a tap says 'Te falta N ticket(s)'; the Collection lists the three tiers' base odds and keeps the pity note.
- Evidence: per-tier odds verified by 20000-roll simulations within 3 points; exact `tierValueHint`; replayed in real Chrome (no console errors): tiers distinct, gold cost 4 spent 7 -> 3, a gold reveal gave a magic piece titled 'Cofre de oro', silver spent 2 (3 -> 1) and gave a rare, an unaffordable gold chest faded with 'Te falta 1 ticket'. Pace probes (median simulated minutes): wood-only eyes-closed 42; saver (waits for gold) 66; thoughtful 0.
- Design notes: the free ticket stops at 3, so gold (4) is only reachable with milestone tickets from the runway (gold is the reward for dressing well). A thoughtful player still completes the 15 pieces from the start tickets plus the 24 milestone tickets without waiting (about 35 actions): the content ceiling is the next weakness (endgame pass).
- Not verified: portrait phone, the reveal title position against the dog's ears on a narrow screen.
- Decision for pass 4: the game has no sound; the chest opening (the moment worth showing a friend) is silent.

### Pass 4 (sound): KEPT. Budget used: 4 of 16. Best build: 31fd71e.
- Change: synthesized Web Audio sound (no files): events tap, tab, shake, reveal_common/rare/magic, duplicate, brillos_ticket, star, show_done 1-3 stars, error, meter_tick, equip; a mute button (speaker with a slash) and the key M; the mute is saved in the progress (`muted`, optional); a master gain plus a -6 dB limiter, a 6-voice cap, suspend on pause and on a hidden tab; nothing sounds before the first gesture.
- Evidence (nothing was HEARD): an instrumented Web Audio in real Chrome: no context before a gesture, 1 context after the first click, 10 voices for a rare chest opening (tap 1 + shake 3 + reveal_rare 6), 0 voices added while muted, `suspend` and `resume` on the page pause button, no console errors. A Node report lists every event's duration, voices and peak dB (all <= -11 dB, all freqs 80-4000 Hz, the magic reveal is the longest at 1.57 s).
- Defect found only in the browser: with the new mute button the counters 'Tickets 2' and the brillos icon overlapped. Fixed with a pure `countersGeometry` (shrinks the font, then drops the labels), swept over ts, reserves, languages and values (31fd71e); re-replayed on desktop and the landscape phone: icon plus number, no collisions.
- Not verified: how it sounds, Safari/iOS autoplay unlock, the portrait phone.

### Fresh review after pass 4 (clean start, real controls, plus a simulation). Budget used: 4 of 16.
- Clean start in real Chrome: 5 tickets and 0 pieces; first screen is self-explanatory (three tiers with cost and chance of a new piece); a wood chest gave 1 piece and cost 1 ticket; 'Equipar' leads to the runway with the piece on the dog and a '+1' badge; no console errors. First-run guidance is NOT the weakest part.
- Content ceiling (simulation, 200 runs, thoughtful player, wood chests only, no waiting): 156 of 200 runs own all 15 pieces without waiting for a single free ticket; median 27 chests plus 7 shows (about 34 actions); 15 of the 18 possible stars by then. After that the only sink for tickets is duplicates (brillos back into tickets), so there is nothing left to chase. The first eyes-closed fix (pass 1) solved the 'free infinite' problem but the game is still short for someone who dresses on purpose.
- Minor: 'Tickets +0' is drawn in green.
- Decision pending (a content decision, so the owner picks): how to extend the game after 15/15 and 18/18 stars.

### Pass 5 design (owner chose 'Escenarios'): a 5th collectible kind, 6 runway backdrops. Budget used so far: 4 of 16 (this pass in progress).
- Each of the 6 themes has its own backdrop piece: id `backdrop:<name>` with fiesta -> party, playa -> beach, nieve -> snow, jardin -> garden, noche -> night, arcoiris -> rainbow. The default backdrop `stage` (today's pastel rainbow look) is always owned and gives nothing.
- AUTO-APPLIED (my decision, not a fifth picker: the runway has no room for one on a phone): when the player performs a theme and owns that theme's backdrop, the scene shows behind the dog and adds +3 jury points (a flat scene bonus, additive: the clothing rules, the 4-slot set bonus and the star thresholds 5 and 9 do NOT change, so every old path to 3 stars still works).
- Rarities: garden and beach common, party, snow and night rare, rainbow magic (collection 15 -> 21: 10 common, 8 rare, 3 magic). A chest roll mixes clothes and backdrops in the unowned pool of the rolled rarity.
- Split in two steps: P5a pure rules (data, score, save, probes), P5b drawing and screens (6 baked scenes, Collection row, reveal with the scene, runway scene tag, 'Tickets +0' not green).

### Pass 5, step A (rules): committed. Pure core only; the screens still show 15 clothes.
- Result (200 seeded runs, real rules): collection is now 21 pieces (10 common, 8 rare, 3 magic); eyes-closed median 78 min to own all 21 (min 33, max 114); thoughtful 24 min (31% of eyes-closed); saver 111 min. The ceiling moved: a thoughtful player needs a median of 51 comparable actions (27 chests + 7 shows before: 34), and the runs that finish without waiting for a free ticket fell from 156 of 200 to 31 of 200.
- The scene bonus (+3) is additive; thresholds 5 and 9, the 4-slot set bonus and the milestone payments did not change; every theme still reaches 3 stars with clothes only and with the scene (tested).
- Known mismatch until step B: the Collection header reads n/21 while its grid lists 15 clothes; `isComplete` now also needs the 6 scenes.
- Guard hardened: test/game-imports.test.js now scans every sibling module of each game (it missed sound.js before).

### Pass 5 (backdrops): KEPT. Budget used: 5 of 16. Best build: e533ff1.
- Change: six runway scenes (party, beach, snow, garden, night, rainbow) as a fifth kind of collectible; auto-applied on the runway when owned (+3 jury points, additive); baked lazily one per frame; Collection header by kind and a fifth row of thumbnails; a scene reveal (framed picture, the dog in front) with a 'Ver en la pasarela' shortcut that selects that theme; a padlock pill when the scene is not owned; 'Tickets +0' in the normal ink colour.
- Evidence: the pace moved (200 seeded runs): thoughtful player 34 -> 51 comparable actions, runs finishing without waiting 156 -> 31 of 200, eyes-closed median 78 min, thoughtful 24 min. Real Chrome (no console errors): the Collection row with 3 owned thumbnails, the runway with the party, beach, snow, night, rainbow and garden scenes, the padlock tag on a theme whose scene is not owned, +3 in the live jury, the scene reveal and the shortcut opening 'Jardin' with its scene. Text stays readable over every scene (translucent plates). Zero gradients per steady frame (mock-context count), one bake per frame.
- Defects found along the way: the worker's first run was cut by the quota and left a test file that did not load (continued from the tree, nothing redone); my first replay script clicked the wrong button (harness error, not a game bug).
- Not verified: the portrait phone with the new tag and Collection row, a magic reveal by eye, how the scenes crossfade in motion.

### Final review and hand-over (game-loop). Passes used: 5 of 16, all kept. Best build: e533ff1 (docs on top).
- Why it stops here: the remaining items are things only a person with a device can check (sound heard, a real phone, a magic reveal by eye, the crossfade in motion) or are shared by all eight games (the 16:9 canvas is tiny on a portrait phone: about 352x198 CSS px; the page already shows 'Girá el teléfono' and offers fullscreen). More passes on this game would be guesses.
- The five finish checks, on the same build: PLAY: a clean start with ordinary controls (5 tickets, 0 pieces) through select, a wood chest, 'Equipar', a runway show and its result. REPLAY: opened more chests and ran more shows, 'Seguir' and 'Siguiente tema' flows, reload keeps the save. PRESENTATION: checked at 1280x800, 844x390 and 390x844; the six scenes stay readable under translucent plates; portrait text is small (limit above). CHALLENGE: simulated eyes-closed (median 78 min for 21 pieces, was 'free and infinite, 47 taps') against a thoughtful player (24 min, 51 comparable actions, 31 of 200 runs without waiting). HEALTH: 573 tests, build of 316 pages, no console errors in any replay, a static guard against names used but never imported in every game.
- What each pass changed (all measured or replayed): P1 economy (tickets from milestones plus a slow free refill), P2 live jury meter (why a look earns its stars), P3 chest tiers (a real decision for luck), P4 synthesized sound and a mute, P5 six backdrops (the content ceiling).
- Defects found only by running it in a real browser, all fixed: formatClock never imported (a crash on every frame), the jury meter text drawn over its bar, counters overlapping the mute button, plus two earlier ones (strip over the bottom buttons, locked pieces showing the rarity twice). Each got a pure geometry or static test so it cannot return unnoticed.
- Owner decisions taken for them (tell them): scenes auto-apply instead of a fifth picker; 'Escenarios' chosen by the owner; the free ticket stops at 3 so gold chests (4 tickets) are reachable only through runway milestone tickets.
- Open and not done: demo tour under design/ still says seven games (its generator script was lost with /tmp); symlink /opt/homebrew/Cellar/node/26.15.1 created for the worker harness; nothing is published.
