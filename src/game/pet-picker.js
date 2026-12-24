// The pick screen shared by the games: one big pet, arrows to see the others and a button to play with it. The pet is
// the one of the game: the drawn art with its wardrobe, or, in a game that plays with the 3D models, one that turns with the finger.
// It lies over the canvas while a game is on its select screen; the game keeps its own background, title, keys and choice.
//
//   createPetPicker({ root, canvas, onChange(i), onPick(i), turns, verb }) -> { sync({ visible, index, top, bottom }) }
//       root: #game. turns: in a game that plays with the 3D models, the ids that have one; its data-art names the pictures (pets/barbie.webp; the turns are next
//       to it). onChange: another pet is looked at;
//       onPick: the button. verb: what the button says, 'play', 'choose' or 'adopt'. Call sync once a frame: index is a place in PETS, top and
//       bottom the free band of the canvas in its 960 x 540 units.
//   frameAt(angle) -> the picture of a turn for an angle in radians (dragging to the right turns the pet to the right). PURE.
//   PETS -> the ids of the players, in order.
// A turn is 36 pictures of the 3D model (design/pets-3d/atlas.html). A pet whose pictures do not come shows the drawn art, which does not turn.
import { characters } from './characters/index.js';
import { standing } from './characters/stature.js';
import { ellipse } from './dog.js';
import { loadLooks, getStorage } from './look.js';
import { reducedMotion } from './feel.js';

const PLAYERS = characters.list({ role: 'player' });
export const PETS = PLAYERS.map((p) => p.id);
const FRAMES = 36;
const PER_ROW = 6;
const FLOOR = 0.93; // where the paws are in a picture, from the top
const REST = -0.35; // radians: how a pet waits, a little to one side
const HELLO_S = 0.9; // the turn it gives when it comes in
const W = 960;
const H = 540;
const TAU = Math.PI * 2;
const TEXT = {
  es: { play: 'Jugar con {name}', choose: 'Elegir a {name}', adopt: 'Adoptar a {name}', prev: 'Anterior', next: 'Siguiente', turn: 'Arrastrá para girar', group: 'Elegí tu mascota' },
  en: { play: 'Play with {name}', choose: 'Choose {name}', adopt: 'Adopt {name}', prev: 'Previous', next: 'Next', turn: 'Drag to turn', group: 'Choose your pet' },
};

export const frameAt = (angle) => ((Math.round((-angle / TAU) * FRAMES) % FRAMES) + FRAMES) % FRAMES;

const element = (tag, className, props = {}) => Object.assign(document.createElement(tag), { className, ...props });

export function createPetPicker({ root, canvas, onChange, onPick, turns: turning = [], verb = 'play' }) {
  const lang = document.documentElement.lang === 'en' ? 'en' : 'es';
  const text = TEXT[lang];
  const box = element('div', 'pet-picker', { hidden: true });
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', text.group);
  const card = element('div', 'pet-card');
  card.setAttribute('aria-live', 'polite');
  const name = element('p', 'pet-name');
  const about = element('p', 'pet-about');
  const dots = element('p', 'pet-dots');
  dots.setAttribute('aria-hidden', 'true');
  dots.append(...PETS.map(() => element('span', '')));
  card.append(name, about, dots);
  const arrow = (d, label, sign) => element('button', 'pet-arrow', { type: 'button', ariaLabel: label, textContent: sign, onclick: () => onChange((shown + d + PETS.length) % PETS.length) });
  const view = element('canvas', 'pet-turn');
  view.setAttribute('role', 'img');
  const act = element('div', 'pet-act');
  const pick = element('button', 'card-button pet-pick', { type: 'button', onclick: () => { const i = shown; canvas.focus({ preventScroll: true }); onPick(i); } });
  const hint = element('p', 'pet-hint', { textContent: `↻ ${text.turn}` });
  act.append(pick);
  if (turning.length) act.append(hint);
  box.append(card, arrow(-1, text.prev, '‹'), view, arrow(1, text.next, '›'), act);
  canvas.after(box);
  const ctx = view.getContext('2d');

  let shown = -1;
  let angle = REST;
  let helloAt = 0; // when the pet came in, 0 once its turn is over or a finger took it
  let drawn = '';
  let place = '';
  let looks = null;
  let finger = null; // { id, x }
  const turns = new Map(); // id -> the pictures, or null while they come (or if they fail)

  const showHint = () => { // only a pet with its pictures turns
    const can = turning.includes(PETS[shown]) && turns.get(PETS[shown]) !== false;
    view.classList.toggle('turns', can);
    hint.hidden = !can;
  };
  const ask = (id) => {
    if (!turning.includes(id) || turns.has(id)) return;
    turns.set(id, null);
    const image = new Image();
    image.src = root.dataset.art.replace(/barbie(?=\.webp$)/, `turn-${id}`);
    image.decode().then(() => { turns.set(id, image); helloAt = performance.now(); }, () => { turns.set(id, false); showHint(); }); // false: the drawn art
  };

  if (turning.length) view.addEventListener('pointerdown', (e) => { finger = { id: e.pointerId, x: e.clientX }; helloAt = 0; view.setPointerCapture?.(e.pointerId); });
  view.addEventListener('pointermove', (e) => {
    if (finger?.id !== e.pointerId) return;
    angle += ((e.clientX - finger.x) / view.clientWidth) * Math.PI * 1.3;
    finger.x = e.clientX;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(type, (e) => { if (finger?.id === e.pointerId) finger = null; });

  const show = (i) => {
    shown = i;
    const pet = PLAYERS[i];
    name.textContent = pet.name[lang];
    about.textContent = pet.description[lang];
    view.setAttribute('aria-label', `${pet.name[lang]}: ${pet.description[lang]}`);
    pick.textContent = text[verb].replace('{name}', pet.name[lang]);
    [...dots.children].forEach((dot, k) => dot.classList.toggle('on', k === i));
    angle = REST;
    helloAt = performance.now();
    ask(pet.id);
    showHint();
  };

  // The box covers the free band of the canvas, wherever the page puts it.
  const fit = (top, bottom) => {
    const next = [canvas.offsetLeft, canvas.offsetTop + (canvas.offsetHeight * top) / H, canvas.offsetWidth, (canvas.offsetHeight * (bottom - top)) / H].map(Math.round).join();
    if (next === place) return;
    place = next;
    const [left, y, width, height] = next.split(',');
    Object.assign(box.style, { left: `${left}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
    view.style.width = `${view.clientHeight}px`; // without it Safari gives the column the width of the backing store
    const side = Math.round(view.clientHeight * Math.min(2, globalThis.devicePixelRatio || 1));
    view.width = side;
    view.height = side;
    drawn = '';
  };

  const paint = () => {
    const id = PETS[shown];
    const turn = turns.get(id);
    if (turn === null) { if (drawn !== 'wait') { ctx.clearRect(0, 0, view.width, view.height); drawn = 'wait'; } return; }
    let a = angle;
    if (helloAt && turn) { // it comes in turning once, and stops looking at the player
      const t = reducedMotion() ? 1 : (performance.now() - helloAt) / (HELLO_S * 1000);
      if (t >= 1) helloAt = 0;
      else a -= TAU * (1 - t) ** 3;
    }
    const k = turn ? frameAt(a) : -1;
    const time = turn || reducedMotion() ? 0 : performance.now() / 1000; // the drawn art flaps its wings
    const key = `${id}:${k}:${time}`;
    if (key === drawn) return;
    drawn = key;
    const s = view.width;
    ctx.clearRect(0, 0, s, s);
    const tall = standing(id) * s; // the paws stay on the same floor
    ellipse(ctx, s / 2, s * FLOOR, tall * 0.34, tall * 0.055, 'rgba(255,255,255,0.35)');
    ellipse(ctx, s / 2, s * FLOOR, tall * 0.27, tall * 0.04, 'rgba(30,8,50,0.3)');
    if (turn) {
      const side = turn.naturalWidth / PER_ROW;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(turn, (k % PER_ROW) * side, Math.floor(k / PER_ROW) * side, side, side, (s - tall) / 2, (s - tall) * FLOOR, tall, tall);
    } else {
      const r = tall * 0.38;
      looks ??= loadLooks(getStorage());
      characters.drawFitted(ctx, id, s / 2, s * FLOOR - r * 1.1, r, time, looks[id]);
    }
  };

  return {
    sync({ visible, index, top = 122, bottom = 466 }) {
      if (box.hidden === visible) {
        box.hidden = !visible;
        place = '';
        looks = null; // the wardrobe may have changed meanwhile
        if (!visible) { finger = null; shown = -1; }
      }
      if (!visible) return;
      if (index !== shown) show(index);
      fit(top, bottom);
      paint();
    },
  };
}
