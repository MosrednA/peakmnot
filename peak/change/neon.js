// The building bricks of the machine: glowing tubes with light running through them, fences, signs, cans, coins,
// flippers and the rails. Colours over 1 go into the bloom (look/post.js draws into a half-float buffer).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, noOutline } from '../look/look.js';
import { COIN } from './table.js';

export const INK = '#2b3352', CREAM = '#fff7e8', RED = '#e23b2e', TEAL = '#22a98f', GOLD = '#ffc23d', CORAL = '#ff6a55';
export const V = (x, y, h = 0) => new THREE.Vector3(x, h, -y);      // from the table's numbers to the scene
export const euro = cents => `€${(cents / 100).toFixed(2)}`;
export const neonTime = { value: 0 }, neonBeat = { value: 0 };

const flat = new Map();
// A plain glowing colour
export function glow(color, strength = 1.7) {
  const key = `${color}/${strength}`;
  if (!flat.has(key)) flat.set(key, noOutline(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), fog: false })));
  return flat.get(key);
}
// A glowing tube with pulses running along it (uv.x). hot: 0..1, all of it lit up
export function neon(color, { pulses = 6, speed = 0.6, base = 0.9 } = {}) {
  return noOutline(new THREE.ShaderMaterial({
    uniforms: { uTime: neonTime, uBeat: neonBeat, uColor: { value: new THREE.Color(color) }, uHot: { value: 0 }, uHead: { value: -1 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV;
      void main() { vUv = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float uTime, uBeat, uHot, uHead; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN, vV;
      void main() {
        float run = fract(vUv.x * ${pulses.toFixed(1)} - uTime * ${speed.toFixed(2)});
        float pulse = pow(max(run, 0.0), 7.0) * 1.7, core = pow(max(dot(vN, vV), 0.0), 2.5);
        float head = uHead < 0.0 ? 0.0 : exp(-abs(vUv.x - uHead) * 26.0) * 1.6;
        vec3 c = uColor * (${base.toFixed(2)} + 0.35 * uBeat + pulse + 1.6 * uHot + head) + vec3(1.0) * core * (0.12 + 0.35 * pulse + 0.5 * uHot + 0.4 * head);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
}

export function tube(points, radius, material, segments = points.length * 3, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 8, closed), material);
}
const line = (a, b, r, material) => {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, a.distanceTo(b), 3, 8), material);
  mesh.position.lerpVectors(a, b, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
};

// A fence along [x, y] points, from h0 to h1, with a glowing tube along its top
export function fence(points, { h0 = 0, h1 = 1.2, thick = 0.24, color = INK, light = null, base = h0 } = {}) {
  const group = new THREE.Group(), parts = [];
  points.slice(1).forEach((b, i) => {
    const a = points[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const g = new THREE.BoxGeometry(length + thick * 0.8, h1 - base, thick);
    g.rotateY(Math.atan2(b[1] - a[1], b[0] - a[0]));
    g.translate((a[0] + b[0]) / 2, (h1 + base) / 2, -(a[1] + b[1]) / 2);
    parts.push(g);
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts), toon(color));
  mesh.receiveShadow = true;
  group.add(mesh);
  if (light) {
    const lines = points.length > 6 ? [tube(points.map(([x, y]) => V(x, y, h1 + 0.06)), 0.1, light, points.length * 2)]
      : points.slice(1).map((b, i) => line(V(...points[i], h1 + 0.06), V(...b, h1 + 0.06), 0.1, light));
    group.add(...lines);
  }
  return group;
}

export function box(w, h, d, at, color) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? toon(color) : color);
  mesh.position.copy(at);
  mesh.receiveShadow = true;
  return mesh;
}

export function write(g, words, x, y, size, color, align = 'center') {
  g.font = `700 ${size}px Fredoka, sans-serif`;
  Object.assign(g, { fillStyle: color, textAlign: align, textBaseline: 'middle' });
  g.fillText(words, x, y);
}
// A flat sign on a canvas, w x h metres; paint(draw) draws it again. bright over 1 glows
export function sign(w, h, { scale = 64, bright = 1, blending = THREE.NormalBlending } = {}) {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * scale), height: Math.round(h * scale) });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), noOutline(new THREE.MeshBasicMaterial({ map, transparent: true, fog: false,
    depthWrite: false, blending, color: new THREE.Color(bright, bright, bright) })));
  const g = canvas.getContext('2d');
  mesh.paint = draw => { g.clearRect(0, 0, canvas.width, canvas.height); draw(g, canvas.width, canvas.height); map.needsUpdate = true; };
  return mesh;
}

const labels = new Map();
function label(words, color) {
  const key = words + color;
  if (labels.has(key)) return labels.get(key);
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 256 }), g = canvas.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#ffffff33';
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128 + 44, 0); g.lineTo(i * 128 - 20, 256); g.lineTo(i * 128 - 64, 256); g.fill(); }
  for (const x of [0, 256, 512]) { g.lineWidth = 16; g.strokeStyle = INK; g.font = '700 118px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.strokeText(words, x, 134, 230); g.fillStyle = '#fff'; g.fillText(words, x, 134, 230); }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshToonMaterial({ map, gradientMap: toon('#fff').gradientMap });
  material.userData.outlineParameters = { thickness: 0.003, color: [0.16, 0.2, 0.3], alpha: 1 };
  labels.set(key, material);
  return material;
}
const canParts = {
  body: new THREE.CylinderGeometry(1, 1, 1.75, 28, 1, true).rotateY(Math.PI).translate(0, 1.05, 0),
  metal: mergeGeometries([new THREE.CylinderGeometry(0.8, 1, 0.24, 28).translate(0, 2.04, 0), new THREE.CylinderGeometry(1, 0.8, 0.2, 28).translate(0, 0.1, 0),
    new THREE.TorusGeometry(0.8, 0.06, 8, 28).rotateX(Math.PI / 2).translate(0, 2.17, 0), new THREE.BoxGeometry(0.3, 0.08, 0.62).translate(0, 2.22, 0.12)].map(g => g.toNonIndexed())),
  ring: new THREE.TorusGeometry(1.12, 0.1, 8, 36).rotateX(Math.PI / 2).translate(0, 0.12, 0),
};
// Another can, standing: the bumpers and the stock. light: its ring's colour
export function canMesh(r, words, color, ring = true) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(canParts.body, label(words, color)), metal = new THREE.Mesh(canParts.metal, toon('#dfe4ee'));
  body.castShadow = true;
  group.add(body, metal);
  if (ring) { group.ring = new THREE.Mesh(canParts.ring, neon(color, { pulses: 3, speed: 1.2 })); group.add(group.ring); }
  group.scale.setScalar(r);
  return group;
}

export function coinMesh(cents) {
  const group = new THREE.Group(), size = COIN * { 100: 1.45, 50: 1.2, 20: 1.05, 10: 0.95 }[cents];
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(size, size, 0.16, 28).rotateX(Math.PI / 2), toon(cents === 100 ? '#ffd76a' : GOLD));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(size * 1.02, 0.05, 6, 32), glow('#ffb52e', 2));
  const faces = [0, Math.PI].map(turn => { const f = sign(size * 1.7, size * 1.7, { scale: 100 }); f.rotation.y = turn; f.position.z = turn ? -0.1 : 0.1; return f; });
  const paint = fits => faces.forEach(f => f.paint((g, w) => {
    g.beginPath(); g.arc(w / 2, w / 2, w * 0.48, 0, 7); g.fillStyle = fits ? '#ffe9a6' : '#8c93ad'; g.fill();
    write(g, cents === 100 ? '€1' : String(cents), w / 2, w * 0.53, w * 0.58, fits ? INK : '#5f6680');
  }));
  paint(true);
  group.add(rim, halo, ...faces);
  return { group, rim, halo, paint, fits: true };
}

export function flipperMesh(f) {
  const group = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.CapsuleGeometry(f.radius, f.length, 6, 14).rotateZ(Math.PI / 2), toon(CREAM, { emissive: '#5a4650' }));
  arm.position.set(f.length / 2, 0.5, 0);
  arm.scale.y = 2.2;
  arm.castShadow = true;
  const strip = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, f.length, 4, 8).rotateZ(Math.PI / 2), glow('#ff3d6e', 2.4));
  strip.position.set(f.length / 2, 0.5 + f.radius * 2.2, 0);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 1.1, 18).translate(0, 0.5, 0), toon(RED));
  group.add(arm, strip, pin);
  group.position.copy(V(f.x, f.y));
  return group;
}

// The frames along a rail: which way is up for Mnot at every sample. Carried along the curve, so in a loop up points
// to its middle, and eased back upright where the rail runs level.
export function frames(rail) {
  const T = rail.tangents.map(t => V(...t)), up = new THREE.Vector3(0, 1, 0), world = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  const curl = ['coil', 'loop'].includes(rail.id);
  return T.map((t, i) => {
    if (i) up.applyQuaternion(q.setFromUnitVectors(T[i - 1], t));
    if (Math.abs(t.y) < 0.75 && up.y > (curl ? 0.55 : -0.2)) up.lerp(world, curl ? 0.05 : 0.12);
    up.addScaledVector(t, -up.dot(t)).normalize();
    return { t, up: up.clone(), side: new THREE.Vector3().crossVectors(t, up).normalize() };
  });
}
export function railMesh(rail) {
  const group = new THREE.Group(), F = frames(rail), P = rail.samples.map(p => V(...p)), n = P.length;
  const wires = neon(rail.color, { pulses: Math.max(2, Math.round(rail.length / 9)), speed: 0.9, base: 0.75 });
  const offset = (side, up) => P.filter((_, i) => i % 2 === 0 || i === n - 1).map((p, i) => { const f = F[Math.min(n - 1, i * 2)]; return p.clone().addScaledVector(f.side, side).addScaledVector(f.up, up); });
  for (const side of [-0.44, 0.44]) group.add(tube(offset(side, 0.08), 0.085, wires, Math.round(n * 0.8)));
  const spine = tube(offset(0, -0.34), 0.07, toon('#8b95b8'), Math.round(n * 0.5));
  const step = 5, ties = new THREE.InstancedMesh(new THREE.TorusGeometry(0.46, 0.045, 5, 10, Math.PI), toon('#aab3cf', { outline: false }), Math.floor(n / step));
  const m = new THREE.Matrix4();
  for (let i = 0; i < ties.count; i++) { const f = F[i * step]; m.makeBasis(f.side, f.up.clone().negate(), f.t); m.setPosition(P[i * step].clone().addScaledVector(f.up, 0.08)); ties.setMatrixAt(i, m); }
  ties.frustumCulled = false;
  group.add(spine, ties);
  return { group, wires, frames: F, points: P, at(share) { const i = Math.max(0, Math.min(n - 1, Math.round(share * (n - 1)))); return { p: P[i], ...F[i] }; } };
}
