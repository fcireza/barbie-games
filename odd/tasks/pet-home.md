# Casa de Patitas: a persistent, real-time virtual pet

Ninth original game of Patitas Pixel. Branch `feat/pet-home`, STACKED on `feat/style-chests` (it reads that game's save to dress the
pet; publish style-chests first). Commits stay local until the user asks for a push. Read until `## Log`.

## Specs

- **S1 Request.** Verbatim (L1, L2): "se te ocurre algun tipo de juego nuevo? que sea persistente continuo? con personaje mas realista"
  and, after the options, "En conjunto con la Skill hagamos la recomendada, y anotate que debi las fotos para hacerlo mas realista".
  The recommended option was: a virtual pet that lives in a house in REAL TIME (needs keep changing while the page is closed),
  that grows by stages, wears the clothes of Style Chests and uses its scenes as rooms. Skill: `game-loop` leads (effort Arcade,
  up to 8 passes, unless the user raises it), with `survival-crafting` (needs model), `save-systems` (offline catch-up),
  `game-ai` (pet behaviour), `game-feel`, `game-ui-ux`, `input-systems`, `game-visuals`, `audio-design`, `performance-optimization`.
- **S2 Concept.** "Casa de Patitas" (es) / "Paw Home" (en), slug `pet-home`, canvas 960x540 like the other games. One pet, the player's
  dog (Barbie, Lula or Milo), lives with the player across visits. Real clock: every need changes with real time; on return the game
  catches up using the stored timestamp and tells what happened while the player was away. A kid game: the pet NEVER gets sick or
  dies, it only becomes sad and asks for attention (gentle/buff model of `survival-crafting`, no punishment).
- **S3 Needs (pure, injected clock).** Five needs 0-100: Comida (food), Juego (play), Sueno (sleep), Bano (clean), Carino (affection).
  Awake decay per real hour so that a full need lasts about: food 10 h, play 8 h, clean 24 h, affection 12 h; sleep decays 100 -> 0 in about
  16 h awake. A need never goes below a FLOOR of 10 and warnings show at <= 30 (never a number going to zero, no failure state). Offline
  catch-up applies at most 24 h of decay per return (a week away is no worse than a day). While the pet SLEEPS, sleep refills (about 8 h to
  full) and the others decay at 25% speed. Mood is derived: feliz (all >= 60), contenta (all >= 35), tristona (any <= 30), dormida (asleep).
- **S4 Day and night.** The local clock decides: 22:00-07:00 the pet is asleep (a tap wakes it: it complains and sleep refill stops until
  it is put back to bed; waking it at night costs affection), the room dims by the hour. All times come from an injected clock in logic.
- **S5 Care actions (pure).** `feed(state, now)`, `play(state, now)`, `pet(state, now)` (affection), `wash(state, now)`, `toBed`/`wake`.
  Each restores its need by a fixed amount and cannot overfill (refuses with a reason when the need is above 85: "no tiene hambre") and
  has a short cooldown so tapping fast does not farm. Each successful action gives 1 corazon (heart); hearts are the only currency
  (slice 1 only counts them, a later pass spends them on food variety and toys).
- **S6 Growth.** Stages cachorra (0-2 care days), joven (3-9), adulta (10+). A care day = a local calendar day with at least 4 successful
  care actions. Never regresses. The stage changes the pet's drawn size and unlocks nothing in slice 1.
- **S7 Save.** Own save `barbie-games-pet` in localStorage: `{ v: 1, dog, name, needs, asleep, sleepSince, lastSeen, bornAt, careDays: [dayKey...],
  hearts, ... }` validated on read (wrong shape or version -> a fresh pet, unknown dog -> barbie, numbers clamped, `lastSeen` in the future
  clamped to now, cooldowns dropped), memory fallback when storage is blocked (same pattern as the other saves). "Adoptar otra perrita"
  (reset) needs two taps.
- **S8 Rooms and interactions (touch first).** Four rooms with a bottom room bar: Sala (play), Cocina (feed), Bano (wash), Dormitorio
  (sleep). Slice 1 delivers Sala and Cocina; every room is added without changing the contract. Drag over the pet = pet it; tap the bowl =
  feed; tap the ball = throw, the pet fetches; drag the sponge = wash; tap the lamp = bed. All >= 44 CSS px, plus keyboard (arrows between
  rooms, Enter acts) with `<key>Touch` strings via `src/game/input-mode.js`. Text never names keys on touch.
- **S9 Art slot (for the photos the user still owes).** The pet is drawn through `src/game/pet-home/rig.js`: `drawPet(ctx, { dog, look, pose, t,
  stage, mood }, x, y, r)` with poses idle, eat, sleep, happy, sad, wash, play. Today it composes the existing character factory (do not edit
  `dog.js`/`characters/`) with transforms (breathing, ear and tail motion where the factory allows it, eyes closed when asleep via an overlay)
  and the clothes of the Style Chests save (`barbie-games-closet`, read only: any owned piece, the default look otherwise). When the user sends
  photos this file is replaced by a layered photo-cutout rig; nothing else changes. Keep the interface small and document it in the header.
- **S10 Page contract (same as the other games).** `#game` container with `data-strings`, poster launcher (dynamic import of
  `game/pet-home/main.js`), `bindPause`/`sync`, fullscreen, controls strip and the `controls`/`controlsTouch` paragraph, HUD clear of the
  page buttons via `src/game/safe-area.js` (top-right AND bottom), `src/game/feel.js`, `reducedMotion()`, CSP intact (no inline script, no
  `data:` images), no flash over 3 per second, strings in `src/game/pet-home/strings.js` es and en with parity tests, registered as the 9th
  original game in `src/game/registry.js` with a cover, home card, play page strings, and every test or doc that counts the games updated.
  Pause freezes animations AND the pet's clock (a paused page must not silently age the pet beyond real time: the clock is real, pause only
  stops drawing and input; real time still counts, document it).
- **S11 Quality bars.** A static guard test already forbids unimported names in any game main.js. Layout in pure functions with geometry sweeps
  (ts 44/60/118, right 0/120/380, bottom 0/20/28). Every pure rule is tested before it is drawn. Real Chrome verification is mandatory (CDP,
  the harness lives in /tmp and may need to be rebuilt); simulations with an injected clock prove the pacing.

## Tasks

- [x] T32 (S3-S7) Pure rules, clock catch-up, growth, save and pacing simulations: `src/game/pet-home/{data,logic,save}.js` + `test/pet-home.test.js`. Commit: 710b00f
- [x] T33 (S8-S10) First playable slice: canvas game with Sala and Cocina, the pet through `rig.js`, needs HUD, feed and pet interactions, the offline summary, registration as the 9th game. Commit: e3d099c, de4f451
- [ ] T34 (loop) game-loop passes (Arcade, up to 8): play, find the weakest part, change, replay; journal below. Commit: -
- [x] T36 (loop pass 1) Behaviour state machine so the pet lives: `behavior.js`, rig poses, floor rectangle. Commit: 91cf8a2
- [x] T37 (loop pass 2) Hearts shop that decorates the house: `shop.js`, optional `owned` in the save, shop panel, props per room. Commit: cd9b45e + plant preview fix
- [x] T38 (loop pass 3) Synthesized sound with a mute, like Style Chests: `sound.js`, hooks in main.js. Commit: fbe596b
- [x] T39 (loop pass 4) Daily gift with a streak (hearts), once per local day: `gift.js`, optional `giftDay` in the save, a visible gift on arrival. No cross-game write (the Style Chests ticket idea is dropped: it would write another game's save). Commit: 9e097e7
- [x] T35 Bano and Dormitorio rooms (the clean need was unrecoverable), gendered Spanish for Milo, a cancel on the adoption pick, 4-room bar layout. Commit: 0b70a79

## Log

- L1 (user): "se te ocurre algun tipo de juego nuevo? que sea persistente continuo? con personaje mas realista"
- L2 (user): "En conjunto con la Skill hagamos la recomendada, y anotate que debi las fotos para hacerlo mas realista"
- L3 (evidence): the needs model is `survival-crafting` 'Buff/gentle' with floors and warnings at 25-30%; needs must tick on the game clock, not per frame; Style Chests already has an injected-clock refill (`refill`, `nextFreeIn` in src/game/style-chests/logic.js) and a validated save (src/game/style-chests/save.js) to copy; the wardrobe pieces are the ids in `barbie-games-closet` (`owned: ['bow:violet', ...]`); the earlier pending item about realistic dogs is Engram #530 (photos still not received).
- L4 (owed by the user): photos of Barbie, Lula and Milo (front and side, good light, plain background if possible, distinctive traits), and OK to use them on a public site.
- L5 (T32 result): 38 pure tests, 611 in the repo; the worker wrote code before some tests. PACING measured with an injected clock: a fresh pet at 12:00 with no care gets its first warning after 7.78 h (play). Awake decay per hour (rev 2, owner): food 8, play 9, sleep 4.4, clean 3, love 6; actions feed +50, play +45 (costs sleep 6, food 3), pet +35, wash +70.
- L6 (design finding, owner's first numbers were wrong): with the first numbers (play 12.5/h, sleep 6.25/h) a diligent player met a sad pet at every 15:00 visit and spent 17.5 actions a day, exactly the 'needs feel like chores' failure of survival-crafting. Retuned. Even then a LAZY policy (act only below 50) leaves the pet at the floor at the next visit: a need left near 50 at 08:00 loses 56-63 points by 15:00. The constants stay; the screen must warn EARLY. Adopted policies (both give 0 sad visits of 39 over 14 days): lazy = act on needs below 70 and nap when sleep < 70, 9.2 actions a day; diligent = act below 85, nap < 60, 12.6 a day; both reach 'joven' at day 3 and 'adulta' at day 10. Neglect: 3 days away leaves food, play and love at the floor 10 and the mood sad; 5 actions bring it back to 'contenta'. 100 feed attempts in a minute give 2 successes.
- L7 (decisions to keep in the screen): a 'pronto' tier between 30 and 60 (yellow) so the player acts before the pet is sad; the 24 h catch-up simulates the LAST 24 h before now (so the day/night phase is right on return); a pet put to bed by day wakes by itself when sleep is full; waking by day (a nap) is free, waking at night costs 10 love.
- L8 (T33 verification, real Chrome with a controllable clock: Date.now = real + window.__off): first visit pick, home, catch-up after 6 h absent exact (food 52, play 46, love 64 with decay 8, 9, 6 per hour), drag over the pet +35 love and +1 heart, a feed in the Cocina +50 food and +1 heart, the immediate second feed refused (full), +14 h in the page ticks on its own (slept the night, woke at 09:00 with food and play at the floor 10, mood tristona, summary 'Mientras no estabas: durmio 9 h, tiene hambre'), the 'pronto' tier (yellow) and 'warn' tier (orange with !) and a dot on the room buttons marking where a need is, at 23:10 the pet is asleep (dim room, closed eyes, Zs, 'Esta durmiendo'), the first tap warns and the second wakes her (love 43 -> 33, awakeOverride true). No console errors.
- L9 (defects and gaps seen): (1) the clean need can never be restored in slice 1 (no bath), so the pet ends permanently sad after about 1.4 days: THE blocking defect; (2) Spanish uses feminine forms for Milo ('cachorra', 'dormida') though Milo is a male dog; (3) the adoption reset has no cancel on the pick screen; (4) my first replay clicks missed the bowl and the pet (harness aim, not bugs: the bowl is at about x 0.34, y 0.78 of the canvas in the Cocina).
- L10 (T35 result and verification, real Chrome, controllable clock): the blocking defect is fixed and checked by doing it. WASH by dragging the sponge over the pet: clean 20 -> 90 (+70), +1 heart, bubbles and sparkles; a second wash is refused at once ('Ya esta limpia'). NAP by tapping the lamp: asleep, and one hour later sleep 35 -> 47 (+12, the rule is 12.5 per hour) while the other needs decay at a quarter speed (clean 90 -> 89). The four-room bar (Sala, Cocina, Bano, Dormitorio) shows icons with labels when there is room and icons only on a phone, each with a dot (yellow 'pronto', orange 'warn') for the need that lives in that room. Milo reads in masculine Spanish ('cachorro, triston, dormido', 'Adoptar otro perrito'), the English is neutral. The adoption pick has a 'Volver' only when a pet exists. Phone (844x390 and 390x844, touch): the page text under the game is the touch wording, the canvas is about 396x223 and 352x198 CSS px. No console errors in any run. 677 tests.
- L11 (cover): real screenshot of the living room (224x140, 26 KB), cropped from the left so the needs panel is whole.
- L12 (what is NOT done): the game-loop improvement passes (only the defects of the slice were fixed); sound; a use for the hearts (a shop for food variety and toys); the pet wandering by itself; a daily gift that could give a free ticket in Style Chests; an export/import code to move the pet to another device; the realistic art (the photos are owed by the user, rig.js is the art slot). Pronouns and moods are per dog gender now.
- L13 (harness lessons): a leftover headless Chrome from the previous run keeps the debug port busy ('connection refused' on 9334): `pkill -f remote-debugging-port=9334` and delete the profile folder first. Aim clicks from a screenshot, not from guesses (my first feed and wake attempts missed the bowl and the pet). Override `Date.now` with an offset in the page to travel in time, and `await import('/game/pet-home/logic.js')` from the page to seed a save.

## Loop journal (skill game-loop, effort Arcade: cap 8 passes; the checkpoint helper needs Python 3.10+, this machine has 3.9.6, so the count lives here)

- Branch `feat/pet-home-loop` from main (fb57067, published as v0.13.0). Budget used: 0 of 8.
- Brief: a persistent real-time pet the player visits a few times a day. The moment worth showing a friend: the pet alive in her house (wandering, running to the bowl when hungry, curling up in bed at night). The reason to come back: care for her, watch her grow, and make her house and wardrobe your own with hearts.
- Fresh review of the first version (real Chrome, a controllable clock, simulations): needs, catch-up, rooms, night and phone all work. WEAKEST, by consequence: (1) she is a statue: only a breathing wobble, never moves, never reacts, so a visit feels like a dashboard, not a pet; (2) hearts are counted and useless: nothing to spend them on, so nothing pulls the player back beyond chores; (3) no sound at all; (4) minor: the stage (cachorra, joven, adulta) changes only her size; the name cannot be chosen; the pet lives on one device.
- Backlog, most consequential first: P1 life (a behaviour state machine: wander, rest, run to the bowl or the ball when she needs it, look at the finger, greet); P2 hearts shop (food variety, toys, room decor, saved in the pet save as optional fields); P3 sound (synthesized, with a mute, like Style Chests); P4 a daily gift and streak (and a free Style Chests ticket); P5 name the pet; P6 export and import a code to move the pet to another device; P7 growth unlocks (tricks when adulta); P8 final review. Re-rank after every replay; stop earlier if a fresh review finds little left.

### Pass 1 (kept): she lives (P1)
- Change: `behavior.js` state machine (idle, wander, rest, seek, follow, greet, sleepSpot), rig poses walk/beg/rest + facing + gaze, floor rectangle and hit-tests at her moving position. 699 tests (+22).
- Replay (real Chrome, page clock forced to 14:00 because at night she sleeps by schedule): Sala, she moved and changed facing between frames; hungry Cocina, she walks to the bowl and waits beside it (tail against the bowl: the body is kept clear of the object by design, and a try to move her closer broke 5 layout tests, so it was reverted); a tap on empty floor makes her trot there; no console errors.
- Simulation: 66% of time idle or resting (calm), about 4.8 direction flips a minute, 5-6 s to the bowl from far.
- Budget used: 1 of 8. Next: P2 hearts shop.

### Pass 2 (kept): hearts shop (P2)
- Change: `shop.js` (12 decor items, 3 per room, prices 6/12/24 after the economy simulation: all 12 in 11-18 days, never more than 3 days without a purchase), optional `owned` in the save (VERSION stays 1; the exact v0.13.0 save shape loads; adopting another pet keeps the house but not the hearts), bag button + panel (keys S, arrows, Enter, Esc; touch targets >= ts), props drawn in each room, hint with the next goal, green dot when something is affordable. 720 tests (+21).
- Replay (real Chrome, clock at 14:00): the panel opens, two purchases took hearts 20 -> 2, props appeared in the Sala, the save held `owned`, no console errors. Defect found and fixed: the plant preview overflowed its card by half its height (leaves painted above the rect); all 12 cards re-checked visually in the four rooms.
- Not verified: a real phone, the panel at 320 px wide (covered by the layout sweep tests only).
- Budget used: 2 of 8. Next: P3 sound.

### Pass 3 (kept): sound (P3)
- Change: `sound.js` (13 cues as data, sine/triangle only, master 0.18, 4 voices max, per-cue throttles, nothing while muted, paused or hidden, resume on the first gesture), speaker button + key M, mute saved under its own key `barbie-games-pet-sound` (the pet save is untouched). 730 tests (+10).
- Replay (real Chrome, AudioContext wrapped to count nodes): 0 contexts before any gesture; 1 context and 2 oscillators after the first key (greeting); 6 after a feed; M saved `{"muted":true}` and 0 oscillators were created while muted; M again saved `{"muted":false}` and sound resumed; no console errors.
- NOT verified: how it sounds (nobody listened: levels, the 110 Hz purr on small speakers), the speaker position at narrow widths in a browser, and the speaker is covered by the shop panel while it is open (M still works).
- Budget used: 3 of 8. Next: P4 daily gift.

### Pass 4 (kept): daily gift (P4)
- Change: `gift.js` (one claim per local day, soft streak: a missed day halves it, never below 1), hearts 3,3,4,4,4,4,10 then repeating (tuned down from 3..7 + 10 after the economy script showed 77% of care hearts on a perfect streak; now about 23-44% extra at streak 1-3), optional `gift` in the save (VERSION 1; old shapes load), a present button only when ready, key G, bubble '+N, racha K', no auto-claim, no cross-game write (the Style Chests ticket idea was dropped on purpose). 753 tests (+23).
- Replay (real Chrome, page clock moved by whole days): day 0 claim -> hearts 3, streak 1; a second tap changed nothing; next day -> 6, streak 2; after 3 missed days -> 9, streak 1 (halved from 2). Screens: present ready, bubble '+3, racha 1', pet happy; no console errors.
- NOT verified: a phone size, the bubble over wall props, nobody heard the cues.
- Budget used: 4 of 8. Remaining backlog (optional): P5 name the pet, P6 export/import code, P7 growth unlocks, P8 final review.
