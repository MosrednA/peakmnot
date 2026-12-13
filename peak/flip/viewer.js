// Table Flip's tab in the viewer (index.html#flip, peak/viewer/tabs.js): Mnot beside one of the conference's tables,
// in the studio, to try the game's moves one at a time: the grab (Mnot turns to the near edge, the gloves land on the
// rim), the charge (squashing down as the far edge takes the weight), the flip with its follow-through and the table
// tumbling away with everything on it, a tap, a perfect, the aim, the title's wave and the finish: the last table
// flipped on gold, and the dance on the 128 BPM music clock once it's over. The table, the grip, the charge and the
// throw are the game's own (hall.js and round.js, with its physics); Mnot's pose is main.js's, with its numbers; the
// sounds and the tune are the game's files, played through the viewer's Sound switch.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStage } from '../kit/stage.js';
import { warmUp } from '../kit/warmup.js';
import { Beat, confetti } from '../kit/party.js';
import { toon } from '../look/look.js';
import { bursts } from '../look/bursts.js';
import { loadMnot } from '../mnot/mnot.js';
import { Pose } from '../mnot/pose.js';
import { hall } from './hall.js';
import { Round, followThrough } from './round.js';

// The tables to pick, lightest to heaviest, each the first of its kind laid with the main settings in hall.js
const KINDS = [['cafe', 'Café'], ['desk', 'Laptop'], ['lan', 'LAN'], ['studio', 'Studio'], ['buffet', 'Buffet']];
// where Mnot stands (on the deck's long axis, so a flip has the length of the game's 24 m deck ahead of it), and
// how far from the near edge (the game's run keeps 0.33 m between them)
const SPOT = new THREE.Vector3(0, 0, 8);
const GAP = 0.36;
const AIM = THREE.MathUtils.degToRad(40);         // the game's widest aim, either side
const TAP = 0.1;                                   // a tap: s of charge before the release
const ACTS = { Wave: 2.4 };                        // the title's act, s
// as sound.js's: the levels, the rendered loop's lead before its first downbeat, and the dance's tempo
const LEVELS = { grip: 0.37, flip: 0.52, perfect: 0.38, gold: 0.17, thud: 0.58, clutter: 0.21, miss: 0.25,
  terrace: 0.37, finish: 0.61 };
const DOWNBEAT = 0.04;
const BPM = 128;
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

// The game's sound files through the viewer's sounds (its context, master and Sound switch): the effects as
// sound.js plays them, and the terrace loop with the finish answer for the dance only.
class FlipSound {
  constructor(sounds) {
    this.sounds = sounds;
    this.buffers = new Map();
    this.voices = new Set();
    this.loop = null;
    this.wantLoop = false;
    this.loading = false;
    this.last = { thud: -1, clutter: -1 };
    sounds.onStateChange(() => this.sync());
  }

  get audible() {
    const s = this.sounds;
    return s.enabled && !s.paused && s.context?.state === 'running';
  }

  // the playing loop's clock: s since its first downbeat
  get clock() {
    return this.loop && this.audible ? this.sounds.context.currentTime - this.loop.start - DOWNBEAT : null;
  }

  sync() {
    if (!this.audible) { this.stop(); return; }
    if (!this.loading) {
      this.loading = true;
      for (const id of Object.keys(LEVELS)) void this.load(id);
    }
    if (this.wantLoop && !this.loop) this.loop = this.play('terrace', { loop: true });
  }

  async load(id) {
    try {
      // The extension in each pattern keeps the WAV masters out of the build.
      const url = id === 'terrace' || id === 'finish' ? new URL(`../../audio/flip/${id}.mp3`, import.meta.url)
        : new URL(`../../audio/flip/${id}.m4a`, import.meta.url);
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      this.buffers.set(id, await this.sounds.context.decodeAudioData(await response.arrayBuffer()));
      if (id === 'terrace') this.sync();
    } catch (error) {
      console.warn('Cannot load Table Flip audio', id, error);
    }
  }

  play(id, { rate = 1, volume = 1, after = 0, loop = false } = {}) {
    if (!this.audible || !this.buffers.has(id)) return null;
    const context = this.sounds.context, source = context.createBufferSource(), gain = context.createGain();
    source.buffer = this.buffers.get(id);
    source.loop = loop;
    source.playbackRate.value = rate;
    gain.gain.value = LEVELS[id] * volume;
    source.connect(gain).connect(this.sounds.master);
    const voice = { source, gain, start: context.currentTime + after };
    this.voices.add(voice);
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      gain.disconnect();
      if (this.loop === voice) this.loop = null;
    };
    source.start(voice.start);
    return voice;
  }

  // as sound.js's cue(): a table's weight sets the pitch, a hard throw is louder, thuds and clutter don't pile up
  cue(event, mass = 8, power = 1) {
    if (!this.audible) return;
    const now = this.sounds.context.currentTime, rate = (8 / mass) ** 0.4;
    if (event === 'thud' || event === 'clutter') {
      if (now - this.last[event] < (event === 'thud' ? 0.05 : 0.14)) return;
      this.last[event] = now;
      this.play(event, { rate, volume: event === 'thud' ? (mass / 8) ** 0.2 : 1 });
    } else if (event === 'flip' || event === 'perfect') {
      this.play('flip', { rate, volume: 0.68 + 0.32 * power });
      if (event === 'perfect') this.play('perfect');
    } else this.play(event, { rate: event === 'grip' ? rate : 1 });
  }

  // the dance: the loop from its top, and the finish answer on the beat the dance starts on, over the loop ducked
  startDance(beat) {
    this.wantLoop = true;
    this.sync();
    beat.start(this.clock, 0);
    const sting = this.play('finish', { after: beat.lead * beat.seconds });
    if (this.loop && sting) {
      const level = this.loop.gain.gain;
      level.setTargetAtTime(LEVELS.terrace * 0.14, sting.start, 0.04);
      level.setTargetAtTime(LEVELS.terrace, sting.start + sting.source.buffer.duration - 0.9, 0.2);
    }
  }

  stopDance() {
    this.wantLoop = false;
    this.stop();
  }

  stop() {
    const context = this.sounds.context;
    for (const { source, gain } of this.voices) {
      if (!context) break;
      gain.gain.cancelScheduledValues(context.currentTime);
      gain.gain.setTargetAtTime(0, context.currentTime, 0.018);
      try { source.stop(context.currentTime + 0.1); } catch { /* not started yet */ }
    }
    this.loop = null;
  }
}

// The tab: its own canvas and buttons in a section of the page. sounds: the viewer's, for its Sound switch.
export async function createTab({ sounds }) {
  const section = document.createElement('section');
  section.hidden = true;
  section.innerHTML = `
    <div class="info"><b>Table Flip</b> · Mnot and one of the conference's tables, with the game's moves<br>Space:
      hold to grab and charge, let go to flip (on gold it's a perfect) · A / W / D to aim · Esc lets go ·
      R puts the table back · 1–5 picks a table · E to wave · P for the finish (the last flip, then the dance) ·
      M to mute · drag to orbit<br>
      <span data-readout></span></div>
    <div class="ui">
      <div class="group" role="group" aria-label="Table">${KINDS.map(([kind, label]) =>
        `<button data-kind="${kind}">${label}</button>`).join('')}</div>
      <div class="group" role="group" aria-label="Flip"><button data-do="grab">Grab</button><button
        data-do="flip">Flip</button><button data-do="tap">Tap flip</button><button
        data-do="perfect">Perfect flip</button><button data-do="letGo">Let go</button></div>
      <div class="group" role="group" aria-label="Aim"><button data-aim="1">Aim left</button><button
        data-aim="0">Straight</button><button data-aim="-1">Aim right</button></div>
      <div class="group"><button data-do="reset">Table back</button></div>
      <div class="group" role="group" aria-label="Acts"><button data-act="Wave">Wave</button><button
        data-do="dance">Dance</button></div>
      <div class="group"><button data-do="sound">Sound on</button></div>
    </div>`;
  document.body.appendChild(section);
  const readout = section.querySelector('[data-readout]');

  const stage = createStage({ fov: 40, shadow: { half: 7, near: 0.5, far: 40, bias: -0.0005, back: 12 } });
  const { renderer, scene, camera, post, render } = stage;
  section.prepend(renderer.domElement);
  // the studio: the Mnot tab's dark floor and grid, in the game's light
  scene.background = new THREE.Color('#20242b');
  scene.fog = new THREE.Fog('#20242b', 12, 34);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2),
    toon('#2b3139', { outline: false }));
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(80, 80, '#3b434d', '#343b44');
  grid.position.y = 0.002;
  grid.material.userData.outlineParameters = { visible: false };
  scene.add(floor, grid);
  const world = { group: new THREE.Group(), animated: [], ground: () => ({ top: 0 }) };
  scene.add(world.group);
  const bits = bursts(world);

  const mnot = await loadMnot();
  scene.add(mnot.root);
  const sound = new FlipSound(sounds);

  // One table of each kind, built by the game's hall() and moved to stand in front of Mnot, square to it.
  const laid = hall(new THREE.Group());
  const tables = new Map(KINDS.map(([kind]) => {
    const t = laid.find((t, i) => t.kind === kind && i % 2 === 0);
    const half = t.round ? t.width / 2 : t.depth / 2;
    Object.assign(t, { x: SPOT.x, z: SPOT.z - GAP - half, yaw: 0, cos: 1, sin: 0 });
    return [kind, t];
  }));
  let table = null, game = null;

  camera.position.set(6.6, 2.6, 7.9);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.8, 6.3);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 1.5;
  controls.maxDistance = 18;

  // ------------------------------------------------------------------ Mnot's pose, as main.js's frame()

  const pose = new Pose(mnot);
  const arms = pose.arms.map(a => ({ ...a, hand: mnot.model.getObjectByName(a.side > 0 ? 'hand_L' : 'hand_R') }));
  const bones = arms.flatMap(a => [a.upper, a.fore, a.hand]).map(bone =>
    ({ bone, position: bone.position.clone(), rotation: bone.quaternion.clone(),
      startPosition: bone.position.clone(), startRotation: bone.quaternion.clone() }));
  let startHeight = 1.22, startYaw = 0, turn = 0, lastGrip = null, wasThrowing = false, relaxTime = 1;
  let glovesOnRim = false;

  // The gloves stay on the rim while the shoulders dip, the elbows bending out as main.js's holdEdge().
  function holdEdge(arm, contact) {
    const { upper, fore, hand, side } = arm;
    const root = mnot.root;
    const wrist = root.worldToLocal(game.held.mesh.localToWorld(contact.clone()));
    wrist.z -= 0.1;
    wrist.y += 0.035;
    const shoulder = pose.local(upper, new THREE.Vector3());
    const elbow = shoulder.clone().lerp(wrist, 0.5);
    const bend = Math.sqrt(Math.max(0.0025, 0.235 ** 2 - shoulder.distanceToSquared(wrist) / 4));
    elbow.x += side * bend * 0.68;
    elbow.y -= bend * 0.74;
    pose.aim(upper, fore, elbow.clone().sub(shoulder).normalize(), 1);
    upper.quaternion.normalize();
    fore.position.copy(upper.worldToLocal(root.localToWorld(elbow.clone())));
    pose.aim(fore, hand, wrist.clone().sub(elbow).normalize(), 1);
    fore.quaternion.normalize();
    hand.position.copy(fore.worldToLocal(root.localToWorld(wrist)));
  }

  // The grab (turning to the edge, the gloves reaching for the rim), the charge (squashing down by the power and
  // the table's weight), the throw (stretching up tall, the arms flung up and out, then back) and the dance.
  function frame(dt) {
    const g = game, r = mnot.root;
    const age = followThrough - g.kick;
    const swing = THREE.MathUtils.smoothstep(age, 0, 0.12);
    const recover = THREE.MathUtils.smoothstep(age, 0.12, followThrough);
    const facing = g.grip?.facing ?? g.dir;
    // dancing or waving, Mnot turns to the camera, as the game's finish and title turn it to theirs
    const yaw = dancing || act ? Math.atan2(camera.position.x - r.position.x, camera.position.z - r.position.z)
      : Math.atan2(facing.x, facing.z);
    const diff = yaw - r.rotation.y;
    const delta = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (g.grip !== lastGrip || (g.kick && !wasThrowing)) {
      glovesOnRim = false;
      startYaw = r.rotation.y;
      turn = delta;
      startHeight = r.scale.y;
      for (const { bone, startPosition, startRotation } of bones) {
        startPosition.copy(bone.position);
        startRotation.copy(bone.quaternion);
      }
      relaxTime = g.grip || g.kick ? 1 : 0;
    }
    lastGrip = g.grip;
    wasThrowing = g.kick > 0;
    relaxTime += dt;
    const turnTime = 0.12 + 0.13 * Math.abs(turn) / Math.PI;
    const reach = THREE.MathUtils.smoothstep(g.charge, 0, turnTime + 0.06);
    if (g.held && !glovesOnRim && reach === 1) {
      glovesOnRim = true;
      sound.cue('grip', g.held.mass);
    }
    const relax = THREE.MathUtils.smoothstep(relaxTime, 0, 0.18);
    r.position.copy(g.pos);
    let height = THREE.MathUtils.lerp(startHeight, 1.22, relax);
    if (g.held) height = THREE.MathUtils.lerp(startHeight, 1.22 - 0.24 * g.power * Math.sqrt(g.held.mass / 8), reach);
    if (g.kick) height = THREE.MathUtils.lerp(THREE.MathUtils.lerp(startHeight, 1.42, swing), 1.22, recover);
    r.scale.set(1.22, height, 1.22);
    const anim = mnot.animator;
    if (dancing) {
      // the rig's Dance clip has twelve beats, held to the music's
      anim.play('Dance', 0.16);
      anim.setTimeScale('Dance', 0);
      anim.action.time = ((danceBeat(dt) + 12) % 12) * anim.duration / 12;
    } else anim.play(act ?? 'Idle', act ? 0.2 : 0.11);
    if (g.held) r.rotation.y = yaw;
    else r.rotation.y += delta * (1 - Math.exp(-22 * dt));
    for (const { bone, position, rotation } of bones) {
      bone.position.copy(position);
      bone.quaternion.copy(rotation);
    }
    anim.update(dt);
    for (const { bone, position, rotation } of bones) {
      position.copy(bone.position);
      rotation.copy(bone.quaternion);
    }
    if (g.held) {
      arms.forEach((arm, i) => holdEdge(arm, g.grip.hands[i]));
      r.rotation.y = startYaw + turn * THREE.MathUtils.smoothstep(g.charge, 0, turnTime);
    }
    if (g.kick) {
      for (const a of arms) {
        pose.aim(a.upper, a.fore, _a.set(a.side * 0.42, 1.55, 1).normalize(), 1);
        pose.aim(a.fore, a.hand, _a.set(-a.side * 0.18, 2, 1).normalize(), 1);
      }
    }
    const blend = g.held ? reach : g.kick ? swing : relax;
    if (blend < 1 || g.kick) {
      for (const { bone, startPosition, startRotation, rotation } of bones) {
        bone.position.lerp(startPosition, 1 - blend);
        bone.quaternion.normalize().slerp(startRotation, 1 - blend);
        if (g.kick) bone.quaternion.slerp(rotation, recover);
      }
    }
  }

  // the dance's beat on the loop's clock, as sound.js's danceBeat(), keeping its own time while silent
  const beat = new Beat(60 / BPM);
  let lastClock = null;
  function danceBeat(dt) {
    const clock = sound.clock;
    if (clock !== null && lastClock !== null && clock >= lastClock) dt = clock - lastClock;
    lastClock = clock;
    return beat.update(dt, clock);
  }

  // ------------------------------------------------------------------ the game's round, with one table

  // what the round and its physics report, as main.js's effect(). With one table, every flip finishes the round:
  // that's the dance's cue only when the Dance button asked for it.
  function effect(event, at, mass = 8) {
    if (event === 'finish') { if (finale) dance(); return; }
    if (event === 'chain') return;
    sound.cue(event, mass, game?.power ?? 1);
    if (event === 'flip' || event === 'perfect') confetti(bits, at, { count: 16, up: 0.1 });
  }

  // the table of `kind` back on its legs in front of Mnot, standing square to it
  function pick(kind) {
    if (table) scene.remove(table.mesh);
    for (const p of table?.props ?? []) p.removeFromParent();
    table = tables.get(kind);
    scene.add(table.mesh);
    game = new Round([table], effect);
    place();
  }
  function place() {
    game.reset();
    game.pos.copy(SPOT);
    game.dir.set(0, 0, -1);
    auto = null;
  }

  let dancing = false, finale = false, act = null, actLeft = 0, aim = 0, auto = null, shown = false, idle = true;
  const DO = {
    // grab the near edge and charge (a table already flipped comes back first)
    grab: () => {
      stopDance();
      act = null;
      if (game.held) return;
      if (table.flight || game.done) place();
      game.grab();
    },
    flip: () => { auto = null; game.release(); },
    tap: () => { DO.grab(); auto = 'tap'; },
    perfect: () => { DO.grab(); auto = 'perfect'; },
    letGo: () => { auto = null; game.letGo(); },
    reset: () => { stopDance(); place(); },
    // the finish: the table flipped on gold, as the last one in the game, and the dance once it's over
    dance: () => {
      if (dancing || finale) return stopDance();
      act = null;
      if (table.flight || game.done) return dance();
      DO.perfect();
      finale = true;
    },
    sound: () => { sounds.setEnabled(!sounds.enabled); },
  };
  function dance() {
    finale = false;
    auto = null;
    game.letGo();
    dancing = true;
    lastClock = null;
    sound.startDance(beat);
    confetti(bits, game.pos);
    refresh();
  }
  function stopDance() {
    finale = false;
    if (!dancing) return;
    dancing = false;
    sound.stopDance();
  }
  function wave() {
    stopDance();
    auto = null;
    game.letGo();
    act = 'Wave';
    actLeft = ACTS.Wave;
    mnot.animator.play('Wave', 0.2, { restart: true });
  }
  function setAim(side) {
    aim = side;
  }

  section.querySelectorAll('button').forEach(b => {
    const run = b.dataset.kind ? () => { stopDance(); pick(b.dataset.kind); }
      : b.dataset.aim ? () => setAim(Number(b.dataset.aim))
        : b.dataset.act ? wave : DO[b.dataset.do];
    // let go of the focus, so Space grabs instead of pressing the button again
    b.onclick = () => { run(); refresh(); b.blur(); };
  });
  const button = name => section.querySelector(`[data-do="${name}"]`);
  function refresh() {
    for (const b of section.querySelectorAll('[data-kind]')) {
      b.classList.toggle('on', tables.get(b.dataset.kind) === table);
    }
    for (const b of section.querySelectorAll('[data-aim]')) b.classList.toggle('on', Number(b.dataset.aim) === aim);
    button('grab').classList.toggle('on', !!game.held && !auto);
    button('tap').classList.toggle('on', auto === 'tap');
    button('perfect').classList.toggle('on', auto === 'perfect');
    button('dance').classList.toggle('on', dancing || finale);
    section.querySelector('[data-act="Wave"]').classList.toggle('on', act === 'Wave');
    button('sound').textContent = sounds.enabled ? 'Sound on' : 'Sound off';
    button('sound').setAttribute('aria-pressed', String(sounds.enabled));
  }
  sounds.onStateChange(refresh);

  // what's happening, for the line under the keys
  function report() {
    const t = table, name = KINDS.find(([kind]) => kind === t.kind)[1];
    let state = 'standing';
    if (game.held) state = game.perfect ? 'charged: gold, let go now for a perfect'
      : `charging: ${Math.round(game.power * 100)}% power`;
    else if (t.flight) state = t.flight.tipped ? 'flipped' : 'flying';
    const text = `${name} table, ${t.mass} kg · ${state}`;
    if (readout.textContent !== text) readout.textContent = text;
  }

  const KEYS = { KeyA: () => setAim(1), KeyW: () => setAim(0), KeyD: () => setAim(-1), Escape: DO.letGo, KeyR: DO.reset,
    KeyE: wave, KeyP: DO.dance, KeyM: DO.sound,
    ...Object.fromEntries(KINDS.map(([kind], i) => [`Digit${i + 1}`, () => { stopDance(); pick(kind); }])) };
  const ignored = e => !shown || !(e.code in KEYS || e.code === 'Space') || e.ctrlKey || e.metaKey || e.altKey
    || e.target.closest?.('input, textarea, select, button, [contenteditable="true"]');
  addEventListener('keydown', e => {
    if (ignored(e)) return;
    e.preventDefault();
    if (e.isTrusted) void sounds.unlock();
    if (e.repeat) return;
    if (e.code === 'Space') DO.grab();
    else KEYS[e.code]();
    refresh();
  });
  addEventListener('keyup', e => {
    if (e.code !== 'Space' || ignored(e)) return;
    DO.flip();
    refresh();
  });

  // ------------------------------------------------------------------ the frame

  const still = new THREE.Vector3();
  function step(dt) {
    if (!(dt > 0)) return;
    if (act && (actLeft -= dt) <= 0) { act = null; refresh(); }
    // the aim, as the game's movement keys turn it while holding: up to 40 degrees off straight ahead
    if (game.held) game.aim(_b.copy(game.grip.facing).applyAxisAngle(UP, aim * AIM));
    game.step(dt, still);
    if (game.held && (auto === 'tap' && game.charge >= TAP || auto === 'perfect' && game.perfect)) {
      auto = null;
      game.release();
      refresh();
    }
    frame(dt);
    report();
    for (const a of world.animated) a.update(dt);
    controls.update();
    stage.aimSun(_a.copy(SPOT).setZ(SPOT.z - 3));
  }

  const timer = new THREE.Timer();
  timer.connect(document);
  function loop(timestamp) {
    if (!shown) { idle = true; return; }
    timer.update(timestamp);
    post.adapt(timer.getDelta());
    step(Math.min(timer.getDelta(), 0.05));
    render();
    requestAnimationFrame(loop);
  }

  pick('desk');
  mnot.root.rotation.y = Math.PI;
  mnot.animator.play('Idle', 0);
  step(1 / 60);
  warmUp(scene, render);
  refresh();
  const tab = {
    show() {
      section.hidden = false;
      shown = true;
      refresh();
      if (idle) { idle = false; timer.reset(); requestAnimationFrame(loop); }
    },
    hide() {
      section.hidden = true;
      shown = false;
      stopDance();
      auto = null;
      game.letGo();
      refresh();
    },
  };
  // for debugging and tests
  window.flipViewer = { THREE, renderer, scene, camera, mnot,
    get game() { return game; }, get table() { return table; },
    step, render, do: name => { DO[name](); refresh(); }, pick: kind => { pick(kind); refresh(); },
    aim: side => { setAim(side); refresh(); }, wave: () => { wave(); refresh(); } };
  return tab;
}
