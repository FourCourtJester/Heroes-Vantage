// The Dragon Knight and the Volskaya protector: units that stand still until a hero climbs in.
import { LOOPS_PER_SECOND, STEP } from './constants.js';
import { dist } from './maths.js';

const STRIDE = 5; // how far a hero on foot gets in a second, with a little to spare
const BESIDE = 6; // close enough to have climbed in or out
const SURE = 6; // how much closer the likeliest of several must be
const VEHICLE = /^(Vehicle(Dragon|PlantHorror)|VolskayaVehicle(Gunner)?)$/;

export const isVehicle = (type) => VEHICLE.test(type);

/** Who sat in a vehicle and when: [{unit, player, from, to}]. */
export function findStints(units, loops) {
  return units.filter((u) => isVehicle(u.type)).flatMap((unit) =>
    unit.owners.flatMap(({ loop, player }, i) => {
      const to = Math.min(unit.owners[i + 1]?.loop ?? Infinity, unit.died ?? loops);
      return player && to > loop ? [{ unit, player, from: loop, to }] : [];
    })
  );
}

/** Where the rider was while in the vehicle, which is wherever the vehicle was. */
export function anchorsAboard({ unit, from, to }) {
  const { points, sightings = [] } = unit;
  const anchors = [];
  let start = null; // it has not moved since it was last recorded
  for (let i = 0; i < points.length; i += 3) {
    const [loop, x, y] = points.slice(i, i + 3);
    if (loop <= from) start = { loop: from, x, y, struck: true }; // no one brings a mount along
    else if (loop <= to) anchors.push({ loop, x, y });
  }
  for (const { loop, x, y } of sightings) if (loop > from && loop < to) anchors.push({ loop, x, y });
  return start ? [start, ...anchors] : anchors;
}

/**
 * Which of a player's heroes sat in the vehicle, as the record names only the player.
 * @param bodies [{anchors, deaths}] the known places [{loop, x, y}] and deaths of each
 * @returns the index of the only one who can have, or by far the likeliest; else -1
 */
export function whoClimbed(bodies, stint) {
  const route = anchorsAboard(stint);
  if (!route.length) return -1;
  const { from, to } = stint;
  const away = (seen, spot) => (seen ? dist(seen, spot) : 0);
  const could = bodies.flatMap(({ anchors, deaths }, index) => {
    if (deaths.some((d) => d.loop < to && d.until > from)) return [];
    const before = anchors.findLast((a) => a.loop <= from);
    const after = anchors.find((a) => a.loop >= to);
    const [near, far] = [away(before, route[0]), away(after, route.at(-1))];
    const within = (gap, wait) => gap <= BESIDE + (STRIDE * wait) / LOOPS_PER_SECOND;
    if (!before || !within(near, from - before.loop) || !within(far, (after?.loop ?? to) - to)) return [];
    // Anyone seen somewhere else meanwhile was not in it.
    const elsewhere = anchors.some((a) => {
      if (a.loop <= from || a.loop >= to) return false;
      const last = route.findLast((r) => r.loop <= a.loop) ?? route[0];
      const next = route.find((r) => r.loop >= a.loop) ?? last;
      return Math.min(away(a, last), away(a, next)) > 2 * BESIDE;
    });
    return elsewhere ? [] : [{ index, gap: near + far }];
  }).sort((a, b) => a.gap - b.gap);
  return could.length === 1 || could[1]?.gap - could[0]?.gap >= SURE ? could[0].index : -1;
}

/** A gunner goes where the driver does. Changes the gunners' tracks, once both have one. */
export function seatGunners(stints) {
  for (const gunner of stints) {
    if (!gunner.track || !gunner.unit.type.endsWith('Gunner')) continue;
    for (const driver of stints) {
      if (!driver.track || driver.unit.type !== 'VolskayaVehicle') continue;
      const from = Math.ceil(Math.max(gunner.from, driver.from) / STEP);
      const to = Math.floor(Math.min(gunner.to, driver.to) / STEP);
      if (from <= to) gunner.track.set(driver.track.subarray(from * 2, (to + 1) * 2), from * 2);
    }
  }
}

/**
 * The vehicle's path: still until someone climbs in, then wherever its rider goes.
 * @param rides [{from, to, track}] with the rider's own track
 */
export function vehiclePath(points, rides) {
  const path = [];
  let k = 0;
  const upTo = (end) => {
    for (; k < points.length && points[k] <= end; k += 3) path.push(...points.slice(k, k + 3));
  };
  for (const { from, to, track } of rides) {
    upTo(from);
    if (path.length) path.push(from, ...path.slice(-2));
    for (let i = Math.ceil(from / STEP); i * STEP <= to && i * 2 < track.length; i++) {
      if (!Number.isNaN(track[i * 2])) path.push(i * STEP, track[i * 2], track[i * 2 + 1]);
    }
    while (k < points.length && points[k] <= to) k += 3;
  }
  upTo(Infinity);
  return Float32Array.from(path);
}

/** Cuts the stretches [from, to] out of the spans [[from, to], ...]. */
export function without(spans, cuts) {
  return cuts.reduce((left, cut) => left.flatMap(([a, b]) =>
    b <= cut.from || a >= cut.to ? [[a, b]] : [[a, cut.from], [cut.to, b]].filter(([x, y]) => y > x)
  ), spans);
}
