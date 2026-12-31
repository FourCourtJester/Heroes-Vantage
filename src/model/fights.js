// Moments worth a flash in a fight, taken from the players' orders: abilities used, and
// enemies taking aim at a hero. Whether anything hit is not recorded.
import { abilityOf } from './abilities.js';
import { ABOARD, LOOPS_PER_SECOND } from './constants.js';
import { ONE_USE } from './heroics.js';
import { lyingAt } from './moment.js';

const REPEAT = 12; // loops within which pressing the same key again is the same attempt
const EARLY = 0.5; // seconds a press may come before a vehicle's ability is ready and still be the next use
const GENERIC = 100; // abilities numbered below this are shared ones: taunts, item use, dances

/**
 * @param heroes [{player, body, parts}] the units behind every hero body on the map
 * @param players [{team, bodies, commands, heroic, names, seats}], `bodies` being their heroes, each with its
 *   deaths, `heroic` the number of their heroic ability, if known, and `names` the abilities by number.
 *   `seats` are the vehicles they sat in: [{from, to, body, names}]
 * @returns {casts, threats}, both sorted by loop and naming heroes as [player, body].
 *   casts: {loop, by, ability?, x?, y?, on?, heroic?, again?, aboard?} where (x, y) is the spot aimed at, `on` the
 *     hero, `ability` the game's id for it where that is known, and `again` marks a heroic pressed
 *     soon after its last use, and `aboard` what a vehicle did. `by` goes on to name
 *     every other hero of the player's who used it too: [player, body, body, ...]
 *   threats: {loop, on, team} where `team` is the side taking aim
 */
export function findFights(heroes, players) {
  const owner = new Map(); // hero unit -> [player, body]
  for (const h of heroes) for (const { unit } of h.parts) owner.set(unit, [h.player, h.body]);

  const casts = [];
  const threats = [];
  for (const [index, { team, bodies, commands, heroic, names = new Map(), seats = [] }] of players.entries()) {
    const pressed = new Map(); // ability -> loop of the last use kept
    let unleashed = -Infinity;
    for (const c of commands) {
      const on = c.unit && owner.get(c.unit);
      if (on && players[on[0]].team !== team && (c.kind === 'aim' || c.kind === 'follow')) {
        threats.push({ loop: c.loop, on, team });
      }
      if (c.kind !== 'aim' && c.kind !== 'cast') continue;
      const seat = seats.find((s) => c.loop >= s.from && c.loop < s.to);
      if (seat) {
        // The vehicle's abilities are used, not the hero's, and pressing them too soon does nothing.
        const ability = c.slot === 0 && seat.names?.get(c.link);
        if (!ability || ABOARD[ability].aimed !== (c.kind === 'aim') || seat.body < 0) continue;
        const wait = Math.max(REPEAT, (ABOARD[ability].every - EARLY) * LOOPS_PER_SECOND);
        if (c.loop - (pressed.get(ability) ?? -Infinity) < wait) continue;
        pressed.set(ability, c.loop);
        const cast = { loop: c.loop, by: [index, seat.body], ability, aboard: true };
        if (c.kind === 'aim') Object.assign(cast, { x: c.x, y: c.y });
        if (on) cast.on = on;
        casts.push(cast);
        continue;
      }
      if (c.link < GENERIC) continue;
      const key = `${c.link}.${c.slot}`;
      if (c.loop - (pressed.get(key) ?? -Infinity) < REPEAT) continue;
      // Someone with several heroes uses it with those selected.
      const used = bodies.length === 1 ? [0] : c.to.map((unit) => owner.get(unit)).flatMap((o) => (o?.[0] === index ? [o[1]] : []));
      const by = [...new Set(used)].filter((body) => !lyingAt(bodies[body].deaths, c.loop));
      if (!by.length) continue;
      pressed.set(key, c.loop);
      const cast = { loop: c.loop, by: [index, ...by] };
      const ability = c.link === heroic ? names.get(heroic)?.id : abilityOf(names, c);
      if (ability) cast.ability = ability;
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
