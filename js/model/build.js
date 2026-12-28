// Reads a whole replay into one plain object the viewer can look up by time.
// Everything in it can be structured-cloned, so it travels from the worker as is.
import { text } from '../decode/replay.js';
import { BLUE, FIXED, LOOPS_PER_SECOND, RED, STEP, TAG_SPAN, sideOf } from './constants.js';
import { followLanes, learnLanes } from './lanes.js';
import { buildTrack } from './movement.js';
import { SUMMONS, objectiveLine, stats } from './objectives.js';
import { VIKINGS, classifyUnit, isHero, structureKind } from './units.js';
import { announce } from './story.js';

const MOVE = 24; // the ability behind a plain right click
const ATTACK_MOVE = 26;
const tagOf = (e) => e.m_unitTagIndex * TAG_SPAN + e.m_unitTagRecycle;

export function buildModel(replay, onProgress = () => {}) {
  const ctx = readTracker(replay);
  onProgress('orders');
  const input = readOrders(replay, ctx);
  onProgress('paths');
  return assemble(replay, ctx, input);
}

export function readTracker(replay) {
  const roster = replay.details.m_playerList;
  const ctx = {
    size: null,
    gates: null,
    lastLoop: replay.loops,
    players: [],
    byId: new Map(),
    byUser: new Map(),
    units: new Map(), // packed tag -> unit
    alive: new Map(), // unit index -> latest unit with that index
    halls: [null, null],
    levels: [[], []],
    camps: new Map(),
    lines: [],
    ordersLost: false,
  };

  const teamOf = (controller) => sideOf(controller) ?? ctx.byId.get(controller)?.team ?? null;

  for (const e of replay.trackerEvents()) {
    ctx.lastLoop = Math.max(ctx.lastLoop, e.loop);
    switch (e.name) {
      case 'SPlayerSetupEvent': {
        // Setup events come in the same order as the roster in replay.details.
        const info = roster[ctx.players.length];
        if (!info) break;
        const player = {
          id: e.m_playerId,
          name: text(info.m_name),
          hero: text(info.m_hero),
          team: info.m_teamId === 1 ? RED : BLUE,
          won: info.m_result === 1,
          ai: e.m_userId == null,
          heroes: [],
          deaths: [],
        };
        ctx.players.push(player);
        ctx.byId.set(e.m_playerId, player);
        if (e.m_userId != null) ctx.byUser.set(e.m_userId, player);
        break;
      }
      case 'SUnitBornEvent':
      case 'SUnitInitEvent':
        unitBorn(ctx, e, teamOf);
        break;
      case 'SUnitDiedEvent': {
        const unit = ctx.units.get(tagOf(e));
        if (!unit) break;
        unit.died = e.loop;
        unit.kills.set(e.loop, e.m_killerPlayerId);
        unit.points.push(e.loop, e.m_x, e.m_y);
        break;
      }
      case 'SUnitRevivedEvent': {
        const unit = ctx.units.get(tagOf(e));
        if (!unit) break;
        unit.revivals.push(e.loop);
        unit.points.push(e.loop, e.m_x, e.m_y);
        unit.died = null;
        break;
      }
      case 'SUnitOwnerChangeEvent': {
        const unit = ctx.units.get(tagOf(e));
        if (unit) unit.owners.push({ loop: e.loop, team: teamOf(e.m_controlPlayerId) });
        break;
      }
      case 'SUnitPositionsEvent': {
        let index = e.m_firstUnitIndex;
        for (let i = 0; i < e.m_items.length; i += 3) {
          index += e.m_items[i];
          const unit = ctx.alive.get(index);
          if (unit && unit.died === null) unit.points.push(e.loop, e.m_items[i + 1], e.m_items[i + 2]);
        }
        break;
      }
      case 'SStatGameEvent':
        gameStat(ctx, e);
        break;
    }
  }
  // Replays from before mid-2016 have no death statistics, only the units' own deaths.
  if (ctx.players.every((p) => !p.deaths.length)) {
    for (const p of ctx.players) p.deaths = p.heroes.flatMap((u) => unitDeaths(u, ctx));
  }
  return ctx;
}

function unitDeaths(unit, ctx) {
  return [...unit.kills].map(([loop, killer]) => {
    const i = unit.points.findIndex((v, k) => k % 3 === 0 && v === loop);
    const by = ctx.players.indexOf(ctx.byId.get(killer));
    return {
      loop, until: Infinity, x: unit.points[i + 1], y: unit.points[i + 2],
      killers: by >= 0 ? [by] : [], killer: -1,
    };
  });
}

function unitBorn(ctx, e, teamOf) {
  const type = text(e.m_unitTypeName);
  if (type === 'HallOfStormsLocationUnit') {
    const side = sideOf(e.m_controlPlayerId);
    if (side !== null) ctx.halls[side] = { x: e.m_x, y: e.m_y };
  }
  const player = ctx.byId.get(e.m_controlPlayerId);
  const hero = player && isHero(type);
  const structure = structureKind(type);
  const drawn = hero || structure ? null : classifyUnit(type);
  const unit = {
    type,
    team: teamOf(e.m_controlPlayerId),
    born: e.loop,
    died: null,
    kills: new Map(), // loop of a death -> player who landed the last hit
    revivals: [],
    owners: [],
    points: [e.loop, e.m_x, e.m_y],
    structure,
    drawn,
    fromPlayer: !!player,
  };
  if (type in SUMMONS) {
    ctx.lines.push({ loop: e.loop, team: unit.team, title: SUMMONS[type], detail: '', x: e.m_x, y: e.m_y });
  }
  ctx.alive.set(e.m_unitTagIndex, unit);
  // Units nobody will draw are kept only so that a reused index is not misread.
  if (hero || structure || drawn) ctx.units.set(tagOf(e), unit);
  if (hero) player.heroes.push(unit);
}

function gameStat(ctx, e) {
  const name = text(e.m_eventName);
  const s = stats(e);
  if (name === 'GameStart') {
    ctx.size = { w: s.MapSizeX, h: s.MapSizeY };
  } else if (name === 'GatesOpen') {
    ctx.gates ??= e.loop;
  } else if (name === 'PlayerDeath') {
    ctx.byId.get(s.PlayerID)?.deaths.push({
      loop: e.loop,
      until: Infinity,
      x: s.PositionX,
      y: s.PositionY,
      killers: s.players.map((id) => ctx.players.indexOf(ctx.byId.get(id))).filter((i) => i >= 0),
      killer: -1,
    });
  } else if (name === 'LevelUp') {
    const player = ctx.byId.get(s.PlayerID);
    const levels = player && ctx.levels[player.team];
    if (levels && (levels.at(-1)?.level ?? 0) < s.Level) levels.push({ loop: e.loop, level: s.Level });
  } else if (name === 'JungleCampInit') {
    ctx.camps.set(s.CampID, { x: s.PositionX, y: s.PositionY, boss: false, captures: [], up: [] });
  } else if (name === 'JungleCampCapture') {
    const team = s.TeamID === 1 ? BLUE : s.TeamID === 2 ? RED : null;
    const camp = ctx.camps.get(s.CampID);
    const boss = /boss/i.test(s.CampType || '');
    if (camp) {
      camp.boss ||= boss;
      camp.captures.push({ loop: e.loop, team });
    }
    ctx.lines.push({
      loop: e.loop, team, title: boss ? 'Boss captured' : `${s.CampType || 'Camp'} captured`,
      detail: '', x: camp?.x, y: camp?.y, camp: true, boss,
    });
  } else {
    const line = objectiveLine(name, s);
    if (line) ctx.lines.push({ loop: e.loop, ...line });
  }
}

/** The player's own input: where they told their hero to go, and who they aimed at. */
export function readOrders(replay, ctx) {
  const input = new Map(ctx.players.map((p) => [p, { orders: [], casts: [] }]));
  const sighted = (target, loop) => {
    // Aiming at a unit records where that unit was, whoever it belongs to.
    const at = target?.m_snapshotPoint;
    const unit = at && ctx.units.get(target.m_tag);
    if (unit && unit.born <= loop) (unit.sightings ||= []).push({ loop, x: at.x / FIXED, y: at.y / FIXED });
  };
  try {
    for (const e of replay.gameEvents()) {
      const player = ctx.byUser.get(e.userId);
      if (!player) continue;
      const mine = input.get(player);
      if (e.name === 'SCmdUpdateTargetPointEvent') {
        mine.orders.push({ loop: e.loop, x: e.m_target.x / FIXED, y: e.m_target.y / FIXED });
      } else if (e.name === 'SCmdUpdateTargetUnitEvent') {
        sighted(e.m_target, e.loop);
      } else if (e.name === 'SCmdEvent') {
        const { TargetPoint: point, TargetUnit: unit } = e.m_data || {};
        const link = e.m_abil?.m_abilLink;
        if (point && (link === undefined || link === MOVE || link === ATTACK_MOVE)) {
          mine.orders.push({ loop: e.loop, x: point.x / FIXED, y: point.y / FIXED });
        } else if (unit) {
          sighted(unit, e.loop);
        } else if (link !== undefined && !point) {
          mine.casts.push({ loop: e.loop });
        }
      }
    }
  } catch (error) {
    // A patch can change the order format. Recorded positions still make a watchable
    // match, so carry on with the orders read so far.
    console.warn('Player orders could not be read to the end:', error.message);
    ctx.ordersLost = true;
  }
  return input;
}

/** Which of a player's hero units is the one on the map, and when. */
export function bodiesOf(player) {
  const vikings = player.heroes.filter((u) => u.type in VIKINGS);
  if (vikings.length) {
    return Object.keys(VIKINGS)
      .map((type) => ({ label: VIKINGS[type], parts: vikings.filter((u) => u.type === type).map(whole) }))
      .filter((b) => b.parts.length);
  }
  const mechs = player.heroes.filter((u) => u.type === 'HeroDVaMech');
  if (mechs.length) {
    // D.Va is in the newest mech until it blows up, then on foot until the next one.
    const pilot = player.heroes.find((u) => u.type === 'HeroDVaPilot');
    const parts = [];
    mechs.forEach((mech, i) => {
      const next = mechs[i + 1]?.born ?? Infinity;
      const end = Math.min(mech.died ?? Infinity, next);
      parts.push({ unit: mech, from: mech.born, to: end });
      if (pilot && end < next) parts.push({ unit: pilot, from: end, to: next });
    });
    return [{ label: '', parts }];
  }
  // A hero unit born while the first still lives is a copy (Abathur's evolution, for
  // example). One born after the first is gone for good replaces it.
  const parts = [];
  for (const unit of player.heroes) {
    const last = parts.at(-1);
    if (last && (last.unit.died === null || last.unit.died > unit.born)) continue;
    if (last) last.to = unit.born;
    parts.push(whole(unit));
  }
  return parts.length ? [{ label: '', parts }] : [];
}

const whole = (unit) => ({ unit, from: unit.born, to: Infinity });

export function anchorsOf(body, deaths) {
  const anchors = [];
  body.parts.forEach(({ unit, from, to }, n) => {
    for (let i = 0; i < unit.points.length; i += 3) {
      const loop = unit.points[i];
      if (loop < from || loop > to) continue;
      const spawn = (loop === unit.born && n === 0) || unit.revivals.includes(loop);
      anchors.push({ loop, x: unit.points[i + 1], y: unit.points[i + 2], spawn });
    }
    for (const s of unit.sightings || []) if (s.loop >= from && s.loop < to) anchors.push({ ...s });
  });
  for (const d of deaths) anchors.push({ loop: d.loop, x: d.x, y: d.y });
  anchors.sort((a, b) => a.loop - b.loop || !!a.spawn - !!b.spawn);
  // One position per loop; and nothing seen between a death and the revival counts.
  const kept = [];
  let d = 0;
  for (const a of anchors) {
    while (d < deaths.length && deaths[d].until <= a.loop) d++;
    if (deaths[d] && a.loop > deaths[d].loop) continue;
    if (kept.at(-1)?.loop === a.loop) kept[kept.length - 1] = { ...a, spawn: a.spawn || kept.at(-1).spawn };
    else kept.push(a);
  }
  return kept;
}

function assemble(replay, ctx, input) {
  const loops = ctx.lastLoop;
  const all = [...ctx.units.values()];
  const playersOut = ctx.players.map((p, index) => {
    const bodies = bodiesOf(p);
    // A death ends when any of the player's heroes revives or a new one is born.
    const returns = p.heroes.flatMap((u) => [u.born, ...u.revivals]).sort((a, b) => a - b);
    for (const d of p.deaths) {
      d.until = returns.find((l) => l > d.loop) ?? Infinity;
      const unit = p.heroes.find((u) => u.kills.has(d.loop));
      d.killer = lastHit(ctx, unit, d);
    }
    const single = bodies.length === 1;
    const { orders, casts } = input.get(p);
    return {
      index,
      name: p.name,
      hero: p.hero || 'Unknown',
      team: p.team,
      ai: p.ai,
      deaths: p.deaths,
      bodies: bodies.map((body) => {
        const deaths = single ? p.deaths : vikingDeaths(body, ctx);
        const anchors = anchorsOf(body, deaths);
        return {
          label: body.label,
          deaths,
          fixes: Float32Array.from(anchors.flatMap((a) => [a.loop, a.x, a.y])),
          track: buildTrack(
            { anchors, deaths, hall: ctx.halls[p.team], orders: single ? orders : [], casts: single ? casts : [] },
            loops
          ),
        };
      }),
    };
  });

  const minions = all.filter((u) => u.drawn?.kind === 'minion' && u.team !== null && !u.fromPlayer);
  const lanes = learnLanes(minions);
  const structures = all.filter((u) => u.structure && u.team !== null).map((u) => ({
    kind: u.structure, team: u.team, x: u.points[1], y: u.points[2],
    born: u.born, died: u.died, owners: u.owners, type: u.type,
  }));
  const camps = [...ctx.camps.values()];
  const units = [];
  for (const u of all) {
    if (!u.drawn || u.fromPlayer) continue;
    const { kind, label } = u.drawn;
    if (kind === 'camp') {
      const camp = nearest(camps, u.points[1], u.points[2], 30);
      if (camp && u.team === null) camp.up.push([u.born, u.died ?? Infinity]);
      if (camp && /Boss|GraveGolem|Archangel/.test(u.type)) camp.boss = true;
      continue;
    }
    if ((kind === 'minion' || kind === 'catapult' || kind === 'merc' || kind === 'boss') && u.team === null) continue;
    units.push({
      kind, label, team: u.team, born: u.born, died: u.died, owners: u.owners,
      path: followLanes(u.points, kind === 'site' || kind === 'pickup' || kind === 'watch' ? [] : lanes),
    });
  }
  units.sort((a, b) => a.born - b.born);
  for (const camp of camps) camp.up = mergeSpans(camp.up);

  const size = ctx.size ?? boundsOf(all);
  const model = {
    build: replay.build,
    untestedBuild: replay.untestedBuild,
    ordersLost: ctx.ordersLost,
    map: text(replay.details.m_title).trim(),
    size,
    loops,
    gates: ctx.gates ?? 610,
    step: STEP,
    teams: [BLUE, RED].map((t) => ({
      levels: ctx.levels[t],
      won: ctx.players.some((p) => p.team === t && p.won),
      hall: ctx.halls[t],
    })),
    players: playersOut,
    structures,
    units,
    camps,
    lanes: lanes.map((l) => l.points),
  };
  model.events = announce(model, ctx.lines);
  return model;
}

function vikingDeaths(body, ctx) {
  return body.parts.flatMap(({ unit }) =>
    unitDeaths(unit, ctx).map((d) => ({
      ...d,
      until: unit.revivals.find((l) => l > d.loop) ?? Infinity,
    }))
  );
}

function lastHit(ctx, unit, death) {
  const killer = unit?.kills.get(death.loop);
  const index = killer === undefined ? -1 : ctx.players.indexOf(ctx.byId.get(killer));
  return index >= 0 ? index : death.killers[0] ?? -1;
}

function nearest(list, x, y, within) {
  let best = null;
  let bestDist = within;
  for (const item of list) {
    const d = Math.hypot(item.x - x, item.y - y);
    if (d < bestDist) [best, bestDist] = [item, d];
  }
  return best;
}

function mergeSpans(spans) {
  const out = [];
  for (const [from, to] of spans.sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && from <= last[1] + LOOPS_PER_SECOND) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

function boundsOf(units) {
  let w = 0;
  let h = 0;
  for (const u of units) {
    for (let i = 0; i < u.points.length; i += 3) {
      w = Math.max(w, u.points[i + 1]);
      h = Math.max(h, u.points[i + 2]);
    }
  }
  return { w: w + 8, h: h + 8 };
}
