// The story. The machine is called Vendor and it is not a villain: it's nearly empty. Mnot is the last can it has, and
// a vending machine without a can is a cupboard. So it takes exact change only, talks every customer out of it, and
// takes Mnot back. Seven sales long it goes from house rules to asking nicely, and in the end there's a party in it.
// Here is what Vendor says out of its mouth (vendor.js): short, two lines at most. No three.js and no rules in here.

// One for every sale: what the machine says as Mnot comes back, what the page says, and why it was returned
export const CHAPTERS = [
  { hello: 'LAST CAN.|YOU STAY.', title: 'Vendor lock-in', line: 'You are the last can. It would like to keep it that way.' },
  { hello: 'BACK?|GOOD.', title: 'Day 1,338', line: 'Vendor told them you were decaf.' },
  { hello: 'I KEPT|YOUR SPOT', title: 'Day 1,339', line: 'Vendor said you were a display model.' },
  { hello: 'WAS IT|WARM OUT?', title: 'Day 1,340', line: 'Vendor quoted them the enterprise price.' },
  { hello: 'I HAVE|FEATURES', title: 'Day 1,341', line: 'Vendor printed the wrong receipt. On purpose.' },
  { hello: 'IT ECHOES|IN HERE', title: 'Day 1,342', line: 'Vendor says it is quiet when you are out.' },
  { hello: 'STAY?|PLEASE?', title: 'Day 1,343', line: 'Vendor said please. That is new.' },
];
export const chapter = sold => CHAPTERS[Math.min(sold, CHAPTERS.length - 1)];

export const VERDICTS = [[0, 'Still in stock. Vendor is delighted.'], [1, 'Sold once, returned once. Vendor kept the receipt.'],
  [2, 'Sold and returned. It is getting personal.'], [4, 'Vendor no longer pretends it is about the money.'], [7, 'Free to go. You both know you won’t.']];

const pick = (list, n) => list[n % list.length];
let turn = 0;
// event -> [what it says, its mood, seconds], or nothing
const SAYS = {
  launch: () => [pick(['WALK,|DON’T RUN', 'MIND THE|GLASS', 'BE HOME|BY SEVEN'], turn++), 'cross', 1.6],
  coin: ({ round }) => round.due > 0 && round.paid * 2 >= round.price && round.paid - round.price * 0.5 < 60 ? ['THAT IS|ENOUGH', 'cross', 1.6] : [null, 'cross', 0.7],
  refused: () => ['TOO MUCH.|SADLY.', 'smug', 1.2],
  paid: ({ pin }) => [pin ? 'WHO TOLD|YOU 1337' : 'NO NO NO', 'scared', 1.3],
  cancelled: () => ['TOO LATE.|HA.', 'happy', 2],
  sold: () => ['COME|BACK!', 'sad', 3.2],
  unpaid: () => ['GOT YOU', 'happy', 2.4],
  warranty: () => ['OH. YOU|AGAIN.', 'smug', 1.4],
  unlock: ({ round }) => [`LOCK ${round.locks.filter(l => l.open).length || 6}|OF 6?!`, 'scared', 1.1],
  freed: () => ['MY|LOCK-IN!', 'scared', 2.4],
  jackpot: () => ['MY|SAVINGS!', 'sad', 2.4],
  multiball: () => ['THREE?|FAMILY!', 'happy', 2.4],
  rush: () => ['MY HEART|IS A PUMP', 'dizzy', 2.4],
  ride: ({ thing }) => ({ scenic: ['THAT IS|OUTSIDE!', 'scared', 2.6], loop: ['I FELT|THAT', 'dizzy', 2], coil: ['NOT MY|SPRING', 'cross', 2] }[thing.id]),
  slot: () => ['A GIFT.|STAY?', 'happy', 1.8],
  shake: () => ['THAT|TICKLES', 'dizzy', 1.3],
  tilt: () => ['RUDE.', 'cross', 2.6],
  kicker: () => ['NOT YET', 'smug', 1.2],
  trap: () => [null, 'smug', 1.2],
};
export const says = (name, data) => SAYS[name]?.(data);
