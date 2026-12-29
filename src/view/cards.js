// Where the card of something on the map goes.

const GAP = 10; // between a thing and its card
const EDGE = 6;
const NARROW = 560; // on a screen no wider than this a card hides most of the map

/**
 * The top left corner for a card of `size` next to `mark` {x, y, r}: above it, below it or at its
 * side, wherever there is room between the top bar and the replay box. On a phone held upright
 * it goes under the map, if all of that shows. Null when the thing itself is out of view.
 */
export function placeCard({ x, y, r }, [w, h], camera, top) {
  const { width, height, inset, box } = camera;
  if (x < 0 || x > width || y < top || y > height) return null;
  const within = (v, low, high) => Math.max(low, Math.min(v, Math.max(low, high)));
  const across = within(x - w / 2, EDGE, width - w - EDGE);
  const [ceiling, floor] = [top + EDGE, height - Math.min(inset.bottom, height / 3)];
  const foot = camera.toScreen(box.x0, box.y0)[1] + GAP;
  if (width < NARROW && foot > y + r && foot + h <= floor) return [within((width - w) / 2, EDGE, width - w - EDGE), foot];
  const above = y - r - GAP - h;
  if (above >= ceiling) return [across, above];
  const below = y + r + GAP;
  if (below + h <= floor) return [across, below];
  // Where it covers neither the thing nor, if that can be helped, the replay box.
  const down = within(y - h / 2, ceiling, Math.min(floor, height - EDGE) - h);
  const right = x + r + GAP;
  if (right + w <= width - EDGE) return [right, down];
  const left = x - r - GAP - w;
  if (left >= EDGE) return [left, down];
  return [across, y - top > height - y ? ceiling : Math.min(below, height - EDGE - h)];
}
