// Where the game's files come from: an installed game, or a folder already unpacked from one.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

const WANTED = /\.(dds|tga|png|xml|s2ma|stormmap)$/;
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

  /** The picture the game means by `reference`, such as Assets\Textures\name.dds, or null. */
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
      throw new Error(`The package that reads the installed game would not start here:\n  ${error.message}\n\nOn Linux or WSL older than Ubuntu 24.04 it has to be built, which takes Node 26. The README says how.`);
    }
    throw new Error('Reading an installed game needs one more package. Run this first:\n\n  npm install --no-save @jamiephan/casclib');
  }
  const { Storage } = casclib.default ?? casclib;
  const storage = await Storage.openAsync(folder);
  const paths = [];
  for (const { fileName } of storage.files('*')) paths.push(fileName);
  const { buildNumber } = storage.getProductInfo() ?? {};
  const source = new Source(paths, (path) => storage.readFileAsync(path), `the installed game, build ${buildNumber ?? 'unknown'}`);
  source.build = buildNumber ?? null;
  source.close = () => storage.close();
  return source;
}
