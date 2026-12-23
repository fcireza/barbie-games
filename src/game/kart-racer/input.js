// Kart Racer input that needs no browser: gamepad reading, merging with the keyboard/touch drive, the on-screen touch
// layout (960x540 canvas units) and button edge detection.
const W = 960;
const H = 540;
const DEADZONE = 0.15;
const TRIGGER = 0.2;
const MENU_TILT = 0.6; // how far the stick goes to count as one step in the menu

const down = (pad, i) => Boolean(pad.buttons?.[i]?.pressed);

// A standard-mapping Gamepad (or null) as { steer -1..1, throttle 0|1, brake, drift, item, pause, confirm }.
export function readGamepad(pad) {
  const out = { steer: 0, throttle: 0, brake: false, drift: false, item: false, pause: false, confirm: false };
  if (!pad) return out;
  const x = Number(pad.axes?.[0]) || 0;
  const y = Number(pad.axes?.[1]) || 0;
  const mag = Math.hypot(x, y);
  let steer = 0;
  if (mag > DEADZONE) steer = (x / mag) * (Math.min(mag, 1) - DEADZONE) / (1 - DEADZONE);
  if (down(pad, 14)) steer -= 1;
  if (down(pad, 15)) steer += 1;
  out.steer = Math.max(-1, Math.min(1, steer));
  out.throttle = down(pad, 0) || (pad.buttons?.[7]?.value ?? 0) > TRIGGER ? 1 : 0;
  out.confirm = down(pad, 0);
  out.brake = down(pad, 1);
  out.item = down(pad, 2);
  out.drift = down(pad, 5);
  out.pause = down(pad, 9);
  return out;
}

// The gamepad on the select screen, named after the key that does the same: the pad or the stick moves, X changes the
// mode and B goes back.
export function readMenu(pad) {
  const x = Number(pad?.axes?.[0]) || 0;
  const y = Number(pad?.axes?.[1]) || 0;
  const on = (i) => Boolean(pad) && down(pad, i);
  return {
    arrowleft: on(14) || x < -MENU_TILT, arrowright: on(15) || x > MENU_TILT,
    arrowup: on(12) || y < -MENU_TILT, arrowdown: on(13) || y > MENU_TILT,
    m: on(2), escape: on(1),
  };
}

// Keyboard/touch drive plus gamepad drive: the stronger steer wins, buttons are ORed, throttle takes the larger.
export function mergeInputs(a, b) {
  const steer = Math.abs(b.steer ?? 0) > Math.abs(a.steer ?? 0) ? b.steer : a.steer;
  return {
    steer: steer || 0,
    throttle: Math.max(a.throttle ?? 0, b.throttle ?? 0),
    brake: Boolean(a.brake || b.brake),
    drift: Boolean(a.drift || b.drift),
    item: Boolean(a.item || b.item),
    pause: Boolean(a.pause || b.pause),
    confirm: Boolean(a.confirm || b.confirm),
  };
}

// Which of item, pause and confirm went from released to pressed, so a held button acts once.
export function edgePressed(prev, next) {
  const edge = (k) => Boolean(next?.[k]) && !prev?.[k];
  return { item: edge('item'), pause: edge('pause'), confirm: edge('confirm') };
}

// Steer zones take the outer 35% of the width below the top-right page buttons; the action buttons sit in the middle.
export function touchLayout() {
  const zone = W * 0.35;
  return {
    left: { x: 0, y: 70, w: zone, h: H - 70 },
    right: { x: W - zone, y: 70, w: zone, h: H - 70 },
    item: { x: 352, y: H - 96, w: 80, h: 80 },
    brake: { x: 448, y: H - 80, w: 64, h: 64 },
    drift: { x: 528, y: H - 96, w: 80, h: 80 },
  };
}

// Buttons come first so they win over the zones; the zones do not overlap them anyway.
export function touchAction(p, layout = touchLayout()) {
  for (const name of ['item', 'drift', 'brake', 'left', 'right']) {
    const b = layout[name];
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return name;
  }
  return null;
}
