# Two new animals: Michi the cat, and one more

New playable animals in every original game. Drawn art first; the 3D model and its sheets come when the owner sends photos.
Branch `feat/new-animals` from `main` (7e6a535).

## Specs

- **S1 Request.** Verbatim (L1): "vamos a subir dos nuevos animales, uno es un gato. Es mas empieza a implementarlo y luego te paso las fotos para el 3d y ajustar el 2d".
- **S2 The cat** (L2). Name "Michi", female, "Gris atigrado". Id `michi`, species `cat`. Playable in every game, with the wardrobe.
- **S3 Karts** (L2). "Rotar rivales, Coco siempre corre": 4 karts; the rivals are Coco and 2 of the other pets, drawn per race; a cup keeps its rivals.
- **S4 Texts.** Lists of the pets name Michi. Words that call every pet a dog ("perrita", "pup", "Dog", "perro") become neutral ("mascota", "pet"),
  because a second animal follows. In Paw Home the first stage of a cat reads "gatita"/"gatito", in English "kitten"; dogs keep "cachorra"/"puppy".
- **S5 No sheets yet.** (Done with T6; the rule stays for the next pet.) Until the 3D pictures exist the cat uses the drawn art everywhere, and no page asks for a missing picture.
- **S7 Chapó** (L5, L7). Same as S2 for the German Shepherd, id `chapo`, male.
- **S8 Barbie** (L6). She winks her left eye now and then; her ears follow the photos. In 2D and in 3D.
- **S6 Privacy.** The photos never enter the repository or the site.

## Tasks

- [x] T1 (S2) Cat definition and drawn art (`dog.js` parts), with a page to look at it. Route: inline
- [x] T2 (S3, S5) Kart Racer rivals and vehicle; pick screen and sheets without pictures. Route: inline
- [x] T3 (S2, S4) Paw Home name, gender and stage; texts and README. Route: worker
- [x] T4 (S7, S8, L7) Drawn art: Chapó, Michi from her photos, Barbie's ears and wink. Route: inline
- [x] T5 (L8) 3D models of Michi and Chapó, Barbie's ears and wink. Route: inline
- [x] T6 (L8) Sheets, turns, drivers and sweaters of the three; the gift page of Barbie. Route: inline
- [x] T7 (L12) Covers by one pattern with every pet, and a test that asks for them again when a pet is added. Route: inline
- [x] T8 (L13, L14) Native review, then judgment day. Route: review
- [x] T9 (L16) Sizes to choose: `characters/stature.js`, used by the pick screen, the Wardrobe and the covers. Route: inline
- [x] T10 (L17) Michi with longer hair and a little smaller. Route: inline

## Log

- L1 (user): "Preparate una rama, vamos a subir dos nuevos animales, uno es un gato. Es mas empieza a implementarlo y luego te paso las fotos para el 3d y ajustar el 2d"
- L2 (user, answers): name "Michi"; "Hembra"; "Gris atigrado"; karts "Rotar rivales, Coco siempre corre (Recomendado)".
- L3 (evidence, T1-T3): `pnpm test` 1119 pass, `pnpm build` 315 pages. Seen in the built site: picker, Paw Home ("Michi · gatita · contenta"), a kart race and
  the wardrobe; no request for a missing picture. The eight earlier characters issue the same canvas calls as at 7e6a535.
- L4 (found, not fixed): on a narrow portrait screen (467px, WebKit) the pick screen overlaps its card, arrows and button, for every pet. It was there before.
- L5 (user, verbatim): "El segundo animas es Chapó un perro Pastor Aleman". Id `chapo`, male, as big as Milo.
- L6 (user, verbatim, two photos): "te paso imágenes de Barbie para ayudar, quiero que le agregues un guiño en el ojo izquierdo de ella. Y las imágenes son de sus orejas".
  Read as: her own left eye (the right one on the screen), and short fluffy white ears lifted by the wind, pink inside.
- L7 (user, three photos of "mishi", three of "Chapo"). Michi is a brown tabby, not grey: long hair, almost black stripes, olive amber eyes, a pale
  muzzle, a bushy tail with a dark tip. Chapó: rusty coat, black mask that takes in the eyes, black upright ears, black back, a white spot on the chest, a dark tail tip.
- L8 (user, verbatim): "Hazlo de forma automática todo, 2d y 3d y esas mejoras a Barbie. Avisame cuando termines todos"
- L9 (decisions): Barbie's wink lasts 0.5 s every 5 s and is off under reduced motion. The ears no longer fit the cells of the gift page, so
  gift-head.webp holds wider cells in lines of 11. The sheets were rendered in the app's browser (WebKit gives PNG from toDataURL) and converted with
  `cwebp -m 6 -alpha_q 60` (quality 76, drivers and gift bodies 78, turns and gift heads 70).
- L10 (fixed): L4 also happened at 1200px in WebKit: the canvas gave its column the width of its backing store. The picker now sets its width.
- L11 (evidence): 1121 tests; build 315 pages. In the built site (WebKit, 1200px): the five pets on the pick screen, Michi and Chapó at home and seen from
  behind in a race, the gift page with whole ears, and Barbie winking at home; no page errors. Not checked: a real phone; covers still show the old ears.
- L12 (user, verbatim, to "do I redo the covers first?"): "Reace y válida para aplicar un patrón en eso, así es más simple"
- L13 (user, verbatim): "Luego aplica rdd y un juicio"
- L14 (review): the whole branch is over the context budget of the native reviewers, so each commit was reviewed alone, all approved with advice only:
  358ce69 review-03cc8b1ee6725995, afcaa13 review-faa433dc06bd4a35, cb75282 review-045ccc0f05f8aa11, a68162c review-2e77a5f46613b5a1. Fixed from the advice:
  the line-up of any number of pets, one command for the covers with a hash of each file, tests of the eyelids and of the gift heads, stale comments.
  Not done: a DOM test of the turn hint in the picker (seen in the browser).
- L15 (judgment day, tree 491e5f6, two blind judges, no fix round): APPROVED, no severe rows. Both found that Barbie winked under reduced motion in the
  drawn games and that the README left Chapó out: fixed afterwards. Judge B also: the pictures have no hash in their name, so for as long as a browser
  keeps an old one (after a deploy) the gift head or the wink can look wrong. Left as it is.
- L16 (user, verbatim): "En las elecciones de las mascotas el amano siempre es el mismo esta mal. / Lula, Barbie, y Mishi si comparten bastante el tamano / Pero luego milo es mas
  grande y Champo es un Pastor aleman, es el mas grande". Sizes 1, 1.3 and 1.55. The size in play and in the rooms of Paw Home stays. The turn of Chapó cut the tips of his
  ears: rendered again with more room.
- L17 (user, verbatim): "a mishi hacela con mas pelo y un poco mas chica". A ruff at the cheeks and the chest, longer coat and tail, tufts in the drawn art; 0.88 of Barbie to be
  chosen and 0.5 radii per unit (was 0.55) in Paw Home and Kart Racer. Her size in play stays. Covers: the smallest pet goes in the middle of the front row.
- L18 (user, verbatim): "publicalo". The project publishes from `main` (pages.yml, release.yml), with no pull requests so far. Native review of a68162c..64f743d:
  review-90b19a436af20c40, approved; fixed from its advice: the sparks of the Wardrobe follow the height of the pet.
