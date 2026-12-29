// Pictures, walls and lettering from the game, as tools/extract_assets.mjs takes them. They come
// with the page, from public/pack/. A page without them has its own drawings to fall back on, and
// a viewer can hand over a pack/ folder there: what is needed of it is kept in their browser.
import { VIKINGS } from './model/units.js';

const VERSION = 1;
const HOME = new URL(/* @vite-ignore */ '../pack/', import.meta.url);
const SHELF = 'pack'; // where a folder handed over is kept
const PAINTING_WIDTH = 1600;
const VIKING_UNITS = Object.fromEntries(Object.entries(VIKINGS).map(([type, label]) => [label, type]));

const urlOf = (file) => new URL(file, HOME).href;
const usable = (manifest) => (manifest?.version === VERSION ? manifest : null);

/** The pack beside this page, or else the folder the viewer handed over. Null without either. */
export async function openPack() {
  try {
    const read = async (file) => {
      const response = await fetch(urlOf(file), { cache: 'no-cache' });
      return response.ok ? response : null;
    };
    const manifest = usable(await (await read('manifest.json'))?.json());
    if (manifest) {
      self.caches?.delete(SHELF).catch(() => {}); // one handed over earlier only takes up room now
      return { manifest, kept: false, read };
    }
  } catch {
    // There is none, or the page is offline.
  }
  try {
    const shelf = (await self.caches?.has(SHELF)) && (await caches.open(SHELF));
    const kept = shelf && (await shelf.match(urlOf('manifest.json')));
    const manifest = kept && usable(await kept.json());
    return manifest ? { manifest, kept: true, read: (file) => shelf.match(urlOf(file)) } : null;
  } catch {
    return null; // some private windows keep nothing
  }
}

const faceOf = (unit) => unit?.portrait ?? unit?.icon ?? null;
const mishaOf = (units) => units.RexxarMisha?.portrait ?? null; // her icon is that of an ability

/** The icon of a heroic, by the name the model gives it: that of a talent, or for Tracer an ability. */
const heroicIcon = ({ talents, heroes }, name) =>
  talents?.[name] ?? heroes.Tracer?.abilities?.find((a) => a.id === name)?.icon ?? null;
const abilityIcon = ({ talents, heroes }, heroId, id, talent) =>
  heroes[heroId]?.abilities?.find((a) => a.id === id)?.icon ?? talents?.[talent] ?? null;
const heroicsOf = ([id, { talents = [] }]) =>
  id === 'Tracer' ? ['TracerPulseBomb'] : talents.filter(([, tier]) => tier === (id === 'Varian' ? 2 : 4)).map(([name]) => name);

/** Every file the viewer has a use for, which is far less than a pack holds. */
export function useful(manifest) {
  const { heroes, units, maps, talents = {}, fonts = {} } = manifest; // a pack made before fonts were taken has none
  const files = [
    ...Object.values(heroes).map((hero) => hero.portrait),
    ...Object.values(heroes).flatMap(({ abilities = [] }) => abilities.map((a) => a.icon)),
    ...Object.values(talents).flat(),
    ...Object.entries(heroes).flatMap(heroicsOf).map((name) => heroicIcon(manifest, name)),
    ...Object.values(VIKING_UNITS).map((type) => faceOf(units[type])),
    mishaOf(units),
    ...Object.values(maps).flatMap((place) => [place.minimap?.file, place.ground, place.loading]),
    ...Object.values(fonts),
  ];
  return [...new Set(files.filter(Boolean))];
}

/**
 * Paintings are far larger than any screen needs, and there is one for every battleground, so
 * smaller copies are kept. One that can't be copied is left out: nothing depends on it.
 */
async function keepPaintings(files, put) {
  const next = files.values();
  const copy = async () => {
    for (const [name, file] of next) {
      try {
        const image = await createImageBitmap(file, { resizeWidth: PAINTING_WIDTH, resizeQuality: 'high' });
        const canvas = new OffscreenCanvas(image.width, image.height);
        canvas.getContext('2d').drawImage(image, 0, 0);
        image.close();
        await put(name, await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.82 }));
      } catch (error) {
        console.error(error);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, copy)); // a few at a time, as each is big once opened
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
    const paintings = new Set(Object.values(manifest.maps).map((place) => place.loading));
    const found = useful(manifest).filter((file) => byPath.has(folder + file)).map((file) => [file, byPath.get(folder + file)]);
    await Promise.all(found.filter(([file]) => !paintings.has(file)).map(([file, from]) => put(file, from)));
    await keepPaintings(found.filter(([file]) => paintings.has(file)), put);
    await put('manifest.json', byPath.get(path)); // last, so that half a pack does not count
    return true;
  }
  return false;
}

export const dropPack = () => caches.delete(SHELF);

// Metronic, the typeface of the game. The styles and the map ask for it first, and get Saira
// whenever it isn't here, or for a letter it hasn't got.
const WEIGHTS = { text: '100 500', head: '600 900' };
let lettering = [];

/** Writes everything in the game's typeface if the pack has it, or else in the viewer's own. */
export async function letterFrom(pack) {
  const faces = await Promise.all(
    Object.entries(WEIGHTS).map(async ([use, weight]) => {
      const file = pack?.manifest.fonts?.[use];
      try {
        const bytes = file && (await (await pack.read(file))?.arrayBuffer());
        return bytes ? await new FontFace('Heroes Metronic', bytes, { weight }).load() : null;
      } catch (error) {
        console.error(error); // a font that can't be read is no reason to do without the pictures
        return null;
      }
    })
  );
  for (const face of lettering) document.fonts.delete(face);
  lettering = faces.every(Boolean) ? faces : []; // one without the other would be a jumble
  for (const face of lettering) document.fonts.add(face);
}

/** The battleground a match was played on: the exact file, or else today's one of that name. */
const placeOf = (manifest, { title, file }) => manifest.maps[manifest.mapFiles[file] ?? manifest.titles[title.toLowerCase()]];

/** A battleground's walls as {bytes, size: {w, h}}, for buildModel, or null. */
export async function groundFor(pack, map) {
  const { ground: file, size: [w, h] = [] } = (pack && placeOf(pack.manifest, map)) ?? {};
  const found = file && (await pack.read(file).catch(() => null));
  return found ? { bytes: new Uint8Array(await found.arrayBuffer()), size: { w, h } } : null;
}

/** The files a match needs: a face for each hero and body, their abilities and talents, and the ground. */
export function wanted(manifest, { map, players, casts = [], abilities = {} }) {
  const used = players.map(() => new Set());
  for (const { by, ability } of casts) if (ability) used[by[0]].add(ability);
  return {
    minimap: placeOf(manifest, map)?.minimap ?? null,
    misha: players.some((p) => p.heroId === 'Rexxar') ? mishaOf(manifest.units) : null,
    players: players.map(({ heroId, bodies, heroic, talents = [] }, i) => {
      const face = manifest.heroes[heroId]?.portrait ?? null;
      const own = ({ label }) => faceOf(manifest.units[VIKING_UNITS[label]]);
      return {
        face,
        bodies: bodies.map((body) => own(body) ?? (body.label ? null : face)),
        heroic: heroic ? heroicIcon(manifest, heroic.name) : null,
        abilities: Object.fromEntries([...used[i]].map((id) => [id, abilityIcon(manifest, heroId, id, abilities[id])])),
        talents: Object.fromEntries(talents.map(({ name }) => [name, manifest.talents?.[name] ?? null])),
      };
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

/** The painting the game shows while a battleground loads, as {image, release}, or null. */
export async function paintingFor(pack, map) {
  const made = [];
  const image = pack && (await load(pack, placeOf(pack.manifest, map)?.loading, made));
  return image && { image, release: () => made.forEach((url) => URL.revokeObjectURL(url)) };
}

// Those of the game's paintings that suit a first page: a scene, with no writing in it.
const FRONT = ['alterac-pass', 'braxis-holdout', 'volskaya-foundry', 'warhead-junction'];

/** One of them for the first page, another on another visit. Null without any. */
export async function frontFor(pack) {
  const files = FRONT.map((key) => pack?.manifest.maps[key]?.loading).filter(Boolean);
  const image = await load(pack, files[Math.floor(Math.random() * files.length)], []);
  return image?.src ?? null;
}

/** The pictures for a match, or null where there is none. */
export async function artFor(pack, model) {
  if (!pack) return null;
  const { minimap, misha, players } = wanted(pack.manifest, model);
  const made = [];
  const get = (file) => load(pack, file, made);
  const named = async (files) => Object.fromEntries(await Promise.all(Object.entries(files).map(async ([id, file]) => [id, await get(file)])));
  const [ground, bear, ...faces] = await Promise.all([
    get(minimap?.file),
    get(misha),
    ...players.map(async ({ face, bodies, heroic, abilities, talents }) => ({
      face: await get(face), bodies: await Promise.all(bodies.map(get)), heroic: await get(heroic),
      abilities: await named(abilities), talents: await named(talents),
    })),
  ]);
  const release = () => {
    lent.forEach((url) => URL.revokeObjectURL(url));
    lent = made;
  };
  return { ground: ground && { image: ground, ...minimap }, misha: bear, players: faces, release };
}
