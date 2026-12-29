// How players, heroes and events are put into words.
import { BLUE, LOOPS_PER_SECOND, RED, SIDES } from '../model/constants.js';
import { clockText } from '../model/moment.js';
import { heroName, heroicName, t } from '../text.js';

/** The players as they stand in the header, left to right; the number keys follow this order. */
export const seated = (model) => [BLUE, RED].flatMap((team) => model.players.filter((p) => p.team === team));

/**
 * What stands under a portrait: whoever plays the hero. Computers all go by one name, and a
 * portrait without its picture has only initials to tell the hero by, so those say the hero.
 */
export const caption = (player, pictured) => (pictured && !player.ai && player.name) || heroName(player);

/** Where a player's name may go on to a second line: between its words, or halfway along one. */
export const syllables = (name) =>
  name.split(/(?<=\p{Ll})(?=\p{Lu})|(?<=\p{L})(?=\d)/u).flatMap((word) => {
    const half = Math.ceil(word.length / 2);
    return word.length > 8 ? [word.slice(0, half), word.slice(half)] : [word];
  });

/** The class name that colours something: a team's, or that of nobody. */
export const sideName = (team) => (team === null ? 'neutral' : SIDES[team]);

/** The hero, and who plays them. */
export const inFull = (player) => `${heroName(player)}, ${player.ai ? t('computer') : player.name}`;

/** An event's headline. */
export function headline(e, players) {
  if (e.type === 'kill') return t(e.key, { player: heroName(players[e.victim]) });
  return e.value === undefined ? t(e.key) : `${t(e.key)} ${e.value}`;
}

/** A heroic in words: its name, and whether it is ready or in how long. */
export function heroicState(heroic, { ready, wait }) {
  const name = heroicName(heroic);
  if (ready) return `${name}, ${t('ready')}`;
  return wait === null ? name : `${name}, ${clockText(wait * LOOPS_PER_SECOND)}`;
}
