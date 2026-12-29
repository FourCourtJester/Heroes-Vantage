// Moments worth a flash in a fight, taken from the players' orders: abilities used, and
// enemies taking aim at a hero. Whether anything hit is not recorded.
import { ONE_USE } from './heroics.js';
import { deathAt } from './moment.js';

const REPEAT = 12; // loops within which pressing the same key again is the same attempt
const GENERIC = 100; // abilities numbered below this are shared ones: taunts, item use, dances

/**
 * @param heroes [{player, body, parts}] the units behind every hero body on the map
 * @param players [{team, deaths, bodies, commands, heroic}], `bodies` being how many heroes they
 *   have and `heroic` the number of their heroic ability, if known
 * @returns {casts, threats}, both sorted by loop and naming heroes as [player, body].
 *   casts: {loop, by, x?, y?, on?, heroic?, again?} where (x, y) is the spot aimed at, `on` the
 *     hero, and `again` marks a heroic pressed soon after its last use
 *   threats: {loop, on, team} where `team` is the side taking aim
 */
export function findFights(heroes, players) {
  const owner = new Map(); // hero unit -> [player, body]
  for (const h of heroes) for (const { unit } of h.parts) owner.set(unit, [h.player, h.body]);

  const casts = [];
  const threats = [];
  for (const [index, { team, deaths, bodies, commands, heroic }] of players.entries()) {
    const pressed = new Map(); // ability -> loop of the last use kept
    let unleashed = -Infinity;
    for (const c of commands) {
      const on = c.unit && owner.get(c.unit);
      if (on && players[on[0]].team !== team && (c.kind === 'aim' || c.kind === 'follow')) {
        threats.push({ loop: c.loop, on, team });
      }
      // With several heroes to one player, which of them acted is not known.
      if (bodies !== 1 || (c.kind !== 'aim' && c.kind !== 'cast') || c.link < GENERIC) continue;
      const key = `${c.link}.${c.slot}`;
      if (c.loop - (pressed.get(key) ?? -Infinity) < REPEAT || deathAt(deaths, c.loop)) continue;
      pressed.set(key, c.loop);
      const cast = { loop: c.loop, by: [index, 0] };
      if (c.kind === 'aim') Object.assign(cast, { x: c.x, y: c.y });
      if (on) cast.on = on;
      if (c.link === heroic) {
        cast[c.loop - unleashed > ONE_USE ? 'heroic' : 'again'] = true;
        unleashed = c.loop;
      }
      casts.push(cast);
    }
  }
  casts.sort((a, b) => a.loop - b.loop);
  threats.sort((a, b) => a.loop - b.loop);
  return { casts, threats: calm(threats) };
}

/** Several enemies clicking at once make one steady beat, not a flicker. */
function calm(threats) {
  const last = new Map();
  return threats.filter(({ loop, on }) => {
    const key = on.join();
    if (loop - (last.get(key) ?? -Infinity) < REPEAT) return false;
    last.set(key, loop);
    return true;
  });
}
