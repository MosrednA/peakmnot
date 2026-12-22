// The fireworks department: sparks, shock rings, light trails behind the cans, points flying up, lightning, fireworks
// over the range, and the lens (colours pulled apart and a zoom blur) for the big moments. All pooled.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { noOutline } from '../look/look.js';
import { sign, write } from './neon.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0), rnd = (a, b) => a + (b - a) * Math.random();

export function buildFx(parent, camera, { light = false } = {}) {
  const ROOM = light ? 500 : 1400, bits = [];
  // sparks are little darts, stretched along the way they fly
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), noOutline(new THREE.MeshBasicMaterial({ color: '#fff', fog: false })), ROOM);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, _c.set('#fff'));
  mesh.frustumCulled = false;
  mesh.count = 0;
  parent.add(mesh);

  const rings = Array.from({ length: 14 }, () => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), noOutline(new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })));
    Object.assign(ring, { visible: false, age: 9, life: 1, size: 1, tone: new THREE.Color() });
    parent.add(ring);
    return ring;
  });
  const popups = Array.from({ length: 12 }, () => {
    const p = sign(6, 1.5, { scale: 56, bright: 1.35 });
    Object.assign(p, { visible: false, age: 9, life: 1, size: 1, renderOrder: 20 });
    p.material.depthTest = false;
    parent.add(p);
    return p;
  });
  let ringNext = 0, popNext = 0, warp = 0, split = 0;

  const fx = {
    spark(at, { count = 10, color = '#ffd76a', speed = 9, up = 4, size = 0.09, life = 0.6, gravity = 18, drag = 1.2, spread = 0, vel = null } = {}) {
      if (light) count = Math.ceil(count * 0.5);
      for (let i = 0; i < count; i++) {
        if (bits.length >= ROOM) bits.shift();
        const a = Math.random() * Math.PI * 2, z = rnd(-1, 1), r = Math.sqrt(1 - z * z), v = speed * rnd(0.35, 1);
        const c = new THREE.Color(Array.isArray(color) ? color[i % color.length] : color).multiplyScalar(rnd(1.2, 2.6));
        const b = { p: at.clone(), v: new THREE.Vector3(Math.cos(a) * r * v, z * v + up, Math.sin(a) * r * v), size: size * rnd(0.6, 1.3), life: life * rnd(0.6, 1.2), age: 0, gravity, drag, c };
        if (spread) b.p.add(_v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(spread));
        if (vel) b.v.add(vel);
        bits.push(b);
      }
    },
    ring(at, { color = '#fff', size = 4, life = 0.55, normal = Y, strength = 1.6 } = {}) {
      const r = rings[ringNext++ % rings.length];
      Object.assign(r, { visible: true, age: 0, life, size });
      r.tone.set(color).multiplyScalar(strength);
      r.position.copy(at);
      r.quaternion.setFromUnitVectors(_v.set(0, 0, 1), normal);
    },
    pop(at, words, { color = '#fff', size = 1, life = 1 } = {}) {
      const p = popups[popNext++ % popups.length];
      Object.assign(p, { visible: true, age: 0, life, size });
      p.position.copy(at);
      p.paint((g, w, h) => { let s = 68; g.font = `700 ${s}px Fredoka, sans-serif`; s *= Math.min(1, (w - 24) / g.measureText(words).width); g.font = `700 ${s}px Fredoka, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 13; g.strokeStyle = '#1a1440'; g.strokeText(words, w / 2, h * 0.54); write(g, words, w / 2, h * 0.54, s, color); });
    },
    // a crackle from a to b
    bolt(a, b, color = '#9fd8ff') {
      const n = 26;
      for (let i = 0; i <= n; i++) {
        const k = i / n, w = Math.sin(k * Math.PI) * 0.7;
        _w.lerpVectors(a, b, k).add(_v.set(rnd(-w, w), rnd(-w, w), rnd(-w, w)));
        fx.spark(_w, { count: 1, color, speed: 0.6, up: 0, gravity: 0, life: 0.22, size: 0.13 });
      }
    },
    firework(at, color) {
      fx.spark(at, { count: 90, color: color ?? [`hsl(${Math.random() * 360}, 100%, 65%)`, '#fff'], speed: 34, up: 4, size: 0.42, life: 1.7, gravity: 9, drag: 1.5 });
    },
    lens(zoom, colours = zoom) { warp = Math.max(warp, zoom * 0.55); split = Math.max(split, colours * 0.7); },
    trail, update,
    clear() { bits.length = 0; for (const o of [...rings, ...popups]) { o.visible = false; o.age = 9; } },
    pass: new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uWarp: { value: 0 }, uSplit: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uWarp, uSplit; varying vec2 vUv;
        void main() { vec2 d = vUv - 0.5; float r = dot(d, d); vec3 c = vec3(0.0);
          for (int i = 0; i < 8; i++) { float k = 1.0 - uWarp * 0.13 * float(i) / 7.0 * smoothstep(0.0, 0.3, r + 0.03); vec2 at = 0.5 + d * k, s = d * r * uSplit * 0.05;
            c += vec3(texture2D(tDiffuse, at + s).r, texture2D(tDiffuse, at).g, texture2D(tDiffuse, at - s).b); }
          gl_FragColor = vec4(c / 8.0, 1.0); }`,
    }),
  };
  fx.pass.enabled = false;

  // A ribbon of light behind something: call push(at) every frame
  function trail(color = '#ff4f8b', { length = 26, width = 0.42 } = {}) {
    const geometry = new THREE.BufferGeometry(), at = new Float32Array(length * 6), fade = new Float32Array(length * 2), index = [];
    for (let i = 0; i < length; i++) { fade[i * 2] = fade[i * 2 + 1] = 1 - i / (length - 1); if (i) { const a = i * 2 - 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('aFade', new THREE.BufferAttribute(fade, 1));
    geometry.setIndex(index);
    const tone = { value: new THREE.Color(color) }, rainbow = { value: 0 }, time = { value: 0 };
    const ribbon = new THREE.Mesh(geometry, noOutline(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uColor: tone, uRainbow: rainbow, uTime: time },
      vertexShader: 'attribute float aFade; varying float vFade; void main() { vFade = aFade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uColor; uniform float uRainbow, uTime; varying float vFade;
        void main() { vec3 h = 0.5 + 0.5 * cos(6.283 * (vFade * 1.2 - uTime + vec3(0.0, 0.67, 0.33))); gl_FragColor = vec4(mix(uColor, h, uRainbow) * 1.5, vFade * vFade * 0.5); }` })));
    ribbon.frustumCulled = false;
    parent.add(ribbon);
    let past = [];
    return { ribbon, tone: tone.value, rainbow,
      reset() { past = []; ribbon.visible = false; },
      push(p, dt) {
        time.value += dt;
        if (past.length && past[0].distanceToSquared(p) > 30) past = [];
        past.unshift(p.clone());
        if (past.length > length) past.pop();
        ribbon.visible = past.length > 2;
        const eye = parent.worldToLocal(_w.copy(camera.position));
        for (let i = 0; i < length; i++) {
          const q = past[Math.min(i, past.length - 1)], n = past[Math.min(i + 1, past.length - 1)];
          _v.subVectors(q, n).cross(_s.subVectors(eye, q)).normalize().multiplyScalar(width * (1 - i / length));
          at.set([q.x + _v.x, q.y + _v.y, q.z + _v.z, q.x - _v.x, q.y - _v.y, q.z - _v.z], i * 6);
        }
        geometry.attributes.position.needsUpdate = true;
      } };
  }

  function update(dt, real) {                     // the lens recovers in real time, slow motion or not
    let n = 0;
    for (const b of bits) {
      if ((b.age += dt) >= b.life) continue;
      b.v.y -= b.gravity * dt;
      b.v.multiplyScalar(Math.exp(-b.drag * dt));
      b.p.addScaledVector(b.v, dt);
      const speed = b.v.length(), k = 1 - b.age / b.life, size = b.size * Math.min(1, 2.2 * k);
      _q.setFromUnitVectors(Y, speed > 0.01 ? _v.copy(b.v).divideScalar(speed) : Y);
      mesh.setMatrixAt(n, _m.compose(b.p, _q, _s.set(size, size * (1 + Math.min(3, speed * 0.16)), size)));
      mesh.setColorAt(n++, b.c);
    }
    if (n < bits.length) { let i = 0; for (const b of bits) if (b.age < b.life) bits[i++] = b; bits.length = i; }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    for (const r of rings) {
      if (!r.visible) continue;
      const k = (r.age += dt) / r.life;
      if (k >= 1) { r.visible = false; continue; }
      r.scale.setScalar(Math.max(0.01, r.size * (1 - (1 - k) ** 3)));
      r.material.color.copy(r.tone).multiplyScalar((1 - k) ** 1.5);
    }
    const face = parent.getWorldQuaternion(_q).invert().multiply(camera.quaternion).clone();
    for (const p of popups) {
      if (!p.visible) continue;
      const k = (p.age += dt) / p.life;
      if (k >= 1) { p.visible = false; continue; }
      p.position.y += 2.6 * dt * (1 - k);
      p.quaternion.copy(face);
      // much the same size on the screen from near by as from the usual seat
      const near = Math.min(1.15, p.getWorldPosition(_w).distanceTo(camera.position) / 22);
      p.scale.setScalar(near * p.size * (k < 0.15 ? 0.4 + 0.75 * k / 0.15 : 1.15 - 0.15 * Math.min(1, (k - 0.15) / 0.1)));
      p.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    }
    warp *= Math.exp(-4.5 * real);
    split *= Math.exp(-4 * real);
    fx.pass.enabled = warp + split > 0.02;
    fx.pass.uniforms.uWarp.value = warp;
    fx.pass.uniforms.uSplit.value = split;
  }
  return fx;
}
