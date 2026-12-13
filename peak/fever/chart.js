export const beat = 60 / 112;
export const keys = ['KeyA','KeyW','KeyS','KeyD','ArrowLeft','ArrowUp','ArrowDown','ArrowRight','Space'];
export const glyph = ['←','↑','↓','→'];
export const labels = ['A','W','S','D','←','↑','↓','→','SPACE'];
export const windowSec = 0.175;
export const sections = ['Lane shuffle','Disco point','Switch it up','Mirror moves','Limbo','Freestyle','Double trouble','Last dance'];
// Lowercase gives the recommended route. Capitals and stars are timed notes.
const bars = [
  'a . . d . . w .', '. s . . d . a .',
  'R . L . U . D .', 'R L . U D . * .',
  'a R w U s D d L', 'd U a D w U * .',
  'aR . dL . wU . sD .', 'dR L aR . wU . * .',
  'wD . sU . aD U dD .', 'dL R aL R wU . * .',
  '. . . . . . . .', '. . . . . . . .',
  'a R dR . d L aL .', 'w U sD U aD dU * .',
  'aL dR wD U dR aL * .', 'wU D sD L aD dU * .'
];
export const length = bars.length * 8;
export const crossing = .64;
export const stride = 3.2;
export function chart() {
  let lane=0;
  return bars.join(' ').split(' ').flatMap((cell, i) => cell === '.' ? [] :
    [...cell].map(c => {
      const key='awsdLUDR*'.indexOf(c);
      if(key===0) lane--;
      if(key===3) lane++;
      return {i,key,lane,hold:i===9?1.5:0,done:false};
    }));
}
export function round() {
  const notes = chart();
  const stats = { score:0, combo:0, best:0, perfect:0, good:0, missed:0, freestyle:0, cleared:0, crashes:0 };
  let from=0, lane=0, shift=-10, jump=-10, duck=-10, released=-10, crash=-10;
  const clamp = t=>Math.max(0,Math.min(1,t));
  function runner(b) {
    const t=clamp((b-shift)/.45);
    const air=clamp((b-jump)/1.32);
    const low=clamp((b-duck)/.18)*clamp((Math.max(duck+1.26,released+.25)-b)/.25);
    return {x:from+(lane-from)*t*t*(3-2*t), lane, lean:(lane-from)*Math.sin(Math.PI*t),
      height:4*air*(1-air), low, impact:clamp(1-(b-crash)/.76)};
  }
  function shiftTo(target,b) {
    from=runner(b).x;
    lane=target;
    shift=b;
  }
  function reward(points) {
    stats.best=Math.max(stats.best,++stats.combo);
    stats.score+=points*Math.min(4,1+Math.floor(stats.combo/10));
  }
  const free = new Map();
  function miss() { stats.combo = 0; stats.missed++; }
  function advance(b) {
    let result = '';
    for (const n of notes) {
      if(n.done) continue;
      if(n.key<4) {
        const at=n.i+crossing+n.hold;
        if(b<at) continue;
        const p=runner(at);
        const held=!n.hold || duck<=at-n.hold-.14 && released>=at;
        const clear=n.key===1 ? p.height>.53 : n.key===2 ? held && p.low>.8 && p.height<.1 : Math.abs(p.x-n.lane)<.44;
        n.done=true;
        if(clear) {
          stats.cleared++;
          reward(100);
          result='Clear!';
        } else {
          stats.crashes++;
          stats.combo=0;
          crash=at;
          if(n.key===0 || n.key===3) shiftTo(n.lane,at);
          result='Crash!';
        }
      } else if ((b - n.i) * beat > windowSec) {
        n.done = true;
        result='Miss';
        miss();
      }
    }
    return result;
  }
  function press(key,b) {
    if(key<4) {
      if(key===0 || key===3) shiftTo(Math.max(-1,Math.min(1,lane+(key===0?-1:1))),b);
      if(key===1 && b-jump>=1.28) { jump=b; duck=released=-10; }
      if(key===2 && b-jump>=1.22) { duck=b; released=Infinity; }
      if(b<79.5 || b>=95.5) return '';
    }
    if (b < -0.5 || b >= length-1) return '';
    const i = Math.round(b);
    const delta = Math.abs(i-b)*beat;
    if (i >= 80 && i < 96) {
      if (free.has(i) || delta > windowSec) return '';
      free.set(i,key);
      stats.freestyle++;
      stats.score += key === free.get(i-1) ? 50 : 150;
      return 'Groovy!';
    }
    const note = notes.find(n => n.i === i && n.key === key && !n.done);
    if (!note || delta > windowSec) {
      stats.combo = 0;
      return 'Off beat';
    }
    note.done = true;
    const perfect = delta <= .075;
    stats[perfect ? 'perfect' : 'good']++;
    reward(perfect ? 100 : 60);
    return perfect ? 'Perfect!' : 'Good!';
  }
  function release(b) { if(released===Infinity) released=b; }
  return { notes, stats, advance, press, runner, release };
}
