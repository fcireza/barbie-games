// Paw Wardrobe: DOM controls (radio groups, Save, Reset) next to a live canvas preview.
// Rules and persistence live in logic.js; strings come from data-strings on #game.
import { mix, ellipse, stops, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { bindPause, drawPauseOverlay } from '../pause.js';
import { getStorage, LOOK_OPTIONS, DOGS } from '../look.js';
import { measureReserve } from '../safe-area.js';
import { createWardrobe, effectProgress, popScale, swapAlpha, burstParticle, chipLeft, captionFor, fillDog, POP_SECONDS, SWAP_SECONDS, BURST_SECONDS, BURST_COUNT } from './logic.js';

const W = 960;
const H = 540;
const PREVIEW_R = 150; // radius of the preview frame: the dog is fitted to it, whatever its scale
const lang = document.documentElement.lang === 'en' ? 'en' : 'es';

// The static layers (gradients, glow, rainbow, meadow, hearts) never change: they are drawn once into this canvas.
let backdropCache = null;
function drawStaticBackdrop(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  stops(g, [[0, '#cfeeff'], [0.6, '#fde4f2'], [1, '#ffd2ea']]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  glow(ctx, W / 2, H / 2 - 20, 300, [255, 255, 255], 0.7);
  // pastel rainbow arch behind the dog
  const bands = ['#ff8fb8', '#ffc58f', '#fff08f', '#a5f0b4', '#9ed8ff', '#c8a8ff'];
  ctx.lineWidth = 16;
  bands.forEach((c, i) => {
    ctx.strokeStyle = mix(c, 0.35);
    ctx.beginPath();
    ctx.arc(W / 2, H - 40, 380 - i * 16, Math.PI, 0);
    ctx.stroke();
  });
  // meadow
  const m = ctx.createLinearGradient(0, H - 90, 0, H);
  stops(m, [[0, '#c9f2c7'], [1, '#9fdfa8']]);
  ctx.fillStyle = m;
  ctx.beginPath();
  ctx.ellipse(W / 2, H + 40, 560, 130, 0, 0, Math.PI * 2);
  ctx.fill();
  ellipse(ctx, W / 2, H - 70, 150, 22, 'rgba(60,30,60,0.12)');
  heart(ctx, 100, 440, 22, 'rgba(224,33,138,0.5)');
  heart(ctx, 860, 430, 18, 'rgba(224,33,138,0.4)');
}

function drawBackdrop(ctx, time, reduced) {
  if (!backdropCache) {
    backdropCache = document.createElement('canvas');
    backdropCache.width = W;
    backdropCache.height = H;
    drawStaticBackdrop(backdropCache.getContext('2d'));
  }
  ctx.drawImage(backdropCache, 0, 0);
  const t = reduced ? 0 : time;
  [[130, 110], [820, 90], [190, 330], [770, 300], [480, 60]].forEach(([x, y], i) => {
    sparkle(ctx, x, y + Math.sin(t * 2 + i) * 5, 14 + (i % 2) * 6, 'rgba(255,255,255,0.9)');
  });
}

// Caption of the last change, top centre and clear of the page buttons (`reserve` canvas units at the right).
function drawChip(ctx, text, reserve) {
  ctx.save();
  ctx.font = '600 24px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 40;
  const x = chipLeft(W, w, reserve);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.strokeStyle = 'rgba(224, 33, 138, 0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, 18, w, 44, 22);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5a2a4a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, 41);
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
    const time = motion && motion.matches ? 0 : wardrobe.paused ? shown : ms / 1000;
    shown = time;
    drawBackdrop(ctx, time, motion?.matches);
    const now = wardrobe.paused ? shown : ms / 1000;
    const swap = effectProgress(fx.swap, now, SWAP_SECONDS);
    const pop = effectProgress(fx.pop, now, POP_SECONDS);
    const burst = effectProgress(fx.burst, now, BURST_SECONDS);
    const cy = H / 2 + 30;
    ctx.save();
    ctx.globalAlpha = swapAlpha(swap);
    const k = popScale(pop);
    ctx.translate(W / 2, cy);
    ctx.scale(k, k);
    ctx.translate(-W / 2, -cy);
    characters.drawFitted(ctx, wardrobe.dog, W / 2, cy, PREVIEW_R, time, wardrobe.look);
    ctx.restore();
    if (burst !== null) {
      ctx.save();
      for (let i = 0; i < BURST_COUNT; i++) {
        const p = burstParticle(i, burst);
        ctx.globalAlpha = p.alpha;
        sparkle(ctx, W / 2 + p.x, cy - 40 + p.y, p.size, i % 2 ? '#ffd84a' : '#ffffff');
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
