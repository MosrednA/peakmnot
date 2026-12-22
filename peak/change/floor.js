// The playfield: Vendor's motherboard, with the escape plan Mnot chalked over it (story.js). Everything on it is lit
// from below, as on a real pinball table: the six locks, the footprints that go to the way out as the price is paid, the
// sunrise behind it, the caffeine ring round the bumpers, the PIN. Signals run along the copper from whatever was hit
// to the big coin, and the board lights up round Mnot.
// Three textures: the picture; which lamp is where (id, how much); and the copper (how far along, which line).
import * as THREE from 'three';
import { noOutline, RAMPS } from '../look/look.js';
import { LOCKS, MAIN, MID, RAILS, SIDE, SLINGS } from './table.js';
import { neonBeat, neonTime } from './neon.js';

const DEEP = 46, WIDE = 2 * SIDE, LAMPS = 50, LINES = 24, RIPPLES = 8;
const DISC = MAIN.discs[0], EXIT = { x: MID, y: 0.4, r: 7.1 }, COLD = { x: MID, y: 31.8, r: 5.7 };
const LAMP = { lock: 0, step: 6, pin: 16, kick: 20, rail: 22, slot: 25, bumper: 26, caffeine: 30, dawn: 42, cold: 43, cash: 44, mnot: 45, lane: 49 };
const STEPS = 10, CUPS = 12;
const LINE = { bumper: 0, mnot: 1, sling: 2, rail: 4, pin: 7, flip: 11, kick: 13, idle: 15 };       // up to 24
const IDLE = LINES - LINE.idle;
const TAU = Math.PI * 2;

function layer(scale) {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(WIDE * scale), height: Math.round(DEEP * scale) }), g = canvas.getContext('2d');
  g.setTransform(scale, 0, 0, -scale, SIDE * scale, canvas.height);          // in metres, y up the table
  g.lineCap = g.lineJoin = 'round';
  return { canvas, g };
}
const trace = (g, points) => { g.beginPath(); points.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); };
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
function words(g, text, x, y, size, color, { turn = 0, align = 'center', weight = 700 } = {}) {
  g.save();
  g.translate(x, y); g.rotate(turn); g.scale(size / 100, -size / 100);
  Object.assign(g, { font: `${weight} 100px Fredoka, sans-serif`, textAlign: align, textBaseline: 'middle', fillStyle: color });
  g.fillText(text, 0, 5);
  g.restore();
}
// the same numbers every time
const dice = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const inside = (x, y, room = 0) => Math.hypot(x - DISC.x, y - DISC.y) < 7.05 + room || Math.hypot(x - EXIT.x, y - EXIT.y) < EXIT.r + 0.2 + room
  || Math.hypot(x - COLD.x, y - COLD.y) < COLD.r + room || x > 8.35 - room && y < 18.5 || Math.hypot(x - MAIN.slot.x, y - MAIN.slot.y) < 2.4 + room;

// ------------------------------------------------------------------ the copper: from what is hit to the big coin

function wiring() {
  const lines = [], add = (id, ...points) => lines.push({ id, points }), flip = ([x, y]) => [2 * MID - x, y];
  for (const o of [-0.28, 0, 0.28]) {
    const down = [[MID - 4.2 + o, 27.6], [MID - 4.2 + o, 24.6 - o], [MID - 3.4 + o, 23.8 - o]];
    add(LINE.bumper, ...down); add(LINE.bumper, ...down.map(flip));
    add(LINE.mnot, [MID + o * 2, 25], [MID + o * 2, 24.3]);
    [[-6.1, 24.6, -5.3, 22.8], [5.4, 24.6, 4.2, 22.8]].forEach(([x0, y0, x1, y1], i) => add(LINE.rail + i, [x0 + o, y0], [x0 + o, y1 + 1.2 + o], [x1 + o, y1 + o * 0.4]));
    add(LINE.rail + 2, [-8.7 + o, 22.9], [-8.7 + o, 22.6 + o], [-6.6 + o, 20.6 + o]);
    [[-8, 17.75], [-8, 20.35], [6.6, 15.95], [7.3, 18.8]].forEach(([x, y], i) => add(LINE.pin + i, [x, y + o], [i < 2 ? -7 : 5.6, y + o + (i === 1 ? -0.6 : 0)]));
    for (const s of [0, 1]) {
      const side = p => s ? flip(p) : p;
      add(LINE.sling + s, ...[[MID - 6.4 - o, 9.2], [MID - 6.4 - o, 11.9 + o], [MID - 5.3, 13 + o]].map(side));
      add(LINE.flip + s, ...[[MID - 4.5 + o, 5.8], [MID - 4.5 + o, 6.6], [MID - 3.2 + o, 9.4 + o], [MID - 2.4 + o, 11.2]].map(side));
      add(LINE.kick + s, ...[[MID - 8 - o, 6], [MID - 8 - o, 13], [MID - 6.4 - o, 14.6]].map(side));
    }
  }
  // the rest of the board: lines that wander over whatever is free
  const roll = dice(1337), G = 0.4, taken = new Set(), key = (i, j) => i * 1000 + j, ends = [];
  const free = (i, j) => { const x = i * G, y = j * G; return Math.abs(x) < 9.7 && y > 0.8 && y < 45 && (y < 35 || Math.hypot(x, (y - 35) * 0.95) < 9.6) && !inside(x, y, 0.15) && !taken.has(key(i, j)); };
  const ways = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
  for (let n = 0; n < 900; n++) {
    let i = Math.round((roll() * 2 - 1) * 24), j = Math.round(roll() * 112), way = 2 * Math.floor(roll() * 4);
    if (!free(i, j)) continue;
    const points = [[i * G, j * G]], most = 5 + Math.floor(roll() * 26);
    taken.add(key(i, j));
    for (let k = 0; k < most; k++) {
      const tries = [way, ...(roll() < 0.5 ? [way + 1, way + 7] : [way + 7, way + 1])].map(w => w % 8), next = (roll() < 0.12 ? tries.slice(1) : tries).find(w => free(i + ways[w][0], j + ways[w][1]));
      if (next === undefined) break;
      way = next; i += ways[way][0]; j += ways[way][1];
      taken.add(key(i, j));
      points.push([i * G, j * G]);
    }
    if (points.length < 4) continue;
    add(LINE.idle + n % IDLE, ...points);
    ends.push(points[0], points.at(-1));
  }
  return { lines, ends };
}

function copper({ lines }) {
  const { canvas, g } = layer(38);
  g.fillStyle = '#000'; g.fillRect(-SIDE, 0, WIDE, DEEP);
  g.lineCap = 'butt';
  g.lineWidth = 0.15;
  for (const { id, points } of lines) {
    const far = [0];
    for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const all = far.at(-1), n = Math.max(2, Math.ceil(all / 0.16)), at = s => { let i = 1; while (i < far.length - 1 && far[i] < s) i++; const k = (s - far[i - 1]) / (far[i] - far[i - 1]); return points[i].map((v, j) => points[i - 1][j] + (v - points[i - 1][j]) * k); };
    for (let k = 0; k < n; k++) { g.strokeStyle = `rgb(${Math.round(255 * (k + 0.5) / n)}, 255, ${id * 10 + 5})`; trace(g, [at(all * k / n), at(Math.min(all, all * (k + 1.25) / n))]); g.stroke(); }
  }
  return canvas;
}

// ------------------------------------------------------------------ the picture, and its lamps

function artwork({ lines, ends }) {
  const art = layer(76), lamps = layer(38), { g } = art, d = lamps.g, roll = dice(404);
  d.fillStyle = '#000'; d.fillRect(-SIDE, 0, WIDE, DEEP);
  d.globalCompositeOperation = 'lighter';
  // lamp(id, shape): the same shape on the lamp map
  const lamp = (id, shape) => {
    shape(d); d.fillStyle = `rgb(${id * 5 + 2}, 0, 0)`; d.fill();
    shape(d); d.fillStyle = 'rgb(0, 255, 0)'; d.fill();
  };
  const fill = (color, shape) => { shape(g); g.fillStyle = color; g.fill(); };
  const line = (color, width, shape) => { shape(g); g.strokeStyle = color; g.lineWidth = width; g.stroke(); };
  const clear = shape => { d.globalCompositeOperation = 'source-over'; shape(d); d.fillStyle = d.strokeStyle = '#000'; d.lineWidth = 0.4; d.fill(); d.stroke(); d.globalCompositeOperation = 'lighter'; };
  const insert = (id, color, shape, rim = '#0b1030') => { clear(shape); fill(color, shape); line(rim, 0.09, shape); lamp(id, shape); };

  // the board itself, from the warm end at the way out to the cold end at the back
  const sheet = g.createLinearGradient(0, 0, 0, DEEP);
  for (const [at, color] of [[0, '#34205f'], [0.3, '#1c2a63'], [0.55, '#123f63'], [0.8, '#1b3f7a'], [1, '#2b2f7c']]) sheet.addColorStop(at, color);
  g.fillStyle = sheet; g.fillRect(-SIDE, 0, WIDE, DEEP);
  g.fillStyle = '#ffffff0c';
  for (let y = 0.4; y < DEEP; y += 0.8) for (let x = -9.6; x < 10; x += 0.8) { circle(g, x, y, 0.05); g.fill(); }
  for (const { id, points } of lines) { line('#071233', 0.25, c => trace(c, points)); line(id >= LINE.idle ? '#2f8c96' : '#d9a441', 0.12, c => trace(c, points)); }
  for (const [x, y] of ends) { fill('#8fd6cf', c => circle(c, x, y, 0.15)); fill('#0c1a3c', c => circle(c, x, y, 0.07)); }

  // chips, each with a job
  const chip = (x, y, w, h, name, what, color = '#141a3a') => {
    g.fillStyle = '#b9c4e6';
    for (let i = 0.3; i < w - 0.1; i += 0.36) for (const s of [-1, 1]) g.fillRect(x - w / 2 + i - 0.06, y + s * (h / 2 + 0.06) - 0.12, 0.14, 0.24);
    const body = c => { c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, 0.12); };
    fill(color, body); line('#4d5a94', 0.05, body);
    fill('#4d5a94', c => circle(c, x - w / 2 + 0.26, y + h / 2 - 0.26, 0.09));
    words(g, name, x, y + 0.18, 0.44, '#dfe8ff'); words(g, what, x, y - 0.28, 0.26, '#8fa3dc', { weight: 600 });
  };
  chip(7.4, 30.6, 3.1, 1.3, 'OPINIONS', '64 GB, all in use');
  chip(-8, 38.6, 2.9, 1.3, 'PATIENCE', 'discontinued');
  chip(7.3, 38.9, 3.2, 1.3, 'CHANGE', 'returns null');
  chip(7.5, 26.1, 2.6, 1.2, 'FEELINGS', 'not a bug');
  chip(-8, 32.4, 2.5, 1.2, 'EXIT.SYS', 'file not found');
  chip(-5.9, 42.2, 3, 1.2, 'LOCK-IN', 'do not remove');

  // ---------- the way out: the world outside, as Mnot remembers it. It gets light as the price is paid
  const exit = c => { c.beginPath(); c.arc(EXIT.x, EXIT.y, EXIT.r, 0, Math.PI); c.closePath(); };
  g.save(); exit(g); g.clip();
  const sky = g.createRadialGradient(EXIT.x, EXIT.y + 0.9, 0.4, EXIT.x, EXIT.y, EXIT.r);
  for (const [at, color] of [[0, '#fff0b0'], [0.2, '#ffc55c'], [0.42, '#ff8a5c'], [0.68, '#d8558f'], [1, '#6b3fa8']]) sky.addColorStop(at, color);
  g.fillStyle = sky; g.fillRect(-SIDE, 0, WIDE, 8);
  for (let i = 0; i < 17; i++) { const a = Math.PI * (i + 0.5) / 17; g.fillStyle = '#ffffff22'; g.beginPath(); g.moveTo(EXIT.x, 1.3); g.lineTo(EXIT.x + 9 * Math.cos(a - 0.045), 1.3 + 9 * Math.sin(a - 0.045)); g.lineTo(EXIT.x + 9 * Math.cos(a + 0.045), 1.3 + 9 * Math.sin(a + 0.045)); g.fill(); }
  const range = (color, base, peaks, snow) => peaks.forEach(([x, h, w]) => {
    g.fillStyle = color; trace(g, [[MID + x - w, base], [MID + x - 0.2 * w, base + 0.62 * h], [MID + x, base + h], [MID + x + 0.3 * w, base + 0.5 * h], [MID + x + w, base]]); g.fill();
    if (snow) { g.fillStyle = snow; trace(g, [[MID + x - 0.17 * w, base + 0.67 * h], [MID + x, base + h], [MID + x + 0.17 * w, base + 0.72 * h], [MID + x + 0.06 * w, base + 0.62 * h], [MID + x - 0.03 * w, base + 0.74 * h]]); g.fill(); }
  });
  range('#a5508f', 1, [[-5.2, 3.3, 2.2], [-2.7, 2.5, 1.9], [2.6, 2.7, 2], [5, 3.6, 2.4]], '#ffd9c9');
  range('#5a3a8c', 0.6, [[-6, 2, 2], [-3.9, 1.5, 1.6], [4, 1.7, 1.7], [6.2, 2.3, 2]], '#e9c8ea');
  g.fillStyle = '#3b2a72'; g.beginPath(); g.ellipse(MID, 0.2, 8, 0.95, 0, 0, TAU); g.fill();
  fill('#fff6cf', c => circle(c, MID, 1.7, 0.95));
  // before dawn: the lamp under it does the rest
  g.fillStyle = '#140d4570'; g.fillRect(-SIDE, 0, WIDE, 8);
  g.restore();
  lamp(LAMP.dawn, exit);
  line('#0b1030', 0.34, exit); line('#ffb873', 0.12, exit);

  // ---------- Cash: the big coin's surroundings, engraved like a banknote
  fill('#3a1650', c => circle(c, DISC.x, DISC.y, 7));
  const rose = (r, deep, petals, turns, color, width) => { g.strokeStyle = color; g.lineWidth = width; for (let k = 0; k < turns; k++) { g.beginPath(); for (let i = 0; i <= 360; i++) { const a = i / 360 * TAU, q = r + deep * Math.sin(petals * a + k / turns * TAU); g[i ? 'lineTo' : 'moveTo'](DISC.x + q * Math.cos(a), DISC.y + q * Math.sin(a)); } g.stroke(); } };
  rose(4.25, 0.72, 12, 9, '#e0689f', 0.035); rose(4.25, 0.5, 24, 5, '#ffc466', 0.03);
  const band = c => { c.beginPath(); c.arc(DISC.x, DISC.y, 6.95, 0, TAU); c.arc(DISC.x, DISC.y, 5.25, 0, TAU, true); };
  fill('#4b1c63', band);
  rose(6.1, 0.72, 40, 4, '#8a3f94', 0.03);
  for (const [r, color, w] of [[6.95, '#0b1030', 0.3], [6.95, '#ff6fa8', 0.13], [5.25, '#ffc466', 0.08], [3.35, '#ffc466', 0.1]]) line(color, w, c => circle(c, DISC.x, DISC.y, r));
  lamp(LAMP.cash, c => { c.beginPath(); c.arc(DISC.x, DISC.y, 5.1, 0, TAU); c.arc(DISC.x, DISC.y, 3.45, 0, TAU, true); });
  const motto = 'VENDOR  ·  EXACT CHANGE SINCE 1337  ·  WE NEVER LET GO';
  [...motto].forEach((ch, i) => { const a = Math.PI * (1.02 - 1.04 * (i + 0.5) / motto.length); words(g, ch, DISC.x + 6.1 * Math.cos(a), DISC.y + 6.1 * Math.sin(a), 0.68, '#ffd0e2', { turn: a - Math.PI / 2 }); });

  // the lock-in: red while it holds, green once Mnot has been over it
  for (const [i, l] of LOCKS.entries()) {
    const turn = Math.atan2(l.y - DISC.y, l.x - DISC.x) + Math.PI / 2, plate = c => circle(c, l.x, l.y, 0.83);
    fill('#0b1030', c => circle(c, l.x, l.y, 1.02));
    insert(LAMP.lock + i, '#3d3357', plate);
    line('#ffd0e2', 0.06, c => circle(c, l.x, l.y, 0.93));
    words(g, l.letter, l.x, l.y, 1.2, '#fff4e4', { turn });
  }

  // Mnot's own footprints to the way out, one more lit for every tenth of the price
  for (let i = 0; i < STEPS; i++) {
    const x = MID + (i % 2 ? 0.46 : -0.46), y = 10.55 - i * 0.83, turn = i % 2 ? 0.2 : -0.2, sole = c => { c.beginPath(); c.ellipse(x, y - 0.16, 0.27, 0.34, turn, 0, TAU); c.closePath(); c.moveTo(x + 0.21, y + 0.4); c.ellipse(x, y + 0.4, 0.21, 0.15, turn, 0, TAU); };
    line('#0b1030', 0.2, sole);
    insert(LAMP.step + i, '#79d6b8', sole);
  }

  // ---------- Cold storage, where the ones live that nobody ever bought
  const hexagon = (c, x, y, r) => trace(c, Array.from({ length: 7 }, (_, i) => [x + r * Math.cos(i * TAU / 6), y + r * Math.sin(i * TAU / 6)]));
  const cold = c => circle(c, COLD.x, COLD.y, COLD.r);
  g.save(); cold(g); g.clip();
  fill('#1d5f9c', cold);
  for (let i = -6; i <= 6; i++) for (let j = -7; j <= 7; j++) { const x = COLD.x + i * 1.2, y = COLD.y + (j + (i % 2 ? 0.5 : 0)) * 1.386, k = roll(); fill(k < 0.3 ? '#2a78b5' : k < 0.6 ? '#23699f' : '#1b568f', c => hexagon(c, x, y, 0.74)); line('#0f3a6b', 0.06, c => hexagon(c, x, y, 0.78)); }
  // frost growing in from the edge
  g.strokeStyle = '#d8f4ff';
  for (let i = 0; i < 44; i++) {
    const a = i / 44 * TAU + 0.1 * roll(), deep = 0.7 + 1.1 * roll();
    const branch = (x, y, way, length, level) => { const u = x + length * Math.cos(way), v = y + length * Math.sin(way); g.lineWidth = 0.05 + 0.03 * level; trace(g, [[x, y], [u, v]]); g.stroke(); if (level) for (const s of [-0.75, 0.75]) for (const at of [0.4, 0.75]) branch(x + (u - x) * at, y + (v - y) * at, way + s, length * 0.36, level - 1); };
    branch(COLD.x + COLD.r * Math.cos(a), COLD.y + COLD.r * Math.sin(a), a + Math.PI, deep, 1);
  }
  g.restore();
  lamp(LAMP.cold, cold);
  line('#0b1030', 0.3, cold); line('#9fe4ff', 0.12, cold);
  g.fillStyle = '#0f3a6b'; g.beginPath(); g.roundRect(COLD.x - 2.6, 26.75, 5.2, 0.9, 0.3); g.fill(); words(g, 'COLD STORAGE', COLD.x, 27.2, 0.64, '#e8faff');
  // the caffeine ring: a segment for every two bumper hits
  for (let i = 0; i < CUPS; i++) {
    const a0 = Math.PI * 1.5 + 0.52 + (TAU - 1.04) * (i + 0.1) / CUPS, a1 = a0 + (TAU - 1.04) * 0.8 / CUPS, cup = c => { c.beginPath(); c.arc(COLD.x, COLD.y, 5.25, a0, a1); c.arc(COLD.x, COLD.y, 4.75, a1, a0, true); c.closePath(); };
    insert(LAMP.caffeine + i, '#8a5a2a', cup);
  }
  for (const [i, b] of MAIN.bumpers.slice(0, 4).entries()) {
    const ring = c => { c.beginPath(); c.arc(b.x, b.y, 1.75, 0, TAU); c.closePath(); };
    clear(ring); fill('#10305f', ring); insert(LAMP.bumper + i, b.color, c => { c.beginPath(); c.arc(b.x, b.y, 1.66, 0, TAU); c.arc(b.x, b.y, 1.38, 0, TAU, true); });
  }

  // ---------- signs and symbols
  for (const [n, { mouth: m, color }] of RAILS.filter(r => r.mouth).entries()) for (let i = 0; i < 3; i++) {
    const back = 1.5 + i * 1.15, [dx, dy] = m.dir, x = m.x - dx * back, y = m.y - dy * back, w = 0.7 - 0.09 * i;
    const arrow = c => { trace(c, [[x + dx * 0.6, y + dy * 0.6], [x - dy * w - dx * 0.3, y + dx * w - dy * 0.3], [x - dx * 0.05, y - dy * 0.05], [x + dy * w - dx * 0.3, y - dx * w - dy * 0.3]]); c.closePath(); };
    line('#0b1030', 0.28, arrow); insert(LAMP.rail + n, color, arrow);
  }
  let pin = 0;
  for (const t of MAIN.targets.filter(o => o.group === 'kick' || o.group === 'pin')) {
    const x = (t.a[0] + t.b[0]) / 2 + (t.side ? -1.25 : 1.25), y = (t.a[1] + t.b[1]) / 2, isPin = t.group === 'pin', key = c => { c.beginPath(); c.roundRect(x - 0.66, y - 0.66, 1.32, 1.32, 0.24); };
    fill('#0b1030', c => { c.beginPath(); c.roundRect(x - 0.8, y - 0.8, 1.6, 1.6, 0.3); });
    insert(isPin ? LAMP.pin + pin++ : LAMP.kick + t.side, isPin ? '#3f6fb0' : '#1c8f78', key);
    words(g, t.letter, x, y, 1.05, '#f2fbff');
  }
  for (const [i, t] of MAIN.targets.filter(o => o.group === 'mnot').entries()) {
    const x = (t.a[0] + t.b[0]) / 2, spot = c => circle(c, x, 24.75, 0.26);
    line('#0b1030', 0.2, spot); insert(LAMP.mnot + i, '#d08a2c', spot);
  }
  const dip = c => { c.beginPath(); c.arc(MAIN.slot.x, MAIN.slot.y, 2, 0, TAU); c.arc(MAIN.slot.x, MAIN.slot.y, 1.25, 0, TAU, true); };
  fill('#2d1a63', c => circle(c, MAIN.slot.x, MAIN.slot.y, 2.3)); insert(LAMP.slot, '#8a55d8', dip);
  const lucky = 'LUCKY DIP · LUCKY DIP · ';
  [...lucky].forEach((ch, i) => { const a = Math.PI / 2 - i / lucky.length * TAU; words(g, ch, MAIN.slot.x + 1.63 * Math.cos(a), MAIN.slot.y + 1.63 * Math.sin(a), 0.5, '#f1e4ff', { turn: a - Math.PI / 2 }); });
  // the slingshots stand on hazard stripes, the outer lanes on a conveyor belt
  for (const points of SLINGS) { g.save(); trace(g, points); g.closePath(); g.strokeStyle = '#0b1030'; g.lineWidth = 1.1; g.stroke(); g.clip(); g.restore(); }
  for (const [x0, x1] of [[-SIDE, MID - 7.65], [MID + 7.65, 8.4]]) for (let y = 5.2; y < 13; y += 0.9) {
    g.fillStyle = '#101a44'; g.fillRect(x0 + 0.1, y, x1 - x0 - 0.2, 0.74);
    const m = (x0 + x1) / 2; line('#e8b64a', 0.13, c => trace(c, [[m - 0.42, y + 0.5], [m, y + 0.18], [m + 0.42, y + 0.5]]));
  }
  g.fillStyle = '#151b48'; g.fillRect(8.6, 0, 1.4, 18);
  for (let y = 0; y < 18; y += 0.8) for (const x of [8.62, 9.78]) { g.fillStyle = '#ffc23d'; trace(g, [[x, y], [x + 0.2, y + 0.2], [x + 0.2, y + 0.6], [x, y + 0.4]]); g.fill(); }

  // ---------- Mnot's plan, in chalk over all of it
  const CHALK = '#fff6e2', chalk = (points, width = 0.1) => { for (let k = 0; k < 2; k++) { g.globalAlpha = 0.62; line(CHALK, width * (1 - 0.35 * k), c => { c.beginPath(); points.forEach(([x, y], i) => { const u = x + 0.07 * (roll() - 0.5), v = y + 0.07 * (roll() - 0.5); c[i ? 'lineTo' : 'moveTo'](u, v); }); }); } g.globalAlpha = 1; };
  const note = (text, x, y, size, turn = 0, align = 'center') => { g.globalAlpha = 0.92; words(g, text, x, y, size, CHALK, { turn, align, weight: 600 }); g.globalAlpha = 1; };
  const curve = (a, b, bend, tip = true) => {
    const [mx, my] = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * bend, (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend], points = Array.from({ length: 13 }, (_, i) => { const t = i / 12, s = 1 - t; return [0, 1].map(j => s * s * a[j] + 2 * s * t * [mx, my][j] + t * t * b[j]); });
    chalk(points);
    if (tip) { const way = Math.atan2(b[1] - points[10][1], b[0] - points[10][0]); for (const s of [-2.6, 2.6]) chalk([b, [b[0] + 0.5 * Math.cos(way + s), b[1] + 0.5 * Math.sin(way + s)]]); }
  };
  note('outside!', MID - 4.3, 2.35, 0.95, 0.12); curve([MID - 2.6, 2.3], [MID - 1.25, 1.75], -0.2);
  note('1. pay', MID + 3.6, 2.75, 0.72, -0.08); note('2. fall', MID + 3.75, 1.95, 0.72, -0.08);
  note('spin = trap', 4.3, 20.6, 0.5, -0.65);
  note('neighbours', -6.6, 28.5, 0.6, 0.35); note('(loud)', -6.35, 27.75, 0.48, 0.35);
  note('over the top', 6.9, 34.2, 0.62, -0.3); curve([7.2, 34.8], [5.6, 36.6], -0.3);
  note('day 1,337', 6.7, 23.9, 0.6, 0.05);
  for (let k = 0; k < 2; k++) { for (let i = 0; i < 4; i++) chalk([[5.6 + k * 1.25 + i * 0.22, 22.6], [5.62 + k * 1.25 + i * 0.22, 23.35]], 0.08); chalk([[5.45 + k * 1.25, 22.75], [6.42 + k * 1.25, 23.2]], 0.08); }
  note('tried this', -8.2, 26.7, 0.48, 0.2); note('NOT an exit', MID, 41.6, 0.6, 0.04);
  note('Mnot was here', -5.2, 36.2, 0.58, 0.5);
  // and Mnot itself, as it draws itself
  const me = (x, y, s) => { chalk([[x - 0.35 * s, y - 0.5 * s], [x - 0.35 * s, y + 0.5 * s], [x + 0.35 * s, y + 0.5 * s], [x + 0.35 * s, y - 0.5 * s], [x - 0.35 * s, y - 0.5 * s]], 0.08); for (const k of [-1, 1]) { g.globalAlpha = 0.8; line(CHALK, 0.09, c => circle(c, x + k * 0.24 * s, y + 0.16 * s, 0.19 * s)); chalk([[x + k * 0.35 * s, y], [x + k * 0.7 * s, y + 0.3 * s]], 0.07); chalk([[x + k * 0.15 * s, y - 0.5 * s], [x + k * 0.2 * s, y - 0.85 * s]], 0.07); } };
  me(-7.7, 35.6, 1.25);

  return { art: art.canvas, lamps: lamps.canvas };
}

const texture = (canvas, color) => { const map = new THREE.CanvasTexture(canvas); map.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; map.anisotropy = 8; return map; };

// ------------------------------------------------------------------ the floor

export function buildFloor(shape) {
  const wires = wiring(), { art, lamps } = artwork(wires), map = texture(art, true);
  // the shapes' own coordinates, as a texture's
  const flat = new THREE.ShapeGeometry(shape, 24), at = flat.attributes.position, uv = flat.attributes.uv;
  for (let i = 0; i < at.count; i++) uv.setXY(i, (at.getX(i) + SIDE) / WIDE, at.getY(i) / DEEP);
  const ground = new THREE.Mesh(flat.clone().rotateX(-Math.PI / 2), noOutline(new THREE.MeshToonMaterial({ map, gradientMap: RAMPS.world })));
  ground.receiveShadow = true;

  const lit = new Float32Array(LAMPS), tints = Array.from({ length: LAMPS }, () => new THREE.Color(1, 1, 1)), heads = Array.from({ length: LINES }, () => new THREE.Vector4(1, 1, 1, -9));
  const ripples = Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -9, 0)), colors = ripples.map(() => new THREE.Color()), balls = [0, 1, 2].map(() => new THREE.Vector3(0, 0, 0));
  const material = noOutline(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uArt: { value: map }, uLamps: { value: texture(lamps) }, uCopper: { value: texture(copper(wires)) }, uTime: neonTime, uBeat: neonBeat, uFrenzy: { value: 0 },
      uLit: { value: lit }, uTint: { value: tints }, uHeads: { value: heads }, uRipples: { value: ripples }, uColors: { value: colors }, uBalls: { value: balls } },
    vertexShader: 'varying vec2 vAt, vUv2; void main() { vAt = position.xy; vUv2 = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uArt, uLamps, uCopper; uniform float uTime, uBeat, uFrenzy, uLit[${LAMPS}]; uniform vec3 uTint[${LAMPS}], uColors[${RIPPLES}], uBalls[3]; uniform vec4 uHeads[${LINES}], uRipples[${RIPPLES}];
      varying vec2 vAt, vUv2;
      vec3 hue(float h) { return 0.5 + 0.5 * cos(6.283 * (h + vec3(0.0, 0.67, 0.33))); }
      void main() {
        vec3 art = texture2D(uArt, vUv2).rgb, lamp = texture2D(uLamps, vUv2).rgb, wire = texture2D(uCopper, vUv2).rgb;
        float light = dot(art, vec3(0.33));
        vec3 c = art * (0.1 + 0.05 * uBeat);
        // at a lamp's edge its number fades along with its light, so their ratio still says which it is
        int id = clamp(int(lamp.r / max(lamp.g, 0.01) * 51.0), 0, ${LAMPS - 1});
        c += (art + (id < 6 ? 0.16 : 0.03)) * uTint[id] * uLit[id] * smoothstep(0.2, 0.8, lamp.g);
        // the copper: a head with a tail behind it
        float metal = smoothstep(0.25, 0.8, wire.g);
        int run = clamp(int(wire.b / max(wire.g, 0.01) * 25.5), 0, ${LINES - 1});
        float d = uHeads[run].w - wire.r / max(wire.g, 0.01);
        c += uHeads[run].rgb * metal * (d > 0.0 ? exp(-d * 5.0) : exp(d * 60.0));
        // round Mnot the board wakes up
        float near = 0.0;
        for (int i = 0; i < 3; i++) { vec2 o = vAt - uBalls[i].xy; near += uBalls[i].z * exp(-dot(o, o) * 0.2); }
        c += (art * 0.75 + vec3(0.25, 0.7, 0.75) * metal) * near;
        for (int i = 0; i < ${RIPPLES}; i++) {
          float age = uTime - uRipples[i].z; if (age < 0.0 || age > 1.3) continue;
          float hit = exp(-abs(length(vAt - uRipples[i].xy) - age * 13.0) * 1.7) * (1.0 - age / 1.3) * uRipples[i].w;
          c += uColors[i] * hit * (0.1 + 1.5 * metal + 1.5 * light);
        }
        c += hue(vAt.y * 0.05 - uTime * 0.7 + 0.1 * sin(vAt.x)) * uFrenzy * (0.05 + 0.9 * metal + 0.35 * light);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  const lights = new THREE.Mesh(flat, material);
  lights.rotation.x = -Math.PI / 2;
  lights.position.y = 0.03;

  const GREEN = new THREE.Color('#7dffc4'), RED = new THREE.Color('#ff5c7c'), WHITE = new THREE.Color(1, 1, 1);
  const running = new Map(), pulse = Array(6).fill(0);
  let next = 0, cash = 0, blaze = 0, steps = 0, time = 0;
  const glow = (id, to, dt, tint = WHITE, speed = 10) => { lit[id] += (to - lit[id]) * Math.min(1, speed * dt); tints[id].copy(tint); };

  return { ground, lights,
    ripple(x, y, color, power = 1) { ripples[next].set(x, y, neonTime.value, power); colors[next].set(color); next = (next + 1) % RIPPLES; },
    // a signal down the copper from what was hit: 'bumper', 'mnot', 'sling', 'rail', 'pin', 'flip' or 'kick', and which one
    signal(from, which = 0, color = '#ffd76a', power = 2.2) { const id = LINE[from] + which; heads[id].set(...new THREE.Color(color).multiplyScalar(power).toArray(), 0); running.set(id, true); },
    unlocked(i) { pulse[i] = 1; },
    blaze() { blaze = 1; },
    update(round, dt) {
      time += dt;
      const { field: f } = round, beat = neonBeat.value, blink = 0.5 + 0.5 * Math.sin(time * 9), playing = round.state === 'play' || round.state === 'lane';
      blaze = Math.max(0, blaze - 0.6 * dt);
      cash = Math.max(0, cash - 1.6 * dt);
      for (const id of running.keys()) { heads[id].w += 2.6 * dt; if (heads[id].w > 1.05 && heads[id].w - 2.6 * dt <= 1.05) cash = 1; if (heads[id].w > 2) running.delete(id); }
      for (let i = 0; i < IDLE; i++) heads[LINE.idle + i].set(0.12, 0.75, 0.8, (time * (0.16 + 0.03 * (i % 4)) + i * 0.37) % 1.7);
      round.locks.forEach((l, i) => { pulse[i] = Math.max(0, pulse[i] - 1.5 * dt); glow(LAMP.lock + i, l.open || blaze ? 1.7 + 2 * pulse[i] + 1.5 * blaze : 1.5 + 0.7 * beat, dt, l.open || blaze > 0 ? GREEN : RED); });
      // the price in footsteps; once it's paid they walk, over and over
      const share = round.open ? 1 : round.state === 'over' ? 0 : round.paid / round.price;
      steps += (share - steps) * Math.min(1, 5 * dt);
      for (let i = 0; i < STEPS; i++) { const walk = Math.max(0, 1 - Math.abs((time * 7) % (STEPS + 3) - i) / 1.6); glow(LAMP.step + i, round.open ? 1.3 + 2.6 * walk : steps * STEPS > i + 0.05 ? 1.9 : 0.12, dt, GREEN, 16); }
      glow(LAMP.dawn, round.open ? 1.15 + 0.2 * beat : 0.02 + 0.6 * steps, dt, WHITE, 3);
      f.targets.filter(t => t.group === 'pin').forEach((t, i) => glow(LAMP.pin + i, t.down ? 2.6 : 0.35 + 0.25 * beat, dt));
      f.kickers.forEach((k, i) => glow(LAMP.kick + i, k.armed ? 0.7 : 0.4 + 1.8 * blink, dt));
      for (let i = 0; i < 3; i++) glow(LAMP.rail + i, round.combo ? 0.8 + 2 * blink : 0.45 + 0.9 * Math.max(0, Math.sin(time * 4 - i * 1.4)), dt);
      f.targets.filter(t => t.group === 'mnot').forEach((t, i) => glow(LAMP.mnot + i, t.down ? 3 : 0.3, dt));
      f.bumpers.slice(0, 4).forEach((b, i) => { glow(LAMP.bumper + i, 0.7 + 0.5 * beat + 3 * b.glow, dt, WHITE, 25); });
      const full = round.rush > 0 ? round.rush / 15 : round.caffeine / 24;
      for (let i = 0; i < CUPS; i++) glow(LAMP.caffeine + i, full * CUPS > i + 0.02 ? (round.rush > 0 ? 2.4 + 1.2 * blink : 2.2) : 0.1, dt);
      glow(LAMP.cold, 0.1 + 0.12 * beat + 0.35 * Math.max(...f.bumpers.slice(0, 4).map(b => b.glow)), dt, WHITE, 14);
      glow(LAMP.cash, 0.25 + 0.2 * beat + 1.3 * cash + blaze, dt, WHITE, 14);
      glow(LAMP.slot, 0.6 + 0.6 * blink, dt);
      balls.forEach((v, i) => { const b = f.balls[i], on = playing && b && !b.wait && b.layer === 'main' ? Math.max(0, 1 - b.h / 3) : 0; if (b) v.set(b.x, b.y, v.z); v.z += (0.62 * on - v.z) * Math.min(1, 8 * dt); });
      const { uFrenzy } = material.uniforms;
      uFrenzy.value += ((round.rush > 0 ? 1 : round.multiball ? 0.45 : 0) - uFrenzy.value) * Math.min(1, 4 * dt);
    } };
}
