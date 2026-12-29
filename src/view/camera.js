// Map coordinates to screen pixels, with zoom, pan and eased jumps. North is up.

const TWEEN_MS = 550;
const LEAP = 8; // map units; further than this between two frames is a jump, not a walk
const MAX_ZOOM = 26; // pixels per map unit

const ease = (t) => 1 - (1 - t) ** 3;

export class Camera {
  constructor() {
    Object.assign(this, { x: 0, y: 0, zoom: 4, width: 1, height: 1, minZoom: 1, tween: null, trail: null });
    this.box = { x0: 0, y0: 0, x1: 1, y1: 1 };
    this.inset = { top: 0, bottom: 0, side: 0 };
  }

  /** The view that shows the whole battleground clear of the HUD. */
  home() {
    const { box, inset, width, height } = this;
    const room = Math.max(80, height - inset.top - inset.bottom);
    const zoom = Math.min((width - 2 * inset.side) / (box.x1 - box.x0), room / (box.y1 - box.y0));
    const shift = (inset.top - inset.bottom) / 2 / zoom;
    return { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 + shift, zoom };
  }

  resize(width, height, inset) {
    const wasHome = this.isHome();
    Object.assign(this, { width, height, inset });
    const home = this.home();
    this.minZoom = home.zoom * 0.7;
    if (wasHome) Object.assign(this.tween?.to ?? this, home);
    this.clamp();
  }

  /** Whether the whole battleground is in view, or is about to be. */
  isHome() {
    const home = this.home();
    const { x, y, zoom } = this.tween?.to ?? this;
    return Math.abs(home.zoom - zoom) < 1e-3 && Math.hypot(home.x - x, home.y - y) < 1e-2;
  }

  toScreen(x, y) {
    return [(x - this.x) * this.zoom + this.width / 2, (this.y - y) * this.zoom + this.height / 2];
  }

  toMap(sx, sy) {
    return [(sx - this.width / 2) / this.zoom + this.x, this.y - (sy - this.height / 2) / this.zoom];
  }

  panBy(dx, dy) {
    this.tween = null;
    this.x -= dx / this.zoom;
    this.y += dy / this.zoom;
    this.clamp();
  }

  /** Zooms while keeping the map point under (sx, sy) in place, or whoever is being followed. */
  zoomAt(sx, sy, factor) {
    this.tween = null;
    if (this.trail) {
      [sx, sy] = [this.width / 2, this.height / 2];
      this.trail.zoom = null;
    }
    const [mx, my] = this.toMap(sx, sy);
    this.zoom = Math.max(this.minZoom, Math.min(MAX_ZOOM, this.zoom * factor));
    const [nx, ny] = this.toMap(sx, sy);
    this.x += mx - nx;
    this.y += my - ny;
    this.clamp();
  }

  flyTo(target, now, instant = false) {
    const to = { zoom: this.zoom, ...target };
    if (instant) Object.assign(this, to);
    else this.tween = { from: { x: this.x, y: this.y, zoom: this.zoom }, to, start: now };
  }

  /**
   * Keeps `at` in the middle of the screen; call it on every frame. The camera glides over
   * at first, and again whenever `at` jumps, and otherwise moves exactly as `at` does.
   * Returns whether it is still gliding.
   */
  follow(at, now, instant = false) {
    this.tween = null;
    const { trail } = this;
    if (!trail || Math.hypot(at.x - trail.x, at.y - trail.y) > LEAP) {
      this.trail = {
        dx: this.x - at.x,
        dy: this.y - at.y,
        from: this.zoom,
        zoom: trail ? trail.zoom : this.jumpZoom(),
        start: now,
      };
    }
    const { dx, dy, from, zoom, start } = this.trail;
    const t = instant ? 1 : Math.min(1, (now - start) / TWEEN_MS);
    const e = ease(t);
    Object.assign(this.trail, { x: at.x, y: at.y });
    this.x = at.x + dx * (1 - e);
    this.y = at.y + dy * (1 - e);
    if (zoom) this.zoom = from * (zoom / from) ** e;
    if (t === 1) Object.assign(this.trail, { dx: 0, dy: 0, zoom: null });
    return t < 1;
  }

  /** Stops following and stays where it is. */
  release() {
    this.trail = null;
  }

  /** Close enough to follow a skirmish, but never zooms out. */
  jumpZoom() {
    return Math.max(this.zoom, Math.min(MAX_ZOOM, this.home().zoom * 2.2));
  }

  update(now) {
    if (!this.tween) return;
    const { from, to, start } = this.tween;
    const t = Math.min(1, (now - start) / TWEEN_MS);
    const e = ease(t);
    this.x = from.x + (to.x - from.x) * e;
    this.y = from.y + (to.y - from.y) * e;
    this.zoom = from.zoom * (to.zoom / from.zoom) ** e;
    if (t === 1) this.tween = null;
  }

  clamp() {
    const { box } = this;
    this.x = Math.max(box.x0, Math.min(box.x1, this.x));
    this.y = Math.max(box.y0, Math.min(box.y1, this.y));
  }
}
