// Takes the game's pictures out of your own copy of Heroes of the Storm, for the viewer to use:
// hero portraits, talent and ability icons, minimap signs, each battleground's minimap and art, and
// the typeface of the game's own screens.
//
//   node tools/extract_assets.mjs [game folder] [--out pack] [--also pattern] [--site-only] [--find pattern]
//
// The game folder is where the game is installed (the usual places are tried when it is left
// out), or a folder unpacked from it with CascView. Under WSL, a Windows path is fine. It needs
// two more packages, though an unpacked folder only needs the second:
//
//   npm install --no-save @jamiephan/casclib sharp
//
// --also takes every other picture whose name has the pattern in it, such as homescreenbackground.
//
// --find only takes the pictures whose name has the pattern in it, into found/ in the pack, for you
// to look at. The rest of the pack stays as it is.
//
// Everything goes into pack/, which git ignores. What the site shows of it is then made small and
// put into public/pack/, which is committed and published. To make only that again, from the pack
// you already have:
//
//   node tools/extract_assets.mjs --site-only
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readCatalog, wantedArt } from './extract/catalog.mjs';
import { readGoals } from './extract/goals.mjs';
import { readImage, writePng } from './extract/image.mjs';
import { idAmong, readMap } from './extract/maps.mjs';
import { publish, readSharp } from './extract/site.mjs';
import { asLocal, openSource } from './extract/source.mjs';

const USUAL = [
  'C:\\Program Files (x86)\\Heroes of the Storm',
  'C:\\Program Files\\Heroes of the Storm',
  'D:\\Heroes of the Storm',
  'D:\\Games\\Heroes of the Storm',
  '/Applications/Heroes of the Storm',
];
const VERSION = 1;
const SITE = fileURLToPath(new URL('../public/pack', import.meta.url));
// Metronic, as the game's fontstyles.stormstyle names it: for running text, and for headings.
const FONTS = { text: 'UI/Fonts/MetronicforBlizzard.otf', head: 'UI/Fonts/MetronicforBlizzard-Bold.otf' };
const LOGO = 'storm_heroeslogo.dds'; // the game's own, for the first page

export async function extract({ source, out, also = null, say = () => {} }) {
  const missing = new Map(); // what could not be had, and why
  const done = new Map(); // game path -> file in the pack
  const save = (file, bytes) => {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), bytes);
    return file;
  };

  /** Converts one picture, once, however many things use it. */
  async function take(reference) {
    const path = source.picture(reference);
    if (!path) {
      missing.set(reference, 'not in the game files');
      return null;
    }
    if (!done.has(path)) {
      let file = null;
      try {
        const bytes = await source.read(path);
        const png = path.endsWith('.png') ? bytes : writePng(readImage(bytes));
        file = save(`art/${basename(path).replace(/\.\w+$/, '')}.png`, png);
      } catch (error) {
        missing.set(reference, error.message);
      }
      done.set(path, file);
    }
    return done.get(path);
  }
  async function takeEach(wanted) {
    const got = {};
    for (const [name, reference] of Object.entries(wanted)) {
      const file = typeof reference === 'string' ? await take(reference) : null;
      if (file) got[name] = file;
    }
    return got;
  }

  say('Reading the game data');
  const art = wantedArt(await readCatalog(source));
  if (!Object.keys(art.heroes).length) {
    throw new Error('No heroes were found there. Point this at the game folder, or at the folder that holds "mods".');
  }
  const manifest = { version: VERSION, build: source.build ?? null, heroes: {}, units: {}, talents: {}, maps: {}, mapFiles: {}, titles: {}, fonts: {} };

  say(`Taking the pictures of ${Object.keys(art.heroes).length} heroes`);
  for (const [id, { talents, abilities, ...pictures }] of Object.entries(art.heroes)) {
    manifest.heroes[id] = { ...(await takeEach(pictures)), talents, abilities: [] };
    for (const { icon, ...ability } of abilities) {
      const file = await take(icon);
      if (file) manifest.heroes[id].abilities.push({ ...ability, icon: file });
    }
  }
  for (const [id, pictures] of Object.entries(art.units)) {
    const got = await takeEach(pictures);
    if (Object.keys(got).length) manifest.units[id] = got;
  }
  say(`Taking the icons of ${Object.keys(art.talents).length} talents`);
  for (const [id, { icon }] of Object.entries(art.talents)) {
    const file = await take(icon);
    if (file) manifest.talents[id] = file;
  }

  for (const [use, reference] of Object.entries(FONTS)) {
    const path = source.picture(reference);
    try {
      if (path) manifest.fonts[use] = save(`fonts/${basename(reference)}`, await source.read(path));
      else missing.set(reference, 'not in the game files');
    } catch (error) {
      missing.set(reference, error.message);
    }
  }

  const logo = await take(LOGO);
  if (logo) manifest.logo = logo;

  const goalsOf = await readGoals(source);
  const files = source.list(/\.(s2ma|stormmap)$/);
  say(`Looking for battlegrounds in ${files.length} files`);
  for (const path of files) {
    let bytes;
    let map;
    try {
      bytes = await source.read(path);
      map = readMap(bytes);
    } catch (error) {
      missing.set(path, error.message);
      continue;
    }
    if (!map) continue;
    const hash = createHash('sha256').update(bytes).digest('hex'); // what a replay calls the map by
    if (manifest.mapFiles[hash]) continue;
    const title = map.titles.enus ?? Object.values(map.titles)[0] ?? hash.slice(0, 8);
    const plain = title.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || hash.slice(0, 8);
    const key = manifest.maps[plain] ? `${plain}-${hash.slice(0, 8)}` : plain;
    const entry = { title, size: map.size };
    const id = idAmong(Object.keys(art.maps), map.words);
    if (id) entry.id = id;
    if (map.minimap) {
      const { left, top, scale } = map.place;
      const { width, height } = map.minimap;
      entry.minimap = { file: save(`maps/${key}/minimap.png`, writePng(map.minimap)), left, top, scale, width, height };
    }
    if (map.ground) entry.ground = save(`maps/${key}/ground.bin`, map.ground);
    if (map.preview) entry.preview = save(`maps/${key}/preview.png`, writePng(map.preview));
    if (map.select) entry.select = save(`maps/${key}/select.png`, map.select);
    const loading = art.maps[id] ?? map.loading;
    const own = loading && !source.picture(loading) && map.own(loading);
    const screen = own ? save(`maps/${key}/loading.png`, writePng(own)) : loading && (await take(loading));
    if (screen) entry.loading = screen;
    const goals = [];
    for (const picture of goalsOf(art.mapNames[id], id, title) ?? []) goals.push(picture && (await take(picture)));
    if (goals.some(Boolean)) entry.goals = goals;
    for (const problem of map.problems) missing.set(path, problem);
    manifest.maps[key] = entry;
    manifest.mapFiles[hash] = key;
    for (const name of Object.values(map.titles)) manifest.titles[name.toLowerCase()] ??= key;
  }

  if (also) {
    const more = source.list(/\.(dds|tga|png)$/).filter((path) => basename(path).includes(also.toLowerCase()));
    say(`Taking ${more.length} more pictures`);
    for (const path of more) await take(path);
  }

  const lines = [...missing].map(([what, why]) => `${what}: ${why}`).sort();
  save('missing.txt', `${lines.join('\n')}\n`);
  save('manifest.json', JSON.stringify(manifest)); // last, so half a pack is never used
  return { manifest, missing: lines, pictures: [...done.values()].filter(Boolean).length };
}

/** Converts just the pictures with something in their name, to have a look at them. */
async function find({ source, out, find: word }) {
  const folder = join(out, 'found');
  const paths = source.list(/\.(dds|tga|png)$/).filter((path) => basename(path).toLowerCase().includes(word.toLowerCase()));
  mkdirSync(folder, { recursive: true });
  let count = 0;
  for (const path of paths) {
    try {
      const bytes = await source.read(path);
      writeFileSync(join(folder, `${basename(path).replace(/\.\w+$/, '')}.png`), path.endsWith('.png') ? bytes : writePng(readImage(bytes)));
      count++;
    } catch (error) {
      console.log(`${path}: ${error.message}`);
    }
  }
  console.log(`\nDone: ${count} pictures with "${word}" in their name, in ${resolve(folder)}`);
}

function options(args) {
  const found = { out: 'pack', also: null, find: null, game: null, siteOnly: false };
  for (let i = 0; i < args.length; i++) {
    if (['--out', '--also', '--find'].includes(args[i])) {
      if (!args[i + 1]) throw new Error(`${args[i]} needs something after it`);
      found[args[i].slice(2)] = args[++i];
    } else if (args[i] === '--site-only') found.siteOnly = true;
    else if (args[i].startsWith('--')) throw new Error(`There is no option ${args[i]}`);
    else found.game = args[i];
  }
  return found;
}

async function forSite(pack, sharp) {
  const { files, bytes } = await publish({ pack, out: SITE, sharp });
  console.log(`For the site: ${files} files, ${(bytes / 1e6).toFixed(1)} MB, in ${SITE}`);
}

async function main() {
  const { game, out, also, find: word, siteOnly } = options(process.argv.slice(2));
  const sharp = word ? null : await readSharp(); // before the long part, in case it isn't there
  if (siteOnly) {
    if (!existsSync(join(out, 'manifest.json'))) throw new Error(`There is no pack in ${resolve(out)} yet. Run this without --site-only first.`);
    await forSite(out, sharp);
    return;
  }
  const folder = game ? asLocal(game) : USUAL.map((path) => asLocal(path)).find((path) => existsSync(path));
  if (!folder) throw new Error('The game is not in the usual places. Say where it is:\n\n  node tools/extract_assets.mjs "path to Heroes of the Storm"');
  const source = await openSource(folder);
  try {
    console.log(`Using ${source.about}: ${folder}`);
    if (word) return await find({ source, out, find: word });
    rmSync(join(out, 'manifest.json'), { force: true });
    const { manifest, missing, pictures } = await extract({ source, out, also, say: (text) => console.log(`${text}…`) });
    const maps = Object.values(manifest.maps);
    console.log(`\nDone: ${pictures} pictures, and ${maps.length} battlegrounds, ${maps.filter((m) => m.minimap).length} with a minimap, in ${resolve(out)}`);
    console.log(Object.keys(manifest.fonts).length === Object.keys(FONTS).length ? 'The typeface of the game is there too.' : 'The typeface of the game could not be had, so the viewer keeps its own.');
    if (missing.length) console.log(`${missing.length} things the game names could not be had, which is normal for a few; missing.txt there lists them.`);
    await forSite(out, sharp);
  } finally {
    source.close?.();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
