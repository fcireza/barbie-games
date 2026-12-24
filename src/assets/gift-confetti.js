// The party when the gift opens: confetti and hearts that shoot out of the box and fall over the page, on a canvas of their own.
const COLORS = ['#e01f68', '#f0a400', '#17a673', '#1f7fe0', '#8a35c4', '#ff8fc8']; // the bulbs of the lights and the pink of the site
const BURSTS = [[0, 110], [450, 50], [900, 50]]; // when (ms) and how many pieces
const GRAVITY = 900; // px/s² in a window 775px tall; speeds follow the height

const between = (min, max) => min + Math.random() * (max - min);

function piece(x, y, scale) {
  const angle = between(-0.8, 0.8); // from straight up
  const speed = between(350, 1150) * scale;
  return {
    x, y, vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed,
    size: between(7, 13), color: COLORS[Math.floor(Math.random() * COLORS.length)], heart: Math.random() < 0.35,
    turn: between(0, 6), spin: between(-6, 6), flip: between(0, 6),
  };
}

function draw(g, p) {
  g.save();
  g.translate(p.x, p.y);
  g.fillStyle = p.color;
  if (p.heart) {
    g.rotate(Math.sin(p.turn) * 0.5);
    g.scale(p.size / 10, p.size / 10);
    g.beginPath();
    g.moveTo(0, 9);
    g.bezierCurveTo(-16, -2, -8, -13, 0, -5);
    g.bezierCurveTo(8, -13, 16, -2, 0, 9);
    g.fill();
  } else {
    g.rotate(p.turn);
    g.scale(1, Math.cos(p.flip)); // a strip of paper that tumbles
    g.fillRect(-p.size / 2, -p.size / 3, p.size, p.size / 1.5);
  }
  g.restore();
}

// Throws it from a point of the window; the canvas goes away when the last piece has fallen.
export function throwConfetti(x, y) {
  const canvas = document.createElement('canvas');
  canvas.className = 'gift-confetti';
  const { innerWidth: width, innerHeight: height } = window;
  const ratio = Math.min(2, window.devicePixelRatio);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  document.body.append(canvas);
  const g = canvas.getContext('2d');
  const scale = height / 775;
  const waiting = [...BURSTS];
  let pieces = [];
  const start = performance.now();
  let last = start;

  requestAnimationFrame(function frame(now) {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    while (waiting.length && now - start >= waiting[0][0]) pieces.push(...Array.from({ length: waiting.shift()[1] }, () => piece(x, y, scale)));
    const drag = Math.exp(-1.1 * dt);
    for (const p of pieces) {
      p.vx *= drag;
      p.vy = p.vy * drag + GRAVITY * scale * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.turn += p.spin * dt;
      p.flip += 9 * dt;
    }
    pieces = pieces.filter((p) => p.y < height + 20);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, width, height);
    for (const p of pieces) draw(g, p);
    if (pieces.length || waiting.length) requestAnimationFrame(frame);
    else canvas.remove();
  });
}
