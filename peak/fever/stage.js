import * as T from 'three';
import { createStage } from '../kit/stage.js';
import { loadMnot } from '../mnot/mnot.js';
import { dancer } from './dance.js';
import { runway, spacing } from './runway.js';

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
  const rider=new T.Group(), podium=new T.Group();
  rider.add(m.root);
  scene.add(rider,podium);
  const updateRoad=runway(scene,camera);
  const performer = dancer(m);
  const deck = new T.Mesh(new T.CylinderGeometry(2.24,2.38,.35,96),new T.MeshStandardMaterial({color:0x432662}));
  deck.position.y = -.18;
  deck.receiveShadow = true;
  podium.add(deck);
  const rings = [];
  for (const [radius,color] of [[.98,0xff81d7],[1.08,0xffd06a],[2.2,0x68efff],[2.3,0xff62ac]]) {
    const ring = new T.Mesh(new T.TorusGeometry(radius,.016,8,96),new T.MeshBasicMaterial({color}));
    ring.rotation.x = Math.PI/2;
    ring.position.y = radius>2.2?-.14:.006;
    ring.userData.outlineParameters = {visible:false};
    podium.add(ring);
    rings.push(ring);
  }
  const bars = [];
  for(let i=-24;i<=24;i++) {
    const bar = new T.Mesh(new T.BoxGeometry(.091,1,.08),new T.MeshBasicMaterial({
      color:new T.Color().setHSL(.52+(i+24)*.008,.93,.67)}));
    bar.position.set(i*.132,0,-1.55);
    podium.add(bar);
    bars.push(bar);
  }
  function frame() {
    // Frame the whole stage to the right of the two adjacent rhythm lanes.
    const offset = Math.min(innerWidth/12,innerHeight/10)*1.85;
    camera.setViewOffset(innerWidth,innerHeight,-offset,0,innerWidth,innerHeight);
    const height = 80*Math.tan(camera.fov*Math.PI/360);
    backdrop.scale.set(height*Math.max(16/9,camera.aspect*(1+2*offset/innerWidth)),height,1);
  }
  frame();
  addEventListener('resize',frame);
  function dance(b,show,p) {
    const smooth=T.MathUtils.smoothstep;
    const orbit=show?0:smooth(b,79.7,82)*smooth(95.6-b,0,2.3);
    const angle=Math.PI*orbit;
    podium.visible=show;
    const dist=show?Math.max(4.85,5.9/camera.aspect):Math.max(6.6,9.25/camera.aspect)-orbit;
    const x=show?0:p.x*spacing;
    const follow=x*(.24+.76*orbit);
    camera.position.set(follow+dist*Math.sin(angle),show?.73+dist*.23:3.15-orbit*1.25,dist*Math.cos(angle));
    camera.lookAt(follow,show?.73:.97,show?0:-3.1*(1-orbit));
    stage.aimSun(new T.Vector3(x,.7,0));
    rider.position.set(x,show?0:p.height*.98+.12*Math.abs(p.lean),0);
    rider.rotation.set(0,show?0:Math.PI,0);
    rider.scale.y=1;
    const name = performer.dance(b,show,show?null:p);
    if(!show) {
      rider.rotation.z=.27*p.lean+.51*p.impact*Math.sin(b*18);
      rider.rotation.x=-.57*p.low+.18*p.height;
      rider.scale.y=1-.37*p.low-.19*p.impact;
    }
    const pulse = (.5+.5*Math.cos(tau*b))**3;
    updateRoad(b,show,pulse);
    bars.forEach((bar,i)=>{
      bar.scale.y = .14+(.3+pulse*.26)*(.5+.5*Math.sin(i*1.53+b*3))+.16*Math.cos(i*.28);
      bar.position.y = bar.scale.y*.5-.05;
    });
    rings[0].scale.setScalar(1+.06*pulse);
    return name;
  }
  return { ...stage, ...performer, dance, get offset() { return -camera.view.offsetX; } };
}
