import { Vector3, MathUtils } from 'three';

const { smoothstep, clamp, lerp } = MathUtils;
const tau = Math.PI*2;
const v = (x,y,z)=>new Vector3(x,y,z);

export const moves = ['Moonwalk','The Robot','The Worm'];
const sequence = [[8,1],[24,0],[36,1],[80,2],[88,0],[100,1]];

export function routine(b,show,request) {
  const cue = request && b-request.start<8 ? request : null;
  const auto = !show && sequence.find(([start])=>b>=start && b<start+8 &&
    (!request || start>=request.start+8));
  if(!cue && !auto) return null;
  const index = cue ? cue.index : auto[1];
  const age = b-(cue ? cue.start : auto[0]);
  const weight = smoothstep(age,0,1)*smoothstep(8-age,0,1);
  const pose = [moonwalk,robot,worm][index](clamp(age-1,0,6));
  return {...pose,weight,name:moves[index]};
}

function moonwalk(time) {
  const beat = Math.floor(time), t = time-beat;
  const support = beat%2===0 ? -1 : 1;
  const slide = smoothstep(t,.12,.88);
  const rock = Math.sin(Math.PI*time);
  return {
    facing:1.16, travel:.63-.21*(beat+slide),
    hips:v(-.055*rock,.552+.032*Math.cos(tau*time),0),
    pitch:-.21+.085*Math.sin(tau*time), twist:-.32+.18*rock, roll:.09*rock,
    leg(s) {
      // The supporting toe stays fixed as its heel rises. Only the flat shoe slides.
      const pivot = s===support;
      const pitch = pivot ? 1.05*smoothstep(t,0,.17)*smoothstep(1-t,0,.17) : 0;
      const z = (pivot?1:-1)*.21*(slide-.5);
      const ankle = v(.127*s,.08*Math.cos(pitch)+.16*Math.sin(pitch)-.005,
        z+.16*(1-Math.cos(pitch))+.08*Math.sin(pitch));
      return {ankle,pitch,yaw:0};
    },
    arm(s) {
      // One glove tips the glasses while the other sweeps behind the back.
      return s<0 ? [v(-.35,.35,1),v(.65,1,.05)] :
        [v(.5,-.6,-.8),v(.2,-.25+.46*rock,-1)];
    }
  };
}

function robot(time) {
  // A short motor stroke and a long freeze on each eighth note.
  const tick = Math.floor(time*2), phase = time*2-tick;
  const snap = smoothstep(phase,0,.26);
  const joint = values=>lerp(values[tick%values.length],values[(tick+1)%values.length],snap);
  const side = joint([-1,-1,1,1]);
  return {
    facing:0, travel:0,
    hips:v(.123*side,joint([.53,.42,.53,.42]),0),
    pitch:joint([0,.27,0,-.17]), twist:joint([-.65,.05,.65,.05]), roll:-.2*side,
    leg(s) {
      const lift = joint(s>0?[1,0,0,0]:[0,0,1,0]);
      return {ankle:v(s*.19,.075+.17*lift,.24*lift),pitch:0,yaw:s*.14};
    },
    arm(s) {
      const angle = joint([0,0,1,1,0,-1,-1,0])*Math.PI/2*s;
      return [v(s,0,.05),v(0,s*Math.cos(angle),Math.sin(angle))];
    }
  };
}

function worm(time) {
  // A two-beat wave travels from the glasses to the hips, then out through the heels.
  const phase = Math.PI*time;
  const chest = .5+.5*Math.cos(phase);
  const hips = .5+.5*Math.cos(phase-1.87);
  const heels = .5+.5*Math.cos(phase-3.85);
  return {
    facing:1.32, travel:-.15,
    hips:v(0,.388+.30*hips,0),
    pitch:Math.PI/2+.24*hips-.59*chest, twist:0, roll:0,
    leg(s) {
      return {ankle:v(.13*s,.16+.61*heels,-.57+.25*heels),
        pitch:1.2+.49*heels,yaw:.08*s};
    },
    arm(s) {
      return [v(s*.55,-.58,-.52),v(-s*.23,-1,.87)];
    },
    wrist:s=>v(s*.37,.105,.38)
  };
}
