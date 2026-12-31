// When heroes drank at a healing well. The replay records the click on the well, not the
// drink, so a drink is a click on a well of their own that the hero then reached.
import { LOOPS_PER_SECOND } from './constants.js';
import { dist } from './maths.js';
import { deathAt, trackAt } from './moment.js';

/** How long a hero must wait to drink again. Not recorded: judged from the gaps between drinks. */
export const RECHARGE = 85 * LOOPS_PER_SECOND;
const CLEARLY_EARLY = 65 * LOOPS_PER_SECOND; // sooner than this, the click did nothing
const REACH = 4.5;
const WALK = 12 * LOOPS_PER_SECOND; // the longest walk to a well still taken as going there
const TURNS_AWAY = { go: true, fight: true, follow: true, stop: true, hearth: true };

/** @returns [{loop}] in order */
export function findDrinks(commands, { team, deaths }, track, step) {
  const drinks = [];
  let ready = -Infinity;
  for (const [i, c] of commands.entries()) {
    const well = c.kind === 'follow' && c.unit?.structure === 'well' && c.unit.team === team && c.unit;
    if (!well || c.loop + WALK < ready) continue;
    const next = commands.slice(i + 1, i + 60).find((o) => TURNS_AWAY[o.kind])?.loop ?? Infinity;
    const end = Math.min(c.loop + WALK, next, well.died ?? Infinity);
    for (let loop = c.loop; loop <= end; loop += step) {
      const at = trackAt(track, step, loop);
      if (!at || deathAt(deaths, loop)) break;
      if (dist(at, c) > REACH) continue;
      if (loop >= ready) {
        drinks.push({ loop });
        ready = loop + CLEARLY_EARLY;
      }
      break;
    }
  }
  return drinks;
}
