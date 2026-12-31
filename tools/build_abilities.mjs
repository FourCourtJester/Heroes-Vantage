// Builds abilities.json: which number stands for which ability, build by build. A replay names
// the abilities used by number only, and the numbers move with every patch.
//
//   node tools/build_abilities.mjs <build>=<game data> [<build>=<game data> ...]
//
// <build> is the last part of the game's version, such as 98858, and <game data> an unpacked
// copy of the game's tables from that build, such as a clone of
// https://github.com/jamiephan/HeroesOfTheStorm_Gamedata. Builds already in the file are kept.
// Only names and numbers are taken.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { attributes, readCatalog } from './extract/catalog.mjs';
import { openSource } from './extract/source.mjs';
import { EARNED } from '../src/model/constants.js';

const FILE = new URL('../abilities.json', import.meta.url);

// The game numbers abilities in the order its tables first mention them, defined yet or not.
// These are the places that count as a mention, besides an ability's own entry and its parent.
const MENTIONS = {
  Abil: ['value', 'Link'], LayoutButtons: ['AbilCmd', 'SubmenuAbilState'], Buttons: ['AbilCmd', 'SubmenuAbilState'],
  AbilArray: ['Link'], Cost: ['Abil'], AbilLinkDisableArray: ['value'], AbilLinkEnableArray: ['value'],
  HeroAbilArray: ['Abil'], HeroicAbilArray: ['Abil'], AbilSoundArray: ['AbilCmd'], AbilLink: ['value'],
  ParentAbil: ['value'], Ability: ['value'], LevelScalingArray: ['Ability'], AbilityModificationArray: ['ModifyAbil'],
  AbilCmd: ['value', 'Abil'],
};
// The figures the tables fall short of what replays show, from the first ability on and again
// after Samuro. Found by comparing with replays of 14 builds; the reason is not known. The second
// changed when Samuro's own table did, so it goes by that.
const BEFORE = 17;
const AFTER_SAMURO = (samuro) => ((samuro.match(/<HeroAbilArray Abil=/g) ?? []).length > 7 ? 10 : 8);

function* mentions(xml) {
  for (const [, kind, inner] of xml.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\w+)((?:\s+[\w:]+="[^"]*")+)\s*\/?>/g)) {
    const a = attributes(inner);
    if (kind.startsWith('CAbil')) yield* [a.id, a.parent];
    else if (kind.startsWith('CActor')) yield kind === 'CActorQuad' ? null : a.abil;
    else if (a.Reference?.startsWith('Abil,')) yield a.Reference.split(',')[1];
    else for (const field of MENTIONS[kind] ?? []) yield a[field]?.split(',')[0];
  }
}

/** The tables in the order the game reads them. */
function* tables(source) {
  const read = (path) => source.read(path).toString();
  const find = (path) => source.list(/\.xml$/).find((p) => p === path || p.endsWith(`/${path}`));
  const listed = function* (mod) {
    const index = find(`${mod}/base.stormdata/gamedata.xml`);
    if (!index) return;
    for (const [, path] of read(index).matchAll(/<Catalog path="([^"]+)"/g)) {
      const file = find(`${mod}/base.stormdata/${path.replace(/\\/g, '/').toLowerCase()}`);
      if (file) yield file;
    }
  };
  for (const mod of ['core.stormmod', 'heroesdata.stormmod']) {
    yield* source.list(new RegExp(`(^|/)${mod}/base\\.stormdata/gamedata/[^/]+\\.xml$`));
    yield* listed(mod);
  }
  const includes = read(find('heroesdata.stormmod/base.stormdata/includes.xml'));
  for (const [, mod] of includes.matchAll(/<Path value="Mods[\\/]([^"]+)"/gi)) yield* listed(mod.replace(/\\/g, '/').toLowerCase());
}

/** What the tables say of a build: ability -> its number in replays, and ability -> its kind. */
function readBuild(source) {
  const numbers = new Map();
  const kinds = new Map();
  let next = BEFORE;
  for (const path of tables(source)) {
    const xml = source.read(path).toString();
    for (const id of mentions(xml)) if (id && !numbers.has(id)) numbers.set(id, next++);
    if (path.endsWith('/samurodata.xml')) next += AFTER_SAMURO(xml);
    for (const [, kind, inner] of xml.matchAll(/<CAbil(\w+)((?:\s+\w+="[^"]*")+)/g)) kinds.set(attributes(inner).id, kind);
  }
  // Replays have these two the other way round since 2.55, for no reason the tables show.
  const [ray, self] = ['AurielRayOfHeaven', 'AurielResurrectSelf'].map((id) => numbers.get(id));
  if (self === ray + 1) numbers.set('AurielRayOfHeaven', self).set('AurielResurrectSelf', ray);
  return { numbers, kinds };
}

if (process.argv.length < 3) throw new Error('Give the builds and where their game data is.');
const listOf = (list) => (Array.isArray(list) ? list : known.builds[list]);
const known = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { heroes: {}, talents: {}, heroics: {}, builds: {} };
const ids = Object.values(known.heroes).flatMap(Object.keys);
const byBuild = new Map(Object.entries(known.builds).map(([build, list]) => [build, new Map(ids.map((id, i) => [id, listOf(list)[i]]))]));

for (const given of process.argv.slice(2)) {
  const [build, folder] = given.split(/=(.*)/s);
  const source = await openSource(folder);
  const catalog = await readCatalog(source);
  const { numbers, kinds } = readBuild(source);
  for (const hero of catalog.ids('CHero')) {
    const has = (id) => {
      if (/(Cancel|Deactivate)$/.test(id)) return; // not worth a word when they are used
      if (kinds.has(id) && numbers.has(id)) (known.heroes[hero] ??= {})[id] = kinds.get(id);
    };
    const own = new Set(catalog.all('CHero', hero, 'HeroAbilArray').map(({ Abil }) => Abil));
    own.forEach(has);
    for (const [id, { hero: whose }] of Object.entries(EARNED)) if (whose === hero) has(id);
    for (const { Talent, Tier } of catalog.all('CHero', hero, 'TalentTreeArray')) {
      const id = catalog.value('CTalent', Talent, 'Active') === '1' && catalog.value('CTalent', Talent, 'Abil');
      if (!id) continue;
      if (Tier === (hero === 'Varian' ? '2' : '4')) known.heroics[Talent] = [...new Set([...(known.heroics[Talent] ?? []), id])];
      if (own.has(id)) continue;
      has(id);
      if (known.heroes[hero]?.[id]) known.talents[id] = Talent;
    }
  }
  byBuild.set(build, numbers);
}

// In builds whose tables aren't at hand either.
for (const numbers of byBuild.values()) {
  for (const [id, { before }] of Object.entries(EARNED)) {
    if (!numbers.get(id) && numbers.get(before)) numbers.set(id, numbers.get(before) - 1);
  }
}

const all = Object.values(known.heroes).flatMap(Object.keys);
const written = new Map(); // the same numbers as an earlier version's are given as that version
const builds = [...byBuild].sort(([a], [b]) => a - b).map(([build, numbers]) => {
  const list = JSON.stringify(all.map((id) => numbers.get(id) ?? 0));
  const same = written.get(list);
  if (!same) written.set(list, build);
  return `"${build}":${same ?? list}`;
});
const parts = ['heroes', 'talents', 'heroics'].map((part) => `"${part}":${JSON.stringify(known[part])}`);
writeFileSync(FILE, `{${parts.join(',\n')},\n"builds":{\n${builds.join(',\n')}\n}}\n`);
