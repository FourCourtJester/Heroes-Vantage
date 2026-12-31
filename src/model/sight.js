// What each team could see. Replays do not record it, so it is worked out from how far the
// game lets things see, and from the walls and bushes when the viewer has the game's own
// (src/pack.js); the ground worked out from a replay is too coarse for them. Abilities that
// reveal are left out, as the replay does not name them, but see src/model/stealth.js.
import { FINE } from './walls.js';
import { latest, lyingAt, pathAt, teamAt, trackAt } from './moment.js';

// How far things see, in map units, from the game's own data (build 98858).
const HERO = 12;
const ALTAR = 4.5; // round one that is awake, for both teams
const REACH = [
  [/^HeroErik$/, 13],
  [/CannonTowerL[23]$/, 10],
  [/TownHall/, 12],
  [/^Town.*Wall/, 5],
  [/Core$|^VanndarStormpike$|^DrekThar$/, 11],
  [/Catapult/, 13],
  [/^(VehicleDragon|VolskayaVehicle)$/, 12],
  [/^BossDuel/, 10],
  [/^MercPunisher/, 20],
  [/^MercGoblinSapper/, 9],
  [/^WatchTower/, 21],
  [/^RexxarMisha$/, 7],
  [/^ZergZergling/, 6],
  [/^ZergBaneling/, 2],
  [/^ZergGuardian/, 11],
  [/^Zerg/, 9],
];
const REST = 8; // minions, mercenaries, bosses, lone towers, gates and wells
export const RIM = 1.1; // sight fades out between its reach and this many times its reach
export const RAYS = 180; // the directions in which walls are looked for
const WAYS = Array.from({ length: RAYS }, (_, i) => [Math.cos((i / RAYS) * 2 * Math.PI), Math.sin((i / RAYS) * 2 * Math.PI)]);
const FACE = 1.5; // how much of a wall itself is lit, in map units
const EASE = 8; // loops over which sight opens on arrival and closes on death

export const reachOf = (type) => REACH.find(([pattern]) => pattern.test(type))?.[1] ?? REST;

/** Whether the game shows an enemy unit of this kind even where nobody sees it. */
export const plainInFog = (kind, type) => !['minion', 'catapult'].includes(kind) && !type.startsWith('Zerg');

const opening = (born, loop) => Math.min(1, (loop - born) / EASE);
const closing = (died, loop) => (died === null || died > loop ? 1 : Math.max(0, 1 - (loop - died) / EASE));

/** Everything through which a team sees at `loop`: [{x, y, reach, open}], `open` from 0 to 1. */
export function eyesAt(model, team, loop) {
  const eyes = [];
  const add = (at, reach, open) => open > 0 && eyes.push({ x: at.x, y: at.y, reach, open });
  for (const player of model.players) {
    if (player.team !== team) continue;
    for (const { label, deaths, track } of player.bodies) {
      const reach = label === 'erik' ? reachOf('HeroErik') : HERO;
      const dead = lyingAt(deaths, loop);
      const at = dead ?? trackAt(track, model.step, loop);
      if (!at) continue;
      const last = latest(deaths, loop);
      add(at, reach, dead ? closing(dead.loop, loop) : last && !last.ghost ? opening(last.until, loop) : 1);
    }
  }
  for (const s of model.structures) {
    if (s.born <= loop && teamAt(s, loop) === team) add(s, s.reach, closing(s.died, loop));
  }
  for (const u of model.units) {
    if (u.born > loop) break;
    if (!u.reach || (u.died !== null && u.died + EASE <= loop) || teamAt(u, loop) !== team) continue;
    add(pathAt(u.path, loop), u.reach, Math.min(opening(u.born, loop), closing(u.died, loop)));
  }
  for (const p of model.awake ?? []) {
    if (p.from <= loop) add(p, ALTAR, Math.min(opening(p.from, loop), closing(p.to, loop)));
  }
  return eyes;
}

/**
 * How far an eye sees each way before something blocks it: RAYS shares of its reach, counted
 * from the x axis towards higher y. Null when nothing blocks it.
 */
export function outline(eye, walls) {
  if (!walls) return null;
  if (eye.outline === undefined) eye.outline = look(eye, walls);
  return eye.outline;
}

function look({ x, y, reach }, { w, h, opaque, bushes }) {
  const [u, v, far] = [x * FINE, y * FINE, reach * RIM * FINE];
  const shares = new Float32Array(RAYS).fill(RIM);
  let blocked = false;
  for (let i = 0; i < RAYS; i++) {
    const [dx, dy] = WAYS[i];
    let out = false; // a building can stand on ground that blocks sight, and still sees
    let within = true; // a bush hides nothing from those inside it, and all else is seen from it
    for (let d = 0; d < far; d += 0.8) {
      const [cx, cy] = [Math.floor(u + dx * d), Math.floor(v + dy * d)];
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) break;
      const dark = opaque[cy * w + cx] === 1;
      const bush = bushes[cy * w + cx] === 1;
      if (!dark) out = true;
      if (!bush) within = false;
      if ((dark && out) || (bush && !within)) {
        shares[i] = Math.min(RIM, (d / FINE + (dark ? FACE : 0)) / reach);
        blocked = true;
        break;
      }
    }
  }
  return blocked ? shares : null;
}

/** How clearly a spot is seen, from 0 to 1. */
export function clarity(eyes, x, y, walls = null) {
  let best = 0;
  for (const e of eyes) {
    const d = Math.hypot(e.x - x, e.y - y) / e.reach;
    if (d >= RIM) continue;
    const seen = e.open * Math.min(1, (RIM - d) / (RIM - 1));
    if (seen <= best) continue;
    const shares = outline(e, walls);
    const way = Math.round((Math.atan2(y - e.y, x - e.x) / (2 * Math.PI)) * RAYS);
    if (shares && shares[(way + RAYS) % RAYS] < d) continue;
    best = seen;
    if (best === 1) break;
  }
  return best;
}
