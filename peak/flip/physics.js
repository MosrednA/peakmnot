import * as C from 'cannon-es';
import * as THREE from 'three';
import { edge, roofZ } from './hall.js';

export const tick = 1/120;
// A flying table knocks a standing one on with gain * its closing speed * its share of the two masses, if that's at
// least min (m/s).
export const CHAIN = { gain:1.66, min:3.32 };
const vec = (x,y,z) => new C.Vec3(x,y,z);
const box = (x,y,z) => new C.Box(vec(x,y,z));

function arena(height) {
  const world = new C.World({ gravity:vec(0,-20,0), allowSleep:true });
  world.broadphase = new C.SAPBroadphase(world);
  world.defaultContactMaterial.friction = 0.46;
  world.defaultContactMaterial.restitution = 0.10;
  const floor = new C.Body({ shape:box(edge,0.5,edge), position:vec(0,height-0.5,height ? roofZ : 0) });
  world.addBody(floor);
  return { world, floor };
}

function desk(t) {
  const body = new C.Body({ position:vec(t.x,t.floor+0.9,t.z), angularDamping:0.44, sleepSpeedLimit:0.27,
    collisionFilterGroup:2 });
  body.quaternion.setFromEuler(0,t.yaw,0);
  if (t.round) {
    body.addShape(new C.Cylinder(t.width/2,t.width/2,0.18,16));
    body.addShape(box(0.09,0.38,0.09),vec(0,-0.46,0));
    body.addShape(new C.Cylinder(0.39,0.39,0.12,12),vec(0,-0.84,0));
  } else {
    body.addShape(box(t.width/2,0.09,t.depth/2));
    for (const [x,z] of t.legs) body.addShape(box(0.065,0.405,0.065),vec(x,-0.495,z));
  }
  return body;
}

function impulse(body,dir,speed,mass) {
  body.type = C.Body.DYNAMIC;
  body.mass = mass;
  body.updateMassProperties();
  body.wakeUp();
  body.position.y += 0.25;
  const lift = Math.pow(8/mass,0.28);
  body.velocity.set(dir.x*speed,3.85*lift,dir.z*speed);
  body.angularVelocity.set(dir.z*6*lift,0,-dir.x*6*lift);
}

function keepRolling(body,axis) {
  if (body.angularVelocity.dot(axis) < 4) {
    axis.scale(4,body.angularVelocity);
    body.wakeUp();
  }
  const q = body.quaternion;
  return 1-2*(q.x*q.x+q.z*q.z)<=0.1 || body.position.y<0;
}

// Only the closing component transfers. A grazing corner carries on past the target.
function transfer(body,t) {
  const v = body.velocity;
  const normal = new THREE.Vector3(t.x-body.position.x,0,t.z-body.position.z).normalize();
  const closing = normal.x*v.x+normal.z*v.z;
  const speed = closing*CHAIN.gain*body.mass/(body.mass+t.mass);
  if (speed < CHAIN.min) return null;
  const dir = new THREE.Vector3(v.x,0,v.z).normalize().lerp(normal,0.55).normalize();
  return { dir, speed, source:body, incoming:v.clone(), targetMass:t.mass };
}

const itemSize = new THREE.Vector3();

export class Physics {
  constructor(tables,effects) {
    Object.assign(this,arena(tables[0].floor));
    this.tables = tables;
    this.effects = effects;
    this.previewDesks = new Map(tables.map(t => [t,desk(t)]));
    this.loose = [];
    this.hits = new Map();
    for (const t of tables) {
      t.body = desk(t);
      this.world.addBody(t.body);
      t.body.addEventListener('collide',({body}) => {
        if (t.flight) {
          if (body === this.floor && t.body.velocity.y < -2.5) effects('thud',t.mesh.position,t.mass);
          return;
        }
        const source = tables.find(other => other.body === body);
        if (!source?.flight || source.flight.transferred || this.hits.has(t)) return;
        const impact = transfer(body,t);
        if (!impact) return;
        source.flight.transferred = true;
        this.hits.set(t,impact);
      });
    }
  }

  throwDesk(t,dir,speed) {
    t.mesh.rotation.set(0,t.yaw,0);
    t.mesh.position.y = t.floor+0.9;
    impulse(t.body,dir,speed,t.mass);
    t.flight = { age:0, tipped:false, transferred:false, axis:vec(dir.z,0,-dir.x) };
    t.props.forEach((mesh,i) => {
      t.mesh.parent.attach(mesh);
      mesh.geometry.computeBoundingBox();
      const {x,y,z} = mesh.geometry.boundingBox.getSize(itemSize).multiplyScalar(0.5);
      const mass = Math.min(1.3,0.2+16*x*y*z), p = mesh.position;
      const body = new C.Body({ mass, shape:box(x,y,z), position:vec(p.x,p.y+y+0.26,p.z),
        collisionFilterGroup:4, collisionFilterMask:1|4,
        angularDamping:0.22, sleepSpeedLimit:0.32 });
      body.quaternion.copy(mesh.quaternion);
      body.addEventListener('collide',({body:other}) => {
        if (other === this.floor && body.velocity.y < -3) this.effects('clutter',mesh.position,t.mass);
      });
      const side = (i-1)*2.8, forward = speed*(0.62+i*0.25);
      body.velocity.set(dir.x*forward+dir.z*side,6+i,dir.z*forward-dir.x*side);
      body.angularVelocity.set(5+i,3-i,side);
      this.world.addBody(body);
      this.loose.push({ mesh,body,y,flight:t.flight });
    });
  }

  step() {
    this.hits.clear();
    this.world.step(tick);
    // The solver still saw a fixed target this tick. Replace its wall rebound
    // with the remaining momentum after the other desk breaks free.
    for (const { source, incoming, dir, speed, targetMass } of this.hits.values()) {
      const lost = speed*targetMass/source.mass;
      source.velocity.set((incoming.x-dir.x*lost)*0.7, Math.min(1,incoming.y),
        (incoming.z-dir.z*lost)*0.7);
    }
    for (const t of this.tables) {
      const f = t.flight;
      if (!f) continue;
      const b = t.body;
      f.age += tick;
      // Preserve the initial roll through contact without adding upward velocity.
      if (!f.tipped) keepRolling(b,f.axis);
      t.mesh.position.copy(b.position);
      t.mesh.quaternion.copy(b.quaternion);
      if (b.position.y < -15 && t.mesh.visible) {
        t.mesh.visible = false;
        this.world.removeBody(b);
      }
    }
    for (const {mesh,body,y,flight} of this.loose) {
      // Separate on launch, then let the clutter bounce off the furniture.
      if (flight.age > 0.9) body.collisionFilterMask = -1;
      if (!mesh.visible || body.sleepState === C.Body.SLEEPING) continue;
      mesh.quaternion.copy(body.quaternion);
      mesh.position.set(0,-y,0).applyQuaternion(mesh.quaternion).add(body.position);
      if (body.position.y < -12) {
        mesh.visible = false;
        this.world.removeBody(body);
      }
    }
    return this.hits;
  }

  // A short, separate simulation predicts the first impact against fixed desks.
  // Cache a steady aim. Moving debris can still interrupt the actual throw.
  preview(t,dir,speed) {
    const key = [t.x,t.z,dir.x,dir.z,speed,this.loose.length].join('/');
    if (this.cached?.key === key) return this.cached;
    const { world } = arena(t.floor);
    const body = desk(t);
    impulse(body,dir,speed,t.mass);
    world.addBody(body);
    const targets = new Map(), points = [];
    for (const other of this.tables) {
      if (other.flight || other === t) continue;
      const b = this.previewDesks.get(other);
      world.addBody(b);
      targets.set(b,other);
    }
    let hit = null, tipped = false;
    const axis = vec(dir.z,0,-dir.x);
    body.addEventListener('collide',e => {
      const target = targets.get(e.body);
      if (!hit && target && transfer(body,target)) hit = target;
    });
    // Include the first skid. A leg can touch the deck well before impact.
    for (let i=0; i<132 && !hit; i++) {
      world.step(tick);
      if (!tipped) tipped = keepRolling(body,axis);
      if (i%6 === 0) points.push(new THREE.Vector3().copy(body.position));
      if (i>40 && Math.hypot(body.velocity.x,body.velocity.z)<3) break;
    }
    for (const b of targets.keys()) world.removeBody(b);
    return this.cached = { key, points, hit };
  }
}
