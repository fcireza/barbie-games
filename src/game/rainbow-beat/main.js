// Rainbow Beat: drawing, input and the Web Audio synthesizer. Rules live in logic.js.
// Strings come from data-strings on #game (strings.js, `game`). All art and music are original.
import { mix, circle, ellipse, stops, glow, sparkle, heart } from '../dog.js';
import { characters } from '../characters/index.js';
import { pickLayout } from '../characters/pick.js';
import { getStorage, loadLooks, loadDog, saveDog, DOGS } from '../look.js';
import { LANES, SONGS, createRun, pressLane, advance, isFinished, meter, summary, laneForKey, PASS_RATIO, pausedScreen, resumedScreen } from './logic.js';
import { bindPause } from '../pause.js';

const W = 960;
const H = 540;
const LANE_X0 = 290;
const LANE_W = 90;
const HIT_Y = 450;
const SPEED = 280; // px per second of song time
const COUNTDOWN = 3;
const RESULT_DELAY = 0.8;
const LANE_COLORS = ['#ff5fa8', '#ffb03b', '#38c995', '#4aa8ff'];
const RAINBOW = ['#ff4d6d', '#ff9f43', '#ffd93d', '#4cd48b', '#4aa8ff', '#7b6cf6', '#c26cf0'];
const JUDGE_COLORS = { perfect: '#e0218a', good: '#1c9a6b', miss: '#6b5b7b' };

const PLAYERS = characters.list({ role: 'player' });
const lang = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'es';
const CARD_TEXT = 90; // card height below the character area
const DOG_CARDS = pickLayout(PLAYERS, { x: 60, y: 145, w: 840, h: 250, gap: 30 }).map((c) => ({ ...c, h: c.h + CARD_TEXT }));

// Base radius (before scale, as characters.draw takes it) for a character drawn alone in a `cell`: every
// player shares one base radius that fits Milo (the largest) in the cell, so Milo is drawn bigger.
const DANCER_CELL = { w: 270, h: 300 };
const RESULT_CELL = { w: 200, h: 300 };
const SONG_CELL = { w: 300, h: 120 };
const dogRadius = (id, cell) => pickLayout(PLAYERS, { x: 0, y: 0, w: cell.w * PLAYERS.length, h: cell.h, gap: 0 }).find((c) => c.id === id).base;
const SONG_CARDS = [0, 1, 2].map((i) => ({ x: 70 + i * 290, y: 190, w: 260, h: 230 }));
const MUTE_BTN = { x: 730, y: 478, w: 200, h: 38 };
const RESULT_BTNS = [{ x: 250, y: 420, w: 220, h: 56 }, { x: 490, y: 420, w: 220, h: 56 }];

export function createUi(dog = 0) {
  return { screen: 'dog', dog, song: 0, run: null, time: 0, muted: false, hold: [-9, -9, -9, -9], popup: null, finishedAt: null, result: null };
}

const inside = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

function panel(ctx, x, y, w, h, radius, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function text(ctx, str, x, y, size, align = 'center', color = '#5b2a5b', maxWidth = W - 40) {
  ctx.font = `bold ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(str, x, y, maxWidth);
}

function background(ctx, time) {
  ctx.fillStyle = stops(ctx.createLinearGradient(0, 0, 0, H), [[0, '#bfe9ff'], [0.65, '#f3dcff'], [1, '#ffe3f3']]);
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 5; i++) {
    const x = ((i * 230 + time * 12) % (W + 240)) - 120;
    const y = 50 + ((i * 97) % 160);
    ellipse(ctx, x, y, 70, 22, 'rgba(255,255,255,0.55)');
    ellipse(ctx, x + 36, y - 14, 40, 20, 'rgba(255,255,255,0.55)');
  }
}

const dogKind = (ui) => DOGS[ui.dog];

function drawTitleBar(ctx, strings, heading, hint) {
  panel(ctx, W / 2 - 330, 20, 660, 112, 30, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.9)');
  text(ctx, strings.title, W / 2, 66, 40, 'center', '#e0218a', 620);
  text(ctx, heading, W / 2, 98, 24, 'center', '#5b2a5b', 620);
  if (hint) text(ctx, hint, W / 2, 124, 16, 'center', '#6b4a6b', 620);
}

function drawDogPick(ctx, ui, strings, looks, time) {
  drawTitleBar(ctx, strings, strings.pickDog, strings.pickHint);
  DOG_CARDS.forEach((card, i) => {
    const on = i === ui.dog;
    if (on) glow(ctx, card.x + card.w / 2, card.y + card.h / 2, 230, '255,120,190', 0.45);
    panel(ctx, card.x, card.y, card.w, card.h, 28, stops(ctx.createLinearGradient(0, card.y, 0, card.y + card.h), [[0, 'rgba(255,255,255,0.95)'], [1, 'rgba(255,230,246,0.9)']]), on ? '#e0218a' : 'rgba(224,33,138,0.25)');
    if (on) {
      ctx.strokeStyle = '#e0218a';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    const c = characters.get(card.id);
    characters.draw(ctx, card.id, card.cx, card.cy, card.base, time + i, looks[card.id]);
    text(ctx, c.name[lang], card.cx, card.y + card.h - 56, 30, 'center', on ? '#e0218a' : '#5b2a5b', card.w - 30);
    text(ctx, c.description[lang], card.cx, card.y + card.h - 26, 14, 'center', '#6b4a6b', card.w - 30);
  });
}

function drawSongs(ctx, ui, strings, looks, time) {
  drawTitleBar(ctx, strings, strings.songsTitle, strings.songsHint);
  SONG_CARDS.forEach((card, i) => {
    const on = i === ui.song;
    const song = SONGS[i];
    if (on) glow(ctx, card.x + card.w / 2, card.y + card.h / 2, 200, '255,120,190', 0.4);
    panel(ctx, card.x, card.y, card.w, card.h, 26, 'rgba(255,255,255,0.88)', on ? '#e0218a' : 'rgba(224,33,138,0.25)');
    if (on) {
      ctx.strokeStyle = '#e0218a';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    RAINBOW.forEach((c, k) => { ctx.fillStyle = c; ctx.fillRect(card.x + 40 + k * 26, card.y + 24, 22, 8 + i * 6); });
    text(ctx, strings.songNames[i], card.x + card.w / 2, card.y + 100, 26, 'center', on ? '#e0218a' : '#5b2a5b', card.w - 24);
    text(ctx, strings.songLevels[i], card.x + card.w / 2, card.y + 138, 22, 'center', '#5b2a5b', card.w - 24);
    text(ctx, `${song.notes.length} ${strings.notes} · ${song.bpm} BPM`, card.x + card.w / 2, card.y + 176, 18, 'center', '#6b4a6b', card.w - 24);
    for (let k = 0; k <= i; k++) heart(ctx, card.x + card.w / 2 + (k - i / 2) * 34, card.y + 204, 12, '#ff5fa8');
  });
  characters.draw(ctx, dogKind(ui), 480, 480, dogRadius(dogKind(ui), SONG_CELL), time, looks[dogKind(ui)]);
}

function drawLanes(ctx, ui, strings, now) {
  const x1 = LANE_X0 + LANES * LANE_W;
  panel(ctx, LANE_X0 - 10, 10, LANES * LANE_W + 20, H - 20, 24, 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0.85)');
  for (let l = 0; l < LANES; l++) {
    const x = LANE_X0 + l * LANE_W;
    ctx.fillStyle = stops(ctx.createLinearGradient(0, 0, 0, H), [[0, mix(LANE_COLORS[l], 0.8, 0.12)], [1, mix(LANE_COLORS[l], 0.5, 0.3)]]);
    ctx.fillRect(x + 3, 14, LANE_W - 6, H - 28);
    const age = now - ui.hold[l];
    if (age >= 0 && age < 0.3) glow(ctx, x + LANE_W / 2, HIT_Y, 90, '255,255,255', 0.7 * (1 - age / 0.3));
  }
  // hit line and receptors
  ctx.fillStyle = 'rgba(224,33,138,0.55)';
  ctx.fillRect(LANE_X0, HIT_Y - 3, x1 - LANE_X0, 6);
  for (let l = 0; l < LANES; l++) {
    const cx = LANE_X0 + l * LANE_W + LANE_W / 2;
    circle(ctx, cx, HIT_Y, 30, 'rgba(255,255,255,0.6)');
    ctx.beginPath();
    ctx.arc(cx, HIT_Y, 30, 0, Math.PI * 2);
    ctx.strokeStyle = LANE_COLORS[l];
    ctx.lineWidth = 4;
    ctx.stroke();
    text(ctx, strings.laneKeys[l], cx, HIT_Y + 56, 22, 'center', '#5b2a5b', 40);
  }
  // notes
  if (ui.run) {
    for (const n of ui.run.notes) {
      if (n.result !== null) continue;
      const y = HIT_Y - (n.time - ui.time) * SPEED;
      if (y < -40 || y > H + 40) continue;
      const cx = LANE_X0 + n.lane * LANE_W + LANE_W / 2;
      glow(ctx, cx, y, 44, '255,255,255', 0.5);
      circle(ctx, cx, y, 27, mix(LANE_COLORS[n.lane], -0.2));
      circle(ctx, cx, y, 23, stops(ctx.createRadialGradient(cx - 6, y - 8, 3, cx, y, 24), [[0, mix(LANE_COLORS[n.lane], 0.6)], [1, LANE_COLORS[n.lane]]]));
      text(ctx, strings.laneKeys[n.lane], cx, y + 7, 20, 'center', '#ffffff', 30);
    }
  }
  // judgement word
  const p = ui.popup;
  if (p && now - p.at < 0.7) {
    const k = (now - p.at) / 0.7;
    ctx.globalAlpha = 1 - k * k;
    text(ctx, strings[p.kind], LANE_X0 + (LANES * LANE_W) / 2, HIT_Y - 90 - k * 30, 34, 'center', JUDGE_COLORS[p.kind], LANES * LANE_W - 20);
    if (p.kind === 'perfect') sparkle(ctx, LANE_X0 + (LANES * LANE_W) / 2 + 105, HIT_Y - 100 - k * 30, 10, '#ffd93d');
    ctx.globalAlpha = 1;
  }
}

function drawSidePanel(ctx, ui, strings, now) {
  const x = 700;
  panel(ctx, x, 20, 240, 440, 28, 'rgba(255,255,255,0.72)', 'rgba(255,255,255,0.9)');
  text(ctx, strings.songNames[ui.song], x + 120, 52, 20, 'center', '#e0218a', 210);
  text(ctx, strings.score, x + 120, 88, 18, 'center', '#6b4a6b', 210);
  text(ctx, String(ui.run.score), x + 120, 124, 36, 'center', '#5b2a5b', 210);
  text(ctx, `${strings.combo} ${ui.run.combo}`, x + 120, 160, 24, 'center', '#e0218a', 210);
  // rainbow meter
  const mx = x + 30;
  const my = 190;
  const mh = 250;
  const mw = 44;
  panel(ctx, mx, my, mw, mh, 18, 'rgba(255,255,255,0.8)', 'rgba(224,33,138,0.4)');
  const fill = meter(ui.run) * mh;
  if (fill > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 18);
    ctx.clip();
    RAINBOW.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(mx, my + mh - ((i + 1) * mh) / RAINBOW.length, mw, mh / RAINBOW.length + 1); });
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(mx, my, mw, mh - fill);
    ctx.restore();
  }
  const ty = my + mh * (1 - PASS_RATIO);
  ctx.fillStyle = '#e0218a';
  ctx.fillRect(mx - 6, ty - 1.5, mw + 12, 3);
  text(ctx, '70%', mx + mw + 12, ty + 6, 16, 'left', '#e0218a', 70);
  text(ctx, strings.meter, mx + mw / 2, my + mh + 20, 15, 'center', '#6b4a6b', 90);
}

function drawMuteButton(ctx, ui, strings) {
  panel(ctx, MUTE_BTN.x, MUTE_BTN.y, MUTE_BTN.w, MUTE_BTN.h, 19, 'rgba(255,255,255,0.8)', 'rgba(224,33,138,0.4)');
  text(ctx, ui.muted ? strings.soundOff : strings.soundOn, MUTE_BTN.x + MUTE_BTN.w / 2, MUTE_BTN.y + 26, 17, 'center', '#5b2a5b', MUTE_BTN.w - 16);
}

function drawPlay(ctx, ui, strings, looks, now) {
  drawLanes(ctx, ui, strings, now);
  drawSidePanel(ctx, ui, strings, now);
  drawMuteButton(ctx, ui, strings);
  const bpm = SONGS[ui.song].bpm;
  const beat = Math.max(0, ui.time) * (bpm / 60);
  const bounce = ui.screen === 'paused' ? 0 : Math.abs(Math.sin(Math.PI * beat)) * 16;
  const kind = dogKind(ui);
  const r = dogRadius(kind, DANCER_CELL);
  glow(ctx, 140, 380, 130, '255,255,255', 0.5);
  characters.draw(ctx, kind, 140, 360 - bounce, r, now * (ui.screen === 'paused' ? 0.2 : 1.4 + bpm / 120), looks[kind]);
  for (let i = 0; i < ui.run.combo && i < 3; i++) heart(ctx, 90 + i * 50, 360 - r * characters.get(kind).scale * 1.25 - 20 - bounce * 0.5, 14, '#ff5fa8');
  if (ui.time < 0 && ui.screen === 'play') {
    text(ctx, String(Math.ceil(-ui.time)), LANE_X0 + (LANES * LANE_W) / 2, 250, 120, 'center', '#e0218a', 150);
  } else if (ui.time >= 0 && ui.time < 0.7 && ui.screen === 'play') {
    text(ctx, strings.go, LANE_X0 + (LANES * LANE_W) / 2, 250, 80, 'center', '#e0218a', LANES * LANE_W);
  }
}

function drawPaused(ctx, strings) {
  ctx.fillStyle = 'rgba(255,240,250,0.6)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 230, 190, 460, 150, 30, 'rgba(255,255,255,0.92)', '#e0218a');
  text(ctx, strings.paused, W / 2, 248, 48, 'center', '#e0218a', 420);
  text(ctx, strings.pausedHint, W / 2, 300, 22, 'center', '#5b2a5b', 420);
}

function drawResults(ctx, ui, strings, looks, now) {
  const r = ui.result;
  panel(ctx, 200, 40, 560, 460, 34, 'rgba(255,255,255,0.88)', r.passed ? '#e0218a' : 'rgba(224,33,138,0.4)');
  text(ctx, strings.songNames[ui.song], W / 2, 90, 26, 'center', '#6b4a6b', 500);
  text(ctx, r.passed ? strings.passed : strings.failed, W / 2, 140, r.passed ? 38 : 26, 'center', '#e0218a', 520);
  for (let i = 0; i < 3; i++) heart(ctx, W / 2 + (i - 1) * 54, 190, 22, i < r.stars ? '#ff5fa8' : 'rgba(150,120,150,0.3)');
  text(ctx, `${strings.score}: ${r.score}`, W / 2, 250, 30, 'center', '#5b2a5b', 500);
  text(ctx, `${strings.hits}: ${r.hits}/${r.total} (${Math.round(r.ratio * 100)}%)`, W / 2, 292, 24, 'center', '#5b2a5b', 500);
  text(ctx, `${strings.bestCombo}: ${r.maxCombo}`, W / 2, 328, 24, 'center', '#5b2a5b', 500);
  text(ctx, `${strings.perfect} ${ui.run.perfect} · ${strings.good} ${ui.run.good} · ${strings.miss} ${ui.run.miss}`, W / 2, 364, 20, 'center', '#6b4a6b', 520);
  const primary = r.passed && ui.song < SONGS.length - 1 ? strings.next : strings.retry;
  [strings.back, primary].forEach((label, i) => {
    const b = RESULT_BTNS[i];
    panel(ctx, b.x, b.y, b.w, b.h, 28, i === 1 ? '#e0218a' : 'rgba(255,255,255,0.9)', '#e0218a');
    text(ctx, label, b.x + b.w / 2, b.y + 36, 22, 'center', i === 1 ? '#ffffff' : '#e0218a', b.w - 20);
  });
  text(ctx, strings.resultsHint, W / 2, 492, 15, 'center', '#6b4a6b', 500);
  const kind = dogKind(ui);
  characters.draw(ctx, kind, 100, 360 - Math.abs(Math.sin(now * 4)) * (r.passed ? 18 : 0), dogRadius(kind, RESULT_CELL), now, looks[kind]);
}

export function render(ctx, ui, strings, looks, now) {
  background(ctx, now);
  if (ui.screen === 'dog') drawDogPick(ctx, ui, strings, looks, now);
  else if (ui.screen === 'songs') drawSongs(ctx, ui, strings, looks, now);
  else if (ui.screen === 'results') drawResults(ctx, ui, strings, looks, now);
  else {
    drawPlay(ctx, ui, strings, looks, now);
    if (ui.screen === 'paused') drawPaused(ctx, strings);
  }
}

// --- Web Audio synthesizer (oscillators and gains only) ------------------------
const freq = (midi) => 440 * 2 ** ((midi - 69) / 12);

function createAudio() {
  const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.connect(ctx.destination);
    return { ctx, master, nodes: [] };
  } catch {
    return null;
  }
}

function tone(audio, type, midi, at, dur, vol) {
  const { ctx } = audio;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq(midi);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g);
  g.connect(audio.master);
  osc.start(at);
  osc.stop(at + dur + 0.05);
  audio.nodes.push(osc);
  osc.onended = () => { audio.nodes = audio.nodes.filter((o) => o !== osc); };
}

// Schedules the melody plus a soft bass pulse; song time 0 is audio time `t0`.
function scheduleSong(audio, song, t0) {
  const beat = 60 / song.bpm;
  const notes = song.notes;
  notes.forEach((n, i) => {
    const next = notes[i + 1] ? notes[i + 1].time - n.time : 0.6;
    tone(audio, 'triangle', n.pitch, t0 + n.time, Math.min(0.5, Math.max(0.12, next * 0.95)), 0.28);
  });
  const roots = [48, 45, 43, 43];
  const end = notes[notes.length - 1].time;
  for (let t = 2, i = 0; t <= end + 0.01; t += beat * 2, i++) tone(audio, 'sine', roots[i % roots.length], t0 + t, beat * 1.8, 0.22);
}

function ping(audio, kind) {
  if (!audio) return;
  const at = audio.ctx.currentTime;
  tone(audio, 'sine', kind === 'perfect' ? 96 : 88, at, 0.12, 0.12);
}

function start() {
  const root = document.getElementById('game');
  const canvas = document.getElementById('game-canvas');
  if (!root || !canvas) return;
  const strings = JSON.parse(root.dataset.strings);
  const ctx = canvas.getContext('2d');
  const storage = getStorage();
  const looks = loadLooks(storage);
  const ui = createUi(Math.max(0, DOGS.indexOf(loadDog(storage))));
  let audio = null;

  const ensureAudio = () => {
    if (!audio) audio = createAudio();
    if (audio) {
      audio.master.gain.value = ui.muted ? 0 : 0.5;
      if (audio.ctx.state === 'suspended' && ui.screen !== 'paused') audio.ctx.resume?.();
    }
  };
  const setMuted = (m) => {
    ui.muted = m;
    if (audio) audio.master.gain.value = m ? 0 : 0.5;
  };
  const stopSong = () => {
    if (!audio) return;
    for (const o of audio.nodes) { try { o.stop(); } catch { /* already stopped */ } }
    audio.nodes = [];
  };
  const startSong = () => {
    stopSong();
    ui.run = createRun(SONGS[ui.song]);
    ui.finishedAt = null;
    ui.popup = null;
    ui.time = -COUNTDOWN;
    ui.screen = 'play';
    if (audio) {
      audio.ctx.resume?.();
      audio.t0 = audio.ctx.currentTime + COUNTDOWN;
      scheduleSong(audio, SONGS[ui.song], audio.t0);
    }
  };
  // pause()/resume() are no-ops unless a song is in progress / paused (dog, songs and results screens have
  // nothing to pause), so the blur handler, the page button and the tab-hidden auto-pause never double-pause.
  // Every change reports to the page button through binding.sync() (DOM wiring only, no test harness: the
  // screen decision is covered in test/rainbow-beat.test.js).
  let binding = null;
  const pause = () => {
    if (ui.screen !== 'play') return;
    ui.screen = pausedScreen(ui.screen);
    audio?.ctx.suspend?.();
    binding?.sync();
  };
  const resume = () => {
    if (ui.screen !== 'paused') return;
    ui.screen = resumedScreen(ui.screen);
    audio?.ctx.resume?.();
    binding?.sync();
  };
  binding = bindPause({ container: root, isPaused: () => ui.screen === 'paused', pause, resume });
  const chooseDog = (i) => { ui.dog = i; saveDog(storage, DOGS[i]); ui.screen = 'songs'; };
  const finishPrimary = () => {
    if (ui.result.passed && ui.song < SONGS.length - 1) ui.song += 1;
    startSong();
  };
  const press = (lane, now) => {
    ui.hold[lane] = now;
    if (ui.time < 0) return;
    const out = pressLane(ui.run, lane, ui.time);
    if (!out.judgement) return;
    ui.run = out.run;
    ui.popup = { kind: out.judgement, at: now };
    ping(audio, out.judgement);
  };
  const toCanvas = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  const confirm = () => {
    if (ui.screen === 'dog') chooseDog(ui.dog);
    else if (ui.screen === 'songs') startSong();
    else if (ui.screen === 'results') finishPrimary();
    else if (ui.screen === 'paused') resume();
  };

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && e.target.closest?.('a, button')) return;
    const lane = laneForKey(k);
    const handled = lane !== null || ['p', 'escape', 'enter', ' ', 'm'].includes(k);
    if (!handled) return;
    e.preventDefault();
    if (e.repeat && lane !== null) return;
    if (e.repeat) return;
    ensureAudio();
    const now = performance.now() / 1000;
    if (k === 'm') setMuted(!ui.muted);
    else if (k === 'p' || k === 'escape') {
      if (ui.screen === 'play') pause();
      else if (ui.screen === 'paused') resume();
      else if (k === 'escape' && ui.screen === 'songs') ui.screen = 'dog';
      else if (k === 'escape' && ui.screen === 'results') ui.screen = 'songs';
    } else if (k === 'enter' || k === ' ') confirm();
    else if (ui.screen === 'dog' && (k === 'arrowleft' || k === 'arrowright')) ui.dog = Math.max(0, Math.min(DOG_CARDS.length - 1, ui.dog + (k === 'arrowleft' ? -1 : 1)));
    else if (ui.screen === 'songs' && (k === 'arrowleft' || k === 'arrowright')) ui.song = Math.max(0, Math.min(SONGS.length - 1, ui.song + (k === 'arrowleft' ? -1 : 1)));
    else if (ui.screen === 'play' && lane !== null) press(lane, now);
  });
  window.addEventListener('blur', () => { ui.hold = [-9, -9, -9, -9]; pause(); });

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    const p = toCanvas(e);
    const now = performance.now() / 1000;
    if ((ui.screen === 'play' || ui.screen === 'paused') && inside(MUTE_BTN, p)) { setMuted(!ui.muted); return; }
    if (ui.screen === 'dog') {
      const i = DOG_CARDS.findIndex((c) => inside(c, p));
      if (i >= 0) chooseDog(i);
    } else if (ui.screen === 'songs') {
      const i = SONG_CARDS.findIndex((c) => inside(c, p));
      if (i >= 0) { ui.song = i; startSong(); }
    } else if (ui.screen === 'play') {
      const lane = Math.floor((p.x - LANE_X0) / LANE_W);
      if (p.x >= LANE_X0 && lane < LANES) press(lane, now);
    } else if (ui.screen === 'paused') resume();
    else if (ui.screen === 'results') {
      if (inside(RESULT_BTNS[0], p)) ui.screen = 'songs';
      else if (inside(RESULT_BTNS[1], p)) finishPrimary();
    }
  });

  let last = performance.now();
  const frame = (nowMs) => {
    const dt = Math.min(0.1, (nowMs - last) / 1000);
    last = nowMs;
    const now = nowMs / 1000;
    if (ui.screen === 'play') {
      if (audio) { if (audio.ctx.state === 'running') ui.time = audio.ctx.currentTime - audio.t0; } else ui.time += dt;
      const before = ui.run.miss;
      ui.run = advance(ui.run, ui.time);
      if (ui.run.miss > before) ui.popup = { kind: 'miss', at: now };
      if (isFinished(ui.run)) {
        if (ui.finishedAt === null) ui.finishedAt = ui.time;
        else if (ui.time - ui.finishedAt > RESULT_DELAY) {
          ui.result = summary(ui.run);
          ui.screen = 'results';
          stopSong();
        }
      }
    }
    render(ctx, ui, strings, looks, now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') start();
