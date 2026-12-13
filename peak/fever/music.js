import { beat, length } from './chart.js';

// Short lookahead keeps the drum machine independent of rendering stalls.
export function track(ctx) {
  const out = ctx.createGain();
  out.gain.value = .54;
  out.connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate*.25, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i=0; i<data.length; i++) data[i] = Math.random()*2-1;
  function play(source,t,d,v) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(v,t+.004);
    gain.gain.exponentialRampToValueAtTime(.0001,t+d);
    source.connect(gain).connect(out);
    source.start(t);
    source.stop(t+d);
  }
  function tone(t,f,d,v,type='sine',end=f) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f,t);
    osc.frequency.exponentialRampToValueAtTime(end,t+d*.55);
    play(osc,t,d,v);
  }
  function hiss(t,d,v,f) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    src.buffer = noise;
    filter.type = 'highpass';
    filter.frequency.value = f;
    src.connect(filter);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(v,t);
    gain.gain.exponentialRampToValueAtTime(.0001,t+d);
    filter.connect(gain).connect(out);
    src.start(t,0,d);
  }
  const hz = n => 440 * 2**((n-69)/12);
  const chords = [[38,53,57,60,64],[43,53,59,62,69],[36,52,55,59,62],[33,52,55,61,65]];
  const start = ctx.currentTime + 4*beat + .12;
  let tick = -16;
  function schedule() {
    while (tick < length*4 && start+tick*beat/4 < ctx.currentTime+.45) {
      const t = start+tick*beat/4, i = tick++;
      if (t < ctx.currentTime) continue;
      if (i<0) {
        if (i%4===0) tone(t,i===-4?1320:880,.14,.3);
        continue;
      }
      const j = i%16, bar = Math.floor(i/16);
      const [bass,...chord] = chords[bar%4];
      if (i>=504) {
        if (i===504) {
          tone(t,hz(38),1,.7);
          for (const n of chords[0].slice(1)) tone(t,hz(n),1,.19,'triangle');
        }
        continue;
      }
      if (j%4===0) tone(t,155,.32,.96,'sine',42);
      if (j%8===4) {
        hiss(t,.19,.38,1200);
        hiss(t+.013,.12,.19,2200);
        tone(t,195,.12,.24,'triangle',140);
      }
      if (j%2===0 || bar>=24) hiss(t,j%4===2?.14:.05,j%4===2?.23:.09,7200);
      if ([0,3,6,8,10,13,15].includes(j)) {
        const f = hz(bass+([3,10].includes(j)?12:j===13?7:0));
        tone(t,f,.32,.55,'triangle');
        tone(t,f*2,.13,.09,'sawtooth');
      }
      if ([2,7,10,14].includes(j)) for (const n of chord) {
        tone(t,hz(n),.26,.13,'triangle');
        tone(t,hz(n)*1.004,.12,.038,'sawtooth');
      }
      if (bar>=4 && [0,3,6,9,10,14].includes(j)) {
        const n = chord[(bar+(j>>1))%4]+12;
        tone(t,hz(n),.29,.17);
        tone(t+.75*beat,hz(n),.27,.048);
      }
    }
  }
  schedule();
  const timer = setInterval(schedule,50);
  return { now:()=> (ctx.currentTime-start)/beat,
    crash:()=>tone(ctx.currentTime,165,.23,.26,'triangle',43),
    hit:key => tone(ctx.currentTime,hz(key===8?86:key<4?74:81),.14,.12,'triangle'),
    stop() { clearInterval(timer); out.disconnect(); } };
}
