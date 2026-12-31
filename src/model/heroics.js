// Works out which of a player's abilities is their heroic. The replay numbers abilities but
// does not name them; it does say when each talent was picked, and the fourth is the heroic.
import { EARNED, LOOPS_PER_SECOND } from './constants.js';
import { BASICS, CHANGES, COOLDOWNS } from './cooldowns.js';

/** Presses closer together than this are one use: recasts, charges, a second try. */
export const ONE_USE = 5 * LOOPS_PER_SECOND;
const GENERIC = 100; // as in fights.js
const PRACTISED = 8; // uses that make an ability one of the hero's own
const KIN = 12; // a hero's abilities are numbered about this near each other
const SLOW = 60 * LOOPS_PER_SECOND; // a usual wait between uses of a heroic
const PULSE_BOMB = 'TracerPulseBomb'; // the one heroic that is not a talent
const PULSE_SECONDS = 30; // it fills up by dealing damage, which takes longer than this
const HASTY = 0.5; // the least part of a heroic's cooldown that must lie between two uses of it
const DOUBTFUL = 0.5; // the part of its uses that may come before an ability should be ready
const STRAY = [40 * LOOPS_PER_SECOND, 400 * LOOPS_PER_SECOND]; // the wait expected of a far number

const NOTHING = { spurs: [], spells: [], eased: new Map() };

/** Which talent is the heroic. */
const pickOf = (talent = '') => (talent.startsWith('Varian') ? 1 : 3);

/**
 * @param commands one player's orders
 * @param talents [{loop, name}] in the order picked
 * @returns the ability's number, or null when nothing stands out
 */
export function findHeroic(commands, talents) {
  if (talents[0]?.name.startsWith('Tracer')) return pulseBomb(commands);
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

  // Whatever is used again long before the heroic could be is something else.
  const terms = termsAt(talents[pick], talents, from);
  const least = terms?.holds === 1 ? terms.wait * HASTY : 0;
  const patient = ({ link }) => waits(uses.get(link)).every((wait) => wait >= least);

  // The heroic is first used after it is picked, and mostly before the next talent.
  const fresh = debuts(from, to);
  const kin = fresh.filter((c) => c.near);
  const stray = fresh.filter((c) => !c.near && c.wait >= STRAY[0] && c.wait <= STRAY[1]);
  // Some players save it for longer. Later talents bring abilities too, so only the
  // hero's own numbers count by then.
  const saved = debuts(to, Infinity).filter((c) => c.near && patient(c));
  const slow = (list) => list.filter((c) => c.wait >= SLOW);
  return choose(slow(kin), kin, stray, slow(saved), saved);
}

/**
 * Tracer has a single heroic, from the start of the match, so no talent marks it out. But only
 * two of her abilities are aimed: Blink, which is used all the time, and the bomb.
 */
function pulseBomb(commands) {
  const uses = new Map();
  for (const c of commands) {
    if (c.kind === 'aim' && c.link >= GENERIC) uses.set(c.link, (uses.get(c.link) ?? 0) + 1);
  }
  const [blink, ...others] = [...uses].sort((a, b) => b[1] - a[1]);
  if (!blink || blink[1] < PRACTISED) return null;
  return others.find(([link]) => Math.abs(link - blink[0]) <= KIN)?.[0] ?? null;
}

/** The waits between uses, shortest first. */
const waits = (loops) =>
  loops.slice(1).map((loop, i) => loop - loops[i]).filter((wait) => wait > ONE_USE).sort((a, b) => a - b);

/** The middle one of the waits between uses, or 0 if it was used once. */
function usualWait(loops) {
  const sorted = waits(loops);
  return sorted[sorted.length >> 1] ?? 0;
}

/** The heroic a player took and when, as {name, loop}, or null while there is none. */
export function takenHeroic(talents) {
  if (talents[0]?.name.startsWith('Tracer')) return { name: PULSE_BOMB, loop: 0 };
  return talents[pickOf(talents[0]?.name)] ?? null;
}

/** What the game has this ability at by `loop`, talents counted. Null if it is always at work. */
function termsAt({ name }, talents, loop) {
  const terms = COOLDOWNS[name] ?? BASICS[name];
  if (!terms) return null;
  let [seconds, holds = 1, first = 1] = terms;
  for (const talent of talents) {
    const change = talent.loop <= loop && CHANGES[talent.name]?.[name];
    if (!change) continue;
    seconds += change.seconds ?? 0;
    holds += change.charges ?? 0;
  }
  return { wait: seconds * LOOPS_PER_SECOND, holds, first };
}

/**
 * When an ability was used up. The replay does not say when one is ready again, so that goes by
 * the game's own cooldown; but whatever cut it short, the next use proves that it was ready.
 * @param taken from `takenHeroic`, or {name, loop} of any other ability
 * @param uses the casts of it, sorted; a use soon after another is marked `again`
 * @param sooner what brings it back before its time, from `quickenings`
 * @returns [{loop, until, sure, early?}], `sure` being false when it may take longer than `until`,
 *   and `early` true where the next use came before its time,
 *   or null for one that is always at work
 */
export function spentTimes(taken, talents, uses, sooner = NOTHING) {
  if (taken.name === PULSE_BOMB) {
    return uses.filter((u) => !u.again).map(({ loop }) => ({ loop, until: loop + PULSE_SECONDS * LOOPS_PER_SECOND, sure: false }));
  }
  const terms = termsAt(taken, talents, taken.loop);
  if (!terms) return null;
  const { spurs, spells, eased } = sooner;
  // When a wait is over, with whatever makes the time go faster.
  const after = (from, wait) => {
    let now = from;
    let left = wait;
    for (const s of spells) {
      if (!s.faster || s.end <= now || now + left <= s.loop) continue;
      const start = Math.max(now, s.loop);
      left -= start - now;
      const gained = (s.end - start) * s.faster;
      if (left <= s.end - start + gained) return start + Math.round(left / (1 + s.faster));
      left -= s.end - start + gained;
      now = s.end;
    }
    return now + left;
  };
  const hastened = (from, until, { to = Infinity, less = 0 }) => Math.max(from, Math.min(until - less, from + to));

  const spent = [];
  let ready = terms.first;
  let next = ready < terms.holds ? taken.loop + terms.wait : Infinity; // when one more comes back
  const restore = (loop, { wait, holds }) => {
    if (ready < holds && next === Infinity) next = loop; // a talent has just made room for more
    while (ready < holds && next <= loop) {
      ready++;
      next = ready < holds ? after(next, wait) : Infinity;
    }
  };
  const things = [...spurs, ...spells.filter((s) => s.to !== undefined)].map((spur) => ({ loop: spur.loop, spur }));
  for (const { loop, again, spur } of [...uses, ...things].sort((a, b) => a.loop - b.loop)) {
    const now = termsAt(taken, talents, loop);
    const { wait, holds } = now;
    // Only those that are saved up can be used twice in a moment. Otherwise it is one use.
    if (again && holds === 1) continue;
    restore(loop, now);
    if (spur) {
      if (next === Infinity) continue;
      next = hastened(loop, next, spur);
      if (!ready) spent.at(-1).until = next;
      restore(loop, now);
      continue;
    }
    if (!ready) {
      Object.assign(spent.at(-1), { until: loop, early: true });
      ready = 1;
      next = Infinity;
    }
    ready--;
    if (next === Infinity) {
      next = hastened(loop, after(loop, wait), eased.get(loop) ?? {});
      for (const s of spells) if (s.loop <= loop && loop < s.end) next = hastened(loop, next, s);
    }
    if (!ready && next > loop) spent.push({ loop, until: next, sure: true });
  }
  return spent;
}

/**
 * The basic abilities and talents a player used in the match, and when each was used up, as
 * `spentTimes` has it. Whatever is mostly used again before its cooldown is over has one that
 * goes by something else, so nothing is said about it.
 * @param uses their casts, sorted, each with the game's id for the ability where that is known
 * @param given the talent an ability comes from, by the ability's id
 * @param sooner tells what brings an ability back before its time, from `quickenings`
 * @returns [{id, loop, uses, spent}] in the order first used, `loop` being when they had it
 */
export function findKit(uses, talents, given, sooner) {
  const kit = Map.groupBy(uses.filter((u) => u.ability && !u.heroic && !u.again), (u) => u.ability);
  return [...kit].map(([id, own]) => {
    const loop = EARNED[id] ? own[0].loop : talents.find((t) => t.name === given[id])?.loop ?? 0;
    const spent = spentTimes({ name: id, loop }, talents, own, sooner?.(id));
    const early = spent?.filter((s) => s.early).length;
    return { id, loop, uses: own.map((u) => ({ loop: u.loop })), spent: early > spent?.length * DOUBTFUL ? null : spent };
  });
}
