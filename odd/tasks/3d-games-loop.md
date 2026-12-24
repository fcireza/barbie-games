# The two 3D games: fair races, a pet with more to do

Improvements proposed after playing and measuring both games. Branch `feat/3d-games-loop` from `main` (dd4b312). Local commits; publishing is
the user's decision. Tests: `node --test`; build: `node scripts/build.js`.

## Specs

- **S1 Request.** Verbatim (L1): "Hazlos todos si", answering the proposal in L2.
- **S2 Difficulty.** Easy, Normal and Hard; Easy at first, remembered. In Easy an ordinary player often wins and rivals wait for whoever is behind.
  Hard is the race of before. Best times of before stay.
- **S3 After a race.** "Race again" and "Choose again". Three rivals, all different animals. No kart seems sad from behind.
- **S4 Drivers.** The pets face where they drive, lean in the bends and turn round to celebrate.
- **S5 Cups.** Three cups of three tracks, points by place, a medal kept per cup.
- **S6 Phones.** Kart Racer starts lighter on a phone.
- **S7 Ball.** The ball is thrown with the finger and the pet brings it back. The owner's decay and amounts do not change.
- **S8 Tricks.** Sit, give the paw and spin are learnt by practice and kept.
- **S9 Visits.** The other pets come to visit and play.
- **S10 Clothes.** Barbie's fleece sweater can be worn; wings can be taken off.
- **S11 Garden.** A fifth room to go for a walk.

## Tasks

- [x] T1 (S2, S3) Difficulty, race again, rivals, happy karts. Route: inline
- [x] T2 (S4, S6) Drivers that face the road, lighter phones. Route: inline
- [x] T3 (S5) Cups. Route: inline
- [x] T4 (S7, S8) Ball and tricks. Route: inline
- [x] T5 (S10) Sweater and no wings. Route: inline
- [x] T6 (S9, S11) Garden and visits. Route: inline
- [x] T7 Full replay, build, docs. Route: inline

## Log

- L1 (request, verbatim): "Hazlos todos si"
- L2 (proposal answered): Karts: difficulty levels with rivals that wait, pets facing forward that lean and celebrate, cups of three tracks with medals,
  race again, no twin rivals, no sad kart, lighter on phones. Casa de Patitas: ball thrown with the finger, tricks, visits of the other pets, sweater
  and no wings, a garden. The question of the players' age stayed open: Easy is the default.
- L3 (measured before): a simulated ordinary player came last in 54 of 54 races; one that drives exactly like the rivals placed 15/14/14/11. A pet
  just adopted takes 4 cares, then none for 43 minutes. Kart Racer about 45 frames a second here, limited by the GPU; Casa de Patitas 60.
- L4 (T1, T3 evidence): the same simulated drivers, 36 races per level: ordinary 21 wins in Easy, 0 in Hard as before; a very clumsy one reaches the podium 20
  times in Easy. Chrome: levels, cups, three races, the table, the medal, race again. The fourth racer is Coco the rabbit of Paw Valley.
- L5 (T2 evidence): Chrome: pets seen from behind in the race, facing the player at the red lights and after a power, the winner twirls. The three driver
  pictures of before weighed 680 kB, the four of now 460 kB. A phone starts at 0.75 of the pixels and a 512 shadow: not measured on a real one.
- L6 (slices): 1 = `7a5143e` levels and cups, 2 = `18e4bb7` drivers. One more per task T4, T5, T6. Delivery shape: decided when publishing.
- L7 (design of T4, decided):
  - Ball. In the Sala the ball is dragged and let go: it flies with the speed of the finger, bounces on the floor and walls and rolls to a stop. The pet runs to
    it, takes it in the mouth and trots back to the ball's place. A tap or Enter still throws it by itself. A throw goes through `act(state, 'play')` when that is
    allowed (points and heart as today). When it is refused (full, cooldown) and she is awake, she still fetches, for fun: no points, no heart, no needs, no refusal
    message. Asleep: refused as today. Reduced motion: as today.
  - Tricks. `sit`, `paw`, `spin`, each learnt after 5 practices, kept in the save as the optional field `tricks` { sit, paw, spin } (0..5), VERSION stays 1, an
    old save reads as zeros. They belong to the pet: `adopt` starts again. Practising never changes needs or cooldowns; learning one gives 3 hearts once. While
    learning she sometimes does something else or tilts her head (a funny try), and the practice still counts. Learnt: she always does it, happy.
    Asked with a treat jar on the free left side of the Sala floor that opens three big buttons with stars of progress, or with keys 1, 2, 3.
  - The poses come from the 3D models: new cells in the sheets of the three dogs (standing, giving the paw, turning round), not squashed drawings.
- L8 (T4 evidence): 1087 tests pass. Chrome at 1200x800 (mouse) and 844x390 (touch): thrown, chased, carried back at the mouth; a refused throw changes nothing;
  the three tricks, learning one, asleep, reduced motion. Not checked: a real finger, sound by ear, another tab in the middle of a fetch.
- L9 (design of T5, decided): two new choices of the shared look (look.js), free from the start in every wardrobe (nothing to unlock), for the three dogs; the default
  looks and every saved look stay. `wings: 'none'`: no wings anywhere. `accessory: 'sweater'`: the owner's pink fleece sweater of the 3D model (`sweater: true` in
  model.js). Drawn dogs get it drawn on the body (dog.js). In Paw Home and Kart Racer it is part of the picture: a second sheet per dog with the sweater
  (`<dog>-sweater.webp`, `drive-<dog>-sweater.webp`), loaded only when it is worn; until it arrives she shows without it. Same cells and numbers as the plain sheet.
- L10 (design of T6, decided):
  - Garden: fifth room `jardin`, last in the bar ("Jardín" / "Garden"), one screen, painted like the others (rooms.js), with the sky of the real hour (day, sunset, night
    with the same night tint and small lights). She strolls and trots where the floor is tapped, as in the Sala. A butterfly flies about by day: tapped, she runs after it.
  - Its object is a watering can (right side, Enter or tap). Watering grows the flower bed once per local day: three waterings make one flower bloom, up to seven flowers;
    kept in the save as the optional `garden` { day, water } (0..21), VERSION stays 1, an old save reads as an empty bed. It is the player's, like the house: `adopt` keeps
    it. No hearts, no needs. A second watering on the same day says the flowers already drank today. Asleep: watering works (it is the player who waters).
  - Visits: every day from 10:00 to 19:00 local one of the two other dogs is in the garden, alternating by the local day (pure function of the day, nothing saved). It wears
    its own look and strolls with the same behaviour machine. The two greet when she comes in, and now and then sit side by side. Tapping the visitor: they run round
    together and hop; it is a play through `act(state, 'play')` when allowed (points and heart as today), only fun when refused, nothing while she sleeps. The room button
    shows a small paw while there is a visitor. Reduced motion: both stand side by side, still.
  - The garden has no shop items; the shop button there says so and stays closed. No warning dot of its own.
- L11 (T5 evidence): 1096 tests pass. Chrome at both sizes: the three dogs in Paw Home with sweater and no wings in every pose, Barbie in a race and on the podium, both
  wardrobes, Rainbow Paws. The sweater pictures (0.1 to 0.4 MB) come only when worn. Seen on the way: asleep in the Baño, the head shows under the tub (published since
  v0.22.0); to fix with T6.
- L12 (T6 evidence): 1110 tests pass. Chrome: garden at noon, sunset and night, watering on three days, play with the visitor accepted and refused, butterfly, blocked
  picture, 60 frames a second as in the Sala, asleep in the tub for the three dogs. With very large touch targets (portrait on a small phone) five room buttons do not fit
  at full width: they get about 40 CSS px wide, the same height. The keys V (visitor) and B (butterfly) are new.
- L13 (T7 evidence): 1110 tests, 314 pages. Final replay in Chrome with no page exceptions: a whole race and podium, the selection, cups and levels at 1200x800 and
  844x390, Paw Home in English, Paw Valley, Style Chests and Paw Wardrobe. Never checked: a real phone, a real gamepad, sound by ear.
