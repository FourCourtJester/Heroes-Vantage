// The Haunted Mines lie under the battleground, but on its map they are a second place beside
// it, with nothing in between. Heroes come and go by shafts: a ladder at either end.

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const ENDS = { HoleLadderDown: 'top', HoleLadderUp: 'bottom' };
const FASTEST = 8 / 16; // units a loop, more than any mount: no hero took the ladder at that

/** Which end of a shaft a unit is, or null when it is none. */
export const shaftEnd = (type) => ENDS[type] ?? null;

/** The shafts as [{top, bottom}, ...]: the ladders that lie the same way from the middle belong together. */
export function pairShafts({ top, bottom }) {
  if (!top.length || top.length !== bottom.length) return [];
  const middle = (ends, axis) => ends.reduce((sum, e) => sum + e[axis], 0) / ends.length;
  const from = (ends) => ({ x: middle(ends, 'x'), y: middle(ends, 'y') });
  const [above, below] = [from(top), from(bottom)];
  const away = (end, mid) => ({ x: end.x - mid.x, y: end.y - mid.y });
  return top.map((end) => ({
    top: end,
    bottom: bottom.reduce((best, b) =>
      dist(away(b, below), away(end, above)) < dist(away(best, below), away(end, above)) ? b : best),
  }));
}

/** Whether a spot is down in the mines. */
function isBelow(p, shafts) {
  const nearest = (end) => Math.min(...shafts.map((s) => dist(p, s[end])));
  return nearest('bottom') < nearest('top');
}

/**
 * Leaves out orders for a spot on the other floor than the hero was on, such as one more
 * click on a ladder just taken. `anchors` are those from throughShafts.
 */
export function onSameFloor(commands, anchors, shafts) {
  if (!shafts.length) return commands;
  let i = 0;
  return commands.filter((c) => {
    while (i + 1 < anchors.length && anchors[i + 1].loop <= c.loop) i++;
    return c.x === undefined || !anchors.length || isBelow(c, shafts) === isBelow(anchors[i], shafts);
  });
}

/**
 * A hero's recorded positions, with the ladder put in wherever they went down or up between
 * two; `shaft` marks the one they came out at.
 * @param anchors   as buildTrack takes them
 * @param shafts    from pairShafts
 * @param otherwise (a, b) => whether they are known to have got from one to the other another way
 */
export function throughShafts(anchors, shafts, otherwise = () => false) {
  if (!shafts.length) return anchors;
  const out = [];
  anchors.forEach((b, i) => {
    const a = anchors[i - 1];
    if (a && !b.spawn && isBelow(a, shafts) !== isBelow(b, shafts) && !otherwise(a, b)) {
      const [enter, leave] = isBelow(a, shafts) ? ['bottom', 'top'] : ['top', 'bottom'];
      const way = (s) => dist(a, s[enter]) + dist(s[leave], b);
      const shaft = shafts.reduce((best, s) => (way(s) < way(best) ? s : best));
      const time = b.loop - a.loop;
      if (time > 2 && way(shaft) / time < FASTEST) {
        const share = dist(a, shaft[enter]) / (way(shaft) || 1);
        const loop = Math.min(b.loop - 2, Math.max(a.loop + 1, Math.round(a.loop + time * share)));
        out.push({ loop, ...shaft[enter] }, { loop: loop + 1, ...shaft[leave], shaft: true });
      }
    }
    out.push(b);
  });
  return out;
}
