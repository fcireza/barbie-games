// Paw Wardrobe: DOM controls (radio groups, Save, Reset) next to a live canvas preview.
// Rules and persistence live in logic.js; strings come from data-strings on #game.
import { mix, ellipse, stops, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { bindPause, drawPauseOverlay } from '../pause.js';
import { getStorage, LOOK_OPTIONS, DOGS } from '../look.js';
import { createWardrobe } from './logic.js';

const W = 960;
const H = 540;
const PREVIEW_R = 150; // radius of the preview frame: the dog is fitted to it, whatever its scale
const lang = document.documentElement.lang === 'en' ? 'en' : 'es';

function drawBackdrop(ctx, time, reduced) {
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
  const t = reduced ? 0 : time;
  [[130, 110], [820, 90], [190, 330], [770, 300], [480, 60]].forEach(([x, y], i) => {
    sparkle(ctx, x, y + Math.sin(t * 2 + i) * 5, 14 + (i % 2) * 6, 'rgba(255,255,255,0.9)');
  });
  heart(ctx, 100, 440, 22, 'rgba(224,33,138,0.5)');
  heart(ctx, 860, 430, 18, 'rgba(224,33,138,0.4)');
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
  // With reduced motion the preview only draws on demand, so redraw it after every choice.
  // While paused the preview is drawn on demand too.
  const redraw = () => { if (motion?.matches || wardrobe.paused) requestAnimationFrame(frame); };

  function render() {
    groups.replaceChildren();
    groups.appendChild(radioGroup(strings, 'dog', DOGS, (d) => characters.get(d).name[lang], wardrobe.dog, (kind) => {
      wardrobe.setDog(kind);
      setStatus(strings.clean);
      render();
      redraw();
    }));
    for (const group of Object.keys(LOOK_OPTIONS)) {
      groups.appendChild(radioGroup(strings, group, LOOK_OPTIONS[group], (id) => strings.options[group][id], wardrobe.look[group], (id) => {
        wardrobe.select(group, id);
        setStatus(strings.unsaved);
        redraw();
      }));
    }
  }

  const actions = el('div', 'wardrobe-actions');
  const saveBtn = el('button', 'wardrobe-button', strings.save);
  saveBtn.type = 'button';
  saveBtn.addEventListener('click', () => {
    setStatus(wardrobe.save() ? strings.saved : strings.noStorage);
  });
  const resetBtn = el('button', 'wardrobe-button wardrobe-button-secondary', strings.reset);
  resetBtn.type = 'button';
  resetBtn.addEventListener('click', () => {
    wardrobe.reset();
    setStatus(strings.unsaved);
    render();
    redraw();
  });
  actions.append(saveBtn, resetBtn);
  panel.append(actions, status);
  setStatus(strings.clean);
  render();
  root.after(panel);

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
    characters.drawFitted(ctx, wardrobe.dog, W / 2, H / 2 + 30, PREVIEW_R, time, wardrobe.look);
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
