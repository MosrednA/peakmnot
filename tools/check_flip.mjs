import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { edge, hall, roofZ, stairs } from '../peak/flip/hall.js';
import { Round } from '../peak/flip/round.js';
import { FLAG, Recorder } from '../peak/flip/record.js';
import { autopilot } from '../peak/flip/autopilot.js';
import { Recording, Script } from '../peak/flip/playback.js';

function setup() {
  const events = [];
  const g = new Round(hall(new Scene()),name => events.push(name));
  const advance = (seconds,move = new Vector3()) => {
    for (let i=0; i<Math.round(120*seconds); i++) g.step(1/120,move);
  };
  return { g, events, advance };
}

test('all five table types can be grabbed from their local front edge and flipped', () => {
  const { g, advance } = setup();
  assert.equal(g.tables.length,25);
  assert.equal(new Set(g.tables.map(t => t.kind)).size,5);
  for (const t of g.tables) {
    g.reset();
    const offset = t.depth/2+0.43;
    g.pos.set(t.x+t.sin*offset,0,t.z+t.cos*offset);
    g.dir.set(-t.sin,0,-t.cos);
    g.grab();
    assert.ok(g.held === t,t.kind+' at '+t.x+', '+t.z);
    g.release();
    advance(1);
    assert.ok(t.flight.tipped,t.kind);
  }
});

test('a tap turns over one desk and releases all three loose items', () => {
  const { g, advance } = setup();
  const t = g.target();
  g.grab();
  g.release();
  advance(1);
  assert.equal(g.count,1);
  assert.ok(t.flight.tipped);
  assert.ok(t.props.every(p => p.parent === t.mesh.parent));
  advance(0.4,new Vector3(1,0,0));
  advance(10);
  assert.ok(t.flight && t.mesh.visible);
  assert.equal(g.count,1);
  assert.ok(t.mesh.position.y < 0.2);
});

test('preview predicts the opening chain', () => {
  const { g, advance, events } = setup();
  g.grab();
  advance(0.7);
  const { hit } = g.physics.preview(g.held,g.dir,g.speed);
  assert.ok(hit && hit.x===0 && hit.z===0);
  g.release();
  assert.equal(g.count,0);
  advance(0.4);
  assert.ok(hit.flight);
  advance(2);
  assert.equal(g.perfects,1);
  assert.equal(g.best,4);
  assert.equal(events.filter(e => e === 'chain').length,3);
  assert.ok(events.includes('thud') && events.includes('clutter'));
  assert.equal(g.count,4);
});

test('grip fixes feet and hands, ignores reverse input and lets go without throwing', () => {
  const { g, advance } = setup();
  const pos = g.pos.clone();
  g.grab();
  const hands = g.grip.hands.map(p => p.clone());
  advance(1,new Vector3(1,0,0));
  assert.ok(g.pos.equals(pos));
  assert.ok(Math.abs(g.dir.angleTo(g.grip.facing)-40*Math.PI/180)<1e-6);
  const aim = g.dir.clone();
  advance(0.1,new Vector3(0,0,1));
  assert.ok(g.dir.equals(aim));
  assert.deepEqual(g.grip.hands,hands);
  g.letGo();
  g.release();
  assert.equal(g.grip,null);
  assert.ok(g.tables.every(t => !t.flight));
  g.grab();
  g.release();
  g.reset();
  assert.equal(g.time,0);
  assert.ok(g.tables.every(t => !t.flight && t.mesh.visible && t.props.every(p => p.parent === t.mesh)));
});

test('clear flight to first floor contact gets shorter with table weight', () => {
  const tables = hall(new Scene());
  const ranges = ['cafe','desk','lan','studio','buffet'].map(kind => {
    const table = tables.find(t => t.kind===kind);
    Object.assign(table,{ x:0,z:5,yaw:0,cos:1,sin:0 });
    const g = new Round([table],()=>{});
    g.pos.set(0,0,6.6);
    g.grab();
    g.step(0.7,new Vector3());
    let distance;
    table.body.addEventListener('collide',e => {
      if (e.body===g.physics.floor) distance ??= table.z-table.body.position.z;
    });
    g.release();
    g.step(1,new Vector3());
    assert.ok(distance>0 && g.done);
    return distance;
  });
  assert.ok(ranges.every((d,i)=>!i || d<ranges[i-1]));
  assert.ok(ranges[0]>2*ranges.at(-1));
});

test('power sweeps from zero, then rebounds from halfway for repeated perfect flips', () => {
  const { g, advance, events } = setup();
  g.grab();
  assert.equal(g.gauge,0);
  advance(0.35);
  const half = g.speed;
  assert.ok(Math.abs(g.gauge-0.5)<1e-8);
  advance(0.35);
  const full = g.speed;
  assert.ok(full>half);
  for (let i=0; i<3; i++) {
    assert.ok(Math.abs(g.gauge-1)<1e-8);
    assert.equal(g.speed,full);
    advance(0.1);
    assert.ok(g.perfect);
    advance(0.25);
    assert.ok(!g.perfect);
    assert.ok(Math.abs(g.speed-half)<1e-8);
    advance(0.25);
    assert.ok(g.perfect);
    advance(0.1);
  }
  g.release();
  assert.equal(g.perfects,1);
  assert.equal(events.filter(e => e === 'gold').length,4);
  assert.equal(g.gauge,0);
});

test('launch stays on axis and the first chain matches the preview across headings', () => {
  const { g, advance } = setup();
  for (const charge of [0.25,0.7]) {
    for (let i=0; i<16; i++) {
      g.reset();
      const angle = (-40+i*80/15)*Math.PI/180;
      const dir = new Vector3(Math.sin(angle),0,-Math.cos(angle));
      g.grab();
      advance(charge,dir);
      const desk = g.held;
      const { hit } = g.physics.preview(desk,dir,g.speed);
      g.release();
      advance(0.15);
      const v = desk.body.velocity;
      assert.ok(Math.abs(v.x*dir.z-v.z*dir.x)<1e-6);
      assert.ok(v.x*dir.x+v.z*dir.z>0);
      let first;
      for (let n=0; n<120 && !first; n++) {
        advance(1/120);
        first = g.tables.find(t => t !== desk && t.flight);
      }
      assert.ok((first ?? null) === hit, 'heading '+i+' at '+charge+' s');
    }
  }
});

test('gate, stair rails, rooftop throws, single finish and full retry', () => {
  const scene = new Scene(), events = [];
  const g = new Round(hall(scene),name => events.push(name),hall(scene,true));
  const north = new Vector3(0,0,-1), east = new Vector3(1,0,0), idle = new Vector3();
  g.pos.set(0,0,-11);
  g.step(1,north);
  assert.ok(g.pos.z > -edge && !g.upstairs);
  for (const t of g.lower) g.physics.throwDesk(t,north,10);
  g.step(2,idle);
  assert.equal(g.count,25);
  assert.ok(g.unlocked && !g.done && g.gate === 1);
  assert.ok(g.upper.every(t => !t.flight));
  const split = g.time;
  g.step(.6,north);
  assert.ok(g.pos.y>0 && g.pos.y<stairs.rise);
  g.step(.6,east);
  assert.ok(g.pos.x<stairs.half);
  g.step(.3,east.clone().negate());
  g.step(1.12,north);
  assert.ok(g.upstairs && g.pos.z<roofZ+edge && g.time>split);
  assert.equal(g.pos.y,stairs.rise);
  g.grab();
  assert.ok(g.upper.includes(g.held));
  g.step(.7,idle);
  const { hit } = g.physics.preview(g.held,g.dir,g.speed);
  assert.ok(g.upper.includes(hit));
  g.release();
  g.step(2,idle);
  assert.ok(hit.flight && !g.done);
  for (const t of g.upper) if (!t.flight) g.physics.throwDesk(t,north,4);
  g.step(3,idle);
  assert.equal(g.count,42);
  assert.ok(g.done);
  assert.deepEqual(events.filter(e => ['unlock','roof','finish'].includes(e)),['unlock','roof','finish']);
  g.reset();
  assert.ok(!g.unlocked && !g.upstairs && !g.done && !g.gate && !g.time);
  assert.ok(g.tables.every(t => !t.flight && t.mesh.visible && t.props.every(p => p.parent===t.mesh)));
});

test('no time limit, finish only on the last tip, then freeze time', () => {
  const { g, advance, events } = setup();
  advance(5);
  assert.equal(g.time,0);
  g.grab();
  advance(61);
  assert.ok(!g.done && g.time>60);
  g.release();
  advance(3);
  for (const t of g.tables) {
    if (!t.flight) g.physics.throwDesk(t,new Vector3(0,0,1),2.4);
  }
  assert.equal(g.done,false);
  advance(2);
  assert.equal(g.count,25);
  const end = g.time;
  advance(1);
  assert.equal(g.time,end);
  assert.equal(events.filter(e => e === 'finish').length,1);
});

// A whole round by the test bot (autopilot.js), recorded as the page records it (record.js), on frames of uneven
// lengths, with the score server's numbers.
function recordRound(seed = 7) {
  const scene = new Scene();
  const g = new Round(hall(scene),() => {},hall(scene,true));
  const recorder = new Recorder(g);
  g.log = (...a) => recorder.log(...a);
  g.onTick = () => recorder.tick();
  const move = new Vector3();
  let s = seed;
  const random = () => (s = (s*16807)%2147483647)/2147483647;
  for (let f=0; !g.done && f<60*300; f++) {
    autopilot(g,move);
    g.step(0.004+random()*0.046,move);
  }
  return { g, recorder, replay:recorder.data('test') };
}

test('a recorded round: one sample a tenth of a second, its events and launches, and the board\'s numbers', () => {
  const { g, recorder, replay } = recordRound();
  assert.ok(g.done);
  assert.equal(recorder.state,'done');
  const { samples, events, launches } = replay;
  assert.equal(samples[0][0],8);
  assert.ok(samples[0][8] & FLAG.start);
  assert.ok(samples.at(-1)[8] & FLAG.finish);
  assert.equal(samples.at(-1)[0],Math.round(g.time*1000));
  for (let i=1; i<samples.length; i++) assert.ok(samples[i][0]-samples[i-1][0] <= 109,'gap at '+samples[i][0]);
  const tips = events.filter(e => e[1] === 'tip').map(e => e[2]);
  assert.equal(new Set(tips).size,42);
  assert.equal(events.filter(e => e[1] === 'throw').length,g.flips);
  assert.equal(events.filter(e => e[1] === 'chain').length,g.chains);
  assert.equal(launches.length,g.flips+g.chains);
  assert.deepEqual(events.filter(e => e[1] === 'unlock').map(e => e[2]),[1]);
});

test('a recorded round plays back on the page\'s own round to the same end, and seeks back', () => {
  const { replay } = recordRound(11);
  const scene = new Scene();
  const g = new Round(hall(scene),() => {},hall(scene,true));
  const recording = new Recording(replay);
  g.script = new Script(recording,g);
  g.started = true;
  const still = new Vector3();
  const tipsBy = t => replay.events.filter(e => e[1] === 'tip' && e[0] <= Math.round(t*1000)).length;
  for (const t of [5,20,recording.end]) {
    while (g.time < t-1e-9) g.step(Math.min(1/60,t-g.time+1e-9),still);
    assert.equal(g.count,tipsBy(g.time),'at '+t);
  }
  assert.ok(g.done);
  assert.equal(Math.round(g.time*1000),replay.samples.at(-1)[0]);
  const end = replay.samples.at(-1);
  assert.ok(Math.hypot(g.pos.x-end[1]/1000,g.pos.z-end[3]/1000) < 0.01);
  // back to the start: the same round again
  g.reset();
  g.script.reset();
  g.started = true;
  g.step(12,still);
  assert.equal(g.count,tipsBy(g.time));
});
