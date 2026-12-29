// The ground, inferred from the match itself. A replay holds no map, but heroes, minions,
// towns and camps only ever stand on walkable ground, so where they went is the map.
import { BLUE, RED } from './constants.js';
import { FINE } from './walls.js';

const RIM = 3; // how much of the walls still shows around open ground, in map units
const BEYOND = 12; // how far open ground is taken to go on past where anyone went
const LIKELY = 0.4; // from here on there is ground, going by the match alone

/**
 * @returns {w, h, cells, worn, bounds} per map unit, row 0 at y = 0: `cells` is how likely
 *   there is ground, `worn` how well travelled it is, both 0 to 1
 */
export function inferTerrain(model) {
  const { w, h } = model.size;
  const mirror = findMirror(model);
  const sum = new Float32Array(w * h);
  const feet = new Float32Array(w * h);
  const both = (grid, x, y, radius, weight) => {
    disc(grid, w, h, x, y, radius, weight);
    if (mirror) disc(grid, w, h, mirror.x(x), mirror.y(y), radius, weight);
  };
  const stamp = (x, y, radius, weight) => {
    both(sum, x, y, radius, weight);
    if (weight > 1) both(feet, x, y, radius * 0.8, weight / 3);
  };

  for (const s of model.structures) {
    const radius = { core: 13, keep: 9, fort: 8, well: 5, tower: 4 }[s.kind] ?? 2.5;
    stamp(s.x, s.y, radius, 6);
  }
  for (const c of model.camps) stamp(c.x, c.y, 7, 6);
  for (const t of model.teams) if (t.hall) stamp(t.hall.x, t.hall.y, 9, 6);
  for (const u of model.units) if (u.kind === 'site') stamp(u.path[1], u.path[2], 6, 6);
  for (const lane of model.lanes) {
    for (let i = 1; i < lane.length; i++) along(lane[i - 1], lane[i], (x, y) => stamp(x, y, 4.5, 3));
  }
  for (const p of model.players) {
    for (const { fixes, track } of p.bodies) {
      for (let i = 0; i < fixes.length; i += 3) stamp(fixes[i + 1], fixes[i + 2], 3, 2);
      // Between recorded positions a track is a good guess, so it counts for less.
      for (let i = 2; i < track.length; i += 2) {
        const step = Math.hypot(track[i] - track[i - 2], track[i + 1] - track[i - 1]);
        if (step > 0.2 && step < 3) stamp(track[i], track[i + 1], 1.6, 0.22);
        if (step > 0.2 && step < 3) both(feet, track[i], track[i + 1], 1.3, 0.05);
      }
    }
  }
  const cells = blur(sum.map((v) => 1 - Math.exp(-v * 0.7)), w, h, 2);
  const worn = blur(feet.map((v) => 1 - Math.exp(-v * 0.8)), w, h, 2);
  return { w, h, cells, worn, bounds: boundsOf(cells, w, h) };
}

/**
 * The ground to paint: where the viewer's own game files gave the walls, those settle what the
 * match alone leaves open. Open ground counts as worn, the walls next to it
 * as wild, and what lies behind them as nothing at all.
 */
export function groundToPaint(model) {
  const inferred = inferTerrain(model);
  if (!model.walls) return inferred;
  const { w, h } = inferred;
  const open = reached(model.walls, inferred);
  const near = open.slice();
  for (let r = 0; r < RIM; r++) spread(near, w, h);
  const cells = blur(near, w, h, 1);
  return { w, h, cells, worn: blur(open, w, h, 1), bounds: boundsOf(cells, w, h) };
}

/**
 * How much of each map unit is open ground close to where the match took place, 0 to 1. The
 * walls of some battlegrounds have gaps, with bare land behind them out to the edge of the map.
 */
function reached({ w, h, solid }, { cells, w: width }) {
  const seen = new Uint8Array(w * h);
  let edge = [];
  for (let i = 0; i < seen.length; i++) {
    const at = Math.floor(Math.floor(i / w) / FINE) * width + Math.floor((i % w) / FINE);
    if (!solid[i] && cells[at] > LIKELY) edge.push(i);
  }
  for (const i of edge) seen[i] = 1;
  for (let step = 0; step < BEYOND * FINE; step++) {
    const next = [];
    for (const i of edge) {
      const u = i % w;
      for (const [on, j] of [[u > 0, i - 1], [u < w - 1, i + 1], [i >= w, i - w], [i < w * (h - 1), i + w]]) {
        if (!on || seen[j] || solid[j]) continue;
        seen[j] = 1;
        next.push(j);
      }
    }
    edge = next;
  }
  const open = new Float32Array(width * (h / FINE));
  seen.forEach((v, i) => {
    if (v) open[Math.floor(Math.floor(i / w) / FINE) * width + Math.floor((i % w) / FINE)] += 1 / FINE ** 2;
  });
  return open;
}

/** Lets everything in the grid grow by one square each way. */
function spread(grid, w, h) {
  const from = grid.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx >= 0 && ny >= 0 && nx < w && ny < h) grid[y * w + x] = Math.max(grid[y * w + x], from[ny * w + nx]);
      }
    }
  }
}

function boundsOf(cells, w, h) {
  const box = { x0: w, y0: h, x1: 0, y1: 0 };
  cells.forEach((v, i) => {
    if (v < LIKELY) return;
    const x = i % w;
    const y = (i - x) / w;
    box.x0 = Math.min(box.x0, x);
    box.x1 = Math.max(box.x1, x);
    box.y0 = Math.min(box.y0, y);
    box.y1 = Math.max(box.y1, y);
  });
  return box.x1 > box.x0 ? box : { x0: 0, y0: 0, x1: w, y1: h };
}

/** Maps are built symmetrical. Works out which way from the two sides' towns. */
export function findMirror({ structures, size }) {
  const spots = (team) => structures.filter((s) => s.team === team && s.born < 100 && s.kind !== 'wall' && s.kind !== 'gate');
  const blue = spots(BLUE);
  const red = spots(RED);
  if (blue.length < 3 || red.length < 3) return null;
  const mean = (list, key) => list.reduce((n, s) => n + s[key], 0) / list.length;
  const mid = { x: mean(blue, 'x') + mean(red, 'x'), y: mean(blue, 'y') + mean(red, 'y') };
  const options = [
    { x: (x) => mid.x - x, y: (y) => y },
    { x: (x) => mid.x - x, y: (y) => mid.y - y },
    { x: (x) => x, y: (y) => mid.y - y },
  ];
  let best = null;
  for (const o of options) {
    const errors = blue.map((s) =>
      Math.min(...red.filter((r) => r.kind === s.kind).map((r) => Math.hypot(r.x - o.x(s.x), r.y - o.y(s.y))))
    );
    const error = errors.sort((a, b) => a - b)[Math.floor(errors.length * 0.8)];
    if (error < Math.min(best?.error ?? Infinity, size.w * 0.025)) best = { ...o, error };
  }
  return best;
}

function along([x0, y0], [x1, y1], visit) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
  for (let i = 0; i <= n; i++) visit(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
}

function disc(grid, w, h, cx, cy, r, weight) {
  if (!(r > 0) || Number.isNaN(cx + cy)) return;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) grid[y * w + x] += weight;
    }
  }
}

function blur(src, w, h, passes) {
  let a = src;
  for (let p = 0; p < passes; p++) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const b = new Float32Array(a.length);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const at = (k) =>
            a[Math.min(h - 1, Math.max(0, y + dy * k)) * w + Math.min(w - 1, Math.max(0, x + dx * k))];
          b[y * w + x] = (at(-1) + 2 * at(0) + at(1)) / 4;
        }
      }
      a = b;
    }
  }
  return a;
}
