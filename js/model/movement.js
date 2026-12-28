// Where a hero was between the moments the replay records a position.
//
// A replay stores a hero's position every 15 seconds or so, plus whenever the hero
// is targeted, dies or revives. The gaps are filled by carrying out the player's own
// commands the way the game would, then easing the remaining error across the gap so
// that the track always passes through every recorded position.
import { LOOPS_PER_SECOND, STEP } from './constants.js';

const RIDING = 1.3; // a mount's speed, against walking
const MOUNT_LOOPS = 18; // spent standing while mounting up
const REST_LOOPS = 80; // a rider at rest this long has most likely got off to fight
const FIGHTING = 0.7; // an attack-move stops for whatever it meets
const CAST_LOOPS = 3; // an ability holds a hero up this long
const CAST_REACH = 8; // and is walked towards from further away than this
const FRIEND_REACH = 1.5; // how close a hero follows an ally
const TELEPORT = 8 / LOOPS_PER_SECOND; // faster than any mount
const TELEPORT_MIN = 15;
const HEARTH_LOOPS = 104;
const HALL_RADIUS = 22;

// Heroes get slowed, sped up, stunned and body-blocked, none of which is recorded. Each
// stretch is walked at a few speeds and the one that ends nearest the truth is kept.
const HASTES = [0.6, 0.8, 1, 1.2];
const HASTE_DOUBT = 0.15; // the error, per unit walked, that an unusual speed must save

const WALKS = [4.4, 4.62, 4.83]; // units per second
const REACHES = [1.5, 2.5, 4, 5.5, 7]; // attack range
const USUAL = { walk: WALKS[1] / LOOPS_PER_SECOND, reach: REACHES[3] };

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Index of the first command at or after `loop`. */
function firstFrom(commands, loop) {
  let lo = 0;
  let hi = commands.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (commands[mid].loop < loop) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Carries out commands from `start.x, start.y` between two loops, writing one sample per
 * STEP. `start` also holds what the hero was already doing; the result holds the same, so
 * the next stretch can go on from it.
 */
function act(start, from, until, { commands, pace, route }, haste = 1) {
  let { x, y, goal = null, riding = false, mounting = false, busy = 0, rested = 0 } = start;
  let corners = null;
  let corner = 0;
  let walked = 0;
  const points = [];
  const rides = []; // loops at which the hero got on (even) and off (odd)
  const aimFor = (next) => {
    goal = next;
    corners = goal && route ? route(x, y, goal.x, goal.y) : null;
    corner = 0;
  };
  const ride = (on, loop) => {
    if (riding !== on) rides.push(loop);
    riding = on;
  };
  if (riding) rides.push(from);
  if (goal) aimFor(goal);

  let i = firstFrom(commands, from);
  for (let loop = from; loop <= until; loop++) {
    for (; i < commands.length && commands[i].loop <= loop; i++) {
      const c = commands[i];
      if (c.kind === 'go') aimFor({ x: c.x, y: c.y, reach: 0, speed: 1 });
      else if (c.kind === 'fight') aimFor({ x: c.x, y: c.y, reach: 0, speed: FIGHTING });
      else if (c.kind === 'follow') {
        aimFor({ x: c.x, y: c.y, reach: c.foe ? pace.reach : FRIEND_REACH, speed: 1, foe: c.foe });
      } else if (c.kind === 'stop') aimFor(null);
      else if (c.kind === 'aim') {
        ride(false, loop);
        aimFor(Math.hypot(c.x - x, c.y - y) > CAST_REACH ? { x: c.x, y: c.y, reach: CAST_REACH, speed: 1 } : null);
        busy = Math.max(busy, loop + CAST_LOOPS);
      } else if (c.kind === 'cast') ride(false, loop);
      else if (c.kind === 'hearth') aimFor(null);
      else if (c.kind === 'mount' && !riding && loop >= busy) {
        mounting = true;
        busy = loop + MOUNT_LOOPS;
      }
    }
    if (mounting && loop >= busy) {
      mounting = false;
      ride(true, loop);
    }
    if (loop % STEP === 0) points.push(loop, x, y);
    if (goal || !riding) rested = 0;
    else if (++rested > REST_LOOPS) ride(false, loop);
    if (!goal || loop < busy) continue;
    if (goal.reach && Math.hypot(goal.x - x, goal.y - y) <= goal.reach) {
      if (goal.foe) ride(false, loop);
      goal = null;
      continue;
    }
    let left = pace.walk * haste * goal.speed * (riding ? RIDING : 1);
    while (left > 0) {
      const turning = corners && corner < corners.length;
      const tx = turning ? corners[corner] : goal.x;
      const ty = turning ? corners[corner + 1] : goal.y;
      const d = Math.hypot(tx - x, ty - y);
      if (d > left) {
        x += ((tx - x) / d) * left;
        y += ((ty - y) / d) * left;
        walked += left;
        break;
      }
      x = tx;
      y = ty;
      walked += d;
      left -= d;
      if (!turning) {
        goal = null;
        break;
      }
      corner += 2;
    }
  }
  if (riding) rides.push(until);
  return { points, rides, walked, x, y, goal, riding, mounting, busy, rested };
}

/** The loop a hearthstone finished in (a, b), if that is how the hero got home. */
function hearthLoop(a, b, commands, hall) {
  if (!hall || dist(b, hall) > HALL_RADIUS || dist(a, hall) < HALL_RADIUS * 2) return null;
  for (let i = firstFrom(commands, b.loop) - 1; i >= 0; i--) {
    const c = commands[i];
    const end = c.loop + HEARTH_LOOPS;
    if (end <= a.loop) return null;
    if (c.kind === 'hearth' && end <= b.loop + STEP) return Math.min(end, b.loop);
  }
  return null;
}

/**
 * @param anchors  recorded positions [{loop, x, y, spawn?, struck?}] sorted by loop; `spawn`
 *   marks a position the hero did not walk to (birth, revival), `struck` one known
 *   because an enemy aimed at the hero there.
 * @param commands what the player asked for, from readOrders
 * @param hall     {x, y} of the team's hall of storms, if known
 * @param deaths   [{loop, until}] during which the hero does not move
 * @param pace     from paceOf
 * @param route    from makeRouter; without it heroes walk in straight lines
 * @returns track: Float32Array of x, y pairs, one per STEP loops, NaN before the first
 *   anchor; rides: [[from, to], ...] loops spent mounted
 */
export function buildTrack(hero, loops) {
  const { anchors, commands = [], deaths = [], hall = null, pace = USUAL, route = null } = hero;
  const count = Math.floor(loops / STEP) + 1;
  const track = new Float32Array(count * 2).fill(NaN);
  const rides = [];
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
  const orders = { commands, pace, route };
  /** Writes a stretch down as it was acted out, and goes on from its end. */
  const keep = (run) => {
    for (let k = 0; k < run.points.length; k += 3) put(run.points[k], run.points[k + 1], run.points[k + 2]);
    addRides(rides, run.rides);
    return run;
  };

  let now = {}; // what the hero is doing
  let d = 0;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    const end = b ? b.loop : loops + 1;
    while (d < deaths.length && deaths[d].until <= a.loop) d++;
    const dead = d < deaths.length && deaths[d].loop <= a.loop;
    if (dead || a.spawn) now = {};
    if (dead || b?.spawn) {
      hold(a.loop, end, a);
      continue;
    }
    now = { ...now, x: a.x, y: a.y };
    if (a.struck) now.riding = false; // whatever an enemy aimed knocks a rider off
    if (!b) {
      keep(act(now, a.loop, loops, orders));
      continue;
    }

    let start = a;
    let startLoop = a.loop;
    const home = hearthLoop(a, b, commands, hall);
    const gap = dist(a, b);
    if (home !== null) {
      if (home > a.loop) keep(act(now, a.loop, home - 1, orders));
      start = hall;
      startLoop = home;
      now = { x: hall.x, y: hall.y };
    } else if (gap > TELEPORT_MIN && gap / (b.loop - a.loop || 1) > TELEPORT) {
      now = keep(act(now, a.loop, b.loop - 1, orders));
      continue;
    }

    let run = null;
    for (const haste of HASTES) {
      const tried = act(now, startLoop, b.loop, orders, haste);
      const error = dist(tried, b);
      const doubt = error + HASTE_DOUBT * Math.abs(Math.log(haste)) * Math.max(tried.walked, 6);
      if (!run || doubt < run.doubt) run = Object.assign(tried, { error, doubt });
    }
    const span = b.loop - startLoop || 1;
    // Commands that lead further away than standing still belong to something else the
    // player controls, or were refused. Ignore them for this stretch.
    const believed = run.error <= dist(start, b) + 4;
    const errX = b.x - run.x;
    const errY = b.y - run.y;
    for (let k = 0; k < run.points.length; k += 3) {
      const loop = run.points[k];
      const f = (loop - startLoop) / span;
      if (believed) put(loop, run.points[k + 1] + errX * f, run.points[k + 2] + errY * f);
      else put(loop, start.x + (b.x - start.x) * f, start.y + (b.y - start.y) * f);
    }
    addRides(rides, run.rides);
    now = believed ? run : { ...run, goal: now.goal };
  }
  return { track, rides };
}

function addRides(rides, loops) {
  for (let i = 0; i < loops.length; i += 2) {
    const last = rides.at(-1);
    if (last && loops[i] <= last[1] + 1) last[1] = loops[i + 1];
    else rides.push([loops[i], loops[i + 1]]);
  }
}

/**
 * How fast this hero walks and from how far it attacks. Neither is recorded, and patches
 * change both, so they are found by trying: the right ones make commands lead from one
 * recorded position to the next.
 */
export function paceOf({ anchors, commands, deaths = [] }) {
  if (!commands.length) return USUAL;
  let best = null;
  for (const walk of WALKS) {
    for (const reach of REACHES) {
      const pace = { walk: walk / LOOPS_PER_SECOND, reach };
      let error = 0;
      let now = {};
      let d = 0;
      for (let i = 0; i + 1 < anchors.length; i++) {
        const [a, b] = [anchors[i], anchors[i + 1]];
        while (d < deaths.length && deaths[d].until <= a.loop) d++;
        if (deaths[d]?.loop <= a.loop || b.spawn) {
          now = {};
          continue;
        }
        now = act({ ...(a.spawn ? {} : now), x: a.x, y: a.y }, a.loop, b.loop, { commands, pace });
        error += Math.min(12, dist(now, b)); // capped, so that teleports do not decide it
      }
      if (!best || error < best.error) best = { error, pace };
    }
  }
  return best.pace;
}
