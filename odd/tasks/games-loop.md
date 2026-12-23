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

## Tasks

- [x] P1 (S2) Cloud Glide: hover until the first press, gaps close by stage (240, 205, 170), a stage gives a heart back. Route: inline
- [x] P2 (S2) Pet Home: a pet that just arrived is awake and wants every care. Route: inline
- [x] Base (S5-S7) end-guard.js, records.js, sound.js, `sound` action on the pause card. Route: inline
- [ ] P3 (S5), P4 (S6), P5 (S7), P6 (S8), P7 (S9). Route: four writers in parallel, disjoint surfaces
  - [ ] A Rainbow Paws and Cloud Glide
  - [ ] B Color Workshop and Crystal Memory
  - [ ] C Paw Valley and Paw Wardrobe
  - [ ] D Rainbow Beat and Kart Racer
- [ ] P8 the worst thing found on the replay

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
