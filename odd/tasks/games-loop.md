# Improvement loop over the original games

Play, find the worst moment, fix it, replay, repeat. Skill `game-loop`, Arcade effort: up to 8 passes. Branch `feat/games-loop`
from `main` (3fd1b3e). Local work-unit commits; push is the user's decision. Tests: `node --test`; build: `node scripts/build.js`.

## Specs

- **S1 Request.** Verbatim (L1): "explora los juegos propios y arranca una recirsividad para mejorarlos". The ten original games.
- **S2 Loop rules** (from the skill). One pass is one change tried and replayed in a real Chrome. Broken play and lost progress go
  first. A pass that makes things worse is reverted and still counts. Stop at 8 passes or when little is left worth changing.
- **S3 Keep.** Engine, art, saves (an old save still opens), es/en strings, touch wording, pause, fullscreen, reduced motion, CSP.
- **S4 Evidence.** Each pass notes what was seen before and after, and what could not be checked.

## Tasks

- [x] P1 (S2) Cloud Glide: hover until the first press, gaps close by stage (240, 205, 170), a stage gives a heart back. Route: inline
- [x] P2 (S2) Pet Home: a pet that just arrived is awake and wants every care. Route: inline
- [ ] P3-P8 chosen from the audit and the replays, one at a time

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
