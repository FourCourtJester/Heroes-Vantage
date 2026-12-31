// Reads a whole replay into one plain object the viewer can look up by time.
// Everything in it can be structured-cloned, so it travels from the worker as is.
import { text } from '../decode/replay.js';
import { BLUE, LOOPS_PER_SECOND, RED, STEP, TAG_SPAN, sideOf } from './constants.js';
import { believed, heroicNumber, namesFor } from './abilities.js';
import { guardsOf } from './about.js';
import { findFights } from './fights.js';
import { findHeroic, findKit, spentTimes, takenHeroic } from './heroics.js';
import { followLanes, learnLanes } from './lanes.js';
import { dist } from './maths.js';
import { buildTrack, paceOf } from './movement.js';
import { trail } from './misha.js';
import { BASICS } from './cooldowns.js';
import { deathAt, pathAt, trackAt } from './moment.js';
import { TELLING, readObjectives, stats, waiting } from './objectives.js';
import { coreHealth, coresTally } from './shots.js';
import { sieges } from './siege.js';
import { findStealth } from './stealth.js';
import { readOrders } from './orders.js';
import { quickenings } from './quicken.js';
import { makeRouter } from './router.js';
import { pairShafts, shaftEnd } from './shafts.js';
import { addTimers, raiseGhosts } from './respawn.js';
import { readTotals, settleKills } from './score.js';
import { plainInFog, reachOf } from './sight.js';
import { inferTerrain } from './terrain.js';
import { announce, campName } from './story.js';
import { MISHA, VIKINGS, WORTH, classifyUnit, heroId, isHero, structureKind, summonSize } from './units.js';
import { anchorsAboard, findStints, isVehicle, namesAboard, seatGunners, vehiclePath, whoClimbed, without } from './vehicles.js';
import { nearestOpen, readWalls } from './walls.js';
import { findDrinks } from './wells.js';

const QUESTS = { WitchDoctorPlagueofToadsPandemicTalentCompletion: 'WitchDoctorPandemic' };

const tagOf = (e) => e.m_unitTagIndex * TAG_SPAN + e.m_unitTagRecycle;

// The game names a few battlegrounds differently in its records than in its files.
const MAP_IDS = {
  ControlPoints: 'SkyTemple',
  Crypts: 'TombOfTheSpiderQueen',
  CursedHollowSandbox: 'CursedHollow',
  HauntedWoods: 'GardenOfTerror',
  Shrines: 'InfernalShrines',
  'Warhead Junction': 'WarheadJunction',
};

const AWAY = 30 * LOOPS_PER_SECOND; // how long Misha may be off somewhere on an order
const STAYING = ['site', 'pickup', 'shaft', 'undead']; // these see nothing and walk no lane

/** @param ground {bytes, size} the battleground's walls, for readWalls, when the viewer has them */
export function buildModel(replay, onProgress = () => {}, ground = null, abilities = null) {
  const ctx = readTracker(replay);
  onProgress('orders');
  const input = readOrders(replay, ctx, namesFor(abilities, [replay.version?.m_build, replay.build]));
  onProgress('paths');
  // Not every mode records how large its map is.
  if (ground?.size.w) ctx.size ??= ground.size;
  return assemble(replay, ctx, input, ground && ctx.size && readWalls(ground.bytes, ctx.size), abilities);
}

function readTracker(replay) {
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
    ladders: { top: [], bottom: [] },
    levels: [[], []],
    breakdown: false, // the replay tells where experience comes from, as all but old ones do
    score: null, // the last score event, which holds the final totals
    camps: new Map(),
    mapId: null,
    records: [], // the game's own notes on camps and objectives
    telling: [], // units that say what an objective is doing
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
          talents: [],
          quests: [],
          globes: [],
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
        unit.slainBy = teamOf(e.m_killerPlayerId);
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
        const player = ctx.byId.get(e.m_controlPlayerId) ?? null;
        if (unit) unit.owners.push({ loop: e.loop, team: teamOf(e.m_controlPlayerId), player });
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
      case 'SUpgradeEvent':
        // Of all quests the game notes only this one as done.
        if (String(e.m_upgradeTypeName) in QUESTS) {
          ctx.byId.get(e.m_playerId)?.quests.push({ loop: e.loop, name: QUESTS[e.m_upgradeTypeName] });
        }
        break;
      case 'SScoreResultEvent':
        ctx.score = e;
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
  const ladder = shaftEnd(type);
  if (ladder) ctx.ladders[ladder].push({ x: e.m_x, y: e.m_y });
  const player = ctx.byId.get(e.m_controlPlayerId);
  const hero = player && isHero(type);
  const structure = structureKind(type);
  const drawn = hero || structure || waiting({ x: e.m_x, y: e.m_y }) ? null : classifyUnit(type);
  const unit = {
    type,
    team: teamOf(e.m_controlPlayerId),
    born: e.loop,
    died: null,
    kills: new Map(), // loop of a death -> player who landed the last hit
    slainBy: null, // team of whoever landed the latest one
    revivals: [],
    owners: [],
    points: [e.loop, e.m_x, e.m_y],
    structure,
    drawn,
    fromPlayer: !!player,
    player,
  };
  ctx.alive.set(e.m_unitTagIndex, unit);
  // Units nobody will draw are kept only so that a reused index is not misread.
  const telling = TELLING.test(type);
  if (hero || structure || drawn || telling || isVehicle(type) || (player && (type === MISHA || summonSize(type)))) ctx.units.set(tagOf(e), unit);
  if (telling) ctx.telling.push(unit);
  if (hero) player.heroes.push(unit);
  if (player && type.startsWith('Hero')) player.heroId ??= heroId(type);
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
  } else if (name === 'TalentChosen') {
    ctx.byId.get(s.PlayerID)?.talents.push({ loop: e.loop, name: s.PurchaseName });
  } else if (name === 'RegenGlobePickedUp') {
    ctx.byId.get(s.PlayerID)?.globes.push({ loop: e.loop });
  } else if (name === 'PeriodicXPBreakdown' || name === 'EndOfGameXPBreakdown') {
    ctx.breakdown = true;
  } else if (name === 'JungleCampInit') {
    ctx.camps.set(s.CampID, { x: s.PositionX, y: s.PositionY, kind: null, boss: false, guards: [], captures: [], up: [] });
  } else if (name === 'JungleCampCapture') {
    const team = s.TeamID === 1 ? BLUE : s.TeamID === 2 ? RED : null;
    const camp = ctx.camps.get(s.CampID);
    const boss = /boss/i.test(s.CampType || '');
    if (camp) {
      camp.boss ||= boss;
      camp.kind ??= campName(s.CampType) ?? null;
      camp.captures.push({ loop: e.loop, team });
    }
    ctx.records.push({ loop: e.loop, name, s, camp });
  } else {
    if (name === 'EndOfGameTalentChoices') ctx.mapId ??= s.Map ?? null;
    ctx.records.push({ loop: e.loop, name, s });
  }
}

/** Which of a player's hero units is the one on the map, and when. */
function bodiesOf(player) {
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

/** The commands given to one of a player's several heroes, or to the vehicle that hero is in. */
export function ordersFor(body, aboard, commands) {
  const own = new Set(body.parts.map(({ unit }) => unit));
  return commands.filter(({ loop, to }) => {
    const stint = aboard.find((s) => loop >= s.from && loop < s.to);
    return stint ? to.includes(stint.unit) : to.some((unit) => own.has(unit));
  });
}

/** Gall is a second head on Cho's shoulders: he has no walk of his own, and gives no orders to. */
export function carryGall(players) {
  for (const gall of players.filter((p) => p.heroId === 'Gall')) {
    const cho = players.find((p) => p.heroId === 'Cho' && p.team === gall.team);
    if (!cho) continue;
    const { fixes, track, rides, homes, hearths } = cho.bodies[0];
    Object.assign(gall.bodies[0], { fixes, track, rides, homes, hearths });
  }
}

const whole = (unit) => ({ unit, from: unit.born, to: Infinity });

function anchorsOf(body, deaths, extra = []) {
  const anchors = [...extra];
  body.parts.forEach(({ unit, from, to }, n) => {
    for (let i = 0; i < unit.points.length; i += 3) {
      const loop = unit.points[i];
      if (loop < from || loop > to) continue;
      const spawn = (loop === unit.born && n === 0) || unit.revivals.includes(loop);
      anchors.push({ loop, x: unit.points[i + 1], y: unit.points[i + 2], spawn });
    }
    for (const s of unit.sightings || []) if (s.loop >= from && s.loop < to) anchors.push({ ...s });
  });
  for (const d of deaths) anchors.push({ loop: d.loop, x: d.x, y: d.y, ...(d.ghost && { fell: true }) });
  anchors.sort((a, b) => a.loop - b.loop || !!a.spawn - !!b.spawn);
  // One position per loop; and nothing seen between a death and the revival counts.
  const kept = [];
  const lying = deaths.filter((d) => !d.ghost);
  let d = 0;
  for (const a of anchors) {
    while (d < lying.length && lying[d].until <= a.loop) d++;
    if (lying[d] && a.loop > lying[d].loop) continue;
    if (kept.at(-1)?.loop === a.loop) kept[kept.length - 1] = { ...a, spawn: a.spawn || kept.at(-1).spawn };
    else kept.push(a);
  }
  return kept;
}

function assemble(replay, ctx, input, walls = null, abilities = null) {
  const loops = ctx.lastLoop;
  const all = [...ctx.units.values()];
  const walkers = [];
  const stints = findStints(all, loops);
  const heroes = [];
  const totals = readTotals(ctx.score, ctx.players.length);
  // Old replays count neither globes nor experience, which is not the same as having none.
  const counted = ctx.breakdown || ctx.players.some((p) => p.globes.length);
  const known = namesFor(abilities, [replay.version?.m_build, replay.build]);
  const names = ctx.players.map((p) => believed(known[p.heroId], input.get(p)));
  for (const p of ctx.players) {
    // A death ends when any of the player's heroes revives or a new one is born.
    const returns = p.heroes.flatMap((u) => [u.born, ...u.revivals]).sort((a, b) => a - b);
    for (const d of p.deaths) {
      d.until = returns.find((l) => l > d.loop) ?? Infinity;
      Object.assign(d, lastBlow(ctx, p, d));
    }
  }
  for (const [i, p] of ctx.players.entries()) {
    if (p.heroId !== 'Leoric') continue;
    const teams = [BLUE, RED].map((t) => ({ levels: ctx.levels[t] }));
    raiseGhosts(p, { players: ctx.players, teams, commands: input.get(p), names: names[i], build: replay.build, loops });
  }
  const playersOut = ctx.players.map((p, index) => {
    const bodies = bodiesOf(p);
    const lives = bodies.map((body) => (bodies.length === 1 ? p.deaths : vikingDeaths(body, ctx)));
    const seen = bodies.map((body, n) => ({ anchors: anchorsOf(body, lives[n]), deaths: lives[n] }));
    const rider = new Map(stints.filter((s) => s.player === p)
      .map((s) => [s, bodies.length === 1 ? 0 : whoClimbed(seen, s)]));
    for (const [stint, body] of rider) stint.body = body;
    return {
      index,
      name: p.name,
      hero: p.hero || p.heroId || '?', // in the language of whoever saved the replay
      heroId: p.heroId ?? null,
      team: p.team,
      ai: p.ai,
      worth: WORTH[p.heroId] ?? 1,
      quests: p.quests, // the finished ones the game took note of
      talents: p.talents, // in the order they were picked, one for every tier
      deaths: p.deaths,
      globes: counted ? p.globes : null,
      totals: totals?.[index] ?? null, // what is only counted when the match ends
      drinks: null, // stays so when there is nothing to tell from
      heroic: null, // {name, loop, spent}, `spent` being null when its uses can't be told
      bodies: bodies.map((body, n) => {
        const deaths = lives[n];
        const aboard = [...rider].flatMap(([stint, who]) => (who === n ? [stint] : []));
        const anchors = anchorsOf(body, deaths, [...aboard.flatMap(anchorsAboard), ...besideMisha(all, p, input.get(p))]);
        const commands = bodies.length === 1 ? input.get(p) : ordersFor(body, aboard, input.get(p));
        const out = {
          label: body.label,
          deaths,
          fixes: Float32Array.from(anchors.flatMap((a) => [a.loop, a.x, a.y])),
          track: new Float32Array(0), // these two are filled in once the ground is known
          rides: [],
          homes: [],
          hearths: [],
        };
        heroes.push({ player: index, body: n, parts: body.parts });
        walkers.push({ out, aboard, anchors, commands, deaths: deaths.filter((d) => !d.ghost), hall: ctx.halls[p.team] });
        return out;
      }),
    };
  });
  settleKills(playersOut);

  const minions = all.filter((u) => u.drawn?.kind === 'minion' && u.team !== null && !u.fromPlayer);
  const lanes = learnLanes(minions);
  const structures = all.filter((u) => u.structure && u.team !== null).map((u) => ({
    kind: u.structure, team: u.team, x: u.points[1], y: u.points[2],
    born: u.born, died: u.died, owners: u.owners.map(({ loop, team }) => ({ loop, team })), type: u.type, reach: reachOf(u.type),
  }));
  const camps = [...ctx.camps.values()];
  const guards = new Map(camps.map((camp) => [camp, []]));
  const units = [];
  const ridden = new Map(); // vehicle -> what is drawn of it
  for (const u of all) {
    if (!u.drawn || u.fromPlayer) continue;
    const { kind, label } = u.drawn;
    if (kind === 'camp') {
      const camp = nearest(camps, u.points[1], u.points[2], 30);
      if (camp && u.team === null) {
        camp.up.push([u.born, u.died ?? Infinity]);
        guards.get(camp).push(u);
      }
      if (camp && /Boss|GraveGolem|Archangel/.test(u.type)) camp.boss = true;
      continue;
    }
    if ((kind === 'minion' || kind === 'catapult' || kind === 'merc' || kind === 'boss') && u.team === null) continue;
    const shown = {
      kind, label, team: u.team, born: u.born, died: u.died,
      owners: u.owners.map(({ loop, team }) => ({ loop, team })),
      reach: STAYING.includes(kind) ? 0 : reachOf(u.type), // how far it sees
      plain: plainInFog(kind, u.type), // shown to the enemy even through fog
      path: followLanes(u.points, STAYING.includes(kind) || kind === 'watch' ? [] : lanes),
      ridden: stints.filter((s) => s.unit === u).map((s) => [s.from, s.to]), // by a hero
    };
    units.push(shown);
    if (isVehicle(u.type)) ridden.set(u, shown);
  }
  units.sort((a, b) => a.born - b.born);
  for (const camp of camps) {
    camp.up = mergeSpans(camp.up);
    const first = guards.get(camp).filter((u) => u.born < camp.up[0][0] + LOOPS_PER_SECOND);
    camp.guards = guardsOf(first.map((u) => u.type));
  }

  const size = ctx.size ?? boundsOf(all);
  const model = {
    build: replay.build,
    untestedBuild: replay.untestedBuild,
    ordersLost: ctx.ordersLost,
    map: { title: text(replay.details.m_title).trim(), id: MAP_IDS[ctx.mapId] ?? ctx.mapId, file: replay.mapFile },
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
    walls, // the game's own, or null
  };
  // Recorded positions alone show most of the ground, enough to walk round the rest of it.
  const route = makeRouter(inferTerrain(model), walls);
  const shafts = pairShafts(ctx.ladders);
  for (const { out, aboard, ...hero } of walkers) {
    const { track, rides, homes, hearths } = buildTrack({ ...hero, pace: paceOf(hero), route, walls, shafts, gates: model.gates }, loops);
    Object.assign(out, { track, homes, hearths, rides: without(rides, aboard) });
    for (const stint of aboard) stint.track = track;
  }
  carryGall(playersOut);
  seatGunners(stints);
  for (const [unit, shown] of ridden) {
    shown.path = vehiclePath(unit.points, stints.filter((s) => s.unit === unit && s.track));
  }
  for (const [i, p] of ctx.players.entries()) {
    const { bodies } = playersOut[i];
    const commands = input.get(p);
    if (bodies.length === 1 && commands.length) playersOut[i].drinks = findDrinks(commands, p, bodies[0].track, STEP);
  }
  const isAboard = (s, loop) => loop >= s.from && loop < s.to;
  const aboardAt = (p, loop) => stints.some((s) => s.player === p && isAboard(s, loop));
  const vehicles = namesAboard(stints.filter((s) => s.player).map((s) => (
    { type: s.unit.type, commands: input.get(s.player).filter((c) => isAboard(s, c.loop)) }
  )));
  units.push(...summons(all, ctx.players));
  units.push(...mishas(all, { players: ctx.players, playersOut, input, walls, loops }));
  units.sort((a, b) => a.born - b.born);
  const heroics = ctx.players.map((p, i) => {
    const commands = input.get(p).filter((c) => !aboardAt(p, c.loop)); // a vehicle's abilities are not the hero's
    return heroicNumber(abilities, names[i], takenHeroic(p.talents), commands) ?? findHeroic(commands, p.talents);
  });
  const used = (list) => Object.fromEntries(
    list.filter((c) => c.ability).map((c) => [c.ability, abilities?.talents[c.ability] ?? null])
  );
  const { casts, threats } = findFights(heroes, ctx.players.map((p, i) => ({
    team: p.team, bodies: playersOut[i].bodies, commands: input.get(p), heroic: heroics[i], names: names[i],
    seats: stints.filter((s) => s.player === p).map(({ unit, from, to, body }) => ({ from, to, body, names: vehicles[unit.type] })),
  })));
  Object.assign(model, { casts, threats, abilities: used(casts) });
  for (const [i, { talents }] of ctx.players.entries()) {
    const own = casts.filter((c) => c.by[0] === i && !c.aboard);
    const takedowns = playersOut.flatMap((p) => p.deaths).filter((d) => d.killers.includes(i)).map((d) => d.loop);
    const sooner = quickenings(own, talents, takedowns.sort((a, b) => a - b), (id) => id in BASICS && !abilities.talents[id]);
    playersOut[i].kit = findKit(own, talents, abilities.talents, sooner);
    const taken = takenHeroic(talents);
    if (!taken) continue;
    const uses = own.filter((c) => c.heroic || c.again);
    playersOut[i].heroic = { ...taken, spent: heroics[i] === null ? null : spentTimes(taken, talents, uses, sooner(taken.name)) };
  }
  const stealth = findStealth(heroes, ctx.players.map((p, i) => ({
    team: p.team, heroId: p.heroId, bodies: playersOut[i].bodies.length, commands: input.get(p), talents: p.talents,
  })));
  for (const { player, body, ...seen } of stealth) Object.assign(playersOut[player].bodies[body], seen);
  const { spans, events } = readObjectives({
    units: ctx.telling.map((u) => ({ ...u, x: u.points[1], y: u.points[2] })),
    records: ctx.records,
    gates: model.gates,
    loops,
    players: playersOut.map(({ team }, i) => ({ team, worth: totals?.[i]?.altars ?? null })),
    distance: (player, loop, spot) => howNear(playersOut[player], input.get(ctx.players[player]), loop, spot),
  });
  if (model.map.id === 'TowersOfDoom') {
    const told = (name) => ctx.records.filter((r) => r.name === name);
    const side = (id) => (id === 1 ? BLUE : id === 2 ? RED : null);
    model.cores = coreHealth({
      structures,
      loops,
      altars: told('Altar Captured').map(({ loop, s }) => ({ loop, team: side(s['Firing Team']), worth: s['Towns Owned'] + 1 })),
      bosses: told('JungleCampCapture').filter(({ s }) => campName(s.CampType) === 'camp.boss').map(({ loop, s }) => ({ loop, team: side(s.TeamID) })),
      sappers: all.filter((u) => /^MercGoblinSapperLaner/.test(u.type) && u.died !== null)
        .map((u) => ({ loop: u.died, team: u.team, x: u.points.at(-2), y: u.points.at(-1) })),
    });
    const tally = coresTally(model.cores);
    for (const s of spans) if (s.emblem === 'altar') s.tally = tally;
  } else if (!ctx.telling.some((u) => u.type === 'ScoringAltar')) { // old replays don't name their map
    const halls = [BLUE, RED].map((t) => all.find((u) => u.structure === 'core' && u.team === t));
    model.sieges = sieges(model, ctx.players.map((p) =>
      input.get(p).filter((c) => c.unit && c.unit === halls[1 - p.team]).map((c) => c.loop)));
  }
  model.events = announce(model, events, ctx.records);
  const over = model.events.find((e) => e.type === 'core')?.loop ?? loops;
  model.over = over;
  addTimers(model, replay.build);
  model.spans = spans.filter((s) => s.from < over).map((s) => ({ ...s, to: Math.min(s.to, over) }));
  // The spots worth going to while something is on there: [{x, y, from, to, team}].
  model.awake = model.spans.flatMap((s) => (s.places ?? []).map((p) => ({ ...p, from: s.from })));
  return model;
}

/** What one of Rexxar's orders has his bear do, as trail in misha.js takes it. */
function told(c, player, chase) {
  if (c.pet === 'Charge') return { does: 'charge' };
  if (c.pet) {
    if (c.foe) return { does: 'fight', at: chase(c) };
    if (player.heroes.includes(c.unit)) return { does: 'heel' };
    return { does: c.unit?.type === MISHA && c.unit.player === player ? 'hold' : 'wait' };
  }
  if (c.kind === 'follow' && c.foe) return { does: 'join', at: chase(c) };
  return { does: ['aim', 'cast'].includes(c.kind) ? null : 'leave' };
}

/** What heroes called to their side, as units to draw. */
function summons(all, players) {
  return all.flatMap((u) => {
    const size = u.player && u.type !== MISHA && summonSize(u.type);
    if (!size) return [];
    return [{
      kind: 'summon', label: '', size, player: players.indexOf(u.player), team: u.team, born: u.born, died: u.died, owners: [],
      reach: size > 1 ? reachOf(u.type) : 0, plain: false, path: u.points, ridden: [],
    }];
  });
}

/** Every life of Rexxar's bear, as units to draw. */
function mishas(all, { players, playersOut, input, walls, loops }) {
  const tracks = new Map(players.flatMap((p, i) => bodiesOf(p).flatMap((body, n) =>
    body.parts.map(({ unit }) => [unit, playersOut[i].bodies[n]]))));
  // Where something she attacks is, for as long as it stands.
  const chase = (c) => {
    const hero = tracks.get(c.unit);
    if (hero) return (loop) => (deathAt(hero.deaths, loop) ? null : trackAt(hero.track, STEP, loop));
    const gone = c.unit?.died ?? loops;
    return (loop) => (loop >= gone ? null : c.unit?.points.length ? pathAt(c.unit.points, loop) : c);
  };
  const lives = all.filter((u) => u.type === MISHA && u.player);
  return lives.flatMap((u) => {
    const i = players.indexOf(u.player);
    const [body] = playersOut[i].bodies;
    if (!body) return [];
    const path = trail({
      points: u.points,
      end: u.died ?? loops,
      owner: (loop) => (deathAt(body.deaths, loop) ? null : trackAt(body.track, STEP, loop)),
      orders: input.get(u.player).map((c) => ({ loop: c.loop, x: c.x, y: c.y, ...told(c, u.player, chase) })).filter((o) => o.does),
      open: walls ? (x, y) => nearestOpen(walls, x, y, 6) ?? { x, y } : undefined,
    });
    return [{
      kind: 'misha', label: '', player: i, team: u.team, born: u.born, died: u.died, owners: [],
      reach: reachOf(u.type), plain: false, path, ridden: [],
    }];
  });
}

/** Where Misha is recorded and Rexxar is not. He is never far from her, so it is as good as a sight of him. */
function besideMisha(all, player, commands) {
  const sent = commands.filter((c) => c.pet === 'Focus');
  const beside = (loop) => {
    const last = sent.findLast((c) => c.loop <= loop);
    return !last || last.loop < loop - AWAY || player.heroes.includes(last.unit);
  };
  const own = new Set(player.heroes.flatMap((u) => u.points.filter((_, i) => i % 3 === 0)));
  return all.filter((u) => u.type === MISHA && u.player === player).flatMap(({ points }) => {
    const seen = [];
    for (let i = 3; i < points.length; i += 3) { // the first is where she was born
      if (!own.has(points[i]) && beside(points[i])) seen.push({ loop: points[i], x: points[i + 1], y: points[i + 2] });
    }
    return seen;
  });
}

/**
 * How far a player was from something they may have been using at `loop`, going by the last few
 * seconds. Zero if they had just been told to use what stands there.
 */
function howNear({ bodies }, commands, loop, spot) {
  const told = (c) => c.unit && c.loop <= loop && c.loop > loop - 12 * LOOPS_PER_SECOND && dist(c, spot) < 1;
  if (commands.some(told)) return 0;
  return Math.min(...bodies.map(({ deaths, track }) => {
    let sum = 0;
    for (let s = 0; s < 4; s++) {
      const at = deathAt(deaths, loop - s * LOOPS_PER_SECOND) ? null : trackAt(track, STEP, loop - s * LOOPS_PER_SECOND);
      sum += at ? dist(at, spot) : Infinity;
    }
    return sum / 4;
  }));
}

function vikingDeaths(body, ctx) {
  return body.parts.flatMap(({ unit }) =>
    unitDeaths(unit, ctx).map((d) => ({
      ...d,
      until: unit.revivals.find((l) => l > d.loop) ?? Infinity,
    }))
  );
}

/**
 * Who landed the last blow: `killer`, or -1 when a tower or minion did and several heroes had
 * helped. `alone` marks a death no enemy had a hand in, which gives the other team nothing.
 */
export function lastBlow(ctx, player, { loop, killers }) {
  // The hero's unit dies a moment before the game writes the death down.
  const [, id] = player.heroes.flatMap((u) => [...u.kills])
    .find(([at]) => at <= loop && at > loop - LOOPS_PER_SECOND) ?? [];
  const index = ctx.players.indexOf(ctx.byId.get(id));
  const enemy = index >= 0 && ctx.players[index].team !== player.team;
  return {
    killer: enemy ? index : killers.length === 1 ? killers[0] : -1,
    alone: !enemy && !killers.length && sideOf(id) === null,
  };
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
