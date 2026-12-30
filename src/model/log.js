// What one player did and what happened to them, moment by moment, apart from where they walked.
import { LOOPS_PER_SECOND } from './constants.js';
import { dist } from './maths.js';
import { deathAt, trackAt } from './moment.js';

// How near someone has to be to have had a part in it. The game records which team takes a
// camp or brings down a fort, but not who.
const REACH = { camp: 12, boss: 14, building: 14, core: 20, objective: 10, site: 8 };
const TOGETHER = 3 * LOOPS_PER_SECOND; // globes this close are one entry
const BEFORE = LOOPS_PER_SECOND / 2; // where they were as it happened, not as they turned away
const SAME = 2 * LOOPS_PER_SECOND; // what the game tells of one thing in two ways

const logs = new WeakMap(); // model -> each player's log, once somebody asks

/**
 * @returns [{loop, kind, body, …}] in order, `body` being the hero of a player with several, or null:
 *   cast    {ability?, heroic, on: [player, body] | null}
 *   talent  {name, tier}; quest {name}: a talent's quest done
 *   kill, assist  {victim}
 *   death   {killer: index, or -1 without a hero}; return: alive again
 *   hearth  the hearthstone brought them home; drink: from a fountain; globe: `count` regeneration globes
 *   camp, boss, building, core, objective  {key, x, y}: what their team took while they stood there
 */
export function logOf(model, index) {
  if (!logs.has(model)) logs.set(model, []);
  return (logs.get(model)[index] ??= write(model, index));
}

/** The last entry at or before `loop`, or -1. */
export function entryAt(log, loop) {
  let low = 0;
  let high = log.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (log[middle].loop <= loop) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

function write(model, index) {
  const me = model.players[index];
  const several = me.bodies.length > 1;
  const log = [];
  const add = (loop, kind, more = {}, body = 0) => log.push({ loop, kind, body: several ? body : null, ...more });

  for (const c of model.casts) {
    if (c.by[0] !== index || c.again || !(c.ability || c.heroic)) continue;
    add(c.loop, 'cast', { ability: c.ability, heroic: !!c.heroic, on: c.on ?? null }, c.by[1]);
  }
  for (const { loop, name } of me.quests) add(loop, 'quest', { name, body: null });
  me.talents.forEach(({ loop, name }, tier) => add(loop, 'talent', { name, tier, body: null }));
  for (const [body, { deaths, homes = [] }] of me.bodies.entries()) {
    for (const loop of homes) add(loop, 'hearth', {}, body);
    for (const d of deaths) {
      const told = me.deaths.find((o) => o.loop === d.loop) ?? d;
      add(d.loop, 'death', { killer: told.killer ?? -1 }, body);
      if (d.until < model.over) add(d.until, 'return', {}, body);
    }
  }
  for (const them of model.players) {
    if (them.team === me.team) continue;
    for (const d of them.deaths) {
      if (d.killer === index) add(d.loop, 'kill', { victim: them.index, body: null });
      else if (d.killers.includes(index)) add(d.loop, 'assist', { victim: them.index, body: null });
    }
  }
  for (const { loop } of me.drinks ?? []) add(loop, 'drink', { body: null });
  for (const { loop } of me.globes ?? []) {
    const last = log.at(-1);
    if (last?.kind === 'globe' && loop - last.loop < TOGETHER) last.count++;
    else add(loop, 'globe', { count: 1, body: null });
  }
  for (const { loop, team, x, y, kind, key, reach } of takings(model)) {
    if (team === me.team && nearest(me, model.step, loop - BEFORE, { x, y }) <= reach) {
      add(loop, kind, { key, x, y, body: null });
    }
  }
  return log.filter((e) => e.loop <= model.over).sort((a, b) => a.loop - b.loop);
}

/** Everything a team took at a known place, {loop, team, x, y, kind, key, reach}. */
function takings(model) {
  const out = [];
  for (const e of model.events) {
    if (!(e.type in REACH) || /\.[01]$/.test(e.key) && e.type === 'objective') continue; // a champion comes by itself
    const at = e.x === undefined ? spotOf(model, e) : e;
    if (at) out.push({ ...e, x: at.x, y: at.y, kind: e.type, key: e.type === 'core' ? 'core.lost' : e.key, reach: REACH[e.type] });
  }
  for (const u of model.units) {
    if (!['site', 'watch'].includes(u.kind)) continue;
    for (const { loop, team } of u.owners ?? []) {
      if (team === null || team === undefined || loop <= u.born) continue;
      const twice = out.some((o) => Math.abs(o.loop - loop) < SAME && dist(o, u) < REACH.objective);
      if (!twice) out.push({ loop, team, x: u.x, y: u.y, kind: 'objective', key: u.label || 'watch', reach: REACH.site });
    }
  }
  return out;
}

/** Where an objective was that the game only names. */
const spotOf = (model, e) =>
  model.spans.find((s) => s.x !== undefined && s.emblem === e.emblem && Math.abs(s.to - e.loop) < SAME);

const nearest = ({ bodies }, step, loop, spot) => Math.min(...bodies.map(({ deaths, track }) => {
  const at = deathAt(deaths, loop) ? null : trackAt(track, step, loop);
  return at ? dist(at, spot) : Infinity;
}));
