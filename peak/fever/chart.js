export const beat = 60 / 112;
export const keys = ['KeyA','KeyW','KeyS','KeyD','ArrowLeft','ArrowUp','ArrowDown','ArrowRight','Space'];
export const glyph = ['←','↑','↓','→'];
export const labels = ['A','W','S','D','←','↑','↓','→','SPACE'];
export const windowSec = 0.175;
export const sections = ['Left hand','Right hand','Switch it up','Mirror moves','Disco point','Freestyle','Double trouble','Last dance'];
// Each cell lasts one beat. Lowercase letters play the left lane, capitals the right.
const bars = [
  'a . d . w . s .', 'a d . w s . a .',
  'R . L . U . D .', 'R L . U D . R .',
  'a R w U s D d L', 'a a R R w U * .',
  'aR . dL . wU . sD .', 'aR dL aR . wU sD * .',
  'wD . sU . wD sU wD .', 'aL dR aL dR wU . * .',
  '. . . . . . . .', '. . . . . . . .',
  'a R aR . d L dL .', 'w U wU sD wD sU * .',
  'aL dR wD sU aR dL * .', 'wU sD aR dL wD sU * .'
];
export const length = bars.length * 8;
export function chart() {
  return bars.join(' ').split(' ').flatMap((cell, i) => cell === '.' ? [] :
    [...cell].map(c => ({ i, key: 'awsdLUDR*'.indexOf(c), done: false })));
}
export function round() {
  const notes = chart();
  const stats = { score:0, combo:0, best:0, perfect:0, good:0, missed:0, freestyle:0 };
  const free = new Map();
  function miss() { stats.combo = 0; stats.missed++; }
  function advance(b) {
    let expired = false;
    for (const n of notes) {
      if (!n.done && (b - n.i) * beat > windowSec) {
        n.done = true;
        expired = true;
        miss();
      }
    }
    return expired;
  }
  function press(key,b) {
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
    stats.best = Math.max(stats.best, ++stats.combo);
    stats.score += (perfect ? 100 : 60) * Math.min(4,1+Math.floor(stats.combo/10));
    return perfect ? 'Perfect!' : 'Good!';
  }
  return { notes, stats, advance, press };
}
