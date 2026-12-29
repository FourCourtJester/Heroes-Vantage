// Small sums that the model and the view both need.

/** The nearest number to `v` from `low` to `high`; `low` if they are the wrong way round. */
export const clamp = (v, low = 0, high = 1) => Math.max(low, Math.min(high, v));

/** From 0 to 1, fast at first and then slowing down. */
export const easeOut = (t) => 1 - (1 - clamp(t)) ** 3;

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** How many of the numbers from 0 up to `count` pass `test`, when all that do come first. */
export function countWhile(count, test) {
  let low = 0;
  let high = count;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (test(middle)) low = middle + 1;
    else high = middle;
  }
  return low;
}
