// The walls of a battleground as the game itself has them, from the viewer's own copy of the
// game (src/pack.js). Everything here is in half map units, row 0 at y = 0.

export const FINE = 2; // squares to a map unit, each way

/**
 * @param bytes one per map unit: its low four bits say which quarters are wall, its high four
 *   which quarters cannot be seen through, starting from the lowest x and y, x first
 *   A second run of as many bytes, 1 to a map unit covered by bushes, follows it; packs made
 *   before bushes were known do without.
 * @returns {w, h, solid, opaque, bushes}, or null when the bytes are not for a map of this size
 */
export function readWalls(bytes, { w, h }) {
  const count = w * h;
  if (bytes?.length !== count && bytes?.length !== 2 * count) return null;
  const width = w * FINE;
  const solid = new Uint8Array(width * h * FINE);
  const opaque = new Uint8Array(solid.length);
  const bushes = new Uint8Array(solid.length);
  for (let i = 0; i < count; i++) {
    if (!bytes[i] && !bytes[count + i]) continue;
    const x = i % w;
    const y = (i - x) / w;
    for (let q = 0; q < 4; q++) {
      const at = (y * FINE + (q >> 1)) * width + x * FINE + (q & 1);
      solid[at] = (bytes[i] >> q) & 1;
      opaque[at] = (bytes[i] >> (q + 4)) & 1;
      bushes[at] = bytes[count + i] ?? 0;
    }
  }
  return { w: width, h: h * FINE, solid, opaque, bushes };
}

/** Whether there is wall at a spot. Off the map counts as wall. */
export function isWall({ w, h, solid }, x, y) {
  const u = Math.floor(x * FINE);
  const v = Math.floor(y * FINE);
  return !(u >= 0 && v >= 0 && u < w && v < h) || solid[v * w + u] === 1;
}

/** The nearest spot without wall, or null when there is none within `reach`. */
export function nearestOpen(walls, x, y, reach) {
  if (!isWall(walls, x, y)) return { x, y };
  let best = null;
  let least = reach;
  const u = Math.floor(x * FINE);
  const v = Math.floor(y * FINE);
  for (let r = 1; (r - 1) / FINE <= least; r++) {
    for (let dv = -r; dv <= r; dv++) {
      for (let du = -r; du <= r; du += Math.abs(dv) === r ? 1 : 2 * r) {
        const spot = { x: (u + du + 0.5) / FINE, y: (v + dv + 0.5) / FINE };
        if (isWall(walls, spot.x, spot.y)) continue;
        const d = Math.hypot(spot.x - x, spot.y - y);
        if (d < least) [best, least] = [spot, d];
      }
    }
  }
  return best;
}
