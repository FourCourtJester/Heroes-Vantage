// The health of the cores on Towers of Doom. A replay never says how damaged a building is, but
// nobody can touch these cores: whatever hits them is a shot or a sapper that can be counted.
import { BLUE, LOOPS_PER_SECOND, RED } from './constants.js';
import { dist } from './maths.js';

const CORE_HEALTH = 40;
const BOSS_SHOTS = 4;
const TOWNS = 6; // a team that has all of them fires without an altar
const FIRST = 1.5 * LOOPS_PER_SECOND; // from the capture until the first shot lands
const NEXT = 0.5 * LOOPS_PER_SECOND;
const STEADY = 6 * LOOPS_PER_SECOND;
const HASTY = 3 * LOOPS_PER_SECOND;
const BLAST = 12; // how near its target a sapper goes off, counted from the core's middle

/**
 * For each team's core: {max, hits: [{loop, left}]}, what it had left after every hit.
 *   altars   {loop, team, worth}, where `worth` is the number of shots
 *   bosses   {loop, team}, the camps that fire as well
 *   sappers  {loop, team, x, y}, where each met its end
 */
export function coreHealth({ structures, altars, bosses, sappers, loops }) {
  const volleys = [...altars, ...bosses.map((b) => ({ ...b, worth: BOSS_SHOTS }))].filter((v) => v.team !== null);
  return [BLUE, RED].map((team) => {
    const core = structures.find((s) => s.kind === 'core' && s.team === team);
    const end = core?.died ?? loops;
    const hits = [
      ...volleys.filter((v) => v.team !== team).flatMap((v) => Array.from({ length: v.worth }, (_, i) => v.loop + FIRST + i * NEXT)),
      ...sappers.filter((s) => core && s.team === 1 - team && dist(s, core) < BLAST).map((s) => s.loop),
      ...steadyFire(structures, 1 - team, end),
    ].filter((loop) => loop < end).sort((a, b) => a - b);
    // It stands until the replay says that it fell.
    return { max: CORE_HEALTH, hits: hits.map((loop, i) => ({ loop, left: Math.max(1, CORE_HEALTH - i - 1) })) };
  });
}

/** What both cores have left, as a score that a span can carry. */
export function coresTally(cores) {
  const score = cores.map((c) => c.max);
  const hits = cores.flatMap((c, team) => c.hits.map((hit) => ({ ...hit, team }))).sort((a, b) => a.loop - b.loop);
  return [{ loop: 0, score: [...score] }, ...hits.map(({ loop, team, left }) => {
    score[team] = left;
    return { loop, score: [...score] };
  })];
}

function steadyFire(structures, team, end) {
  const towns = structures.filter((s) => s.kind === 'fort');
  const holds = (loop) => towns.filter((s) => s.born <= loop && !(s.died <= loop && s.died !== null) && s.team === team).length >= TOWNS;
  const out = [];
  for (const { born } of towns.filter((s) => s.team === team && s.born > 0)) {
    if (!holds(born) || holds(born - 1)) continue;
    let loop = born + STEADY;
    for (let shot = 1; loop < end && holds(loop); shot++) {
      out.push(loop);
      loop += shot < 6 ? STEADY : HASTY;
    }
  }
  return out;
}
