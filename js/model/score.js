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
