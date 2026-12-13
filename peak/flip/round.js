import * as THREE from 'three';
import { edge, resetTable, roofZ, stairs } from './hall.js';
import { Physics, tick } from './physics.js';

export const followThrough = 0.5;
// The rules a round keeps to, for the score server too (routedata.js): Mnot's walk (m/s), how near a table's edge
// it stands (body) and reaches (reach), the most it aims off straight ahead (degrees), the meter (s: one sweep, and
// when the gold opens), a flip's speed (base + gain * power, m/s, for a table of mass 8), and how long the gate takes
// to open (s).
export const RULES = { walk:5.6, body:0.33, reach:1.05, aim:40, sweep:0.7, gold:0.6, speed:[2.4,10.6], gate:0.55,
  start:[0,0,5.16] };
const sweep = RULES.sweep;
export const goldStart = RULES.gold/sweep;

// Vector from the closest tabletop edge to the player, in world coordinates.
export function clearance(p,t) {
  const x = p.x-t.x, z = p.z-t.z;
  if (t.round) {
    const k = Math.max(0,1-t.width/2/Math.hypot(x,z));
    return { x:x*k, z:z*k };
  }
  const u = x*t.cos-z*t.sin, v = z*t.cos+x*t.sin;
  const du = u-THREE.MathUtils.clamp(u,-t.width/2,t.width/2);
  const dv = v-THREE.MathUtils.clamp(v,-t.depth/2,t.depth/2);
  return { x:du*t.cos+dv*t.sin, z:dv*t.cos-du*t.sin };
}

const up = new THREE.Vector3(0,1,0);
const limit = THREE.MathUtils.degToRad(RULES.aim);

// Two fixed points in the tabletop's own frame, including when a hand wraps a corner.
export function gripAt(p,t) {
  const gap = clearance(p,t);
  const facing = new THREE.Vector3(-gap.x,0,-gap.z).normalize();
  const local = new THREE.Vector3(p.x-t.x-gap.x,0,p.z-t.z-gap.z).applyAxisAngle(up,-t.yaw);
  const a = t.width/2, b = t.depth/2;
  const hands = [1,-1].map(side => {
    if (t.round) return local.clone().applyAxisAngle(up,-side*0.36/a);
    // Walk the perimeter from the closest edge, starting at (-a,-b).
    let s;
    if (Math.abs(local.z+b)<1e-6) s = local.x+a;
    else if (Math.abs(local.x-a)<1e-6) s = 2*a+b+local.z;
    else if (Math.abs(local.z-b)<1e-6) s = 3*a+2*b-local.x;
    else s = 4*a+3*b-local.z;
    s = THREE.MathUtils.euclideanModulo(s+side*0.36,4*(a+b));
    if (s<2*a) return new THREE.Vector3(s-a,0,-b);
    if (s<2*a+2*b) return new THREE.Vector3(a,0,s-2*a-b);
    if (s<4*a+2*b) return new THREE.Vector3(3*a+2*b-s,0,b);
    return new THREE.Vector3(-a,0,4*a+3*b-s);
  });
  const normal = facing.clone().applyAxisAngle(up,-t.yaw);
  const span = t.round ? a : Math.abs(normal.x)*a+Math.abs(normal.z)*b;
  return { facing, hands, span, axis:new THREE.Vector3(facing.z,0,-facing.x) };
}

export class Round {
  constructor(lower, effects, upper=[]) {
    this.lower = lower;
    this.upper = upper;
    this.tables = lower.concat(upper);
    this.effects = effects;
    this.pos = new THREE.Vector3();
    this.dir = new THREE.Vector3();
    this.tick = tick;
    // log(name, table, source, speed, dir): what happened, for the recorder (record.js); onTick() after every tick.
    // script: a watched run (playback.js) moves Mnot, flips and knocks on tables and tips them as recorded.
    this.log = () => {};
    this.onTick = () => {};
    this.script = null;
    this.reset();
  }

  index(t) { return this.tables.indexOf(t); }

  reset() {
    this.tables.forEach(resetTable);
    this.pos.fromArray(RULES.start);
    this.dir.set(0,0,-1);
    this.base = this.physics = new Physics(this.lower,this.effects);
    this.roof = this.upper.length ? new Physics(this.upper,this.effects) : null;
    this.gate = 0;
    this.unlocked = this.upstairs = false;
    Object.assign(this, { time:0, started:false, count:0, combo:0, best:0, last:-3, perfects:0, flips:0, chains:0,
      held:null, grip:null,
      charge:0, kick:0, stop:0, running:false, done:false, remainder:0 });
  }

  get active() { return this.upstairs ? this.upper : this.lower; }

  target() {
    let pick = null, best = Infinity;
    for (const t of this.active) {
      if (t.flight) continue;
      const x = t.x-this.pos.x, z = t.z-this.pos.z;
      const gap = clearance(this.pos,t);
      const distance = Math.hypot(gap.x,gap.z);
      const cost = distance - 0.26*(x*this.dir.x+z*this.dir.z)/Math.hypot(x,z);
      if (distance < RULES.reach && cost < best) { pick = t; best = cost; }
    }
    return pick;
  }

  approach(t) {
    const gap = clearance(this.pos,t);
    return new THREE.Vector3(-gap.x,0,-gap.z).normalize();
  }

  grab() {
    if (this.done || this.held) return;
    this.held = this.target();
    if (!this.held) return this.effects('miss');
    this.started = true;
    this.log('grab',this.index(this.held));
    this.kick = 0;
    this.charge = 0;
    this.grip = gripAt(this.pos,this.held);
    this.dir.copy(this.grip.facing);
  }

  aim(input) {
    if (!this.grip) return;
    const f = this.grip.facing;
    const side = f.z*input.x-f.x*input.z;
    const forward = f.dot(input);
    if (forward < -0.01) return;
    this.dir.copy(f).applyAxisAngle(up,THREE.MathUtils.clamp(Math.atan2(side,forward),-limit,limit));
  }

  letGo() {
    if (this.held) {
      this.log('letgo',this.index(this.held));
      this.held.mesh.rotation.set(0,this.held.yaw,0);
      this.held.mesh.position.y = this.held.floor+0.9;
    }
    this.held = this.grip = null;
    this.charge = 0;
  }

  get gauge() {
    const travel = this.charge/sweep;
    if (travel <= 1) return travel;
    // After the first sweep, bounce between the middle and the right edge.
    const phase = travel % 1;
    return 1-Math.min(phase,1-phase);
  }
  get perfect() { return this.gauge >= goldStart-1e-8; }
  get power() { return this.perfect ? 1 : this.gauge/goldStart; }
  get speed() { return (RULES.speed[0]+this.power*RULES.speed[1])*Math.sqrt(8/this.held.mass); }

  release() {
    if (!this.held) return;
    const t = this.held, perfect = this.perfect;
    this.log('throw',this.index(t),perfect ? -2 : -1,this.speed,this.dir);
    this.flip(t,this.dir,this.speed,perfect);
  }

  // The held table set flying: the flip itself, a short hit-stop and the follow-through.
  flip(t,dir,speed,perfect) {
    if (perfect) this.perfects++;
    this.flips++;
    this.physics.throwDesk(t,dir,speed);
    this.effects(perfect ? 'perfect' : 'flip',t.mesh.position,t.mass);
    this.stop = (perfect ? 0.055 : 0.025)*Math.sqrt(t.mass/8);
    this.held = this.grip = null;
    this.charge = 0;
    this.kick = followThrough;
  }

  // A flying table (source) knocks a standing one on.
  knock(t,dir,speed,source) {
    if (t === this.held) this.letGo();
    this.log('chain',this.index(t),this.index(source),speed,dir);
    this.chains++;
    this.physics.throwDesk(t,dir,speed);
    this.effects('chain',t.mesh.position,t.mass);
  }

  // A table went over: it counts, once.
  tip(t) {
    t.flight.tipped = true;
    this.count++;
    this.last = this.time;
    this.best = Math.max(this.best,++this.combo);
    this.log('tip',this.index(t));
    if (this.roof && this.count === this.lower.length) {
      this.unlocked = true;
      this.log('unlock',1);
      this.effects('unlock');
    } else if (this.count === this.tables.length) {
      this.done = true;
      this.log('finish');
      this.effects('finish');
    }
  }

  move(dt,move) {
    // A watched run (playback.js) puts Mnot where the recording has it, facing (and aiming) as it did.
    if (this.script) this.script.walk(this);
    else this.running = move.lengthSq() > 0;
    if (this.held) {
      if (this.running) this.aim(move);
      this.running = false;
      const wasPerfect = this.perfect;
      this.charge += dt;
      if (!wasPerfect && this.perfect) this.effects('gold');
      // Take up the weight around the far edge. The glove targets ride the near edge.
      const { mesh, mass, yaw } = this.held;
      const lift = this.power*(0.074+0.004*Math.sin(this.charge*44))*Math.sqrt(8/mass);
      mesh.rotation.set(0,yaw,0);
      mesh.rotateOnWorldAxis(this.grip.axis,Math.atan(lift/this.grip.span));
      mesh.position.y = this.held.floor+0.9+lift;
      return;
    }
    if (this.script) return this.climb();
    if (!this.running) return;
    this.dir.copy(move).normalize();
    const p = this.pos;
    const previousZ = p.z;
    p.addScaledVector(this.dir,dt*RULES.walk);
    for (const t of this.active) {
      if (t.flight) continue;
      const gap = clearance(p,t);
      const d = Math.hypot(gap.x,gap.z);
      if (d > 0 && d < RULES.body) {
        p.x += gap.x*(RULES.body/d-1);
        p.z += gap.z*(RULES.body/d-1);
      }
    }
    const limit = edge-0.45, rail = stairs.half-0.4;
    p.x = THREE.MathUtils.clamp(p.x,-limit,limit);
    if (previousZ < -limit && previousZ > roofZ+limit) {
      p.x = THREE.MathUtils.clamp(p.x,-rail,rail);
    }
    if (this.gate < 1 || Math.abs(p.x)>rail) {
      const center = previousZ <= roofZ+limit ? roofZ : 0;
      p.z = THREE.MathUtils.clamp(p.z,center-limit,center+limit);
    } else {
      p.z = THREE.MathUtils.clamp(p.z,roofZ-limit,limit);
    }
    p.y = stairs.rise*THREE.MathUtils.clamp((-edge-p.z)/stairs.run,0,1);
    this.climb();
  }

  // At the top of the stairs: the rooftop's tables are the ones in play now.
  climb() {
    if (!this.upstairs && this.pos.z <= roofZ+edge) {
      this.upstairs = true;
      this.physics = this.roof;
      this.log('roof');
      this.effects('roof');
    }
  }

  step(dt,move) {
    if (!this.started && move.lengthSq() > 0) this.started = true;
    if (!this.started) return;
    this.remainder += dt;
    while (this.remainder >= tick-1e-10) {
      this.remainder -= tick;
      this.script?.before(this);
      if (this.unlocked) this.gate = Math.min(1,this.gate+tick/RULES.gate);
      if (!this.done) {
        this.time += tick;
        if (this.time-this.last > 2) this.combo = 0;
      }
      if (this.stop > 0) this.stop -= tick;
      else this.physicsTick(move);
      this.onTick();
    }
  }

  physicsTick(move) {
    this.kick = Math.max(0,this.kick-tick);
    if (!this.done) this.move(tick,move);
    if (this.upstairs) this.base.step();
    const hits = this.physics.step();
    if (this.script) return this.script.after(this);
    for (const [t,impact] of hits) {
      this.knock(t,impact.dir,impact.speed,this.active.find(o => o.body === impact.source));
    }
    for (const t of this.active) {
      if (!t.flight || t.flight.tipped) continue;
      const q = t.body.quaternion;
      if (1-2*(q.x*q.x+q.z*q.z)>0.1 && t.body.position.y>=t.floor) continue;
      this.tip(t);
    }
  }
}
