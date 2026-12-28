// Where a hero was between the moments the replay records a position.
//
// A replay stores a hero's position every 15 seconds or so, plus whenever the hero
// is targeted, dies or revives. The gaps are filled by walking the player's own move
// orders, then easing the remaining error across the gap so that the track always
// passes through every recorded position.
import { LOOPS_PER_SECOND, STEP } from './constants.js';

const WALK = 4.4 / LOOPS_PER_SECOND; // units per loop
const TELEPORT = 8 / LOOPS_PER_SECOND; // faster than any mount
const TELEPORT_MIN = 15;
const HEARTH_LOOPS = 104;
const HALL_RADIUS = 22;

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Walks move orders from `from` until `until`, writing one sample per STEP. */
function walk(from, startLoop, until, orders, first) {
  let i = first;
  let target = null;
  let { x, y } = from;
  while (i < orders.length && orders[i].loop <= startLoop) target = orders[i++];
  if (target && target.loop < from.since) target = null;
  const points = [];
  for (let loop = startLoop; loop <= until; loop++) {
    while (i < orders.length && orders[i].loop <= loop) target = orders[i++];
    if (loop % STEP === 0) points.push(loop, x, y);
    if (target) {
      const dx = target.x - x;
      const dy = target.y - y;
      const d = Math.hypot(dx, dy);
      if (d <= WALK) {
        x = target.x;
        y = target.y;
      } else {
        x += (dx / d) * WALK;
        y += (dy / d) * WALK;
      }
    }
  }
  return { points, x, y };
}

function indexBefore(list, loop) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].loop <= loop) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}

/** The loop a hearthstone finished in (a, b), judged by a cast followed by standing still. */
function hearthLoop(a, b, casts, orders, hall) {
  if (!hall || dist(b, hall) > HALL_RADIUS || dist(a, hall) < HALL_RADIUS * 2) return null;
  for (let i = casts.length - 1; i >= 0 && casts[i].loop >= a.loop; i--) {
    if (casts[i].loop > b.loop) continue;
    const start = casts[i].loop;
    const end = start + HEARTH_LOOPS;
    if (end > b.loop + STEP) continue;
    const next = orders[indexBefore(orders, start) + (orders[0]?.loop <= start ? 1 : 0)];
    if (!next || next.loop >= end - 8) return Math.min(end, b.loop);
  }
  return null;
}

/**
 * @param anchors recorded positions [{loop, x, y, spawn?}] sorted by loop; `spawn`
 *   marks a position the hero did not walk to (birth, revival).
 * @param orders  move orders [{loop, x, y}] sorted by loop
 * @param casts   abilities used without a target [{loop}] sorted by loop
 * @param hall    {x, y} of the team's hall of storms, if known
 * @param deaths  [{loop, until}] during which the hero does not move
 * @returns Float32Array of x, y pairs, one per STEP loops; NaN before the first anchor
 */
export function buildTrack({ anchors, orders = [], casts = [], deaths = [], hall = null }, loops) {
  const count = Math.floor(loops / STEP) + 1;
  const track = new Float32Array(count * 2).fill(NaN);
  const put = (loop, x, y) => {
    const i = Math.floor(loop / STEP);
    if (i >= 0 && i < count) {
      track[i * 2] = x;
      track[i * 2 + 1] = y;
    }
  };
  const hold = (from, to, p) => {
    for (let l = Math.ceil(from / STEP) * STEP; l < to; l += STEP) put(l, p.x, p.y);
  };
  let since = 0; // orders given before the last spawn are void
  let d = 0;

  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (a.spawn) since = a.loop;
    const end = b ? b.loop : loops + 1;
    while (d < deaths.length && deaths[d].until <= a.loop) d++;
    const dead = d < deaths.length && deaths[d].loop <= a.loop;
    if (dead) {
      hold(a.loop, end, a);
      continue;
    }
    const first = indexBefore(orders, a.loop);
    if (!b) {
      const { points } = walk({ x: a.x, y: a.y, since }, a.loop, loops, orders, first);
      for (let k = 0; k < points.length; k += 3) put(points[k], points[k + 1], points[k + 2]);
      continue;
    }
    if (b.spawn) {
      hold(a.loop, end, a);
      continue;
    }

    let start = a;
    let startLoop = a.loop;
    const home = hearthLoop(a, b, casts, orders, hall);
    const gap = dist(a, b);
    if (home !== null) {
      const { points } = walk({ x: a.x, y: a.y, since }, a.loop, home - 1, orders, first);
      for (let k = 0; k < points.length; k += 3) put(points[k], points[k + 1], points[k + 2]);
      start = hall;
      startLoop = home;
      since = home - HEARTH_LOOPS;
    } else if (gap > TELEPORT_MIN && gap / (b.loop - a.loop || 1) > TELEPORT) {
      const { points } = walk({ x: a.x, y: a.y, since }, a.loop, b.loop - 1, orders, first);
      for (let k = 0; k < points.length; k += 3) put(points[k], points[k + 1], points[k + 2]);
      continue;
    }

    const from = { x: start.x, y: start.y, since };
    const path = walk(from, startLoop, b.loop, orders, indexBefore(orders, startLoop));
    const errX = b.x - path.x;
    const errY = b.y - path.y;
    const span = b.loop - startLoop || 1;
    // Orders that lead further away than standing still belong to something else the
    // player controls, or were refused. Ignore them for this stretch.
    const useOrders = Math.hypot(errX, errY) <= dist(start, b) + 4;
    for (let k = 0; k < path.points.length; k += 3) {
      const loop = path.points[k];
      const f = (loop - startLoop) / span;
      if (useOrders) put(loop, path.points[k + 1] + errX * f, path.points[k + 2] + errY * f);
      else put(loop, start.x + (b.x - start.x) * f, start.y + (b.y - start.y) * f);
    }
  }
  return track;
}
