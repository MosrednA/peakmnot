// Plays a recorded round back (record.js's format) for the Hall of Fame. "Watch run" plays the page's own round on
// the recording (main.js, watcher()): Mnot is where the samples say, grabs and flips the tables it flipped, when it
// did, as hard and the way it did, and every table knocked on is knocked on as it was; the tables then fly on the
// page's own physics, and the clock, the gate and the end follow the recording, so the sounds, toasts and the card
// are the game's. "Race ghost" runs a see-through Mnot beside the player's. The replay controls
// (peak/replays/controller.js) load the round from the server and check it with validateReplay().
import * as THREE from 'three';
import { FLAG, MODE } from './record.js';
import { gripAt } from './round.js';
import { tick } from './physics.js';
import { loadMnot } from '../mnot/mnot.js';

const WIDTH = 10;                     // a sample's fields (record.js)
const MAX_SAMPLES = 30000, MAX_TIME = 60 * 60 * 1000;
const NAMES = new Set(['grab', 'throw', 'letgo', 'chain', 'tip', 'unlock']);
const FLAGS = Object.values(FLAG).reduce((all, bit) => all | bit, 0);
const GHOST = 0.36;                   // the ghost's opacity, as the climb's
const ms = s => Math.round(s * 1000);

const isInt = Number.isSafeInteger;
function invalid(message) { throw new Error(`Invalid replay: ${message}`); }

function rows(list, label, width, end, check) {
  if (!Array.isArray(list) || list.length > 4 * MAX_SAMPLES) invalid(`${label} must be an array`);
  let previous = -Infinity;
  list.forEach((row, i) => {
    if (!Array.isArray(row) || row.length !== width) invalid(`${label}[${i}] must have ${width} fields`);
    if (!isInt(row[0]) || row[0] < 0 || row[0] > end) invalid(`${label}[${i}] has an out-of-range time`);
    if (row[0] < previous) invalid(`${label}[${i}] is out of time order`);
    previous = row[0];
    check(row, i);
  });
}

// Throws for anything this page can't play: another version, another hall, a sample that isn't one. tables: how
// many the hall has.
export function validateReplay(replay, fingerprint, tables = 42) {
  if (!replay || typeof replay !== 'object' || Array.isArray(replay)) invalid('expected an object');
  if (replay.v !== 1) invalid(`unsupported version ${String(replay.v)} (expected v=1)`);
  if (typeof fingerprint !== 'string' || replay.route !== fingerprint) invalid('route fingerprint mismatch');
  const { samples } = replay;
  if (!Array.isArray(samples) || samples.length < 2 || samples.length > MAX_SAMPLES) {
    invalid(`samples must contain 2..${MAX_SAMPLES} rows`);
  }
  let previous = -Infinity;
  samples.forEach((sample, i) => {
    if (!Array.isArray(sample) || sample.length !== WIDTH || !sample.every(isInt)) {
      invalid(`samples[${i}] must be ${WIDTH} integers`);
    }
    const [t, x, y, z, vx, vy, vz, mode, flags, yaw] = sample;
    if (t < 0 || t > MAX_TIME || t < previous) invalid(`samples[${i}] has an invalid timestamp`);
    if ([x, y, z].some(v => Math.abs(v) > 1e5)) invalid(`samples[${i}] has an out-of-range position`);
    if ([vx, vy, vz].some(v => Math.abs(v) > 2e4)) invalid(`samples[${i}] has an out-of-range velocity`);
    if (mode !== MODE.free && mode !== MODE.hold) invalid(`samples[${i}] has an unknown mode`);
    if (flags < 0 || flags > FLAGS) invalid(`samples[${i}] has invalid flags`);
    if (Math.abs(yaw) > 3200) invalid(`samples[${i}] has an invalid yaw`);
    previous = t;
  });
  const end = samples.at(-1)[0];
  rows(replay.events ?? [], 'events', 3, end, (row, i) => {
    if (!NAMES.has(row[1])) invalid(`events[${i}] has an unknown event name`);
    if (!isInt(row[2]) || row[2] < 0 || row[2] >= tables) invalid(`events[${i}] has an invalid table`);
  });
  rows(replay.launches ?? [], 'launches', 5, end, (row, i) => {
    const [, table, source, speed, yaw] = row;
    if (!row.every(isInt) || table < 0 || table >= tables || source < -2 || source >= tables || speed < 0
      || speed > 1e5 || Math.abs(yaw) > 3200) invalid(`launches[${i}] isn't one`);
  });
  return replay;
}

const dirOf = (yaw, to) => to.set(Math.sin(yaw / 1000), 0, Math.cos(yaw / 1000));

// A recorded round, ready to be asked about any moment of it (t: seconds of the round's clock).
export class Recording {
  constructor(replay) {
    this.samples = replay.samples;
    this.events = replay.events ?? [];
    this.launches = replay.launches ?? [];
    this.end = this.samples.at(-1)[0] / 1000;
  }

  // The first sample later than t.
  after(t) {
    const s = this.samples, at = t * 1000;
    let lo = 0, hi = s.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (s[mid][0] <= at) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  // Where Mnot was at t (out.pos), which way it faced (out.yaw, rad), whether it was walking (out.speed, m/s) and
  // holding a table: on the straight line between the samples either side (they're a tenth of a second apart).
  state(t, out) {
    const s = this.samples, i = this.after(t), a = s[Math.max(0, i - 1)], b = s[Math.min(i, s.length - 1)];
    const u = b[0] > a[0] ? THREE.MathUtils.clamp((t * 1000 - a[0]) / (b[0] - a[0]), 0, 1) : 0;
    out.pos.set(a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u).multiplyScalar(1e-3);
    out.yaw = (u < 1 ? a : b)[9] / 1000;
    out.speed = Math.hypot(b[1] - a[1], b[3] - a[3]) / Math.max(1, b[0] - a[0]);
    out.hold = (u < 1 ? a : b)[7] === MODE.hold;
    return out;
  }
}

// The round's script for a watched run (round.js: script): before a tick, what Mnot did between ticks (grab, flip,
// let go); in the tick, where it walked; after the physics, the tables knocked on and gone over. The tables are the
// round's, by index.
export class Script {
  constructor(recording, game) {
    Object.assign(this, { recording, game });
    this.state = { pos: new THREE.Vector3() };
    this.dir = new THREE.Vector3();
    this.reset();
  }

  reset() {
    this.event = 0;                   // the next event and launch to tell
    this.launch = 0;
  }

  launchOf(table, at) {
    return this.recording.launches.find(l => l[0] === at && l[1] === table);
  }

  // Before the tick that ends at the next ms: the grabs, flips and let-goes that came with its sample.
  before(g) {
    const next = ms(g.time + tick), list = this.recording.events;
    for (let i = this.event; i < list.length && list[i][0] <= next; i++) {
      const [at, name, n] = list[i], t = g.tables[n];
      if (name === 'grab' && !g.held && !t.flight) {
        this.place(g);
        g.started = true;
        g.held = t;
        g.grip = gripAt(g.pos, t);
        g.charge = g.kick = 0;
        g.dir.copy(g.grip.facing);
      } else if (name === 'throw' && g.held === t) {
        const l = this.launchOf(n, at);
        if (l) g.flip(t, dirOf(l[4], this.dir), l[3] / 1000, l[2] === -2);
      } else if (name === 'letgo' && g.held === t && !list.some(e => e[0] === at && e[1] === 'chain' && e[2] === n)) {
        g.letGo();
      } else if (name === 'grab' || name === 'throw' || name === 'letgo') {
        // nothing to do: a table already flying (the round has moved on from it)
      } else break;                   // chains, tips and the gate come after the tick's physics
      this.event = i + 1;
    }
  }

  // In the tick: Mnot where the recording has it, facing as it did; walking or holding still.
  walk(g) {
    const st = this.recording.state(g.time, this.state);
    if (!g.held) g.pos.copy(st.pos);
    g.dir.set(Math.sin(st.yaw), 0, Math.cos(st.yaw));
    g.running = !g.held && st.speed > 0.5;
  }

  place(g) {
    g.pos.copy(this.recording.state(g.time + tick, this.state).pos);
  }

  // After the tick's physics: the tables knocked on, gone over, and the gate, as they were.
  after(g) {
    const now = ms(g.time), list = this.recording.events;
    for (let i = this.event; i < list.length && list[i][0] <= now; i++) {
      const [at, name, n] = list[i], t = g.tables[n];
      if (name === 'chain' && !t.flight) {
        const l = this.launchOf(n, at);
        if (l) g.knock(t, dirOf(l[4], this.dir), l[3] / 1000, g.tables[l[2]]);
      } else if (name === 'tip' && t.flight && !t.flight.tipped) g.tip(t);
      else if (name === 'grab' || name === 'throw') break;      // the next tick's, before it
      this.event = i + 1;
    }
  }
}

// The ghost to race: a see-through Mnot where the recording says, walking, holding a table's edge and dancing at the
// end. It goes through everything, and flips nothing.
export class Ghost {
  static async create({ replay, scene }) {
    return new Ghost({ recording: new Recording(replay), scene, mnot: await loadMnot() });
  }

  constructor({ recording, scene, mnot }) {
    Object.assign(this, { recording, mnot });
    this.duration = recording.end;
    this.phase = 0;
    this.root = mnot.root;
    this.root.name = 'ghost';
    this.root.scale.setScalar(1.22);
    seeThrough(this.root);
    scene.add(this.root);
    this.state = { pos: new THREE.Vector3() };
    this.t = 0;
    this.seek(0);
  }

  // To moment t of the round (the controls ask, every frame: the player's clock).
  seek(t) {
    this.t = t;
    const st = this.recording.state(Math.min(t, this.duration), this.state);
    this.root.position.copy(st.pos);
    this.root.rotation.y = st.yaw;
  }

  // Once a frame: Mnot posed.
  update(dt) {
    const st = this.state, anim = this.mnot.animator;
    if (this.t >= this.duration) anim.play('Dance', 0.3);
    else anim.play(st.speed > 0.5 ? 'Run' : 'Idle', 0.15);
    this.root.scale.y = st.hold && this.t < this.duration ? 1.05 : 1.22;
    anim.update(dt);
  }

  dispose() {
    this.root.removeFromParent();
  }
}

// Its own materials, see-through and casting no shadow (the player's are shared with it: look.js caches).
function seeThrough(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = false;
    o.material = (Array.isArray(o.material) ? o.material : [o.material]).map(m => {
      const material = m.clone();                   // its userData too (a copy)
      material.transparent = true;
      material.opacity = Math.min(material.opacity ?? 1, GHOST);
      material.depthWrite = false;
      if (material.alphaTest) material.alphaTest = Math.min(material.alphaTest, GHOST / 2);
      if (material.userData.outlineParameters) material.userData.outlineParameters.alpha = GHOST;
      return material;
    });
    if (o.material.length === 1) o.material = o.material[0];
  });
}
