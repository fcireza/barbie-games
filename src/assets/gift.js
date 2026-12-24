// The gift page: the box opens by itself as soon as the right key is typed, has its party and goes into the site. The button is for
// a try: a wrong key makes Barbie sad until the next one. Meanwhile she looks at the pointer, or at the letters while the key is typed.
import { throwConfetti } from './gift-confetti.js';
import { opens, stars } from './gift-key.js';
import { createPainter, lookCell } from './gift-look.js';

const gift = document.getElementById('gift');
const form = document.getElementById('gift-form');
const input = document.getElementById('gift-key');
const error = document.getElementById('gift-error');
const cover = document.getElementById('gift-stars');
const hideKey = () => { cover.textContent = stars(input.value); };
hideKey(); // the browser may bring back what was typed

const enter = document.getElementById('gift-enter');

// Milliseconds: the box trembles, the party goes on, the page closes over it (as long as gift-close in gift.css).
const TREMBLE = 800;
const PARTY = 4000;
const CLOSE = 600;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
let opened = false;

async function openGift() {
  opened = true;
  // A session cookie for the whole site, read by gift-gate.js: it goes when the browser closes.
  document.cookie = `patitas-pixel-gift=${form.dataset.hash}; path=${new URL('../', window.location.href).pathname}; SameSite=Lax`;
  input.blur(); // puts the keyboard away while the box trembles
  input.readOnly = true;
  const box = document.querySelector('.gift-box');
  gift.dataset.state = 'opening';
  const seen = box.getBoundingClientRect();
  lookAt(seen.left + seen.width / 2, seen.bottom);
  if (!calm.matches) await wait(TREMBLE);
  gift.dataset.state = 'open';
  document.getElementById('gift-title').textContent = '¡Lo abriste!';
  form.hidden = true;
  document.getElementById('gift-inside').hidden = false;
  enter.focus({ preventScroll: true });
  if (!calm.matches) {
    const { left, width, top } = box.getBoundingClientRect();
    throwConfetti(left + width / 2, top);
  }
  await wait(PARTY);
  if (!calm.matches) {
    document.body.dataset.closing = '';
    await wait(CLOSE);
  }
  window.location.assign(enter.href);
}

// Whether the gift is open or what is typed opens it.
async function tryToOpen() {
  if (!opened && (await opens(input.value, form.dataset.hash)) && !opened) openGift();
  return opened;
}

// Back from the games the browser may show this page as it was left, closed over: it starts again.
window.addEventListener('pageshow', (event) => { if (event.persisted) window.location.reload(); });

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (await tryToOpen()) return;
  gift.dataset.state = 'wrong';
  input.setAttribute('aria-invalid', 'true');
  error.textContent = 'Esa no es. Probá otra vez.';
  input.select();
});

input.addEventListener('input', () => {
  hideKey();
  if (opened) return;
  tryToOpen();
  gift.dataset.state = 'closed';
  input.removeAttribute('aria-invalid');
  error.textContent = '';
  // Her eyes follow the letters across the field, a step each.
  const box = input.getBoundingClientRect();
  lookAt(box.left + box.width * Math.min(1, input.value.length / 8), box.top + box.height / 2);
});

const look = document.getElementById('gift-look');
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
const paint = createPainter(look);
let target = lookCell(0, 0, 1);
let shown = target; // where her head is now, between cells while it turns
let last = null; // the time of the last frame, null while she is still

paint.ready.then(() => paint(shown));

function lookAt(x, y) {
  const box = look.getBoundingClientRect();
  // the middle of her head is 29% down the picture
  target = lookCell(x - (box.left + box.width / 2), y - (box.top + box.height * 0.29), box.width);
  if (last === null) {
    last = performance.now();
    requestAnimationFrame(turn);
  }
}

function turn(now) {
  const ease = calm.matches ? 1 : 1 - Math.exp(-Math.max(0, now - last) / 110); // the same speed at any frame rate
  last = now;
  shown = { col: shown.col + (target.col - shown.col) * ease, row: shown.row + (target.row - shown.row) * ease };
  const arrived = Math.hypot(target.col - shown.col, target.row - shown.row) < 0.02;
  if (arrived) shown = target;
  paint(shown);
  if (arrived) last = null;
  else requestAnimationFrame(turn);
}

window.addEventListener('pointermove', (event) => { if (event.pointerType !== 'touch') lookAt(event.clientX, event.clientY); });
// Touches have their own events: the browser stops the pointer ones as soon as it takes the finger for a scroll.
for (const type of ['touchstart', 'touchmove']) window.addEventListener(type, ({ touches: [finger] }) => lookAt(finger.clientX, finger.clientY), { passive: true });
