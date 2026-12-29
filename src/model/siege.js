// How hurt a core probably is. A replay never says how damaged a building is, but it does say
// when a core can be attacked at all, who goes for it and for how long, and when it falls.
// Everything between those is an estimate, and is only ever told as one of a few states.
import { LOOPS_PER_SECOND } from './constants.js';
import { dist } from './maths.js';
import { deathAt, latest, pathAt, teamAt, whereIs } from './moment.js';

// A core has 14,000 life and a shield of half that, both growing with its level much as heroes do.
const SHIELD = 1 / 3; // of all there is to take
const REST = 8; // seconds without an attack until it recovers what it can
const REGROWTH = SHIELD / 70; // each second after that; its life never comes back
/** The cores of Alterac Pass are two generals, who can always be attacked. */
export const GENERALS = new Set(['VanndarStormpike', 'DrekThar']);
// One has about as much, all of it life, but he heals.
const HEALING = 1 / 62; // each second he is left alone
const ARMOR = 0.2; // off all damage for each lane he still has a town in

const REACH = 13; // how near a core everything stands that attacks it
const ORDERED = 3; // seconds an order to attack it is taken to last
/** Seconds of one hero attacking that a whole core takes: the middle of what 20 of them took. */
export const EFFORT = 75;
// What everything near it does to it, next to a hero who was told to attack it.
const IDLE = 0.5; // a hero nearby who may just as well be fighting the defenders
const MIGHT = { catapult: 0.1, merc: 0.15, boss: 0.7, titan: 0.7 };
const LULL = 20; // seconds of peace between two sieges

const HURT = 0.95; // a hair off could as well be nothing
const CRITICAL = 1 / 3; // where the game itself has a building burn

/**
 * A team's lanes, each as the towns that stand in it. The game keeps this to itself, but on
 * every map the forts and the keeps of a team line up in the same order.
 */
function lanesOf(structures, team) {
  const [forts, keeps] = ['fort', 'keep'].map((kind) =>
    structures.filter((s) => s.kind === kind && s.team === team).sort((a, b) => a.y - b.y));
  if (!keeps.length || !forts.length) return [...forts, ...keeps].map((s) => [s]);
  const paired = forts.length === keeps.length;
  return keeps.map((k, i) => (paired ? [forts[i], k] : [k]));
}

const fallen = (lane) => Math.max(...lane.map((s) => s.died ?? Infinity));

/** When a team's core loses its protection, by losing every town of one lane. */
export function openedAt(structures, team) {
  const lanes = lanesOf(structures, team);
  return lanes.length ? Math.min(...lanes.map(fallen)) : 0;
}

/**
 * What is left of a core's life, 1 to 0, after every second of being attacked by as many heroes
 * as `pressure` says, when all of it takes `efforts(second)` seconds of one hero.
 */
function wear(pressure, efforts, { shield, heals }) {
  const whole = 1 - shield;
  let [life, cover, quiet] = [whole, shield, REST];
  return pressure.map((force, i) => {
    quiet = force > 0 ? 0 : quiet + 1;
    const dealt = force / efforts(i);
    const held = Math.min(cover, dealt);
    cover -= held;
    life = Math.max(0, life - (dealt - held));
    if (quiet > REST && life > 0) {
      cover = Math.min(shield, cover + (shield ? REGROWTH : 0));
      if (heals) life = Math.min(whole, life + HEALING);
    }
    return life / whole;
  });
}

/** The most effort that still brings it down by the end, or 0 when nothing attacked it. */
function hardest(pressure, build, efforts = (e) => () => e) {
  if (!pressure.some((p) => p > 0)) return 0;
  let [lo, hi] = [0.01, 10000];
  for (let i = 0; i < 40; i++) {
    const mid = Math.sqrt(lo * hi);
    if (wear(pressure, efforts(mid), build).at(-1) <= 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** What was left of a core's life after every second, given whether it fell at the end. */
export function lifeOf(pressure, fell, build) {
  // How it ended tells how hard it was to bring down: one that held took more than it was given,
  // and one that fell had next to nothing left just before.
  const enough = hardest(pressure, build);
  if (!fell) return wear(pressure, () => Math.max(EFFORT, enough * 1.1), build);
  let last = pressure.length;
  for (let i = pressure.length - 1, calm = 0; i >= 0 && calm < LULL; i--) {
    calm = pressure[i] > 0 ? 0 : calm + 1;
    if (pressure[i] > 0) last = i;
  }
  const before = Math.max(EFFORT, enough);
  const split = (e) => (i) => (i < last ? before : e);
  return wear(pressure, split(hardest(pressure, build, split)), build);
}

/**
 * What can be told of each team's core, or null for a team without one:
 *   open    when it lost its protection, Infinity if it never did
 *   states  [{loop, state}], 'hurt', 'critical' or again 'whole' from `loop` on
 * `orders` holds, for each player, the times they were told to attack the core of the other team.
 */
export function sieges(model, orders) {
  const { structures, units, players, loops, step } = model;
  return [0, 1].map((team) => {
    const core = structures.find((s) => s.kind === 'core' && s.team === team);
    if (!core) return null;
    const general = GENERALS.has(core.type);
    const build = general ? { shield: 0, heals: true } : { shield: SHIELD, heals: false };
    const lanes = lanesOf(structures, team);
    const open = general ? 0 : openedAt(structures, team);
    const end = core.died ?? loops;
    const near = (at) => at && dist(at, core) < REACH;
    const foes = players.flatMap((p, i) => (p.team === team ? [] : [{ bodies: p.bodies, told: orders[i] }]));
    const others = units.filter((u) => u.kind in MIGHT);
    const pressureAt = (loop) => {
      let sum = 0;
      for (const { bodies, told } of foes) {
        if (!bodies.some((b) => !deathAt(b.deaths, loop) && near(whereIs(b, step, loop)))) continue;
        sum += told.some((l) => l <= loop && l > loop - ORDERED * LOOPS_PER_SECOND) ? 1 : IDLE;
      }
      for (const u of others) {
        if (u.born > loop || (u.died !== null && u.died <= loop) || !near(pathAt(u.path, loop))) continue;
        if (teamAt(u, loop) === 1 - team) sum += MIGHT[u.kind];
      }
      const standing = general ? lanes.filter((lane) => fallen(lane) > loop).length : 0;
      return sum * (1 - ARMOR * standing);
    };
    const pressure = [];
    for (let loop = open; loop < end; loop += LOOPS_PER_SECOND) pressure.push(pressureAt(loop));
    const states = [];
    for (const [i, life] of lifeOf(pressure, core.died !== null, build).entries()) {
      const state = life < CRITICAL ? 'critical' : life < HURT ? 'hurt' : 'whole';
      if (state !== (states.at(-1)?.state ?? 'whole')) states.push({ loop: open + i * LOOPS_PER_SECOND, state });
    }
    return { open, states };
  });
}

/** How a core stands: 'shielded', 'whole', 'hurt', 'critical', or null when nobody can tell. */
export function siegeAt(model, core, loop) {
  const siege = model.sieges?.[core.team];
  if (!siege || (core.died !== null && core.died <= loop)) return null;
  return loop < siege.open ? 'shielded' : latest(siege.states, loop)?.state ?? 'whole';
}
