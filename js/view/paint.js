// Paints the inferred ground as raised stone in the Nexus void. Pure pixels, no assets.

const THEMES = [
  // [the map's id or name, stone, stone in shadow, void glow]
  [/Infernal/, [104, 78, 76], [46, 26, 34], [120, 34, 40]],
  [/Eternity/, [98, 88, 104], [40, 30, 54], [104, 52, 110]],
  [/Garden/, [70, 92, 84], [24, 38, 48], [42, 92, 96]],
  [/Dragon ?Shire/, [92, 100, 82], [36, 42, 42], [60, 96, 84]],
  [/Cursed/, [78, 84, 98], [30, 32, 50], [66, 70, 128]],
  [/Sky ?Temple|Luxoria/i, [130, 112, 80], [54, 42, 44], [140, 98, 52]],
  [/Spider|Crypts/, [88, 80, 112], [32, 26, 54], [92, 54, 140]],
  [/Blackheart/, [100, 96, 88], [38, 38, 50], [40, 100, 116]],
  [/Towers ?of ?Doom/i, [84, 88, 96], [32, 34, 48], [70, 110, 92]],
  [/Braxis|Warhead/, [94, 92, 100], [36, 34, 48], [124, 70, 48]],
  [/Alterac/, [122, 132, 150], [46, 54, 78], [82, 112, 160]],
  [/Hanamura|Volskaya/, [98, 100, 108], [36, 40, 56], [70, 104, 140]],
];
const DEFAULT = [null, [92, 90, 108], [34, 32, 54], [76, 62, 150]];

/** What lies beyond the painted picture; its edges fade into this. */
export const VOID = [11, 9, 26];
const EDGE = 0.4; // likelihood at which ground begins

function hash(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const top = hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u;
  const bottom = hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u;
  return top * (1 - v) + bottom * v;
}

const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1 + 3) * 0.29 + noise(x * 4.3, y * 4.3 + 11) * 0.16;
const ramp = (v, lo, hi) => {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/** @returns {width, height, scale, pixels} with north at the top */
export function paintTerrain(terrain, model, scale = 6) {
  const { w, h, cells, worn } = terrain;
  const [, lit, dark, glow] = THEMES.find(([p]) => p?.test(`${model.map.id} ${model.map.title}`)) ?? DEFAULT;
  const width = w * scale;
  const height = h * scale;

  // Height field first, so that light and shadow can look at the neighbours.
  const field = new Float32Array(width * height);
  const wild = new Float32Array(width * height); // ground hardly anyone crossed: thicket and rock
  for (let py = 0; py < height; py++) {
    const y = h - (py + 0.5) / scale;
    for (let px = 0; px < width; px++) {
      const x = (px + 0.5) / scale;
      const wx = x + (fbm(x * 0.35, y * 0.35) - 0.5) * 3.4;
      const wy = y + (fbm(x * 0.35 + 40, y * 0.35 + 9) - 0.5) * 3.4;
      field[py * width + px] = sample(cells, w, h, wx - 0.5, wy - 0.5) + (noise(x * 1.7, y * 1.7) - 0.5) * 0.07;
      const tread = sample(worn, w, h, wx - 0.5, wy - 0.5) + (fbm(x * 0.6 + 5, y * 0.6) - 0.5) * 0.22;
      wild[py * width + px] = 1 - ramp(tread, 0.46, 0.63);
    }
  }

  const road = laneMask(model.lanes, w, h);
  const cores = model.structures.filter((s) => s.kind === 'core');
  const pixels = new Uint8ClampedArray(width * height * 4);
  const cliff = Math.round(scale * 1.5);
  for (let py = 0; py < height; py++) {
    const y = h - (py + 0.5) / scale;
    for (let px = 0; px < width; px++) {
      const x = (px + 0.5) / scale;
      const i = py * width + px;
      const v = field[i];
      const mist = fbm(x * 0.045 + 3, y * 0.045);
      const halo = ramp(v, 0.02, EDGE);
      // The void: deep indigo with drifting colour, brighter where it laps the ground.
      let r = 9 + glow[0] * (mist * 0.2 + halo * 0.16);
      let g = 8 + glow[1] * (mist * 0.2 + halo * 0.16);
      let b = 22 + glow[2] * (mist * 0.24 + halo * 0.18);
      if (hash(px, py) > 0.99965) r = g = b = 90 + mist * 90;

      if (v > EDGE) {
        const inland = ramp(v, EDGE, EDGE + 0.42);
        const left = field[px > 1 ? i - 2 : i];
        const above = field[py > 1 ? i - 2 * width : i];
        const slope = Math.max(-0.5, Math.min(0.5, (v - left) * 2.2 + (v - above) * 3.4));
        const slab = slabs(x, y);
        const grain = fbm(x * 0.9, y * 0.9);
        const tone = 0.34 + inland * 0.3 + (grain - 0.5) * 0.36 + slope * 0.7 + slab;
        const path = sample(road, w, h, x - 0.5, y - 0.5) * (0.75 + grain * 0.5);
        const bush = wild[i];
        const rise = (bush - wild[px > 1 ? i - 2 : i]) * 0.5 + (bush - wild[py > 1 ? i - 2 * width : i]) * 0.8;
        const clump = noise(x * 1.3, y * 1.3) * 0.55 + noise(x * 3.1, y * 3.1) * 0.45 - 0.5;
        const t = Math.max(0, Math.min(1.25, tone + path * 0.17 + rise * 0.55 + bush * (clump * 0.55 - 0.26 - slab)));
        r = dark[0] + (lit[0] - dark[0]) * t + path * 12;
        g = dark[1] + (lit[1] - dark[1]) * t + path * 10;
        b = dark[2] + (lit[2] - dark[2]) * t + path * 5;
        for (const c of cores) {
          const near = 1 - ramp(Math.hypot(c.x - x, c.y - y), 8, 58);
          if (c.team === 0) [r, g, b] = [r * (1 - near * 0.3), g + near * 5, b + near * 34];
          else [r, g, b] = [r + near * 36, g * (1 - near * 0.18), b * (1 - near * 0.1)];
        }
        // A bright lip where the platform ends.
        const lip = 1 - ramp(v, EDGE, EDGE + 0.05);
        r += lip * 34;
        g += lip * 32;
        b += lip * 44;
      } else {
        // Cliff face: this pixel is just below ground that ends above it on screen.
        let drop = 0;
        for (let k = 1; k <= cliff && py - k >= 0; k++) {
          if (field[i - k * width] > EDGE) {
            drop = 1 - (k - 1) / cliff;
            break;
          }
        }
        if (drop) {
          const streak = 0.55 + noise(x * 2.4, y * 0.5) * 0.6;
          r = r * (1 - drop) + dark[0] * drop * streak;
          g = g * (1 - drop) + dark[1] * drop * streak;
          b = b * (1 - drop) + dark[2] * drop * streak;
        }
      }
      const border = v > EDGE ? 1 : ramp(Math.min(x, y, w - x, h - y), 0, 26);
      pixels[i * 4] = VOID[0] + (r - VOID[0]) * border;
      pixels[i * 4 + 1] = VOID[1] + (g - VOID[1]) * border;
      pixels[i * 4 + 2] = VOID[2] + (b - VOID[2]) * border;
      pixels[i * 4 + 3] = 255;
    }
  }
  return { width, height, scale, pixels };
}

/** Irregular paving: darker joints between slabs, each slab a slightly different shade. */
function slabs(x, y) {
  const sx = x * 0.3 + noise(x * 0.12, y * 0.12) * 1.6;
  const sy = y * 0.3 + noise(x * 0.12 + 20, y * 0.12) * 1.6;
  const row = Math.floor(sy);
  const cx = sx + (row & 1) * 0.5;
  const fx = cx - Math.floor(cx);
  const fy = sy - row;
  const joint = Math.min(fx, 1 - fx, fy, 1 - fy);
  return (hash(Math.floor(cx), row) - 0.5) * 0.14 - (1 - ramp(joint, 0, 0.07)) * 0.16;
}

function laneMask(lanes, w, h) {
  const mask = new Float32Array(w * h);
  for (const lane of lanes) {
    for (let i = 1; i < lane.length; i++) {
      const [[ax, ay], [bx, by]] = [lane[i - 1], lane[i]];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      for (let y = Math.max(0, Math.floor(Math.min(ay, by) - 5)); y < Math.min(h, Math.max(ay, by) + 5); y++) {
        for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - 5)); x < Math.min(w, Math.max(ax, bx) + 5); x++) {
          const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (len * len)));
          const d = Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t);
          mask[y * w + x] = Math.max(mask[y * w + x], 1 - ramp(d, 1.6, 4));
        }
      }
    }
  }
  return mask;
}

function sample(grid, w, h, x, y) {
  const cx = Math.max(0, Math.min(w - 1.001, x));
  const cy = Math.max(0, Math.min(h - 1.001, y));
  const ix = Math.floor(cx);
  const iy = Math.floor(cy);
  const fx = cx - ix;
  const fy = cy - iy;
  const i = iy * w + ix;
  return (
    (grid[i] * (1 - fx) + grid[i + 1] * fx) * (1 - fy) + (grid[i + w] * (1 - fx) + grid[i + w + 1] * fx) * fy
  );
}
