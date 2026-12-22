const TRIES = 3;

// Reads a whole game file. The Archive often cuts a transfer half way and its CORS address ignores ranges, so a cut file
// starts again.
export async function download(url, fetch) {
  for (let left = TRIES - 1; ; left -= 1) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (left === 0) throw error;
    }
  }
}
