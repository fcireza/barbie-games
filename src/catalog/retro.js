// The console games that run in our own copy of EmulatorJS instead of the Archive's player, whose engines weigh four times
// more. We host only the emulator: each cartridge still comes from the Internet Archive, through its CORS address.
import { giftGate } from './gate.js';
import { ARCHIVE_PRECONNECT } from './shell.js';

// System -> the engine that runs it and the file extension the engine expects.
export const SYSTEMS = {
  gb: { core: 'mgba', extension: 'gb' },
  gba: { core: 'mgba', extension: 'gba' },
  segaMD: { core: 'genesis_plus_gx', extension: 'md' },
  segaGG: { core: 'genesis_plus_gx', extension: 'gg' },
};

// Archive item -> its system and its cartridge. An item that is not here keeps the Archive's player. Each one was seen
// starting; Barbie_Super_Model_U_o1 and _U_o1_h1C are damaged copies that stop at the console's own red error screen.
export const RETRO = {
  Barbie_Super_Model_Prototype_SEGA_Genesis: ['segaMD', 'Barbie_Super_Model_Prototype_SEGA_Genesis.bin'],
  'Barbie_Super_Model_Rus_-spaces.ru': ['segaMD', 'Barbie_Super_Model_Rus_-spaces.ru.bin'],
  'Barbie_Super_Model_USA.md': ['segaMD', 'Barbie_Super_Model_USA.md'],
  Barbie_Super_Model_U_TRus: ['segaMD', 'Barbie_Super_Model_U_TRus.bin'],
  Barbie_Vacation_Adventure_Beta_f1: ['segaMD', 'Barbie_Vacation_Adventure_Beta_f1.bin'],
  Barbie_Vacation_Adventure_Beta_h1C: ['segaMD', 'Barbie_Vacation_Adventure_Beta_h1C.bin'],
  'barbie-chasse-au-tresor-sous-marine': ['gb', 'Barbie - Chasse au Tresor Sous-marine.gbc'],
  'barbie-game-girl': ['gb', 'Barbie - Game Girl.gb'],
  'barbie-meeresabenteuer': ['gb', 'Barbie - Meeresabenteuer.gbc'],
  'barbie-vacation-adventure-usaproto': ['segaMD', 'BarbieVacationAdventureUSAProto.md'],
  'barbie_and-the-magic-of-pegasus': ['gba', 'Barbie and the Magic of Pegasus.gba'],
  'barbie_diaries-high-school-mystery': ['gba', 'Barbie Diaries - High School Mystery.gba'],
  'barbie_groovy-games': ['gba', 'Barbie Groovy Games.gba'],
  'barbie_horse-adventures': ['gba', 'Barbie Horse Adventures.gba'],
  'barbie_horse-adventures-blue-ribbon-race': ['gba', 'Barbie - Horse Adventures - Blue Ribbon Race.gba'],
  'barbie_in-the-12-dancing-princesses': ['gba', 'Barbie in the 12 Dancing Princesses.gba'],
  'barbie_pet-rescue': ['gb', 'Barbie - Pet Rescue.gbc'],
  'barbie_secret-agent-royal-jewels-mission': ['gba', 'Barbie - Secret Agent - Royal Jewels Mission.gba'],
  'barbie_the-princess-and-the-pauper': ['gba', 'Barbie - the Princess and the Pauper.gba'],
  'barbie_the_princess-and-the-pauper': ['gba', 'Barbie - The Princess and the Pauper.gba'],
  barbiesupermodelproto: ['segaGG', 'BarbieSuperModelProto.gg'],
  barbiesupermodelusabeta: ['segaMD', 'BarbieSuperModelUSABeta.md'],
  'gg_Barbie_Super_Model_1993Bonsai_-_Hi_Tech_Expressionsproto': ['segaGG', 'Barbie Super Model 1993Bonsai - Hi Tech Expressionsproto.bin'],
  gg_Barbie_Super_Model_1993Bonsai_Hi_Tech_Expressionsproto: ['segaGG', 'Barbie_Super_Model_1993Bonsai_Hi_Tech_Expressionsproto.bin'],
};

// What the page needs to run an item, or null for an item that is not listed.
export function cartridge(id) {
  if (!Object.hasOwn(RETRO, id ?? '')) return null;
  const [system, file] = RETRO[id];
  return { system, ...SYSTEMS[system], url: `https://cors.archive.org/cors/${id}/${encodeURIComponent(file)}` };
}

// The address of a game in the console page, from the site root.
export const retroSource = (id, lang) => `retro/?game=${encodeURIComponent(id)}&lang=${lang}`;

// EmulatorJS starts its engine from a blob, the engine evaluates its own glue code and compiles WebAssembly, and the controls
// carry their own styles. Only this page may, and it runs no code but ours: a cartridge is data for the engine.
export const RETRO_CSP = "default-src 'self'; script-src 'self' blob: 'unsafe-eval'; worker-src blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: https://cors.archive.org; img-src 'self' blob: data:; media-src 'self' blob: data:";

// The page inside the player frame: the emulator and nothing else. The visitor never opens it directly.
export const retroPage = () => ({
  path: 'retro/index.html',
  html: `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="${RETRO_CSP}">
<title>Console player</title>
${giftGate('../')}<link rel="stylesheet" href="../own-player.css">
${ARCHIVE_PRECONNECT}
</head>
<body data-emulator="../emulatorjs/loader.js">
<div id="game"></div>
<script src="../retro.js"></script>
</body>
</html>
`,
});
