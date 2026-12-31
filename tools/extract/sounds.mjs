// The sounds the viewer plays: which files of the game they are, and making them small.
import { execFile } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import { EFFECTS, MUSIC, PIECES, spoken } from '../../src/model/cues.js';
import { attributes } from './catalog.mjs';

const run = promisify(execFile);

/** The pieces by the ends of their names in the game. The Garden's are by day and by night, and a level may be written LVL_1, LVL_01 or LVL01. */
const ENDS = { intro: '_Intro', one: '(_Day)?_LVL_?0?1', ten: '(_Day)?_LVL_?10', twenty: '(_Day)?_LVL_?20' };

/** What the game's lists say of its music: the files of each soundtrack, by its name. */
export async function readMusic(source) {
  const tracks = new Map(); // soundtrack -> sound
  const sounds = new Map(); // sound -> files
  for (const path of source.list(/\/gamedata\/.*\.xml$/)) {
    const xml = (await source.read(path)).toString('utf8');
    for (const [, head, body] of xml.matchAll(/<CSoundtrack\s([^>]*[^/])>(.*?)<\/CSoundtrack>/gs)) {
      const sound = /<MasterLayer\s[^>]*Sound="([^"]+)"/.exec(body)?.[1];
      if (sound) tracks.set(attributes(head).id, sound);
    }
    for (const [, head, body] of xml.matchAll(/<CSound\s([^>]*[^/])>(.*?)<\/CSound>/gs)) {
      const { id } = attributes(head);
      if (!id?.startsWith('MX_')) continue;
      const files = [...body.matchAll(/<(?:AssetArray|File)\s[^>]*(?:File|value)="([^"]+\.\w+)"/g)].map((m) => m[1]);
      if (files.length) sounds.set(id, files);
    }
  }
  return new Map([...tracks].flatMap(([track, sound]) => (sounds.has(sound) ? [[track, sounds.get(sound)]] : [])));
}

/** The files of the pieces of a battleground's music, no more than `variants` of each. */
export function piecesOf(music, name, variants) {
  return Object.fromEntries(PIECES.map((piece) => {
    const wanted = new RegExp(`^MX_${name}${ENDS[piece]}$`, 'i');
    const track = [...music.keys()].find((id) => wanted.test(id));
    return [piece, [...new Set(music.get(track) ?? [])].slice(0, variants)];
  }));
}

/** Where a sound may be by its name: of the lines in English first, then in whatever languages the game has here. */
function placesOf(source, name) {
  const found = ['ogg', 'wav'].flatMap((type) => source.byName.get(`${name.toLowerCase()}.${type}`) ?? []);
  return [...found].sort((a, b) => b.includes('enus.') - a.includes('enus.'));
}

/** The first of `paths` that can be had. The game lists the files of every language, and holds those of one or two. */
async function firstOf(source, paths) {
  for (const path of paths) {
    try {
      const data = await source.read(path);
      if (data?.length) return data;
    } catch { /* not installed */ }
  }
  return null;
}

/** Makes a small mp3, which every browser plays, of any sound. */
export async function shrink(data, to, { voice }) {
  const raw = `${to}.raw`;
  writeFileSync(raw, data);
  try {
    const size = voice ? ['-ac', '1', '-b:a', '64k'] : ['-ac', '2', '-b:a', '96k'];
    await run(await ffmpeg(), ['-v', 'error', '-y', '-i', raw, '-vn', '-map_metadata', '-1', '-ar', '44100', ...size, to]);
  } finally {
    rmSync(raw, { force: true });
  }
}

/** How loud a sound is as a whole, in LUFS, or null. The page evens the music out by it. */
export async function loudnessOf(path) {
  const { stderr } = await run(await ffmpeg(), ['-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-']);
  const loudness = Number(/^\s*I:\s*(-?[\d.]+) LUFS/m.exec(stderr)?.[1] ?? NaN);
  return Number.isFinite(loudness) ? loudness : null;
}

/** The program that makes them small: the package's, or else the computer's own. */
const ffmpeg = () => import('ffmpeg-static').then((it) => it.default, () => 'ffmpeg');

export async function checkFfmpeg() {
  await run(await ffmpeg(), ['-version']).catch(() => {
    throw new Error('Making the sounds small needs a package. Run this first:\n\n  npm install --no-save @jamiephan/casclib ffmpeg-static');
  });
}

/** Takes the sounds out of `source` into the folder `out`, with a manifest.json that says what they are. */
export async function takeSounds({ source, out, variants = 2, say = () => {}, encode = shrink, measure = loudnessOf }) {
  say('Reading the lists');
  const music = await readMusic(source);
  const jobs = new Map(); // the file made -> {paths, folder, uses: what to do with its name}
  const missing = [];
  const manifest = { version: 1, build: source.build ?? null, music: {}, loudness: {}, lines: {}, effects: {} };

  const want = (name, paths, folder, use) => {
    if (!paths.length) return missing.push(name);
    const file = `${folder}/${basename(name).replace(/\.\w+$/, '').toLowerCase()}.mp3`;
    if (!jobs.has(file)) jobs.set(file, { name, paths, folder, uses: [] });
    jobs.get(file).uses.push(use);
  };
  for (const [map, name] of Object.entries(MUSIC)) {
    const pieces = piecesOf(music, name, variants);
    for (const [piece, files] of Object.entries(pieces)) {
      if (!files.length) missing.push(`${map}, ${piece}`);
      for (const reference of files) {
        const file = reference.replace(/\\/g, '/');
        const path = source.picture(file);
        want(file, path ? [path] : [], 'music', (made) => ((manifest.music[map] ??= {})[piece] ??= []).push(made));
      }
    }
  }
  for (const line of spoken()) want(line, placesOf(source, line), 'voice', (made) => (manifest.lines[line] = made));
  for (const [what, names] of Object.entries(EFFECTS)) {
    for (const name of names) want(name, placesOf(source, name), 'effects', (made) => (manifest.effects[what] ??= []).push(made));
  }

  for (const folder of ['music', 'voice', 'effects']) {
    rmSync(join(out, folder), { recursive: true, force: true });
    mkdirSync(join(out, folder), { recursive: true });
  }
  rmSync(join(out, 'manifest.json'), { force: true });
  say(`Taking ${jobs.size} sounds`);
  const left = [...jobs];
  const made = new Set();
  const loudness = new Map();
  let bytes = 0;
  const work = async () => {
    for (let job = left.shift(); job; job = left.shift()) {
      const [file, { name, paths, folder }] = job;
      const data = await firstOf(source, paths);
      if (!data) {
        missing.push(name);
        continue;
      }
      await encode(data, join(out, file), { voice: folder === 'voice' });
      bytes += statSync(join(out, file)).size;
      if (folder === 'music') loudness.set(file, await measure(join(out, file)));
      made.add(file);
      if (made.size % 25 === 0) say(`${made.size} of ${jobs.size}`);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, work));
  // In the order they were asked for, whichever was done first.
  for (const [file, { uses }] of jobs) {
    if (!made.has(file)) continue;
    uses.forEach((use) => use(file));
    if (loudness.get(file) != null) manifest.loudness[file] = loudness.get(file);
  }
  writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);
  const count = (folder) => [...made].filter((file) => file.startsWith(folder)).length;
  return { manifest, missing, bytes, music: count('music'), voice: count('voice'), effects: count('effects') };
}
