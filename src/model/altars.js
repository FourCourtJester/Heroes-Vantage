// Towers of Doom. The replay says when a team took an altar, but not which one, nor when the
// altars woke. The game's own script settles the second: they wake three minutes after the
// gates open, and then 110 seconds after the last one of a round is taken. It also wakes them
// in fixed sets, and the final score holds what each player's altars were worth, so that who
// stood where when each was taken is enough to tell most of them apart.
import { LOOPS_PER_SECOND } from './constants.js';

const FIRST = 180 * LOOPS_PER_SECOND;
const AGAIN = 110 * LOOPS_PER_SECOND;
// Which altars wake together. The sets of three are for the first and the fifth round. Of either
// kind each comes once before any comes again.
const SETS = [[0, 1], [2], [3], [2, 3], [0, 1, 3], [0, 1, 2]];
const TRIO_ROUNDS = [0, 4];
const isTrio = (i) => TRIO_ROUNDS.includes(i);
const FREE = 10; // from the eleventh round on any set may come
const FAR = 30; // map units, past which it makes no difference
const SURE = 15; // how much better, in map units, the best reading must be than any other

/**
 * @param spots the four altars [{x, y}]
 * @param taken [{loop, team, worth}] in order
 * @param players [{team, worth}]: `worth` is what a player's altars came to, or null
 * @param distance (player, loop, spot) => how far a player was from a spot, or null
 * @returns [{from, to, altars, places}], one per round. `altars` are [{loop, team, x?, y?}] in the
 *   order they fell, with no loop and team for those still standing at the end. `places` are the
 *   spots known to have woken, [{x, y, to, team}], with no team where it is not known who took it
 */
export function readAltars({ spots, taken, players, gates, loops, distance }) {
  const rounds = [];
  let wakes = gates + FIRST;
  for (const take of taken) {
    const now = rounds.at(-1);
    if (now && (take.loop < wakes || (isTrio(rounds.length - 1) && now.takes.length < 3))) now.takes.push(take);
    else if (take.loop >= wakes) rounds.push({ from: wakes, takes: [take] });
    else return []; // not the rules known here
    wakes = take.loop + AGAIN;
  }
  const last = rounds.at(-1);
  const size = last && isTrio(rounds.length - 1) ? 3 : 2;
  // Once one is taken there may or may not have been another, outside the rounds of three.
  if (last) last.open = last.takes.length < size;
  if (!last?.open && wakes < loops) rounds.push({ from: wakes, takes: [] });
  const told = spots.length === 4 ? tellApart(rounds, spots, players, distance) : null;
  return rounds.map(({ from, takes }, i) => {
    const { set, at } = told?.[i] ?? { set: null, at: [] };
    const altars = takes.map((t, n) => ({ loop: t.loop, team: t.team, ...place(spots[at[n]]) }));
    for (let n = altars.length; n < (set?.length ?? (isTrio(i) ? 3 : 0)); n++) altars.push({ loop: null, team: null });
    const to = takes.length && altars.every((a) => a.loop !== null) ? takes.at(-1).loop : loops;
    const places = (set ?? at.filter((spot) => spot !== null)).map((spot) => {
      const take = takes[at.indexOf(spot)];
      return { ...place(spots[spot]), to: take?.loop ?? to, team: take?.team ?? null };
    });
    return { from, to, altars, places };
  });
}

const place = (spot) => (spot ? { x: spot.x, y: spot.y } : {});


/**
 * The likeliest reading of the whole match: [{set, at}] with the altars of each round, and
 * which one each take was, null where another reading would do nearly as well.
 *
 * Goes through the match one step at a time (a round waking, an altar being taken), keeping the
 * cheapest way to each state, forwards and then backwards.
 */
function tellApart(rounds, spots, players, distance) {
  const all = rounds.flatMap((r) => r.takes);
  // The totals only help where they add up to what was taken.
  const adds = players.every((p) => p.worth !== null)
    && [0, 1].every((team) => total(all.filter((t) => t.team === team)) === total(players.filter((p) => p.team === team)));
  const start = { spent: [[], []], left: null, worth: adds ? players.map((p) => p.worth) : null };
  const steps = rounds.flatMap((round, i) => [
    { wake: i, round },
    ...round.takes.map((take, n) => ({ take, n, wake: i, near: players.map((p, who) => (p.team === take.team
      ? spots.map((s) => Math.min(FAR, distance(who, take.loop, s) ?? FAR))
      : null)) })),
  ]);
  let layer = new Map([['', { ...start, cost: 0, ways: [] }]]);
  const layers = [layer];
  for (const step of steps) {
    const next = new Map();
    for (const from of layer.values()) {
      for (const { state, choice, cost } of step.round ? wakings(from, step) : takings(from, step)) {
        const key = JSON.stringify(state);
        const to = next.get(key) ?? { ...state, cost: Infinity, ways: [] };
        next.set(key, to);
        to.ways.push({ from, choice, cost });
        to.cost = Math.min(to.cost, from.cost + cost);
      }
    }
    if (!next.size) return null;
    layers.push((layer = next));
  }
  for (const end of layer.values()) end.rest = !end.worth || end.worth.every((w) => w === 0) ? 0 : Infinity;
  const sets = [];
  for (let s = steps.length - 1; s >= 0; s--) {
    // The least the whole match can cost with each choice made at this step.
    const least = new Map();
    for (const from of layers[s].values()) from.rest = Infinity;
    for (const to of layers[s + 1].values()) {
      for (const { from, choice, cost } of to.ways) {
        from.rest = Math.min(from.rest, cost + to.rest);
        least.set(choice, Math.min(least.get(choice) ?? Infinity, from.cost + cost + to.rest));
      }
    }
    const [[best, lead], [, rival] = [null, Infinity]] = [...least].sort((a, b) => a[1] - b[1]);
    const sure = lead < Infinity && rival - lead >= SURE ? best : null;
    const { wake, n, round } = steps[s];
    sets[wake] ??= { set: null, at: [] };
    if (round) sets[wake].set = sure === null ? null : SETS[sure];
    else sets[wake].at[n] = sure;
  }
  return sets;
}

const total = (list) => list.reduce((sum, { worth }) => sum + worth, 0);

/** The sets a round may wake after what came before. */
function* wakings({ spent, worth }, { wake, round: { takes, open } }) {
  const kind = isTrio(wake) ? 1 : 0;
  const all = SETS.flatMap((set, id) => ((set.length === 3) === !!kind ? [id] : []));
  const gone = spent[kind].length === all.length || wake >= FREE ? [] : spent[kind];
  for (const id of all) {
    const { length } = SETS[id];
    if (gone.includes(id) || length < takes.length || (length > takes.length && takes.length && !open)) continue;
    const now = [...spent];
    now[kind] = [...gone, id].sort();
    yield { state: { spent: now, left: SETS[id], worth }, choice: id, cost: 0 };
  }
}

/** The altars one take may have been, and who may have taken it. */
function* takings({ spent, left, worth }, { take, near }) {
  for (const spot of left) {
    for (const [who, away] of near.entries()) {
      if (!away || (worth && worth[who] < take.worth)) continue;
      const now = worth && worth.map((w, i) => (i === who ? w - take.worth : w));
      yield { state: { spent, left: left.filter((s) => s !== spot), worth: now }, choice: spot, cost: away[spot] };
    }
  }
}
