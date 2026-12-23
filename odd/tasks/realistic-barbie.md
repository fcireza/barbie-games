# A realistic Barbie, 2D and 3D

Barbie redrawn from her owner's photos. One 3D model with real strands of fur; its renders are the 2D art. Branch
`feat/realistic-barbie` from `main` (e0d223b). Models first, no game is touched until the owner approves them.

## Specs

- **S1 Request.** Verbatim (L1): "mejorar su design más realista 2d/3d. Genera los modelos primero".
- **S2 Likeness** (from the photos). White, slightly warm coat, wavy on the body; round fluffy head with hair fanning out from the nose;
  floppy ears with cream tips; round black eyes with dark rims; big dark brown nose with a pinkish patch on top; reddish hair around the mouth;
  short goatee; dark pads. Black collar with an oval silver tag. Fleece sweater, pink with teal and magenta clouds and ribbed magenta cuffs. Pink ribbon.
- **S3 Privacy.** The photos never enter the repository or the site.

## Tasks

- [x] T1 (S1-S3) 3D model with poses and outfits, viewer and 2D renders in `design/pets-3d/`. Route: inline
- [x] T2 Owner's review of the models: approved (L8).
- [x] T3 (L8) Barbie in Casa de Patitas: `src/assets/pets/barbie.webp` and `barbie-art.js` made by `design/pets-3d/atlas.html`, drawn by `rig.js`. Route: inline
- [x] T4 (L10) Milo, model and Casa de Patitas. Route: inline
- [x] T5 (L13) Shared pick screen `src/game/pet-picker.js` in eight games. Route: inline
- [x] T6 (L14) Lula, model, Casa de Patitas and picker. Route: inline
- [x] T7 (L16) The other games keep their drawn dogs, on the pick screen too. Route: inline

- [x] T8 (L17) Kart Racer's pets from the models; the drawn dogs with the traits of the models; new covers. Route: inline

- [x] T9 (L19) Kart Racer chooses one thing at a time (`select.js`): driver on the shared picker, car, track. Route: inline

- [x] T10 (L21) Kart Racer: Desert, Volcano and Under the sea, and nine track cards. Route: inline

## Log

- L1 (request, verbatim): "Ella es Barbie mejoremos lo hablado en emgram, mejorar su design más realista 2d/3d. Genera los modelos primero" (nine photos)
- L2 (correction, verbatim): "para ayudarte es de raza Maltes y no tiene cola larga". The tail is now a short tuft.
- L3 (evidence): four poses (sit, lie, stand, sleep), sweater, collar and bow; six 900 px transparent renders. Viewer in the app's browser:
  61 frames a second, about 1.2 s to grow a pose. Compared by eye with the photos. Not checked on a phone. The games are unchanged.
- L4 (request, verbatim): "Pasame la url de tailscale, pero hazle un poco mas corto el pelo". `TRIM` in model.js.
- L5 (request, verbatim): "el rabo (la cola) mas separada, que se note. Mismo las orejas, mas estilo maltes / el collar rosado".
- L6 (request, verbatim): "Más corta las orejas".
- L7 (request, verbatim): "Achica la cola 1/3".
- L8 (request, verbatim): "Guarda en emgram y aplicalo". Applied to Casa de Patitas, where she is seen most. The wardrobe stays: wings, five bows
  (rendered), collars and accessories are drawn over her. Her own pink collar is there when the wardrobe's collar is none.
- L9 (evidence): 1046 tests. Chrome: pick card, walking, gift, eating, washing, asleep in bed, glasses and hearts collar; no page errors; phone
  size 844x390 at 3x: 61 frames a second. The sheet weighs about 230 kB and is only asked for in this game. Not checked: a real phone.

Risk: item 3 (`drawPickCard` of art.js is shared): the new option is opt-in and the other games do not pass it.
- L10 (request, verbatim): "De Milo tengo estás, ayuda? Es el doble de tamaño que Barbie, con cola, rubio" (two photos: a clipped pale face, a long
  muzzle, a black nose, dark-rimmed eyes, long wavy golden ears, a long shaggy blond coat). `model.js` now takes `dog`; folder renamed to
  `design/pets-3d`. The tail's shape is a guess: no photo shows it.
- L11 (evidence): 1046 tests. Chrome: Milo on the pick card (bigger than Barbie), walking, gift, eating, washing, asleep, glasses, bell and gold
  tie; no page errors. In the rooms he fills the height there is, so he is only a little taller than Barbie.
- L12 (request, verbatim, about Milo): "Mas oregas, menos pelo en la cola y un poco mas de pelo en la cabeza".
- L13 (request, verbatim): "Falta Lula y el modo de seleccionar la mascota, me gustaría cambiarlo". Answers: "Una grande y girando en 3D" (one big
  pet, turned with a finger, arrows for the next, a button to adopt), "En todos los juegos con mascota", Lula: "Te paso fotos".
- L14 (two photos of Lula): black short coat, small ears that fold over, a silver beard, brown around the mouth, a thin tail curled over the back.
- L15 (evidence): 1047 tests. Chrome at 1200x800 and 844x390: the picker in the eight games, no text cut, buttons of 44 px or more, the button starts
  each game with the pet shown; dragging turns it, arrow keys and Enter still choose. The turn is pictures, not live 3D: 290 to 620 kB per
  pet, asked for when it is looked at. The picker shows each pet's own bow, not the colour of the wardrobe. Not checked: a real phone.
- L16 (request, verbatim): "Para los juegos que no usan el 3d mantén el mismo design de los personajes del juego". Only Casa de Patitas shows the 3D
  models; the other seven show their drawn dogs in the shared picker, with the colours of the wardrobe. Covers stay as they are.
- L17 (request, verbatim): "ahora en base al 3d, actualiza los 3d / ahora en base al 3d, actualiza los 2d". Read as: Kart Racer (the other 3D game) takes its
  drivers from the models, and the drawn dogs of the 2D games get the traits of the models in their own drawing style.
- L18 (evidence): 1047 tests. Chrome: Kart Racer's select, start and race with the three models; Rainbow Paws, Cloud Glide, Paw Valley, Rainbow Beat and
  Paw Wardrobe with the new drawn dogs; no page errors. Nine games have new covers and posters (Style Chests shows no dog), captured from the games
  with their panels off. Kart Racer now asks for the three sheets (about 680 kB) before the race. Drivers always face the camera, as before.
  Not checked: a real phone.
- L19 (request, verbatim): "Mejorame la forma de elegir en Karts de ensueños, primero personaje, luego auto, luego pista".
- L20 (evidence): 1051 tests. Chrome at 1200x800 and 844x390, es and en: the three steps with taps and keys, back, Escape, the step bar, the mode
  and the race that starts. Changed keys: arrows move in the step, Enter goes on, Escape goes back; T is gone and M works on the track step.
  Gamepad: B goes back (unit test only).
- L21 (request, verbatim): "Bien, agrega 3 pistas más a es juego" (Kart Racer).
- L22 (evidence): RED first in the track, select and best-time tests; then 1057 tests, with a bot that finishes the three laps of each new track in every
  vehicle. Chrome at 1200x800: the three new tracks at 55-57, 57 and 50 frames a second (Meadow 50 in the same run), no page errors. Only the first
  half minute of each was seen. Saved best times keep working. Not checked: a real phone.
