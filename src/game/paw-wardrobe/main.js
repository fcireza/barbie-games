// Paw Wardrobe: DOM controls (radio groups, Save, Reset) next to a live canvas preview.
// Rules and persistence live in logic.js; strings come from data-strings on #game.
import { ellipse, sparkle } from '../dog.js';
import { characters } from '../characters/index.js';
import { bindPause, drawPauseOverlay } from '../pause.js';
import { getStorage, LOOK_OPTIONS, DOGS } from '../look.js';
import { measureReserve } from '../safe-area.js';
import { fitCanvas, createBaker, fitLabel, drawMotes } from '../art.js';
import { paintBoutique, drawLights, drawPopSparks, paintPlate, PODIUM_Y } from './boutique.js';
import { createWardrobe, effectProgress, popScale, swapAlpha, burstParticle, chipLeft, captionFor, fillDog, POP_SECONDS, SWAP_SECONDS, BURST_SECONDS, BURST_COUNT } from './logic.js';

const W = 960;
const H = 540;
const PREVIEW_R = 134; // radius of the preview frame: the dog is fitted to it, whatever its scale
const DOG_Y = PODIUM_Y - PREVIEW_R * 1.1; // the paws rest 1.1 radii below the centre
const baker = createBaker(); // the boutique and the caption plates at the current backing scale
const lang = document.documentElement.lang === 'en' ? 'en' : 'es';

// The pup mirrored in the polished podium, faint: only what falls on the stage itself.
function drawReflection(ctx, dog, look, time) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(W / 2, PODIUM_Y - 1, 168, 21, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha *= 0.3;
  ctx.translate(0, PODIUM_Y * 2);
  ctx.scale(1, -1);
  characters.drawFitted(ctx, dog, W / 2, DOG_Y, PREVIEW_R, time, look);
  ctx.restore();
}

// Caption of the last change, top centre and clear of the page buttons (`reserve` canvas units at the right).
function drawChip(ctx, text, reserve) {
  ctx.save();
  ctx.font = '700 24px system-ui, sans-serif';
  const w = Math.ceil(ctx.measureText(text).width) + 56;
  const x = chipLeft(W, w, reserve);
  baker.draw(ctx, `plate:${w}`, x, 16, w, 46, (g) => paintPlate(g, w, 46), 20);
  fitLabel(ctx, text, x + w / 2, 40, 24, '#ffffff');
  ctx.restore();
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function radioGroup(strings, name, ids, labelOf, current, onPick) {
  const set = el('fieldset', 'wardrobe-group');
  set.appendChild(el('legend', '', strings.groups[name]));
  const row = el('div', 'wardrobe-options');
  for (const id of ids) {
    const label = el('label', 'wardrobe-option');
    const input = el('input');
    input.type = 'radio';
    input.name = `wardrobe-${name}`;
    input.value = id;
    input.checked = id === current;
    input.addEventListener('change', () => { if (input.checked) onPick(id); });
    label.append(input, el('span', '', labelOf(id)));
    row.appendChild(label);
  }
  set.appendChild(row);
  return set;
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const ctx = canvas.getContext('2d');
  const wardrobe = createWardrobe(getStorage());
  const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

  const panel = el('div', 'wardrobe');
  const status = el('p', 'wardrobe-status');
  status.setAttribute('role', 'status');
  const groups = el('div', 'wardrobe-groups');
  panel.append(groups);

  const setStatus = (text) => { status.textContent = text; };
  // Timed effects (start times in seconds on the frame clock). Nothing starts under reduced motion or while paused:
  // those draw on demand, so changes simply show at once.
  const fx = { pop: null, swap: null, burst: null };
  let caption = null;
  let reserve = 0;
  const measure = () => { reserve = measureReserve(root, canvas); };
  const begin = (kind) => { if (!motion?.matches && !wardrobe.paused) fx[kind] = performance.now() / 1000; };
  // With reduced motion the preview only draws on demand, so redraw it after every choice.
  // While paused the preview is drawn on demand too.
  const redraw = () => { if (motion?.matches || wardrobe.paused) requestAnimationFrame(frame); };

  function render() {
    // Rebuilding the groups must not drop a keyboard user's place: refocus the checked radio of the same group.
    const focused = groups.contains(document.activeElement) ? document.activeElement.name : null;
    groups.replaceChildren();
    groups.appendChild(radioGroup(strings, 'dog', DOGS, (d) => characters.get(d).name[lang], wardrobe.dog, (kind) => {
      wardrobe.setDog(kind);
      setStatus(strings.clean);
      caption = captionFor(strings.groups.dog, characters.get(kind).name[lang]);
      begin('swap');
      render();
      redraw();
    }));
    for (const group of Object.keys(LOOK_OPTIONS)) {
      groups.appendChild(radioGroup(strings, group, LOOK_OPTIONS[group], (id) => strings.options[group][id], wardrobe.look[group], (id) => {
        wardrobe.select(group, id);
        setStatus(strings.unsaved);
        caption = captionFor(strings.groups[group], strings.options[group][id]);
        begin('pop');
        redraw();
      }));
    }
    if (focused) groups.querySelector(`input[name="${focused}"]:checked`)?.focus();
  }

  const actions = el('div', 'wardrobe-actions');
  const saveBtn = el('button', 'wardrobe-button', strings.save);
  saveBtn.type = 'button';
  saveBtn.addEventListener('click', () => {
    const ok = wardrobe.save();
    setStatus(ok ? strings.saved : strings.noStorage);
    if (ok) begin('burst');
    redraw();
  });
  const resetBtn = el('button', 'wardrobe-button wardrobe-button-secondary', strings.reset);
  resetBtn.type = 'button';
  resetBtn.addEventListener('click', () => {
    wardrobe.reset();
    setStatus(fillDog(strings.resetDone, characters.get(wardrobe.dog).name[lang]));
    caption = null;
    begin('pop');
    render();
    redraw();
  });
  actions.append(saveBtn, resetBtn);
  panel.append(actions, status);
  setStatus(strings.clean);
  render();
  root.after(panel);
  measure();
  window.addEventListener('resize', () => { measure(); redraw(); });
  document.addEventListener('fullscreenchange', () => { measure(); redraw(); });
  // the backing store follows the CSS size, also when nothing animates
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { measure(); redraw(); }).observe(canvas);

  // Only the preview animation pauses; the option controls stay usable. Nothing animates under reduced motion.
  const pause = () => {
    if (!motion?.matches && wardrobe.pause()) requestAnimationFrame(frame);
    pauseBinding.sync();
  };
  const resume = () => {
    if (wardrobe.resume()) requestAnimationFrame(frame);
    pauseBinding.sync();
  };
  const pauseBinding = bindPause({ container: root, isPaused: () => wardrobe.paused, pause, resume });
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'p' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (wardrobe.paused) resume();
    else pause();
  });
  canvas.addEventListener('pointerdown', () => { if (wardrobe.paused) resume(); });

  let shown = 0; // the animation time of the last frame, held while paused
  function frame(ms) {
    const reduced = motion?.matches === true;
    const time = reduced ? 0 : wardrobe.paused ? shown : ms / 1000;
    shown = time;
    baker.setScale(fitCanvas(canvas, ctx)); // sharp on any screen; also puts ctx back in logical units
    baker.draw(ctx, 'boutique', 0, 0, W, H, (g) => paintBoutique(g, W, H));
    drawLights(ctx, baker, time);
    drawMotes(ctx, time, { count: 18, color: '#ffe9b8', size: 1.8, reduced });
    const now = wardrobe.paused ? shown : ms / 1000;
    const swap = effectProgress(fx.swap, now, SWAP_SECONDS);
    const pop = effectProgress(fx.pop, now, POP_SECONDS);
    const burst = effectProgress(fx.burst, now, BURST_SECONDS);
    const look = wardrobe.look;
    ctx.save();
    ctx.globalAlpha = swapAlpha(swap);
    drawReflection(ctx, wardrobe.dog, look, time);
    ellipse(ctx, W / 2, PODIUM_Y - 1, 90, 12, 'rgba(70,10,60,0.35)');
    const k = popScale(pop);
    ctx.translate(W / 2, PODIUM_Y);
    ctx.scale(k, k);
    ctx.translate(-W / 2, -PODIUM_Y);
    characters.drawFitted(ctx, wardrobe.dog, W / 2, DOG_Y, PREVIEW_R, time, look);
    ctx.restore();
    drawPopSparks(ctx, W / 2, DOG_Y, pop ?? swap);
    if (burst !== null) {
      ctx.save();
      for (let i = 0; i < BURST_COUNT; i++) {
        const p = burstParticle(i, burst);
        ctx.globalAlpha = p.alpha;
        sparkle(ctx, W / 2 + p.x, DOG_Y - 30 + p.y, p.size, i % 2 ? '#ffd84a' : '#ffffff');
      }
      ctx.restore();
    }
    if (caption) drawChip(ctx, caption, reserve);
    if (wardrobe.paused) {
      drawPauseOverlay(ctx, W, H, strings.paused);
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 1)';
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(strings.resume, W / 2, H / 2 + H / 10);
      ctx.restore();
    } else if (!motion?.matches) requestAnimationFrame(frame);
  }
  if (motion && motion.addEventListener) {
    motion.addEventListener('change', () => requestAnimationFrame(frame));
  }
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
