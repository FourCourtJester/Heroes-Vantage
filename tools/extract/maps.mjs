// Reads a battleground's own archive (.s2ma, the same MPQ format as a replay) for its pictures,
// its names, and where its minimap picture belongs on the ground.
import { inflateSync } from 'node:zlib';
import { MPQArchive } from '../../src/decode/vendor/mpq.js';
import { readImage } from './image.mjs';

const nameOf = (path) => path.slice(path.lastIndexOf('\\') + 1);

const NOTE = 'Standard Data:'; // all that some of the files say, and then a name

/**
 * What one map archive holds. `problems` says what could not be read. Null for the files among
 * the maps that are not one: the parts that maps share, and notes of one line.
 */
export function readMap(bytes) {
  if (bytes.toString('latin1', 0, NOTE.length) === NOTE) return null;
  const archive = new MPQArchive(new Uint8Array(bytes).buffer, { inflate: (data) => inflateSync(data) });
  const read = (path) => {
    const found = path && archive.readFile(path);
    return found ? Buffer.from(found) : null;
  };
  const about = read('MapInfo');
  if (!about) return null;
  const files = read('(listfile)')?.toString('utf8').split(/\r?\n/).filter(Boolean) ?? [];
  const find = (fits) => files.find((path) => fits(nameOf(path)));

  const titles = {};
  for (const path of files) {
    const locale = path.match(/^(\w{4})\.StormData\\LocalizedData\\GameStrings\.txt$/i)?.[1];
    const title = locale && read(path)?.toString('utf8').match(/^DocInfo\/Name=(.+?)\s*$/m)?.[1];
    if (title) titles[locale.toLowerCase()] = title.replace(/<[^>]*>/g, '');
  }
  const info = readInfo(about);
  const problems = [];
  const picture = (what, fits) => {
    const path = find(fits);
    if (!path) return null;
    try {
      return readImage(read(path));
    } catch (error) {
      problems.push(`${what}: ${error.message}`);
      return null;
    }
  };
  const minimap = picture('minimap', (name) => /^customminimap\.(dds|tga)$/i.test(name));
  const [walls, outside, opaque] = ['Pcl', 'Pnp', 'Vbl'].map((name) => read(find((file) => file === `CellAttribute_${name}`)));
  return {
    titles,
    size: [info.width, info.height],
    loading: info.loading,
    words: info.words,
    minimap,
    place: minimap && placeMinimap(minimap, info, [walls, outside]),
    ground: readGround(info, walls, outside, opaque, readBushes(info, read('Objects')?.toString('utf8'))),
    preview: picture('preview', (name) => /^ReplaysPreviewImage\.tga$/i.test(name)),
    /** A picture the map brings along itself, by the name the game's tables give it. */
    own: (reference) => {
      const wanted = nameOf(reference).toLowerCase();
      return picture(wanted, (name) => name.toLowerCase() === wanted);
    },
    select: readPng(read(find((name) => /^Storm_UI_Gamemode_MapSelect_.*\.png$/i.test(name)))),
    problems,
  };
}

const readPng = (bytes) => (bytes?.readUInt32BE(0) === 0x89504e47 ? bytes : null);

/** Size, the part units can reach, and the loading-screen picture. */
export function readInfo(b) {
  const width = b.readInt32LE(16);
  const height = b.readInt32LE(20);
  // The playable part follows the names, whose lengths vary, so look for four numbers that fit.
  let bounds = null;
  for (let at = 24; at + 16 <= b.length && !bounds; at++) {
    const [left, bottom, right, top] = [0, 4, 8, 12].map((n) => b.readInt32LE(at + n));
    if (left >= 0 && right <= width && bottom >= 0 && top <= height && right - left > width / 2 && top - bottom > height * 0.4) {
      bounds = [left, bottom, right, top];
    }
  }
  const words = b.toString('latin1').match(/[ -~]{3,}/g) ?? [];
  const loading = words.map((word) => word.match(/Assets\\Textures\\.*?\.(dds|tga)/i)?.[0]).filter(Boolean);
  return { width, height, bounds: bounds ?? [0, 0, width, height], loading: loading.at(-1) ?? null, words };
}

/**
 * One byte per cell from the lowest y up, for src/model/walls.js. The low four bits say which
 * quarters of the cell are wall, the high four which quarters block sight. The game's own grids
 * split each quarter in two for slanting edges; it takes both halves to count. The bushes
 * follow as a second run of bytes.
 */
export function readGround({ width, height }, walls, outside, opaque, bushes) {
  const count = width * height;
  const has = (grid) => grid?.length >= count + 4;
  if (!has(walls)) return null;
  const quarters = (bits) => [0, 1, 2, 3].reduce((sum, q) => sum | (((bits >> (2 * q)) & 3) === 3 ? 1 << q : 0), 0);
  const out = Buffer.alloc(count);
  for (let i = 0; i < count; i++) {
    out[i] = quarters(walls[i + 4] | (has(outside) ? outside[i + 4] : 0)) | (has(opaque) ? quarters(opaque[i + 4]) << 4 : 0);
  }
  return bushes ? Buffer.concat([out, bushes]) : out;
}

// Bushes are placed on a map as pieces of "curtain", some of them invisible under painted ones.
// Those not named here are for looks and hide nothing.
const BUSH = /^(?:BelShirCurtain|Storm_Doodad_(?!ArenaBazaar)\w*?Curtain(?:_Invisible)?(?:_?(Large|Huge))?(?:_Grass|_old)?)$/;

/** One byte per cell, 1 where a bush is, or null for a map without a list of what stands on it. */
export function readBushes({ width, height }, objects) {
  if (!objects) return null;
  const out = Buffer.alloc(width * height);
  for (const [, tag] of objects.matchAll(/<ObjectDoodad\b([^>]*)>/g)) {
    const kind = tag.match(/\bType="([^"]*)"/)?.[1].match(BUSH);
    const spot = tag.match(/\bPosition="([\d.]+),([\d.]+)/);
    if (!kind || !spot) continue;
    const size = { Large: 2, Huge: 4 }[kind[1]] ?? 1;
    const [left, bottom] = [spot[1], spot[2]].map((at) => (size === 1 ? Math.floor(at) : Math.round(at) - size / 2));
    for (let y = Math.max(0, bottom); y < Math.min(height, bottom + size); y++) {
      for (let x = Math.max(0, left); x < Math.min(width, left + size); x++) out[y * width + x] = 1;
    }
  }
  return out;
}

/** The game's own id for the battleground, out of those it knows. Its file has it with a byte or two after it. */
export const idAmong = (ids, words) =>
  ids
    .filter((id) => words.some((word) => word.startsWith(id) && word.length <= id.length + 2))
    .sort((a, b) => b.length - a.length)[0] ?? null;

const REACH = 12; // how far the drawing may sit from where it should, in half cells
const SURE = 0.2; // how well walls must match the drawing before it is moved

/**
 * Where the minimap picture lies on the map. The picture has two dots to a cell and is centred
 * on the playable part. It is painted by hand, often a cell or two off, so its light walls are
 * then lined up with the walls of the map. {left, top} are the map coordinates of its corner.
 */
export function placeMinimap({ width, height, pixels }, info, [walls, noUnits]) {
  const scale = Math.max(1, Math.round(width / info.width)); // picture dots to a cell
  const { width: w, height: h, bounds } = info;
  let dx = Math.round((width / scale) - (bounds[0] + bounds[2]));
  let dy = Math.round((height / scale) - (2 * h - bounds[1] - bounds[3]));
  let match = 0;
  if (walls?.length >= w * h + 4 && noUnits?.length >= w * h + 4) {
    const light = lightness(width, height, pixels, scale);
    const cells = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const at = 4 + (h - 1 - y) * w + x; // these grids start at the bottom
        if (!noUnits[at]) cells.push(x, y, walls[at] ? 1 : -0.35);
      }
    }
    let best = [dx, dy];
    for (let oy = dy - REACH; oy <= dy + REACH; oy++) {
      for (let ox = dx - REACH; ox <= dx + REACH; ox++) {
        let sum = 0;
        let own = 0;
        let square = 0;
        for (let i = 0; i < cells.length; i += 3) {
          const value = light.at(2 * cells[i] + ox, 2 * cells[i + 1] + oy);
          sum += value * cells[i + 2];
          own += cells[i + 2] ** 2;
          square += value ** 2;
        }
        const score = sum / (Math.sqrt(own * square) || 1);
        if (score > match) [match, best] = [score, [ox, oy]];
      }
    }
    if (match >= SURE) [dx, dy] = best;
  }
  return { left: -dx / 2, top: h + dy / 2, scale, match: Math.round(match * 100) / 100 };
}

/** How light each cell of the picture is next to its middling ground, from -1 to 1. */
function lightness(width, height, pixels, scale) {
  const step = scale / 2;
  const w = Math.floor(width / step);
  const h = Math.floor(height / step);
  const values = new Float32Array(w * h).fill(NaN);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (Math.floor(y * step) * width + Math.floor(x * step)) * 4;
      if (pixels[at + 3] > 128) values[y * w + x] = pixels[at] + pixels[at + 1] + pixels[at + 2];
    }
  }
  const sorted = values.filter((v) => !Number.isNaN(v)).sort();
  const middle = sorted[sorted.length >> 1] ?? 0;
  const one = (x, y) => {
    const v = x >= 0 && y >= 0 && x < w && y < h ? values[y * w + x] : NaN;
    return Number.isNaN(v) ? 0 : Math.max(-1, Math.min(1, (v - middle) / 80));
  };
  return { at: (x, y) => (one(x, y) + one(x + 1, y) + one(x, y + 1) + one(x + 1, y + 1)) / 4 };
}
