// The lines the viewer announces: kills, buildings, camps, objectives and levels.
import { BLUE, LOOPS_PER_SECOND, RED } from './constants.js';

const NAMES = { fort: 'Fort', keep: 'Keep', core: 'Core' };
const LANES = { 1: [''], 2: ['Top lane', 'Bottom lane'], 3: ['Top lane', 'Middle lane', 'Bottom lane'] };

/**
 * Each event is {loop, type, team, title, detail, x?, y?}. `team` is the side it favours.
 * Types: kill, objective, building, core, camp, level, wipe.
 */
export function announce(model, lines) {
  const events = [
    ...lines.map(({ camp, boss, ...line }) => ({
      type: camp && !boss ? 'camp' : 'objective',
      ...line,
    })),
    ...kills(model),
    ...buildings(model),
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
        title: `${p.hero} slain`, detail: '', x: d.x, y: d.y,
      };
    }
  }
}

function* buildings({ structures, loops }) {
  for (const s of structures) {
    if (!(s.kind in NAMES)) continue;
    const peers = structures.filter((o) => o.kind === s.kind && o.team === s.team && o.born === s.born);
    const rows = peers.map((o) => o.y).sort((a, b) => b - a);
    const lane = LANES[rows.length]?.[rows.indexOf(s.y)] ?? '';
    for (const o of s.owners) {
      if (o.team !== null) {
        yield { loop: o.loop, type: 'building', team: o.team, title: `${NAMES[s.kind]} captured`, detail: lane, x: s.x, y: s.y };
      }
    }
    if (s.died === null || s.died > loops) continue;
    const team = 1 - (s.owners.filter((o) => o.loop <= s.died).at(-1)?.team ?? s.team);
    yield {
      loop: s.died, type: s.kind === 'core' ? 'core' : 'building', team,
      title: `${team === BLUE ? 'Red' : 'Blue'} ${NAMES[s.kind].toLowerCase()} destroyed`,
      detail: s.kind === 'core' ? `${team === BLUE ? 'Blue' : 'Red'} team wins` : lane, x: s.x, y: s.y,
    };
  }
}

function* levels({ teams }) {
  for (const team of [BLUE, RED]) {
    for (const { loop, level } of teams[team].levels) {
      if (level !== 10 && level !== 20) continue;
      yield {
        loop, type: 'level', team, title: `${team === BLUE ? 'Blue' : 'Red'} team reaches level ${level}`,
        detail: level === 10 ? 'Heroic abilities' : 'Storm talents',
      };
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
        yield { loop: d.loop, type: 'wipe', team: 1 - team, title: `${team === BLUE ? 'Blue' : 'Red'} team wiped out`, detail: '' };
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
    const key = `${e.title}|${e.team}|${e.detail}`;
    const repeat = e.loop - (seen.get(key) ?? -Infinity) < 3 * LOOPS_PER_SECOND;
    seen.set(key, e.loop);
    return !repeat;
  });
}
