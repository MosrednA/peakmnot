import { Vector3, Quaternion, MathUtils } from 'three';
import { Pose } from '../mnot/pose.js';
import { routine } from './specials.js';
import { stride } from './chart.js';

const pi = Math.PI, tau = 2*pi;
const up = new Vector3(0,1,0), right = new Vector3(1,0,0), front = new Vector3(0,0,1);
const dir = (x,y,z) => new Vector3(x,y,z).normalize();
const smooth = MathUtils.smoothstep;

// Targets live in the dancer's frame, including when turned sideways.
function place(frame,bone,point) {
  bone.position.copy(bone.parent.worldToLocal(frame.localToWorld(point.clone())));
}

export function dancer(m) {
  const pose = new Pose(m);
  const bone = name => m.model.getObjectByName(name);
  const body = bone('body'), glasses = bone('glasses');
  const arms = pose.arms.map(a=>({...a,hand:bone(a.side>0?'hand_L':'hand_R')}));
  const legs = pose.legs.map(l=>({...l,shin:l.foot.parent,flat:l.foot.getWorldQuaternion(new Quaternion())}));
  const rest = [];
  m.model.traverse(o=>{
    if(o.isBone) rest.push({o,p:o.position.clone(),q:o.quaternion.clone()});
  });
  const last = [null,null];
  let spin = -100, request = null;
  function special(index,b) { request={index,start:b}; }
  function move(key,b) {
    if(key===8) {
      if(b-spin>=1.35) spin=b;
    } else last[key<4?0:1]={key:key%4,b};
  }

  // Solve the two equal leg segments around a forward knee pole. Rubber legs
  // can extend on a wide kick, but the supporting shoe must never follow the hip.
  function plant({thigh,shin,foot,side,flat},ankle,pitch,yaw) {
    const hip = pose.local(thigh,new Vector3());
    const axis = ankle.clone().sub(hip);
    const reach = axis.length();
    axis.normalize();
    const pole = new Vector3(side*.48,0,1);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const knee = hip.clone().lerp(ankle,.5)
      .addScaledVector(pole,Math.sqrt(Math.max(.0016,.241**2-reach**2/4)));
    pose.aim(thigh,shin,knee.clone().sub(hip).normalize(),1);
    place(m.root,shin,knee);
    pose.aim(shin,foot,ankle.clone().sub(knee).normalize(),1);
    place(m.root,foot,ankle);
    foot.quaternion.copy(shin.getWorldQuaternion(new Quaternion()).invert())
      .multiply(m.root.getWorldQuaternion(new Quaternion()))
      .multiply(new Quaternion().setFromAxisAngle(up,yaw))
      .multiply(new Quaternion().setFromAxisAngle(right,pitch))
      .multiply(flat);
  }

  function dance(b,show,run) {
    for(const {o,p,q} of rest) { o.position.copy(p); o.quaternion.copy(q); }
    const step = Math.floor(b), t = b-step;
    const support = step%2===0 ? -1 : 1;
    const swing = Math.sin(pi*smooth(t,.1,.91));
    const sway = support*Math.sin(pi*t);
    const bounce = (.5+.5*Math.cos(tau*(b-.065)))**2;
    const style = Math.floor((step+128)/4)%4;
    const demo = [[1,2],[2,1],[0,3],[3,0],[1,1],[2,2],[0,0],[3,3]];
    const hits = show ? demo[(step+128)%8].map(key=>({key,b:step})) : last;
    const weights = hits.map(h=>{
      if(!h) return 0;
      const age = b-h.b;
      return smooth(age,0,.15)*(1-smooth(age,.48,.96));
    });
    const [left,rightHand] = hits.map(h=>h?.key);
    const pair = Math.min(...weights);
    const squat = left===2 && rightHand===2 ? pair : 0;
    const stretch = left===1 && rightHand===1 ? pair : 0;
    const dab = left===rightHand && (left===0 || left===3) ? (left===0?-1:1)*pair : 0;
    const disco = (left===1 && rightHand===2 ? 1 : left===2 && rightHand===1 ? -1 : 0)*pair;
    const cross = left===3 && rightHand===0 ? pair : 0;
    const punch = weights[1]-weights[0];
    const age = show ? 100 : b-spin;
    const turn = MathUtils.clamp((age-.14)/1.07,0,1);
    const jump = 4*turn*(1-turn);
    const act = routine(b,show,request);
    const mix = act ? act.weight*(1-smooth(jump,0,.65)) : 0;
    const blend = (from,to)=>mix ? MathUtils.lerp(from,to,mix) : from;
    const load = Math.sin(pi*smooth(age,0,.24)) + Math.sin(pi*smooth(age,1.16,1.55));
    m.root.rotation.y = tau*smooth(turn,0,1)+blend(0,act?.facing);
    const hop = act?.facing ? .19*Math.sin(pi*act.weight) : 0;
    m.root.position.set(0,.58*jump+hop,blend(0,act?.travel)).applyQuaternion(m.root.quaternion);
    const hips = .166*sway+.064*dab+.046*punch;
    const drop = .085*bounce+.145*squat+.09*load+.045*cross-.045*stretch;
    const center = new Vector3(hips,.567-drop,-.04-.105*squat+.044*Math.sin(tau*b));
    if(run) {
      center.x*=.6;
      center.y+=.074*Math.sin(2*pi*(b-.12))**2-.09*run.low;
    }
    if(act) center.lerp(act.hips,mix);
    place(m.root,body,center);
    const roll = .23*sway-.44*dab+.37*disco-.16*punch;
    pose.turn(body,up,blend(-.38*sway-.4*punch+.52*cross,act?.twist));
    pose.turn(body,right,blend(.14*bounce+.37*squat+.23*cross-.22*stretch-.12*jump,act?.pitch));
    pose.turn(body,front,blend(roll,act?.roll));
    pose.turn(glasses,front,(1-mix)*(-.19*roll+.062*Math.sin(tau*b-.7)));
    glasses.position.y += (1-mix)*.024*Math.sin(tau*b-1.1);

    for(const leg of legs) {
      const s = leg.side, lift = s===support ? 0 : swing*(1-squat);
      // Heel flick, forward kick, side kick, then a cross-step.
      const [out,height,forward,tip] = [
        [ .03,.19,-.25,.78], [ .03,.21,.38,-.55],
        [ .26,.18,.10,-.31], [-.19,.15,.29,-.23]
      ][style];
      const ankle = new Vector3(s*(.19+out*lift+.23*jump),.075+height*lift+.09*jump,forward*lift);
      if(run) {
        // During contact the sneaker travels backwards as fast as the road.
        // On the return stroke the knee drives forward and the heel rises.
        const phase=(b+8+(s>0?.5:0))%1;
        const back=smooth(phase,.22,1);
        const kick=Math.sin(pi*back);
        ankle.z=stride*(.11-phase+back);
        ankle.y=.075+.23*kick+.16*run.height+.12*jump;
        ankle.x=s*(.17+.08*kick+.28*run.height+.19*jump);
        ankle.z=ankle.z*(1-run.low)+.27*run.low;
      }
      const target = act?.leg(s);
      if(target) ankle.lerp(target.ankle,mix);
      plant(leg,ankle,blend(run ? run.height*.38 : tip*lift+.42*jump,target?.pitch),
        blend(s*(.14+(run?0:.27*lift)),target?.yaw));
    }
    for(const arm of arms) {
      const s = arm.side, i = s>0?1:0, k = hits[i]?.key;
      const w = weights[i], wave = Math.sin(tau*b+s*1.1);
      const upper = dir(s*.81,-.48+.38*wave,.22+.38*s*sway);
      const fore = dir(s*(.16+.54*wave),.32+.94*s*sway,.68);
      if(k!=null) {
        const inward = s===1?k===0:k===3;
        const target = [dir(-1,.16-.16*dab,.52),dir(.78*s,1,.36),
          dir((.8+.95*squat)*s,-1,.41),dir(1,.16+.16*dab,.52)][k];
        upper.lerp(inward?dir(-.1*s,-.28,1):target,w).normalize();
        fore.lerp(inward?dir(-s,.38+.68*Math.abs(dab),.46):target,w).normalize();
        if(k===2) fore.lerp(dir(s,.06,.65),squat).normalize();
      }
      upper.lerp(dir(s,.48*s,.1),jump).normalize();
      fore.lerp(dir(s,.88*s,.1),jump).normalize();
      if(act) {
        const [a,f] = act.arm(s);
        upper.lerp(a.normalize(),mix).normalize();
        // Keep individual key hits visible during the upright routines.
        const accent = show || act.wrist ? 0 : .46*w;
        fore.lerp(f.normalize(),mix*(1-accent)).normalize();
      }
      pose.aim(arm.upper,arm.fore,upper,1);
      pose.aim(arm.fore,arm.hand,fore,1);
      const snap = hits[i] ? Math.sin(pi*smooth(b-hits[i].b,0,.37)) : 0;
      arm.fore.position.multiplyScalar(1+blend(.22*w+.17*snap,.12));
      arm.hand.position.multiplyScalar(1+blend(.31*w+.22*snap,.16));
      if(act?.wrist) {
        const wrist = pose.local(arm.hand,new Vector3()).lerp(act.wrist(s),mix);
        pose.aim(arm.fore,arm.hand,wrist.clone().sub(pose.local(arm.fore,new Vector3())).normalize(),1);
        place(m.root,arm.hand,wrist);
      }
      pose.turn(arm.hand,front,s*blend(.46*wave+.55*snap,-.85));
    }
    return act?.name;
  }
  function feet() {
    return legs.map(({foot})=>({position:foot.getWorldPosition(new Vector3()).toArray(),
      rotation:foot.getWorldQuaternion(new Quaternion()).toArray()}));
  }
  return { dance, move, special, feet, reset() { last.fill(null); spin=-100; request=null; } };
}
