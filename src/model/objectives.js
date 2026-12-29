// Works out from the game's records what each battleground's objective is doing: `spans`,
// the states worth keeping on screen, and `events`, the moments worth a banner.
// Every word is a key into the text tables, so nothing here is in any one language.
import { text } from '../decode/replay.js';
import { readAltars } from './altars.js';
import { FIXED, LOOPS_PER_SECOND } from './constants.js';

export function stats(event) {
  const out = { players: [] };
  for (const field of ['m_stringData', 'm_intData', 'm_fixedData']) {
    for (const { m_key, m_value } of event[field] || []) {
      const key = text(m_key);
      if (key === 'KillingPlayer') out.players.push(m_value);
      else if (field === 'm_stringData') out[key] = text(m_value);
      else out[key] = field === 'm_fixedData' ? m_value / FIXED : m_value;
    }
  }
  return out;
}

/** Units that say what an objective is doing, whether or not the map draws them. */
export const TELLING = new RegExp(`^(${[
  'RavenLordTribute(Preview|Warning)?', 'VehicleDragon', 'DragonShireShrine(Sun|Moon)',
  'BossDuelBossPreviewUnit(Heaven|Hell)', 'BossDuelLaner(Heaven|Hell)',
  'CursedShrineMinion', 'MercPunisherLaner', 'DiabloShrine',
  'JungleBattleship', 'DocksTreasureChest',
  'ScoringAltar', 'ControlPointMinimap(Preview)?Icon[ABC]', 'VolskayaVehicle',
  'NukeTargetMinimap(Preview)?IconUnit', 'Warhead(Single|Double|Triple)',
  'Payload_Neutral(_Warning)?', 'ZergHiveControlBeacon', 'JungleCampIconUnit',
  'GardenTerror', 'UnderworldSummonedBoss(Body)?', 'SoulEater', '(Alliance|Horde)Cavalry', 'AVMinimapIcon',
].join('|')})$`);

const side = (id) => (id === 1 || id === 2 ? id - 1 : null);
const seconds = (n) => n * LOOPS_PER_SECOND;
// How long a team has to hold what there is to hold. The game records only where the bars
// ended up; these lengths give the same figures, to the percent or one either side of it.
const POINT_FILLS = 831;
const HIVE_FILLS = 600;
const GUARDIANS = 40;
const PUNISHERS = { Arcane: 'punisher.arcane', Bombard: 'punisher.bombard', Frozen: 'punisher.frozen' };

/**
 * A span is {from, to, key, emblem, team, until?, marks?, left?, tally?, unit?}:
 *   until  the loop a countdown runs to
 *   marks  one list of owners {loop, team} per place that can be held
 *   left   the loops at which the things to collect go, one each
 *   tally  scores {loop, score: [blue, red]} as they change, in `unit` if they are not a plain count
 *   places where to go, [{x, y, to, team}]: over at loop `to`, taken by `team` if that is known
 * An event is {loop, team, key, emblem, sub, x?, y?}; see text.js for what `sub` may hold.
 * `players` and `distance` are those `readAltars` takes.
 * Nothing in a span may give away what has not happened yet, other than a countdown
 * the game itself shows.
 */
export function readObjectives({ units, records, gates, loops, players = [], distance = () => null }) {
  const spans = [];
  const events = [];
  const of = (pattern) => units.filter((u) => pattern.test(u.type));
  const told = (name) => records.filter((r) => r.name === name);
  const next = (list, loop) => list.find((r) => r.loop >= loop);
  const place = (unit) => (unit?.x === undefined ? {} : { x: unit.x, y: unit.y });
  const span = (from, to, key, emblem, more = {}) => {
    const start = Math.max(gates, from);
    if (start < (to ?? loops)) spans.push({ from: start, to: to ?? loops, key, emblem, team: null, ...more });
  };
  const banner = (loop, team, key, emblem, sub = [], at = {}) => events.push({ loop, team, key, emblem, sub, ...at });
  /** While a team's champion is up. It ends without warning, so no countdown. */
  const champion = (unit, team, key, emblem) => span(unit.born, unit.died, key, emblem, { team });

  // Cursed Hollow
  const tributes = told('TributeCollected');
  const curses = told('RavenCurseActivated');
  const tally = [];
  let score = [0, 0];
  for (const r of [...tributes, ...curses].sort((a, b) => a.loop - b.loop)) {
    const team = side(r.s.TeamID);
    if (team === null) continue;
    score = [...score];
    if (r.name === 'TributeCollected') score[team]++;
    else score = [0, 0];
    tally.push({ loop: r.loop, score });
    if (r.name === 'RavenCurseActivated') banner(r.loop, team, `cursed.${1 - team}`, 'raven');
    else banner(r.loop, team, 'tribute', 'raven', [{ team }, { score }]);
  }
  for (const tribute of of(/^RavenLordTribute$/)) {
    const near = (pattern) => of(pattern).find((u) => u.x === tribute.x && u.y === tribute.y
      && u.born <= tribute.born && (u.died ?? loops) >= tribute.born);
    const preview = near(/TributePreview$/);
    const warning = near(/TributeWarning$/);
    const opens = warning?.died ?? (warning ? loops : tribute.born);
    span(preview?.born ?? warning?.born ?? opens, opens, 'tribute.soon', 'raven', { until: opens, tally });
    span(opens, next(tributes, opens)?.loop ?? tribute.died, 'tribute.up', 'raven', { tally, ...place(tribute) });
  }

  // Dragon Shire
  const shrines = [...of(/^DragonShireShrineSun$/), ...of(/^DragonShireShrineMoon$/)].map((u) => u.owners);
  const knights = told('DragonKnightActivated');
  for (const r of knights) banner(r.loop, side(r.s.TeamID), 'dragon', 'dragon', [{ team: side(r.s.TeamID) }]);
  // The first dragon stands there from the start, but nothing records when its shrines wake,
  // so its line appears once a team takes one.
  const firstTaken = Math.min(...shrines.flat().filter((o) => o.team !== null).map((o) => o.loop));
  for (const dragon of of(/^VehicleDragon$/)) {
    const ridden = knights.find((r) => r.loop >= dragon.born && r.loop <= (dragon.died ?? loops));
    const from = dragon.born > gates ? dragon.born : firstTaken;
    span(from, ridden?.loop ?? dragon.died, 'dragon', 'dragon', { marks: shrines });
    if (ridden) span(ridden.loop, dragon.died, 'dragon', 'dragon', { team: side(ridden.s.TeamID) });
  }

  // Battlefield of Eternity
  const duels = told('Immortal Defeated');
  for (const wave of waves(of(/^BossDuelBossPreview/))) {
    const opens = wave[0].died ?? loops;
    span(wave[0].born, opens, 'immortal.soon', 'immortal', { until: opens });
    span(opens, next(duels, opens)?.loop, 'immortal.up', 'immortal');
  }
  for (const r of duels) {
    const team = side(r.s['Winning Team']);
    const left = r.s['Immortal Power Percent'];
    banner(r.loop, team, `immortal.${team}`, 'immortal', left >= 0 ? [{ value: `${Math.round(left)}%` }] : []);
  }
  for (const u of of(/^BossDuelLaner/)) champion(u, u.team, 'immortal', 'immortal');

  // Infernal Shrines
  const captures = told('Infernal Shrine Captured');
  const punishers = of(/^MercPunisherLaner$/);
  const guards = of(/^CursedShrineMinion$/);
  for (let guard = guards[0]; guard; ) {
    const taken = next(captures, guard.born);
    const shrine = nearest(of(/^DiabloShrine$/), guard);
    span(guard.born - seconds(30), guard.born, 'shrine.soon', 'shrine', { until: guard.born, ...place(shrine) });
    const slain = guards.filter((u) => u.born >= guard.born && u.died !== null && u.died <= (taken?.loop ?? loops));
    const tally = counting(slain.map((u) => ({ loop: u.died, team: u.slainBy })), GUARDIANS);
    span(guard.born, taken?.loop, 'shrine.up', 'shrine', { tally, ...place(shrine) });
    guard = taken && guards.find((u) => u.born > taken.loop + seconds(20));
  }
  for (const r of captures) {
    const team = side(r.s['Winning Team']);
    const [won, lost] = [r.s['Winning Score'], r.s['Losing Score']];
    const kind = next(told('Punisher Killed'), r.loop)?.s['Punisher Type'] ?? '';
    const key = Object.entries(PUNISHERS).find(([name]) => kind.startsWith(name))?.[1] ?? 'punisher';
    banner(r.loop, team, key, 'punisher', [{ team }, { score: team === 0 ? [won, lost] : [lost, won] }]);
    const risen = next(punishers.map((u) => ({ loop: u.born, u })), r.loop)?.u;
    if (risen && risen.born < r.loop + seconds(20)) champion(risen, team, key, 'punisher');
  }

  // Blackheart's Bay
  for (const wave of waves(of(/^DocksTreasureChest$/))) {
    const left = wave.map((u) => u.died ?? loops);
    span(wave[0].born, Math.max(...left), 'chest.up', 'chest', { left });
  }
  const guns = of(/^JungleBattleship$/).flatMap((u) => u.owners);
  for (const r of told('GhostShipCaptured')) {
    const team = side(r.s.TeamID);
    const [paid, other] = [r.s.TeamScore, r.s.OpponentScore];
    banner(r.loop, team, 'ship', 'ship', [{ team }, { score: team === 0 ? [paid, other] : [other, paid] }]);
    const quiet = guns.find((o) => o.loop > r.loop && o.team === null);
    if (quiet) span(r.loop, quiet.loop, 'ship', 'ship', { team });
  }

  // Volskaya Foundry
  const points = told('VolskayaCapturePointComplete');
  const foundry = !of(/^Payload_Neutral/).length; // Hanamura uses the same icons for its payload
  for (const u of foundry ? of(/^ControlPointMinimapPreviewIcon/) : []) {
    span(u.born, u.died, 'point.soon', 'protector', { until: u.died ?? u.born + seconds(120), ...place(u) });
  }
  for (const u of foundry ? of(/^ControlPointMinimapIcon/) : []) {
    const to = next(points, u.born)?.loop ?? u.died;
    const tally = filling([u.owners], u.born, to ?? loops, POINT_FILLS);
    span(u.born, to, 'point', 'protector', { marks: [u.owners], tally, unit: '%', ...place(u) });
  }
  for (const r of points) banner(r.loop, side(r.s.WinningTeam), 'protector', 'protector', [{ team: side(r.s.WinningTeam) }]);
  for (const u of of(/^VolskayaVehicle$/)) champion(u, u.team, 'protector', 'protector');

  // Warhead Junction
  for (const wave of waves(of(/^NukeTargetMinimapPreviewIconUnit$/))) {
    const opens = wave[0].died ?? wave[0].born + seconds(155);
    span(wave[0].born, wave[0].died, 'warhead.soon', 'warhead', { until: opens });
  }
  for (const wave of waves(of(/^Warhead(Single|Double|Triple)$/))) {
    const left = wave.map((u) => u.died ?? loops);
    const to = Math.max(...left);
    const picked = told('WarheadJunctionNukeCollected').filter((r) => r.loop >= wave[0].born && r.loop <= to);
    span(wave[0].born, to, 'warhead.up', 'warhead', { left, tally: counting(picked.map((r) => ({ loop: r.loop, team: side(r.s.OwningTeam) }))) });
  }
  const targets = of(/^NukeTargetMinimapIconUnit$/);
  for (const r of told('WarheadJunctionNukeFired')) {
    const team = side(r.s.OwningTeam);
    const target = targets.find((u) => u.team === team && Math.abs(u.born - r.loop) < seconds(4));
    banner(r.loop, team, 'nuke', 'warhead', [{ team }], place(target));
  }

  // Hanamura Temple
  for (const u of of(/^Payload_Neutral_Warning$/)) {
    span(u.born, u.died, 'payload.soon', 'payload', { until: u.died ?? u.born + seconds(30) });
  }
  for (const u of of(/^Payload_Neutral$/)) {
    span(u.born, u.died, 'payload', 'payload', { marks: [u.owners] });
    const team = u.owners.filter((o) => o.team !== null && o.loop <= u.died).at(-1)?.team;
    if (u.died !== null && team !== undefined) banner(u.died, team, 'payload', 'payload', [{ team }]);
  }

  // Braxis Holdout
  const beacons = of(/^ZergHiveControlBeacon$/).sort((a, b) => b.y - a.y).map((u) => u.owners);
  const holds = told('BraxisHoldoutMapEventComplete');
  if (beacons.length) {
    for (const [first] of waves(of(/^JungleCampIconUnit$/))) {
      span(first.born - seconds(30), first.born, 'beacon.soon', 'beacon', { until: first.born });
      const to = next(holds, first.born)?.loop;
      const tally = filling(beacons, first.born, to ?? loops, HIVE_FILLS);
      span(first.born, to, 'beacon', 'beacon', { marks: beacons, tally, unit: '%' });
    }
  }
  for (const r of holds) {
    const parts = [r.s.TeamOrderProgress, r.s.TeamChaosProgress].map((v) => Math.round(v <= 1.5 ? v * 100 : v));
    const team = parts[0] >= parts[1] ? 0 : 1;
    banner(r.loop, team, 'swarm', 'swarm', [{ team }, { score: parts, unit: '%' }]);
  }

  // Sky Temple
  const shots = told('SkyTempleShotsFired');
  const awake = told('SkyTempleActivated');
  const seized = told('SkyTempleCaptured');
  awake.forEach((r, i) => {
    const id = r.s.TempleID;
    const again = awake.slice(i + 1).find((o) => o.s.TempleID === id)?.loop ?? Infinity;
    const mine = (o) => o.s.TempleID === id && o.loop >= r.loop && o.loop < again;
    const owners = seized.filter(mine).map((o) => ({ loop: o.loop, team: side(o.s.TeamID) }));
    const fired = shots.filter(mine);
    const tally = counting(fired.map((o) => ({ loop: o.loop, team: side(o.s.TeamID) })));
    span(r.loop, fired.at(-1)?.loop ?? owners.at(-1)?.loop, temple(id), 'temple', { marks: [owners], tally });
  });
  for (const r of seized) banner(r.loop, side(r.s.TeamID), temple(r.s.TempleID), 'temple', [{ team: side(r.s.TeamID) }]);

  // Towers of Doom
  const taken = told('Altar Captured').map((r) => ({ loop: r.loop, team: side(r.s['Firing Team']), worth: r.s['Towns Owned'] + 1 }));
  const spots = of(/^ScoringAltar$/).sort((a, b) => b.y - a.y || a.x - b.x);
  const rounds = taken.length ? readAltars({ spots, taken, players, gates, loops, distance }) : [];
  const fallen = rounds.flatMap((r) => r.altars).filter((a) => a.loop !== null); // in the order of `taken`
  taken.forEach((take, i) => banner(take.loop, take.team, 'altar', 'altar', [{ team: take.team }], { nth: i, ...place(fallen[i]) }));
  for (const { from, to, altars, places } of rounds) {
    span(from - seconds(30), from, 'altar.soon', 'altar', { until: from });
    span(from, to, 'altar', 'altar', {
      marks: altars.map((a) => (a.loop === null ? [] : [{ loop: a.loop, team: a.team }])),
      places,
    });
  }

  // Haunted Mines. The golems lie in their lanes from the moment the next opening is announced.
  // Once a team has its skulls the mines empty, and the golems are called a little later.
  const golems = of(/^UnderworldSummonedBoss$/);
  const calls = waves(golems.filter(waiting)).map(([u]) => u);
  for (const [{ born }] of waves(of(/^UnderworldSummonedBossBody$/))) {
    const opens = born + seconds(30);
    span(born, Math.min(opens, loops), 'mines.soon', 'mine', { until: opens });
    const call = next(calls.map((u) => ({ loop: u.born })), opens);
    if (opens < loops) span(opens, call && call.loop - seconds(3), 'mines', 'mine');
  }
  // Nothing tells who took a skull, only how many each team had when its golem rose.
  const skulls = (loop) => {
    const score = [0, 0];
    const counted = told('HauntedMinesGolemsSpawned').filter((r) => Math.abs(r.loop - loop) < seconds(5) && side(r.s.TeamID) !== null);
    for (const { s } of counted) score[side(s.TeamID)] = s.SkullCount;
    return counted.length ? score : null;
  };

  // Gems count once they are turned in, which is told only when a team has enough of them.
  const gems = (loop, team) => {
    const paid = told('SoulEatersSpawned').findLast((r) => r.loop <= loop && r.loop > loop - seconds(30) && side(r.s.TeamID) === team);
    if (!paid) return null;
    const { TeamScore: own, OpponentScore: other } = paid.s;
    return team === 0 ? [own, other] : [other, own];
  };

  // Champions that rise for a team without any other record that every version keeps
  for (const [pattern, key, emblem, name] of [
    [/^GardenTerror$/, 'terror', 'terror'],
    [/^UnderworldSummonedBoss$/, 'golem', 'golem'],
    [/^(Alliance|Horde)Cavalry$/, 'cavalry', 'cavalry'],
    [/^SoulEater$/, 'webweavers', 'spider', 'webweaver'],
  ]) {
    for (const team of [0, 1]) {
      for (const wave of waves(of(pattern).filter((u) => u.team === team && !waiting(u)))) {
        const died = wave.map((u) => u.died ?? loops);
        const { born } = wave[0];
        const score = key === 'golem' ? skulls(born) : key === 'webweavers' ? gems(born, team) : null;
        banner(wave[0].born, team, `${key}.${team}`, emblem, score ? [key === 'golem' ? 'skulls' : 'webweavers.gems', { score }] : [], place(wave[0]));
        span(wave[0].born, Math.max(...died), name ?? `${key}.${team}`, emblem, { team });
      }
    }
  }
  // Before the golems of Haunted Mines rise, the game keeps their place with units off the map.
  for (const { born, died } of calls) {
    if (died === null) continue;
    const score = skulls(died);
    span(born, died, 'golem', 'golem', { until: died, ...(score && { tally: [{ loop: born, score }] }) });
  }
  for (const wave of waves(of(/^AVMinimapIcon$/).filter((u) => u.born > gates))) {
    span(wave[0].born, Math.max(...wave.map((u) => u.died ?? loops)), 'prison', 'cavalry', { marks: wave.map((u) => u.owners) });
  }

  spans.sort((a, b) => a.from - b.from);
  return { spans, events: events.filter((e) => e.team !== null) };
}

const temple = (id) => ([1, 2, 3].includes(id) ? `temple.${id}` : 'temple');

/** Whether a unit only stands in, in the very corner of the map, for something yet to come. */
export const waiting = (at) => !at.x && !at.y;

/** The score as each team gets one more, `{loop, team}` at a time, up to `most`. */
function counting(gains, most = Infinity) {
  const score = [0, 0];
  return gains.filter(({ team }) => team !== null).sort((a, b) => a.loop - b.loop).map(({ loop, team }) => {
    score[team] = Math.min(most, score[team] + 1);
    return { loop, score: [...score] };
  });
}

/**
 * How full each team's bar is, percent by percent: it rises while the team holds every one of
 * `places` (lists of owners), takes `full` loops, and stays where it is the rest of the time.
 */
function filling(places, from, to, full) {
  const tally = [];
  const held = [0, 0];
  const score = [0, 0];
  const turns = places.flat().map((o) => o.loop).filter((l) => l > from && l < to).sort((a, b) => a - b);
  [from, ...turns].forEach((start, i) => {
    const holders = places.map((owners) => owners.findLast((o) => o.loop <= start)?.team ?? null);
    const team = holders[0];
    if (team === null || holders.some((h) => h !== team)) return;
    const end = turns[i] ?? to;
    while (score[team] < 100) {
      const loop = start + Math.ceil(((score[team] + 1) * full) / 100 - held[team]);
      if (loop > end) break;
      score[team]++;
      tally.push({ loop, score: [...score] });
    }
    held[team] += end - start;
  });
  return tally;
}

/** Units that appear together, as lists in order of time. */
function waves(units, gap = seconds(5)) {
  const out = [];
  for (const u of units) {
    if (out.length && u.born - out.at(-1)[0].born <= gap) out.at(-1).push(u);
    else out.push([u]);
  }
  return out;
}

const nearest = (list, at) =>
  list.reduce((best, u) => (!best || Math.hypot(u.x - at.x, u.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y) ? u : best), null);
