// Where the game's files come from: an installed game, or a folder already unpacked from one.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

export const USUAL = [
  'C:\\Program Files (x86)\\Heroes of the Storm',
  'C:\\Program Files\\Heroes of the Storm',
  'D:\\Heroes of the Storm',
  'D:\\Games\\Heroes of the Storm',
  '/Applications/Heroes of the Storm',
];

const WANTED = /\.(dds|tga|png|xml|otf|ogg|wav|s2ma|stormmap|stormlayout)$|\/assets\.txt$/;
const plain = (path) => path.replace(/[\\/:]+/g, '/').toLowerCase();

/** The files of the game by path, whichever way round its slashes go and whatever its capitals. */
export class Source {
  constructor(paths, read, about) {
    this.about = about;
    this.read = (path) => read(this.paths.get(path));
    this.paths = new Map();
    this.byName = new Map();
    for (const path of paths) {
      const key = plain(path);
      if (!WANTED.test(key) || this.paths.has(key)) continue;
      this.paths.set(key, path);
      const name = basename(key);
      if (!this.byName.has(name)) this.byName.set(name, []);
      this.byName.get(name).push(key);
    }
  }

  list(pattern) {
    return [...this.paths.keys()].filter((path) => pattern.test(path)).sort();
  }

  /** The picture, font or sound the game means by `reference`, such as Assets\Textures\name.dds, or null. */
  picture(reference) {
    const wanted = plain(reference);
    const found = this.byName.get(basename(wanted)) ?? this.byName.get(basename(wanted).replace(/\.\w+$/, '.png'));
    if (!found) return null;
    // The same name can also exist translated or for one brawl, so take the plain one first.
    const score = (path) => (path.includes('base.storm') ? 2 : 0) + (path.replace(/\.\w+$/, '').endsWith(wanted.replace(/\.\w+$/, '')) ? 1 : 0);
    return found.reduce((best, path) => (score(path) > score(best) ? path : best));
  }
}

function* walk(folder, inside = '') {
  for (const entry of readdirSync(join(folder, inside), { withFileTypes: true })) {
    const path = inside ? `${inside}/${entry.name}` : entry.name;
    if (entry.isDirectory()) yield* walk(folder, path);
    else yield path;
  }
}

/** A Windows path as Linux sees it under WSL, where C: is /mnt/c. Anything else is left alone. */
export function asLocal(path, platform = process.platform) {
  const drive = platform === 'linux' && /^([a-z]):[\\/]*(.*)$/i.exec(path);
  return drive ? `/mnt/${drive[1].toLowerCase()}/${drive[2].replace(/\\/g, '/')}` : path;
}

const isInstall = (folder) => existsSync(join(folder, '.build.info')) || existsSync(join(folder, 'HeroesData'));

/**
 * A stand-in for the game folder that the package can open. It insists on opening the game's few
 * small description files for writing, which fails if the game may only be read. So those files are
 * copied to a folder of our own, and the big ones are only linked to.
 */
export function standIn(game) {
  if (!existsSync(join(game, '.build.info'))) {
    throw new Error(`There is no .build.info in ${game}, so the game is not fully installed there. Point this at the folder that holds .build.info and HeroesData.`);
  }
  const folder = mkdtempSync(join(tmpdir(), 'heroes-'));
  const copy = (path) => {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), readFileSync(join(game, path)));
  };
  try {
    copy('.build.info');
    mkdirSync(join(folder, 'HeroesData'));
    for (const name of readdirSync(join(game, 'HeroesData'))) {
      const path = join('HeroesData', name);
      if (name.toLowerCase() !== 'config') symlinkSync(resolve(game, path), join(folder, path));
      else for (const file of walk(join(game, path))) copy(join(path, file));
    }
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    throw error;
  }
  return folder;
}

export async function openSource(folder) {
  if (!existsSync(folder)) throw new Error(`There is no folder ${folder}`);
  if (!isInstall(folder)) {
    return new Source(walk(folder), (path) => readFileSync(join(folder, path)), 'an unpacked copy');
  }
  let casclib;
  try {
    casclib = await import('@jamiephan/casclib');
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') {
      throw new Error(`The package that reads the installed game would not start here:\n  ${error.message}\n\nIt needs Ubuntu 24.04 or newer. On an older Linux or WSL, use the Docker command in the README.`);
    }
    throw new Error('Reading an installed game needs one more package. Run this first:\n\n  npm install --no-save @jamiephan/casclib');
  }
  const { Storage } = casclib.default ?? casclib;
  // Windows needs special rights to make links, and lets the package open the game as it is.
  const temporary = process.platform === 'win32' ? null : standIn(folder);
  const tidy = () => temporary && rmSync(temporary, { recursive: true, force: true });
  let storage;
  try {
    storage = await Storage.openAsync(temporary ?? folder);
  } catch (error) {
    tidy();
    throw error;
  }
  const paths = [];
  for (const { fileName } of storage.files('*')) paths.push(fileName);
  const { buildNumber } = storage.getProductInfo() ?? {};
  const source = new Source(paths, (path) => storage.readFileAsync(path), `the installed game, build ${buildNumber ?? 'unknown'}`);
  source.build = buildNumber ?? null;
  source.close = () => {
    storage.close();
    tidy();
  };
  return source;
}
