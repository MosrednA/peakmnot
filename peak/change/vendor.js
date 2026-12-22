// Vendor: the machine's face, on its own front edge below the flippers. Two eyes that follow Mnot, eyebrows, and the
// way out for a mouth, with a sign in it for its words. What it says and why is story.js.
// buildVendor() -> { root, update(round, dt, party), say(words, mood, seconds) }
import * as THREE from 'three';
import { noOutline, toon } from '../look/look.js';
import { MID } from './table.js';
import { CORAL, INK, TEAL, V, box, neon, neonBeat, sign, tube, write } from './neon.js';

const rad = Math.PI / 180, { damp } = THREE.MathUtils;
// upper and lower: how far each eyelid is (degrees round the eye, 105 is shut), tilt: over 0 cross, under 0 worried
const MOODS = {
  calm: { upper: 44, lower: 160, tilt: 0, iris: 1, color: '#22e0b8' }, smug: { upper: 74, lower: 142, tilt: 0.12, iris: 0.95, color: '#ffb52e' },
  cross: { upper: 58, lower: 150, tilt: 0.42, iris: 0.85, color: '#ff4f5e' }, scared: { upper: 12, lower: 174, tilt: -0.34, iris: 0.62, color: '#c08bff' },
  sleepy: { upper: 92, lower: 150, tilt: -0.05, iris: 1, color: '#4aa8f0' }, happy: { upper: 34, lower: 124, tilt: -0.14, iris: 1.12, color: '#7dffd4' },
  sad: { upper: 58, lower: 160, tilt: -0.46, iris: 1.15, color: '#4aa8f0' }, dizzy: { upper: 18, lower: 168, tilt: -0.1, iris: 0.8, color: '#ff7db0' },
};
const EYES = [-7.4, 6.45], EYE = { y: -2.4, h: 0.42, r: 1.55 };

function buildEye(x) {
  const root = new THREE.Group(), squash = new THREE.Group(), { r } = EYE;
  // the iris, the pupil and the light in it are drawn on the ball by the way each point faces
  const look = new THREE.Vector3(0, 1, 0), eye = noOutline(new THREE.ShaderMaterial({
    uniforms: { uLook: { value: look }, uSize: { value: 1 }, uColor: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 vN; void main() { vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uLook, uColor; uniform float uSize; varying vec3 vN;
      float disc(float a, float r) { float w = fwidth(a) + 0.002; return 1.0 - smoothstep(r - w, r + w, a); }
      void main() {
        vec3 n = normalize(vN); float a = acos(clamp(dot(n, uLook), -1.0, 1.0)), r = 0.66 * uSize;
        float lit = 0.72 + 0.28 * smoothstep(-0.05, 0.05, n.y - 0.35 * n.z + 0.1 - 0.4);
        vec3 c = mix(vec3(0.80, 0.78, 0.92), vec3(1.0, 0.97, 0.92), smoothstep(0.0, 1.0, (lit - 0.72) / 0.28));
        c = mix(c, vec3(0.03, 0.04, 0.13), disc(a, r + 0.05));
        c = mix(c, uColor * (0.75 + 0.6 * smoothstep(0.55 * r, r, a)), disc(a, r));
        c = mix(c, vec3(0.03, 0.04, 0.13), disc(a, 0.58 * r));
        vec3 g = normalize(uLook + vec3(-0.22, 0.22, -0.2)), h = normalize(uLook + vec3(0.2, -0.05, 0.16));
        c = mix(c, vec3(1.35), max(disc(acos(clamp(dot(n, g), -1.0, 1.0)), 0.15), disc(acos(clamp(dot(n, h), -1.0, 1.0)), 0.07)));
        gl_FragColor = vec4(c * 0.92, 1.0);
      }` }));
  const lids = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(r * 1.07, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2), toon('#6a74dc', { side: THREE.DoubleSide })));
  squash.scale.y = 0.86;
  squash.add(new THREE.Mesh(new THREE.SphereGeometry(r, 40, 24), eye), ...lids);
  const rim = neon('#22e0b8', { pulses: 3, speed: 0.9 }), socket = new THREE.Mesh(new THREE.TorusGeometry(r * 1.2, 0.13, 10, 48).rotateX(Math.PI / 2), rim);
  socket.position.y = 0.16;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.24, r * 1.34, 0.3, 40), toon('#1a1f55'));
  const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 2, 6, 14).rotateZ(Math.PI / 2), toon('#ffb52e', { emissive: '#4a2c08' }));
  root.add(base, socket, squash, brow);
  root.position.copy(V(x, EYE.y, EYE.h));
  return { root, look, eye, lids, brow, rim, side: Math.sign(x), upper: 44, lower: 160, tilt: 0, size: 1 };
}

export function buildVendor() {
  const root = new THREE.Group(), eyes = EYES.map(buildEye);
  root.add(...eyes.map(e => e.root));

  // the consoles: what the eyes are set in, and the shop front below them
  const [L, R] = [[-10.7, -4.1], [2.8, 10.7]], screw = (g, x, y) => { g.fillStyle = '#8f9be0'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.strokeStyle = '#20265f'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 6, y - 4); g.lineTo(x + 6, y + 4); g.stroke(); };
  root.add(box(L[1] - L[0], 3.6, 4.4, V((L[0] + L[1]) / 2, -2.4, -1.3), '#39429a'), box(R[1] - R[0], 3.6, 4.4, V((R[0] + R[1]) / 2, -2.4, -1.3), '#39429a'));
  for (const [i, [x0, x1]] of [L, R].entries()) {
    const wide = x1 - x0, top = sign(wide - 0.2, 4.2, { scale: 80 }), eyeAt = (EYES[i] - x0 - 0.1) * 80;
    top.rotation.x = -Math.PI / 2;
    top.position.copy(V((x0 + x1) / 2, -2.4, 0.515));
    top.paint((g, w, h) => {
      const shade = g.createLinearGradient(0, 0, 0, h); shade.addColorStop(0, '#2b3286'); shade.addColorStop(1, '#4650b4');
      g.fillStyle = shade; g.beginPath(); g.roundRect(0, 0, w, h, 26); g.fill();
      g.strokeStyle = '#7f8cf0'; g.lineWidth = 5; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 20); g.stroke();
      // rays round the eye
      for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2, far = k % 2 ? 236 : 208; g.strokeStyle = k % 2 ? '#22e0b866' : '#ff6fa877'; g.lineWidth = 7; g.lineCap = 'round'; g.save(); g.beginPath(); g.roundRect(12, 12, w - 24, h - 24, 18); g.clip(); g.beginPath(); g.moveTo(eyeAt + 172 * Math.cos(a), h / 2 + 172 * Math.sin(a)); g.lineTo(eyeAt + far * Math.cos(a), h / 2 + far * Math.sin(a)); g.stroke(); g.restore(); }
      for (const [x, y] of [[30, 30], [w - 30, 30], [30, h - 30], [w - 30, h - 30]]) screw(g, x, y);
      const label = (x, words, turn) => { g.save(); g.translate(x, h / 2); g.rotate(turn); g.fillStyle = '#fff7e8'; g.beginPath(); g.roundRect(-118, -21, 236, 42, 9); g.fill(); write(g, words, 0, 2, 25, INK); g.restore(); };
      label(i ? w - 44 : 40, i ? 'NO CHANGE EVER' : 'KEEP HANDS INSIDE', i ? Math.PI / 2 : -Math.PI / 2);
    });
    root.add(top);
  }
  const shop = sign(6.4, 3.3, { scale: 80, bright: 1.15 });
  shop.position.copy(V(-7.4, -4.63, -1.32));
  root.add(shop);
  let lamp = null;
  const paintShop = on => {
    if (on === lamp) return;
    lamp = on;
    shop.paint((g, w, h) => {
      const names = ['COLA', 'MATE', 'JAVA', 'TEA', 'WATER', 'JUICE', 'SUDO', 'MNOT'];
      g.fillStyle = '#1b2060'; g.beginPath(); g.roundRect(0, 0, w, h, 20); g.fill();
      names.forEach((name, k) => {
        const cw = w / 4, ch = h / 2, x = (k % 4) * cw + 7, y = Math.floor(k / 4) * ch + 7, mine = name === 'MNOT', a = cw - 14, b = ch - 14;
        g.fillStyle = mine ? (on ? '#ffe39a' : '#d99a2b') : '#323a7d'; g.beginPath(); g.roundRect(x, y, a, b, 13); g.fill();
        g.fillStyle = mine ? '#e23b2e' : '#59629f'; g.beginPath(); g.roundRect(x + a / 2 - 19, y + 13, 38, 56, 8); g.fill();
        g.fillStyle = mine ? '#eef2ff' : '#7a83bd'; g.fillRect(x + a / 2 - 16, y + 10, 32, 7);
        if (mine) { g.strokeStyle = INK; g.lineWidth = 6; for (const s of [-1, 1]) { g.fillStyle = '#d9fbff'; g.beginPath(); g.arc(x + a / 2 + s * 15, y + 38, 12, 0, 7); g.fill(); g.stroke(); } }
        write(g, mine ? 'LAST ONE' : 'SOLD OUT', x + a / 2, y + b - 24, 20, mine ? INK : '#ff8fa0');
      });
    });
  };
  paintShop(false);
  const plate = sign(7.6, 3.3, { scale: 80, bright: 1.15 });
  plate.position.copy(V(6.75, -4.63, -1.32));
  plate.paint((g, w, h) => {
    g.fillStyle = '#1b2060'; g.beginPath(); g.roundRect(0, 0, w, h, 20); g.fill();
    write(g, 'VENDOR', w / 2, h * 0.34, 122, '#ff6fa8');
    g.lineWidth = 3; g.strokeStyle = '#ffd6e6'; g.strokeText('VENDOR', w / 2, h * 0.34);
    write(g, 'YOUR ONLY OPTION SINCE 1337', w / 2, h * 0.64, 30, '#ffd76a');
    for (let k = 0; k < 26; k++) for (let j = 0; j < 3; j++) { g.fillStyle = '#4f59b0'; g.beginPath(); g.arc(w / 2 - 250 + k * 20, h * 0.78 + j * 17, 5, 0, 7); g.fill(); }
  });
  root.add(plate);

  // the mouth: lips of light round the way out, and the sign that talks
  const lips = neon('#ff4f8b', { pulses: 4, speed: 1.1 }), [a, b] = [-4.05, 2.75];
  root.add(tube([V(a, -0.35, 0.62), V(a, -2.4, 0.62), V(a, -4.62, 0.62), V(a + 0.05, -4.7, -1.2), V(a + 0.4, -4.7, -2.3), V(MID, -4.7, -2.55), V(b - 0.4, -4.7, -2.3), V(b - 0.05, -4.7, -1.2), V(b, -4.62, 0.62), V(b, -2.4, 0.62), V(b, -0.35, 0.62), V(MID, -0.35, 0.62)], 0.17, lips, 140, true));
  const mouth = sign(6, 2.3, { scale: 90, bright: 1.05 });
  mouth.position.copy(V(MID, -0.72, -1.05));
  mouth.rotation.x = -0.42;
  root.add(mouth);
  let shown = '';
  const paintMouth = (words, color) => {
    if (shown === words + color) return;
    shown = words + color;
    mouth.paint((g, w, h) => {
      g.fillStyle = color; g.beginPath(); g.roundRect(0, 0, w, h, 34); g.fill();
      g.strokeStyle = '#ffffff55'; g.lineWidth = 6; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, 27); g.stroke();
      const lines = words.split('|'), most = lines.length > 1 ? 92 : 112;
      g.font = '700 100px Fredoka, sans-serif';
      const size = Math.min(most, ...lines.map(l => 100 * (w - 54) / g.measureText(l).width));
      lines.forEach((l, i) => write(g, l, w / 2, h * (lines.length > 1 ? 0.3 + 0.43 * i : 0.53), size, '#fff'));
    });
  };

  // the lip under it all: a row of running bulbs
  root.add(box(21.4, 0.9, 0.5, V(0, -4.6, -3.5), TEAL));
  const COUNT = 27, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff' }), COUNT), at = new THREE.Matrix4(), tint = new THREE.Color();
  bulbs.material.userData.outlineParameters = { visible: false };
  for (let i = 0; i < COUNT; i++) { bulbs.setMatrixAt(i, at.makeTranslation(-10.1 + i * 20.2 / (COUNT - 1), -3.5, 4.9)); bulbs.setColorAt(i, tint.set('#fff')); }
  bulbs.frustumCulled = false;
  root.add(bulbs);

  let time = 0, blink = 2, mood = 'calm', moodLeft = 0, words = '', wordsLeft = 0, waiting = 0;
  const seen = new THREE.Vector3(0, 0, -14), to = new THREE.Vector3(), color = new THREE.Color(MOODS.calm.color);

  function say(text, how, seconds = 1.6) {
    if (how) { mood = how; moodLeft = seconds; }
    if (text) { words = text; wordsLeft = seconds; }
  }
  function usual(round, party) {
    if (party) return 'happy';
    if (round.state === 'tray') return round.outcome === 'sold' ? 'sad' : 'happy';
    if (round.open) return 'scared';
    if (round.rush > 0) return 'dizzy';
    if (round.state === 'lane') return waiting > 7 ? 'sleepy' : 'smug';
    return round.paid * 2 > round.price ? 'cross' : 'calm';
  }
  function update(round, dt, party = false) {
    time += dt;
    moodLeft -= dt; wordsLeft -= dt;
    waiting = round.state === 'lane' && !round.charging ? waiting + dt : 0;
    const name = moodLeft > 0 ? mood : usual(round, party), m = MOODS[name], b = round.field.balls.reduce((low, o) => !low || o.y < low.y ? o : low, null);
    if ((blink -= dt) < -0.16) blink = name === 'scared' ? 0.7 + Math.random() : 1.6 + 3 * Math.random();
    if (b && !party) seen.lerp(to.copy(V(b.x, b.y, b.h + 0.4)), 1 - Math.exp(-12 * dt));
    if (party) seen.set(9 * Math.sin(time * 2.2), 6, -8);
    color.lerp(tint.set(m.color), 1 - Math.exp(-7 * dt));
    for (const e of eyes) {
      e.upper = damp(e.upper, m.upper, 11, dt); e.lower = damp(e.lower, m.lower, 11, dt); e.tilt = damp(e.tilt, m.tilt, 11, dt); e.size = damp(e.size, m.iris, 11, dt);
      const shut = blink < 0 ? Math.sin(Math.PI * Math.min(1, -blink / 0.16)) : 0;
      e.lids[0].rotation.set((e.upper + (106 - e.upper) * shut - 180) * rad, 0, -e.side * e.tilt * 0.7);
      e.lids[1].rotation.set((e.lower + (104 - e.lower) * shut) * rad, 0, 0);
      e.brow.rotation.set(0, e.side * e.tilt * 0.95, 0);
      e.brow.position.set(-e.side * 0.35 * Math.max(0, e.tilt), 1.32 + 0.12 * neonBeat.value + (name === 'scared' ? 0.4 : 0), -1.42 + 0.7 * Math.max(0, e.tilt));
      // never quite at Mnot: an eye that rolls all the way over shows no pupil
      to.copy(seen).sub(e.root.position).normalize();
      if (name === 'dizzy') to.set(Math.sin(time * 9), 0.6, Math.cos(time * 9)).normalize();
      to.multiplyScalar(0.8).add(_near).normalize();
      e.look.lerp(to, 1 - Math.exp(-14 * dt)).normalize();
      e.eye.uniforms.uSize.value = e.size;
      e.eye.uniforms.uColor.value.copy(color);
      e.rim.uniforms.uColor.value.copy(color);
      e.root.position.y = EYE.h + 0.07 * neonBeat.value;
    }
    lips.uniforms.uColor.value.copy(color);
    lips.uniforms.uHot.value = wordsLeft > 0 ? 0.35 + 0.35 * Math.sin(time * 22) : 0;
    if (wordsLeft > 0) paintMouth(words, MOUTH[mood] ?? CORAL);
    else if (round.open) paintMouth('WAY OUT', '#14b88f');
    else paintMouth(party ? 'ONE MORE|SONG?' : 'PAY FIRST', party ? '#8a55d8' : CORAL);
    paintShop(Math.floor(time * 2) % 2 === 0);
    for (let i = 0; i < COUNT; i++) {
      const run = round.open || party ? (Math.floor(time * 12) - Math.abs(i - 13)) % 3 === 0 : (i + Math.floor(time * 3)) % 3 === 0;
      bulbs.setColorAt(i, tint.set(run ? '#ffe2a0' : '#7a5a34').multiplyScalar(run ? 2 : 0.7));
    }
    bulbs.instanceColor.needsUpdate = true;
  }
  return { root, update, say };
}
const _near = new THREE.Vector3(0, 0.62, 0.22);
const MOUTH = { cross: '#e2474f', scared: '#8a55d8', sad: '#3a86d8', happy: '#14a88a', smug: '#e08a1e', dizzy: '#e2559a' };
