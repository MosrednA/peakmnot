// Exact Change's tab in the viewer (index.html#change, peak/viewer/tabs.js): Mnot as a pinball, in the studio, to try
// what the game does with it one thing at a time: the fidgets on the spiral, running and rolling, squeezed onto the
// spring and shot into the air, a bumper's knock (dizzy, and the glasses off), a ride on each of the game's own rails
// with the pose it has for it, and the finish party with the other two of the multipack. The poses are the game's
// (can.js), as are the rails (table.js, neon.js), the party (party.js), the sparks, the sounds and the tune.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStage } from '../kit/stage.js';
import { warmUp } from '../kit/warmup.js';
import { toon } from '../look/look.js';
import { loadMnot } from '../mnot/mnot.js';
import { MAIN, RAILS, along } from './table.js';
import { V, neonBeat, neonTime, railMesh } from './neon.js';
import { buildFx } from './fx.js';
import { Can, MIDDLE } from './can.js';
import { Party } from './party.js';
import { BPM, LOUD, Music } from './music.js';
import { cue, sounds as own } from './sound.js';

const RIDES = RAILS.filter(r => ['coil', 'loop', 'scenic'].includes(r.id));
const [DISC] = MAIN.discs;
const GRAVITY = 22, SPEED = { run: 3, roll: 11, ride: 17 }, ROUND = { run: 2.4, roll: 4.5 };  // m/s², m/s, m
const SQUEEZE = 0.9;                               // s, from nothing to the whole spring
const COLORS = ['#ff4f8b', '#22e0b8', '#ffb52e'];
const _v = new THREE.Vector3();

export async function createTab({ sounds }) {
  const section = document.createElement('section');
  section.hidden = true;
  section.innerHTML = `
    <div class="info"><b>Exact Change</b> · Mnot as a pinball, with the game's poses<br>Space: hold to squeeze the spring,
      let go to launch · W to run · R to roll · B for a bumper · 1–3 rides a rail · P for the finish party · Esc stands
      still · M to mute · drag to orbit<br>
      <span data-readout></span></div>
    <div class="ui">
      <div class="group" role="group" aria-label="Moves"><button data-do="stand">Stand</button><button
        data-do="run">Run</button><button data-do="roll">Roll</button><button data-do="launch">Launch</button><button
        data-do="bump">Bumper</button></div>
      <div class="group" role="group" aria-label="Rails">${RIDES.map(r =>
        `<button data-do="${r.id}">${r.name}</button>`).join('')}</div>
      <div class="group"><button data-do="party">Sold out</button></div>
      <div class="group"><button data-do="sound">Sound on</button></div>
    </div>`;
  document.body.appendChild(section);
  const readout = section.querySelector('[data-readout]');

  const stage = createStage({ fov: 40, shadow: { half: 12, near: 0.5, far: 60, bias: -0.0005, back: 24 } });
  const { renderer, scene, camera, post, render } = stage;
  section.prepend(renderer.domElement);
  // the studio: the Mnot tab's dark floor and grid
  scene.background = new THREE.Color('#20242b');
  scene.fog = new THREE.Fog('#20242b', 26, 70);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), toon('#2b3139', { outline: false }));
  floor.receiveShadow = true;
  const grid = new THREE.GridHelper(200, 200, '#3b434d', '#343b44');
  grid.position.y = 0.002;
  grid.material.userData.outlineParameters = { visible: false };
  scene.add(floor, grid);

  // the table's space, as in the game: x across, y up the table, h its height (V turns them into the scene's)
  const place = new THREE.Group(), rails = new Map();
  scene.add(place);
  for (const rail of RIDES) {
    const mesh = railMesh(rail);
    rails.set(rail.id, mesh);
    place.add(mesh.group);
  }
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(DISC.r, DISC.r, 0.12, 48), toon('#ffc23d'));
  coin.position.copy(V(DISC.x, DISC.y, -0.04));
  coin.receiveShadow = true;
  place.add(coin);
  const fx = buildFx(place, camera, { light: post.light });
  const cans = (await Promise.all(COLORS.map(() => loadMnot()))).map((m, i) => new Can(m, COLORS[i], { parent: place, fx, rails }));
  const [can] = cans, party = new Party(60 / BPM), music = new Music();

  camera.position.set(2.6, 2.6, 8.5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.9, 0);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minDistance = 2;
  controls.maxDistance = 40;

  // ------------------------------------------------------------------ Mnot, as the game's physics would have it

  const ball = { id: 0, layer: 'main', hold: 0, squash: 0, rail: null, s: 0 };
  let doing = 'stand', charge = 0, held = false, turn = 0, shown = false, idle = true;
  const still = () => Object.assign(ball, { x: DISC.x, y: DISC.y, h: 0, vx: 0, vy: 0, vh: 0, rail: null, s: 0 });
  still();
  can.take(0);

  function begin(what) {
    if (party.on) { party.stop(); for (const c of cans.slice(1)) c.hide(); can.take(0); }
    doing = what;
    charge = turn = 0;
    held = false;
    still();
    refresh();
  }
  const DO = {
    stand: () => begin('stand'),
    run: () => begin('run'),
    roll: () => begin('roll'),
    launch: () => { if (doing !== 'launch' || ball.h > 0) begin('launch'); },
    bump() {
      if (doing === 'launch' || ball.rail || party.on) begin('stand');
      ball.squash = 1;
      can.knock(1.3);
      fx.ring(V(ball.x, ball.y, 0.8), { color: '#ff4f8b', size: 3.4, life: 0.4 });
      fx.spark(V(ball.x, ball.y, 0.8), { count: 14, color: ['#ff4f8b', '#fff'], speed: 9, up: 4 });
      cue('bumper', { thing: { y: 28 } });
    },
    party() {
      if (party.on) return begin('stand');
      begin('party');
      party.start(music.beat * 60 / BPM);
      cue('sold');
    },
    sound: () => { sounds.setEnabled(!sounds.enabled); },
    ...Object.fromEntries(RIDES.map(rail => [rail.id, () => {
      begin(rail.id);
      Object.assign(ball, { rail });
      cue('ride');
    }])),
  };
  function letGo() {
    if (doing !== 'launch' || ball.h > 0 || charge <= 0) return;
    held = false;
    ball.vh = 7 + 9 * charge;
    ball.h = 0.01;
    cue('launch', { charge });
    fx.spark(V(ball.x, ball.y, 0.2), { count: 40, color: ['#4aa8f0', '#fff'], speed: 6, up: 9 });
    charge = 0;
  }

  // round and round on the floor, at the speed the game would call a run or a roll
  function circle(dt) {
    const r = ROUND[doing], v = SPEED[doing];
    turn += v / r * dt;
    Object.assign(ball, { x: DISC.x + r * Math.sin(turn), y: DISC.y + r * (Math.cos(turn) - 1), vx: v * Math.cos(turn), vy: -v * Math.sin(turn) });
  }
  function ride(dt) {
    ball.s += SPEED.ride * dt;
    if (ball.s >= ball.rail.length) { cue('rail', { combo: 2 }); begin('stand'); return; }
    [ball.x, ball.y, ball.h] = along(ball.rail, ball.s).p;
  }
  function spring(dt) {
    if (ball.h <= 0) {
      charge = Math.min(1, charge + dt / SQUEEZE);
      if (charge === 1 && !held) letGo();          // the button's launch goes by itself
      return;
    }
    ball.vh -= GRAVITY * dt;
    ball.h += ball.vh * dt;
    if (ball.h > 0) return;
    const strength = Math.min(1, -ball.vh / 16);
    ball.squash = strength;
    can.knock(0.5 * strength);
    fx.ring(V(ball.x, ball.y, 0.12), { size: 2 + 3 * strength, color: '#58c7ff' });
    cue('land', { strength });
    begin('stand');
  }

  // ------------------------------------------------------------------ the buttons and the keys

  section.querySelectorAll('button').forEach(b => {
    // let go of the focus, so Space squeezes instead of pressing the button again
    b.onclick = () => { DO[b.dataset.do](); refresh(); b.blur(); };
  });
  function refresh() {
    for (const b of section.querySelectorAll('[data-do]')) b.classList.toggle('on', b.dataset.do === doing);
    const button = section.querySelector('[data-do="sound"]');
    button.textContent = sounds.enabled ? 'Sound on' : 'Sound off';
    button.setAttribute('aria-pressed', String(sounds.enabled));
  }
  // the game's sounds have a context of their own, which follows the viewer's switch while the tab is open
  function follow() {
    if (own.enabled !== sounds.enabled) own.setEnabled(sounds.enabled);
    refresh();
  }
  sounds.onStateChange(() => { if (shown) follow(); });
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) {
    addEventListener(type, e => { if (shown && e.isTrusted) void own.unlock(); }, { capture: true });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) own.pause(); else if (shown) own.resume(); });

  const KEYS = { KeyW: DO.run, KeyR: DO.roll, KeyB: DO.bump, KeyP: DO.party, KeyM: DO.sound, Escape: DO.stand,
    ...Object.fromEntries(RIDES.map((r, i) => [`Digit${i + 1}`, DO[r.id]])) };
  const ignored = e => !shown || !(e.code in KEYS || e.code === 'Space') || e.ctrlKey || e.metaKey || e.altKey
    || e.target.closest?.('input, textarea, select, button, [contenteditable="true"]');
  addEventListener('keydown', e => {
    if (ignored(e)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Space') { DO.launch(); held = true; } else KEYS[e.code]();
    refresh();
  });
  addEventListener('keyup', e => { if (e.code === 'Space' && !ignored(e)) letGo(); });

  function report() {
    const state = party.on ? 'sold out: four bars of dance, round and round' : ball.rail ? `${ball.rail.name}, ${Math.round(ball.s)} of ${Math.round(ball.rail.length)} m`
      : doing === 'launch' ? ball.h > 0 ? `in the air, ${ball.h.toFixed(1)} m` : `the spring: ${Math.round(100 * charge)}%`
        : can.dizzy > 0.8 ? 'dizzy' : doing === 'stand' ? 'waiting to be bought' : `${SPEED[doing]} m/s`;
    if (readout.textContent !== state) readout.textContent = state;
  }

  // ------------------------------------------------------------------ the frame

  function step(dt) {
    if (!(dt > 0)) return;
    // the tune plays for the party; its clock keeps the beat all the same
    const beat = music.update(dt);
    if (music.bus) music.bus.gain.setTargetAtTime(party.on ? LOUD : 0, own.context.currentTime, 0.08);
    music.level = 3;
    neonTime.value += dt;
    neonBeat.value = Math.exp(-5 * (((beat % 1) + 1) % 1));
    ball.squash = Math.max(0, ball.squash - 5 * dt);
    if (party.on) {
      for (const name of party.update(dt, beat * 60 / BPM)) {
        if (name === 'stomp') fx.ring(V(DISC.x, DISC.y - 1.1, 0.12), { size: 9, color: '#ffd76a' });
        if (name === 'finale') for (const x of [-4, 4]) fx.spark(V(DISC.x + x, DISC.y, 0.5), { count: 60, color: COLORS, speed: 5, up: 13, life: 2 });
      }
      coin.rotation.y = party.lap;
      cans.forEach((c, i) => c.dance(party.dancer(i), dt));
    } else {
      if (ball.rail) ride(dt); else if (doing in ROUND) circle(dt); else if (doing === 'launch') spring(dt);
      can.update(ball, dt, { charge });
    }
    for (const [id, { group, wires }] of rails) {
      group.visible = ball.rail?.id === id;
      wires.uniforms.uHead.value = group.visible ? ball.s / ball.rail.length : -1;
    }
    coin.visible = !ball.rail;
    // the camera goes along with Mnot, keeping the view it was turned to
    if (party.on) _v.copy(V(DISC.x, DISC.y, 0.9)); else _v.copy(can.outer.position).setY(Math.max(0.9, ball.h + MIDDLE));
    place.updateMatrixWorld();
    _v.applyMatrix4(place.matrixWorld).sub(controls.target).multiplyScalar(1 - Math.exp(-6 * dt));
    controls.target.add(_v);
    camera.position.add(_v);
    camera.position.y = Math.max(0.4, camera.position.y);
    controls.update();
    fx.update(dt, dt);
    report();
    stage.aimSun(controls.target);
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

  place.position.copy(V(DISC.x, DISC.y)).negate();                 // the coin in the middle of the studio
  for (const c of cans) c.outer.visible = true;
  warmUp(scene, render);                           // with every rail and all three cans in it
  for (const c of cans.slice(1)) c.hide();
  step(1 / 60);
  refresh();
  const tab = {
    show() {
      section.hidden = false;
      shown = true;
      follow();
      own.resume();
      if (idle) { idle = false; timer.reset(); requestAnimationFrame(loop); }
    },
    hide() {
      section.hidden = true;
      shown = false;
      begin('stand');
      own.pause();
    },
  };
  // for debugging and tests
  window.changeViewer = { THREE, renderer, scene, camera, controls, cans, ball, party, step, render, letGo,
    do: name => { DO[name](); refresh(); } };
  return tab;
}
