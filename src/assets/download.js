const TRIES = 3;
const STORE = 'barbie-games-files'; // the Archive lets the browser keep a file for six hours; here it stays until newer games push it out
export const KEPT = 40; // games

// The body of a response, telling onProgress each new whole percent when the size is known.
async function read(response, onProgress) {
  const total = Number(response.headers.get('content-length'));
  const chunks = [];
  let size = 0;
  let percent = 0;
  const reader = response.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    chunks.push(part.value);
    size += part.value.length;
    const now = total ? Math.min(100, Math.floor((size / total) * 100)) : percent;
    if (now !== percent) onProgress(percent = now);
  }
  if (total && size < total) throw new Error('cut');
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

async function keep(store, url, bytes) {
  await store.put(url, new Response(bytes));
  const urls = await store.keys(); // oldest first
  await Promise.all(urls.slice(0, Math.max(0, urls.length - KEPT)).map((old) => store.delete(old)));
}

// Drops the kept copy of a file that arrived whole but did not play, so the next try asks the Archive again.
export async function forget(url, win) {
  await win.caches?.open(STORE).then((store) => store.delete(url)).catch(() => {});
}

// Reads a whole game file, from the browser when it is there. The Archive often cuts a transfer half way and its CORS
// address ignores ranges, so a cut file starts again.
export async function download(url, win, onProgress = () => {}) {
  const store = await win.caches?.open(STORE).catch(() => undefined); // only on https and localhost
  const kept = await store?.match(url).then((response) => response?.arrayBuffer()).catch(() => undefined); // a damaged copy is asked for again
  if (kept) return new Uint8Array(kept);
  for (let left = TRIES - 1; ; left -= 1) {
    try {
      const response = await win.fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = await read(response, onProgress);
      if (store) keep(store, url, bytes).catch(() => {}); // a full disk only costs the next download
      return bytes;
    } catch (error) {
      if (left === 0) throw error;
    }
  }
}
