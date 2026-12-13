import * as T from 'three';
import { createStage } from '../kit/stage.js';
import { loadMnot } from '../mnot/mnot.js';
import { Pose } from '../mnot/pose.js';

const tau = Math.PI*2;
function sunset() {
  const c = document.createElement('canvas');
  c.width = 1920;
  c.height = 1080;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0,0,0,810);
  ['#100b36','#49247e','#de507e','#ffb17a'].forEach((col,i)=>sky.addColorStop(i/3,col));
  g.fillStyle = sky;
  g.fillRect(0,0,1920,1080);
  g.fillStyle = '#ffefef';
  for(let i=0;i<320;i++) {
    const x = i*391.7%1920, y = i*i*7.753%580;
    g.fillRect(x,y,2,2);
    if(i%8===0) { g.fillRect(x-5,y,12,2); g.fillRect(x,y-5,2,12); }
  }
  g.save();
  g.beginPath();
  g.arc(960,600,278,0,tau);
  g.clip();
  const sun = g.createLinearGradient(0,320,0,820);
  sun.addColorStop(0,'#fff180');
  sun.addColorStop(1,'#ff5771');
  g.fillStyle = sun;
  for(let i=0;i<20;i++) g.fillRect(650,320+i*30,620,30-Math.max(0,i-4));
  g.restore();
  for(let layer=0;layer<3;layer++) {
    for(let i=-1;i<12;i++) {
      const x = i*212+layer*90, y = 520+layer*131+100*Math.sin(i*8+layer)+140*Math.cos((x-960)/310);
      const triangle = (color,a,b,d,e) => {
        g.fillStyle=color;
        g.beginPath();
        g.moveTo(x,y); g.lineTo(a,b); g.lineTo(d,e); g.fill();
      };
      triangle(['#894289','#49236d','#20123f'][layer],x-640,1300,x+640,1300);
      triangle(['#cb6592','#713888','#371d5a'][layer],x+(x<960?640:-640),1300,x+24,1300);
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export async function setup(manual) {
  const stage = createStage({manual,fov:36,shadow:{half:3}});
  const {scene,camera} = stage;
  // Keep the backdrop behind the ink pass as well as the colour pass.
  const backdrop = new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:sunset()}));
  backdrop.material.userData.outlineParameters = {visible:false};
  backdrop.position.z = -40;
  camera.add(backdrop);
  scene.add(camera);
  const m = await loadMnot();
  scene.add(m.root);
  const pose = new Pose(m);
  const arms = pose.arms.map(a=>({...a,hand:m.model.getObjectByName(a.side>0?'hand_L':'hand_R')}));
  const deck = new T.Mesh(new T.CylinderGeometry(2.24,2.38,.35,96),new T.MeshStandardMaterial({color:0x432662}));
  deck.position.y = -.18;
  deck.receiveShadow = true;
  scene.add(deck);
  const rings = [];
  for (const [radius,color] of [[.98,0xff81d7],[1.08,0xffd06a],[2.2,0x68efff],[2.3,0xff62ac]]) {
    const ring = new T.Mesh(new T.TorusGeometry(radius,.016,8,96),new T.MeshBasicMaterial({color}));
    ring.rotation.x = Math.PI/2;
    ring.position.y = radius>2.2?-.14:.006;
    ring.userData.outlineParameters = {visible:false};
    scene.add(ring);
    rings.push(ring);
  }
  const bars = [];
  for(let i=-24;i<=24;i++) {
    const bar = new T.Mesh(new T.BoxGeometry(.091,1,.08),new T.MeshBasicMaterial({
      color:new T.Color().setHSL(.52+(i+24)*.008,.93,.67)}));
    bar.position.set(i*.132,0,-1.55);
    scene.add(bar);
    bars.push(bar);
  }
  function frame() {
    const height = 80*Math.tan(camera.fov*Math.PI/360);
    backdrop.scale.set(height*camera.aspect,height,1);
    const dist = Math.max(4.85,4.35/camera.aspect);
    camera.position.set(0,.73+dist*.23,dist);
    camera.lookAt(0,.73,0);
    stage.aimSun(new T.Vector3(0,.7,0));
  }
  frame();
  addEventListener('resize',frame);
  const last = [null,null];
  let spin = -100;
  function move(key,b) {
    if (key===8) spin=b;
    else last[key<4?0:1] = { key:key%4,b };
  }
  const z = new T.Vector3(0,0,1), x = new T.Vector3(1,0,0);
  const dir = (x,y,z)=>new T.Vector3(x,y,z).normalize();
  function dance(b,dt,show) {
    const groove = Math.sin(Math.PI*b), pulse = (.5+.5*Math.cos(tau*b))**3;
    const turn = T.MathUtils.clamp((b-spin)/1.44,0,1);
    const jump = Math.sin(turn*Math.PI);
    m.animator.play(show?'Dance':'Idle',.14);
    m.animator.update(dt);
    const weight = last.map(hit=>hit ? Math.max(0,Math.min(1,(b-hit.b)*7,(1-b+hit.b)*2)) : 0);
    const squat = last.every(hit=>hit?.key===2)?Math.min(...weight):0;
    const lean = last.reduce((acc,h,i)=>acc+([ -1,0,0,1 ][h?.key]||0)*weight[i],0);
    m.root.position.set(.103*groove+.115*lean,.51*jump,0);
    m.root.rotation.set(.05*pulse,.21*groove+tau*T.MathUtils.smoothstep(turn,0,1),-.075*groove-.105*lean);
    const squash = .075*pulse+.26*squat-.08*jump;
    m.root.scale.set(1+squash*.52,1-squash,1);
    if (!show) {
      for (const leg of pose.legs) {
        pose.turn(leg.thigh,z,.14*leg.side+.14*groove+leg.side*jump*.64);
        pose.turn(leg.thigh,x,-.56*Math.max(0,leg.side*groove));
      }
      for(const arm of arms) {
        const s = arm.side, i = s>0?1:0, k = last[i]?.key;
        const upper = dir(s*.64,-.74,.35), fore = dir(s*.5,.34+.53*s*groove,.79);
        if(k!=null) {
          const cross = (s===1?k===0:k===3);
          const target = [dir(-1,.03,.24),dir(.31*s,1,.12),dir(.23*s,-1,.21),dir(1,.03,.24)][k];
          upper.lerp(cross?dir(-.26*s,-.3,1):target,weight[i]).normalize();
          fore.lerp(cross?dir(-s,.38,.1):target,weight[i]).normalize();
        }
        upper.lerp(dir(s,.2,.1),jump).normalize();
        fore.lerp(dir(s,.5,.1),jump).normalize();
        pose.aim(arm.upper,arm.fore,upper,1);
        pose.aim(arm.fore,arm.hand,fore,1);
      }
    }
    bars.forEach((bar,i)=>{
      bar.scale.y = .14+(.3+pulse*.26)*(.5+.5*Math.sin(i*1.53+b*3))+.16*Math.cos(i*.28);
      bar.position.y = bar.scale.y*.5-.05;
    });
    rings[0].scale.setScalar(1+.06*pulse);
  }
  return { ...stage, dance, move, reset() { last.fill(null); spin=-100; } };
}
