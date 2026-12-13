import { startLoop, expose } from '../kit/loop.js';
import { setup } from './stage.js';
import { beat, keys, glyph, labels, sections, length, round, crossing } from './chart.js';
import { track } from './music.js';

const manual = new URLSearchParams(location.search).has('manual');
const stage = await setup(manual);
const canvas = document.querySelector('#hud'), g = canvas.getContext('2d');
const menu = document.querySelector('section'), button = document.querySelector('button');
const title = document.querySelector('h1'), message = document.querySelector('p'), hint = document.querySelector('small');
const colors = ['#52ebff','#ff587e','#ffe966'];
let game = round(), mode = 'title', b = 0, ctx, music, flash, last = [-10,-10];
let w,h,u,center,specialName;
function resize() {
  w=innerWidth; h=innerHeight; u=Math.min(w/12,h/10);
  center=w/2+stage.offset;
  menu.style.left=2*stage.offset+'px';
  const ratio = Math.min(2,devicePixelRatio);
  canvas.width=w*ratio; canvas.height=h*ratio;
  canvas.style.width=w+'px'; canvas.style.height=h+'px';
  g.scale(ratio,ratio);
}
resize();
addEventListener('resize',resize);
function box(x,y,width,height,r,color,border) {
  g.beginPath();
  g.roundRect(x-width/2,y-height/2,width,height,r);
  g.fillStyle=color; g.fill();
  if (border) { g.strokeStyle=border; g.lineWidth=.035*u; g.stroke(); }
}
function text(str,x,y,size,color='#fff') {
  g.font='900 '+size+'px "Arial Black", Arial, sans-serif';
  g.textAlign='center'; g.textBaseline='middle';
  g.fillStyle=color; g.fillText(str,x,y);
}
function tile(x,y,key) {
  const color=colors[key>>2];
  g.shadowColor=color; g.shadowBlur=u*.23;
  box(x,y,u*1.14,u*.98,.2*u,color,'#fff');
  g.shadowBlur=0;
  if (key===8) text('★',x,y-.085*u,u*.65,'#20123c');
  else {
    g.save();
    g.translate(x,y);
    g.rotate([Math.PI,-Math.PI/2,Math.PI/2,0][key%4]);
    g.scale(u,u);
    g.beginPath();
    g.moveTo(-.33,0); g.lineTo(.29,0);
    g.moveTo(.04,-.25); g.lineTo(.29,0); g.lineTo(.04,.25);
    g.lineWidth=.13; g.lineJoin=g.lineCap='round';
    g.strokeStyle='#20123c'; g.stroke();
    g.restore();
  }
  if(key<4) text(labels[key],x+.37*u,y+.3*u,u*.21,'#20123c');
  if(key===8) text('SPACE',x,y+.32*u,.16*u,'#20123c');
}
function hud() {
  g.clearRect(0,0,w,h);
  const playing = mode==='play';
  const y=h*.695, lanes=w/2-Math.min(w/2-2*u,4.7*u);
  const pulse = (.5+.5*Math.cos(b*Math.PI*2))**4;
  const s = game.stats;
  for(let i=0;i<2;i++) {
    const x=lanes+(i?.94:-.94)*u, color=colors[i];
    box(x,h*.46,1.57*u,h*.61,.8*u,'#140c39a8',color+'88');
    const active = playing && b-last[i]<.35;
    box(x,y,u*1.39,u*1.24,.62*u,active?color:'#27164a',color);
    box(x,y,(1.13+pulse*.11)*u,(.99+pulse*.11)*u,u,'#211243',active?'white':color);
    text(i?'DANCE':'RUN',x,h*.12,u*.26,color);
    if (!playing) tile(x,y,i?5:1);
    if (playing) {
      for (const n of game.notes) {
        const d=n.i-b;
        if (n.done || d>3.2 || (n.key<4 && !n.hold && d<-.29) || (n.key!==8 && n.key>>2!==i)) continue;
        g.globalAlpha = Math.min(1,(3.2-d)*3);
        const ty=y-Math.max(n.hold?0:-.4,d)*h*.148;
        if(n.hold) {
          const tail=Math.max(0,Math.min(1,n.hold+crossing+d))*u;
          box(x,ty-.55*u-tail*.5,u*.92,tail+.18*u,.12*u,'#2976a7',color);
          text('HOLD',x,ty-.75*u,.22*u);
        }
        tile(x,ty,n.key);
        g.globalAlpha=1;
      }
    }
    const deck = i?glyph:labels.slice(0,4);
    deck.forEach((k,j)=>{
      const keyX=x+(j-1.5)*u*.42;
      box(keyX,h*.825,u*.36,u*.46,u*.08,'#190c38',color);
      text(k,keyX,h*.825,u*(i?.29:.21));
    });
  }
  if(!playing) {
    if(mode==='title') message.textContent=specialName || 'Three lanes. One dancing can.';
    return;
  }
  box(w/2,h*.046,w*.84,.065*u,.05*u,'#ffffff44');
  const progress = Math.max(0,b/length)*w*.84;
  box(w*.08+progress/2,h*.046,progress,.065*u,.05*u,'#ffe86c');
  text((specialName || sections[Math.max(0,Math.floor(b/16))]).toUpperCase(),center,h*.107,.33*u);
  text(String(s.score).padStart(6,'0'),center,h*.17,.46*u,'#ffe86c');
  g.shadowColor='#210931'; g.shadowBlur=.12*u;
  if (b<0) text(String(Math.min(4,Math.ceil(-b))),center,h*.26,.69*u);
  else if(flash && b-flash.b<.88) {
    text(flash.msg,lanes,h*.905,.35*u,flash.color);
  }
  box(center,h*.85,3.2*u,.56*u,.3*u,'#1b103ce8');
  text(s.combo+' COMBO',center,h*.85,.35*u);
  g.shadowBlur=0;
  text(b>=79.5 && b<95.5?'ANY MOVE ON THE BEAT  •  MIX IT UP':'A D  SHIFT    W  JUMP    S  DUCK    ★  SPACE    ESC  PAUSE',center,h*.93,.193*u,'#ffecab');
}
function clock() { return manual?b:music.now(); }
function start() {
  if (!manual) {
    ctx ??= new AudioContext();
    void ctx.resume();
  }
  if (mode!=='pause') {
    game=round();
    stage.reset();
    flash=null;
    last=[-10,-10];
    b=-4;
    if(!manual) music=track(ctx);
  }
  menu.hidden=true;
  mode='play';
  button.blur();
}
function pause() {
  if (mode!=='play') return;
  void ctx?.suspend();
  mode='pause';
  menu.hidden=false;
  title.textContent='PAUSED';
  message.textContent='Take a breather.';
  button.textContent='Resume · Enter';
  hint.textContent='R to restart';
}
function finish() {
  music?.stop();
  mode='result';
  menu.hidden=false;
  const s=game.stats;
  title.textContent=s.score+' PTS';
  message.textContent=s.perfect+' perfect  ·  '+s.good+' good  ·  '+s.missed+' missed';
  button.textContent='Again · Enter';
  hint.textContent=s.cleared+' gates cleared  ·  '+s.crashes+' crashes  ·  Best combo '+s.best;
}
function judge(msg,at) {
  if(msg==='Crash!') music?.crash();
  flash={msg,b:at,color:['Crash!','Miss','Off beat'].includes(msg)?'#ffa4bc':'#fff893'};
}
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey) return;
  if(/^Digit[123]$/.test(e.code) && (mode==='title'||mode==='play')) {
    if(!e.repeat) stage.special(Number(e.code.at(-1))-1,b);
    return;
  }
  const key=keys.indexOf(e.code);
  if(key===-1 && !['Enter','Escape','KeyR'].includes(e.code)) return;
  e.preventDefault();
  if(e.repeat) return;
  if(mode==='pause' && e.code==='KeyR') {
    music?.stop(); mode='title'; start(); return;
  }
  if(mode!=='play') {
    if(e.code==='Enter'||e.code==='Space'||(mode==='pause'&&e.code==='Escape')) start();
    return;
  }
  if(e.code==='Escape') return pause();
  if(key<0) return;
  const at=clock();
  const outcome=game.advance(at);
  if(outcome) judge(outcome,at);
  if(key<4) last[0]=at;
  if(key===8) stage.move(key,at);
  else if(key>=4) {
    // Both arms perform the gesture. Mirror directions in the chase view.
    const gesture=[3,1,2,0][key-4];
    stage.move(gesture,at);
    stage.move(gesture+4,at);
  }
  const msg=game.press(key,at);
  if(msg) judge(msg,at);
  if(msg && msg!=='Off beat') {
    music?.hit(key);
    if(key===8) last.fill(at);
    else last[key>>2]=at;
  }
});
addEventListener('keyup',e=>{
  if(e.code==='KeyS') game.release(mode==='play'?clock():b);
});
addEventListener('blur',()=>{ pause(); game.release(b); });
button.onclick=start;
button.textContent='Play · Enter';
button.disabled=false;
function step(dt) {
  if(mode==='pause') return;
  if(mode==='play') {
    b=manual?b+dt/beat:clock();
    const outcome=game.advance(b);
    if(outcome) judge(outcome,b);
    if(b>=length) finish();
  } else b+=dt/beat;
  specialName=stage.dance(b,mode!=='play',game.runner(b));
}
function render() { stage.render(); hud(); }
if(manual) {
  expose('fever',{get state(){return {mode,b,...game.stats,...game.runner(b)};},feet:stage.feet}, {step,render});
  addEventListener('resize',()=>{ step(0); render(); });
  step(0); render();
}
startLoop({manual,post:stage.post,step,render});
