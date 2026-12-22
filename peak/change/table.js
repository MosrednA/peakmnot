// The table as plain numbers, with no three.js in it, so the physics, the bot and the meshes read the same one.
// x: across, y: up the table (away from the player), h: height above the playfield. Three storeys: the playfield, a
// glass mezzanine over its far end, and the rails that fly between them (and once round the outside of the machine).

import { cos, long, sin } from './maths.js';

export const BALL = 0.44;                          // Mnot's round, for the collisions
export const MID = -0.725;                         // the middle between the flippers
export const SIDE = 10;                            // the side walls
export const TOP = { spring: 35, y: 45.5 };        // the arch over the far end
export const LANE = { x: 8.55, mid: 9.3, floor: 2.6, top: 17.2 };
export const DRAIN = 1.3;
const rad = Math.PI / 180;
const REST = -27 * rad, UP = 30 * rad;

const mirror = ([x, y]) => [2 * MID - x, y];
const path = (points, more = {}) => points.slice(1).map((b, i) => ({ a: points[i], b, r: 0.1, ...more }));

export const ARCH = Array.from({ length: 49 }, (_, i) => {
  const a = Math.PI * i / 48;
  return [SIDE * cos(a), TOP.spring + (TOP.y - TOP.spring) * sin(a)];
});
export const GUIDE = [[MID - 7.5, 11.2], [MID - 7.5, 6.95], [MID - 3.8, 4.46]];
export const GUIDES = [GUIDE, GUIDE.map(mirror)];
const SLING = [[MID - 5.9, 11.6], [MID - 5.9, 8.3], [MID - 4.2, 7.2]];
export const SLINGS = [SLING, SLING.map(mirror)];

// ------------------------------------------------------------------ the rails
// points: [x, y, h]. mouth: where Mnot rolls in, the way it points and half its width. drive: from this share of the
// way on, a motor keeps at least this speed, so a loop that is reached is a loop that is finished. to: the storey it
// ends on. coins: [share of the way, cents].

const corkscrew = (x, y0, y1, h, r, turns) => Array.from({ length: turns * 10 + 1 }, (_, i) => {
  const t = i / (turns * 10), a = t * turns * Math.PI * 2;
  return [x - r * sin(a), y0 + (y1 - y0) * t, h - r * cos(a)];
});
const loop = (x0, x1, y, h, r) => Array.from({ length: 17 }, (_, i) => {
  const a = i / 16 * Math.PI * 2;
  return [x0 + (x1 - x0) * i / 16, y + r * sin(a), h + r - r * cos(a)];
});
const heading = (x, y) => { const d = long(x, y); return [x / d, y / d]; };

export const RAILS = [
  { id: 'coil', name: 'The Coil', color: '#22e0b8', to: 'main', drive: [0.06, 20], coins: [[0.3, 20], [0.45, 20], [0.6, 50]],
    mouth: { x: -4.8, y: 25, dir: heading(-0.22, 0.97), half: 1.15 },
    points: [[-4.8, 25, 0], [-5.1, 27.5, 0.6], [-5.5, 30, 2.2], [-6.2, 31.7, 3.5], ...corkscrew(-7.6, 32.9, 43, 6.2, 2.1, 2),
      [-9.9, 44.1, 4.2], [-11.8, 43, 4.4], [-12.8, 38.7, 4], [-12.9, 31.3, 3.3], [-12.4, 24.1, 3.2], [-10.7, 18.4, 2.8],
      [-8.5, 15.7, 1.5], [-7.46, 13.8, 0.5], [-7.42, 12, 0.1]] },
  { id: 'loop', name: 'The Loop', color: '#ff4f8b', to: 'mezz', out: 5, drive: [0.06, 22], coins: [[0.32, 50], [0.62, 20], [0.8, 50]],
    mouth: { x: 4.3, y: 25, dir: heading(0.22, 0.97), half: 1.15 },
    points: [[4.3, 25, 0], [4.9, 27.7, 0.25], ...loop(5.4, 7.6, 30.8, 0.35, 3.1), [8.2, 34.4, 1.2], [8.5, 38.7, 3.8],
      [6.8, 43.6, 6.8], [2.8, 46.8, 8], [-1.6, 46.8, 8], [-3.6, 44.9, 7.4], [-3.8, 42.4, 6.5], [-3.8, 40.4, 5.9]] },
  { id: 'scenic', name: 'The Scenic Route', color: '#ffb52e', to: 'main', drive: [0.07, 26],
    coins: [[0.25, 50], [0.4, 100], [0.55, 100], [0.7, 50]],
    mouth: { x: -8.66, y: 26.2, dir: [0, 1], half: 1.15 },
    points: [[-8.66, 26.2, 0], [-8.7, 28.7, 0.7], [-9.6, 31.3, 3.1], [-11.6, 34.5, 6], [-15, 37.2, 8.7], [-19, 38.1, 10.4],
      // a turn and a half round nothing at all, over the drop
      ...Array.from({ length: 19 }, (_, i) => {
        const a = Math.PI * (0.5 + 3 * i / 18);
        return [-23.6 + 6 * cos(a), 32.1 + 6 * sin(a), 10.8 - 5.2 * i / 18];
      }),
      [-18.5, 25, 5.5], [-13.5, 22, 5.7], [-7.4, 19.8, 5.7], [-1.1, 19.2, 5.1], [3.2, 18, 3.8], [5.3, 15.9, 2],
      [5.93, 13.7, 0.6], [5.97, 12, 0.1]] },
  { id: 'launch', name: 'The Launch', color: '#4aa8f0', to: 'main', drive: [0.02, 26], coins: [],
    points: [[LANE.mid, LANE.floor, 0], [LANE.mid, 7, 0], [LANE.mid, 12.5, 0.1], [LANE.mid, 17, 1.7], [9.7, 23.5, 5],
      [11.6, 30, 7.2], [15.5, 35, 8.8], [17.8, 41, 10], [14.5, 47, 10.4], [9.8, 47.6, 9.6], [6.9, 45, 8], [6.2, 42, 7]] },
  { id: 'skill', name: 'The Shortcut', color: '#c08bff', to: 'mezz', out: 5, drive: [0, 14], coins: [],
    points: [[6.2, 42, 7], [5.3, 43, 7], [3.9, 43.2, 6.8], [2.65, 42.2, 6.4], [2.35, 40.4, 5.9]] },
  { id: 'lift', name: 'The Lift', color: '#c08bff', to: 'mezz', out: 5, drive: [0, 12], coins: [],
    points: [[MID, 39, 0], [MID, 39.05, 2.5], [MID, 39.2, 5.6], [-0.1, 39.7, 7], [1.4, 39.8, 7], [2.25, 39.1, 6.4], [2.35, 38, 5.9]] },
  // off the mezzanine's front edge, and back to the big flippers
  ...[-1, 1].map(side => ({ id: side < 0 ? 'exitL' : 'exitR', name: 'The Exit', color: '#58c7ff', to: 'main', drive: [0, 8], coins: [],
    points: [[0.6, 34.1, 5.4], [1.3, 32.7, 5.1], [3.2, 30.4, 4.6], [5.1, 27, 3.7], [6.1, 22.6, 2.7], [6.5, 17.8, 1.5], [6.7, 14.1, 0.5], [6.7, 12, 0.1]]
      .map(([x, y, h]) => [MID + side * x, y, h]) })),
].map(bake);

// A smooth line through the points, as evenly spaced samples: p and its unit tangent t, by the distance s.
function bake(rail) {
  const P = rail.points, at = i => P[Math.max(0, Math.min(P.length - 1, i))], fine = [];
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // centripetal, so uneven points never make it loop back on itself
    const k = (u, v) => Math.max(1e-4, Math.sqrt(long(u[0] - v[0], u[1] - v[1], u[2] - v[2])));
    const t1 = i ? k(a, b) : k(b, c), t2 = t1 + k(b, c), t3 = t2 + (i < P.length - 2 ? k(c, d) : k(b, c));
    const A = i ? a : b.map((v, j) => 2 * v - c[j]), D = i < P.length - 2 ? d : c.map((v, j) => 2 * v - b[j]);
    for (let n = 0; n < 24; n++) {
      const t = t1 + (t2 - t1) * n / 24, mix = (u, v, lo, hi) => u.map((x, j) => ((hi - t) * x + (t - lo) * v[j]) / (hi - lo));
      const p = mix(A, b, 0, t1), q = mix(b, c, t1, t2), r = mix(c, D, t2, t3);
      fine.push(mix(mix(p, q, 0, t2), mix(q, r, t1, t3), t1, t2));
    }
  }
  fine.push(P.at(-1));
  const far = [0];
  for (let i = 1; i < fine.length; i++) far.push(far[i - 1] + long(...fine[i].map((v, j) => v - fine[i - 1][j])));
  const length = far.at(-1), count = Math.ceil(length / 0.2), samples = [];
  for (let n = 0, i = 0; n <= count; n++) {
    const s = length * n / count;
    while (i < far.length - 2 && far[i + 1] < s) i++;
    const u = (s - far[i]) / Math.max(1e-9, far[i + 1] - far[i]);
    samples.push(fine[i].map((v, j) => v + (fine[i + 1][j] - v) * u));
  }
  const tangents = samples.map((_, i) => {
    const a = samples[Math.max(0, i - 1)], b = samples[Math.min(count, i + 1)], d = b.map((v, j) => v - a[j]);
    const l = long(...d);
    return d.map(v => v / l);
  });
  return { ...rail, length, samples, tangents };
}
export function along(rail, s) {
  const k = Math.max(0, Math.min(1, s / rail.length)) * (rail.samples.length - 1), i = Math.min(rail.samples.length - 2, Math.floor(k));
  const u = k - i, mix = list => list[i].map((v, j) => v + (list[i + 1][j] - v) * u);
  return { p: mix(rail.samples), t: mix(rail.tangents) };
}

// The walls of a rail's mouth: two sides, closed behind by a point, so a ball from above slides off it.
export function mouthWalls({ mouth: { x, y, dir: [dx, dy], half } }) {
  const w = half + 0.12, spot = (a, s) => [x + dx * a - dy * s, y + dy * a + dx * s];
  return [[spot(-0.5, w + 0.15), spot(1.9, w)], [spot(-0.5, -w - 0.15), spot(1.9, -w)],
    [spot(1.9, w), spot(2.9, 0)], [spot(1.9, -w), spot(2.9, 0)]];
}

// ------------------------------------------------------------------ the fields

const flippers = (mid, out, y, length, layer = 'main', radius = 0.2) => [-1, 1].map(side =>
  ({ side, x: mid + side * out, y, length, radius, layer, rest: REST, up: UP }));

export const MEZZ = { left: MID - 4.1, right: MID + 4.1, front: 34.1, back: 43.8, h: 5.5 };
const word = (letters, x0, step, y, group, layer) => [...letters].map((letter, i) =>
  ({ letter, group, layer, a: [x0 + step * i - step * 0.4, y], b: [x0 + step * i + step * 0.4, y], r: 0.14 }));
// a button on a wall; it faces the right-hand side of the way from a to b
const button = (letter, group, side, a, b) => ({ letter, group, side, layer: 'main', a, b, r: 0.14 });

export const MAIN = {
  id: 'main', gravity: 15, mid: MID, drain: DRAIN,
  layers: { main: { h: 0 }, mezz: { h: MEZZ.h, front: MEZZ.front } },
  flippers: [...flippers(MID, 3.7, 4.2, 2.95), ...flippers(MID, 2.9, 35.5, 2.2, 'mezz', 0.18),
    { side: 1, x: 8.6, y: 22.3, length: 2.6, radius: 0.2, layer: 'main', rest: REST, up: UP }],
  bumpers: [
    { x: MID - 2.7, y: 31.8, r: 1.1, color: '#22a98f', layer: 'main', word: 'LAG' }, { x: MID + 2.7, y: 31.8, r: 1.1, color: '#4aa8f0', layer: 'main', word: '404' },
    { x: MID, y: 29.1, r: 1.1, color: '#ff6a55', layer: 'main', word: 'SUDO' }, { x: MID, y: 34.5, r: 1.1, color: '#c08bff', layer: 'main', word: '418' },
    { x: MID, y: 41, r: 0.75, color: '#ffc23d', layer: 'mezz', word: 'NULL', kick: 9 },
  ],
  targets: [...word('MNOT', MID - 1.65, 1.1, 25.4, 'mnot', 'main'), ...word('777', MID - 2, 2, 43.3, 'jackpot', 'mezz'),
    // the two buttons that arm the kickers
    button('!', 'kick', 0, [-9.95, 14.2], [-9.95, 15.6]), button('!', 'kick', 1, [8.5, 14.2], [8.5, 12.8]),
    // the card reader's PIN, two keys on either side
    button('1', 'pin', 0, [-9.95, 17], [-9.95, 18.5]), button('3', 'pin', 0, [-9.95, 19.6], [-9.95, 21.1]),
    button('3', 'pin', 1, [8.5, 16.7], [8.5, 15.2]), button('7', 'pin', 1, [9.66, 19.62], [8.86, 17.97])],
  // a kicker at the bottom of each outer lane: armed, it throws Mnot back up, once
  kickers: [{ x0: -SIDE, x1: MID - 7.5, y: 4.4, v: 31 }, { x0: MID + 7.5, x1: LANE.x, y: 4.4, v: 28 }],
  // the giant euro in the floor. It turns, and takes along whatever rolls over it slowly; speed: rad/s
  discs: [{ x: MID, y: 17.5, r: 3, speed: 2.4 }],
  // the turnstile in front of The Scenic Route. It only lets Mnot through on the way up: coming back down, it throws
  // Mnot out onto the table, at least this fast (aside), or a shot too slow for the rail would always end in the outer lane
  gates: [{ x0: -SIDE, x1: -7.32, y: 24, aside: 5 }],
  rails: RAILS,
  slot: { x: MID, y: 39, r: 1 },
  segments: [
    ...path([[-SIDE, 0], [-SIDE, TOP.spring]]), ...path(ARCH, { r: 0 }),
    ...path([[SIDE, TOP.spring], [SIDE, 20.2], [LANE.x, LANE.top], [LANE.x, 0]]),
    ...path([[SIDE, 23.9], [8.65, 22.55]]),
    ...GUIDES.flatMap(g => path(g)),
    ...SLINGS.flatMap((s, side) => [...path([s[0], s[1], s[2]]), ...path([s[2], s[0]], { kick: 12.5, sling: side })]),
    ...RAILS.filter(r => r.mouth && r.id !== 'scenic').flatMap(r => mouthWalls(r).map(([a, b]) => ({ a, b, r: 0.1 }))),
    ...path([[-7.32, 25.7], [-7.32, 29.3]]),
  ].map(s => ({ layer: 'main', ...s })).concat([
    ...path([[MEZZ.left, 36.8], [MEZZ.left, MEZZ.back], [MEZZ.right, MEZZ.back], [MEZZ.right, 36.8]]),
    ...path([[MEZZ.left, 36.8], [MID - 2.95, 35.75]]), ...path([[MEZZ.right, 36.8], [MID + 2.95, 35.75]]),
  ].map(s => ({ layer: 'mezz', ...s }))),
};

// The bonus levels' table, a platform of its own up in the sky: no way out at the bottom. A belt with sloping corners
// carries Mnot to the middle (carry: how fast) and throws it up there, through the gap between the flippers. slope: from
// how high up the side walls to how far from the middle.
export const ARENA = { width: 7, back: 23, belt: 1.2, slope: [3.6, 4] };
const A = ARENA.width;
export const BONUS = {
  id: 'arena', gravity: 11, mid: 0, drain: -5, layers: { main: { h: 0 } }, rails: [], targets: [], slot: null, kickers: [], gates: [], discs: [],
  flippers: flippers(0, 3.3, 4.2, 2.8),
  bumpers: [],
  segments: [
    ...path([[-A, 0], [-A, ARENA.back - 2.5], [-A + 2.5, ARENA.back], [A - 2.5, ARENA.back], [A, ARENA.back - 2.5], [A, 0]]),
    ...path([[-A, 6.4], [-3.4, 4.46]]), ...path([[A, 6.4], [3.4, 4.46]]),
    ...path([[-A, ARENA.slope[0]], [-ARENA.slope[1], ARENA.belt], [ARENA.slope[1], ARENA.belt], [A, ARENA.slope[0]]], { kick: 24, belt: true, carry: 9 }),
  ].map(s => ({ layer: 'main', ...s })),
};

// What a round is played on. EARLIER: what rounds on the board were played on, by the rules' fingerprint (routedata.js):
// those still count and play.
export const TABLES = { main: MAIN, bonus: BONUS };
const bothWays = { ...MAIN, gates: MAIN.gates.map(({ aside, ...gate }) => gate) };
const flatBelt = { ...BONUS, segments: [...BONUS.segments.slice(0, -3), { layer: 'main', a: [-A, ARENA.belt], b: [A, ARENA.belt], r: 0.1, kick: 24, belt: true }] };
export const EARLIER = new Map([
  ['365ce7b22eba60cf06446010d67d2bec06e54aab49c19e40721ef779e9a01562', { main: bothWays, bonus: flatBelt }],
  ['73651f3e7218ff13d8fea8c47f175b3b7fa1908262c91dd7f82281ca100fcaaa', { main: MAIN, bonus: flatBelt }],
]);

// Vendor's lock-in: six locks in the floor, on an arc under the big coin. Rolling over one opens it.
export const LOCKS = [...'LOCKIN'].map((letter, i) => {
  const a = (-155 + 26 * i) * rad;
  return { letter, x: MID + 6.1 * cos(a), y: 17.5 + 6.1 * sin(a), r: 1 };
});

// The coins on the storeys, in cents; the rails have their own above.
export const COIN = 0.44;
export const COINS = [
  { x: MID - 4, y: 16.5, layer: 'main', cents: 10 }, { x: MID + 4, y: 16.5, layer: 'main', cents: 10 },
  { x: MID, y: 22, layer: 'main', cents: 10 }, { x: 6.5, y: 27.4, layer: 'main', cents: 20 },
  { x: -7, y: 21, layer: 'main', cents: 20 }, { x: 5.4, y: 21, layer: 'main', cents: 20 },
  { x: MID, y: 38.4, layer: 'mezz', cents: 100 },
  ...RAILS.flatMap(rail => rail.coins.map(([share, cents]) => {
    const { p } = along(rail, share * rail.length);
    return { rail: rail.id, s: share * rail.length, x: p[0], y: p[1], h: p[2], cents };
  })),
];
