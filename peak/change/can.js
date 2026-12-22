// Mnot as a pinball: what it does and feels about it. It tucks into a cannonball when it's fast, runs when it's
// slow, flails through the air, surfs the rails its own way, gets dizzy off the bumpers and loses its glasses. The clips come from
// the model; the poses on top (Limbs) are made here, with the bone helpers of the shared Pose.
import * as THREE from 'three';
import { Pose } from '../mnot/pose.js';
import { BALL, MAIN } from './table.js';
import { V, glow } from './neon.js';

export const SCALE = 0.88, MIDDLE = 0.8 * SCALE;   // Mnot's size, and its middle above its soles
const { damp, clamp, lerp } = THREE.MathUtils;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _v = new THREE.Vector3();
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

// Where the arms point (s: +1 its left), and how the legs go, for every pose; blended by weight.
const ARMS = {
  surf: (s, t) => [s, 0.15 + 0.4 * s * Math.sin(t * 2.6), 0.15],
  hero: s => [s * 0.14, 1, 0.3],
  cheer: (s, t) => [s * (0.5 + 0.18 * Math.sin(t * 11)), 1, 0.1],
  flail: (s, t) => { const a = 0.3 + 0.9 * Math.sin(t * 19 + s); return [s * Math.cos(a), Math.sin(a), 0.4]; },
  slide: (s, t) => [s * 0.6, 0.9 + 0.2 * Math.sin(t * 7 + s), 0.1],
  tuck: s => [s * 0.4, -0.5, 0.8],
  brace: s => [s * 0.28, 1, -0.1],
};
const LEGS = {                                     // [thigh forward, thigh outward, knee]
  surf: (s, t) => [-0.25 + 0.1 * Math.sin(t * 5), 0.42, 0.45],
  hero: (s, t) => [0.12 + 0.25 * Math.sin(t * 16 + (s > 0 ? 0 : Math.PI)), 0.05, 0],
  cheer: () => [0, 0.12, 0],
  flail: (s, t) => [0.8 * Math.sin(t * 15 + (s > 0 ? 0 : Math.PI)), 0.35, 0.3],
  slide: (s, t) => [-1.35 + 0.22 * Math.sin(t * 9 + s), 0.25, 0.1],
  tuck: () => [-1.8, 0.1, 1.9],
  brace: () => [-0.5, 0.25, 0.95],
};
class Limbs extends Pose {
  constructor(mnot) {
    super(mnot);
    const bone = name => mnot.model.getObjectByName(name);
    for (const a of this.arms) a.hand = bone(a.side > 0 ? 'hand_L' : 'hand_R');
    for (const l of this.legs) l.shin = bone(l.side > 0 ? 'shin_L' : 'shin_R');
    this.weights = Object.fromEntries(Object.keys(ARMS).map(k => [k, 0]));
  }
  apply(want, dt) {
    this.time += dt;
    for (const [name, w] of Object.entries(this.weights)) {
      const now = this.weights[name] = damp(w, name === want ? 1 : 0, 14, dt);
      if (now < 0.02) continue;
      for (const { side, thigh, shin } of this.legs) {
        const [forward, out, knee] = LEGS[name](side, this.time);
        this.turn(thigh, Z, side * out * now);
        this.turn(thigh, X, forward * now);
        this.turn(shin, X, knee * now);
      }
      for (const { side, upper, fore, hand } of this.arms) {
        _v.set(...ARMS[name](side, this.time)).normalize();
        this.aim(upper, fore, _v, now);
        this.aim(fore, hand, _v, now * 0.75);
      }
    }
  }
}

const FIDGETS = [['Idle', 1.6], ['PushGlasses', 1.8], ['Idle', 1], ['Wave', 1.6], ['LookUp', 2.2], ['TapFoot', 1.6], ['Dance', 2]];
// how Mnot takes each rail; scenic is the long one, so it gets a little programme
const RIDES = { coil: () => 'surf', loop: () => 'cheer', launch: () => 'hero', skill: () => 'hero', lift: () => 'cheer', exitL: () => 'slide', exitR: () => 'slide',
  scenic: share => share < 0.3 ? 'cheer' : share < 0.62 ? null : 'surf' };

const star = new THREE.ShapeGeometry(new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
  const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.09 : 0.2;
  return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
})));

export class Can {
  constructor(mnot, color, { parent, fx, rails }) {
    Object.assign(this, { mnot, color, rails, stand: 1, id: null, mode: 'calm', since: 0, clock: 0, fidget: 0, dizzy: 0, mood: null, moodLeft: 0, pop: 0, popSpeed: 0 });
    this.outer = new THREE.Group();
    this.turn = new THREE.Group();
    mnot.root.scale.setScalar(SCALE);
    mnot.root.position.y = -MIDDLE;
    this.turn.add(mnot.root);
    this.outer.add(this.turn);
    parent.add(this.outer);
    this.limbs = new Limbs(mnot);
    this.trail = fx.trail(color);
    this.stars = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(star, glow('#ffd23d', 1.7)); m.material.side = THREE.DoubleSide; this.outer.add(m); return m; });
    // the glasses hang in a group of their own, so they can fly up and come back down
    const glasses = mnot.model.getObjectByName('glasses');
    this.glasses = new THREE.Group();
    glasses.parent.add(this.glasses);
    this.glasses.add(glasses);
    mnot.root.traverse(o => {
      const m = o.material, ink = m?.userData.outlineParameters;
      if (ink?.thickness) ink.thickness = 0.003;
      // a little light of its own, or it's lost in the dark
      if (m?.emissive) { m.emissive.copy(m.color).multiplyScalar(0.3); m.emissiveMap = m.map; m.needsUpdate = true; }
    });
  }

  hide() { this.outer.visible = false; this.trail.reset(); this.id = null; }
  take(id) { this.outer.scale.setScalar(1); Object.assign(this, { id, stand: 1, mode: 'calm', since: 0, dizzy: 0, mood: null, moodLeft: 0 }); this.turn.quaternion.identity(); }
  // a pose for a moment, on top of whatever it's doing
  feel(mood, seconds) { this.mood = mood; this.moodLeft = seconds; }
  // a knock: a little dizzier, and with a hard one the glasses go
  knock(much) { this.dizzy = Math.min(2.4, this.dizzy + much); if (much > 0.45 && this.pop === 0) this.popSpeed = 5; }

  // What it's up to; it stays with it for a moment, so it never flickers between two
  choose(b, act) {
    const speed = Math.hypot(b.vx, b.vy), floor = MAIN.layers[b.layer].h;
    if (b.wait || b.hold > 0 || act) return 'calm';
    if (b.rail) return 'ride';
    if (b.h > floor + 0.5) return 'air';
    if (speed > (this.mode === 'roll' ? 5.5 : 8)) return 'roll';
    return speed > (this.mode === 'run' ? 0.9 : 1.6) ? 'run' : 'calm';
  }

  update(b, dt, { act = null, pose = null, charge = 0, rush = false, rainbow = false } = {}) {
    this.outer.visible = true;
    this.since += dt;
    const next = this.choose(b, act), urgent = next === 'ride' || this.mode === 'ride' || next === 'roll';
    if (next !== this.mode && (urgent || this.since > 0.16)) { this.mode = next; this.since = 0; if (next === 'calm') this.clock = 0; }
    const { mode } = this, speed = Math.hypot(b.vx, b.vy), ease = k => 1 - Math.exp(-k * dt);
    let clip = 'Idle', want = pose, lift = 0;

    if (mode === 'ride') {
      const at = this.rails.get(b.rail?.id)?.at(b.s / b.rail.length);
      if (at) {
        const share = b.s / b.rail.length, ride = RIDES[b.rail.id]?.(share);
        // surfers stand sideways, sliders face forward, the rest look back at the camera behind them; feet to the
        // wires, whatever way up those are
        if (ride === 'surf') _z.copy(at.t).multiplyScalar(-0.45).addScaledVector(at.side, -1).normalize();
        else _z.copy(at.t).multiplyScalar(ride === 'slide' ? 1 : -1);
        _x.crossVectors(at.up, _z).normalize();
        this.turn.quaternion.slerp(_q.setFromRotationMatrix(_m.makeBasis(_x, at.up, _x.clone().cross(at.up))), ease(18));
        // the hero flies flat on its belly
        const height = ride === 'hero' ? 0.5 : ride === 'slide' ? MIDDLE * 0.62 : MIDDLE + 0.1;
        if (ride === 'hero') { _y.copy(at.t); _z.copy(at.up).negate(); _x.crossVectors(_y, _z); this.turn.quaternion.slerp(_q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)), ease(18)); }
        this.outer.position.copy(V(b.x, b.y, b.h)).addScaledVector(at.up, height);
        want ??= ride;
        clip = ride === null ? (share < 0.46 ? 'Wave' : 'Dance') : 'Idle';
      } else this.outer.position.copy(V(b.x, b.y, b.h + MIDDLE));
      this.stand = 1;
    } else {
      const upright = mode === 'calm' || mode === 'run';
      this.stand = damp(this.stand, upright ? 1 : mode === 'air' ? 0.6 : 0, 12, dt);
      if (mode === 'calm') {
        if (act) clip = act;
        else {
          this.clock += dt;
          const [name, length] = FIDGETS[this.fidget];
          if (this.clock > length) { this.clock = 0; this.fidget = (this.fidget + 1) % FIDGETS.length; }
          clip = this.dizzy > 1 ? 'Teeter' : name;
        }
        this.turn.quaternion.slerp(_q.setFromAxisAngle(Y, 0.25 * Math.sin(this.limbs.time * 0.6)), ease(12));
        if (charge > 0) {                          // pressed onto the spiral: small, shaking, holding on to its lid
          clip = 'Teeter';
          want ??= 'brace';
          this.outer.rotation.z = 0.09 * charge * Math.sin(this.limbs.time * 58);
        } else this.outer.rotation.z = 0;
      } else if (mode === 'run') {
        clip = 'Run';
        this.mnot.animator.setTimeScale('Run', clamp(speed / 2.2, 0.9, 2.8));
        this.turn.quaternion.slerp(_q.setFromAxisAngle(Y, Math.atan2(b.vx, -b.vy)), ease(14));
      } else {
        // head over heels along its way: a tight ball on the floor, all arms and legs in the air
        clip = 'Fall';
        want ??= mode === 'air' ? 'flail' : 'tuck';
        _v.set(-b.vy, 0, -b.vx);
        if (_v.lengthSq() > 1e-4) this.turn.quaternion.premultiply(_q.setFromAxisAngle(_v.normalize(), Math.min(mode === 'air' ? 6 : 17, speed * 0.95) * dt)).normalize();
      }
      lift = lerp(BALL + 0.12, MIDDLE, this.stand);
      this.outer.position.copy(V(b.x, b.y, b.h + lift));
    }
    if (mode !== 'calm') this.outer.rotation.z = 0;
    if (this.moodLeft > 0) { this.moodLeft -= dt; want = this.mood; }

    // squashed along the hit, or by the spiral
    const s = 0.4 * b.squash + 0.22 * charge;
    this.mnot.root.scale.set(SCALE * (1 + 0.6 * s), SCALE * (1 - s), SCALE * (1 + 0.6 * s));
    this.animate(clip, want, dt * (rush ? 1.7 : 1));
    this.extras(dt);
    this.trail.rainbow.value = damp(this.trail.rainbow.value, rainbow ? 1 : 0, 5, dt);
    if (b.wait || b.hold > 0) this.trail.reset(); else this.trail.push(this.outer.position, dt);
  }

  // A dancer at the finish party (party.js), standing at (x, y, h); roll: head over heels
  dance({ x, y, h, yaw, roll, clip, pose, squash, size }, dt) {
    this.outer.visible = size > 0.01;
    this.outer.rotation.z = 0;
    this.outer.scale.setScalar(Math.max(0.01, size));
    this.outer.position.copy(V(x, y, h + MIDDLE));
    this.turn.quaternion.setFromAxisAngle(Y, yaw).multiply(_q.setFromAxisAngle(X, roll));
    this.mnot.root.scale.set(SCALE * (1 + 0.25 * squash), SCALE * (1 - 0.35 * squash), SCALE * (1 + 0.25 * squash));
    this.mnot.root.position.y = -MIDDLE;
    this.animate(clip, pose, dt);
    this.extras(dt);
    this.trail.reset();
  }

  animate(clip, want, dt) {
    const a = this.mnot.animator;
    a.play(clip, 0.12);
    a.update(dt);
    this.outer.updateMatrixWorld(true);            // the poses read the bones where they are now
    this.limbs.apply(want, dt);
  }

  extras(dt) {
    this.dizzy = Math.max(0, this.dizzy - 0.45 * dt);
    const t = this.limbs.time, show = clamp((this.dizzy - 0.8) * 2, 0, 1);
    this.stars.forEach((m, i) => {
      m.visible = show > 0.02;
      const a = t * 6 + i * Math.PI / 2;
      m.position.set(0.75 * Math.cos(a), 1.05 + 0.1 * Math.sin(t * 9 + i), 0.75 * Math.sin(a));
      m.rotation.y = -a + t * 3;
      m.scale.setScalar(Math.max(0.01, show));
    });
    if (this.popSpeed || this.pop) {
      this.popSpeed -= 16 * dt;
      this.pop += this.popSpeed * dt;
      if (this.pop <= 0) { this.pop = 0; this.popSpeed = this.popSpeed < -2.5 ? -0.35 * this.popSpeed : 0; }
      this.glasses.position.y = this.pop;
      this.glasses.rotation.x = 0.5 * Math.sin(this.pop * 5);
    }
  }
}
