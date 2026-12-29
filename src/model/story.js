// The moments the viewer announces: kills, buildings, camps, objectives and levels.
import { BLUE, LOOPS_PER_SECOND, RED } from './constants.js';

const LOST = { fort: 'fort.lost', keep: 'keep.lost', core: 'core.lost' };
const LANES = { 2: ['lane.top', 'lane.bottom'], 3: ['lane.top', 'lane.middle', 'lane.bottom'] };
const CAMPS = [
  [/boss/i, 'camp.boss'], [/siege/i, 'camp.siege'], [/bruiser/i, 'camp.bruiser'],
  [/doubloon/i, 'camp.doubloon'], [/sapper/i, 'camp.sapper'],
];

/** The key of what the game calls a kind of camp, or undefined for one without a name. */
export const campName = (type) => CAMPS.find(([pattern]) => pattern.test(type || ''))?.[1];

/**
 * Each event is {loop, type, team, key, emblem, sub, x?, y?}. `team` is the side it favours,
 * `key` the words of its headline and `sub` what stands under it; see text.js for both.
 * Types: kill, objective, building, core, camp, boss, level, wipe.
 */
export function announce(model, objectives, records) {
  const events = [
    ...objectives.map((e) => ({ type: 'objective', ...e })),
    ...kills(model),
    ...buildings(model),
    ...camps(records),
    ...levels(model),
    ...wipes(model),
  ];
  events.sort((a, b) => a.loop - b.loop);
  const end = events.find((e) => e.type === 'core')?.loop ?? Infinity;
  return dedupe(events.filter((e) => e.loop <= end));
}

function* kills({ players }) {
  for (const p of players) {
    for (const d of p.deaths) {
      const assists = d.killers.filter((k) => k !== d.killer).length;
      yield {
        loop: d.loop, type: 'kill', team: 1 - p.team, victim: p.index, killer: d.killer, assists,
        key: 'defeated', sub: [], x: d.x, y: d.y,
      };
    }
  }
}

function* buildings({ structures, loops }) {
  for (const s of structures) {
    if (!(s.kind in LOST)) continue;
    const peers = structures.filter((o) => o.kind === s.kind && o.team === s.team && o.born === s.born);
    const rows = peers.map((o) => o.y).sort((a, b) => b - a);
    const lane = LANES[rows.length]?.[rows.indexOf(s.y)];
    const where = lane ? [lane] : [];
    const at = { x: s.x, y: s.y, emblem: s.kind };
    for (const o of s.owners) {
      if (o.team !== null) {
        yield { loop: o.loop, type: 'building', team: o.team, key: 'fort.taken', sub: [{ team: o.team }, ...where], ...at };
      }
    }
    if (s.died === null || s.died > loops) continue;
    const loser = s.owners.filter((o) => o.loop <= s.died).at(-1)?.team ?? s.team;
    yield s.kind === 'core'
      ? { loop: s.died, type: 'core', team: 1 - loser, key: `wins.${1 - loser}`, sub: ['core.lost'], ...at }
      : { loop: s.died, type: 'building', team: 1 - loser, key: LOST[s.kind], sub: [{ team: loser }, ...where], ...at };
  }
}

function* camps(records) {
  for (const { loop, name, s, camp } of records) {
    const team = s.TeamID === 1 ? BLUE : s.TeamID === 2 ? RED : null;
    if (name !== 'JungleCampCapture' || team === null) continue;
    const kind = campName(s.CampType);
    const boss = kind === 'camp.boss';
    yield {
      loop, type: boss ? 'boss' : 'camp', team, key: kind ?? 'camp.taken', emblem: boss ? 'boss' : 'camp',
      sub: kind ? ['camp.taken'] : [], x: camp?.x, y: camp?.y,
    };
  }
}

function* levels({ teams }) {
  for (const team of [BLUE, RED]) {
    for (const { loop, level } of teams[team].levels) {
      if (level !== 10 && level !== 20) continue;
      yield { loop, type: 'level', team, key: 'level', value: level, emblem: 'level', sub: level === 10 ? ['heroic'] : [{ team }] };
    }
  }
}

function* wipes({ players }) {
  for (const team of [BLUE, RED]) {
    const side = players.filter((p) => p.team === team);
    if (side.length < 3) continue;
    const deaths = side.flatMap((p) => p.deaths).sort((a, b) => a.loop - b.loop);
    let last = -Infinity;
    for (const d of deaths) {
      const down = side.every((p) => p.deaths.some((o) => o.loop <= d.loop && o.until > d.loop));
      if (down && d.loop > last) {
        yield { loop: d.loop, type: 'wipe', team: 1 - team, key: 'wipe', emblem: 'wipe', sub: [{ team }] };
        last = d.loop + 20 * LOOPS_PER_SECOND;
      }
    }
  }
}

/** Some objectives log one event per participant. Announce each only once. */
function dedupe(events) {
  const seen = new Map();
  return events.filter((e) => {
    if (e.type === 'kill') return true;
    const key = JSON.stringify([e.key, e.value, e.team, e.sub, e.type === 'camp' ? e.x : 0, e.nth]);
    const repeat = e.loop - (seen.get(key) ?? -Infinity) < 3 * LOOPS_PER_SECOND;
    seen.set(key, e.loop);
    return !repeat;
  });
}
