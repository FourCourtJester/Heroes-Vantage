// Finds a way across the ground, so that a hero told to go behind a wall walks round it.
import { FINE } from './walls.js';

const CELL = 2; // map units per grid square
const OPEN = 0.35; // ground at least this likely is free to cross
const DOUBT = 3; // how much dearer it gets to cross where nothing was ever seen

const WALL = 25; // and to cross a wall: only a jump does, or a hero told to go inside one

/**
 * @param terrain from inferTerrain
 * @param walls   from readWalls, when the viewer has the game's own
 * @returns route(x0, y0, x1, y1): the corners to pass on the way as [x, y, x, y, ...],
 *   or null when the straight line is clear
 */
export function makeRouter(terrain, walls = null) {
  const cell = walls ? 1 : CELL;
  const w = Math.ceil(terrain.w / cell);
  const h = Math.ceil(terrain.h / cell);
  const cost = walls ? tollOfWalls(walls, w, h) : coarsen(terrain, w, h);
  const best = new Float32Array(w * h);
  const from = new Int32Array(w * h);
  const seen = new Int32Array(w * h); // the search that last touched a square
  const done = new Int32Array(w * h);
  const known = new Map();
  let search = 0;

  const cellOf = (x, y) => Math.floor(y / cell) * w + Math.floor(x / cell);
  const inside = (x, y) => x >= 0 && y >= 0 && x < terrain.w && y < terrain.h;
  /** What a straight walk costs; its plain length when all of it is open ground. */
  const toll = (x0, y0, x1, y1) => {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d));
    let sum = 0;
    for (let i = 0; i <= n; i++) sum += cost[cellOf(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)];
    return (sum / (n + 1)) * d;
  };
  const clear = (x0, y0, x1, y1) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) {
      if (cost[cellOf(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)] > 1) return false;
    }
    return true;
  };

  /** A*: the squares from `start` to `goal`, both included. */
  const squares = (start, goal) => {
    search++;
    const gx = goal % w;
    const gy = Math.floor(goal / w);
    const left = (i) => {
      const dx = Math.abs((i % w) - gx);
      const dy = Math.abs(Math.floor(i / w) - gy);
      return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
    };
    const queue = new Queue();
    best[start] = 0;
    from[start] = -1;
    seen[start] = search;
    queue.push(left(start), start);
    while (queue.size) {
      const i = queue.pop();
      if (i === goal) break;
      if (done[i] === search) continue;
      done[i] = search;
      const x = i % w;
      const y = (i - x) / w;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
          const j = ny * w + nx;
          if (j === i) continue;
          const g = best[i] + ((nx !== x && ny !== y ? Math.SQRT2 : 1) * (cost[i] + cost[j])) / 2;
          if (seen[j] === search && g >= best[j] - 1e-4) continue;
          seen[j] = search;
          best[j] = g;
          from[j] = i;
          queue.push(g + left(j), j);
        }
      }
    }
    const out = [];
    for (let i = goal; i !== -1; i = from[i]) out.push(i);
    return out.reverse();
  };

  return (x0, y0, x1, y1) => {
    if (!inside(x0, y0) || !inside(x1, y1) || clear(x0, y0, x1, y1)) return null;
    const start = cellOf(x0, y0);
    const goal = cellOf(x1, y1);
    if (start === goal) return null;
    const key = start * w * h + goal;
    if (known.has(key)) return known.get(key);
    const points = squares(start, goal).map((i) => [((i % w) + 0.5) * cell, (Math.floor(i / w) + 0.5) * cell]);
    points[0] = [x0, y0];
    // Keep only the corners: skip ahead while the straight line is no dearer.
    const corners = [];
    for (let a = 0; a < points.length - 1; ) {
      let next = a + 1;
      let stepped = 0;
      for (let k = a + 1; k < points.length; k++) {
        stepped += toll(...points[k - 1], ...points[k]);
        if (toll(...points[a], ...points[k]) <= stepped * 1.02) next = k;
      }
      if (next < points.length - 1) corners.push(...points[next]);
      a = next;
    }
    const route = corners.length ? corners : null;
    known.set(key, route);
    return route;
  };
}

/** Dear where there is wall, and a little where there is wall beside it: heroes have a size. */
function tollOfWalls({ w, solid }, cols, rows) {
  const cost = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let blocked = 0;
      for (let q = 0; q < 4; q++) blocked += solid[(y * FINE + (q >> 1)) * w + x * FINE + (q & 1)];
      cost[y * cols + x] = blocked > 1 ? WALL : 1;
    }
  }
  return cost;
}

function coarsen({ w, h, cells }, cols, rows) {
  const cost = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let sum = 0;
      let n = 0;
      for (let v = y * CELL; v < Math.min(h, (y + 1) * CELL); v++) {
        for (let u = x * CELL; u < Math.min(w, (x + 1) * CELL); u++) {
          sum += cells[v * w + u];
          n++;
        }
      }
      cost[y * cols + x] = 1 + DOUBT * Math.max(0, 1 - sum / n / OPEN);
    }
  }
  return cost;
}

/** Binary heap of squares, cheapest first. */
class Queue {
  keys = [];
  items = [];
  get size() {
    return this.items.length;
  }
  push(key, item) {
    const { keys, items } = this;
    let i = keys.length;
    while (i) {
      const up = (i - 1) >> 1;
      if (keys[up] <= key) break;
      keys[i] = keys[up];
      items[i] = items[up];
      i = up;
    }
    keys[i] = key;
    items[i] = item;
  }
  pop() {
    const { keys, items } = this;
    const top = items[0];
    const key = keys.pop();
    const item = items.pop();
    const n = keys.length;
    if (!n) return top;
    let i = 0;
    for (;;) {
      let down = 2 * i + 1;
      if (down >= n) break;
      if (down + 1 < n && keys[down + 1] < keys[down]) down++;
      if (keys[down] >= key) break;
      keys[i] = keys[down];
      items[i] = items[down];
      i = down;
    }
    keys[i] = key;
    items[i] = item;
    return top;
  }
}
