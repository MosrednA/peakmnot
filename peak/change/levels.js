// What the bonus levels (bonus.js) look like: the coin tunnel that bends away into the dark, and the platform: in
// the stockroom under the machine, or on its roof with the competition. show(bonus), then update(bonus, dt) once a frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noOutline, toon } from '../look/look.js';
import { loadMnot } from '../mnot/mnot.js';
import { ARENA, BONUS } from './table.js';
import { MOUTH, TUBE } from './bonus.js';
import { lightShow, NIGHT } from './machine.js';
import { INK, V, canMesh, fence, flipperMesh, glow, neon, neonBeat, neonTime, box, sign, write } from './neon.js';

const SEE = 170;
// how far the tube has bent away, `ahead` metres on
export const bend = (ahead, time) => { const d = ahead * ahead * 0.0011; return [d * Math.sin(time * 0.45), d * 0.7 * Math.cos(time * 0.33)]; };

export function buildTunnel() {
  const root = new THREE.Group();
  root.name = 'the coin tunnel';
  const uniforms = { uTime: neonTime, uBeat: neonBeat, uS: { value: 0 }, uBend: { value: new THREE.Vector2() }, uHurt: { value: 0 }, uSpeed: { value: 0 } };
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(TUBE.radius, TUBE.radius, SEE + 20, 48, 90, true).rotateX(Math.PI / 2).translate(0, 0, -SEE / 2 + 10), noOutline(new THREE.ShaderMaterial({
    side: THREE.BackSide, uniforms,
    vertexShader: `uniform vec2 uBend; varying vec3 vP; void main() { vP = position; vec3 p = position; float a = max(0.0, -p.z); p.xy += uBend * a * a * 0.0011; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uTime, uBeat, uS, uHurt, uSpeed; varying vec3 vP;
      void main() {
        float s = uS - vP.z, a = atan(vP.x, -vP.y) / 6.2832 + 0.5;
        vec2 cell = vec2(a * 24.0, s * 0.25), f = abs(fract(cell) - 0.5), id = floor(cell);
        float line = smoothstep(0.44, 0.5, max(f.x, f.y)), lamp = step(0.93, fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5));
        float ring = pow(max(0.5 + 0.5 * cos(s * 0.196 - uTime * 2.0), 0.0), 24.0), spiral = pow(max(0.5 + 0.5 * cos(6.2832 * (a * 3.0 + s * 0.012)), 0.0), 18.0);
        float w = smoothstep(0.4, 0.6, 0.5 + 0.5 * sin(s * 0.014));
        vec3 h = mix(vec3(1.0, 0.16, 0.55), vec3(0.1, 0.75, 1.0), w), h2 = mix(vec3(0.15, 0.9, 0.8), vec3(0.72, 0.3, 1.0), w);
        vec3 c = vec3(0.015, 0.012, 0.05) + h * line * (0.55 + 0.8 * uBeat) + h2 * (ring * 1.5 + spiral * 0.55) + h * lamp * (0.35 + 0.6 * uBeat);
        c = mix(c, vec3(1.6, 0.15, 0.1) * (0.3 + line), uHurt);
        c *= exp(vP.z * 0.013); gl_FragColor = vec4(c + h2 * 0.35 * smoothstep(60.0, 170.0, -vP.z), 1.0);
      }`,
  })));
  wall.frustumCulled = false;
  const end = new THREE.Mesh(new THREE.CircleGeometry(7, 40), glow('#fff3d0', 2.2));
  const coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.62, 0.62, 0.16, 20).rotateX(Math.PI / 2), toon('#ffcf4a', { emissive: '#a86a00', fog: false }), 90);
  coins.frustumCulled = false;
  const stripes = Object.assign(document.createElement('canvas'), { width: 256, height: 32 }), g = stripes.getContext('2d');
  for (let i = -1; i < 9; i++) { g.fillStyle = i % 2 ? '#ff2f4f' : '#fff3e0'; g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 32, 0); g.lineTo(i * 32 + 64, 32); g.lineTo(i * 32 + 32, 32); g.fill(); }
  const map = new THREE.CanvasTexture(stripes);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.repeat.set(5, 1);
  const barStuff = noOutline(new THREE.MeshBasicMaterial({ map, fog: false, color: new THREE.Color(1.35, 1.35, 1.35) }));
  const bars = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(undefined, barStuff); m.visible = false; m.gap = 0; root.add(m); return m; });
  // the post's sign, hanging in the tube: where this one goes
  const board = sign(5.4, 1.7, { scale: 90, bright: 1.6 });
  root.add(wall, end, coins, board);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let time = 0;
  const spot = (a, r, ahead, to) => { const [bx, by] = bend(ahead, time); return to.set(Math.sin(a) * r + bx, -Math.cos(a) * r + by, -ahead); };
  return { root, spot,
    show(bonus) {
      time = 0;
      board.paint((g, w, h) => { if (!bonus.post) return; g.fillStyle = '#6a3fd0'; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill(); g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke(); write(g, `${bonus.post} ↑`, w / 2, h * 0.54, Math.min(84, 640 / bonus.post.length), '#fff'); });
      const half = bonus.bars[0]?.half ?? 1;
      // a bar is most of a ring, standing in from the wall, open at the bottom (its gap)
      const geometry = new THREE.TorusGeometry(TUBE.radius - 1, 0.62, 8, 60, Math.PI * 2 - 2 * half);
      geometry.rotateZ(-Math.PI / 2 + half);
      for (const b of bars) b.geometry = geometry;
    },
    update(bonus, dt) {
      time += dt;
      uniforms.uS.value = bonus.s; uniforms.uHurt.value = Math.max(0, bonus.hurt - 0.3) * 1.4;
      uniforms.uBend.value.set(Math.sin(time * 0.45), 0.7 * Math.cos(time * 0.33));
      let n = 0;
      for (const c of bonus.coins) {
        const ahead = c.s - bonus.s;
        if (c.taken || ahead < -6 || ahead > SEE - 12 || n >= 90) continue;
        spot(c.a, TUBE.radius - 0.95, ahead, p);
        coins.setMatrixAt(n++, m.compose(p, q.setFromEuler(e.set(0, neonTime.value * 4 + c.s * 0.3, c.a, 'ZXY')), one));
      }
      coins.count = n;
      coins.instanceMatrix.needsUpdate = true;
      const near = bonus.bars.filter(b => b.s - bonus.s > -5 && b.s - bonus.s < SEE - 12);
      bars.forEach((mesh, i) => { const b = near[i]; mesh.visible = !!b; if (!b) return; const [bx, by] = bend(b.s - bonus.s, time); mesh.position.set(bx, by, bonus.s - b.s); mesh.rotation.z = b.gap; });
      const off = bonus.length * 0.62 - bonus.s, [sx, sy] = bend(off, time);
      board.visible = !!bonus.post && off > -6;
      board.position.set(sx, sy + 1.9, -off);
      const far = Math.min(SEE - 14, bonus.length - bonus.s), [bx, by] = bend(far, time);
      end.position.set(bx, by, -far);
      end.visible = far > 0;
    } };
}

export async function buildArena() {
  const root = new THREE.Group();
  root.name = 'the platform';
  const w = ARENA.width, back = ARENA.back, around = [[-w, 0], [-w, back - 2.5], [-w + 2.5, back], [w - 2.5, back], [w, back - 2.5], [w, 0]];
  const canvas = Object.assign(document.createElement('canvas'), { width: 896, height: 1472 }), g = canvas.getContext('2d');
  for (let i = 12; i > 0; i--) { g.strokeStyle = `hsl(${i * 28}, 90%, ${i % 2 ? 42 : 26}%)`; g.lineWidth = i % 2 ? 14 : 6; g.strokeRect(448 - i * 36, 560 - i * 44, i * 72, i * 88); }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const shape = new THREE.Shape(around.map(([x, y]) => new THREE.Vector2(x, y)));
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), toon(NIGHT, { outline: false }));
  floor.receiveShadow = true;
  const show = lightShow(map, [2 * w, back], [-w, 0]), lights = new THREE.Mesh(new THREE.ShapeGeometry(shape), show.material);
  lights.rotation.x = -Math.PI / 2;
  lights.position.y = 0.03;
  const blue = neon('#4aa8f0', { pulses: 3 });
  root.add(floor, lights, fence(around, { h1: 1.6, thick: 0.35, light: neon('#c08bff', { pulses: 9, speed: 1 }), color: '#2a2f6b' }),
    fence([[-w, 6.4], [-3.4, 4.46]], { h1: 1, light: blue }), fence([[w, 6.4], [3.4, 4.46]], { h1: 1, light: blue }),
    fence([[-w, ARENA.slope[0]], [-ARENA.slope[1], ARENA.belt], [ARENA.slope[1], ARENA.belt], [w, ARENA.slope[0]]], { h1: 0.7, light: neon('#22e0b8', { pulses: 12, speed: 3 }), color: '#164a4a' }),
    box(2 * w + 0.6, 1.2, back + 0.6, V(0, back / 2, -0.75), '#2b2f73'));
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.12, 8, 36).rotateX(Math.PI / 2), neon('#c08bff', { pulses: 4, speed: 2 }));
  mouth.position.copy(V(MOUTH.x, MOUTH.y, 0.05));
  const lid = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32).rotateX(-Math.PI / 2), noOutline(new THREE.MeshBasicMaterial({ color: '#0b0a26' })));
  lid.position.copy(V(MOUTH.x, MOUTH.y, 0.045));
  root.add(mouth, lid);

  // under the machine: the stockroom's four walls, shelves full of stock and lamps on cables
  const room = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(44, 34, 62), toon('#a8705c', { outline: false, side: THREE.BackSide, emissive: '#2c1622' }));
  walls.position.set(0, 10, -7);
  const planks = [], stock = [];
  for (const side of [-1, 1]) for (let level = 0; level < 5; level++) {
    planks.push(new THREE.BoxGeometry(4, 0.3, 44).translate(side * 17.5, -4 + level * 4.2, -14));
    for (let i = 0; i < 17; i++) stock.push([side * 16.6, -3.8 + level * 4.2, 6 - i * 2.4]);
  }
  for (let level = 0; level < 5; level++) {
    planks.push(new THREE.BoxGeometry(34, 0.3, 4).translate(0, -4 + level * 4.2, -34.5));
    for (let i = 0; i < 13; i++) stock.push([-14.4 + i * 2.4, -3.8 + level * 4.2, -33.6]);
  }
  const shelf = new THREE.Mesh(mergeGeometries(planks), toon('#8a5f3c'));
  const tins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.85, 0.85, 2.3, 16).translate(0, 1.3, 0), toon('#ffffff', { emissive: '#222038' }), stock.length), at = new THREE.Matrix4(), tint = new THREE.Color();
  stock.forEach((p, i) => { tins.setMatrixAt(i, at.makeTranslation(...p)); tins.setColorAt(i, tint.set(['#e23b2e', '#ffb52e', '#22a98f', '#4aa8f0', '#c08bff', '#ff4f8b'][(i * 7 + (i >> 3)) % 6])); });
  tins.frustumCulled = false;
  const lamps = [[-9, -4], [9, -4], [-9, -22], [9, -22]].map(([x, z]) => {
    const lamp = new THREE.Group(), shade = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.3, 20, 1, true), toon('#22a98f', { side: THREE.DoubleSide })), bulb = new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), glow('#ffe2a0', 2.4));
    shade.position.y = -12; bulb.position.y = -12.4;
    lamp.add(box(0.08, 12, 0.08, new THREE.Vector3(0, -6, 0), INK), shade, bulb);
    lamp.position.set(x, 26, z);
    room.add(lamp);
    return lamp;
  });
  // the lamps' light on the floor
  const puddle = new THREE.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 128, height: 128 })), pg = puddle.image.getContext('2d'), fade = pg.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, '#ffcf8a'); fade.addColorStop(0.5, '#a0602c'); fade.addColorStop(1, '#000');
  pg.fillStyle = fade; pg.fillRect(0, 0, 128, 128);
  for (const x of [-11, 11]) for (const z of [2, -12, -26]) {
    const spot = new THREE.Mesh(new THREE.PlaneGeometry(15, 15).rotateX(-Math.PI / 2), noOutline(new THREE.MeshBasicMaterial({ map: puddle, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 })));
    spot.position.set(x, -6.9, z);
    room.add(spot);
  }
  const poster = sign(13, 3.4, { scale: 50, bright: 1.4 });
  poster.paint((g, w, h) => { g.fillStyle = '#ffc23d'; g.beginPath(); g.roundRect(0, 0, w, h, 14); g.fill(); write(g, 'DAYS WITHOUT INCIDENT', w * 0.4, h / 2, 46, INK); write(g, '0', w * 0.9, h * 0.53, 130, '#e23b2e'); });
  poster.position.set(0, 20.2, -37.4);
  room.add(walls, shelf, tins, poster);

  // on the machine's roof: legs down to it, and the rival's own banner
  const roof = new THREE.Group();
  for (const x of [-6, 6]) for (const y of [9.5, 13.5]) roof.add(box(0.7, 4, 0.7, V(x, y, -3), '#39478f'));
  roof.add(box(27, 1.6, 30, V(0, 11, -2.6), '#22a98f'), box(27.6, 0.5, 30.6, V(0, 11, -3.5), INK));
  const fans = [[-10.6, 6], [10.6, 6], [-10.6, 17], [10.6, 17]].map(([x, y]) => {   // the cooling, hard at work
    const fan = new THREE.Group();
    for (let i = 0; i < 4; i++) { const blade = box(3, 0.1, 0.7, new THREE.Vector3(0, 0, 0), '#dfe4ee'); blade.rotation.y = i * Math.PI / 4; fan.add(blade); }
    fan.position.copy(V(x, y, 1.25));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.12, 8, 30).rotateX(Math.PI / 2), neon('#4aa8f0', { pulses: 3 }));
    rim.position.copy(V(x, y, 1.3));
    roof.add(box(4.2, 2.9, 4.2, V(x, y, -0.35), '#39478f'), fan, rim);
    return fan;
  });
  const banner = sign(12, 2.6, { scale: 60, bright: 1.5 });
  banner.paint((g, w, h) => { g.fillStyle = '#c9d3e6'; g.beginPath(); g.roundRect(0, 0, w, h, 20); g.fill(); write(g, 'NOW WITH ZERO MNOT', w / 2, h * 0.54, 62, '#33448a'); });
  banner.position.copy(V(0, back + 0.6, 4.4));
  for (const x of [-5.4, 5.4]) roof.add(box(0.25, 5, 0.25, V(x, back + 0.8, 2), INK));
  roof.add(banner);
  root.add(room, roof);

  const flippers = BONUS.flippers.map(f => { const mesh = flipperMesh(f); root.add(mesh); return mesh; });
  const words = ['BETA', 'OLD', 'V1', 'EOL', 'LTS', 'RC2'];
  const pool = Array.from({ length: 34 }, () => null);
  const cans = new THREE.Group();
  root.add(cans);

  // Diet Mnot: the same can, silver, much bigger, not amused
  const rival = await loadMnot(), foe = new THREE.Group();
  rival.model.traverse(o => { const c = o.material?.color; if (c && c.r > 0.45 && c.g < 0.3 && c.b < 0.3) c.set('#b9c8ea'); if (o.material?.userData.outlineParameters?.thickness) o.material.userData.outlineParameters.thickness = 0.003; });
  rival.root.scale.setScalar(4.4);
  foe.add(rival.root);
  const brow = toon('#2b3352'), brows = [-1, 1].map(side => { const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.3), brow); b.position.set(side * 1.15, 6, 1.75); b.rotation.z = side * 0.42; foe.add(b); return b; });
  const shield = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.12, 8, 48).rotateX(Math.PI / 2), neon('#ff3d6e', { pulses: 5, speed: 2 }));
  shield.position.y = 0.2;
  foe.add(shield);
  root.add(foe);
  let time = 0, gone = 0;

  return { root, ripple: show.ripple, foe, brows,
    show(bonus) {
      time = gone = 0;
      room.visible = bonus.kind === 'stockroom';
      roof.visible = !room.visible;
      cans.clear();
      bonus.field.bumpers.forEach((b, i) => {
        if (b.boss) return;
        const mesh = canMesh(b.r, bonus.kind === 'boss' ? 'DIET' : words[i % words.length], b.color, bonus.kind === 'boss');
        cans.add(mesh);
        pool[i] = mesh;
      });
      foe.visible = bonus.kind === 'boss';
      foe.scale.setScalar(1);
      rival.animator.play('Idle', 0);
    },
    update(bonus, dt) {
      time += dt;
      for (const f of fans) f.rotation.y += 9 * dt;
      lamps.forEach((l, i) => { l.rotation.z = 0.07 * Math.sin(time * 1.3 + i); });
      bonus.field.flippers.forEach((o, i) => { flippers[i].rotation.y = o.side < 0 ? o.angle : Math.PI - o.angle; });
      bonus.field.bumpers.forEach((b, i) => {
        if (b.boss) {
          foe.position.copy(V(b.x, b.y, 0));
          if (b.gone) { gone += dt; foe.scale.setScalar(Math.max(0.001, 1 - gone / 0.9)); foe.rotation.y += 22 * dt; foe.position.y = gone * 9; return; }
          foe.scale.set(1 + 0.16 * b.glow, 1 - 0.2 * b.glow, 1 + 0.16 * b.glow);
          foe.rotation.set(0.12, 0.35 * Math.sin(time * 1.3), 0.08 * Math.sin(time * 5) + 0.3 * b.glow * Math.sin(time * 50));
          rival.animator.play(b.glow > 0.05 ? 'Fall' : bonus.anger > 0.5 ? 'TapFoot' : 'Idle', 0.15);
          if (rival.animator.finished) rival.animator.play('TapFoot', 0.1, { restart: true });
          rival.animator.update(dt * (1 + bonus.anger));
          shield.material.uniforms.uHot.value = b.glow * 2 + bonus.anger;
          return;
        }
        const mesh = pool[i];
        mesh.visible = !b.gone;
        mesh.position.copy(V(b.x, b.y, 0));
        mesh.rotation.y = bonus.kind === 'boss' ? time * 5 : 0.25 * Math.sin(time * 1.5 + i);
        mesh.scale.setScalar(b.r * (1 + 0.2 * b.glow) * Math.min(1, 0.2 + time * 2.5 - i * 0.03 > 0 ? Math.min(1, Math.max(0.01, time * 2.5 - i * 0.03)) : 0.01));
      });
    } };
}
