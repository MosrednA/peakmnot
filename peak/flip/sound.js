import { MnotSounds } from '../../sounds.js';
import { Beat } from '../kit/party.js';

export const sounds = new MnotSounds({ effects:[] });
const levels = { grip:.37, flip:.52, perfect:.38, gold:.17, link:.29, chain:.47,
  thud:.58, clutter:.21, step:.13, miss:.25, terrace:.37, finish:.61 };
const buffers = new Map(), voices = new Set();
const scale = [0,2,4,7,9,12,14,16,19];
let loading = false, music = null, finished = false, foot = 0, nextStep = 0;
let lastClutter = -1, lastThud = -1;
const dance = new Beat(60/128);
let lastClock = null;

// The rendered terrace loop starts 40 ms before its first downbeat.
function musicTime() {
  return music && audible() ? sounds.context.currentTime-music.start-.04 : null;
}

export function danceBeat(dt) {
  const clock = musicTime();
  // Follow actual playback across slow frames. While muted the kit keeps time itself.
  if (clock !== null && lastClock !== null && clock >= lastClock) dt = clock-lastClock;
  lastClock = clock;
  return dance.update(dt,clock);
}

function audible() {
  return sounds.enabled && !sounds.paused && sounds.context?.state === 'running';
}

function play(id, rate=1, pan=0, volume=1) {
  if (!audible() || !buffers.has(id)) return;
  const loop = id === 'terrace';
  if (!loop && id !== 'finish' && voices.size >= 16) return;
  const ctx = sounds.context, source = ctx.createBufferSource(), gain = ctx.createGain();
  source.buffer = buffers.get(id);
  source.loop = loop;
  source.playbackRate.value = rate;
  gain.gain.value = levels[id]*volume;
  source.connect(gain);
  if (pan) {
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    gain.connect(stereo).connect(sounds.master);
  } else gain.connect(sounds.master);
  const start = ctx.currentTime+(id === 'finish' ? dance.lead*dance.seconds : 0);
  const voice = { source, gain, start };
  voices.add(voice);
  source.onended = () => {
    voices.delete(voice);
    source.disconnect();
    gain.disconnect();
    if (music === voice) music = null;
  };
  source.start(start);
  return voice;
}

function fade({source,gain}) {
  const now = sounds.context.currentTime;
  gain.gain.setTargetAtTime(0,now,.018);
  source.stop(now+.1);
}

function sync() {
  if (!audible()) {
    for (const voice of voices) fade(voice);
    music = null;
    return;
  }
  if (!loading) {
    loading = true;
    for (const id of Object.keys(levels)) void load(id);
  }
  if (!music) music = play('terrace');
}

async function load(id) {
  try {
    // Name the extension in each pattern so the build bundles only these, not the WAV masters beside them.
    const url = id === 'terrace' || id === 'finish' ? new URL(`../../audio/flip/${id}.mp3`,import.meta.url)
      : new URL(`../../audio/flip/${id}.m4a`,import.meta.url);
    const response = await fetch(url);
    if (!response.ok) throw new Error('HTTP '+response.status);
    buffers.set(id,await sounds.context.decodeAudioData(await response.arrayBuffer()));
    if (id === 'terrace') sync();
  } catch (error) {
    console.warn('Cannot load Table Flip audio',id,error);
  }
}

sounds.onStateChange(sync);
addEventListener('blur',() => sounds.pause());
addEventListener('focus',() => sounds.resume());

export function restartAudio() {
  for (const voice of voices) if (voice !== music || finished) fade(voice);
  if (finished) music = null;
  finished = false;
  nextStep = 0;
  sync();
}

export function footsteps(game) {
  if (!game.running || game.done || game.time < nextStep) return;
  nextStep = game.time+.176;
  play('step',++foot%2 ? .93 : 1.09);
}

export function cue(event,game,at,mass=8) {
  if (finished) return;
  if (event === 'finish') {
    finished = true;
    lastClock = musicTime();
    dance.start(lastClock,0);
    const sting = play('finish');
    if (music && sting) {
      // Keep the dance beat running and bring it back up under the final chord.
      const level = music.gain.gain;
      level.setTargetAtTime(levels.terrace*.14,sting.start,.04);
      level.setTargetAtTime(levels.terrace,sting.start+sting.source.buffer.duration-.9,.2);
    }
    return;
  }
  if (!audible()) return;
  const now = sounds.context.currentTime;
  const pan = at ? Math.max(-.8,Math.min(.8,(at.x-game.pos.x)/9)) : 0;
  const pitch = (8/mass)**.4;
  if (event === 'thud') {
    if (now-lastThud < .05) return;
    lastThud = now;
    play('thud',pitch,pan,(mass/8)**.2);
  } else if (event === 'clutter') {
    if (now-lastClutter < .14) return;
    lastClutter = now;
    play('clutter',pitch,pan);
  } else if (event === 'chain') {
    play('chain',pitch,pan);
    play('link',2**(scale[Math.min(game.combo,scale.length-1)]/12),pan);
  } else if (event === 'perfect' || event === 'flip') {
    play('flip',pitch,0,.68+.32*game.power);
    if (event === 'perfect') play('perfect');
  } else play(event,event === 'grip' ? pitch : 1);
}
