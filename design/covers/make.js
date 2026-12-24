// Makes the covers again: `node design/covers/make.js`, then open the address it prints. The page (index.html) draws them and sends them back;
// here they become src/assets/covers/<name>.webp, with cwebp, and made.json keeps which pets they show and the hash of every file.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../../', import.meta.url);
const COVERS = new URL('src/assets/covers/', ROOT);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const CARD_MAX = 58_000; // test/site.test.js wants every card under 60 kB

function save({ pets, files }) {
  const dir = mkdtempSync(join(tmpdir(), 'covers-'));
  const hashes = {};
  for (const [name, data] of Object.entries(files)) {
    if (!/^[a-z-]+$/.test(name)) throw new Error(`bad name "${name}"`);
    const png = join(dir, `${name}.png`);
    const webp = fileURLToPath(new URL(`${name}.webp`, COVERS));
    writeFileSync(png, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
    const convert = (quality) => execFileSync('cwebp', ['-quiet', '-m', '6', '-q', String(quality), png, '-o', webp]);
    convert(82);
    if (!name.endsWith('-poster') && statSync(webp).size > CARD_MAX) convert(74);
    hashes[name] = createHash('sha256').update(readFileSync(webp)).digest('hex').slice(0, 16);
  }
  rmSync(dir, { recursive: true });
  writeFileSync(new URL('made.json', import.meta.url), `${JSON.stringify({ pets, files: hashes }, null, 2)}\n`);
}

const server = createServer(async (request, response) => {
  if (request.method === 'POST') {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    try {
      save(JSON.parse(Buffer.concat(chunks).toString()));
      response.end('ok');
      console.log('Covers saved.');
      server.close();
      server.closeAllConnections();
    } catch (error) {
      console.error(error.message);
      response.writeHead(500).end(error.message);
    }
    return;
  }
  const { pathname } = new URL(request.url, 'http://localhost'); // a URL has no way out of the root
  try {
    const body = await readFile(new URL(`.${pathname}`, ROOT));
    response.writeHead(200, { 'content-type': TYPES[extname(pathname)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
server.listen(0, '127.0.0.1', () => console.log(`Open http://127.0.0.1:${server.address().port}/design/covers/index.html?save`));
