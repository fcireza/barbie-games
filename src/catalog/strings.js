// Site strings in es/en (including Rainbow Paws' page and game strings) and the page text of each original game.
import * as cloudGlide from '../game/cloud-glide/strings.js';
import * as colorWorkshop from '../game/color-workshop/strings.js';
import * as rainbowBeat from '../game/rainbow-beat/strings.js';
import * as crystalMemory from '../game/crystal-memory/strings.js';
import * as pawValley from '../game/paw-valley/strings.js';
import * as pawWardrobe from '../game/paw-wardrobe/strings.js';
import * as styleChests from '../game/style-chests/strings.js';
import * as petHome from '../game/pet-home/strings.js';
import * as kartRacer from '../game/kart-racer/strings.js';

// Page text of each original game, by slug (the order of GAMES decides the home list).
export const GAME_STRINGS = {
  'cloud-glide': cloudGlide,
  'color-workshop': colorWorkshop,
  'rainbow-beat': rainbowBeat,
  'crystal-memory': crystalMemory,
  'paw-valley': pawValley,
  'paw-wardrobe': pawWardrobe,
  'style-chests': styleChests,
  'pet-home': petHome,
  'kart-racer': kartRacer,
};

// The line under the title of each original game's card: what you do in it, in a few words (one line on a wide card).
export const CARD_LINES = {
  'rainbow-paws': { es: 'Atrapá los colores del arcoíris', en: 'Catch the colors of the rainbow' },
  'cloud-glide': { es: 'Volá entre nubes de tormenta', en: 'Fly between the storm clouds' },
  'color-workshop': { es: 'Mezclá pinturas y armá un puente', en: 'Mix paints to build a bridge' },
  'rainbow-beat': { es: 'Tocá las notas al ritmo', en: 'Hit the notes on the beat' },
  'crystal-memory': { es: 'Encontrá los pares de gemas', en: 'Find the matching gems' },
  'paw-valley': { es: 'Devolvele el color al valle', en: 'Bring color back to the valley' },
  'paw-wardrobe': { es: 'Vestí a tus cinco mascotas', en: 'Dress up your five pets' },
  'style-chests': { es: 'Abrí cofres y armá tu look', en: 'Open chests and build your look' },
  'pet-home': { es: 'Una mascota para cuidar cada día', en: 'A pet to look after every day' },
  'kart-racer': { es: 'Carreras de karts en 3D', en: '3D kart races' },
};

export const STRINGS = {
  es: {
    lang: 'es', langEs: 'ESP', langEn: 'ENG', language: 'Idioma', filters: 'Filtros', groupOriginal: 'Propios', groupFairytopia: 'Fairytopia', groupCatalog: 'Juegos de Barbie', siteTitle: 'Patitas Pixel',
    summary: '{n} juegos para jugar en el navegador.',
    homeDescription: '{n} juegos para jugar en el navegador: originales con Barbie, Lula, Milo, Michi y Chapó, y clásicos de Barbie en el Internet Archive.',
    playDescription: '{title}. {line}. Un juego original de Patitas Pixel para jugar en el navegador.',
    catalogDescription: 'Jugá a {title}{facts} en el navegador, sin instalar nada.',
    decade: 'Década de {d}', count: '{shown} de {total} juegos',
    back: 'Volver',
    pause: 'Pausa', resume: 'Reanudar', keepPlaying: 'Seguir', restart: 'Reiniciar', menu: 'Menú', soundOn: 'Sonido: sí', soundOff: 'Sonido: no',
    turnTitle: 'Girá el teléfono', turnText: 'Acostado y en pantalla completa se ve mucho más grande.', turnPlay: 'Pantalla completa', turnStay: 'Jugar así igual',
    play: 'Jugar', loading: 'Cargando…', loadError: 'No se pudo cargar el juego.', retry: 'Reintentar',
    loadingEmulator: 'Cargando emulador…', slow: 'Tarda más de lo normal…', stop: 'Detener',
    fullscreen: 'Pantalla completa', exitFullscreen: 'Salir de pantalla completa',
    rotateHint: 'Girá el teléfono para ver el juego más grande.',
    year: 'Año', platforms: 'Plataformas', publisher: 'Editora', developer: 'Desarrolladora', unknown: 'Desconocido',
    archived: 'Copias archivadas', sources: 'Fuentes',
    search: 'Buscar un título', platform: 'Plataforma', decadeLabel: 'Década',
    consoleLabel: 'Consola o PC', allConsoles: 'Todas las consolas y PC',
    allPlatforms: 'Todas las plataformas', allDecades: 'Todas las décadas',
    category: 'Categoría', searchButton: 'Buscar',
    theme: 'Tema', themeLight: 'Claro', themeDark: 'Oscuro', themeReading: 'Lectura',
    catAll: 'Todos', catOriginal: 'Juegos originales', catCatalog: 'Catálogo del Internet Archive',
    menu: 'Menú', openMenu: 'Abrir el menú', closeMenu: 'Cerrar el menú', favoritesOnly: 'Solo favoritos',
    favAdd: 'Agregar a favoritos', favRemove: 'Quitar de favoritos',
    favUnavailable: 'No se pueden guardar favoritos en este navegador',
    favEmpty: 'Todavía no tenés favoritos: tocá el corazón de un juego.',
    noMatch: 'No hay juegos que coincidan.', clearFilters: 'Limpiar búsqueda y filtros',
    retroEmulator: 'Corre con EmulatorJS; el juego viene de Internet Archive.', flashEmulator: 'Corre con Ruffle, un emulador de Flash; el juego viene de Internet Archive.', emulator: 'Corre en el emulador de Internet Archive ({e}).', open: 'Abrir en archive.org',
    footer: 'Los juegos de Barbie vienen de Internet Archive; este sitio no aloja archivos de juegos. Barbie es una marca de Mattel.',
    playTitle: 'Patitas del Arcoíris', playBack: 'Volver', howToPlay: 'Cómo se juega',
    howTo: 'Volá a izquierda y derecha para atrapar los cristales de los 7 colores del arcoíris y esquivá las nubes de tormenta. Juntá un cristal de cada color para pasar de nivel; tenés 3 corazones y 5 niveles.',
    controls: 'Controles: flechas ← → o A/D, o mantené apretado el lado izquierdo/derecho de la pantalla. P o Esc pausan.',
    controlsTouch: 'Controles: mantené apretado el lado izquierdo o derecho de la pantalla para moverte. Usá el botón de pausa para frenar.',
    canvasLabel: 'Juego Patitas del Arcoíris',
    game: {
      title: 'Patitas del Arcoíris', choose: 'Elegí con quién jugar',
      level: 'Nivel', score: 'Puntos', best: 'Mejor', newRecord: '¡Nuevo récord!',
      levelComplete: '¡Nivel completo!', next: 'Enter o toque para el siguiente nivel', nextTouch: 'Tocá para el siguiente nivel',
      won: '¡Ganaste! Juntaste todo el arcoíris', gameover: 'Fin del juego', restart: 'Enter o toque para jugar de nuevo', restartTouch: 'Tocá para jugar de nuevo',
      levels: { meadow: 'Pradera de Tréboles', clouds: 'Mar de Nubes', sunset: 'Atardecer de Caramelo', night: 'Noche de Estrellas', aurora: 'Aurora Boreal' },
      hints: { clouds: '¡Cuidado con el viento!', sunset: '¡Los cristales rebotan!', night: 'Viento y más tormentas', aurora: 'Viento y cristales que rebotan' },
      colors: { red: 'rojo', orange: 'naranja', yellow: 'amarillo', green: 'verde', blue: 'azul', indigo: 'índigo', violet: 'violeta' },
    },
  },
  en: {
    lang: 'en', langEs: 'ESP', langEn: 'ENG', language: 'Language', filters: 'Filters', groupOriginal: 'Originals', groupFairytopia: 'Fairytopia', groupCatalog: 'Barbie games', siteTitle: 'Patitas Pixel',
    summary: '{n} games playable in the browser.',
    homeDescription: '{n} games to play in the browser: originals with Barbie, Lula, Milo, Michi and Chapó, and Barbie classics on the Internet Archive.',
    playDescription: '{title}. {line}. An original Patitas Pixel game to play in the browser.',
    catalogDescription: 'Play {title}{facts} in the browser, with nothing to install.',
    decade: '{d}s', count: '{shown} of {total} games',
    back: 'Back',
    pause: 'Pause', resume: 'Resume', keepPlaying: 'Keep playing', restart: 'Restart', menu: 'Menu', soundOn: 'Sound: on', soundOff: 'Sound: off',
    turnTitle: 'Turn your phone', turnText: 'Sideways and in fullscreen the game is much bigger.', turnPlay: 'Fullscreen', turnStay: 'Play like this',
    play: 'Play', loading: 'Loading…', loadError: 'The game could not be loaded.', retry: 'Retry',
    loadingEmulator: 'Loading emulator…', slow: 'Taking longer than usual…', stop: 'Stop',
    fullscreen: 'Fullscreen', exitFullscreen: 'Exit fullscreen',
    rotateHint: 'Turn your phone sideways for a bigger game.',
    year: 'Year', platforms: 'Platforms', publisher: 'Publisher', developer: 'Developer', unknown: 'Unknown',
    archived: 'Archived copies', sources: 'Sources',
    search: 'Search a title', platform: 'Platform', decadeLabel: 'Decade',
    consoleLabel: 'Console or PC', allConsoles: 'All consoles and PC',
    allPlatforms: 'All platforms', allDecades: 'All decades',
    category: 'Category', searchButton: 'Search',
    theme: 'Theme', themeLight: 'Light', themeDark: 'Dark', themeReading: 'Reading',
    catAll: 'All', catOriginal: 'Original games', catCatalog: 'Internet Archive catalog',
    menu: 'Menu', openMenu: 'Open the menu', closeMenu: 'Close the menu', favoritesOnly: 'Favorites only',
    favAdd: 'Add to favorites', favRemove: 'Remove from favorites',
    favUnavailable: "Favorites can't be saved in this browser",
    favEmpty: "No favorites yet: tap a game's heart.",
    noMatch: 'No games match.', clearFilters: 'Clear search and filters',
    retroEmulator: 'Runs on EmulatorJS; the game comes from the Internet Archive.', flashEmulator: 'Runs on Ruffle, a Flash emulator; the game comes from the Internet Archive.', emulator: 'Runs in the Internet Archive emulator ({e}).', open: 'Open on archive.org',
    footer: 'The Barbie games come from the Internet Archive; this site hosts no game files. Barbie is a trademark of Mattel.',
    playTitle: 'Rainbow Paws', playBack: 'Back', howToPlay: 'How to play',
    howTo: 'Fly left and right to catch crystals in the 7 colors of the rainbow and dodge the storm clouds. Collect one crystal of every color to finish a level; you have 3 hearts and 5 levels.',
    controls: 'Controls: ← → arrows or A/D, or hold the left/right side of the screen. P or Esc pauses.',
    controlsTouch: 'Controls: hold the left or right side of the screen to move. Use the pause button to stop.',
    canvasLabel: 'Rainbow Paws game',
    game: {
      title: 'Rainbow Paws', choose: 'Choose your pet',
      level: 'Level', score: 'Score', best: 'Best', newRecord: 'New record!',
      levelComplete: 'Level complete!', next: 'Enter or tap for the next level', nextTouch: 'Tap for the next level',
      won: 'You win! You collected the whole rainbow', gameover: 'Game over', restart: 'Enter or tap to play again', restartTouch: 'Tap to play again',
      levels: { meadow: 'Clover Meadow', clouds: 'Sea of Clouds', sunset: 'Candy Sunset', night: 'Starry Night', aurora: 'Aurora Sky' },
      hints: { clouds: 'Watch out for the wind!', sunset: 'Crystals bounce!', night: 'Wind and more storms', aurora: 'Wind and bouncing crystals' },
      colors: { red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', blue: 'blue', indigo: 'indigo', violet: 'violet' },
    },
  },
};
