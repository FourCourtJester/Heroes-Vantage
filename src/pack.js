// Pictures, walls and lettering from the game, as tools/extract_assets.mjs takes them. They come
// with the page, from public/pack/. A page without them has its own drawings to fall back on.
import { VIKINGS } from './model/units.js';

const VERSION = 1;
const HOME = new URL(/* @vite-ignore */ '../pack/', import.meta.url);
const VIKING_UNITS = Object.fromEntries(Object.entries(VIKINGS).map(([type, label]) => [label, type]));

const urlOf = (file) => new URL(file, HOME).href;

/** The pack beside this page, or null. */
export async function openPack() {
  const read = async (file) => {
    const response = await fetch(urlOf(file), { cache: 'no-cache' });
    return response.ok ? response : null;
  };
  try {
    const manifest = await (await read('manifest.json'))?.json();
    return manifest?.version === VERSION ? { manifest, read } : null;
  } catch {
    return null; // there is none, or the page is offline
  }
}

const faceOf = (unit) => unit?.portrait ?? unit?.icon ?? null;
const mishaOf = (units) => units.RexxarMisha?.portrait ?? null; // her icon is that of an ability

/** The icon of a heroic, by the name the model gives it: that of a talent, or for Tracer an ability. */
const heroicIcon = ({ talents, heroes }, name) =>
  talents?.[name] ?? heroes.Tracer?.abilities?.find((a) => a.id === name)?.icon ?? null;
const abilityIcon = ({ talents, heroes, vehicles }, heroId, id, talent) =>
  heroes[heroId]?.abilities?.find((a) => a.id === id)?.icon ?? talents?.[talent] ?? vehicles?.[id] ?? null;
const heroicsOf = ([id, { talents = [] }]) =>
  id === 'Tracer' ? ['TracerPulseBomb'] : talents.filter(([, tier]) => tier === (id === 'Varian' ? 2 : 4)).map(([name]) => name);

/** Every file the viewer has a use for, which is far less than a pack holds. */
export function useful(manifest) {
  const { heroes, units, maps, talents = {}, vehicles = {}, fonts = {} } = manifest; // an older pack lacks the last ones
  const files = [
    ...Object.values(heroes).map((hero) => hero.portrait),
    ...Object.values(heroes).flatMap(({ abilities = [] }) => abilities.map((a) => a.icon)),
    ...Object.values(talents).flat(),
    ...Object.values(vehicles),
    ...Object.entries(heroes).flatMap(heroicsOf).map((name) => heroicIcon(manifest, name)),
    ...Object.values(VIKING_UNITS).map((type) => faceOf(units[type])),
    mishaOf(units),
    ...Object.values(maps).flatMap((place) => [place.minimap?.file, place.ground, place.loading, ...(place.goals ?? [])]),
    manifest.logo,
    ...Object.values(fonts),
  ];
  return [...new Set(files.filter(Boolean))];
}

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
  // Whatever the hero comes with has a place on the panel, used or not.
  const used = players.map(({ heroId }) => new Set(manifest.heroes[heroId]?.abilities?.filter((a) => !a.heroic).map((a) => a.id)));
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

async function load(file) {
  if (!file) return null;
  const image = new Image();
  image.src = urlOf(file);
  return image.decode().then(() => image, () => null);
}

/** The painting the game shows while a battleground loads, or null. */
export const paintingFor = async (pack, map) => load(pack && placeOf(pack.manifest, map)?.loading);

/** The pictures that go with what the game tells of a battleground, or an empty list. */
export const goalPictures = (pack, map) => ((pack && placeOf(pack.manifest, map)?.goals) ?? []).map((file) => file && urlOf(file));

// Those of the game's paintings that suit a first page: a scene, with no writing in it.
const FRONT = ['alterac-pass', 'braxis-holdout', 'volskaya-foundry', 'warhead-junction'];

/** One of them for the first page, another on another visit. Null without any. */
export async function frontFor(pack) {
  const files = FRONT.map((key) => pack?.manifest.maps[key]?.loading).filter(Boolean);
  const image = await load(files[Math.floor(Math.random() * files.length)]);
  return image?.src ?? null;
}

/** The pictures for a match, or null where there is none. */
export async function artFor(pack, model) {
  if (!pack) return null;
  const { minimap, misha, players } = wanted(pack.manifest, model);
  const named = async (files) => Object.fromEntries(await Promise.all(Object.entries(files).map(async ([id, file]) => [id, await load(file)])));
  const [ground, painting, bear, ...faces] = await Promise.all([
    load(minimap?.file),
    paintingFor(pack, model.map),
    load(misha),
    ...players.map(async ({ face, bodies, heroic, abilities, talents }) => ({
      face: await load(face), bodies: await Promise.all(bodies.map(load)), heroic: await load(heroic),
      abilities: await named(abilities), talents: await named(talents),
    })),
  ]);
  return { ground: ground && { image: ground, ...minimap }, painting, misha: bear, players: faces };
}
