// Sums that come out the same to the last bit in every browser, on every phone and on the score server, so a recorded
// round plays out again exactly as it did (replay.js). The language promises that for + - * / and Math.sqrt, and not
// for Math.sin, cos, hypot, exp, atan2 or **: the rules (table.js, physics.js, round.js, bonus.js) use these instead.
const TAU = Math.PI * 2, HALF = Math.PI / 2;

export const wrap = a => a - TAU * Math.floor(a / TAU + 0.5);       // an angle, in -PI..PI
export const long = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);

// Taylor's series on a quarter turn at most, good to about 1e-15
export function sin(a) {
  let x = wrap(a);
  if (x > HALF) x = Math.PI - x; else if (x < -HALF) x = -Math.PI - x;
  const q = x * x;
  let sum = 1;
  for (let n = 20; n > 0; n -= 2) sum = 1 - q / (n * (n + 1)) * sum;
  return x * sum;
}
export const cos = a => sin(a + HALF);

export function power(base, n) {                   // n: a whole number, 0 or more
  let all = 1;
  for (let i = 0; i < n && all > 1e-12; i++) all *= base;
  return all;
}
