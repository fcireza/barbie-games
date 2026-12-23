# Improvement loop over the original games

Play, find the worst moment, fix it, replay, repeat. Skill `game-loop`, Arcade effort: up to 8 passes. Branch `feat/games-loop`
from `main` (3fd1b3e). Local work-unit commits; push is the user's decision. Tests: `node --test`; build: `node scripts/build.js`.

## Specs

- **S1 Request.** Verbatim (L1): "explora los juegos propios y arranca una recirsividad para mejorarlos". The ten original games.
- **S2 Loop rules** (from the skill). One pass is one change tried and replayed in a real Chrome. Broken play and lost progress go
  first. A pass that makes things worse is reverted and still counts. Stop at 8 passes or when little is left worth changing.
- **S3 Keep.** Engine, art, saves (an old save still opens), es/en strings, touch wording, pause, fullscreen, reduced motion, CSP.
- **S4 Evidence.** Each pass notes what was seen before and after, and what could not be checked.
- **S5 End screens** (P3). The press that ends a run never skips its result: every result, stage, level, board or win screen
  ignores taps, keys and gamepad for `END_GUARD_S` (0.7 s) with `src/game/end-guard.js`. Games: Rainbow Paws, Cloud Glide,
  Color Workshop, Crystal Memory, Paw Valley, Rainbow Beat, Kart Racer. The pause card's Restart and Menu are never blocked.
- **S6 Sound** (P4). Rainbow Paws, Cloud Glide, Color Workshop, Crystal Memory, Paw Valley and Paw Wardrobe use
  `src/game/sound.js` and pass it to `bindPause({ sound })`, so the pause card shows "Sonido: si/no". Sound follows what the rules
  report, never the press alone, and never carries information alone. A sound per event, none per frame. One event, one sound:
  when a run ends, only the end sound plays.
- **S7 Records** (P5). `src/game/records.js`. Rainbow Paws: `score` (higher). Color Workshop: `stars` (higher). Crystal Memory:
  `stars` total of the three boards (higher). Paw Valley: `seconds` of play (lower). Rainbow Beat: per song, `<songId>-score` and
  `<songId>-stars` (higher), shown on the song cards. The result screen shows the best, and "new record" only when `isNew`.
  Cloud Glide keeps its own key and says "new record" too. Finished runs only; Rainbow Paws counts game over as finished.
- **S8 Rainbow Beat** (P6). A press on a lane with no note in its window counts as `extra` and breaks the combo. Three stars need
  no miss and extras up to 10 % of the notes; two stars need the ratio of today and extras up to 50 %. Passing the song does not
  change. The mute is saved under `MUTED_KEY` of `sound.js`.
- **S9 Kart Racer** (P7). A race saves its time in any place, not only the first. The soft wall and the bumps slow a kart the same
  at 30, 60 and 120 fps (today's feel at 60 fps is the reference).
- **S10 Unit A.** Rainbow Paws (`src/game/main.js`, `logic.js`, `scenes.js`, strings in `src/catalog/strings.js`) and Cloud Glide.
  Sounds: pick on choosing a dog, collect with a streak (catches or stars since the last hit), hit, stage on a finished level or
  stage, win, lose, record. Rainbow Paws record on won and gameover. Cloud Glide "new record" when the run beat a non-zero best.
- **S11 Unit B.** Color Workshop: pick, step on a drop and on emptying, match (streak) on a right mix, miss on a wrong one, win,
  record; also a `mistakes` record (lower), shown on the win card if it fits. Crystal Memory: pick, step on a card, match (the
  game's streak), miss, stage on boardDone, win, record; also a `moves` record, total of the three boards (lower).
  Fairness: `FLIP_BACK_DELAY` 0.8 s starts while the card still turns; make it 1.2 s, and a tap on a third face-down card during
  the wait closes the two open ones at once and turns the tapped one, so no tap is lost and a quick player never waits.
- **S12 Unit C.** Paw Valley: pick, step when a creature talks, collect when an item is picked up or a lantern lit (streak within
  the errand), match when an errand is finished, win, record; time and best as m:ss on the win card, unpaused play time only.
  Readable text: the errand bar, hints, speech and dialogue are 11-15 canvas px; what the player must read becomes at least 18
  (change the layout if five errands do not fit), keeping the safe-area reserve and tap targets, in es and en.
  Paw Wardrobe: pick when an option changes, match on Save, step on Reset; no record. Leaving without Save loses the look: store
  each change as it is made (same keys and format), keep Save as the happy confirmation, check Reset, fix any text that turns wrong.
- **S13 Unit D.** Rainbow Beat keeps its audio engine, mute button and M key; best stars and score on each song card and on the
  result. An extra press shows a soft cue in the lane. Presses before the first note's window or after the last note is resolved
  are not extras. Tests: all four lanes pressed 8 times a second for a whole song stay under 3 stars; a clean run still gets 3.
  Kart Racer: old saved times keep loading and the lowest stays; per-frame damping becomes `factor ** (dt * 60)` (wall 0.92, bumps
  0.97, and any other with the same defect); one second against the wall ends alike at dt 1/30, 1/60 and 1/120.
- **S14 For every unit.** Shared modules are read, not edited. The guard's `update()` runs once a frame after the step. Sounds play
  from `main.js`, never from `logic.js`. Text in es (Rioplatense, voseo) and en ("¡Nuevo récord!" / "New record!"), inside its card,
  at least 18 canvas px (16 in the Kart HUD). A prompt that names a key has its `<key>Touch` twin. No variable shadows the one
  holding `createInputMode()`. Test-first for each rule added; rules not named here do not change.

## Tasks

- [x] P1 (S2) Cloud Glide: hover until the first press, gaps close by stage (240, 205, 170), a stage gives a heart back. Route: inline
- [x] P2 (S2) Pet Home: a pet that just arrived is awake and wants every care. Route: inline
- [x] Base (S5-S7) end-guard.js, records.js, sound.js, `sound` action on the pause card. Route: inline
- [x] P3 (S5), P4 (S6), P5 (S7), P6 (S8), P7 (S9). Route: four writers in parallel, disjoint surfaces
  - [x] A Rainbow Paws and Cloud Glide. Commit: 54394ed
  - [x] B Color Workshop and Crystal Memory. Commit: 07b2b7b
  - [x] C Paw Valley and Paw Wardrobe. Commit: b289b12
  - [x] D Rainbow Beat and Kart Racer. Commits: 5c248de, 9160a99
- [x] P8 Kart Racer: a player who does not steer is led back to the road (`roadHelp`). Route: inline
- [x] P9 (L12) Style Chests and Pet Home: every text of the main screens at 18 canvas units (17 in one button). Route: inline

## Log

- L1 (request, verbatim): "explora los juegos propios y arranca una recirsividad para mejorarlos"
- L2 (baseline): 945/945 tests. Chrome, phone 844x390 with touch: ten games open, zero page errors. A newcomer in Cloud Glide loses
  a heart before reading the hint and is out of hearts about 5 s after picking a pup. A pet adopted at 23:35 arrives asleep and
  says it wakes in about 7 h.
- L3 (P1): RED 2, then 949/949. Same clumsy bot (0.2 s reaction, 35 px aim error, 400 runs): before, 394 of 400 lost in stage 1 and
  30 points on average; after, losses spread 92/158/114 over the stages, 36 wins, 108 points. A bot, not a child. Chrome phone:
  6 s without touching costs nothing; a steady tapper passes the first pillars; retry hovers again.
- L4 (P2): the first session had nothing to do: a new pet had every need at 100 and care is refused over 85 (about 2 h by day; at
  night she also slept until 07:00). Now `ARRIVAL_NEEDS` (food 45, play 50, clean 60, love 60) and awake. Decay and amounts, fixed by
  the owner, are unchanged. RED 6, then green. Chrome at 23:40: awake, the bowl feeds her, one heart.
- L5 (audit, read-only explorer): end screens skipped by the next tap in five games; six games silent; only Cloud Glide and Kart Racer
  keep a best; in Rainbow Beat pressing all four lanes all the time gives 3 stars; its mute is forgotten; Kart Racer saves a time
  only for first place and its wall slows per frame. Flashes of the fast song: low risk (no full-screen flash, 2.2 pulses/s). Karts
  do not cross fences: an invisible wall stops them before.
- L6 (base): RED 4 files, then 964/964.
- L7 (P3-P7 review and replay): Chrome found that choosing a pup made no sound in Rainbow Paws and Cloud Glide (the press changes the
  state between frames, so the per-frame comparison missed it); fixed. Paw Valley played win and record at once; fixed.
- L8 (P8): a player who holds the throttle and never steers, 240 s on each of the six tracks: before, 0.16 to 0.22 laps and 98 % of the
  time on the grass; after, finishes the three laps in 95 to 181 s, always last. Tests cover all six tracks.
- L9 (full replays, Chrome phone 844x390 with touch, zero page errors): Color Workshop, Crystal Memory, Rainbow Beat, Paw Valley and
  Kart Racer played to their result; bests stored. Pressing all lanes all the time: 97 % hits, 893 extras, 1 star. Kart without
  steering: 4th in 1:29.68, time saved. Paw Valley won in 2:16. Two defects of the bigger errand bar found and fixed: its last row was
  cut by the rim, and it covered Olmo's book (moved from tile 13,2 to 13,5; a test keeps the bar clear of everything to find).
- L10 (not checked): the sound by ear (only that notes start), a real phone, a gamepad. Rainbow Paws was not played to its win
  screen, only to game over; Cloud Glide's "new record" card was not seen. Native assess of the range: medium, no review due.
- L11 (close): 8 of 8 passes. 1028/1028 tests. Left for later: small text (12-15 canvas px) in Style Chests and Pet Home.
- L12 (request, verbatim): "sigue y habre el localhost con la direccion de tailscale". Continued with what L11 left. Text drawn in
  Chrome at 844x390, measured by hooking fillText: before, 12 to 16 units in all six screens; after, 18 or more except one button
  at 17. The runway cards grew (`RUNWAY_CARD_H`) to show whole names of what the theme likes. On an upright phone (`ts` over 100)
  the old small sizes stay, for lack of height. 1030/1030 tests.

Risk: item 3 (shared `pause.js`, pause card and page strings): the new action is opt-in and the earlier behaviour keeps its tests.
