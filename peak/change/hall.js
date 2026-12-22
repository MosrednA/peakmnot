// The Hall of Fame's "Watch run" and "Race ghost" (peak/replays/controller.js has their controls). A recorded round is
// its buttons (record.js), so both play it with the game's own rules: Watcher on the page's round, with every sound
// and spark, Ghost on a round of its own that only shows a see-through Mnot and its score.
import { Can } from './can.js';
import { playTo } from './replay.js';
import { TICKS, startOf } from './record.js';

const JUMP = 1.5;                                  // s: a move further on than this is a jump in time (controller.js)
const GHOST = 0.5;                                 // its opacity: more than the other games', on a dark floor

export class Watcher {
  // jumped(back): after a jump in time, to put the page right; mute(on): no sounds or sparks meanwhile
  constructor({ replay, round, root, mute, jumped }) {
    Object.assign(this, { replay, round, root, mute, jumped, phase: 0, start: startOf(replay.inputs), t: 0, fresh: true });
    this.duration = (replay.ticks - this.start) / TICKS;
  }
  // The controls say where to (more than once a frame, while somebody drags); the page goes there once a frame.
  seek(t) { this.t = Math.max(0, Math.min(this.duration, Number(t) || 0)); }
  // on to where the controls are; how many seconds of the round that was
  step() {
    const { round, replay } = this, to = this.start + Math.round(this.t * TICKS), from = round.ticks;
    if (this.fresh || to < from || to - from > JUMP * TICKS) {
      this.mute(true);
      try { playTo(round, replay, to); } finally { this.mute(false); }
      this.fresh = false;
      this.jumped();
      return 0;
    }
    playTo(round, replay, to);
    return (round.ticks - from) / TICKS;
  }
  dispose() {}
}

export class Ghost {
  // Round: the rules (round.js); mnot: a model of its own; parent, rails: what the page's cans go by
  constructor({ replay, Round, mnot, parent, rails }) {
    const trail = { rainbow: { value: 0 }, reset() {}, push() {} };
    Object.assign(this, { replay, round: new Round(), can: new Can(mnot, '#ffffff', { parent, rails, fx: { trail: () => trail } }), phase: 0,
      start: startOf(replay.inputs), t: 0 });
    this.root = mnot.root;
    this.duration = (replay.ticks - this.start) / TICKS;
    seeThrough(this.can.outer);
    this.can.outer.visible = false;
  }
  get score() { return this.round.score + (this.round.bonus?.points ?? 0); }
  seek(t) {
    this.t = Math.min(t, this.duration);
    playTo(this.round, this.replay, this.start + Math.round(this.t * TICKS));
  }
  // once a frame; here: whether the player is at the table too
  update(dt, here) {
    const { round, can } = this, [ball] = round.balls;
    if (!here || !ball || this.t <= 0 || round.bonus || round.state === 'over') { can.outer.visible = false; return; }
    can.update(ball, dt, { charge: ball.wait ? round.charge : 0, act: ball.hold > 0 ? 'LookUp' : null });
  }
  dispose() { this.can.outer.removeFromParent(); }
}

// Its own materials, see-through and casting no shadow (the player's are shared with it: look.js caches)
function seeThrough(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = false;
    const clear = [o.material].flat().map(m => {
      const own = Object.assign(m.clone(), { transparent: true, opacity: Math.min(m.opacity ?? 1, GHOST), depthWrite: false });
      if (own.alphaTest) own.alphaTest = Math.min(own.alphaTest, GHOST / 2);
      if (own.userData.outlineParameters) own.userData.outlineParameters.alpha = GHOST;
      return own;
    });
    o.material = Array.isArray(o.material) ? clear : clear[0];
  });
}
