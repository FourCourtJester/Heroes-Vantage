// What each team could see. Replays do not record it, so it is worked out from how far the
// game lets things see. Walls, bushes, stealth and abilities that reveal are left out: the
// replay says nothing about them, and the ground worked out from it is too coarse for walls.
import { deathAt, latest, pathAt, teamAt, trackAt } from './moment.js';

// How far things see, in map units, from the game's own data (build 98858).
const HERO = 12;
const REACH = [
  [/^HeroErik$/, 13],
  [/CannonTowerL[23]$/, 10],
  [/TownHall/, 12],
  [/^Town.*Wall/, 5],
  [/Core$/, 11],
  [/Catapult/, 13],
  [/^(VehicleDragon|VolskayaVehicle)$/, 12],
  [/^BossDuel/, 10],
  [/^MercPunisher/, 20],
  [/^MercGoblinSapper/, 9],
  [/^WatchTower/, 21],
  [/^ZergZergling/, 6],
  [/^ZergBaneling/, 2],
  [/^ZergGuardian/, 11],
  [/^Zerg/, 9],
];
const REST = 8; // minions, mercenaries, bosses, lone towers, gates and wells
export const RIM = 1.1; // sight fades out between its reach and this many times its reach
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
      const dead = deathAt(deaths, loop);
      const at = dead ?? trackAt(track, model.step, loop);
      if (!at) continue;
      const last = latest(deaths, loop);
      add(at, reach, dead ? closing(dead.loop, loop) : last ? opening(last.until, loop) : 1);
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
  return eyes;
}

/** How clearly a spot is seen, from 0 to 1. */
export function clarity(eyes, x, y) {
  let best = 0;
  for (const e of eyes) {
    const d = Math.hypot(e.x - x, e.y - y) / e.reach;
    if (d < RIM) best = Math.max(best, e.open * Math.min(1, (RIM - d) / (RIM - 1)));
    if (best === 1) break;
  }
  return best;
}
