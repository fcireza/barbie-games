// The Flash games that run in our own copy of Ruffle instead of the Archive's player. We host only the emulator: the
// movie of each game still comes from the Internet Archive, through its CORS address.

// Archive item -> its main movie. Other movies of the item load relative to it. An item that is not here keeps the Archive's player.
export const FLASH = {
  fairytopia_mermadia: 'fairytopia-mermadia.swf',
  'barbie-chef-princess': 'barbie-chef-princess.swf',
  'barbie-mermaid': 'barbie-mermaid.swf',
  'barbie-of-swan-lake-dress-up': 'swan_princess.swf',
  'barbie-camping-princess': 'barbie-camping-princess.swf',
};

export const swfUrl = (id) => (Object.hasOwn(FLASH, id ?? '') ? `https://cors.archive.org/cors/${id}/${encodeURI(FLASH[id])}` : null);

// The address of a game in the Flash page, from the site root.
export const flashSource = (id) => `flash/?game=${encodeURIComponent(id)}`;

// Ruffle needs to compile WebAssembly, run its audio worklet from a blob, style its own controls and read the movies. Only this page may; the pages around it keep the strict CSP.
export const FLASH_CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' https://cors.archive.org; img-src 'self' blob: data:; media-src 'self' blob: data:";

// The page inside the player frame: Ruffle and nothing else. The visitor never opens it directly.
export const flashPage = () => ({
  path: 'flash/index.html',
  html: `<!doctype html>
<html lang="en" data-page="flash">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="${FLASH_CSP}">
<title>Flash player</title>
<link rel="stylesheet" href="../flash.css">
<link rel="preload" href="../ruffle/ruffle.wasm" as="fetch" type="application/wasm" crossorigin>
<script src="../ruffle/ruffle.js"></script>
</head>
<body>
<script src="../flash.js"></script>
</body>
</html>
`,
});
