// Page text and in-game strings for this game. Page fields feed the HTML shell (src/site.js);
// `game` is serialised to the data-strings attribute of #game and read by main.js.
export const es = {
  title: 'Memoria de Cristales',
  card: 'Juego original · memoria · en el navegador',
  howTo: 'Date vuelta dos cartas: si son la misma gema quedan a la vista, y si no, se tapan de nuevo. Encontrá todos los pares en tres tableros cada vez más grandes; mientras menos movimientos, más estrellas.',
  controls: 'Controles: flechas para mover el cursor y Enter o Espacio para dar vuelta una carta, o tocá una carta.',
  controlsTouch: 'Controles: tocá una carta para darla vuelta.',
  canvasLabel: 'Juego Memoria de Cristales',
  game: {
    title: 'Memoria de Cristales',
    pickTitle: 'Elegí quién juega',
    pickHint: '← → para elegir, Enter o tocá para empezar',
    pickHintTouch: 'Tocá un personaje para empezar',
    board: 'Tablero', moves: 'Movimientos', pairs: 'Pares',
    boardDone: '¡Tablero completo!', won: '¡Encontraste todos los cristales!',
    next: 'Enter, Espacio o tocá para seguir', again: 'Enter, Espacio o tocá para volver a jugar',
    nextTouch: 'Tocá para seguir', againTouch: 'Tocá para jugar de nuevo',
    red: 'Rojo', orange: 'Naranja', yellow: 'Amarillo', green: 'Verde', blue: 'Azul', indigo: 'Índigo', violet: 'Violeta',
    star: 'Estrella', heart: 'Corazón', moon: 'Luna',
    paused: 'Pausa', resume: 'Tocá o P para seguir', resumeTouch: 'Tocá para seguir', streak: 'Racha',
  },
};

export const en = {
  title: 'Crystal Memory',
  card: 'Original game · memory · in the browser',
  howTo: 'Flip two cards: if they show the same gem they stay face up, and if not they flip back. Find every pair on three boards that get bigger each time; the fewer moves, the more stars.',
  controls: 'Controls: arrow keys move the cursor and Enter or Space flips a card, or tap a card.',
  controlsTouch: 'Controls: tap a card to flip it.',
  canvasLabel: 'Crystal Memory game',
  game: {
    title: 'Crystal Memory',
    pickTitle: 'Choose who plays',
    pickHint: '← → to choose, Enter or tap to start',
    pickHintTouch: 'Tap a character to start',
    board: 'Board', moves: 'Moves', pairs: 'Pairs',
    boardDone: 'Board complete!', won: 'You found every crystal!',
    next: 'Enter, Space or tap to continue', again: 'Enter, Space or tap to play again',
    nextTouch: 'Tap to continue', againTouch: 'Tap to play again',
    red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', blue: 'Blue', indigo: 'Indigo', violet: 'Violet',
    star: 'Star', heart: 'Heart', moon: 'Moon',
    paused: 'Paused', resume: 'Tap or P to resume', resumeTouch: 'Tap to resume', streak: 'Streak',
  },
};
