// Builds src/model/cooldowns.js: how long each ability takes to come back, and the talents that
// change it. A replay records when an ability is used, not when it is ready again.
//
//   node tools/build_heroics.mjs <game data>
//
// <game data> is an unpacked copy of the game's tables, such as a clone of
// https://github.com/jamiephan/HeroesOfTheStorm_Gamedata. Only numbers and names are taken.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { attributes, fieldsOf } from './extract/catalog.mjs';

// Heroics that set their cooldown in a roundabout way, by an effect once they are under way.
// Each figure is in the game's tables under the name given.
const ROUNDABOUT = {
  AlarakDeadlyChargeFirstHeroic: [45], // AlarakDeadlyChargeExecuteSetCooldown
  ChromieHeroicAbilitySlowingSands: [5], // on switching it off
  DVaBigShot: [6], // DVaPilotBigShot
  DVaBunnyHop: [70], // once it ends
  LucioHighFive: [25], // LucioHighFiveCooldownBehavior
  LucioSoundBarrier: [80], // $LucioSoundBarrierCooldown
  MalGanisCarrionSwarm: [100], // MalGanisCarrionSwarmCastCompleteModifyUnit
  VarianColossusSmash: [20], // $VarianColossusSmashCooldown
};
const ROUNDABOUT_CHANGES = {
  LucioSoundBarrierBossaNova: { LucioSoundBarrier: { seconds: -50 } },
  AmazonStaticElectricity: { AmazonLightningFury: { charges: 2 } },
  DehakaBrushstalkerApexPredator: { DehakaBrushstalker: { seconds: -120 } },
  DemonHunterVaultAcrobat: { DemonHunterVault: { charges: 2 } },
  MedivhPortalStablePortal: { MedivhPortalInstant: { seconds: -5 } },
  VarianBannersGloryToTheAlliance: {
    VarianBannerOfDalaran: { seconds: -12.5 }, VarianBannerOfIronforge: { seconds: -22.5 }, VarianBannerOfStormwind: { seconds: -12.5 },
  },
};

const ENTRY = /<(CTalent|CHero|CAbil\w*)(\s[^>]*?)?(\/>|>([\s\S]*?)<\/\1>)/g;
const BARELY = 5; // a heroic's pause shorter than this is only there to stop a double press
const SHORT = 1.5; // the same for the other abilities
const named = JSON.parse(readFileSync(new URL('../abilities.json', import.meta.url), 'utf8'));

function filesIn(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return /^(heroesmapmods|heroesbrawlmods)$/.test(entry.name) ? [] : filesIn(path);
    return /gamedata.*\.xml$/.test(path) ? [path] : [];
  });
}

function readTables(root) {
  const tables = { CTalent: new Map(), CHero: new Map(), CAbil: new Map(), constants: new Map() };
  for (const path of filesIn(root)) {
    const xml = readFileSync(path, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    for (const [, inner] of xml.matchAll(/<const (.*?)\/>/g)) {
      const { id, value } = attributes(inner);
      tables.constants.set(id, value);
    }
    for (const [, kind, inner, , body = ''] of xml.matchAll(ENTRY)) {
      const { id, parent } = attributes(inner);
      if (!id) continue;
      const table = tables[kind.startsWith('CAbil') ? 'CAbil' : kind];
      const entry = table.get(id) ?? { fields: [] };
      table.set(id, { parent: parent ?? entry.parent, fields: [...entry.fields, ...fieldsOf(body)] });
    }
  }
  return tables;
}

const within = (field, name) => field[name] ?? field.inside.findLast((f) => f.name === name)?.value;

function build(root) {
  const { CTalent, CHero, CAbil, constants } = readTables(root);
  const number = (value) => {
    const found = Number(constants.get(value) ?? value);
    return Number.isFinite(found) ? found : undefined;
  };

  /** What an ability costs in time: {pause, max, use, refill, start}. */
  const costOf = (id) => {
    const ability = CAbil.get(id);
    if (!ability) return {};
    const cost = ability.parent && ability.parent !== id ? costOf(ability.parent) : {};
    const set = (name, value) => value !== undefined && (cost[name] = number(value));
    for (const { inside } of ability.fields.filter((f) => f.name === 'Cost')) {
      for (const field of inside) {
        if (field.name === 'Cooldown') set('pause', within(field, 'TimeUse'));
        if (field.name !== 'Charge') continue;
        set('max', within(field, 'CountMax'));
        set('use', within(field, 'CountUse'));
        set('refill', within(field, 'TimeUse'));
        set('start', within(field, 'CountStart'));
      }
    }
    return cost;
  };

  const termsOf = (ability, least) => {
    const { pause = 0, max = 0, use = 1, refill = 0, start = max } = costOf(ability);
    if (max && use === max && refill) return [refill * max];
    if (max && refill) return max > 1 ? [refill, max, start] : [refill];
    return pause >= least ? [pause] : undefined;
  };

  const heroics = {};
  const usedBy = new Map(); // ability -> its heroic
  for (const [hero, { fields }] of CHero) {
    for (const { Talent, Tier } of fields.filter((f) => f.name === 'TalentTreeArray' && f.Talent)) {
      if (Tier !== (hero === 'Varian' ? '2' : '4') || hero === 'Tracer') continue;
      const ability = CTalent.get(Talent)?.fields.findLast((f) => f.name === 'Abil')?.value;
      if (ability) usedBy.set(ability, Talent);
      const terms = ROUNDABOUT[Talent] ?? termsOf(ability, BARELY);
      if (terms) heroics[Talent] = terms;
    }
  }

  const basics = {};
  for (const id of new Set(Object.values(named.heroes).flatMap(Object.keys))) {
    const terms = !usedBy.has(id) && termsOf(id, SHORT);
    if (terms) basics[id] = terms;
  }

  const changes = {};
  for (const [talent, { fields }] of CTalent) {
    for (const change of fields.filter((f) => f.name === 'AbilityModificationArray').flatMap((f) => f.inside)) {
      const entry = within(change, 'Entry');
      const changed = usedBy.get(entry) ?? entry; // by the name it is listed under
      const terms = heroics[changed] ?? basics[changed];
      const by = number(within(change, 'Value'));
      const [, part, what] = /^Cost(?:\[0\])?\.(Cooldown|Charge)\.(\w+)$/.exec(within(change, 'Field') ?? '') ?? [];
      if (!terms || !by || !['TimeUse', 'CountMax'].includes(what)) continue;
      const { max = 0, use = 1 } = costOf(entry);
      if (what === 'TimeUse' && (part === 'Charge') !== max > 0) continue; // the pause between charges
      const kind = what === 'TimeUse' ? 'seconds' : 'charges';
      const amount = what === 'TimeUse' && max && use === max ? by * max : by;
      // A heroic that changes its own ability is never without the change.
      if (talent === changed && kind === 'seconds') heroics[changed] = [heroics[changed][0] + amount];
      else if (talent !== changed) ((changes[talent] ??= {})[changed] ??= {})[kind] = amount;
    }
  }
  return { heroics, basics, changes: { ...changes, ...ROUNDABOUT_CHANGES } };
}

if (!process.argv[2]) throw new Error('Give the path of the unpacked game data.');
const root = process.argv[2];
const { heroics, basics, changes } = build(existsSync(join(root, 'mods')) ? join(root, 'mods') : root);
const keyed = (name) => (/^\w+$/.test(name) ? name : JSON.stringify(name));
const rows = (table, text) => Object.keys(table).sort().map((id) => `  ${keyed(id)}: ${text(table[id])},`).join('\n');
const record = (o) => (typeof o === 'object' ? `{ ${Object.entries(o).map(([k, v]) => `${keyed(k)}: ${record(v)}`).join(', ')} }` : o);
writeFileSync(
  new URL('../src/model/cooldowns.js', import.meta.url),
  `// Made by tools/build_heroics.mjs from the game's tables; run it again after a balance patch.

/**
 * Heroic abilities by the talent that brings them: [seconds until one use comes back, and, for
 * those that can be saved up, how many uses can be held and how many there are at first].
 * Those that are always at work, and so never need to come back, are not listed.
 */
export const COOLDOWNS = {
${rows(heroics, (row) => `[${row.join(', ')}]`)}
};

/** The same for the other abilities, by their own name. */
export const BASICS = {
${rows(basics, (row) => `[${row.join(', ')}]`)}
};

/** Talents that change how long an ability takes, in seconds, or how many uses it holds. */
export const CHANGES = {
${rows(changes, record)}
};
`
);
console.log(`${Object.keys(heroics).length} heroics, ${Object.keys(basics).length} other abilities, ${Object.keys(changes).length} talents that change them`);
