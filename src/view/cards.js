// Where the card of something on the map goes.
import { clamp } from '../model/maths.js';

const NEAR = 4; // between a portrait and its card
const GAP = 10; // between a thing and its card
const EDGE = 6;
const NARROW = 560; // on a screen no wider than this a card hides most of the map

const fit = (v, room) => clamp(v, EDGE, room - EDGE); // `room` is what the card leaves of the screen

/**
 * The top left corner for a card of `size` next to `mark` {x, y, r}: above it, below it or at its
 * side, wherever there is room between the top bar and the replay box. On a phone held upright
 * it goes under the map, if all of that shows. Null when the thing itself is out of view.
 */
export function placeCard({ x, y, r }, [w, h], camera, top) {
  const { width, height, inset, box } = camera;
  if (x < 0 || x > width || y < top || y > height) return null;
  const across = clamp(x - w / 2, EDGE, width - w - EDGE);
  const [ceiling, floor] = [top + EDGE, height - Math.min(inset.bottom, height / 3)];
  const foot = camera.toScreen(box.x0, box.y0)[1] + GAP;
  if (width < NARROW && foot > y + r && foot + h <= floor) return [clamp((width - w) / 2, EDGE, width - w - EDGE), foot];
  const above = y - r - GAP - h;
  if (above >= ceiling) return [across, above];
  const below = y + r + GAP;
  if (below + h <= floor) return [across, below];
  // Where it covers neither the thing nor, if that can be helped, the replay box.
  const down = clamp(y - h / 2, ceiling, Math.min(floor, height - EDGE) - h);
  const right = x + r + GAP;
  if (right + w <= width - EDGE) return [right, down];
  const left = x - r - GAP - w;
  if (left >= EDGE) return [left, down];
  return [across, y - top > height - y ? ceiling : Math.min(below, height - EDGE - h)];
}

/** The same for the card of a small thing on the scoreboard: under it, above it or at its side. */
export function besideSlot({ left, right, top, bottom }, [w, h], [width, height]) {
  const across = fit((left + right - w) / 2, width - w);
  if (bottom + NEAR + h <= height - EDGE) return [across, bottom + NEAR];
  if (top - NEAR - h >= EDGE) return [across, top - NEAR - h];
  return [right + NEAR + w <= width - EDGE ? right + NEAR : Math.max(EDGE, left - NEAR - w), fit(top, height - h)];
}

/** The same for what a button does: on the side of it that is nearer the middle of the screen. */
export function besideTool({ left, right, top, bottom }, [w, h], [width, height]) {
  return [fit((left + right - w) / 2, width - w), top + bottom > height ? top - NEAR - h : bottom + NEAR];
}

/** The same for what a row of a table does: before the row, so that it hides none of the others, where there is room. */
export function besideRow(row, [w, h], screen) {
  const left = row.left - GAP - w;
  return left < EDGE ? besideTool(row, [w, h], screen) : [left, fit((row.top + row.bottom - h) / 2, screen[1] - h)];
}

/**
 * The same for the card of a portrait in the top bar, given the portrait's edges and the size of
 * the screen: always under it, and never above. With `sideways` the portraits stand along the
 * edges of the screen, and it goes beside them.
 */
export function besidePortrait({ left, right, top, bottom }, [w, h], [width, height], sideways) {
  if (!sideways) return [fit((left + right - w) / 2, width - w), bottom + NEAR];
  return [left < width / 2 ? right + NEAR : left - NEAR - w, fit(top, height - h)];
}
