// Where a hero was between the moments the replay records a position.
//
// A replay stores a hero's position every 15 seconds or so, plus whenever the hero
// is targeted, dies or revives. The gaps are filled by carrying out the player's own
// commands the way the game would, then easing the remaining error across the gap so
// that the track always passes through every recorded position.
import { LOOPS_PER_SECOND, STEP } from './constants.js';
import { countWhile, dist } from './maths.js';
import { isWall, nearestOpen } from './walls.js';
import { onSameFloor, throughShafts } from './shafts.js';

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
const HOMEWARD = 16; // how far off the way from the hall may end for a hearthstone nobody broke off
const ASTRAY = 12; // someone told to go inside a wall goes to the open spot nearest it
const HASTY = (10 / LOOPS_PER_SECOND) * STEP; // the most a hero is hurried round a wall in one sample
const NUDGE = 4; // how far a hero found inside a wall is moved out of it

// Heroes get slowed, sped up, stunned and body-blocked, none of which is recorded. Each
// stretch is walked at a few speeds and the one that ends nearest the truth is kept.
const HASTES = [0.6, 0.8, 1, 1.2];
const HASTE_DOUBT = 0.15; // the error, per unit walked, that an unusual speed must save

const WALKS = [4.4, 4.62, 4.83]; // units per second
const REACHES = [1.5, 2.5, 4, 5.5, 7]; // attack range
const USUAL = { walk: WALKS[1] / LOOPS_PER_SECOND, reach: REACHES[3] };


/** Index of the first command at or after `loop`. */
const firstFrom = (commands, loop) => countWhile(commands.length, (i) => commands[i].loop < loop);

/**
 * Carries out commands from `start.x, start.y` between two loops, writing one sample per
 * STEP. `start` also holds what the hero was already doing; the result holds the same, so
 * the next stretch can go on from it.
 */
function act(start, from, until, { commands, pace, route, walls }, haste = 1) {
  let { x, y, goal = null, riding = false, mounting = false, busy = 0, rested = 0 } = start;
  let corners = null;
  let corner = 0;
  let walked = 0;
  const points = [];
  const rides = []; // loops at which the hero got on (even) and off (odd)
  const aimFor = (next) => {
    goal = next && !next.reach && walls ? { ...next, ...nearestOpen(walls, next.x, next.y, ASTRAY) } : next;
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
      else if (c.pet === 'Focus') continue; // he calls it out as he goes
      else if (c.kind === 'aim') {
        ride(false, loop);
        aimFor(!c.pet && Math.hypot(c.x - x, c.y - y) > CAST_REACH ? { x: c.x, y: c.y, reach: CAST_REACH, speed: 1 } : null);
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

/**
 * The loop at which a hearthstone in (a, b) would have finished: one that was started with time to
 * spare, and that neither a hit nor another order broke off. Whoever is hit unseen gives an order at once.
 */
function hearthBy(a, b, commands) {
  for (let i = firstFrom(commands, b.loop) - 1; i >= 0; i--) {
    const end = commands[i].loop + HEARTH_LOOPS;
    if (end <= a.loop || (a.struck && commands[i].loop < a.loop)) return null;
    if (commands[i].kind === 'hearth' && end < Math.min(b.loop, commands[i + 1]?.loop ?? Infinity)) return end;
  }
  return null;
}

/** The loop a hearthstone finished in (a, b), if the hero was seen at home right after. */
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
 *   because an enemy aimed at the hero there, `fell` one where he dropped dead to go on as a ghost.
 * @param commands what the player asked for, from readOrders
 * @param hall     {x, y} of the team's hall of storms, if known
 * @param deaths   [{loop, until}] during which the hero does not move
 * @param pace     from paceOf
 * @param route    from makeRouter; without it heroes walk in straight lines
 * @param walls    from readWalls, when the viewer has the game's own
 * @param shafts   from pairShafts, where the battleground has a second floor
 * @param gates    the loop at which the gates open; nobody leaves the hall before it
 * @returns track: Float32Array of x, y pairs, one per STEP loops, NaN before the first
 *   anchor; rides: [[from, to], ...] loops spent mounted; homes: the loops at which
 *   a hearthstone got them home; hearths: [[from, to], ...] loops spent calling on it
 */
export function buildTrack(hero, loops) {
  const { deaths = [], hall = null, pace = USUAL, route = null, walls = null, shafts = [], gates = 0 } = hero;
  const hearthed = (a, b) => hearthLoop(a, b, hero.commands ?? [], hall) !== null;
  const anchors = throughShafts(hero.anchors, shafts, hearthed);
  const commands = onSameFloor(hero.commands ?? [], anchors, shafts);
  const count = Math.floor(loops / STEP) + 1;
  const track = new Float32Array(count * 2).fill(NaN);
  const rides = [];
  const homes = [];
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
  const orders = { commands, pace, route, walls };
  /** Writes a stretch down as it was acted out, and goes on from its end. */
  const keep = (run) => {
    for (let k = 0; k < run.points.length; k += 3) put(run.points[k], run.points[k + 1], run.points[k + 2]);
    addRides(rides, run.rides);
    return run;
  };

  /** Follows the orders from where the hero is up to `b`, at the pace that ends nearest to it. */
  const follow = (from, loop, b) => {
    let run = null;
    for (const haste of HASTES) {
      const tried = act(from, loop, b.loop, orders, haste);
      const error = dist(tried, b);
      const doubt = error + HASTE_DOUBT * Math.abs(Math.log(haste)) * Math.max(tried.walked, 6);
      if (!run || doubt < run.doubt) run = Object.assign(tried, { error, doubt });
    }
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
    if (dead || a.spawn || a.shaft || a.fell) now = {}; // orders given up there lead nowhere down here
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
    const seen = hearthLoop(a, b, commands, hall);
    const maybe = seen === null && hall && dist(a, hall) >= HALL_RADIUS * 2 ? hearthBy(a, b, commands) : null;
    // Seen out in the field again: it went through if the orders since lead there from the hall, or
    // at least much nearer than on foot.
    const fits = maybe !== null
      && follow({ x: hall.x, y: hall.y }, maybe, b).error <= Math.max(HOMEWARD, follow(now, a.loop, b).error - ASTRAY);
    const home = fits ? maybe : seen;
    const gap = dist(a, b);
    if (home !== null) {
      homes.push(Math.round(home));
      if (home > a.loop) keep(act(now, a.loop, home - 1, orders));
      start = hall;
      startLoop = home;
      now = { x: hall.x, y: hall.y };
    } else if (gap > TELEPORT_MIN && gap / (b.loop - a.loop || 1) > TELEPORT) {
      now = keep(act(now, a.loop, b.loop - 1, orders));
      continue;
    }

    const run = follow(now, startLoop, b);
    const span = b.loop - startLoop || 1;
    // Commands that lead further away than standing still belong to something else the
    // player controls, or were refused. Ignore them for this stretch.
    const believed = commands.length > 0 && run.error <= dist(start, b) + 4;
    const errX = b.x - run.x;
    const errY = b.y - run.y;
    const plain = believed ? null : stroll(start, b, route);
    // Computer players give no orders, and between the hall and the lane none of them is seen.
    const held = plain && startLoop < gates && gates < b.loop;
    const brisk = held && Math.max(pace.walk, plain.length / (b.loop - gates));
    const gone = (loop) => Math.min(1, (Math.max(0, loop - gates) * brisk) / (plain.length || 1));
    const spots = [];
    for (let k = 0; k < run.points.length; k += 3) {
      const f = (run.points[k] - startLoop) / span;
      spots.push(plain ? plain.at(held ? gone(run.points[k]) : f) : { x: run.points[k + 1] + errX * f, y: run.points[k + 2] + errY * f });
    }
    if (walls) leaveWalls(spots, walls, route);
    spots.forEach(({ x, y }, k) => put(run.points[k * 3], x, y));
    addRides(rides, run.rides);
    now = believed ? run : { ...run, goal: now.goal };
  }
  return { track, rides, homes, hearths: hearthsOf({ anchors, commands, homes, deaths, hall, track }) };
}

/** Easing the error can take a hero through a wall: takes them round it, or at least out of it. */
function leaveWalls(spots, walls, route) {
  for (let i = 0; i < spots.length; i++) {
    if (!isWall(walls, spots[i].x, spots[i].y)) continue;
    const first = i;
    while (i < spots.length && isWall(walls, spots[i].x, spots[i].y)) i++;
    const before = spots[first - 1];
    const after = spots[i];
    const round = before && after && stroll(before, after, route);
    const steps = i - first + 1;
    for (let k = first; k < i; k++) {
      if (round && round.length / steps <= HASTY) spots[k] = round.at((k - first + 1) / steps);
      else spots[k] = nearestOpen(walls, spots[k].x, spots[k].y, NUDGE) ?? spots[k];
    }
  }
}

/** An even walk between two spots, round what is in the way: where it has got to after a share of it. */
function stroll(a, b, route) {
  const corners = [a.x, a.y, ...(route?.(a.x, a.y, b.x, b.y) ?? []), b.x, b.y];
  const until = [0]; // the way covered at each corner
  for (let i = 2; i < corners.length; i += 2) {
    until.push(until.at(-1) + Math.hypot(corners[i] - corners[i - 2], corners[i + 1] - corners[i - 1]));
  }
  const at = (share) => {
    const gone = share * until.at(-1);
    let i = 1;
    while (i < until.length - 1 && until[i] < gone) i++;
    const f = until[i] > until[i - 1] ? (gone - until[i - 1]) / (until[i] - until[i - 1]) : 1;
    const [x0, y0, x1, y1] = corners.slice(i * 2 - 2, i * 2 + 2);
    return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f };
  };
  return { at, length: until.at(-1) };
}

/**
 * The spans [[from, to], ...] a hero spends calling on their hearthstone: until it takes them home,
 * or until an order, a hit or their death breaks it off. Whoever is home already has no use for it.
 */
function hearthsOf({ anchors, commands, homes, deaths, hall, track }) {
  const spans = [];
  commands.forEach(({ loop, kind }, i) => {
    if (kind !== 'hearth' || deaths.some((d) => d.loop <= loop && loop < d.until)) return;
    const k = Math.floor(loop / STEP) * 2;
    if (hall && dist({ x: track[k], y: track[k + 1] }, hall) < HALL_RADIUS) return;
    let to = homes.find((home) => home > loop && Math.abs(loop + HEARTH_LOOPS - home) <= STEP);
    if (to === undefined) {
      const order = commands.slice(i + 1).find((c) => c.kind !== 'hearth' && !c.pet);
      const hit = anchors.find((a) => (a.struck || a.fell) && a.loop > loop);
      const death = deaths.find((d) => d.loop > loop);
      to = Math.min(loop + HEARTH_LOOPS, ...[order, hit, death].map((end) => end?.loop ?? Infinity));
    }
    const last = spans.at(-1);
    if (last && loop <= last[1]) last[1] = Math.max(last[1], to);
    else if (to > loop) spans.push([loop, to]);
  });
  return spans;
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
        now = act({ ...(a.spawn || a.fell ? {} : now), x: a.x, y: a.y }, a.loop, b.loop, { commands, pace });
        error += Math.min(12, dist(now, b)); // capped, so that teleports do not decide it
      }
      if (!best || error < best.error) best = { error, pace };
    }
  }
  return best.pace;
}
