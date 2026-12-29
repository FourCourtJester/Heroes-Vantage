// What the match looks like at one instant. Everything here depends only on the model and
// the time asked for, so seeking backwards works exactly like playing forwards.
import { LOOPS_PER_SECOND } from './constants.js';

const JUMP = 6; // a bigger move than this between two samples was a teleport
export const FADE = 3 * LOOPS_PER_SECOND;

function countUpTo(list, loop) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].loop <= loop) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The last entry of a list sorted by `.loop` at or before `loop`. */
export function latest(list, loop) {
  const count = countUpTo(list, loop);
  return count ? list[count - 1] : null;
}

/** The entries of a list sorted by `.loop` from the last `span` loops. */
export function recent(list, loop, span) {
  const end = countUpTo(list, loop);
  let start = end;
  while (start && list[start - 1].loop > loop - span) start--;
  return list.slice(start, end);
}

/** The death a hero is currently lying dead from, or null. */
export const deathAt = (deaths, loop) => {
  const d = latest(deaths, loop);
  return d && d.until > loop ? d : null;
};

/** When all of a player's heroes lie dead at once, as deaths of the player: {loop, until}. */
export const allDown = ([first, ...others]) => others.reduce(
  (down, { deaths }) => down.flatMap((a) => deaths
    .map((b) => ({ loop: Math.max(a.loop, b.loop), until: Math.min(a.until, b.until) }))
    .filter((both) => both.loop < both.until)),
  first?.deaths ?? [],
);

/**
 * How many loops ahead an end starts to show. Fast playback stretches it so that it can
 * still be seen, but only so far, or half the match would be a warning.
 */
export const warning = (seconds, rate) => seconds * LOOPS_PER_SECOND * Math.max(1, Math.min(2, rate));

/** How near an end is: 0 until `lead` loops before it, rising to 1 as it comes. */
export const doom = (end, loop, lead) =>
  end === null || end <= loop ? 0 : Math.max(0, 1 - (end - loop) / lead);

/** When a hero next dies, or null. */
export const nextDeath = (deaths, loop) => deaths[countUpTo(deaths, loop)]?.loop ?? null;

export function trackAt(track, step, loop) {
  const count = track.length / 2;
  const at = Math.max(0, Math.min(count - 1, loop / step));
  const i = Math.floor(at);
  const j = Math.min(count - 1, i + 1);
  const [x0, y0, x1, y1] = [track[i * 2], track[i * 2 + 1], track[j * 2], track[j * 2 + 1]];
  if (Number.isNaN(x0)) return null;
  const f = Number.isNaN(x1) || Math.hypot(x1 - x0, y1 - y0) > JUMP ? 0 : at - i;
  return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f };
}

/** Whether `loop` falls in one of the spans [[from, to], ...], sorted by time. */
export function ridingAt(rides, loop) {
  let lo = 0;
  let hi = rides.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rides[mid][0] <= loop) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && loop < rides[lo - 1][1];
}

export function pathAt(path, loop) {
  let lo = 0;
  let hi = path.length / 3;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (path[mid * 3] <= loop) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1) * 3;
  if (i + 3 >= path.length) return { x: path[i + 1], y: path[i + 2] };
  const span = path[i + 3] - path[i];
  const f = span > 0 ? Math.max(0, Math.min(1, (loop - path[i]) / span)) : 0;
  return {
    x: path[i + 1] + (path[i + 4] - path[i + 1]) * f,
    y: path[i + 2] + (path[i + 5] - path[i + 2]) * f,
  };
}

/** Where a hero body is, or where it lies until it returns, or null before it first appears. */
export const whereIs = (body, step, loop) => deathAt(body.deaths, loop) ?? trackAt(body.track, step, loop);

/** Every hero body on the map: alive ones, and the dead for as long as they fade. */
export function heroesAt(model, loop) {
  const out = [];
  for (const player of model.players) {
    for (const body of player.bodies) {
      const death = deathAt(body.deaths, loop);
      const gone = death ? (loop - death.loop) / FADE : 0;
      if (gone >= 1) continue;
      const at = death ?? trackAt(body.track, model.step, loop);
      if (at) out.push({ player, body, x: at.x, y: at.y, gone, riding: !death && ridingAt(body.rides, loop) });
    }
  }
  return out;
}

export const teamAt = (thing, loop) => {
  const change = latest(thing.owners, loop);
  return change ? change.team : thing.team;
};

export const levelAt = (team, loop) => latest(team.levels, loop)?.level ?? 1;

// The levels at which a team picks talents.
const TALENTS = [1, 4, 7, 10, 13, 16, 20];

/** The team with talents the other has yet to reach, or null. */
export function talentLead(model, loop) {
  const [blue, red] = model.teams.map((team) => {
    const level = levelAt(team, loop);
    return TALENTS.filter((l) => l <= level).length;
  });
  return blue === red ? null : +(red > blue);
}

/** A team's kills, as the game counts them: an easily killed hero is not worth a whole one. */
export function killsAt(model, team, loop) {
  const at = Math.min(loop, model.over);
  let n = 0;
  for (const { team: side, deaths, worth } of model.players) {
    if (side !== team) for (const d of deaths) if (d.loop <= at && !d.alone) n += worth;
  }
  return Math.floor(n);
}

/**
 * Every player's row of the scoreboard: {kills, takedowns, deaths, globes, totals}. When the
 * match ends the game's own count takes over, along with the totals it gives only then.
 */
export function scoreAt(model, loop) {
  const at = Math.min(loop, model.over);
  const rows = model.players.map((p) => ({
    kills: 0,
    takedowns: 0,
    deaths: countUpTo(p.deaths, at) * p.worth,
    globes: p.globes && countUpTo(p.globes, at),
    totals: null,
  }));
  for (const { deaths, worth } of model.players) {
    for (const { loop: when, killer, killers } of deaths) {
      if (when > at) break;
      if (rows[killer]) rows[killer].kills += worth;
      for (const k of killers) rows[k].takedowns += worth;
    }
  }
  return rows.map((row, i) => {
    const totals = loop >= model.over ? model.players[i].totals : null;
    const count = (key) => totals?.[key] ?? Math.floor(row[key]);
    return { ...row, kills: count('kills'), takedowns: count('takedowns'), deaths: count('deaths'), totals };
  });
}

/**
 * A team's experience by source, in the order of SOURCES, or null when it was not recorded.
 * It is counted once a minute; between two counts it is taken to grow evenly.
 */
export function xpAt({ xp }, loop) {
  if (!xp.length) return null;
  const next = countUpTo(xp, loop);
  const after = xp[next] ?? xp.at(-1);
  const before = xp[next - 1] ?? { loop: 0, by: after.by.map(() => 0) };
  const f = after.loop > before.loop ? (loop - before.loop) / (after.loop - before.loop) : 0;
  return before.by.map((v, i) => Math.round(v + (after.by[i] - v) * Math.max(0, Math.min(1, f))));
}

export const campUp = (camp, loop) => camp.up.some(([from, to]) => from <= loop && loop < to);

export function clockText(loops) {
  const s = Math.floor(Math.abs(loops) / LOOPS_PER_SECOND);
  return `${loops <= -LOOPS_PER_SECOND ? '-' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
