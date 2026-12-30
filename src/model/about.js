// What there is to tell about a thing on the map at one moment, for the card that opens on it.
// As everywhere, the time alone decides, and nothing that is still to come is given away.
import { LOOPS_PER_SECOND } from './constants.js';
import { campUp, latest, levelAt, teamAt } from './moment.js';
import { GENERALS, siegeAt } from './siege.js';

// How long a camp stays empty once it is taken, for when the replay does not get to its return.
const RETURN = { 'camp.boss': 297, 'camp.bruiser': 237 };
const RETURN_ELSE = 177;

const GUARDS = [
  [/SiegeGiant/, 'giant'], [/MeleeKnight/, 'knight'], [/RangedMage/, 'mage'], [/GoblinSapper/, 'sapper'],
  [/Horseman/, 'horseman'], [/SummonerDefenderMinion/, 'hound'], [/Summoner/, 'shaman'],
  [/Sentinel|MeleeIndividual/, 'sentinel'], [/SiegeTrooper/, 'impaler'],
];
const TRAITS = ['knight', 'mage', 'sapper', 'shaman'];
const KEPT_BY = { giant: 'camp.siege', knight: 'camp.bruiser', sapper: 'camp.sapper' };

/** The emblem of what is announced about a site, by the word on the site. */
const ANNOUNCED = { tribute: 'raven', shaft: 'mine', point: 'protector', prison: 'cavalry', 'shrine.sun': null, 'shrine.moon': null };

/** Who guards a camp, from the types of the units that first stood there: [{name, count}]. */
export function guardsOf(types) {
  const guards = [];
  for (const type of types) {
    const name = GUARDS.find(([pattern]) => pattern.test(type))?.[1];
    const known = guards.find((g) => g.name === name);
    if (known) known.count++;
    else if (name) guards.push({ name, count: 1 });
  }
  return guards;
}

/** What kind of camp it is: as the game called it, or else by who guards it. */
const campKind = ({ kind, boss, guards = [] }) =>
  kind ?? (boss ? 'camp.boss' : guards.map((g) => KEPT_BY[g.name]).find(Boolean) ?? 'xp.camps');

// How long an ability can still be asked about, once its card is up.
const RECENT = 20 * LOOPS_PER_SECOND;

const gone = (thing, loop) => thing.died !== null && thing.died <= loop;

/**
 * The card of a structure, a camp, an objective or an ability somebody used, or null when it is
 * not there at `loop`:
 *   title   the key of its name
 *   owner   the index of the player who summoned it, whose hero names it instead
 *   team    whose it is, or null
 *   health  {left, max}, where that is known
 *   lines   [{key, at?, wait?, team?, count?}], `at` and `wait` both in loops
 *   texts   the keys of what the game says about it
 *   used    {player, ability, level} instead of a title, for an ability: whose it is, by index, the
 *           game's id for it or null for the heroic they took, and their level
 */
export function aboutAt(model, thing, loop) {
  if (thing.by) return aboutCast(model, thing, loop);
  if (thing.born > loop) return null;
  if (thing.captures) return aboutCamp(model, thing, loop);
  if (!thing.path) return aboutStructure(model, thing, loop);
  if (gone(thing, loop)) return null;
  if (thing.player !== undefined) return { title: null, owner: thing.player, team: thing.team, health: null, lines: [], texts: [] };
  return aboutObjective(model, thing, loop);
}

function aboutCast({ players, teams }, { by: [player], ability, heroic, loop: from }, loop) {
  if (from > loop || loop - from > RECENT) return null;
  const { team } = players[player];
  const used = { player, ability: heroic ? null : ability, level: levelAt(teams[team], loop) };
  return { title: null, team, health: null, lines: [], texts: [], used };
}

function aboutStructure(model, s, loop) {
  const team = teamAt(s, Math.min(loop, s.died ?? loop));
  const card = { title: s.kind, team, health: null, lines: [], texts: [] };
  const towers = !!model.cores;
  const general = GENERALS.has(s.type);
  if (general) card.title = `general.${s.type}`;
  if (gone(s, loop)) {
    // A town of Towers of Doom does not stay down: the other team has one there at once.
    const heir = towers && model.structures.some((o) => o !== s && o.kind === s.kind && o.x === s.x && o.y === s.y && o.born <= loop && !gone(o, loop));
    if (heir) return null;
    card.lines.push({ key: general ? 'about.beaten' : 'about.fell', at: s.died });
    return card;
  }
  const taken = latest(s.owners.filter((o) => o.team !== null), loop)?.loop ?? (s.born > model.gates ? s.born : null);
  card.lines.push(taken === null ? { key: 'about.standing' } : { key: 'about.since', at: taken });
  if (s.kind === 'core') {
    card.lines = [];
    const state = siegeAt(model, s, loop);
    if (towers) {
      const { max, hits } = model.cores[s.team];
      card.health = { left: latest(hits, loop)?.left ?? max, max };
    } else if (state) card.lines.push({ key: `about.${state}` });
    if (state && state !== 'shielded') card.texts.push('about.estimate');
    if (general) card.texts.push('about.core.alterac', 'about.general');
    else card.texts.push(towers ? 'about.core.towers' : 'about.core');
  } else if (s.kind === 'fort') card.texts.push(towers ? 'about.town' : 'about.fort');
  else if (s.kind === 'keep') card.texts.push('about.keep');
  return card;
}

function aboutCamp(model, camp, loop) {
  const title = campKind(camp);
  const guards = camp.guards ?? [];
  const lines = [];
  const last = latest(camp.captures, loop);
  if (campUp(camp, loop)) lines.push({ key: 'ready' });
  else {
    const back = camp.up.find(([from]) => from > loop)?.[0]
      ?? (last && last.loop + (RETURN[title] ?? RETURN_ELSE) * LOOPS_PER_SECOND);
    if (back > loop) lines.push({ key: 'respawns', wait: back - loop });
  }
  if (last) lines.push({ key: 'about.last', at: last.loop, team: last.team });
  for (const { name, count } of guards) {
    const key = name === 'impaler' && model.map.id === 'Volskaya' ? 'guard.trooper' : `guard.${name}`;
    lines.push({ key, count });
  }
  const traits = guards.filter((g) => TRAITS.includes(g.name)).map((g) => `about.guard.${g.name}`);
  if (title === 'camp.boss' && model.cores) traits.splice(0, Infinity, 'about.camp.shots');
  if (title === 'camp.doubloon') traits.unshift('about.chest');
  return { title, team: null, health: null, lines, texts: traits.length ? traits : ['about.camp'] };
}

/** What a core has left, {left, max}, or null while it is unharmed or nobody can tell. */
export function coreAt(model, core, loop) {
  const { max, hits } = model.cores?.[core.team] ?? {};
  const left = hits && latest(hits, loop)?.left;
  return left ? { left, max } : null;
}

const TOLD = new Set([
  'shrine.sun', 'shrine.moon', 'dragon', 'tribute', 'temple', 'shrine', 'gems', 'point', 'beacon', 'altar',
  'blackheart', 'chest', 'seed', 'prison', 'warhead',
  'undead', 'skull', 'shaft', 'mines.boss',
]);
const TOLD_OUT = new Set(['dragon', 'punisher', 'immortal', 'protector', 'payload', 'terror', 'golem', 'cavalry', 'webweaver']);

function aboutObjective(model, u, loop) {
  const team = teamAt(u, loop);
  const card = { title: u.label || 'watch', team, health: null, lines: [], texts: [] };
  if (u.kind === 'titan' || u.kind === 'boss') {
    const subject = u.label.replace(/\.\d$/, '');
    if (team !== null) card.lines.push({ key: 'about.since', at: latest(u.owners.filter((o) => o.team !== null), loop)?.loop ?? u.born });
    // One that nobody rides yet still waits to be won.
    if (team === null && TOLD.has(u.label)) card.texts.push(`about.${u.label}`);
    else if (TOLD_OUT.has(subject)) card.texts.push(`about.${subject}.out`);
    return card;
  }
  if (u.kind === 'watch') card.texts.push('about.watch');
  else if (TOLD.has(u.label)) card.texts.push(`about.${u.label}`);
  const held = latest(u.owners, loop);
  if (team !== null && held?.team === team) card.lines.push({ key: 'about.since', at: held.loop });
  if (u.kind === 'site' || u.kind === 'shaft') card.lines.push(...announced(model, u, loop));
  return card;
}

/** What the match is announcing about one place right now: a countdown, or that it is open. */
function announced(model, u, loop) {
  const emblem = u.label in ANNOUNCED ? ANNOUNCED[u.label] : u.label;
  const [x, y] = [u.path[1], u.path[2]];
  const here = (p) => Math.hypot(p.x - x, p.y - y) < 1.5;
  const spans = model.spans.filter((s) => s.emblem === emblem && s.from <= loop && (s.x === undefined || here(s)));
  const lines = [];
  for (const s of spans.filter((o) => o.to > loop)) {
    if (s.places) {
      if (s.places.some((p) => here(p) && p.to > loop)) lines.push({ key: 'ready' });
    } else if (s.until !== undefined) lines.push({ key: s.key, wait: Math.max(0, s.until - loop) });
    else if (s.key === 'mines') lines.push({ key: 'ready' });
    else if (s.x !== undefined && s.key !== u.label) lines.push({ key: s.key });
  }
  const last = spans.flatMap((s) => s.places ?? []).filter((p) => here(p) && p.to <= loop && p.team !== null).at(-1);
  if (last) lines.push({ key: 'about.last', at: last.to, team: last.team });
  return lines;
}
