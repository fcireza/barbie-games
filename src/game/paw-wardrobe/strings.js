// Page text and in-game strings for this game. Page fields feed the HTML shell (src/site.js);
// `game` is serialised to the data-strings attribute of #game and read by main.js.
export const es = {
  title: 'Vestidor de Patitas',
  card: 'Juego original · vestí a Barbie, Lula y Milo · en el navegador',
  howTo: 'Elegí a Barbie, Lula o Milo y probale moños, alas, collares y accesorios mientras mirás cómo le quedan. Guardá el look y lo vas a ver en todos los juegos originales de este sitio.',
  controls: 'Controles: elegí cada opción con el mouse, un toque o las flechas y el teclado. Guardar conserva el look y Restablecer vuelve al original.',
  controlsTouch: 'Controles: tocá cada opción; Guardar conserva el look y Restablecer vuelve al original.',
  canvasLabel: 'Juego Vestidor de Patitas',
  game: {
    title: 'Vestidor de Patitas',
    save: 'Guardar',
    reset: 'Restablecer',
    saved: '¡Look guardado! Ya aparece en todos los juegos.',
    unsaved: 'Cambios sin guardar.',
    resetDone: 'Restablecido: el look de {dog} volvió al original. Guardá para conservarlo.',
    clean: 'Elegí una opción para probar el look.',
    noStorage: 'No se pudo guardar: el almacenamiento del navegador no está disponible.',
    previewLabel: 'Vista previa del look',
    paused: 'Pausa',
    resume: 'Tocá la vista previa o P para seguir',
    groups: { dog: 'Personaje', bow: 'Moño', wings: 'Alas', collar: 'Collar', accessory: 'Accesorio' },
    options: {
      bow: { pink: 'Rosa', violet: 'Violeta', sky: 'Celeste', mint: 'Menta', gold: 'Dorado' },
      wings: { rainbow: 'Arcoíris', sky: 'Celeste', rose: 'Rosa', gold: 'Dorado' },
      collar: { none: 'Ninguno', pearls: 'Perlas', hearts: 'Corazones', stars: 'Estrellas', bell: 'Cascabel' },
      accessory: { none: 'Ninguno', flowerCrown: 'Corona de flores', starClip: 'Broche de estrella', scarf: 'Bufanda', glasses: 'Anteojos' },
    },
  },
};

export const en = {
  title: 'Paw Wardrobe',
  card: 'Original game · dress up Barbie, Lula and Milo · in the browser',
  howTo: 'Pick Barbie, Lula or Milo and try bows, wings, collars and accessories while you watch how they look. Save the look and you will see it in every original game on this site.',
  controls: 'Controls: choose each option with the mouse, a tap, or the arrows and keyboard. Save keeps the look and Reset goes back to the original.',
  controlsTouch: 'Controls: tap each option; Save keeps the look and Reset goes back to the original.',
  canvasLabel: 'Paw Wardrobe game',
  game: {
    title: 'Paw Wardrobe',
    save: 'Save',
    reset: 'Reset',
    saved: 'Look saved! It now shows in every game.',
    unsaved: 'Unsaved changes.',
    resetDone: 'Reset: {dog} is back to the original look. Save to keep it.',
    clean: 'Pick an option to try the look.',
    noStorage: 'Could not save: browser storage is unavailable.',
    previewLabel: 'Look preview',
    paused: 'Paused',
    resume: 'Tap the preview or P to resume',
    groups: { dog: 'Dog', bow: 'Bow', wings: 'Wings', collar: 'Collar', accessory: 'Accessory' },
    options: {
      bow: { pink: 'Pink', violet: 'Violet', sky: 'Sky blue', mint: 'Mint', gold: 'Gold' },
      wings: { rainbow: 'Rainbow', sky: 'Sky blue', rose: 'Rose', gold: 'Gold' },
      collar: { none: 'None', pearls: 'Pearls', hearts: 'Hearts', stars: 'Stars', bell: 'Bell' },
      accessory: { none: 'None', flowerCrown: 'Flower crown', starClip: 'Star clip', scarf: 'Scarf', glasses: 'Glasses' },
    },
  },
};
