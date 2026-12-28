// Pictures from the viewer's own copy of the game, when tools/extract_assets.mjs has put them in
// pack/. They are Blizzard's, so the public page has none and never asks for them.
import { VIKINGS } from './model/units.js';

const VERSION = 1;
const HOME = new URL('../pack/', import.meta.url);
const VIKING_UNITS = Object.fromEntries(Object.entries(VIKINGS).map(([type, label]) => [label, type]));

async function readManifest() {
  if (HOME.hostname.endsWith('.github.io')) return null;
  try {
    const response = await fetch(new URL('manifest.json', HOME), { cache: 'no-cache' });
    const manifest = response.ok ? await response.json() : null;
    return manifest?.version === VERSION ? manifest : null;
  } catch {
    return null; // the viewer has its own drawings to fall back on
  }
}

const manifest = readManifest();

async function load(file) {
  if (!file) return null;
  const image = new Image();
  image.src = new URL(file, HOME).href;
  try {
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

/** The files a match needs: a face for each hero and body, and the ground. */
export function wanted(pack, { map, players }) {
  // The exact file the match was played on, or else today's battleground of that name.
  const place = pack.maps[pack.mapFiles[map.file] ?? pack.titles[map.title.toLowerCase()]];
  return {
    minimap: place?.minimap ?? null,
    players: players.map(({ heroId, bodies }) => {
      const face = pack.heroes[heroId]?.portrait ?? null;
      const own = ({ label }) => pack.units[VIKING_UNITS[label]];
      return { face, bodies: bodies.map((body) => own(body)?.portrait ?? own(body)?.icon ?? (body.label ? null : face)) };
    }),
  };
}

/** The pictures for a match, or null where there is none. */
export async function artFor(model) {
  const pack = await manifest;
  if (!pack) return null;
  const { minimap, players } = wanted(pack, model);
  const [ground, ...faces] = await Promise.all([
    load(minimap?.file),
    ...players.map(async ({ face, bodies }) => ({ face: await load(face), bodies: await Promise.all(bodies.map(load)) })),
  ]);
  return { ground: ground && { image: ground, ...minimap }, players: faces };
}
