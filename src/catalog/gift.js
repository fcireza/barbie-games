// The gift page (/regalo/, Spanish only): a wrapped box whose tag asks for a key; inside is the way into the site.
import { CSP } from './shell.js';

// SHA-256 of the key in lower case, never the key itself. While empty, no key opens the gift.
export const GIFT_KEY_HASH = 'f6148f1169cc726ca2d6bd9989038537e92bfe744ce8411b790eb87b2ffa468b';

// Goes in the head of the home pages, which send whoever has not opened the gift to it.
export const giftGate = (root) => `<script src="${root}gift-gate.js" data-hash="${GIFT_KEY_HASH}" data-gift="${root}regalo/"></script>\n`;

// The Christmas lights along the top: loops of wire with five bulbs each, enough of them for a very wide screen.
const BULBS = [['pink', 16, 16, 24], ['gold', 48, 26, 12], ['mint', 80, 30, 0], ['sky', 112, 26, -12], ['violet', 144, 16, -24]];
const LOOP = `<svg viewBox="0 0 160 64" width="160" height="64" focusable="false"><path class="gift-wire" d="M0 8Q80 52 160 8"/>${BULBS.map(([color, x, y, turn]) => `<g class="gift-bulb gift-${color}" transform="translate(${x} ${y}) rotate(${turn})"><ellipse class="gift-glow" cy="15" rx="13" ry="16"/><ellipse class="gift-glass" cy="14" rx="6" ry="9"/><rect x="-3.5" y="-1" width="7" height="7" rx="1.5"/></g>`).join('')}</svg>`;
const LIGHTS = `<div class="gift-lights" aria-hidden="true">${LOOP.repeat(17)}</div>`;

export const giftPage = () => ({
  path: 'regalo/index.html',
  html: `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, interactive-widget=resizes-content">
<meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>Hay un regalo para vos</title>
<script src="../theme-init.js"></script>
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="../style.css">
<link rel="stylesheet" href="../gift.css">
</head>
<body class="gift-page">
${LIGHTS}
<main id="gift" class="gift" data-state="closed">
<h1 id="gift-title">Hay un regalo para vos</h1>
<div class="gift-pet" aria-hidden="true"><canvas id="gift-look" class="gift-look" width="600" height="600"></canvas><img class="gift-sad" src="../pets/gift-sad.webp" width="600" height="600" alt=""><img class="gift-happy" src="../pets/gift-happy.webp" width="600" height="600" alt=""></div>
<div class="gift-box">
<div class="gift-lid" aria-hidden="true"><svg class="gift-bow" viewBox="0 0 120 64" focusable="false"><path d="M56 34 40 62l-8-9-11 4 27-29z"/><path d="m64 34 16 28 8-9 11 4-27-29z"/><path d="M60 28C44 2 14-4 8 10s20 32 52 18z"/><path d="M60 28c16-26 46-32 52-18s-20 32-52 18z"/><rect x="50" y="18" width="20" height="20" rx="7"/></svg></div>
<div class="gift-tag">
<form id="gift-form" data-hash="${GIFT_KEY_HASH}">
<label for="gift-key">Escribí la clave para abrirlo</label>
<p id="gift-hint" class="gift-hint">Pista: Una gran fecha</p>
<input id="gift-key" type="text" inputmode="numeric" required autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-describedby="gift-hint gift-error">
<p id="gift-error" class="gift-error" role="alert"></p>
<button type="submit" class="gift-button">Abrir el regalo</button>
</form>
<div id="gift-inside" hidden>
<p>Barbie te estaba esperando para jugar.</p>
<a id="gift-enter" class="gift-button" href="../">Entrar a jugar</a>
</div>
</div>
</div>
</main>
<script type="module" src="../gift.js"></script>
</body>
</html>
`,
});
