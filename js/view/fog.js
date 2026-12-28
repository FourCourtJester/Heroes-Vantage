// The dark over everything a team cannot see.
import { RIM } from '../model/sight.js';

const DARK = 'rgba(5, 3, 15, 0.68)';
const COARSE = 1 / 3; // the fog has soft edges, so a third of the resolution is plenty
const DISC = 128; // radius of the ready-made hole, in pixels

export class Fog {
  constructor() {
    this.layer = document.createElement('canvas');
    this.disc = document.createElement('canvas');
    this.disc.width = this.disc.height = DISC * 2;
    const ctx = this.disc.getContext('2d');
    const hole = ctx.createRadialGradient(DISC, DISC, DISC / RIM, DISC, DISC, DISC);
    hole.addColorStop(0, '#000');
    hole.addColorStop(1, 'transparent');
    ctx.fillStyle = hole;
    ctx.fillRect(0, 0, DISC * 2, DISC * 2);
  }

  draw(target, camera, eyes) {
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
      ctx.drawImage(this.disc, x - r, y - r, r * 2, r * 2);
    }
    target.imageSmoothingQuality = 'low'; // plenty for soft edges, and much quicker
    target.drawImage(layer, 0, 0, w / COARSE, h / COARSE);
  }
}
