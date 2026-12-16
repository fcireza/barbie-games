// Placeholder title screen; the game task replaces this file. Strings come from data-strings on #game.
const W = 960;
const H = 540;

export function drawTitle(ctx, strings) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#bfe9ff');
  g.addColorStop(1, '#ffe3f3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#e0218a';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(strings.title, W / 2, H / 2, W - 80);
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  drawTitle(canvas.getContext('2d'), JSON.parse(root.dataset.strings));
}

if (typeof document !== 'undefined') start();
