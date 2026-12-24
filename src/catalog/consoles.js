// The console filter of the menu: the console, or the PC, a game is played on here. It comes from the emulator of its playable items,
// not from `platforms`, which lists every system the title was ever sold for. Flash movies and other computers are not in it.
export const CONSOLES = [
  { id: 'gb', name: 'Game Boy', emulators: ['gameboy', 'gbcolor'] },
  { id: 'gba', name: 'Game Boy Advance', emulators: ['gba'] },
  { id: 'genesis', name: 'Sega Genesis', emulators: ['genesis', 'megadriv'] },
  { id: 'gamegear', name: 'Game Gear', emulators: ['gamegear'] },
  { id: 'psx', name: 'PlayStation', emulators: ['psx'] },
  { id: 'nes', name: 'NES', emulators: ['nes'] },
  { id: 'snes', name: 'SNES', emulators: ['snes'] },
  { id: 'atari', name: 'Atari 2600', emulators: ['a2600'] },
  { id: 'pc', name: 'PC', emulators: ['dosbox'] },
];

// The ids of the consoles a catalog game is played on.
export const consolesOf = (game) => CONSOLES.filter((c) => game.play.some((p) => c.emulators.includes(p.emulator))).map((c) => c.id);
