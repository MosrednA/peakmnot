// The pause, as a cassette: the music winds down (music.js), and the picture freezes like a tape on pause, torn into
// strips that shiver, with a band of noise rolling through it. It's one still of the table, drawn over it, so a paused
// game costs next to nothing.

const FPS = 14, OUT = 0.32;                        // as jumpy as a tape; seconds the picture takes to come back
const WIDE = 640;                                  // of the still, in pixels: a tape was never sharp

export class Tape {
  // el: the page's #tape, with its canvas; source: the game's canvas
  constructor(el, source) {
    const canvas = el.querySelector('canvas');
    Object.assign(this, { el, source, canvas, g: canvas.getContext('2d'), still: document.createElement('canvas'), on: false, time: 0, drawn: -1, left: 0 });
  }

  // right after the game has drawn a frame, or there's nothing to take
  stop() {
    const { canvas, still, source } = this;
    canvas.width = still.width = WIDE;
    canvas.height = still.height = Math.max(1, Math.round(WIDE * source.height / source.width));
    const g = still.getContext('2d');
    g.filter = 'saturate(0.72) contrast(1.12) brightness(0.86)';
    g.drawImage(source, 0, 0, still.width, still.height);
    Object.assign(this, { on: true, time: 0, drawn: -1, left: OUT });
    this.el.hidden = false;
    this.el.classList.remove('going');
    this.draw(1);
  }
  play() { this.on = false; this.el.classList.add('going'); }

  // once a frame, while it's on and until it has gone
  update(dt) {
    if (this.el.hidden) return;
    this.time += dt;
    if (!this.on && (this.left -= dt) <= 0) { this.el.hidden = true; return; }
    const frame = Math.floor(this.time * FPS);
    if (frame === this.drawn) return;
    this.drawn = frame;
    // the tape stops with a lurch, then only shivers; off it goes with another
    this.draw(this.on ? Math.max(0.12, 1 - this.time / 0.8) : 1);
  }

  draw(wild) {
    const { g, still, time } = this, { width: w, height: h } = still, rnd = Math.random;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    const roll = h * (1 - time * 0.17 % 1.25), thick = h * 0.09, drop = wild > 0.3 ? (rnd() - 0.5) * h * 0.05 * wild : 0;
    for (let y = 0; y < h;) {
      const tall = Math.min(h - y, 3 + Math.floor(rnd() * 13)), near = Math.max(0, 1 - Math.abs(y - roll) / thick);
      const off = Math.round((rnd() - 0.5) * (2 + 46 * wild * rnd()) + near * (12 + 30 * rnd()));
      g.drawImage(still, 0, Math.max(0, Math.min(h - tall, y + drop)), w, tall, off, y, w, tall);
      if (off > 0) g.drawImage(still, 0, y, 1, tall, 0, y, off, tall); else if (off < 0) g.drawImage(still, w - 1, y, 1, tall, w + off, y, -off, tall);
      y += tall;
    }
    // the colours don't line up any more
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = 0.2;
    g.drawImage(this.canvas, 3 + 7 * wild, 0);
    g.globalCompositeOperation = 'source-over';
    // the noise bar, and a few drop-outs anywhere
    for (let i = 0; i < 46; i++) {
      g.globalAlpha = 0.25 + 0.6 * rnd();
      g.fillStyle = rnd() < 0.8 ? '#fff' : '#ff9ad0';
      g.fillRect(rnd() * w, i < 38 ? roll + (rnd() - 0.5) * thick * 1.5 : rnd() * h, 4 + 60 * rnd() * rnd(), 1.5);
    }
    g.globalAlpha = 0.16;
    g.fillStyle = '#0b0a26';
    for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
    g.globalAlpha = 1;
  }
}
