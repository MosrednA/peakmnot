// The title: Mnot on the spiral in the launch lane, waiting to be bought, the lit machine rising behind it. On the
// kit's TitleScreen (peak/kit/title.js), which glides into the game's camera.
import { TitleScreen } from '../kit/title.js';

const TIPS = [
  'Tip: the machine is called Vendor. You are its last can. It has noticed.',
  'Tip: exact change only. The machine has never given change and is not starting now.',
  'Tip: a coin that is too much turns grey. Fly through it with dignity.',
  'Tip: paid in full? Then the hole in the middle is the way out.',
  'Tip: six locks in the floor hold the lock-in. Roll over them all.',
  'Tip: shaking the machine helps. Twice.',
  'Tip: let go of the spiral in the purple. The purple is for shortcuts.',
  'Tip: the card reader takes 1337. It is on the walls, for security.',
  'Tip: The Scenic Route leaves the building. This is normal.',
];
const TAU = Math.PI * 2;

export class Title extends TitleScreen {
  // spot: Mnot at the start; world(v): from the machine's space to the world's
  constructor({ camera, dom, spot, world, follow }) {
    const at = world(spot.clone());
    super({ camera, dom, tips: TIPS, anchor: () => at, follow: () => follow });
    Object.assign(this, { spot, world });
    this.fov = 46;
  }

  frame() {
    const t = this.time, narrow = Math.max(0, 1.1 - this.camera.aspect), s = this.spot;
    const dist = 5 + 1.8 * narrow - 0.5 * Math.min(1, t / 7), swing = Math.sin(t * TAU / 26);
    this.world(this.pos.set(s.x - (0.9 + 0.5 * swing) * (1 - narrow), s.y + 3.6 + 1.1 * narrow + 0.15 * Math.sin(t * TAU / 17), s.z + dist));
    this.world(this.look.set(s.x - 1.7 * (1 - narrow), s.y + 1.7 + 0.2 * narrow, s.z - 2.5));
  }
}
