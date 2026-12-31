// How the entries of a player's log are put into words, and which drawing goes with them.
import { TALENTS } from '../model/moment.js';
import { abilityName, heroicName, heroName, t, talentName } from '../text.js';

const ICONS = {
  kill: 'kills', assist: 'assists', death: 'deaths', return: 'back', hearth: 'hearth', drink: 'well', globe: 'globes', quest: 'quest',
};
const EMBLEMS = { talent: 'level', cast: 'heroic', camp: 'camp', boss: 'boss', building: 'fort', core: 'core', objective: 'swords' };

/** {icon} or {emblem}: the name of a drawing in ui/icons.jsx, for where the game has no picture. */
export const drawingOf = ({ kind, key = '' }) =>
  (ICONS[kind] ? { icon: ICONS[kind] } : { emblem: kind === 'building' && key.startsWith('keep') ? 'keep' : EMBLEMS[kind] });

/**
 * What one entry says: {text, by, on}. `by` names which of their heroes it was for a player with
 * several, and `on` is the player an ability was aimed at, or null.
 */
export function entryWords(entry, { players }, player) {
  const { kind, key, name, victim, killer } = entry;
  const who = (index) => heroName(players[index]);
  const by = entry.body === null ? null : t(player.bodies[entry.body].label);
  const said = (text, on = null) => ({ text, by, on });
  switch (kind) {
    case 'cast': return said((entry.ability && abilityName(entry.ability)) || heroicName(player.heroic ?? {}), entry.on && players[entry.on[0]]);
    case 'talent': return said(`${t('level')} ${TALENTS[entry.tier]}: ${talentName(name) ?? t('talents')}`);
    case 'quest': return said(`${t('quest.done')}: ${talentName(name) ?? ''}`);
    case 'kill': return said(t('log.kill', { hero: who(victim) }));
    case 'assist': return said(t('log.assist', { hero: who(victim) }));
    case 'death': return said(killer >= 0 ? t('log.death', { hero: who(killer) }) : t('log.died'));
    case 'return': return said(t('log.return'));
    case 'hearth': return said(t('hearth'));
    case 'drink': return said(t('well'));
    case 'globe': return said(entry.count > 1 ? `${t('globe')} ×${entry.count}` : t('globe'));
    default: return said(t(key));
  }
}
