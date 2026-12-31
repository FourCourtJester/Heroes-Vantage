// The part of a pack that the site shows, made small enough to publish: only the pictures the
// viewer has a use for, as WebP. Whatever is in the folder is replaced.
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { useful } from '../../src/pack.js';

const PAINTING_WIDTH = 1600; // the game's are far larger than a screen needs
const AT_ONCE = 8;
const FAINT = 16; // of 255: a glow any weaker than this isn't seen

/** The package that writes WebP, or an error that says how to get it. */
export async function readSharp() {
  try {
    return (await import('sharp')).default;
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    throw new Error('The pictures for the site need one more package. Run this first:\n\n  npm install --no-save @jamiephan/casclib sharp');
  }
}

/** Where the drawing is in a picture with nothing around it, from how solid each point is. Null without any. */
export function drawingIn(alpha, width, height) {
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let i = 0; i < width * height; i += 1) {
    if (alpha[i] <= FAINT) continue;
    const [x, y] = [i % width, Math.floor(i / width)];
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = y;
  }
  return right < 0 ? null : { left, top, width: right - left + 1, height: bottom - top + 1 };
}

/** Takes the empty edges off a picture. The game's have a lot of them, and no two the same. */
export async function trim(sharp, from) {
  const { data, info } = await sharp(from).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
  const drawing = drawingIn(data, info.width, info.height);
  return drawing ? sharp(from).extract(drawing) : sharp(from);
}

/** A copy of a manifest that names only the files in `names`, by their new names there. */
export function slimmed(manifest, names) {
  const slim = (value) => {
    if (typeof value === 'string') return /^(art|maps|fonts)\/.*\.\w+$/.test(value) ? names.get(value) : value;
    if (Array.isArray(value)) return value.map(slim);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, slim(v)]).filter(([, v]) => v !== undefined));
  };
  const out = slim(manifest);
  // A picture's size and place are no use without it, nor is a unit without a picture.
  for (const place of Object.values(out.maps)) if (!place.minimap?.file) delete place.minimap;
  for (const hero of Object.values(out.heroes)) if (hero.abilities) hero.abilities = hero.abilities.filter((a) => a.icon);
  for (const [id, unit] of Object.entries(out.units)) if (!Object.keys(unit).length) delete out.units[id];
  return out;
}

/** Makes the folder for the site out of a whole pack. */
export async function publish({ pack, out, sharp }) {
  const manifest = JSON.parse(readFileSync(join(pack, 'manifest.json'), 'utf8'));
  const files = useful(manifest).filter((file) => existsSync(join(pack, file)));
  const paintings = new Set(Object.values(manifest.maps).map((place) => place.loading));
  const minimaps = new Set(Object.values(manifest.maps).map((place) => place.minimap?.file));
  const goals = new Set(Object.values(manifest.maps).flatMap((place) => place.goals ?? []));
  const names = new Map();
  let bytes = 0;
  const save = (file, data) => {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), data);
    bytes += statSync(join(out, file)).size;
  };

  if (!files.length) throw new Error('There are no pictures in that pack, so the one of the site stays as it was.');
  rmSync(out, { recursive: true, force: true });
  const next = files.values();
  const work = async () => {
    for (const file of next) {
      const from = readFileSync(join(pack, file));
      if (!file.endsWith('.png')) {
        save(file, from);
        names.set(file, file);
        continue;
      }
      const image = goals.has(file) ? await trim(sharp, from) : sharp(from);
      if (paintings.has(file)) image.resize({ width: PAINTING_WIDTH, withoutEnlargement: true }).webp({ quality: 80 });
      else image.webp(minimaps.has(file) ? { lossless: true } : { quality: 88 });
      const name = file.replace(/png$/, 'webp');
      save(name, await image.toBuffer());
      names.set(file, name);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  save('manifest.json', JSON.stringify(slimmed(manifest, names))); // last, so half a pack is never used
  return { files: names.size, bytes };
}
