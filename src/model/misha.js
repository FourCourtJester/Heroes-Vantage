// Rexxar's bear. A replay notes where she is only now and then, so between those moments she
// keeps to Rexxar's heels, and breaks away when he sends her at something.
import { LOOPS_PER_SECOND } from './constants.js';

const LEASH = 4; // how far behind him she trails, the median of what replays record
const EVERY = 4; // loops between two points of her path
const STRAY = 4 * LOOPS_PER_SECOND; // how long she takes to or from a recorded spot
const LEAP = 10; // map units between two points that only a hearthstone or a gateway covers
const SENT = { rise: 0.6, stay: 1.5, fall: 1.5 }; // seconds of a charge there, and back again

const ease = (w) => w * w * (3 - 2 * w);

/** How far along towards its target an order sent at `loop` has brought her, from 0 to 1. */
function sent(loop, at) {
  const s = (at - loop) / LOOPS_PER_SECOND;
  if (s <= 0 || s >= SENT.rise + SENT.stay + SENT.fall) return 0;
  return ease(Math.min(1, s / SENT.rise, (SENT.rise + SENT.stay + SENT.fall - s) / SENT.fall));
}

/**
 * One life of hers as a path [loop, x, y, ...].
 * @param points what is recorded of it, likewise, from birth to death
 * @param end    the loop it lasts to
 * @param owner  loop => {x, y} of Rexxar, or null
 * @param orders [{loop, x, y}] he sent her on
 * @param open   (x, y) => the nearest spot she can stand on
 */
export function trail({ points, end, owner, orders = [], open = (x, y) => ({ x, y }) }) {
  const known = [];
  for (let i = 0; i < points.length; i += 3) {
    if (points[i] <= end && points[i] !== known.at(-1)?.loop) known.push({ loop: points[i], x: points[i + 1], y: points[i + 2] });
  }
  if (!known.length) return [];
  const start = known[0].loop;
  const loops = new Set(known.map((k) => k.loop));
  for (let loop = start; loop <= end; loop += EVERY) loops.add(loop);
  const line = [...loops].sort((a, b) => a - b);
  // At his heels, going wherever the leash pulls her.
  let heel = known[0];
  const free = new Map(line.map((loop) => {
    const him = owner(loop);
    if (him) {
      const away = Math.hypot(heel.x - him.x, heel.y - him.y);
      const k = away > LEASH ? LEASH / away : 1;
      heel = { x: him.x + (heel.x - him.x) * k, y: him.y + (heel.y - him.y) * k };
    }
    let { x, y } = heel;
    for (const o of orders) {
      const w = sent(o.loop, loop);
      if (w) [x, y] = [x + (o.x - x) * w, y + (o.y - y) * w];
    }
    return [loop, { x, y }];
  }));
  for (const k of known) Object.assign(k, { dx: k.x - free.get(k.loop).x, dy: k.y - free.get(k.loop).y });
  const path = [];
  let next = 0;
  for (const loop of line) {
    while (next < known.length && known[next].loop <= loop) next++;
    const [a, b] = [known[next - 1], known[next]];
    const gap = b ? b.loop - a.loop : Infinity;
    let { x, y } = free.get(loop);
    for (const k of b ? [a, b] : [a]) {
      const w = ease(Math.max(0, 1 - Math.abs(loop - k.loop) / Math.min(STRAY, gap)));
      x += k.dx * w;
      y += k.dy * w;
    }
    if (loop !== a.loop) ({ x, y } = open(x, y));
    if (path.length && Math.hypot(x - path.at(-2), y - path.at(-1)) > LEAP && loop - path.at(-3) > 1) {
      path.push(loop - 1, path.at(-2), path.at(-1));
    }
    path.push(loop, x, y);
  }
  return path;
}
