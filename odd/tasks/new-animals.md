# Two new animals: Michi the cat, and one more

New playable animals in every original game. Drawn art first; the 3D model and its sheets come when the owner sends photos.
Branch `feat/new-animals` from `main` (7e6a535).

## Specs

- **S1 Request.** Verbatim (L1): "vamos a subir dos nuevos animales, uno es un gato. Es mas empieza a implementarlo y luego te paso las fotos para el 3d y ajustar el 2d".
- **S2 The cat** (L2). Name "Michi", female, "Gris atigrado". Id `michi`, species `cat`. Playable in every game, with the wardrobe.
- **S3 Karts** (L2). "Rotar rivales, Coco siempre corre": 4 karts; the rivals are Coco and 2 of the other pets, drawn per race; a cup keeps its rivals.
- **S4 Texts.** Lists of the pets name Michi. Words that call every pet a dog ("perrita", "pup", "Dog", "perro") become neutral ("mascota", "pet"),
  because a second animal follows. In Paw Home the first stage of a cat reads "gatita"/"gatito", in English "kitten"; dogs keep "cachorra"/"puppy".
- **S5 No sheets yet.** Until the 3D pictures exist the cat uses the drawn art everywhere, and no page asks for a missing picture.
- **S6 Privacy.** The photos never enter the repository or the site.

## Tasks

- [x] T1 (S2) Cat definition and drawn art (`dog.js` parts), with a page to look at it. Route: inline
- [x] T2 (S3, S5) Kart Racer rivals and vehicle; pick screen and sheets without pictures. Route: inline
- [x] T3 (S2, S4) Paw Home name, gender and stage; texts and README. Route: worker
- [ ] T4 (S1, S6) Michi's 3D model, sheets, turns and drivers; adjust the drawn art. Blocked: photos
- [ ] T5 (S1) The second animal. Blocked: which animal, and photos

## Log

- L1 (user): "Preparate una rama, vamos a subir dos nuevos animales, uno es un gato. Es mas empieza a implementarlo y luego te paso las fotos para el 3d y ajustar el 2d"
- L2 (user, answers): name "Michi"; "Hembra"; "Gris atigrado"; karts "Rotar rivales, Coco siempre corre (Recomendado)".
- L3 (evidence, T1-T3): `pnpm test` 1119 pass, `pnpm build` 315 pages. Seen in the built site: picker, Paw Home ("Michi · gatita · contenta"), a kart race and
  the wardrobe; no request for a missing picture. The eight earlier characters issue the same canvas calls as at 7e6a535.
- L4 (found, not fixed): on a narrow portrait screen (467px, WebKit) the pick screen overlaps its card, arrows and button, for every pet. It was there before.
