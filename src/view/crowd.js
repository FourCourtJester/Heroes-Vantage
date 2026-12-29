// Keeps a brawl readable: markers that would overlap ease apart, and names give way to
// markers. Both are worked out afresh for each instant and remember nothing.
import { clamp } from '../model/maths.js';

const GAP = 2.2; // marker centres stay this many radii apart
const REACH = 2.2; // and no marker strays further than this from its true place
const PASSES = 24;

/** Moves tokens {sx, sy} of radius `r` apart in place. */
export function settle(tokens, r) {
  const home = tokens.map((t) => [t.sx, t.sy]);
  const gap = r * GAP;
  const most = r * REACH;
  for (let pass = 0; pass < PASSES; pass++) {
    let moved = false;
    for (let i = 0; i < tokens.length; i++) {
      for (let j = i + 1; j < tokens.length; j++) {
        const [a, b] = [tokens[i], tokens[j]];
        let dx = b.sx - a.sx;
        let dy = b.sy - a.sy;
        let d = Math.hypot(dx, dy);
        if (d >= gap - 0.05) continue;
        const push = (gap - d) / 2;
        if (d < 0.01) [dx, dy, d] = [Math.cos(i + j * 2.4), Math.sin(i + j * 2.4), 1];
        a.sx -= (dx / d) * push;
        a.sy -= (dy / d) * push;
        b.sx += (dx / d) * push;
        b.sy += (dy / d) * push;
        moved = true;
      }
    }
    if (!moved) return;
    tokens.forEach((t, i) => {
      const dx = t.sx - home[i][0];
      const dy = t.sy - home[i][1];
      const d = Math.hypot(dx, dy);
      if (d <= most) return;
      t.sx = home[i][0] + (dx / d) * most;
      t.sy = home[i][1] + (dy / d) * most;
    });
  }
}

const WINDOW = 4; // samples to either side

/**
 * How far to nudge each marker at `loop`, as a map from its key to [dx, dy]. Two heroes
 * running through each other would make their markers trade places in one frame, so the
 * nudge is averaged over the moments around this one and the trade becomes a glide.
 * `tokensAt(loop)` gives [{key, sx, sy}]; samples are `step` loops apart.
 */
export function nudges(tokensAt, loop, step, r) {
  const sums = new Map();
  const base = Math.floor(loop / step);
  for (let i = base - WINDOW + 1; i <= base + WINDOW; i++) {
    const weight = 1 - Math.abs(i - loop / step) / WINDOW;
    if (weight <= 0) continue;
    const tokens = tokensAt(i * step);
    const home = tokens.map((t) => [t.sx, t.sy]);
    settle(tokens, r);
    tokens.forEach((t, n) => {
      const sum = sums.get(t.key) ?? [0, 0, 0];
      sum[0] += (t.sx - home[n][0]) * weight;
      sum[1] += (t.sy - home[n][1]) * weight;
      sum[2] += weight;
      sums.set(t.key, sum);
    });
  }
  for (const [key, [x, y, weight]] of sums) sums.set(key, [x / weight, y / weight]);
  return sums;
}

const SOFT = 7; // pixels over which a name fades as something closes in on it

/**
 * Places names beside their owners. Each label is {x, spots: [y, y], w, h, owner?, always?};
 * it goes in the first spot and fades over to the second as the first gets covered.
 * Returns [{label, y, alpha}] for those that can be seen.
 */
export function placeLabels(labels, tokens, r) {
  const placed = [];
  for (const label of labels) {
    const room = (y) => {
      let free = 1;
      for (const t of tokens) {
        if (t === label.owner) continue;
        const dx = Math.max(0, Math.abs(t.sx - label.x) - label.w / 2);
        const dy = Math.max(0, Math.abs(t.sy - y) - label.h / 2);
        free = Math.min(free, (Math.hypot(dx, dy) - r) / SOFT);
      }
      for (const p of placed) {
        const dx = Math.abs(p.label.x - label.x) - (p.label.w + label.w) / 2;
        const dy = Math.abs(p.y - y) - (p.label.h + label.h) / 2;
        // A name that is itself fading out blocks others less.
        free = Math.min(free, 1 - p.alpha + Math.max(0, Math.max(dx, dy) / SOFT));
      }
      return clamp(free);
    };
    const [first, second] = label.spots;
    const a = room(first);
    const b = Math.min(1 - a, room(second));
    const here = [];
    if (label.always) {
      here.push(b > a ? { label, y: second, alpha: 1 } : { label, y: first, alpha: 1 });
    } else {
      if (a > 0.02) here.push({ label, y: first, alpha: a });
      if (b > 0.02) here.push({ label, y: second, alpha: b });
    }
    placed.push(...here);
  }
  return placed;
}
