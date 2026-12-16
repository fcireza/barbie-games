import { parse } from 'node-html-parser';
import { fetchJson } from '../http.js';

export const PAGE_URL = 'https://en.wikipedia.org/wiki/List_of_Barbie_video_games';
const API_URL =
  'https://en.wikipedia.org/w/api.php?action=parse&page=List_of_Barbie_video_games&prop=text&format=json&formatversion=2';

const clean = (s) => s.replace(/\s+/g, ' ').replace(/\s*†\s*/g, ' ').trim();

function cellText(cell) {
  cell.querySelectorAll('sup.reference').forEach((sup) => sup.remove());
  return clean(cell.text);
}

function cellList(cell) {
  const items = cell.querySelectorAll('li');
  if (items.length) return items.map((li) => clean(li.text)).filter(Boolean);
  const text = cellText(cell);
  return text ? [text] : [];
}

// Expands rowspan/colspan into a grid where spanned slots point at the same cell node.
function tableGrid(table) {
  const grid = [];
  table.querySelectorAll('tr').forEach((tr, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const cell of tr.childNodes.filter((n) => n.tagName === 'TD' || n.tagName === 'TH')) {
      while (grid[r][c]) c++;
      const rows = Number(cell.getAttribute('rowspan') ?? 1);
      const cols = Number(cell.getAttribute('colspan') ?? 1);
      for (let dr = 0; dr < rows; dr++) {
        grid[r + dr] ??= [];
        for (let dc = 0; dc < cols; dc++) grid[r + dr][c + dc] = cell;
      }
      c += cols;
    }
  });
  return grid;
}

const unique = (values) => [...new Set(values.filter(Boolean))];

export function parseWikipediaList(html) {
  const root = parse(html);
  const table = root
    .querySelectorAll('table.wikitable')
    .find((t) => /^Title\s*Year\s*Platform/.test(clean(t.querySelector('tr')?.text ?? '')));
  if (!table) throw new Error('List of Barbie video games table not found: the Wikipedia layout changed');

  const [header, ...rows] = tableGrid(table);
  const col = Object.fromEntries(header.map((cell, i) => [cellText(cell).toLowerCase(), i]));

  const groups = [];
  for (const row of rows) {
    const titleCell = row[col.title];
    if (!titleCell) continue;
    const last = groups.at(-1);
    if (last && last.titleCell === titleCell) last.rows.push(row);
    else groups.push({ titleCell, rows: [row] });
  }

  return groups.map(({ titleCell, rows: groupRows }) => {
    const link = titleCell.querySelector('a[href^="/wiki/"]');
    const years = groupRows.map((r) => Number(cellText(r[col.year]).match(/\d{4}/)?.[0])).filter(Boolean);
    const sources = [{ name: 'wikipedia', url: PAGE_URL }];
    if (link) sources.push({ name: 'wikipedia', url: `https://en.wikipedia.org${link.getAttribute('href')}` });
    return {
      title: cellText(titleCell),
      year: years.length ? Math.min(...years) : null,
      platforms: unique(groupRows.flatMap((r) => cellList(r[col.platform]))),
      publisher: unique(groupRows.map((r) => cellText(r[col.publisher]))).join(', ') || null,
      developer: unique(groupRows.map((r) => cellText(r[col.developer]))).join(', ') || null,
      sources,
    };
  });
}

export async function collectWikipedia() {
  const data = await fetchJson(API_URL);
  return parseWikipediaList(data.parse.text);
}
