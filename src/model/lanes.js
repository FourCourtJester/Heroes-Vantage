// Lanes are learned from the replay itself: every minion the replay records walked one.
import { BLUE, RED } from './constants.js';
import { clamp } from './maths.js';

const SPEED = 4 / 16; // minion march, units per loop
const NEAR = 9; // how far from a lane still counts as on it

function clusterSpawns(minions, team, firstLoop) {
  const spots = [];
  for (const m of minions) {
    if (m.team !== team || m.born > firstLoop + 160) continue;
    const spot = spots.find((s) => Math.hypot(s.x - m.points[1], s.y - m.points[2]) < 6);
    if (spot) spot.n++;
    else spots.push({ x: m.points[1], y: m.points[2], n: 1 });
  }
  return spots.filter((s) => s.n >= 3).sort((a, b) => b.y - a.y);
}

/** @returns polylines from the blue side to the red side, top lane first */
export function learnLanes(minions) {
  if (!minions.length) return [];
  const first = Math.min(...minions.map((m) => m.born));
  const blue = clusterSpawns(minions, BLUE, first);
  const red = clusterSpawns(minions, RED, first);
  if (!blue.length || blue.length !== red.length) return [];

  return blue.map((start, i) => {
    const end = red[i];
    const seen = [];
    for (const m of minions) {
      const home = m.team === BLUE ? start : end;
      if (Math.hypot(m.points[1] - home.x, m.points[2] - home.y) > 6) continue;
      for (let k = 3; k < m.points.length; k += 3) seen.push([m.points[k + 1], m.points[k + 2]]);
    }
    return toLane(fitCurve(seen, [start.x, start.y], [end.x, end.y]));
  });
}

/** Principal curve through a cloud of points with both ends fixed. */
function fitCurve(cloud, start, end) {
  const bins = 28;
  const axis = Math.abs(end[0] - start[0]) >= Math.abs(end[1] - start[1]) ? 0 : 1;
  const span = end[axis] - start[axis] || 1;
  let nodes = binNodes(cloud, bins, (p) => (p[axis] - start[axis]) / span);
  let line = [start, ...nodes, end];
  for (let pass = 0; pass < 4; pass++) {
    const lane = toLane(smooth(line));
    nodes = binNodes(cloud, bins, (p) => project(lane, p[0], p[1]).at / lane.length);
    line = [start, ...nodes, end];
  }
  return smooth(line);
}

function binNodes(cloud, bins, param) {
  const buckets = Array.from({ length: bins }, () => [[], []]);
  for (const p of cloud) {
    const b = Math.floor(param(p) * bins);
    if (b < 0 || b >= bins) continue;
    buckets[b][0].push(p[0]);
    buckets[b][1].push(p[1]);
  }
  return buckets.filter(([xs]) => xs.length >= 3).map(([xs, ys]) => [median(xs), median(ys)]);
}

const median = (values) => values.sort((a, b) => a - b)[values.length >> 1];

function smooth(line) {
  return line.map((p, i) => {
    if (i === 0 || i === line.length - 1) return p;
    const [a, c] = [line[i - 1], line[i + 1]];
    return [(a[0] + 2 * p[0] + c[0]) / 4, (a[1] + 2 * p[1] + c[1]) / 4];
  });
}

function toLane(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { points, cum, length: cum[cum.length - 1] };
}

export function project(lane, x, y) {
  let best = { off: Infinity, at: 0 };
  for (let i = 1; i < lane.points.length; i++) {
    const [ax, ay] = lane.points[i - 1];
    const dx = lane.points[i][0] - ax;
    const dy = lane.points[i][1] - ay;
    const len = dx * dx + dy * dy;
    const t = len ? clamp(((x - ax) * dx + (y - ay) * dy) / len) : 0;
    const off = Math.hypot(x - ax - dx * t, y - ay - dy * t);
    if (off < best.off) best = { off, at: lane.cum[i - 1] + Math.sqrt(len) * t };
  }
  return best;
}

/**
 * Inserts lane corners between a unit's recorded positions, so it follows the road at
 * marching speed and then stands its ground until the next record.
 * @param points flat [loop, x, y, ...]
 */
export function followLanes(points, lanes) {
  const out = points.slice(0, 3);
  for (let k = 3; k < points.length; k += 3) {
    const [l0, x0, y0, l1, x1, y1] = points.slice(k - 3, k + 3);
    const route = laneRoute(lanes, x0, y0, x1, y1);
    let length = 0;
    let [px, py] = [x0, y0];
    const steps = [...route, [x1, y1]].map(([x, y]) => {
      length += Math.hypot(x - px, y - py);
      [px, py] = [x, y];
      return [length, x, y];
    });
    const time = Math.min(l1 - l0, length / SPEED);
    for (const [at, x, y] of steps) out.push(l0 + (length ? (at / length) * time : 0), x, y);
    if (l0 + time < l1) out.push(l1, x1, y1);
  }
  return Float32Array.from(out);
}

function laneRoute(lanes, x0, y0, x1, y1) {
  let best = null;
  for (const lane of lanes) {
    const a = project(lane, x0, y0);
    const b = project(lane, x1, y1);
    const off = a.off + b.off;
    if (a.off < NEAR && b.off < NEAR && (!best || off < best.off)) best = { lane, a, b, off };
  }
  if (!best) return [];
  const { lane, a, b } = best;
  const [lo, hi] = a.at < b.at ? [a.at, b.at] : [b.at, a.at];
  const corners = lane.points.filter((_, i) => lane.cum[i] > lo + 1 && lane.cum[i] < hi - 1);
  return a.at < b.at ? corners : corners.reverse();
}
