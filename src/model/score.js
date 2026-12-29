// The numbers for the scoreboard. Deaths, takedowns and globes are recorded as they happen and
// team experience once a minute; damage, healing and the like only once, when the match ends.
import { text } from '../decode/replay.js';

export const SOURCES = ['minions', 'camps', 'structures', 'heroes', 'passive'];
const RECORDED_AS = ['MinionXP', 'CreepXP', 'StructureXP', 'HeroXP', 'TrickleXP'];

const TOTALS = {
  kills: 'SoloKill',
  takedowns: 'Takedowns',
  deaths: 'Deaths',
  heroDamage: 'HeroDamage',
  siegeDamage: 'SiegeDamage',
  healing: 'Healing',
  selfHealing: 'SelfHealing',
  damageTaken: 'DamageTaken',
  xp: 'ExperienceContribution',
  altars: 'AltarDamageDone', // on Towers of Doom
};

/** One count of a team's experience by source, or null when part of it is missing. */
export function xpSample(loop, s) {
  const by = RECORDED_AS.map((key) => s[key]);
  return by.every(Number.isFinite) ? { loop, by } : null;
}

/**
 * The last score the game recorded, as one row of totals per player. The game lists a value
 * for every seat in the lobby, with nothing in those that nobody played from.
 */
export function readTotals(event, players) {
  const values = new Map((event?.m_instanceList ?? []).map((i) => [text(i.m_name), i.m_values]));
  const taken = (values.get('Takedowns') ?? []).flatMap((v, seat) => (v.length ? [seat] : []));
  if (!players || taken.length !== players) return null;
  return taken.map((seat) => Object.fromEntries(Object.entries(TOTALS).map(
    ([key, name]) => [key, values.get(name)?.[seat]?.at(-1)?.m_value ?? null],
  )));
}

/**
 * When a tower or minion lands the last blow the kill goes to one of the heroes who helped, and
 * the record does not say which. The final totals say how many each player was short of, so
 * most can be handed out: a death gets its `killer` wherever only one player fits.
 */
export function settleKills(players) {
  for (const team of new Set(players.map((p) => p.team))) {
    const fallen = players.filter((p) => p.team === team);
    // The game counts some heroes in fractions, which leaves the totals rounded.
    if (fallen.some((p) => p.worth !== 1 || p.heroId === 'DVa')) continue;
    const deaths = fallen.flatMap((p) => p.deaths);
    const open = deaths.filter((d) => d.killer < 0 && !d.alone);
    if (!open.length) continue;
    const short = players.map((p, i) =>
      p.team === team ? 0 : (p.totals?.kills ?? NaN) - deaths.filter((d) => d.killer === i).length);
    if (!short.every((n) => n >= 0) || short.reduce((a, b) => a + b, 0) !== open.length) continue;
    const fits = open.map((d, n) => d.killers.filter((killer) => {
      const left = short.map((count, i) => count - (i === killer));
      return left[killer] >= 0 && canShare(open.filter((_, i) => i !== n), left);
    }));
    open.forEach((d, n) => {
      if (fits[n].length === 1) [d.killer] = fits[n];
    });
  }
}

/** Whether each death can go to one of its helpers without anybody getting more than `left`. */
function canShare(deaths, left) {
  const given = left.map(() => []);
  const place = (death, tried) => death.killers.some((killer) => {
    if (tried.has(killer)) return false;
    tried.add(killer);
    if (given[killer].length < left[killer]) return given[killer].push(death) > 0;
    const moved = given[killer].findIndex((other) => place(other, tried));
    if (moved >= 0) given[killer][moved] = death;
    return moved >= 0;
  });
  return deaths.every((death) => place(death, new Set()));
}

/** The scoreboard's columns in the game's order, with two more at the end. */
export const COLUMNS = ['kills', 'assists', 'deaths', 'siegeDamage', 'heroDamage', 'healing', 'selfHealing', 'xp', 'damageTaken', 'globes'];
/** Those the replay only has a figure for when the match ends. */
export const LATE = ['siegeDamage', 'heroDamage', 'healing', 'selfHealing', 'xp', 'damageTaken'];
