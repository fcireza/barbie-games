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
- [ ] T4 (S7, S8) Ball and tricks. Route: inline
- [ ] T5 (S10) Sweater and no wings. Route: inline
- [ ] T6 (S9, S11) Garden and visits. Route: inline
- [ ] T7 Full replay, build, docs. Route: inline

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
