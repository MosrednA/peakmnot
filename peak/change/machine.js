// The machine, built from the table's numbers (table.js) with the bricks in neon.js: the playfield (floor.js), its face
// (vendor.js), the walls, the glass mezzanine, the rails, the spiral that launches Mnot, the display at the back, and the rock it
// stands on. In the table's own metres: x across, height up, the far end towards -z. update(round, dt) once a frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, noOutline } from '../look/look.js';
import { ARCH, GUIDES, LANE, MAIN, MEZZ, MID, RAILS, SIDE, SLINGS, TOP, mouthWalls } from './table.js';
import { SWEET } from './round.js';
import { buildFloor } from './floor.js';
import { buildVendor } from './vendor.js';
import { CREAM, GOLD, INK, RED, TEAL, V, box, canMesh, coinMesh, euro, fence, flipperMesh, glow, neon, neonBeat, neonTime, railMesh, sign, tube, write } from './neon.js';

const END = 50;                                    // where the back wall with the display stands
export const NIGHT = '#1a1f4d';

// ------------------------------------------------------------------ a bonus level's lit floor (the table's own is floor.js)

const RIPPLES = 8;
export function lightShow(map, [wide, deep], [x0, y0]) {
  const ripples = Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -9, 0)), colors = ripples.map(() => new THREE.Color());
  let next = 0;
  const material = noOutline(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uMap: { value: map }, uTime: neonTime, uBeat: neonBeat, uRipples: { value: ripples }, uColors: { value: colors }, uFrenzy: { value: 0 }, uSize: { value: new THREE.Vector4(wide, deep, x0, y0) } },
    vertexShader: `uniform vec4 uSize; varying vec2 vAt; varying vec2 vUv2;
      void main() { vAt = position.xy; vUv2 = (position.xy - uSize.zw) / uSize.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uTime, uBeat, uFrenzy; uniform vec4 uRipples[${RIPPLES}]; uniform vec3 uColors[${RIPPLES}]; varying vec2 vAt, vUv2;
      vec3 hue(float h) { return 0.5 + 0.5 * cos(6.283 * (h + vec3(0.0, 0.67, 0.33))); }
      void main() {
        vec3 art = texture2D(uMap, vUv2).rgb;
        float wave = 0.62 + 0.38 * sin(vAt.y * 1.5 - uTime * 5.0) + 0.3 * uBeat;
        vec3 c = art * wave * (1.0 + 0.8 * uFrenzy);
        vec2 cell = abs(fract(vAt) - 0.5); float grid = smoothstep(0.47, 0.5, max(cell.x, cell.y));
        c += vec3(0.10, 0.16, 0.42) * grid * (0.35 + 0.5 * uBeat);
        for (int i = 0; i < ${RIPPLES}; i++) {
          float age = uTime - uRipples[i].z; if (age < 0.0 || age > 1.3) continue;
          float d = abs(length(vAt - uRipples[i].xy) - age * 13.0);
          float hit = exp(-d * 1.7) * (1.0 - age / 1.3) * uRipples[i].w;
          c += uColors[i] * hit * (0.5 + 1.8 * grid + 1.2 * dot(art, vec3(0.33)));
        }
        c += hue(vAt.y * 0.05 - uTime * 0.7 + 0.1 * sin(vAt.x)) * uFrenzy * (0.07 + 0.5 * grid);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  return { material, ripple(x, y, color, power = 1) {
    ripples[next].set(x, y, neonTime.value, power);
    colors[next].set(color);
    next = (next + 1) % RIPPLES;
  } };
}

// ------------------------------------------------------------------ the big display

function bigScreen(w, h) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 384, height: 160 }), g = canvas.getContext('2d', { willReadFrequently: false });
  const map = new THREE.CanvasTexture(canvas);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), noOutline(new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uTime: neonTime, uBeat: neonBeat },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uTime; varying vec2 vUv;
      void main() { vec2 n = vec2(192.0, 80.0), cell = (floor(vUv * n) + 0.5) / n; vec3 c = texture2D(uMap, cell).rgb;
        float dot_ = smoothstep(0.52, 0.3, length(fract(vUv * n) - 0.5)); float roll = 0.9 + 0.1 * sin(vUv.y * 40.0 - uTime * 7.0);
        gl_FragColor = vec4(vec3(0.012, 0.014, 0.05) + pow(max(c, 0.0), vec3(1.6)) * 2.3 * dot_ * roll, 1.0); }`,
  })));
  return { mesh, g, w: 384, h: 160, flush: () => { map.needsUpdate = true; } };
}

// ------------------------------------------------------------------ all of it

export function buildMachine() {
  const root = new THREE.Group();
  root.name = 'the machine';
  const field = new THREE.Shape([[-SIDE, 0.4], [SIDE, 0.4], ...ARCH].map(([x, y]) => new THREE.Vector2(x, y)));
  const slotHole = new THREE.Path().absarc(MAIN.slot.x, MAIN.slot.y, MAIN.slot.r, 0, Math.PI * 2);
  field.holes.push(slotHole);
  const show = buildFloor(field);
  root.add(show.ground, show.lights);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(MAIN.slot.r, 0.4, 3, 24, 1, true), noOutline(new THREE.MeshBasicMaterial({ color: '#3c1a78', side: THREE.BackSide })));
  hole.position.copy(V(MAIN.slot.x, MAIN.slot.y, -1.5));
  const lip = new THREE.Mesh(new THREE.TorusGeometry(MAIN.slot.r + 0.08, 0.1, 8, 32).rotateX(Math.PI / 2), neon('#c08bff', { pulses: 4, speed: 1.4 }));
  lip.position.copy(V(MAIN.slot.x, MAIN.slot.y, 0.06));
  root.add(hole, lip);

  // the walls
  const edge = { side: neon('#22e0b8', { pulses: 5, speed: 0.7 }), arch: neon('#ff4f8b', { pulses: 8, speed: 0.7 }), guide: neon('#4aa8f0', { pulses: 2 }), sling: neon('#ff3d6e', { pulses: 2, speed: 2 }) };
  root.add(fence([[-SIDE - 0.2, 0], [-SIDE - 0.2, TOP.spring]], { h1: 1.5, thick: 0.4, light: edge.side, color: '#2a2f6b' }),
    fence([[SIDE + 0.2, TOP.spring], [SIDE + 0.2, 0]], { h1: 1.5, thick: 0.4, light: edge.side, color: '#2a2f6b' }),
    fence(ARCH.map(([x, y]) => [x * 1.025, TOP.spring + (y - TOP.spring) * 1.025]), { h1: 1.5, thick: 0.4, light: edge.arch, color: '#2a2f6b' }),
    fence([[SIDE, 20.2], [LANE.x, LANE.top], [LANE.x, 0.4]], { h1: 1.1, light: edge.guide }), fence([[SIDE, 23.9], [8.65, 22.55]], { h1: 1.1, light: edge.guide }),
    ...GUIDES.map(g => fence(g, { h1: 0.9, light: edge.guide })), fence([[-7.32, 25.7], [-7.32, 29.3]], { h1: 1, light: neon('#ffb52e', { pulses: 2 }) }));
  const mouths = RAILS.filter(r => r.mouth && r.id !== 'scenic').map(r => {
    const light = neon(r.color, { pulses: 2, speed: 1.5 });
    root.add(...mouthWalls(r).slice(0, 2).map(w => fence(w, { h1: 1, light })));
    return light;
  });
  const slings = SLINGS.map(points => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false }).rotateX(-Math.PI / 2), toon('#3b2a7a'));
    const rim = tube([...points].map(([x, y]) => V(x, y, 0.96)), 0.11, neon('#ff3d6e', { pulses: 3, speed: 2 }), 40, true);
    root.add(mesh, rim);
    return rim;
  });

  // upstairs: a glass floor on thin posts, open at the front
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(MEZZ.right - MEZZ.left, MEZZ.back - MEZZ.front).rotateX(-Math.PI / 2),
    noOutline(new THREE.MeshBasicMaterial({ color: '#58c7ff', transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide })));
  glass.position.copy(V(MID, (MEZZ.back + MEZZ.front) / 2, MEZZ.h - 0.03));
  const blue = neon('#58c7ff', { pulses: 3 }), around = [[MEZZ.left, MEZZ.front], [MEZZ.left, MEZZ.back], [MEZZ.right, MEZZ.back], [MEZZ.right, MEZZ.front]];
  root.add(glass, fence(around, { h0: MEZZ.h, base: MEZZ.h - 0.1, h1: MEZZ.h + 0.65, thick: 0.16, light: blue, color: '#39478f' }),
    fence([[MEZZ.left, 36.8], [MID - 2.95, 35.75]], { base: MEZZ.h, h1: MEZZ.h + 0.7, light: blue }), fence([[MEZZ.right, 36.8], [MID + 2.95, 35.75]], { base: MEZZ.h, h1: MEZZ.h + 0.7, light: blue }));
  for (const x of [MEZZ.left, MEZZ.right]) for (const y of [34.9, 43.4]) root.add(box(0.2, MEZZ.h, 0.2, V(x, y, MEZZ.h / 2), '#5965a8'));

  const rails = new Map(RAILS.filter(r => r.id !== 'lift').map(r => { const mesh = railMesh(r); root.add(mesh.group); return [r.id, mesh]; }));
  // the outside rail stands on struts going down into the clouds
  for (const share of [0.28, 0.42, 0.56, 0.7]) { const p = rails.get('scenic').at(share).p; root.add(box(0.22, 40, 0.22, new THREE.Vector3(p.x, p.y - 20.5, p.z), '#5965a8')); }

  const flippers = MAIN.flippers.map(f => { const mesh = flipperMesh(f); mesh.position.y = MAIN.layers[f.layer].h; root.add(mesh); return mesh; });
  const bumpers = MAIN.bumpers.map(b => { const mesh = canMesh(b.r, b.word, b.color); mesh.position.copy(V(b.x, b.y, MAIN.layers[b.layer].h)); root.add(mesh); return mesh; });
  const targets = MAIN.targets.map(t => {
    const along = [t.b[0] - t.a[0], t.b[1] - t.a[1]], w = Math.hypot(...along), group = new THREE.Group(), color = { mnot: '#ffb52e', jackpot: '#ff3d6e', kick: '#22e0b8', pin: '#8fd0ff' }[t.group];
    const face = sign(w * 0.92, 1.02, { scale: 90, bright: 1.7 });
    face.paint((g, cw, ch) => { g.fillStyle = color; g.beginPath(); g.roundRect(0, 0, cw, ch, 14); g.fill(); write(g, t.letter, cw / 2, ch * 0.55, ch * 0.85, INK); });
    face.position.set(0, 0.62, 0.17);
    group.add(box(w, 1.2, 0.28, new THREE.Vector3(0, 0.6, 0), CREAM), face);
    group.position.copy(V((t.a[0] + t.b[0]) / 2, (t.a[1] + t.b[1]) / 2, MAIN.layers[t.layer].h));
    group.rotation.y = Math.atan2(along[1], along[0]);
    root.add(group);
    return group;
  });

  // the launch: the vending spiral lying in its lane, and the lights that say how hard
  const coilCurve = new THREE.CatmullRomCurve3(Array.from({ length: 90 }, (_, i) => { const a = i / 89 * Math.PI * 14; return new THREE.Vector3(0.5 * Math.cos(a), 0.6 + 0.5 * Math.sin(a), i / 89); }));
  const spiral = new THREE.Mesh(new THREE.TubeGeometry(coilCurve, 260, 0.06, 6), toon('#cdd5ea'));
  const plate = box(1.05, 1.05, 0.14, V(LANE.mid, LANE.floor - 0.6, 0.6), RED);
  root.add(spiral, plate);
  const meter = Array.from({ length: 16 }, (_, i) => {
    const share = (i + 0.5) / 16, sweet = share >= SWEET[0] && share <= SWEET[1];
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 0.34), noOutline(new THREE.MeshBasicMaterial({ color: '#000' })));
    lamp.position.copy(V(LANE.mid, 4.2 + i * 0.7, 0.04));
    root.add(lamp);
    return { lamp, share, color: new THREE.Color(sweet ? '#c86bff' : share > SWEET[1] ? '#ff5a4a' : '#22e0b8'), sweet };
  });

  // the front: Vendor's face, with the way out for a mouth
  const vendor = buildVendor();
  const arrow = sign(4, 3, { scale: 60, bright: 1.8 });
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.copy(V(MID, 2.3, 0.06));
  arrow.paint((g, w, h) => { for (let i = 0; i < 3; i++) { g.strokeStyle = '#2dffc0'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.3, h * (0.12 + i * 0.27)); g.lineTo(w / 2, h * (0.3 + i * 0.27)); g.lineTo(w * 0.7, h * (0.12 + i * 0.27)); g.stroke(); } });
  root.add(vendor.root, arrow);

  // the cabinet, the back wall full of cans, and the display
  root.add(box(21.3, 6, 51, V(0, 25.2, -3.35), '#2b2f73'), box(21.5, 0.5, 51.2, V(0, 25.2, -6.2), TEAL));
  const cabinetSide = sign(34, 4.8, { scale: 36, bright: 1.5 });
  for (const side of [-1, 1]) {
    const art = side < 0 ? cabinetSide : cabinetSide.clone();
    art.rotation.y = side * Math.PI / 2;
    art.position.copy(V(side * 10.72, 24, -3.2));
    root.add(art);
  }
  cabinetSide.paint((g, w, h) => { write(g, 'EXACT CHANGE', w / 2, h * 0.53, h * 0.8, '#ff4f8b'); g.lineWidth = 5; g.strokeStyle = '#ffd1e0'; g.font = `700 ${h * 0.8}px Fredoka, sans-serif`; g.strokeText('EXACT CHANGE', w / 2, h * 0.53); });
  for (const x of [-9.6, 9.6]) for (const y of [2, 48]) root.add(box(1.1, 6, 1.1, V(x, y, -9.2), INK));
  root.add(box(24.4, 24, 2.4, V(0, END + 1.2, 7), TEAL), box(22.8, 9.9, 0.4, V(0, END - 0.1, 12.9), INK));
  const screen = bigScreen(21.8, 9.1);
  screen.mesh.position.copy(V(0, END - 0.35, 12.9));
  root.add(screen.mesh);
  const frame = neon('#ffb52e', { pulses: 10, speed: 1.2 });
  root.add(tube([[-11.4, 8], [-11.4, 17.8], [11.4, 17.8], [11.4, 8]].map(([x, h]) => V(x, END - 0.35, h)), 0.14, frame, 120, true));
  for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) {
    const c = canMesh(0.86, ['COLA', 'MATE', 'TEA', 'JAVA'][(i + row) % 4], ['#e23b2e', '#ffb52e', '#22a98f', '#4aa8f0', '#c08bff'][(i * 2 + row) % 5], false);
    c.position.copy(V(-9.8 + i * 2.45, END - 0.35, 1.2 + row * 3.3));
    root.add(c);
  }
  const cap = new THREE.Mesh(new THREE.CapsuleGeometry(1.4, 21.4, 6, 16).rotateZ(Math.PI / 2), toon('#dfe6ff'));
  cap.scale.y = 0.55;
  cap.position.copy(V(0, END + 1.2, 19.2));
  root.add(cap);

  // the rock it stands on: a flat top over the clouds, snow on it
  const rock = new THREE.CylinderGeometry(31, 14, 34, 16, 6), at = rock.attributes.position;
  for (let i = 0; i < at.count; i++) if (at.getY(i) < 16.9) { const k = 1 + 0.16 * Math.sin(i * 12.9) * Math.sin(i * 4.1); at.setX(i, at.getX(i) * k); at.setZ(i, at.getZ(i) * k); }
  const stone = new THREE.Mesh(rock.toNonIndexed(), toon('#6f6690', { outline: 'rock' }));
  stone.geometry.computeVertexNormals();
  const snow = new THREE.Mesh(new THREE.CylinderGeometry(31.4, 30, 1.6, 48), toon('#e6ecff'));
  stone.position.copy(V(3, 25, -29.4));
  snow.position.copy(V(3, 25, -12.6));
  snow.receiveShadow = true;
  root.add(stone, snow);

  // searchlights round the rock, sweeping the sky
  const beams = Array.from({ length: 6 }, (_, i) => {
    const color = ['#ff4f8b', '#22e0b8', '#4aa8f0', '#ffb52e', '#c08bff', '#7dffd4'][i], a = i / 6 * Math.PI * 2 + 0.4;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 0.5, 80, 20, 1, true).translate(0, 40, 0), noOutline(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(color) }, uBeat: neonBeat },
      vertexShader: 'varying float vUp; varying vec3 vN, vV; void main() { vUp = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 uColor; uniform float uBeat; varying float vUp; varying vec3 vN, vV; void main() { gl_FragColor = vec4(uColor, pow(max(1.0 - vUp, 0.0), 1.5) * pow(abs(dot(vN, vV)), 2.0) * (0.3 + 0.25 * uBeat)); }',
    })));
    beam.position.copy(V(3 + 26 * Math.cos(a), 29 + 23 * Math.sin(a), -11.8));
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.7, 1.2, 16), toon(INK));
    lamp.position.copy(beam.position);
    root.add(beam, lamp);
    return { beam, i };
  });

  // the tray's floor is a trapdoor, and under it the mouth of the pneumatic post
  const flaps = [-1, 1].map(side => {
    const hinge = new THREE.Group(), flap = box(3.42, 0.22, 4.3, new THREE.Vector3(-side * 1.71, 0, 0), '#39478f');
    const stripe = sign(3, 1, { scale: 60 });
    stripe.paint((g, w, h) => { for (let i = -2; i < 9; i++) { g.fillStyle = i % 2 ? '#ffc23d' : INK; g.beginPath(); g.moveTo(i * 30, 0); g.lineTo(i * 30 + 30, 0); g.lineTo(i * 30 + 60, h); g.lineTo(i * 30 + 30, h); g.fill(); } });
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(-side * 1.71, 0.12, 1.3);
    hinge.add(flap, stripe);
    hinge.position.copy(V(MID + side * 3.42, -2.45, -3.12));
    root.add(hinge);
    return { hinge, side };
  });
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 1.3, 7, 28, 1, true), noOutline(new THREE.MeshBasicMaterial({ color: '#0b0a26', side: THREE.BackSide })));
  pit.scale.z = 0.66;
  pit.position.copy(V(MID, -2.45, -6.8));
  root.add(pit);
  for (let i = 0; i < 3; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(2.75 - 0.55 * i, 0.09, 6, 36).rotateX(Math.PI / 2), neon('#c08bff', { pulses: 4, speed: 2 })); ring.scale.z = 0.66; ring.position.copy(V(MID, -2.45, -3.9 - 1.7 * i)); root.add(ring); }
  const returns = sign(4.6, 1.1, { scale: 80, bright: 1.5 });
  returns.paint((g, w, h) => { g.fillStyle = '#6a3fd0'; g.beginPath(); g.roundRect(0, 0, w, h, 18); g.fill(); write(g, 'RETURNS', w / 2, h * 0.54, 66, '#fff'); });
  returns.position.copy(V(MID, -4.9, -4.6));
  root.add(returns);

  // the post itself, a glass tube from the tray round the machine and up to the roof, with parcels in it
  const way = new THREE.CatmullRomCurve3([[MID, -2.45, -9], [2, -2.8, -10.4], [9.5, -2, -9.8], [13.6, 3, -7.5], [14, 16, -4], [13.8, 35, 0], [13.6, 49, 5], [13, 53, 13], [11.4, 53, 20], [9, 52.6, 22.4]].map(p => V(...p)));
  root.add(new THREE.Mesh(new THREE.TubeGeometry(way, 120, 1.05, 14), noOutline(new THREE.MeshBasicMaterial({ color: '#b9a6ff', transparent: true, opacity: 0.2, depthWrite: false }))));
  const hoops = new THREE.InstancedMesh(new THREE.TorusGeometry(1.1, 0.1, 6, 24), glow('#c08bff', 1.5), 32), hoop = new THREE.Matrix4(), turnTo = new THREE.Quaternion(), forward = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 32; i++) hoops.setMatrixAt(i, hoop.compose(way.getPointAt(i / 31), turnTo.setFromUnitVectors(forward, way.getTangentAt(i / 31)), one));
  hoops.frustumCulled = false;
  root.add(hoops);
  const parcels = ['#ff4f8b', '#ffb52e', '#22e0b8', '#4aa8f0'].map((color, i) => { const m = canMesh(0.55, ['COLA', 'MATE', 'TEA', 'JAVA'][i], color, false); root.add(m); return m; });
  const spout = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.1, 8, 28).rotateX(Math.PI / 2), neon('#c08bff', { pulses: 3, speed: 2 }));
  spout.position.copy(V(LANE.mid, LANE.floor, 0.05));
  root.add(spout);

  // the giant euro in the floor, turning
  const discs = MAIN.discs.map(d => {
    const mesh = new THREE.Group(), face = sign(2 * d.r - 0.2, 2 * d.r - 0.2, { scale: 90, bright: 1.25 }), rim = new THREE.Mesh(new THREE.TorusGeometry(d.r, 0.1, 8, 60).rotateX(Math.PI / 2), neon('#ffb52e', { pulses: 6, speed: 1 }));
    face.paint((g, w) => {
      const c = w / 2, circle = (r, color) => { g.fillStyle = color; g.beginPath(); g.arc(c, c, r * w, 0, 7); g.fill(); };
      circle(0.5, '#8a5a10'); circle(0.46, '#4a3208'); circle(0.34, '#8a5a10'); circle(0.325, '#5c3f0c');
      for (let i = 0; i < 12; i++) { g.save(); g.translate(c, c); g.rotate(i / 12 * Math.PI * 2); write(g, '★', 0, -0.4 * w, 0.085 * w, '#ffd76a'); g.restore(); }
      write(g, '€', c, c * 1.03, 0.5 * w, '#ffc23d');
    });
    face.rotation.x = -Math.PI / 2;
    face.position.y = 0.06;
    rim.position.y = 0.05;
    mesh.add(face, rim);
    mesh.position.copy(V(d.x, d.y, 0));
    root.add(mesh);
    return { mesh, rim };
  });

  // the kickers in the outer lanes and the turnstile
  const kickers = MAIN.kickers.map(k => { const mesh = box(k.x1 - k.x0 - 0.35, 0.8, 0.7, V((k.x0 + k.x1) / 2, k.y - 0.9, 0.4), '#39478f'), lamp = new THREE.Mesh(new THREE.BoxGeometry(k.x1 - k.x0 - 0.5, 0.14, 0.5), neon('#22e0b8', { pulses: 2, speed: 2 })); lamp.position.y = 0.45; mesh.add(lamp); root.add(mesh); return { mesh, lamp }; });
  const gates = MAIN.gates.map(k => {
    const mesh = new THREE.Group(), w = k.x1 - k.x0 - 0.25;
    for (const turn of [0, Math.PI]) { const f = sign(w, 1.3, { scale: 80, bright: 1.4 }); f.paint((g, cw, ch) => { g.fillStyle = turn ? '#22e0b8' : '#ffb52e'; g.beginPath(); g.roundRect(0, 0, cw, ch, 16); g.fill(); write(g, turn ? 'SPIN' : 'TAX', cw / 2, ch * 0.55, 74, INK); }); f.rotation.y = turn; f.position.z = turn ? -0.03 : 0.03; mesh.add(f); }
    mesh.position.copy(V((k.x0 + k.x1) / 2, k.y, 0.95));
    root.add(mesh);
    return mesh;
  });

  // a little wood round it, so it's clear how big this vending machine is
  const fir = mergeGeometries([new THREE.CylinderGeometry(0.16, 0.2, 0.8, 7).translate(0, 0.4, 0), ...[0, 1, 2].map(i => new THREE.ConeGeometry(1.15 - 0.3 * i, 1.5, 9).translate(0, 1.3 + 0.85 * i, 0))]);
  const wood = new THREE.InstancedMesh(fir, toon('#3f7f86'), 60), stand = new THREE.Vector3(), size = new THREE.Vector3();
  for (let i = 0; i < 60; i++) {
    const a = i * 2.4, r = 17.5 + 12 * ((i * 0.618) % 1);
    stand.copy(V(3 + r * Math.cos(a), 25 + r * Math.sin(a), -11.85));
    if (Math.abs(stand.x) < 12.5 && stand.z < 0.5 || stand.z > -1 && Math.abs(stand.x) < 14) stand.x += stand.x < 0 ? -13 : 13;
    if (Math.hypot(stand.x - 3, stand.z + 25) > 30) size.setScalar(0.001); else size.setScalar(0.75 + 0.6 * ((i * 0.37) % 1));
    wood.setMatrixAt(i, hoop.compose(stand, turnTo.identity(), size));
  }
  wood.frustumCulled = false;
  root.add(wood);

  const coins = [];
  let shown = '', time = 0, flash = { text: '', sub: '', left: 0, color: '#fff' };

  function display(round, dt) {
    flash.left -= dt;
    const { g, w, h } = screen, left = Math.ceil(round.hatch), blink = Math.floor(time * 4) % 2;
    const key = [round.state, round.sold, round.paid, left, round.tilt > 0, Math.floor(round.tips / 100), round.cans, flash.left > 0 ? flash.text + blink : '', round.rush > 0 ? blink : ''].join();
    if (key === shown) return;
    shown = key;
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const big = (a, b, color = '#7dffd4') => { let size = 78; g.font = `700 ${size}px Fredoka, sans-serif`; size *= Math.min(1, (w - 20) / g.measureText(a).width); write(g, a, w / 2, b ? 62 : 84, size, color); if (b) write(g, b, w / 2, 124, Math.min(32, 32 * (w - 20) / Math.max(1, g.measureText(b).width * 32 / size)), '#8fb8ff'); };
    if (flash.left > 0) big(flash.text, flash.sub, blink ? flash.color : '#ffffff');
    else if (round.state === 'over') big('SOLD OUT', 'Mostly of patience.', '#ff8f7d');
    else if (round.tilt > 0) big('DO NOT TILT', 'The sticker was quite clear.', '#ff8f7d');
    else if (round.open) { write(g, 'PAID!', 16, 50, 62, '#7dffd4', 'left'); write(g, `TIPS ${round.tips}`, 16, 120, 36, '#8fb8ff', 'left'); write(g, String(left), w - 16, 82, 130, left < 6 && blink ? '#ff8f7d' : '#ffd76a', 'right'); }
    else {
      write(g, round.sale.name, w / 2, 27, 30, '#8fb8ff');
      write(g, euro(round.due), w / 2, 92, 92, '#ffd76a');
      write(g, `OF ${euro(round.price)} TO PAY`, w / 2, 144, 22, '#7dffd4');
    }
    screen.flush();
  }

  function update(round, dt, party = false) {
    time += dt;
    const { field: f } = round;
    if (!coins.length) for (const c of round.coins) {
      const mesh = coinMesh(c.cents), rail = c.rail && rails.get(c.rail).at(c.s / RAILS.find(r => r.id === c.rail).length);
      if (rail) mesh.group.position.copy(rail.p).addScaledVector(rail.up, 1);
      else mesh.group.position.copy(V(c.x, c.y, MAIN.layers[c.layer].h + 0.85));
      root.add(mesh.group);
      coins.push(mesh);
    }
    round.coins.forEach((c, i) => {
      const mesh = coins[i], fits = round.fits(c), back = c.away > 0 ? Math.max(0, 1 - c.away / 0.3) : 1;
      if (fits !== mesh.fits) { mesh.fits = fits; mesh.paint(fits); mesh.rim.material = toon(fits ? GOLD : '#59608a'); mesh.halo.visible = fits; }
      mesh.group.visible = back > 0 && round.state !== 'over';
      mesh.group.scale.setScalar(Math.max(0.01, back) * (fits ? 1 + 0.06 * Math.sin(time * 5 + i) : 0.75));
      mesh.group.rotation.y = 0.7 * Math.sin(time * 2 + i * 1.3);
    });
    f.bumpers.forEach((b, i) => { const s = b.r * (1 + 0.25 * b.glow); bumpers[i].scale.set(s, b.r * (1 - 0.18 * b.glow), s); bumpers[i].ring.material.uniforms.uHot.value = b.glow * 1.6; bumpers[i].rotation.y = 0.4 * Math.sin(time + i); });
    f.flippers.forEach((o, i) => { flippers[i].rotation.y = o.side < 0 ? o.angle : Math.PI - o.angle; });
    f.targets.forEach((t, i) => { const m = targets[i], to = MAIN.layers[t.layer].h + (t.down ? -1.05 : 0); m.position.y += (to - m.position.y) * Math.min(1, 16 * dt); });
    slings.forEach((m, i) => { m.material.uniforms.uHot.value = f.slings[i] * 2; });
    for (const { beam, i } of beams) beam.rotation.set(0.38 * Math.sin(time * 0.6 + i * 1.9), 0, 0.42 * Math.sin(time * 0.47 + i * 2.6));
    for (const { hinge, side } of flaps) hinge.rotation.z += (side * (round.trap ? 1.75 : 0) - hinge.rotation.z) * Math.min(1, (round.trap ? 16 : 6) * dt);
    parcels.forEach((m, i) => { const k = (time * 0.055 + i * 0.27) % 1; m.position.copy(way.getPointAt(k)); m.rotation.set(time * 2 + i, time * 1.4, 0); });
    f.kickers.forEach((k, i) => { kickers[i].lamp.material.uniforms.uHot.value = k.armed ? 0.6 : -0.7; kickers[i].mesh.position.z = -(k.y - 0.9 + 3.5 * k.glow * k.glow); });
    f.discs.forEach((d, i) => { discs[i].mesh.rotation.y = d.angle; discs[i].rim.material.uniforms.uHot.value = f.balls.some(b => b.riding) ? 0.8 : 0; });
    f.gates.forEach((g, i) => { gates[i].rotation.x = -g.angle; });
    f.targets.forEach((t, i) => { if (t.group === 'kick') targets[i].scale.setScalar(f.kickers[t.side].armed ? 0.85 : 1 + 0.12 * Math.sin(time * 9)); });
    const lit = new Set(f.balls.filter(b => b.rail).map(b => b.rail.id));
    for (const [id, mesh] of rails) {
      const u = mesh.wires.uniforms, ball = f.balls.find(b => b.rail?.id === id && !b.wait);
      u.uHot.value += ((lit.has(id) && ball ? 0.22 : 0) + (round.rush > 0 ? 0.3 : 0) - u.uHot.value) * Math.min(1, 8 * dt);
      u.uHead.value = ball ? ball.s / ball.rail.length : -1;
    }
    for (const m of mouths) m.uniforms.uHot.value = 0.25 + 0.25 * Math.sin(time * 6);
    const press = 1.3 * round.charge, reach = LANE.floor - 0.65 - press;
    plate.position.z = -reach;
    spiral.position.copy(V(LANE.mid, reach, 0));
    spiral.scale.z = Math.max(0.2, reach - 0.1);
    for (const m of meter) m.lamp.material.color.copy(m.color).multiplyScalar(round.state !== 'lane' ? 0.12 : m.share < round.charge ? 2.2 : m.sweet ? 0.7 + 0.5 * Math.sin(time * 8) : 0.16);
    vendor.update(round, dt, party);
    arrow.visible = round.open;
    arrow.material.opacity = 0.6 + 0.4 * Math.sin(time * 9);
    show.update(round, dt);
    display(round, dt);
  }
  return { root, update, rails, vendor, floor: show, ripple: show.ripple, press: round => 1.3 * round.charge,
    say(text, sub = '', color = '#ff7db0', seconds = 1.8) { flash = { text, sub, color, left: seconds }; shown = ''; } };
}
