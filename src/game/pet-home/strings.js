// Page text and in-game strings of Casa de Patitas / Paw Home. Page fields feed the HTML shell (src/site.js);
// `game` is serialised to the data-strings attribute of #game and read by main.js.
// Texts that name keys have a `<key>Touch` twin that names none (shown through src/game/input-mode.js).
//
// GENDER. Barbie and Lula are female dogs, Milo is a male dog. A Spanish phrase that changes with the dog is `{ f, m }` (both forms
// are always written); `genderOf(dog)` answers 'f' | 'm' and `localize(game, gender)` returns a copy with every `{ f, m }` replaced
// by the chosen form, which is what main.js hands to the view. English is written neutral on purpose (no she/he, "the pup", "it"):
// it has no `{ f, m }`. The page text (shown before a dog is chosen) calls the pet "mascota" and avoids gendered words.
export const GENDERS = ['f', 'm'];
export const genderOf = (dog) => (dog === 'milo' ? 'm' : 'f');
export const isGendered = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v) && typeof v.f === 'string' && typeof v.m === 'string';
export function localize(node, gender) {
  const g = gender === 'm' ? 'm' : 'f';
  if (isGendered(node)) return node[g];
  if (Array.isArray(node)) return node.map((v) => localize(v, g));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, localize(v, g)]));
  return node;
}

export const es = {
  title: 'Casa de Patitas',
  card: 'Juego original · mascota virtual · en el navegador',
  howTo: 'Tu mascota vive en su casa y el tiempo pasa de verdad, también cuando cerrás la página. Dale de comer tocando el plato en la Cocina, jugá con la pelota en la Sala, bañala con la esponja en el Baño y acostala a dormir una siesta en el Dormitorio. Mimala arrastrando el dedo sobre ella. De noche duerme. Cuidala todos los días para que crezca: nunca se enferma, solo se pone triste si la dejás sola mucho tiempo.',
  controls: 'Controles: ← → cambian de cuarto, Enter usa el plato, la pelota, la esponja o la lámpara, Espacio mima (en el Baño frota); con el mouse, tocá los objetos y arrastrá sobre la mascota para mimarla o la esponja para bañarla. P pausa.',
  controlsTouch: 'Controles: tocá los botones de cuarto, el plato, la pelota y la lámpara; arrastrá el dedo sobre la mascota para mimarla y la esponja sobre ella para bañarla. Usá el botón de pausa para frenar la animación (el tiempo de la mascota sigue corriendo).',
  canvasLabel: 'Juego Casa de Patitas',
  game: {
    title: 'Casa de Patitas',
    pickTitle: 'Elegí a tu mascota',
    pickHint: '← → para elegir, Enter o tocá para adoptarla',
    pickHintTouch: 'Tocá una mascota para adoptarla',
    back: 'Volver',
    rooms: { sala: 'Sala', cocina: 'Cocina', bano: 'Baño', dormitorio: 'Dormitorio' },
    needs: { food: 'Comida', play: 'Juego', sleep: 'Sueño', clean: 'Baño', love: 'Cariño' },
    moods: {
      feliz: { f: 'feliz', m: 'feliz' },
      contenta: { f: 'contenta', m: 'contento' },
      tristona: { f: 'tristona', m: 'tristón' },
      dormida: { f: 'dormida', m: 'dormido' },
    },
    stages: {
      cachorra: { f: 'cachorra', m: 'cachorro' },
      joven: { f: 'joven', m: 'joven' },
      adulta: { f: 'adulta', m: 'adulto' },
    },
    status: '{name} · {stage} · {mood}',
    soon: { food: 'Va a tener hambre pronto', play: 'Va a querer jugar pronto', sleep: 'Va a tener sueño pronto', clean: 'Va a necesitar un baño pronto', love: 'Va a querer mimos pronto' },
    now: { food: 'Tiene hambre', play: 'Quiere jugar', sleep: 'Tiene sueño', clean: 'Necesita un baño', love: 'Quiere mimos' },
    hintSala: 'Enter lanza la pelota. ← → cambian de cuarto.',
    hintSalaTouch: { f: 'Tocá la pelota para jugar. Acariciala arrastrando.', m: 'Tocá la pelota para jugar. Acariciálo arrastrando.' },
    hintCocina: 'Enter le sirve comida. ← → cambian de cuarto.',
    hintCocinaTouch: 'Tocá el plato para darle de comer.',
    hintBano: 'Enter o Espacio frotan con la esponja. ← → cambian de cuarto.',
    hintBanoTouch: { f: 'Arrastrá la esponja sobre ella para bañarla.', m: 'Arrastrá la esponja sobre él para bañarlo.' },
    hintDormitorio: { f: 'Enter la acuesta. Espacio la despierta. ← → cuartos.', m: 'Enter lo acuesta. Espacio lo despierta. ← → cuartos.' },
    hintDormitorioTouch: { f: 'Tocá la lámpara para acostarla. Tocala para despertarla.', m: 'Tocá la lámpara para acostarlo. Tocalo para despertarlo.' },
    spongeTip: { f: 'Arrastrá la esponja sobre ella', m: 'Arrastrá la esponja sobre él' },
    sleeping: 'Durmiendo: despierta en ~{h} h',
    sleepingMin: 'Durmiendo: despierta en ~{m} min',
    napStart: 'Se fue a dormir una siesta',
    napWake: 'Se despertó',
    refuse: {
      full: {
        feed: 'No tiene hambre',
        play: 'No tiene ganas de jugar',
        pet: 'Ya tuvo muchos mimos',
        wash: { f: 'Ya está limpia', m: 'Ya está limpio' },
        nap: 'No tiene sueño',
      },
      cooldown: 'Esperá un momento',
      asleep: 'Está durmiendo',
    },
    wakeWarn: { f: 'Está durmiendo: tocá de nuevo para despertarla (se pone gruñona)', m: 'Está durmiendo: tocá de nuevo para despertarlo (se pone gruñón)' },
    woke: { f: 'Se despertó gruñona', m: 'Se despertó gruñón' },
    away: 'Mientras no estabas: {parts}',
    awayLong: 'Pasaron {d} días: {parts}',
    sleptPart: 'durmió {h} h',
    contented: { f: 'está contenta', m: 'está contento' },
    hearts: 'Corazones',
    reset: { f: 'Adoptar otra perrita', m: 'Adoptar otro perrito' },
    resetConfirm: 'Tocá de nuevo para confirmar',
    storageOff: 'Este navegador no deja guardar: la mascota no recordará esta visita',
    paused: 'Pausa', resume: 'Tocá o P para seguir', resumeTouch: 'Tocá para seguir',
  },
};

export const en = {
  title: 'Paw Home',
  card: 'Original game · virtual pet · in your browser',
  howTo: 'Your pup lives in its house and time passes for real, even while the page is closed. Feed it by tapping the bowl in the Kitchen, play with the ball in the Living room, wash it with the sponge in the Bathroom and put it to bed for a nap in the Bedroom. Pet it by dragging your finger over it. It sleeps at night. Look after your pup every day so it grows: it never gets sick, it just gets a little sad if you leave it alone for a long time.',
  controls: 'Controls: ← → change room, Enter uses the bowl, the ball, the sponge or the lamp, Space pets (in the Bathroom it scrubs); with the mouse, click the objects and drag over the pup to pet it, or drag the sponge to wash it. P pauses.',
  controlsTouch: 'Controls: tap the room buttons, the bowl, the ball and the lamp; drag your finger over the pup to pet it and the sponge over it to wash it. Use the pause button to stop the animation (the pup’s time keeps running).',
  canvasLabel: 'Paw Home game',
  game: {
    title: 'Paw Home',
    pickTitle: 'Choose your pup',
    pickHint: '← → to choose, Enter or tap to adopt',
    pickHintTouch: 'Tap a pup to adopt it',
    back: 'Back',
    rooms: { sala: 'Living room', cocina: 'Kitchen', bano: 'Bathroom', dormitorio: 'Bedroom' },
    needs: { food: 'Food', play: 'Play', sleep: 'Sleep', clean: 'Clean', love: 'Love' },
    moods: { feliz: 'happy', contenta: 'content', tristona: 'sad', dormida: 'asleep' },
    stages: { cachorra: 'puppy', joven: 'young', adulta: 'grown-up' },
    status: '{name} · {stage} · {mood}',
    soon: { food: 'Will be hungry soon', play: 'Will want to play soon', sleep: 'Will be sleepy soon', clean: 'Will need a bath soon', love: 'Will want cuddles soon' },
    now: { food: 'Is hungry', play: 'Wants to play', sleep: 'Is sleepy', clean: 'Needs a bath', love: 'Wants cuddles' },
    hintSala: 'Enter throws the ball. ← → change room.',
    hintSalaTouch: 'Tap the ball to play. Drag over the pup to pet it.',
    hintCocina: 'Enter serves food. ← → change room.',
    hintCocinaTouch: 'Tap the bowl to feed the pup.',
    hintBano: 'Enter or Space scrubs with the sponge. ← → change room.',
    hintBanoTouch: 'Drag the sponge over the pup to wash it.',
    hintDormitorio: 'Enter puts the pup to bed. Space wakes it. ← → rooms.',
    hintDormitorioTouch: 'Tap the lamp to put the pup to bed. Tap the pup to wake it.',
    spongeTip: 'Drag the sponge over the pup',
    sleeping: 'Sleeping: wakes up in ~{h} h',
    sleepingMin: 'Sleeping: wakes up in ~{m} min',
    napStart: 'Went to take a nap',
    napWake: 'Woke up',
    refuse: {
      full: {
        feed: 'Not hungry',
        play: 'Doesn’t feel like playing',
        pet: 'Had plenty of cuddles',
        wash: 'Already clean',
        nap: 'Not sleepy',
      },
      cooldown: 'Wait a moment',
      asleep: 'Is sleeping',
    },
    wakeWarn: 'Is sleeping: tap again to wake the pup (it gets grumpy)',
    woke: 'Woke up grumpy',
    away: 'While you were away: {parts}',
    awayLong: '{d} days passed: {parts}',
    sleptPart: 'slept {h} h',
    contented: 'is happy',
    hearts: 'Hearts',
    reset: 'Adopt another pup',
    resetConfirm: 'Tap again to confirm',
    storageOff: 'This browser will not save: the pup will not remember this visit',
    paused: 'Paused', resume: 'Tap or P to resume', resumeTouch: 'Tap to resume',
  },
};
