// How long the dead wait. A replay only shows them come back, so those who still lie dead when
// the match ends would have no countdown, and that would tell that it is about to. The time
// depends on the team's level alone, and was measured on 2,000 deaths in 60 matches.
import { LOOPS_PER_SECOND } from './constants.js';
import { levelAt } from './moment.js';

// In seconds, for the levels from 1 on. It stays the same from 20.
const LONG = [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 26, 29, 32, 36, 40, 44, 50, 56, 62, 65];
// On the newest patches. None of those deaths fell on 17 or 19: they are put between their neighbours.
const NEWER = [15, 16, 17, 18, 19, 20, 22, 24, 25, 27, 29, 31, 34, 36, 39, 41, 45, 48, 51, 54];
// On the battlegrounds with a single lane.
const SHORT = [5, 5.5, 6, 7, 8, 9, 10.5, 12, 13.5, 15.5, 17.5, 19.5, 22, 24.5, 27, 30, 33, 36, 39, 42];
const NEWER_FROM = 98348; // the first build it was seen on

const NEAR = 0.6; // seconds
const OWN_WAY = ['Murky', 'LostVikings']; // an egg, and a time for each of the three

// Leoric goes on as a ghost where he fell and rises on the spot, of which the replay says nothing.
// He takes as long as anyone, less what he drains from others meanwhile. These take a living body.
const LIVING = /^Leoric(SkeletalSwing|DrainHope|WraithWalk|Entomb|MarchoftheBlackKing)/;
const LAG = 3 * LOOPS_PER_SECOND; // an order this soon after the death was given before it

const waitAt = (times, level) => times[Math.min(level, times.length) - 1];

/** The times that fit those who did come back in this match, or null when none do. */
export function timesOf(returns, build) {
  const all = build >= NEWER_FROM ? [NEWER, LONG, SHORT] : [LONG, NEWER, SHORT];
  const fits = all.map((times) => returns.filter(({ level, wait }) => Math.abs(waitAt(times, level) - wait) < NEAR).length);
  const best = Math.max(...fits);
  return best && best * 2 >= returns.length ? all[fits.indexOf(best)] : null;
}

const waits = (players, teams) => players.filter((p) => !p.deaths.some((d) => d.ghost) && !OWN_WAY.includes(p.heroId))
  .flatMap((p) => p.deaths.filter((d) => Number.isFinite(d.until))
    .map((d) => ({ level: levelAt(teams[p.team], d.loop), wait: (d.until - d.loop) / LOOPS_PER_SECOND })));

/**
 * Marks the deaths of a hero who stays on as a `ghost`, and finds when each is over.
 * @param commands what the player ordered, `names` the abilities by number
 */
export function raiseGhosts(ghost, { players, teams, commands, names, build, loops }) {
  for (const d of ghost.deaths) d.ghost = true;
  const times = timesOf(waits(players, teams), build) ?? (build >= NEWER_FROM ? NEWER : LONG);
  const signs = commands.filter((c) => c.kind === 'mount' || LIVING.test(names.get(c.link)?.id)).map((c) => c.loop);
  ghost.deaths.forEach((d, i) => {
    const due = Math.round(d.loop + waitAt(times, levelAt(teams[ghost.team], d.loop)) * LOOPS_PER_SECOND);
    const until = Math.min(due, ghost.deaths[i + 1]?.loop ?? Infinity, signs.find((loop) => loop > d.loop + LAG) ?? Infinity);
    d.until = until < loops ? until : Infinity;
  });
}

/**
 * Gives every death without a return `due`, the loop at which its countdown would be over, and
 * `lost`, the one at which the match was, and with it any return.
 */
export function addTimers({ players, teams, over }, build) {
  const deaths = players.filter((p) => p.bodies.length === 1 && !OWN_WAY.includes(p.heroId))
    .flatMap((p) => p.deaths.map((death) => ({ death, level: levelAt(teams[p.team], death.loop) })));
  const times = timesOf(waits(players, teams), build);
  if (!times) return;
  for (const { death, level } of deaths) {
    const due = death.loop + waitAt(times, level) * LOOPS_PER_SECOND;
    // Someone who should have been back before the core fell went another way.
    if (!Number.isFinite(death.until) && due > over) Object.assign(death, { due, lost: over });
  }
}
