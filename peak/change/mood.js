// The time of day. The other games play in the late morning; this one opens at dusk and gets darker with every sale,
// so the neon has something to glow against. It turns the shared sky, the clouds, the lights and the haze (their
// uniforms, for this page only), and adds the stars and the northern lights. set(0..1): dusk to deep night.
import * as THREE from 'three';
import { SKY_UNIFORMS, skyTime } from '../look/sky.js';
import { noOutline } from '../look/look.js';

const C = hex => new THREE.Color(hex);
const TIMES = {                                    // [dusk, night]
  uZenith: ['#2a2f7a', '#050a26'], uUpper: ['#7a4fa3', '#141b52'], uHorizon: ['#f08a78', '#3b3f8f'],
  uWarm: ['#ffb066', '#7a6bd0'], uBelow: ['#8a5f9c', '#1f2559'],
  uLit: ['#ffb9a0', '#7f8fd8'], uMid: ['#b987b8', '#4a57a6'], uShade: ['#6f5a9e', '#2b3474'],
  uDeep: ['#4a3f7e', '#1a2152'], uRim: ['#ffc98f', '#9fb4ff'],
};

export function buildMood({ scene, sun }) {
  const uniforms = { ...SKY_UNIFORMS };
  scene.traverse(o => {                            // the clouds keep their tones in their materials
    for (const m of [].concat(o.material ?? [])) for (const k of Object.keys(TIMES)) if (m.uniforms?.[k]) uniforms[k] = m.uniforms[k];
  });
  const pairs = Object.entries(TIMES).filter(([k]) => uniforms[k]).map(([k, [a, b]]) => [uniforms[k].value, C(a), C(b)]);
  const fill = scene.children.find(o => o.isHemisphereLight);
  const lights = [[sun.color, C('#ffb27a'), C('#a9bcff')], [fill.color, C('#b79adf'), C('#5566c4')], [fill.groundColor, C('#7a4d86'), C('#3a2f70')]];
  const sky = new THREE.Group();
  sky.name = 'stars and northern lights';

  const count = 1400, at = new Float32Array(count * 3), size = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, y = 0.03 + 0.97 * Math.random() ** 1.3, r = Math.sqrt(1 - y * y);
    at.set([Math.cos(a) * r * 900, y * 900, Math.sin(a) * r * 900], i * 3);
    size[i] = 1 + 3 * Math.random() ** 4;
  }
  const stars = new THREE.BufferGeometry();
  stars.setAttribute('position', new THREE.BufferAttribute(at, 3));
  stars.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const night = { value: 0 }, beat = { value: 0 };
  sky.add(new THREE.Points(stars, noOutline(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: skyTime, uNight: night },
    vertexShader: `attribute float aSize; uniform float uTime; varying float vGlow;
      void main() { vGlow = 0.6 + 0.4 * sin(uTime * (1.0 + aSize) + position.x);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * 1.6; }`,
    fragmentShader: `uniform float uNight; varying float vGlow;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.85, 0.92, 1.0) * vGlow * 1.6, smoothstep(0.5, 0.1, d) * uNight); }`,
  }))));
  // curtains of light, waving over the range; they pick up the music's beat
  for (let i = 0; i < 3; i++) {
    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(560 + 70 * i, 560 + 70 * i, 260, 160, 1, true, 0.4 + i * 1.7, 2.6), noOutline(new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: skyTime, uNight: night, uBeat: beat, uSeed: { value: i * 7.3 }, uA: { value: C(['#1bffb0', '#38d5ff', '#b06bff'][i]) }, uB: { value: C(['#6a5bff', '#d04bff', '#ff5fa8'][i]) } },
      vertexShader: `uniform float uTime, uSeed; varying vec2 vUv;
        void main() { vUv = uv; vec3 p = position; float w = sin(uv.x * 14.0 + uTime * 0.25 + uSeed) + 0.5 * sin(uv.x * 31.0 - uTime * 0.4);
          p.xz *= 1.0 + 0.07 * w; p.y += 230.0 + 24.0 * sin(uv.x * 9.0 + uTime * 0.2 + uSeed);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uTime, uNight, uSeed, uBeat; uniform vec3 uA, uB; varying vec2 vUv;
        void main() { float rays = 0.55 + 0.45 * sin(vUv.x * 160.0 + 6.0 * sin(vUv.x * 21.0 + uTime * 0.3) + uSeed);
          float body = pow(max(1.0 - vUv.y, 0.0), 1.6) * smoothstep(0.0, 0.14, vUv.y) * smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
          gl_FragColor = vec4(mix(uA, uB, vUv.y * 1.3), body * rays * uNight * (0.5 + 0.35 * uBeat)); }`,
    })));
    curtain.frustumCulled = false;
    sky.add(curtain);
  }
  scene.add(sky);

  let now = -1;
  return {
    sky, beat,
    // extra: more light from all round, for the bonus levels
    set(k, extra = 0) {
      fill.intensity = 1.6 + 0.5 * k + extra;
      if (Math.abs(k - now) < 1e-4) return;
      now = k;
      for (const [value, a, b] of pairs) value.lerpColors(a, b, k);
      for (const [value, a, b] of lights) value.lerpColors(a, b, k);
      sun.intensity = 2.3 - 0.9 * k;
      scene.fog.color.copy(uniforms.uHorizon.value);
      night.value = 0.25 + 0.75 * k;
    },
    update(camera) { sky.position.copy(camera.position); },
    get value() { return now; },
  };
}
