import { fetchJson } from '../http.js';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const SEARCH_URL = 'https://www.wikidata.org/w/api.php';

// Scanning every video game label in SPARQL times out, so the search index finds the
// candidate items first and SPARQL only reads their details.
const detailsQuery = (qids) => `
SELECT ?item ?itemLabel (MIN(YEAR(?date)) AS ?year)
  (GROUP_CONCAT(DISTINCT ?platformLabel; separator="|") AS ?platforms)
  (SAMPLE(?pubLabel) AS ?publisher) (SAMPLE(?devLabel) AS ?developer) ?article
WHERE {
  VALUES ?item { ${qids.map((q) => `wd:${q}`).join(' ')} }
  ?item wdt:P31 wd:Q7889; rdfs:label ?itemLabel.
  FILTER(LANG(?itemLabel) = "en" && CONTAINS(LCASE(?itemLabel), "barbie"))
  OPTIONAL { ?item wdt:P577 ?date }
  OPTIONAL { ?item wdt:P400 ?p. ?p rdfs:label ?platformLabel FILTER(LANG(?platformLabel) = "en") }
  OPTIONAL { ?item wdt:P123 ?pub. ?pub rdfs:label ?pubLabel FILTER(LANG(?pubLabel) = "en") }
  OPTIONAL { ?item wdt:P178 ?dev. ?dev rdfs:label ?devLabel FILTER(LANG(?devLabel) = "en") }
  OPTIONAL { ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }
}
GROUP BY ?item ?itemLabel ?article`;

export function parseWikidataBindings(bindings) {
  return bindings.map((b) => {
    const qid = b.item.value.split('/').pop();
    const sources = [{ name: 'wikidata', url: `https://www.wikidata.org/wiki/${qid}` }];
    if (b.article) sources.push({ name: 'wikipedia', url: b.article.value });
    return {
      title: b.itemLabel.value.trim(),
      year: Number(b.year?.value) || null,
      platforms: b.platforms?.value ? b.platforms.value.split('|') : [],
      publisher: b.publisher?.value ?? null,
      developer: b.developer?.value ?? null,
      sources,
    };
  });
}

async function searchQids() {
  const qids = [];
  for (let offset = 0; offset !== undefined; ) {
    const params = new URLSearchParams({
      action: 'query', list: 'search', srsearch: 'barbie haswbstatement:P31=Q7889',
      srlimit: '500', sroffset: String(offset), srprop: '', format: 'json',
    });
    const data = await fetchJson(`${SEARCH_URL}?${params}`);
    qids.push(...data.query.search.map((r) => r.title).filter((t) => /^Q\d+$/.test(t)));
    offset = data.continue?.sroffset;
  }
  return qids;
}

export async function collectWikidata() {
  const qids = await searchQids();
  if (qids.length === 0) return [];
  const data = await fetchJson(`${ENDPOINT}?${new URLSearchParams({ query: detailsQuery(qids) })}`, {
    headers: { Accept: 'application/sparql-results+json' },
  });
  return parseWikidataBindings(data.results.bindings);
}
