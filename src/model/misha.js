// Rexxar's bear. A replay notes where she is only now and then. In between she does what the
// game's own script has her do: keep to Rexxar's heels and join in on what he attacks, unless he
// sent her somewhere. There she waits, or fights what she was set on, till he calls her back.
import { LOOPS_PER_SECOND } from './constants.js';

const HEEL = 4; // how far behind him she trails, the median of what replays record
const EVERY = 4; // loops between two points of her path
const STRAY = 4 * LOOPS_PER_SECOND; // how long she takes to or from a recorded spot
const LEAP = 10; // map units between two points that only a hearthstone or a gateway covers
const RUN = 5.06 / LOOPS_PER_SECOND; // map units a loop, a hero's speed and 15% more
const HURRY = 1.3; // how much faster she comes back to him
const LEASH = { far: 18, too: 21, grace: 1.75 * LOOPS_PER_SECOND }; // from here on she is called off
const BITE = 1.5; // how close she stands to what she attacks
const CHARGE = { reach: 12, rise: 0.6, stay: 0.4, fall: 1.5 }; // map units, and seconds there and back

const ease = (w) => w * w * (3 - 2 * w);
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** From `a` towards `b`, `step` at the most, and no closer to it than `short`. */
function towards(a, b, step, short = 0) {
  const away = gap(a, b);
  const k = away > short ? Math.min(step, away - short) / away : 0;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

/** How far along a charge begun at `loop` has brought her, from 0 to 1. */
function charged(loop, at) {
  const s = (at - loop) / LOOPS_PER_SECOND;
  const all = CHARGE.rise + CHARGE.stay + CHARGE.fall;
  if (s <= 0 || s >= all) return 0;
  return ease(Math.min(1, s / CHARGE.rise, (all - s) / CHARGE.fall));
}

/**
 * One life of hers as a path [loop, x, y, ...].
 * @param points what is recorded of it, likewise, from birth to death
 * @param end    the loop it lasts to
 * @param owner  loop => {x, y} of Rexxar, or null
 * @param orders [{loop, does, x?, y?, at?}] in order, `does` being 'wait' (at a spot), 'charge'
 *   (at one), 'fight' (what she was set on, `at` being loop => where that is, or null once it is
 *   gone), 'join' (the same for what Rexxar attacks), 'leave' (he no longer does), 'hold' (where
 *   she stands) or 'heel'
 * @param open   (x, y) => the nearest spot she can stand on
 */
export function trail({ points, end, owner, orders = [], open = (x, y) => ({ x, y }) }) {
  const known = [];
  for (let i = 0; i < points.length; i += 3) {
    if (points[i] <= end && points[i] !== known.at(-1)?.loop) known.push({ loop: points[i], x: points[i + 1], y: points[i + 2] });
  }
  if (!known.length) return [];
  const start = known[0].loop;
  const seen = new Map(known.map((k) => [k.loop, k]));
  const loops = new Set(seen.keys());
  for (let loop = start; loop <= end; loop += EVERY) loops.add(loop);
  const line = [...loops].sort((a, b) => a - b);
  let she = known[0];
  let him = owner(start) ?? she;
  let task = null; // what she was told, or null at his heels
  let running = false; // back to him
  let strained = null; // the loop at which the leash went taut
  let charge = null;
  let last = start;
  let next = orders.findIndex((o) => o.loop >= start);
  if (next < 0) next = orders.length;
  const recall = () => {
    running ||= task !== null;
    task = null;
  };
  const free = new Map(line.map((loop) => {
    for (; next < orders.length && orders[next].loop <= loop; next++) {
      const o = orders[next];
      if (o.does === 'charge') charge = { loop: o.loop, ...towards(she, o, CHARGE.reach) };
      else if (o.does === 'heel') recall();
      else if (o.does === 'hold') task = { does: 'wait', ...she };
      else if (o.does === 'wait' || o.does === 'fight') task = o;
      else if (!task || task.does === 'join') { // of herself she only does this when free
        if (o.does === 'join') task = o;
        else recall();
      }
    }
    const step = RUN * (loop - last);
    last = loop;
    const now = owner(loop);
    if (now) {
      if (gap(now, him) > LEAP) { // she travels with him
        task = null;
        running = false;
        she = towards(now, she, HEEL);
      }
      him = now;
      const away = gap(she, him);
      strained = task && away >= LEASH.far ? strained ?? loop : null;
      if (task && (away >= LEASH.too || (strained !== null && loop - strained >= LEASH.grace))) recall();
    }
    const spot = task?.at ? task.at(loop) : task;
    if (task && !spot) recall();
    // Seen elsewhere than where she waits, she must have been called off.
    if (task?.does === 'wait' && seen.has(loop) && gap(she, spot) < 1 && gap(seen.get(loop), spot) > LEAP) recall();
    if (task) she = towards(she, spot, step, task.at ? BITE : 0);
    else if (now) {
      she = towards(she, him, running ? step * HURRY : Infinity, HEEL);
      running &&= gap(she, him) > HEEL + 0.1;
    }
    let { x, y } = she;
    const w = charge ? charged(charge.loop, loop) : 0;
    if (w) [x, y] = [x + (charge.x - x) * w, y + (charge.y - y) * w];
    return [loop, { x, y }];
  }));
  for (const k of known) Object.assign(k, { dx: k.x - free.get(k.loop).x, dy: k.y - free.get(k.loop).y });
  const path = [];
  let n = 0;
  for (const loop of line) {
    while (n < known.length && known[n].loop <= loop) n++;
    const [a, b] = [known[n - 1], known[n]];
    const between = b ? b.loop - a.loop : Infinity;
    let { x, y } = free.get(loop);
    for (const k of b ? [a, b] : [a]) {
      const w = ease(Math.max(0, 1 - Math.abs(loop - k.loop) / Math.min(STRAY, between)));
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
