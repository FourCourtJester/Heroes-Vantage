// The dark over everything a team cannot see.
import { RAYS, RIM, outline } from '../model/sight.js';

const DARK = 'rgba(5, 3, 15, 0.68)';
const COARSE = 1 / 3; // the fog has soft edges, so a third of the resolution is plenty
const DISC = 128; // radius of the ready-made hole, in pixels

function softHole(ctx, x, y, r) {
  const hole = ctx.createRadialGradient(x, y, r / RIM, x, y, r);
  hole.addColorStop(0, '#000');
  hole.addColorStop(1, 'transparent');
  return hole;
}

/** Cuts a hole that stops where something blocks the view. */
function cutRound(ctx, x, y, r, shares) {
  ctx.fillStyle = softHole(ctx, x, y, r);
  ctx.beginPath();
  for (let i = 0; i < RAYS; i++) {
    const far = (shares[i] / RIM) * r;
    const way = (i / RAYS) * 2 * Math.PI;
    ctx.lineTo(x + Math.cos(way) * far, y - Math.sin(way) * far);
  }
  ctx.fill();
}

export class Fog {
  constructor() {
    this.layer = document.createElement('canvas');
    this.disc = document.createElement('canvas');
    this.disc.width = this.disc.height = DISC * 2;
    const ctx = this.disc.getContext('2d');
    ctx.fillStyle = softHole(ctx, DISC, DISC, DISC);
    ctx.fillRect(0, 0, DISC * 2, DISC * 2);
  }

  /** @param walls from readWalls, or null when nothing blocks sight */
  draw(target, camera, eyes, walls) {
    const { layer } = this;
    const [w, h] = [Math.ceil(camera.width * COARSE), Math.ceil(camera.height * COARSE)];
    if (layer.width !== w || layer.height !== h) Object.assign(layer, { width: w, height: h });
    const ctx = layer.getContext('2d');
    ctx.globalCompositeOperation = 'copy';
    ctx.globalAlpha = 1;
    ctx.fillStyle = DARK;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-out';
    for (const e of eyes) {
      const [x, y] = camera.toScreen(e.x, e.y).map((v) => v * COARSE);
      const r = e.reach * RIM * camera.zoom * COARSE;
      if (x + r < 0 || y + r < 0 || x - r > w || y - r > h) continue;
      ctx.globalAlpha = e.open;
      const shares = outline(e, walls);
      if (shares) cutRound(ctx, x, y, r, shares);
      else ctx.drawImage(this.disc, x - r, y - r, r * 2, r * 2);
    }
    target.imageSmoothingQuality = 'low'; // plenty for soft edges, and much quicker
    target.drawImage(layer, 0, 0, w / COARSE, h / COARSE);
  }
}
