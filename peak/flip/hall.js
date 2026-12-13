import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon } from '../look/look.js';

const ink = '#343558', cream = '#fff1cb', gold = '#ffae29', red = '#eb4642', teal = '#1eb6aa';
const blue = '#576bd5', mint = '#85efcb';
export const edge = 12;
export const stairs = { run:6, rise:2.4, half:2, steps:12 };
export const roofZ = -2*edge-stairs.run;

// Four deliberate opening links, with shorter lines branching into each gathering.
const layout = [
  ['desk',0,3.8,0], ['desk',0,0,0], ['desk',0,-3.8,0], ['desk',0,-7.6,0],
  ['lan',-9,-8.6,27], ['lan',-5.7,-9.6,5], ['lan',-3.5,-6.7,-36],
  ['lan',-6.3,-4.5,-18], ['lan',-9.6,-5.1,69],
  ['studio',4,-8.8,18], ['studio',8.4,-8.4,-22], ['studio',9.5,-4.4,-67],
  ['studio',5.7,-4.6,14],
  ['cafe',-9.7,-0.6,16], ['cafe',-6.5,-0.9,-28], ['cafe',-3.9,1.3,-15],
  ['cafe',-4.1,4.6,22], ['cafe',-7.5,5.9,-11], ['cafe',-9.7,3.1,45],
  ['buffet',4.1,3.8,3], ['buffet',8.4,2.1,40], ['buffet',8.3,6.6,-30],
  ['buffet',4.9,9.3,-42], ['cafe',-4.1,9.3,30], ['studio',-0.1,8.5,8],
];

// Three lines across the dance floor, flanked by the bar and listening booths.
const party = [
  ['cafe',0,7.6,0], ['desk',0,3.8,0], ['desk',0,0,0], ['studio',0,-4,0],
  ['studio',0,-8.6,0], ['studio',-4,-8,17], ['studio',4,-8,-17],
  ['lan',-4.1,-3,27], ['lan',4.1,-3,-27],
  ['cafe',-4.8,1,0], ['cafe',4.8,1,0], ['cafe',-5.5,5,0], ['cafe',5.5,5,0],
  ['buffet',-9,-5,82], ['buffet',-9,5,98],
  ['desk',9,-4,65], ['desk',9,2,114],
];

const styles = {
  desk:   { width:2.1, depth:1.24, mass:8, trim:teal, top:cream },
  lan:    { width:2.35, depth:1.12, mass:10, trim:'#9168f5', top:ink },
  studio: { width:2.55, depth:1.38, mass:12, trim:red, top:'#edaa65' },
  cafe:   { width:1.66, depth:1.66, mass:4, trim:teal, top:cream, round:true },
  buffet: { width:2.7, depth:1.18, mass:17, trim:gold, top:'#f56c54' },
};

// Omit depth for a circular part.
function model(parts) {
  const geo = mergeGeometries(parts.map(([color,x,y,z,w,h,d]) => {
    const g = d ? new THREE.BoxGeometry(w,h,d) : new THREE.CylinderGeometry(w/2,w/2,h,20);
    g.translate(x,y,z);
    const c = new THREE.Color(color);
    g.setAttribute('color',new THREE.Float32BufferAttribute(Array(g.attributes.position.count).fill(c.toArray()).flat(),3));
    return g;
  }));
  const mesh = new THREE.Mesh(geo,toon('white',{ vertexColors:true }));
  mesh.receiveShadow = mesh.castShadow = true;
  return mesh;
}

const mug = [[red,0,0.14,0,0.23,0.28],[cream,0,0.27,0,0.24,0.05],
  ['#622f23',0,0.3,0,0.19,0.015],[red,0.14,0.15,0,0.1,0.12,0.06]];
const laptop = [[ink,0,0.025,0,0.75,0.055,0.46],[ink,0,0.28,-0.2,0.75,0.48,0.055],
  ['#55d8ee',0,0.28,-0.167,0.66,0.39,0.015],[cream,0,0.28,-0.156,0.12,0.12,0.01],
  ['#aaaace',0,0.06,-0.02,0.63,0.02,0.19]];
const notes = [[blue,0,0.037,0,0.38,0.07,0.49],[cream,0,0.08,0,0.26,0.02,0.11]];
const mic = [[ink,0,0.03,0,0.36,0.06],[ink,0,0.28,0,0.055,0.5],
  [red,0,0.54,0,0.29,0.36],[cream,0,0.61,0,0.3,0.05],[ink,0,0.38,0,0.31,0.06]];
const mixer = [[ink,0,0.09,0,0.83,0.18,0.61]];
for (let i=0; i<5; i++) mixer.push([cream,i*0.15-0.3,0.19,0.08,0.025,0.02,0.31],
  [i%2 ? red : mint,i*0.15-0.3,0.22,0.18-i*0.06,0.11,0.05,0.08],[gold,i*0.15-0.3,0.21,-0.17,0.08,0.08]);
const monitor = [[ink,0,0.23,0,0.19,0.46,0.12],[ink,0,0.54,0,1.12,0.67,0.14],
  [blue,0,0.54,0.08,1.02,0.57,0.04],[mint,-0.3,0.58,0.11,0.23,0.07,0.025],
  [cream,0.12,0.42,0.11,0.45,0.06,0.025]];
const tower = [[ink,0,0.36,0,0.39,0.72,0.52],[teal,0,0.37,0.27,0.29,0.61,0.025],
  [mint,0,0.43,0.29,0.2,0.2,0.03],[red,0,0.15,0.29,0.1,0.06,0.03]];
const cake = [[cream,0,0.03,0,0.52,0.06],['#ac552c',0,0.15,0,0.39,0.2],
  ['#ff98ba',0,0.26,0,0.42,0.08],[red,0,0.34,0,0.13,0.12]];
const pizza = [[gold,0,0.06,0,0.95,0.12],[cream,0,0.125,0,0.83,0.04]];
for (let i=0;i<6;i++) pizza.push([red,0.27*Math.cos(i*1.047),0.16,0.27*Math.sin(i*1.047),0.14,0.035]);
const bottle = [[teal,0,0.24,0,0.27,0.48],[cream,0,0.26,0,0.28,0.17],
  [teal,0,0.53,0,0.12,0.16],[red,0,0.62,0,0.15,0.06]];
const settings = {
  desk:[[laptop,0,0],[mug,0.72,-0.21],[notes,-0.67,0.1]],
  lan:[[monitor,-0.17,-0.2],[tower,0.84,0],[mug,-0.85,0.2]],
  cafe:[[cake,0,-0.21],[mug,0.4,0.17],[mug,-0.4,0.17]],
  studio:[[mixer,0,0],[mic,0.88,-0.12],[mic,-0.88,0.12]],
  buffet:[[pizza,0,0],[bottle,0.97,-0.16],[cake,-0.91,0.11]],
};
const alternate = {
  desk:[[laptop,0,0],[bottle,-0.77,-0.2],[notes,0.68,0.17]],
  lan:[[monitor,0.18,-0.21],[tower,-0.85,0],[bottle,0.9,0.21]],
  cafe:[[bottle,0,-0.36],[notes,-0.31,0.18],[mug,0.4,0.12]],
  studio:[[laptop,-0.1,0],[mic,0.88,0.08],[mug,-0.93,-0.17]],
  buffet:[[pizza,0,0],[mug,0.85,0.1],[bottle,-0.88,-0.1]],
};

export function hall(scene,upper=false) {
  const floor = upper ? stairs.rise : 0;
  return (upper ? party : layout).map(([kind,x,localZ,degrees],i) => {
    const z = localZ+(upper ? roofZ : 0);
    const { width,depth,mass,trim,top,round } = styles[kind];
    const parts = [[trim,0,0,0,width,0.16,round ? null : depth],
      [top,0,0.083,0,width-0.12,0.02,round ? null : depth-0.12]];
    const legs = [];
    if (round) {
      parts.push([ink,0,-0.46,0,0.18,0.76],[trim,0,-0.84,0,0.78,0.12]);
    } else {
      parts.push([ink,0,-0.13,0,width-0.23,0.12,depth-0.2]);
      for (const a of [-1,1]) for (const b of [-1,1]) {
        const lx = a*(width/2-0.17), lz = b*(depth/2-0.17);
        legs.push([lx,lz]);
        parts.push([ink,lx,-0.5,lz,0.115,0.8,0.115],[trim,lx,-0.83,lz,0.14,0.14,0.14]);
      }
    }
    if (kind==='buffet') for (let i=-3;i<=3;i++)
      parts.push([cream,i*0.4,0.098,0,0.15,0.01,depth-0.13]);
    const mesh = model(parts);
    const places = (i%2 ? alternate : settings)[kind];
    const props = places.map(([geometry]) => model(geometry));
    mesh.add(...props);
    scene.add(mesh);
    const yaw = THREE.MathUtils.degToRad(degrees);
    return { mesh, props, places, x, z, floor, kind, yaw, legs, width, depth, mass, round, cos:Math.cos(yaw), sin:Math.sin(yaw) };
  });
}

export function resetTable(t) {
  t.flight = null;
  t.mesh.visible = true;
  t.mesh.position.set(t.x,t.floor+0.9,t.z);
  t.mesh.rotation.set(0,t.yaw,0);
  t.mesh.scale.setScalar(1);
  t.props.forEach((p,i) => {
    t.mesh.add(p);
    p.visible = true;
    const [,x,z] = t.places[i];
    p.rotation.set(0,0,0);
    p.position.set(x,0.104,z);
  });
}
