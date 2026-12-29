// What the fog alone gets wrong about a hero: one the enemy clicked on was in plain sight,
// and Nova and Zeratul slip out of it when left in peace. Both come from the players' orders.
// Stealth that is an ability (Valeera's, for one) is left out: the replay does not name it.
import { LOOPS_PER_SECOND, STEP } from './constants.js';
import { latest, recent, trackAt } from './moment.js';

const EASE = 8; // loops over which a hero shimmers in or out
const BEFORE = 8; // someone clicked on had already been seen for a moment...
const AFTER = 16; // ...and does not vanish straight away
const STILL = 24; // loops without a step after which stealth leaves nothing to see
const SHIMMER = 0.35; // how much of a hero in stealth an enemy sees
const HUSH = 0.6; // and how solid their own side, or someone watching both, sees them
const GENERIC = 100; // as in fights.js

// Loops of peace before stealth sets in, from the game's own data (build 98858).
const STEALTHY = {
  Nova: { quiet: 3 * LOOPS_PER_SECOND },
  Zeratul: { quiet: 3 * LOOPS_PER_SECOND, talent: 'ZeratulMoveUnseen', sooner: 2 * LOOPS_PER_SECOND },
};

/**
 * @param heroes [{player, body, parts}] the units behind every hero body on the map
 * @param players [{team, heroId, bodies, commands, talents}]
 * @returns [{player, body, spotted, cloak?}], one per hero body. `spotted` lists the clicks of
 *   enemies on the hero, `cloak` is {loud, quiet} with everything that breaks their stealth
 *   and how many loops of peace bring it back; all lists are [{loop}] in order.
 */
export function findStealth(heroes, players) {
  const clicks = new Map(heroes.flatMap((h) => h.parts.map(({ unit }) => [unit, []])));
  for (const { team, commands } of players) {
    for (const c of commands) {
      const mark = (c.kind === 'aim' || c.kind === 'follow') && clicks.get(c.unit);
      if (mark) mark.push({ loop: c.loop, team });
    }
  }
  return heroes.map(({ player, body, parts }) => {
    const { team, heroId, bodies, commands, talents } = players[player];
    const spotted = parts.flatMap(({ unit }) => clicks.get(unit).filter((c) => c.team !== team))
      .map(({ loop }) => ({ loop })).sort(byLoop);
    const kind = bodies === 1 && commands.length && STEALTHY[heroId];
    if (!kind) return { player, body, spotted };
    const own = commands.filter((c) => c.kind === 'hearth' || (c.kind === 'follow' && c.foe)
      || ((c.kind === 'aim' || c.kind === 'cast') && c.link >= GENERIC));
    const loud = [...own.map(({ loop }) => ({ loop })), ...spotted].sort(byLoop);
    const learnt = talents.find((t) => t.name === kind.talent);
    const quiet = [{ loop: 0, wait: kind.quiet }, ...(learnt ? [{ loop: learnt.loop, wait: kind.sooner }] : [])];
    return { player, body, spotted, cloak: { loud, quiet } };
  });
}

const byLoop = (a, b) => a.loop - b.loop;

/** How surely an enemy sees a hero because one of them has just clicked on them, 0 to 1. */
export function spottedAt({ spotted = [] }, loop) {
  return recent(spotted, loop + BEFORE, BEFORE + AFTER + EASE).reduce((best, c) => {
    const near = c.loop > loop ? BEFORE - (c.loop - loop) : AFTER + EASE - (loop - c.loop);
    return Math.max(best, Math.min(1, near / EASE));
  }, 0);
}

/** How deep in stealth a hero is, 0 to 1. */
export function cloakAt({ cloak }, loop) {
  if (!cloak) return 0;
  const calm = loop - (latest(cloak.loud, loop)?.loop ?? -Infinity);
  return Math.max(0, Math.min(1, (calm - latest(cloak.quiet, loop).wait) / EASE));
}

/** What stealth leaves of a hero, 0 to 1, for an enemy or for everyone else. */
export function veil(body, loop, enemy) {
  const deep = cloakAt(body, loop);
  if (!deep) return 1;
  const left = !enemy ? HUSH : still(body.track, loop) ? 0 : SHIMMER;
  return 1 - deep * (1 - left);
}

function still(track, loop) {
  const [now, then] = [trackAt(track, STEP, loop), trackAt(track, STEP, loop - STILL)];
  return !!now && !!then && Math.hypot(now.x - then.x, now.y - then.y) < 0.2;
}
