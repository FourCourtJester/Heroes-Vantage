// The three pictures beside what the game tells of a battleground while it loads. Each of its
// loading screens has a layout of its own, which names them.
import { basename } from 'node:path';

// What the game's files call a battleground where that is not its name.
const ALIAS = { alteracpass: 'alteracvalley', industrialdistrict: 'volskayavillage', trialgrounds: 'volskayaarena', warheadjunction: 'warhead' };

const plain = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

/** The pictures of one loading screen in the order of its three texts, and whose texts those are. */
export function readLayout(text) {
  const pictures = [null, null, null];
  let name = null;
  for (const part of text.split(/(?=<Frame type="Frame" name="MapObjective\d")/)) {
    const place = part.match(/^<Frame type="Frame" name="MapObjective([1-3])"/)?.[1];
    if (!place) continue;
    pictures[place - 1] = part.match(/name="Icon"[^]*?<Texture val="([^"]+)"/)?.[1] ?? null;
    name ??= part.match(/UI\/MapLoadingScreen\/(\w+)\/Title/)?.[1] ?? null;
  }
  return { name, pictures };
}

/** Finds the pictures of a battleground by any of its names: `goals('CursedHollow', 'Cursed Hollow')`. */
export async function readGoals(source) {
  const assets = new Map(); // what a layout calls @UI/name
  for (const path of source.list(/\/gamedata\/assets\.txt$/)) {
    for (const [, name, file] of (await source.read(path)).toString('utf8').matchAll(/^([^=\r\n]+)=([^\r\n]+)/gm)) assets.set(name.toLowerCase(), file);
  }
  /** For a battleground whose layout is not there: pictures named after it. */
  const pictures = source.list(/loadscreen[^/]*icon_?0?[1-3]\.dds$/);
  const named = (name) => {
    const files = [1, 2, 3].map((n) => pictures.find((path) => plain(basename(path)).includes(name) && new RegExp(`${n}\\.dds$`).test(path)) ?? null);
    return files.some(Boolean) ? files : null;
  };

  const [byFile, byText] = [new Map(), new Map()];
  for (const path of source.list(/loading[^/]*\.stormlayout$/)) {
    const { name, pictures } = readLayout((await source.read(path)).toString('utf8'));
    const files = pictures.map((picture) => (picture?.startsWith('@') ? assets.get(picture.slice(1).toLowerCase()) ?? null : picture));
    if (!files.some(Boolean)) continue;
    byFile.set(plain(basename(path, '.stormlayout')).replace(/^loading|loading$/, ''), files);
    if (name && !byText.has(plain(name))) byText.set(plain(name), files);
  }
  return (...names) => {
    const wanted = names.filter(Boolean).map((name) => plain(basename(name))).map((name) => ALIAS[name] ?? name);
    for (const find of [(name) => byFile.get(name) ?? byText.get(name), named]) {
      const files = wanted.map(find).find(Boolean);
      if (files) return files;
    }
    return null;
  };
}
