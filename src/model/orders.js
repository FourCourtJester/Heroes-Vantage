// What each player told their hero to do, read from the replay's input log.
import { FIXED } from './constants.js';
import { abilityOf, believed } from './abilities.js';
import { Selection } from './selection.js';

const MOVE = 24; // the ability behind a plain right click, where one is named at all
const ATTACK = [26, 27]; // attack, or attack-move: the number depends on the build
const PET = /^RexxarMisha(Focus|Charge)/; // orders for Rexxar's bear, not for him
const STOP = [23, 24]; // stop and hold position, when given without a target

// Abilities are numbered by the game's data, which patches shift about.
// [first build, mounting up, hearthstone]
const LINKS = [
  [80000, 111, 115],
  [77000, 110, 114],
  [70000, 108, 112],
  [60000, 113, 119],
  [0, 354, 396],
];

/**
 * Reads the input log. Aiming at a unit also records where that unit was, whoever it
 * belongs to; those sightings are added to the units in `ctx`.
 *
 * @param known hero id -> the names of its abilities, as namesFor has them
 * @returns Map of player -> commands [{loop, kind, to, x?, y?, foe?, link?, slot?, unit?, pet?}] in order, `kind` being
 *   'go' | 'fight' (attack-move) | 'follow' (a unit) | 'aim' (an ability at a point or
 *   unit) | 'stop' | 'mount' | 'hearth' | 'cast' (an ability without a target). `link`
 *   and `slot` name the ability, `unit` is its target, `to` lists the units selected, and
 *   `pet` says that it was Misha who was sent, by which ability.
 */
export function readOrders(replay, ctx, known = {}) {
  const input = new Map(ctx.players.map((p) => [p, []]));
  const selections = new Map(ctx.players.map((p) => [p, new Selection()]));
  const chosen = new Map(); // a selection's tags -> its units
  const selected = (player) => {
    const { tags } = selections.get(player);
    if (!chosen.has(tags)) chosen.set(tags, tags.map((tag) => ctx.units.get(tag)).filter(Boolean));
    return chosen.get(tags);
  };
  const at = (point) => ({ x: point.x / FIXED, y: point.y / FIXED });
  const sighted = (target, loop, player) => {
    const unit = ctx.units.get(target.m_tag);
    const spot = at(target.m_snapshotPoint);
    const foe = unit?.team !== player.team;
    if (unit && unit.born <= loop) (unit.sightings ||= []).push({ loop, ...spot, struck: foe });
    return { ...spot, foe, unit };
  };
  try {
    for (const e of replay.gameEvents()) {
      const player = ctx.byUser.get(e.userId);
      if (!player) continue;
      selections.get(player).read(e);
      const add = (kind, rest) => input.get(player).push({ loop: e.loop, kind, to: selected(player), ...rest });
      if (e.name === 'SCmdUpdateTargetPointEvent') {
        add('go', at(e.m_target));
      } else if (e.name === 'SCmdUpdateTargetUnitEvent') {
        if (e.m_target?.m_snapshotPoint) add('follow', sighted(e.m_target, e.loop, player));
      } else if (e.name === 'SCmdEvent') {
        const { TargetPoint: point, TargetUnit: unit } = e.m_data || {};
        const link = e.m_abil?.m_abilLink;
        const slot = e.m_abil?.m_abilCmdIndex;
        if (point) {
          const kind = link === undefined || link === MOVE ? 'go' : ATTACK.includes(link) ? 'fight' : 'aim';
          add(kind, { ...at(point), link, slot });
        } else if (unit?.m_snapshotPoint) {
          const plain = link === undefined || ATTACK.includes(link);
          add(plain ? 'follow' : 'aim', { ...sighted(unit, e.loop, player), link, slot });
        } else if (link !== undefined) {
          add(STOP.includes(link) ? 'stop' : 'cast', { link, slot });
        }
      }
    }
  } catch (error) {
    // A patch can change the order format. Recorded positions still make a watchable
    // match, so carry on with the orders read so far.
    console.warn('Player orders could not be read to the end:', error.message);
    ctx.ordersLost = true;
  }
  nameLinks([...input.values()], replay.build);
  for (const [player, commands] of input) {
    const names = believed(known[player.heroId], commands);
    for (const c of commands) {
      const [, pet] = PET.exec(abilityOf(names, c)) ?? [];
      if (pet) c.pet = pet;
    }
    nameAttacks(commands);
  }
  return input;
}

/**
 * Heroes who can attack on the move (Tracer, for one) do it with an ability of their own.
 * Abilities take either a unit or a point; one used on both enemies and open ground is an
 * attack.
 */
export function nameAttacks(commands) {
  const uses = new Map(); // ability -> [at enemies, at allies, at the ground]
  const key = (c) => `${c.link}.${c.slot}`;
  for (const c of commands) {
    if (c.kind !== 'aim' || c.pet) continue;
    const n = uses.get(key(c)) ?? [0, 0, 0];
    n[c.foe === undefined ? 2 : c.foe ? 0 : 1]++;
    uses.set(key(c), n);
  }
  for (const c of commands) {
    if (c.kind !== 'aim' || c.pet) continue;
    const [foes, allies, ground] = uses.get(key(c));
    if (foes >= 5 && ground && foes > allies * 10) c.kind = c.foe === undefined ? 'fight' : 'follow';
  }
}

/** Tells mounting up and the hearthstone apart from all other untargeted abilities. */
export function nameLinks(inputs, build) {
  const users = new Map(); // link -> how many players used it
  for (const commands of inputs) {
    const used = new Set(commands.filter((c) => c.kind === 'cast').map((c) => c.link));
    for (const link of used) users.set(link, (users.get(link) ?? 0) + 1);
  }
  const playing = inputs.filter((commands) => commands.length).length;
  const count = (link) => users.get(link) ?? 0;
  let [, mount, hearth] = LINKS.find(([first]) => build >= first);
  if (count(mount) < playing / 2) {
    // A patch moved them. Nearly everyone rides and hearths, and nothing else is shared
    // by most heroes; recent builds keep the two four apart.
    const found = [...users.keys()].filter((l) => Math.min(count(l), count(l + 4)) > playing / 2);
    if (found.length !== 1) return;
    [mount, hearth] = [found[0], found[0] + 4];
  }
  for (const c of inputs.flat()) {
    if (c.kind !== 'cast') continue;
    if (c.link === mount) c.kind = 'mount';
    else if (c.link === hearth) c.kind = 'hearth';
  }
}
