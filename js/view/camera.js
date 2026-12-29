// Map coordinates to screen pixels, with zoom, pan and eased jumps. North is up.

const TWEEN_MS = 550;
const MAX_ZOOM = 26; // pixels per map unit

export class Camera {
  constructor() {
    Object.assign(this, { x: 0, y: 0, zoom: 4, width: 1, height: 1, minZoom: 1, tween: null });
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
    if (wasHome) Object.assign(this, home);
    this.clamp();
  }

  isHome() {
    const home = this.home();
    return Math.abs(home.zoom - this.zoom) < 1e-3 && Math.hypot(home.x - this.x, home.y - this.y) < 1e-2;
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

  /** Zooms while keeping the map point under (sx, sy) in place. */
  zoomAt(sx, sy, factor) {
    this.tween = null;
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

  /** Close enough to follow a skirmish, but never zooms out. */
  jumpZoom() {
    return Math.max(this.zoom, Math.min(MAX_ZOOM, this.home().zoom * 2.2));
  }

  update(now) {
    if (!this.tween) return;
    const { from, to, start } = this.tween;
    const t = Math.min(1, (now - start) / TWEEN_MS);
    const e = 1 - (1 - t) ** 3;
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
