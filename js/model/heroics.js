// Works out which of a player's abilities is their heroic. The replay numbers abilities but
// does not name them; it does say when each talent was picked, and the fourth is the heroic.
import { LOOPS_PER_SECOND } from './constants.js';

/** Presses closer together than this are one use: recasts, charges, a second try. */
export const ONE_USE = 5 * LOOPS_PER_SECOND;
const GENERIC = 100; // as in fights.js
const PRACTISED = 8; // uses that make an ability one of the hero's own
const KIN = 12; // a hero's abilities are numbered about this near each other
const SLOW = 60 * LOOPS_PER_SECOND; // a usual wait between uses of a heroic
const STRAY = [40 * LOOPS_PER_SECOND, 400 * LOOPS_PER_SECOND]; // the wait expected of a far number

/** Which talent is the heroic. Tracer starts with hers, so nothing marks it out. */
const pickOf = (talent = '') => (talent.startsWith('Varian') ? 1 : talent.startsWith('Tracer') ? -1 : 3);

/**
 * @param commands one player's orders
 * @param talents [{loop, name}] in the order picked
 * @returns the ability's number, or null when nothing stands out
 */
export function findHeroic(commands, talents) {
  const pick = pickOf(talents[0]?.name);
  const from = talents[pick]?.loop;
  if (from === undefined) return null;
  const to = talents[pick + 1]?.loop ?? Infinity;

  const uses = new Map(); // ability -> loops pressed
  for (const c of commands) {
    if ((c.kind !== 'aim' && c.kind !== 'cast') || c.link < GENERIC) continue;
    if (!uses.has(c.link)) uses.set(c.link, []);
    uses.get(c.link).push(c.loop);
  }
  const own = [...uses].filter(([, loops]) => loops[0] < from && loops.length >= PRACTISED).map(([link]) => link);
  if (own.length < 2) return null; // too little to compare with, as in modes that start at level 10

  const debuts = (start, end) =>
    [...uses].filter(([, loops]) => loops[0] >= start && loops[0] < end).map(([link, loops]) => ({
      link,
      first: loops[0],
      wait: usualWait(loops),
      near: Math.min(...own.map((o) => Math.abs(o - link))) <= KIN,
    }));
  // Heroics with a second stage have a number for each; the first one used starts it.
  const choose = (...lists) =>
    (lists.find((list) => list.length) ?? []).sort((a, b) => a.first - b.first)[0]?.link ?? null;

  // The heroic is first used after it is picked, and mostly before the next talent.
  const fresh = debuts(from, to);
  const kin = fresh.filter((c) => c.near);
  const stray = fresh.filter((c) => !c.near && c.wait >= STRAY[0] && c.wait <= STRAY[1]);
  // Some players save it for longer. Later talents bring abilities too, so only the
  // hero's own numbers count by then.
  const saved = debuts(to, Infinity).filter((c) => c.near);
  const slow = (list) => list.filter((c) => c.wait >= SLOW);
  return choose(slow(kin), kin, stray, slow(saved), saved);
}

/** The middle one of the waits between uses, or 0 if it was used once. */
function usualWait(loops) {
  const waits = [];
  for (let i = 1; i < loops.length; i++) {
    if (loops[i] - loops[i - 1] > ONE_USE) waits.push(loops[i] - loops[i - 1]);
  }
  waits.sort((a, b) => a - b);
  return waits[waits.length >> 1] ?? 0;
}
