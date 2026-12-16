import { fetchJson } from '../http.js';

const SEARCH_URL = 'https://archive.org/advancedsearch.php';
const QUERY = '(title:barbie OR subject:barbie) AND mediatype:software';
const FIELDS = ['identifier', 'title', 'emulator', 'date', 'year'];
const PAGE_SIZE = 500;

// Internet Archive emulator names -> platform shown on the site.
const PLATFORMS = {
  'ruffle-swf': 'Web (Flash)',
  gba: 'Game Boy Advance',
  gbcolor: 'Game Boy Color',
  gameboy: 'Game Boy',
  genesis: 'Sega Genesis',
  megadriv: 'Sega Genesis',
  gamegear: 'Game Gear',
  psx: 'PlayStation',
  nes: 'NES',
  snes: 'SNES',
  dosbox: 'MS-DOS',
  a2600: 'Atari 2600',
  mc10: 'TRS-80 MC-10',
  'vice-resid': 'Commodore 64',
};

const SAFE_ID = /^[A-Za-z0-9._-]+$/;
const first = (v) => (Array.isArray(v) ? v[0] : v);

export function parseArchiveDocs(docs) {
  return docs
    .filter((doc) => /barbie/i.test(first(doc.title) ?? '') && SAFE_ID.test(doc.identifier) && !doc.identifier.includes('..'))
    .map((doc) => {
      const identifier = doc.identifier;
      const url = `https://archive.org/details/${identifier}`;
      const emulator = first(doc.emulator) ?? null;
      const year = Number(String(first(doc.year) ?? first(doc.date) ?? '').match(/^\d{4}/)?.[0]) || null;
      return {
        title: String(first(doc.title)).trim(),
        year,
        platforms: emulator ? [PLATFORMS[emulator] ?? emulator] : [],
        sources: [{ name: 'internet-archive', url }],
        play: emulator
          ? [{ provider: 'internet-archive', identifier, emulator, url, embedUrl: `https://archive.org/embed/${identifier}` }]
          : [],
        archived: emulator ? [] : [{ provider: 'internet-archive', identifier, url }],
      };
    });
}

export async function collectArchive() {
  const docs = [];
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({ q: QUERY, rows: String(PAGE_SIZE), page: String(page), output: 'json', 'sort[]': 'identifier asc' });
    FIELDS.forEach((f) => params.append('fl[]', f));
    const { response } = await fetchJson(`${SEARCH_URL}?${params}`);
    docs.push(...response.docs);
    if (docs.length >= response.numFound || response.docs.length === 0) break;
  }
  return parseArchiveDocs(docs);
}
