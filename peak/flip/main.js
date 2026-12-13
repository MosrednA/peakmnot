// Table Flip: Mnot at a tech conference on the mountain, flipping every table on two terraces against the clock
// (README.md), on the mini-game kit (peak/kit/README.md), with high scores (scores.js, checked by server/flip.py),
// the Hall of Fame's Race ghost and Watch run (playback.js) and Plausible goals (analytics.js).
// ?manual: no title, no loop, nothing sent (tests: window.flip); ?ghost=ID races a round from the Hall of Fame,
// ?replay=ID watches one; ?hall opens the Hall. ?perf times how this computer draws it (perf.js).
import * as THREE from 'three';
import { createStage } from '../kit/stage.js';
import { startLoop, expose } from '../kit/loop.js';
import { warmUp } from '../kit/warmup.js';
import { TitleScreen } from '../kit/title.js';
import { GamepadInput, BUTTON } from '../kit/gamepad.js';
import { PadMenu } from '../kit/padmenu.js';
import { pickLevel } from '../kit/levels.js';
import { toaster, soundSwitch } from '../kit/hud.js';
import { confetti } from '../kit/party.js';
import { buildScenery } from '../look/scenery.js';
import { bursts } from '../look/bursts.js';
import { loadMnot } from '../mnot/mnot.js';
import { Pose } from '../mnot/pose.js';
import { edge, hall, roofZ, stairs } from './hall.js';
import { terrace, staircase } from './terrace.js';
import { Round, followThrough, goldStart } from './round.js';
import { sounds, cue, danceBeat, footsteps, restartAudio } from './sound.js';
import { autopilot } from './autopilot.js';
import { createScores } from './scores.js';
import { routeFingerprint } from './routedata.js';
import { Ghost, Recording, Script, validateReplay } from './playback.js';
import { hookAnalytics } from './analytics.js';
import { ReplayController } from '../replays/controller.js';
import { apiBase } from '../scores/scores.js';

const params = new URLSearchParams(location.search);
const perf = params.has('perf');                  // the perf probe (perf.js) drives the round, as tests do
const manual = params.has('manual') || perf;
// the Hall of Fame's Race ghost (?ghost=ID) and Watch run (?replay=ID: no round of its own, so no scores, keys or
// title); a link with both is an error to show
const hasGhost = params.has('ghost'), hasReplay = params.has('replay');
const replayRoute = hasGhost || hasReplay ? {
  mode: hasGhost && hasReplay ? 'invalid' : hasReplay ? 'replay' : 'ghost',
  id: hasGhost && hasReplay ? '' : params.get(hasReplay ? 'replay' : 'ghost'),
} : null;
const watching = !!replayRoute && replayRoute.mode !== 'ghost';
const racing = replayRoute?.mode === 'ghost';
// Made for more than one level from the start (kit/levels.js): '' is the first. ?level= picks one.
const LEVELS = [''];
const level = pickLevel(LEVELS);
// Track the route between decks but keep both sides of each terrace in shadow range.
const stage = createStage({ manual, fov:48, fog:[55,420], shadow:{ half:19, far:70, back:34 } });
const shadowCenter = new THREE.Vector3();
const { scene, camera, renderer, render, post } = stage;
const scenery = buildScenery(scene,new THREE.Vector3());
const world = { group:new THREE.Group(), animated:[], ground:() => ({ top:0 }) };
scene.add(world.group);
const bits = bursts(world);
const mnot = await loadMnot();
scene.add(mnot.root);
const pose = new Pose(mnot);
const arms = pose.arms.map(a => ({ ...a, hand:mnot.model.getObjectByName(a.side>0?'hand_L':'hand_R') }));
const bones = arms.flatMap(a => [a.upper,a.fore,a.hand]).map(bone =>
  ({ bone, position:bone.position.clone(), rotation:bone.quaternion.clone(),
    startPosition:bone.position.clone(), startRotation:bone.quaternion.clone() }));
let startHeight = 1.22, startYaw = 0, turn = 0;
let lastGrip = null, wasThrowing = false, relaxTime = 1;
let glovesOnRim = false;
const breeze = terrace(scene), roofBreeze = terrace(scene,true);
const openGate = staircase(scene);
const game = new Round(hall(scene),effect,hall(scene,true));
const pad = new GamepadInput();
const $ = id => document.getElementById(id);
// the high scores: the round recorded from the clock's start, checked by the server at the last table (scores.js)
const scores = createScores({ game, route: () => routeFingerprint(game), manual, level, watching,
  again: () => restart() });
if (!watching) {
  game.log = (...a) => scores.recorder.log(...a);
  game.onTick = () => scores.recorder.tick();
}
// quiet: a watched round played through to a moment, without a sound (rewind()); analytics: after the title
let quiet = false, analytics = null;
$('track').style.setProperty('--gold-start',goldStart*100+'%');
const toast = toaster($('toast'),0.78);
soundSwitch(sounds,$('sound'));
let time = 0, shake = 0, bot = false;
// m:ss.cc, as the board shows it: the round's ms, cut to the hundredth
function clock(seconds) {
  const cs = Math.floor(Math.round(seconds*1000)/10);
  return Math.floor(cs/6000)+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0');
}
function pin(el,x,z) {
  el.style.left = (50+46*x/edge)+'%';
  el.style.top = (50+46*z/edge)+'%';
}
const cells = game.tables.map(t => {
  const cell = $('radar').appendChild(document.createElement('i'));
  pin(cell,t.x,t.z-(t.floor ? roofZ : 0));
  cell.style.transform = 'translate(-50%,-50%) rotate('+(-t.yaw)+'rad)';
  if (t.round) cell.className = 'round';
  return cell;
});
const here = $('radar').appendChild(document.createElement('b'));

function effect(event,at,mass=8) {
  if (event === 'unlock') analytics?.gate();
  if (event === 'finish') analytics?.finish();
  if (quiet) {
    if (event === 'finish') showFinish();
    return;
  }
  if (event === 'unlock' || event === 'roof') {
    cue(event === 'unlock' ? 'perfect' : 'gold',game);
    confetti(bits,game.pos,{count:42});
    pad.rumble('cheer');
    if (event === 'unlock') toast('Gate open!', 'Head upstairs','checkpoint');
    else toast('Afterparty!', 'Clear the rooftop','checkpoint');
    toast.left = event === 'unlock' ? 2.4 : 1.6;
    return;
  }
  cue(event,game,at,mass);
  if (event === 'gold' || event === 'clutter') return;
  if (event === 'miss') return toast('Closer!', 'Stand beside a table');
  if (event === 'finish') {
    toast.left = 0;
    showFinish();
    pad.rumble('cheer');
    confetti(bits,game.pos);
    return;
  }
  if (game.done || event === 'thud') return;
  if (event === 'perfect') toast('Perfect!', '', 'checkpoint');
  if (event === 'chain') toast('Chain reaction!');
  shake = event === 'chain' ? 0.09 : (event === 'perfect' ? 0.21 : 0.09)*Math.sqrt(mass/8);
  pad.rumble('bump');
  confetti(bits,at,{ count:16, up:0.1 });
}

// The meeting's own card: the time, the round's numbers, a verdict in the conference's words.
function showFinish() {
  $('finish').hidden = false;
  $('finish').querySelector('.time').textContent = clock(game.time);
  const verdict = game.chains >= 15 ? 'The tables did most of the work. Delegation!'
    : game.perfects >= 20 ? 'Gold, gold, gold. The meter has filed a complaint.'
    : game.time < 45 ? 'Faster than the coffee break. Nobody saw it coming.'
    : 'Facilities would like a word.';
  $('finish').querySelector('.verdict').textContent =
    game.flips+' flipped · '+game.chains+' knocked on · '+game.perfects+' perfect · best combo ×'+game.best+'. '+verdict;
}

const pointer = new THREE.Shape();
pointer.moveTo(-0.09,0);
for (const [x,z] of [[0.09,0],[0.09,0.7],[0.31,0.7],[0,1.22],[-0.31,0.7],[-0.09,0.7]])
  pointer.lineTo(x,z);
const arrow = new THREE.Mesh(new THREE.ShapeGeometry(pointer).rotateX(Math.PI/2),
  new THREE.MeshBasicMaterial({ color:0xffc23d, depthTest:false, side:THREE.DoubleSide }));
arrow.renderOrder = 5;
scene.add(arrow);
const dots = Array.from({length:22},() => {
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.075,8,6),new THREE.MeshBasicMaterial({color:0xffe64b,depthTest:false}));
  dot.renderOrder = 4;
  scene.add(dot);
  return dot;
});
const marker = new THREE.Mesh(new THREE.RingGeometry(1.19,1.31,48),new THREE.MeshBasicMaterial({color:0x15ffb9}));
marker.rotation.x = -Math.PI/2;
scene.add(marker);
const ring = new THREE.Mesh(new THREE.RingGeometry(0.52,0.59,48),new THREE.MeshBasicMaterial({color:0xffffff}));
ring.rotation.x = -Math.PI/2;
scene.add(ring);

const follow = { look:new THREE.Vector3(), fov:48 };
class Title extends TitleScreen {
  frame() {
    this.fov = camera.aspect > 1 ? 48 : 40;
    this.pos.set(2.45+0.22*Math.sin(this.time),2.35,game.pos.z+4.9);
    this.look.copy(game.pos).setY(0.97);
    mnot.animator.play(this.time%7 > 5 ? 'Wave' : 'Idle');
  }
  leaving() {
    for (const t of game.tables) t.mesh.visible = true;
  }
}
const title = new Title({ camera, dom:renderer.domElement, anchor:()=>game.pos, follow:()=>follow,
  tips:['Clear the first terrace to open the gate. Head upstairs for the afterparty!',
    'Grab the near edge and aim forward. Café tables fly furthest!',
    'Release on gold for a perfect flip. This meeting could have been an email.',
    'One flip can knock on the next table. Delegation is a leadership skill.',
    'Check the map for tables still standing. Your position is marked in red.'] });
// its Plausible goals (analytics.js) hear the start; a watched round sends none
analytics = hookAnalytics({ title, manual: manual || watching });

const keys = new Set(), touch = new THREE.Vector3(), move = new THREE.Vector3();
const canvas = renderer.domElement;
let mouseGrab = false;
let pointerAim = false;
const pendingAim = new THREE.Vector3();
// The round's own clock, the one the board ranks.
const elapsed = () => game.time;
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0,1,0),-0.9);
const cursor = new THREE.Vector2(), hit = new THREE.Vector3();
function point(e) {
  if (!game.held || e.pointerType !== 'mouse') return;
  cursor.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight);
  ray.setFromCamera(cursor,camera);
  plane.constant = -game.held.floor-0.9;
  if (!ray.ray.intersectPlane(plane,hit)) return;
  hit.sub(game.held.mesh.position).setY(0);
  if (hit.lengthSq() < 0.16) return;
  pointerAim = true;
  pendingAim.copy(hit).normalize();
}
canvas.addEventListener('pointermove',point);
canvas.addEventListener('pointerdown',e => {
  if (e.pointerType !== 'mouse' || e.button !== 0 || title.visible || title.glide || game.held || watching) return;
  canvas.setPointerCapture(e.pointerId);
  mouseGrab = true;
  pointerAim = false;
  game.grab();
  point(e);
  if (pointerAim && game.held) game.aim(pendingAim);
});
canvas.addEventListener('pointerup',e => {
  if (mouseGrab && canvas.hasPointerCapture(e.pointerId)) {
    mouseGrab = false;
    game.release();
  }
});
canvas.addEventListener('lostpointercapture',() => {
  if (mouseGrab) game.release();
  mouseGrab = false;
});
function restart() {
  if (watching && !quiet) return;
  restartAudio();
  mouseGrab = false;
  game.reset();
  scores.reset();
  watch?.script.reset();
  if (watch) game.started = true;
  keys.clear();
  touch.setScalar(0);
  shake = toast.left = 0;
  $('finish').hidden = true;
  $('again').blur();
}
$('again').onclick = restart;
addEventListener('keydown',e => {
  if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || title.visible || watching) return;
  if (e.target.closest?.('input, textarea')) return;
  keys.add(e.code);
  if (e.code === 'Escape') game.letGo();
  if (e.code === 'Space') { e.preventDefault(); pointerAim = false; game.grab(); }
  if (/^(Key[WASD]|Arrow)/.test(e.code)) pointerAim = false;
  if (e.code === 'KeyR') restart();
});
addEventListener('keyup',e => {
  keys.delete(e.code);
  if (e.code === 'Space' && !mouseGrab) game.release();
});
addEventListener('blur',() => {
  mouseGrab = false;
  keys.clear();
  touch.setScalar(0);
  game.letGo();
});
for (const id of ['stick','flip']) {
  const el = $(id);
  function drag(e) {
    const rect = el.getBoundingClientRect();
    touch.set(e.clientX-rect.left-rect.width/2,0,e.clientY-rect.top-rect.height/2);
    if (touch.length()<8) touch.setScalar(0);
    else touch.normalize();
  }
  el.onpointerdown = e => {
    e.preventDefault();
    if (watching) return;
    el.setPointerCapture(e.pointerId);
    if (id === 'stick') drag(e);
    if (id === 'flip') game.grab();
  };
  el.onpointermove = e => { if (id === 'stick' && el.hasPointerCapture(e.pointerId)) drag(e); };
  el.onlostpointercapture = () => {
    if (id === 'stick') touch.setScalar(0);
    if (id === 'flip') game.release();
  };
}

// a controller (kit/gamepad.js): the left stick or the D-pad walks and aims, A grabs and flips, B lets go, Y again,
// View the sound, Menu the card
let padGrab = false;
const padMenu = new PadMenu(pad, { sounds,
  controls: [['move dpad', 'walk, and aim a held table'], ['a', 'grab, hold to charge, let go to flip'],
    ['b', 'let go without flipping'], ['y', 'start again'], ['view', 'sound on or off'], ['menu', 'this card']],
  help: [['move', 'walk'], ['a', 'flip'], ['b', 'let go'], ['y', 'again'], ['menu', 'more']] });
const key = (a,b) => Number(keys.has(a) || keys.has(b));
function input(dt) {
  pad.poll();
  move.setScalar(0);
  if (padMenu.update(dt)) return;
  if (pad.fresh.has(BUTTON.view)) $('sound').click();
  if (watching) return;                           // a watched round's moves are the recording's
  if (title.visible) {
    if (pad.used) title.start('move');
    return;
  }
  if (pad.fresh.has(BUTTON.y)) restart();
  if (pad.fresh.has(BUTTON.b) && game.held) game.letGo();
  if (pad.fresh.has(BUTTON.a)) game.grab();
  if (padGrab && !pad.down(BUTTON.a)) game.release();
  padGrab = pad.down(BUTTON.a);
  move.set(key('KeyD','ArrowRight')-key('KeyA','ArrowLeft')+pad.dpad.x,0,
    key('KeyS','ArrowDown')-key('KeyW','ArrowUp')-pad.dpad.y).add(touch);
  if (pad.stick.push) move.set(pad.stick.x,0,-pad.stick.y);
  // Commit mouse changes only on a frame that shows them. Release uses that frame's arrow.
  if (pointerAim && game.held) game.aim(pendingAim);
  if ((mouseGrab || pointerAim) && game.held) move.setScalar(0);
  if (!game.held) pointerAim = false;
  if (bot) autopilot(game,move);
}

// The gloves stay on the rim while the shoulders dip. Bend the elbows out,
// stretching the rubber arms only as far as the two contact points require.
function holdEdge(arm,contact) {
  const { upper,fore,hand,side } = arm;
  const root = mnot.root;
  const wrist = root.worldToLocal(game.held.mesh.localToWorld(contact.clone()));
  wrist.z -= 0.1;
  wrist.y += 0.035;
  const shoulder = pose.local(upper,new THREE.Vector3());
  const elbow = shoulder.clone().lerp(wrist,0.5);
  const bend = Math.sqrt(Math.max(0.0025,0.235**2-shoulder.distanceToSquared(wrist)/4));
  elbow.x += side*bend*0.68;
  elbow.y -= bend*0.74;
  pose.aim(upper,fore,elbow.clone().sub(shoulder).normalize(),1);
  upper.quaternion.normalize();
  fore.position.copy(upper.worldToLocal(root.localToWorld(elbow.clone())));
  pose.aim(fore,hand,wrist.clone().sub(elbow).normalize(),1);
  fore.quaternion.normalize();
  hand.position.copy(fore.worldToLocal(root.localToWorld(wrist)));
}

function frame(dt,onTitle) {
  const g = game, r = mnot.root, target = g.held ?? g.target();
  const age = followThrough-g.kick;
  const swing = THREE.MathUtils.smoothstep(age,0,0.12);
  const recover = THREE.MathUtils.smoothstep(age,0.12,followThrough);
  const facing = g.grip?.facing ?? g.dir;
  const yaw = onTitle || g.done ? 0 : Math.atan2(facing.x,facing.z);
  const diff = yaw-r.rotation.y;
  const delta = Math.atan2(Math.sin(diff),Math.cos(diff));
  // Start each transition from the pose on screen, even for a tap or a quick re-grab.
  if (g.grip !== lastGrip || (g.kick && !wasThrowing)) {
    glovesOnRim = false;
    startYaw = r.rotation.y;
    turn = delta;
    startHeight = r.scale.y;
    for (const {bone,startPosition,startRotation} of bones) {
      startPosition.copy(bone.position);
      startRotation.copy(bone.quaternion);
    }
    relaxTime = g.grip || g.kick ? 1 : 0;
  }
  lastGrip = g.grip;
  wasThrowing = g.kick > 0;
  relaxTime += dt;
  const turnTime = 0.12+0.13*Math.abs(turn)/Math.PI;
  const reach = THREE.MathUtils.smoothstep(g.charge,0,turnTime+0.06);
  if (g.held && !glovesOnRim && reach === 1) {
    glovesOnRim = true;
    cue('grip',g,g.pos,g.held.mass);
  }
  const relax = THREE.MathUtils.smoothstep(relaxTime,0,0.18);
  r.position.copy(g.pos);
  let height = THREE.MathUtils.lerp(startHeight,1.22,relax);
  if (g.held) height = THREE.MathUtils.lerp(startHeight,1.22-0.24*g.power*Math.sqrt(g.held.mass/8),reach);
  if (g.kick) height = THREE.MathUtils.lerp(THREE.MathUtils.lerp(startHeight,1.42,swing),1.22,recover);
  r.scale.set(1.22,height,1.22);
  if (g.done) {
    // The rig's Dance clip has twelve beats. Blend in through its last pose before beat one.
    const anim = mnot.animator;
    anim.play('Dance',0.16);
    anim.setTimeScale('Dance',0);
    anim.action.time = ((danceBeat(dt)+12)%12)*anim.duration/12;
  } else if (!onTitle) mnot.animator.play(g.running ? 'Run' : 'Idle',0.11);
  // Solve the wrist targets facing the edge so the arms never reach behind the can.
  if (g.held) r.rotation.y = yaw;
  else r.rotation.y += delta*(1-Math.exp(-22*dt));
  // Restore the clip before the mixer runs, even if an idle track hasn't changed.
  for (const {bone,position,rotation} of bones) {
    bone.position.copy(position);
    bone.quaternion.copy(rotation);
  }
  mnot.animator.update(dt);
  for (const {bone,position,rotation} of bones) {
    position.copy(bone.position);
    rotation.copy(bone.quaternion);
  }
  if (g.held) {
    arms.forEach((arm,i) => holdEdge(arm,g.grip.hands[i]));
    r.rotation.y = startYaw+turn*THREE.MathUtils.smoothstep(g.charge,0,turnTime);
  }
  if (g.kick) {
    for (const a of arms) {
      pose.aim(a.upper,a.fore,new THREE.Vector3(a.side*0.42,1.55,1).normalize(),1);
      pose.aim(a.fore,a.hand,new THREE.Vector3(-a.side*0.18,2,1).normalize(),1);
    }
  }
  const blend = g.held ? reach : g.kick ? swing : relax;
  if (blend < 1 || g.kick) {
    for (const {bone,startPosition,startRotation,rotation} of bones) {
      bone.position.lerp(startPosition,1-blend);
      // Body squash can leave the world-space aim slightly off unit length.
      bone.quaternion.normalize().slerp(startRotation,1-blend);
      if (g.kick) bone.quaternion.slerp(rotation,recover);
    }
  }
  const onSteps = g.pos.y>0 && g.pos.y<stairs.rise;
  ring.rotation.x = -Math.PI/2+(onSteps ? Math.atan2(stairs.rise,stairs.run) : 0);
  ring.position.copy(g.pos).setY(g.pos.y+0.032+(onSteps ? stairs.rise/stairs.steps : 0));
  ring.visible = !onTitle && !g.done;
  const preview = g.held && !bot ? g.physics.preview(g.held,g.dir,g.speed) : null;
  marker.visible = !!preview?.hit;
  if (marker.visible) {
    const t = preview.hit;
    marker.position.set(t.x,t.floor+0.055,t.z);
    marker.scale.setScalar((t.round ? t.width : Math.hypot(t.width,t.depth))/2.35);
  }
  breeze(time);
  roofBreeze(time);
  openGate(g.gate);
  dots.forEach((dot,i) => {
    const p = preview?.points[i];
    dot.visible = !!p;
    if (p) dot.position.copy(p).setY(g.held.floor+0.9);
  });
  const headingUp = g.unlocked && !g.done && g.pos.z>roofZ+edge;
  arrow.visible = ring.visible && (!!target || headingUp);
  if (headingUp) {
    const dir = new THREE.Vector3(-g.pos.x,0,Math.min(0,-edge-g.pos.z));
    if (Math.abs(g.pos.x)<stairs.half-.4) dir.set(0,0,-1);
    dir.normalize();
    arrow.position.copy(g.pos).addScaledVector(dir,.72);
    arrow.position.y += 1.1+.08*Math.sin(time*6);
    arrow.rotation.y = Math.atan2(dir.x,dir.z);
    arrow.scale.z = 1;
  } else if (arrow.visible) {
    const dir = g.held ? g.dir : g.approach(target);
    arrow.position.copy(target.mesh.position).setY(target.floor+0.9);
    arrow.rotation.y = Math.atan2(dir.x,dir.z);
    arrow.scale.z = g.held ? 0.66 : 1;
  }
  for (const a of world.animated) a.update(dt);
  const distance = camera.aspect<0.8 ? 1.3 : 1.08;
  follow.look.copy(g.pos).setY(g.pos.y+0.55);
  follow.look.z += g.done ? 2 : -0.65;
  shake *= Math.exp(-10*dt);
  camera.position.copy(follow.look).add(new THREE.Vector3(shake*Math.sin(time*127),9*distance,8*distance));
  camera.lookAt(follow.look);
  title.place(dt);
  shadowCenter.z = THREE.MathUtils.clamp(g.pos.z,roofZ,0);
  stage.aimSun(shadowCenter);
  scenery.update(camera,time);
  toast.update(dt);
  const upper = g.upstairs && !headingUp;
  $('deck').textContent = upper ? '2/2 · Rooftop' : '1/2 · Terrace';
  $('count').textContent = headingUp ? 'Go upstairs' : ((upper ? g.tables.length : g.lower.length)-g.count)+' left';
  $('combo').textContent = g.combo>1 ? 'Combo ×'+g.combo : '';
  $('timer').textContent = g.done ? $('finish').querySelector('.time').textContent : clock(elapsed());
  pin(here,g.pos.x,Math.max(-edge,g.pos.z-(upper ? roofZ : 0)));
  $('radar').classList.toggle('open',headingUp);
  cells.forEach((cell,i) => {
    cell.hidden = !!g.tables[i].floor !== upper;
    cell.classList.toggle('down',!!g.tables[i].flight?.tipped);
    cell.classList.toggle('aim',g.tables[i]===preview?.hit);
  });
  $('meter').hidden = !g.held;
  $('needle').style.left = g.gauge*100+'%';
  $('power').textContent = g.perfect ? 'Release!' : 'Release on gold';
}

// ------------------------------------------------------------------ watching a round, racing one

// Watching (?replay=ID): the controls (peak/replays/controller.js) move the round's clock, and the round plays on the
// recording (playback.js, Script): Mnot where it was, the tables flipped and knocked on as they were, flying on the
// page's physics; a jump back or far ahead plays the round through from the start without a sound. Past the end it
// plays on: the dance, the tables settling. Racing (?ghost=ID): a see-through Mnot on the recording at the player's
// clock.
const JUMP = 1.5;                                 // s: a move further on than this is a jump in time (controller.js)
let replays = null, watch = null, ghost = null;
if (replayRoute) {
  replays = new ReplayController({ mode: replayRoute.mode, id: replayRoute.id, scene, title,
    api: apiBase(location, 'flip', level), fingerprint: routeFingerprint(game),
    validate: (replay, fingerprint) => validateReplay(replay, fingerprint, game.tables.length),
    createActor: async ({ replay, ghost: race }) => race ? raceOn(replay) : watcher(replay),
    snap: () => {}, done: () => game.done, isRunActive: () => scores.recorder.recording,
    words: { ready: 'Start flipping when you’re ready.', finished: clock => `Meeting adjourned · ${clock}`,
      leave: 'Leave this round? Your current round will be lost.' } });
  if (racing) {
    // the clean title start, but no race before its ghost has loaded and been checked
    const startTitle = title.start.bind(title);
    title.start = (how = 'key') => {
      if (!replays.ready) { replays.status.textContent = 'Wait for the ghost to load before starting.'; return; }
      startTitle(how);
    };
  }
}
async function raceOn(replay) {
  ghost = await Ghost.create({ replay, scene });
  return ghost;
}

// The page's own round on a recorded one: the controls' actor.
function watcher(replay) {
  const recording = new Recording(replay);
  game.script = new Script(recording, game);
  watch = { recording, script: game.script, duration: recording.end, phase: 0, root: mnot.root, t: -1,
    dispose() {},
    seek(t) {
      t = THREE.MathUtils.clamp(Number(t) || 0, 0, recording.end);
      if (t === watch.t) return;
      if (watch.t < 0 || t < watch.t || t - watch.t > JUMP) rewind(t);
      else game.step(t-watch.t,move);
      watch.t = t;
    } };
  rewind(0);
  return watch;
}

// After a jump in the watched round: the round as it was at t, played through from the start without a sound.
function rewind(t) {
  quiet = true;
  try {
    restart();
    game.step(t,move);
  } finally {
    quiet = false;
  }
  toast.left = 0;
  toast.update(0);
  if (!game.done) $('finish').hidden = true;
}

// ------------------------------------------------------------------ the loop

function step(dt) {
  time += dt;
  input(dt);
  const onTitle = title.update(dt);
  let vdt = dt;
  if (watching) {
    // the controls move the round (watch.seek()); paused, all of it stands still; past the end it plays on
    const from = replays.time;
    replays.update(dt,{ gameTime:game.time });
    const replaying = !!watch && (replays.playing || replays.time < replays.duration);
    vdt = replaying ? Math.max(0,replays.time-from) : dt;
    if (!replaying && watch) game.step(dt,move);
    if (vdt > 0) footsteps(game);
  } else if (!onTitle) {
    game.step(dt,move);
    footsteps(game);
    scores.update();
  }
  if (racing) {
    replays.update(dt,{ gameTime:game.time, titleVisible:title.visible });
    ghost?.update(dt);
  }
  frame(vdt,onTitle);
}
if (!manual && !watching) {
  for (const t of game.tables) if (t.z>game.pos.z) t.mesh.visible = false;
  title.show();
}
if (!replayRoute && !manual && params.has('hall')) scores.board?.openHall();   // back from a replay (controller.js)
frame(0,title.visible);
warmUp(scene,render);
render();
startLoop({ manual, post, step, render });
replays?.load();

// for debugging and tests
expose('flip',{ THREE, renderer, scene, camera, post, stage, game, mnot, bits, title, pad, padMenu, level, scores,
  get replays() { return replays; }, get watch() { return watch; }, get ghost() { return ghost; }, restart,
  autopilot(on=true) { bot = on; if (on && title.visible) title.start(); } },{ step,render });
if (perf) import('./perf.js').then(m => m.probe(window.flip));
