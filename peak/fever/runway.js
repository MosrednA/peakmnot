import * as T from 'three';
import { chart, crossing, stride } from './chart.js';
import { Disco, BEAT } from '../props/disco.js';

export const spacing = 1.65;
const cube = new T.BoxGeometry();
const ink = new Map();
function material(color) {
  if(!ink.has(color)) {
    const mat=new T.MeshBasicMaterial({color});
    mat.userData.outlineParameters={visible:false};
    ink.set(color,mat);
  }
  return ink.get(color);
}
function box(parent,color,x,y,z,w,h,d) {
  const mesh=new T.Mesh(cube,material(color));
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  parent.add(mesh);
  return mesh;
}
function chevron(parent,x,y,angle) {
  const group=new T.Group();
  parent.add(group);
  group.position.set(x,y,.23);
  group.rotation.z=angle;
  for(const s of [-1,1]) {
    const bar=box(group,0xffffff,s*.12,0,0,.4,.095,.03);
    bar.rotation.z=-s*.69;
  }
}
function obstacle(note) {
  const gate=new T.Group();
  if(note.key===1 || note.key===2) {
    const high=note.key===2, y=high?1.26:.24;
    box(gate,0x331450,0,y,0,5,.45,.4);
    for(const s of [-1,1]) box(gate,high?0xff609c:0xffb042,0,y+.19*s,.21,5,.065,.02);
    for(const x of [-spacing,0,spacing]) chevron(gate,x,y,high?Math.PI:0);
    if(high) for(const s of [-1,1]) box(gate,0xff609c,s*2.48,.65,0,.085,1.3,.14);
    if(note.hold) {
      for(let j=1;j<=6;j++) {
        const z=-stride*note.hold*j/6;
        box(gate,0x68eafa,0,y,z,5,.095,.095);
        for(const s of [-1,1]) box(gate,0x68eafa,s*2.48,.65,z,.075,1.3,.08);
      }
    }
  } else {
    for(const lane of [-1,0,1]) {
      const x=lane*spacing;
      if(lane===note.lane) {
        box(gate,0x5effdb,x,.005,0,1.52,.012,.44);
        continue;
      }
      box(gate,0x31114e,x,.79,0,1.57,1.58,.4);
      box(gate,0xa42868,x,.78,.203,1.4,1.38,.01);
      for(const side of [-1,1]) {
        box(gate,0xff5091,x+.746*side,.79,.21,.067,1.58,.02);
        box(gate,0xff779d,x,.79+.755*side,.21,1.54,.065,.02);
      }
      chevron(gate,x,.85,Math.sign(lane-note.lane)*Math.PI/2);
    }
  }
  return gate;
}

export function runway(scene,camera) {
  const track=new T.Group();
  scene.add(track);
  const road=box(track,0x20133f,0,-.11,-8,5,.21,32);
  road.material=new T.MeshStandardMaterial({color:0x352853});
  road.receiveShadow=true;
  for(const x of [-1.5,-.5,.5,1.5]) {
    const edge=Math.abs(x)>1;
    box(track,edge?0x75edff:0x9571cf,x*spacing,0,-8,edge?.064:.024,.02,32);
  }
  const rows=[];
  for(let i=0;i<10;i++) {
    const row=new T.Group();
    track.add(row);
    rows.push(row);
    box(row,i%4===0?0xffb5e3:0x784caa,0,.002,0,4.92,.012,.043);
    for(const s of [-1,1]) {
      box(row,0x27153c,s*2.65,.24,0,.15,.6,.16);
      box(row,i%2?0xff659b:0x45e9ff,s*2.65,.59,0,.17,.18,.18);
      const tower=box(row,[0x6738a5,0xff609d,0x49def6,0xb074ff][i%4],s*3.55,-.75,0,.33,1,.41);
      tower.name='tower'+s;
    }
  }
  const gates=chart().filter(n=>n.key<4).map(n=>{
    const mesh=obstacle(n);
    track.add(mesh);
    return {mesh,n};
  });
  const disco=new Disco({world:{group:scene,solids:[]},camera});
  disco.group.visible=true;
  function update(b,show,pulse) {
    track.visible=!show;
    const time=b+160;
    // Keep the hanging mirror ball inside the shot throughout the camera orbit.
    const depth=show?6:11;
    const height=2*depth*Math.tan(camera.fov*Math.PI/360);
    const margin=Math.min(.11,camera.aspect*.12);
    const x=Math.min(.41,camera.aspect/2+camera.view.offsetX/innerHeight-margin);
    const ball=camera.localToWorld(new T.Vector3(x*height,.32*height,-depth));
    disco.group.position.set(ball.x,0,ball.z);
    disco.hang.position.y=ball.y+.045*pulse;
    disco.hang.scale.setScalar(height*margin*2.7);
    disco.ball.rotation.y=disco.spinner.rotation.y=time*.73;
    disco.time=time*BEAT;
    disco.shine();
    disco.turn=disco.ball.rotation.y;
    disco.cast(.35+.29*pulse);
    if(show) return;
    rows.forEach((row,i)=>{
      row.position.z=(((time%10)-i+10)%10-7.5)*stride;
      for(const s of [-1,1]) {
        const tower=row.getObjectByName('tower'+s);
        tower.scale.y=1.6+pulse+Math.sin(i*1.7+b*3);
      }
    });
    for(const {mesh,n} of gates) {
      const d=n.i+crossing-b;
      mesh.visible=d+n.hold>-.17 && d<6.7;
      if(mesh.visible) {
        mesh.position.z=-d*stride;
        mesh.scale.y=T.MathUtils.smoothstep(d+n.hold,-.17,-.015)*T.MathUtils.smoothstep(6.7-d,0,.6);
        if(n.hold) mesh.children.forEach(child=>{child.visible=child.position.z+mesh.position.z<.42;});
      }
    }
  }
  return update;
}
