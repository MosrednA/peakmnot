import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon } from '../look/look.js';
import { edge, roofZ, stairs } from './hall.js';

const cream = '#fff4d7', navy = '#32365a', coral = '#f45241', gold = '#ffbc32', teal = '#16ada3';
const flags = [coral,gold,teal,cream,'#7471e1'];

function boards(upper) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext('2d');
  c.translate(1024,1024);
  c.scale(1024/edge,1024/edge);
  for (let i=0;i<32;i++) {
    const z = i*0.75-edge;
    c.fillStyle = ['#f4cd94','#f7d6a1','#f5d399','#f9dca8'][i%4];
    c.fillRect(-edge,z,24,0.75);
    c.fillStyle = '#d5a779';
    c.fillRect(-edge,z,24,0.022);
    for (let x=-edge+(i*3.4)%5;x<edge;x+=5) {
      c.fillRect(x,z,0.025,0.75);
      c.fillRect(x+0.07,z+0.14,0.04,0.04);
      c.fillRect(x+0.07,z+0.57,0.04,0.04);
    }
  }
  function rug(x,z,w,h,angle,r,color,label) {
    c.save();
    c.translate(x,z);
    c.rotate(angle);
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(-w/2,-h/2,w,h,r);
    c.fill();
    c.strokeStyle = cream;
    c.lineWidth = 0.065;
    c.beginPath();
    c.roundRect(-w/2+0.18,-h/2+0.18,w-0.36,h-0.36,r);
    c.stroke();
    c.setLineDash([0.11,0.105]);
    c.lineWidth = 0.043;
    c.strokeStyle = '#ffffffab';
    c.beginPath();
    c.roundRect(-w/2+0.32,-h/2+0.32,w-0.64,h-0.64,r);
    c.stroke();
    c.fillStyle = cream;
    c.font = '900 64px sans-serif';
    c.textAlign = 'center';
    c.scale(0.01,0.01);
    c.fillText(label,0,50*h-60);
    c.restore();
  }
  if (upper) {
    rug(0,-8.6,14,5.5,0,1.8,'#be418a','DJ BOOTH');
    rug(-9,0,4.6,17,0,2,'#147987','BAR');
    rug(9,0,4.6,14,0,2,'#ed8758','LOUNGE');
    rug(0,2,13,15,0,1,'#393665','AFTERPARTY');
    const tiles = ['#715fc3','#da5795','#41bac0','#716ada','#f19666'];
    for (let i=0;i<8;i++) for (let j=0;j<9;j++) {
      c.fillStyle = tiles[(i+2*j+Math.floor(i/3))%5];
      c.fillRect(-5.96+i*1.5,-4.95+j*1.5,1.42,1.42);
    }
  } else {
    rug(-6.75,-6.8,9,7.9,-0.09,1,'#6469b1','LAN PARTY');
    rug(6.7,-6.55,9,8.5,0.085,2,'#dd6855','ON AIR');
    rug(-6.65,2.9,9.25,9.25,0,4.6,'#39aba2','CAFÉ');
    rug(6.9,5.25,7.2,9.8,0.31,1,'#ec9950','PIZZA');
    rug(-0.2,8.95,4.65,3.8,-0.14,0.8,'#dc644e','MNOT');
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function painted(geo,color,x,y,z) {
  const rgb = new THREE.Color(color).toArray();
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.setAttribute('color',new THREE.Float32BufferAttribute(Array(g.attributes.position.count).fill(rgb).flat(),3));
  return g.translate(x,y,z);
}

function trimMesh(parts) {
  const trim = new THREE.Mesh(mergeGeometries(parts),toon('white',{vertexColors:true}));
  trim.castShadow = trim.receiveShadow = true;
  return trim;
}

export function terrace(scene,upper=false) {
  const deck = new THREE.Group();
  if (upper) deck.position.set(0,stairs.rise,roofZ);
  scene.add(deck);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(edge*2,edge*2),
    new THREE.MeshLambertMaterial({ map:boards(upper) }));
  floor.material.userData.outlineParameters = { visible:false };
  floor.rotation.x = -Math.PI/2;
  floor.receiveShadow = true;
  deck.add(floor);

  const parts = [];
  function paint(geo,color,x,y,z) {
    parts.push(painted(geo,color,x,y,z));
  }
  const block = (color,x,y,z,w,h,d) => paint(new THREE.BoxGeometry(w,h,d),color,x,y,z);
  block(navy,0,-0.52,0,24,1,24);
  block(teal,0,-0.21,0,24.08,0.2,24.08);
  for (let side=0;side<4;side++) {
    const along = (u,v) => side%2 ? [v,u] : [u,v];
    const end = side<2 ? -edge : edge;
    const entrance = side === (upper ? 2 : 0);
    for (let i=-12;i<=12;i+=4) {
      if (entrance && i===0) continue;
      const [x,z] = along(i,end);
      block(navy,x,0.48,z,0.105,1.14,0.105);
      block(gold,x,1.04,z,0.18,0.17,0.18);
    }
    for (let i=0;i<48;i++) {
      if (entrance && Math.abs(i*0.5-11.75)<stairs.half) continue;
      const [x,z] = along(i*0.5-11.75,end);
      const y = 0.96-0.32*Math.sin((i%8+0.5)*Math.PI/8);
      const flag = new THREE.ConeGeometry(0.27,0.46,3).rotateZ(Math.PI).rotateY(side%2 ? Math.PI/2 : 0);
      paint(flag,flags[i%5],x,y-0.19,z);
      block(navy,x,y,z,side%2 ? 0.035 : 0.51,0.036,side%2 ? 0.51 : 0.035);
    }
  }

  // The kiosk roofs and fir trees sit beyond the playable deck.
  for (const [x,color] of [[-7,'#6d64d5'],[7,coral]]) {
    block(navy,x,0,-13.7,5.6,2,2.8);
    block(color,x,0.5,-12.32,5.4,0.82,0.12);
    block(cream,x,1,-12.34,5.72,0.17,0.58);
    for (const s of [-1,1]) block(navy,x+s*2.6,2,-13,0.15,2.1,0.15);
    for (let i=-5;i<=5;i++) {
      const stripe = i%2 ? color : cream;
      paint(new THREE.BoxGeometry(0.54,0.12,3.3).rotateX(0.17),stripe,x+i*0.54,2.95,-13.6);
      block(stripe,x+i*0.54,2.49,-12,0.54,0.36,0.1);
    }
    for (let i=-4;i<=4;i++) {
      block(flags[(i+5)%5],x+i*0.49,1.31,-12.56,0.25,0.47,0.25);
      block(cream,x+i*0.49,1.59,-12.56,0.15,0.1,0.15);
    }
  }
  if (upper) {
    for (const x of [-6.4,6.4]) {
      block(navy,x,1.45,-11,1.55,2.9,1.25);
      for (const y of [0.8,2.1]) {
        paint(new THREE.CylinderGeometry(.61,.61,.12,16).rotateX(Math.PI/2),gold,x,y,-10.34);
        paint(new THREE.CylinderGeometry(.5,.5,.13,16).rotateX(Math.PI/2),navy,x,y,-10.29);
        paint(new THREE.SphereGeometry(.21,12,8),teal,x,y,-10.2);
      }
    }
    block(navy,0,3,-11,14,.22,.35);
    for (let i=-5;i<=5;i++) block(flags[(i+5)%5],i,2.78,-10.9,.65,.36,.48);
  }
  for (let i=upper ? 0 : 14;i<34;i++) {
    const x = i<14 ? -19+i*3 : (i%2 ? -1 : 1)*(14.6+1.5*Math.sin(i));
    const z = i<14 ? -17+Math.sin(i)*1.6 : -13+(i-14)*1.42;
    const h = 2+Math.cos(i*13.4)*1.25;
    paint(new THREE.IcosahedronGeometry(3.4,0),'#8694b8',x,-3.9,z);
    paint(new THREE.IcosahedronGeometry(2.8,0),'#effaff',x,-3.1,z);
    for (let j=0;j<3;j++) {
      paint(new THREE.ConeGeometry(1.48-j*0.25,h,8),j===2?'#54ac9c':'#267d81',x,-0.4+j*h*0.34,z);
      paint(new THREE.ConeGeometry(0.99-j*0.16,h*0.69,8),'#f4fbff',x,-0.38+j*h*0.34+h*0.17,z);
    }
  }
  deck.add(trimMesh(parts));

  const bunches = [];
  for (const [x,z] of [[-12,-4],[12,-2],[-12,8],[12,8],[-3,-12],[3,-12]]) {
    const group = new THREE.Group();
    group.position.set(x,0.85,z);
    for (let i=-1;i<=1;i++) {
      const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.36,12,8),toon(flags[i+1]));
      balloon.scale.y = 1.24;
      const h = 2.25-0.52*Math.abs(i);
      balloon.position.set(i*0.53,h,i*0.22);
      const line = new THREE.Mesh(new THREE.CylinderGeometry(0.013,0.013,balloon.position.length(),5),toon(navy));
      line.position.copy(balloon.position).multiplyScalar(0.5);
      line.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),balloon.position.clone().normalize());
      group.add(line,balloon);
    }
    deck.add(group);
    bunches.push(group);
  }
  return time => bunches.forEach((g,i) => { g.rotation.z = Math.sin(time*1.6+i)*0.13; });
}

export function staircase(scene) {
  const { run, rise, half, steps } = stairs;
  const group = new THREE.Group();
  scene.add(group);
  group.position.z = -edge;
  // Only the two leaves move. Batch the treads and railings into a single mesh.
  const parts = [];
  function box(list,color,x,y,z,w,h,d,rx=0,ry=0) {
    list.push(painted(new THREE.BoxGeometry(w,h,d).rotateX(rx).rotateY(ry),color,x,y,z));
  }
  for (let i=0;i<steps;i++) {
    const z = -(i+.5)*run/steps, y = (i+1)*rise/steps;
    box(parts,navy,0,y-.53,z,half*2,1,run/steps);
    box(parts,i%2 ? '#f4cd94' : cream,0,y-.04,z,half*2,.08,run/steps);
    box(parts,'#715fc3',0,y+.004,z,2.3,.01,run/steps);
    if (i%3===1) for (const side of [-1,1]) {
      box(parts,gold,side*.18,y+.02,z,.48,.025,.13,0,-side*.48);
    }
  }
  const gates = [];
  for (const side of [-1,1]) {
    for (let i=0;i<=4;i++) {
      box(parts,navy,side*half,.46+rise*i/4,-run*i/4,.17,1.18,.17);
      box(parts,gold,side*half,1.1+rise*i/4,-run*i/4,.23,.22,.23);
    }
    box(parts,teal,side*half,1+rise/2,-run/2,.19,.15,Math.hypot(run,rise),Math.atan2(rise,run));
    const leaf = [];
    for (let i=0;i<6;i++) box(leaf,coral,-side*(i+.5)*half/6,.64,0,.26,1.14,.12);
    for (const y of [.23,1]) box(leaf,navy,-side*half/2,y,.1,half,.15,.11);
    box(leaf,gold,-side*(half-.19),.62,.15,.21,.23,.17);
    const gate = trimMesh(leaf);
    group.add(gate);
    gates.push(gate);
    gate.position.set(side*half,0,.1);
  }
  group.add(trimMesh(parts));
  return progress => gates.forEach((g,i) => {
    g.rotation.y = (i ? -1 : 1)*THREE.MathUtils.smoothstep(progress,0,1)*Math.PI/2;
  });
}
