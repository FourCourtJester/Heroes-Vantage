// Pictures and walls from the viewer's own copy of the game, as tools/extract_assets.mjs takes
// them. They are Blizzard's, so the public page has none and never asks for them. A viewer can
// hand over their own pack/ folder there: what is needed of it is kept in their browser.
import { VIKINGS } from './model/units.js';

const VERSION = 1;
const HOME = new URL('../pack/', import.meta.url);
const SHELF = 'pack'; // where a folder handed over is kept
const VIKING_UNITS = Object.fromEntries(Object.entries(VIKINGS).map(([type, label]) => [label, type]));

const urlOf = (file) => new URL(file, HOME).href;
const usable = (manifest) => (manifest?.version === VERSION ? manifest : null);

/** The folder the viewer handed over, or else the one beside this page. Null without either. */
export async function openPack() {
  try {
    const shelf = (await self.caches?.has(SHELF)) && (await caches.open(SHELF));
    const kept = shelf && (await shelf.match(urlOf('manifest.json')));
    const manifest = kept && usable(await kept.json());
    if (manifest) return { manifest, kept: true, read: (file) => shelf.match(urlOf(file)) };
  } catch {
    // Some private windows keep nothing.
  }
  if (HOME.hostname.endsWith('.github.io')) return null;
  try {
    const read = async (file) => {
      const response = await fetch(urlOf(file), { cache: 'no-cache' });
      return response.ok ? response : null;
    };
    const manifest = usable(await (await read('manifest.json'))?.json());
    return manifest && { manifest, kept: false, read };
  } catch {
    return null; // the viewer has its own drawings to fall back on
  }
}

const faceOf = (unit) => unit?.portrait ?? unit?.icon ?? null;

/** Every file the viewer has a use for, which is far less than a pack holds. */
export function useful({ heroes, units, maps }) {
  const files = [
    ...Object.values(heroes).map((hero) => hero.portrait),
    ...Object.values(VIKING_UNITS).map((type) => faceOf(units[type])),
    ...Object.values(maps).flatMap((place) => [place.minimap?.file, place.ground]),
  ];
  return [...new Set(files.filter(Boolean))];
}

/** Keeps the pack in a folder the viewer chose. False when there is none in it. */
export async function keepPack(files) {
  const byPath = new Map(files.map((file) => [file.webkitRelativePath, file]));
  // They may have chosen the folder that pack/ is in, so the manifest nearest the top is tried first.
  const lists = [...byPath.keys()].filter((path) => path.endsWith('/manifest.json'));
  lists.sort((a, b) => a.length - b.length);
  for (const path of lists) {
    const manifest = await byPath.get(path).text().then(JSON.parse).then(usable).catch(() => null);
    if (!manifest?.heroes || !manifest.maps) continue;
    const folder = path.slice(0, -'manifest.json'.length);
    await dropPack();
    const shelf = await caches.open(SHELF);
    const put = (file, from) => shelf.put(urlOf(file), new Response(from));
    await Promise.all(useful(manifest).map((file) => byPath.has(folder + file) && put(file, byPath.get(folder + file))));
    await put('manifest.json', byPath.get(path)); // last, so that half a pack does not count
    return true;
  }
  return false;
}

export const dropPack = () => caches.delete(SHELF);

/** The battleground a match was played on: the exact file, or else today's one of that name. */
const placeOf = (manifest, { title, file }) => manifest.maps[manifest.mapFiles[file] ?? manifest.titles[title.toLowerCase()]];

/** A battleground's walls as {bytes, size: {w, h}}, for buildModel, or null. */
export async function groundFor(pack, map) {
  const { ground: file, size: [w, h] = [] } = (pack && placeOf(pack.manifest, map)) ?? {};
  const found = file && (await pack.read(file).catch(() => null));
  return found ? { bytes: new Uint8Array(await found.arrayBuffer()), size: { w, h } } : null;
}

/** The files a match needs: a face for each hero and body, and the ground. */
export function wanted(manifest, { map, players }) {
  return {
    minimap: placeOf(manifest, map)?.minimap ?? null,
    players: players.map(({ heroId, bodies }) => {
      const face = manifest.heroes[heroId]?.portrait ?? null;
      const own = ({ label }) => faceOf(manifest.units[VIKING_UNITS[label]]);
      return { face, bodies: bodies.map((body) => own(body) ?? (body.label ? null : face)) };
    }),
  };
}

let lent = []; // addresses made for the pictures of the match now showing

async function load(pack, file, made) {
  if (!file) return null;
  const image = new Image();
  try {
    if (pack.kept) made.push((image.src = URL.createObjectURL(await (await pack.read(file)).blob())));
    else image.src = urlOf(file);
    await image.decode();
    return image;
  } catch {
    return null;
  }
}

/** The pictures for a match, or null where there is none. */
export async function artFor(pack, model) {
  if (!pack) return null;
  const { minimap, players } = wanted(pack.manifest, model);
  const made = [];
  const get = (file) => load(pack, file, made);
  const [ground, ...faces] = await Promise.all([
    get(minimap?.file),
    ...players.map(async ({ face, bodies }) => ({ face: await get(face), bodies: await Promise.all(bodies.map(get)) })),
  ]);
  const release = () => {
    lent.forEach((url) => URL.revokeObjectURL(url));
    lent = made;
  };
  return { ground: ground && { image: ground, ...minimap }, players: faces, release };
}
