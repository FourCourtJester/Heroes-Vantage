// Builds src/model/cooldowns.js: how long each heroic ability takes to come back, and the
// talents that change it. A replay records when a heroic is used, not when it is ready again.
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
const ROUNDABOUT_CHANGES = { LucioSoundBarrierBossaNova: { LucioSoundBarrier: { seconds: -50 } } };

const ENTRY = /<(CTalent|CHero|CAbil\w*)(\s[^>]*?)?(\/>|>([\s\S]*?)<\/\1>)/g;
const BARELY = 5; // a pause shorter than this is only there to stop a double press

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

  const heroics = {};
  const usedBy = new Map(); // ability -> its heroic
  for (const [hero, { fields }] of CHero) {
    for (const { Talent, Tier } of fields.filter((f) => f.name === 'TalentTreeArray' && f.Talent)) {
      if (Tier !== (hero === 'Varian' ? '2' : '4') || hero === 'Tracer') continue;
      const ability = CTalent.get(Talent)?.fields.findLast((f) => f.name === 'Abil')?.value;
      if (ability) usedBy.set(ability, Talent);
      const { pause = 0, max = 0, use = 1, refill = 0, start = max } = costOf(ability);
      if (ROUNDABOUT[Talent]) heroics[Talent] = ROUNDABOUT[Talent];
      else if (max && use === max && refill) heroics[Talent] = [refill * max];
      else if (max && refill) heroics[Talent] = max > 1 ? [refill, max, start] : [refill];
      else if (pause >= BARELY) heroics[Talent] = [pause];
    }
  }

  const changes = {};
  for (const [talent, { fields }] of CTalent) {
    for (const change of fields.filter((f) => f.name === 'AbilityModificationArray').flatMap((f) => f.inside)) {
      const heroic = usedBy.get(within(change, 'Entry'));
      const by = number(within(change, 'Value'));
      const [, part, what] = /^Cost(?:\[0\])?\.(Cooldown|Charge)\.(\w+)$/.exec(within(change, 'Field') ?? '') ?? [];
      if (!heroic || !heroics[heroic] || !by || !['TimeUse', 'CountMax'].includes(what)) continue;
      const { max = 0, use = 1 } = costOf(within(change, 'Entry'));
      if (what === 'TimeUse' && (part === 'Charge') !== max > 0) continue; // the pause between charges
      const kind = what === 'TimeUse' ? 'seconds' : 'charges';
      const amount = what === 'TimeUse' && max && use === max ? by * max : by;
      // A heroic that changes its own ability is never without the change.
      if (talent === heroic && kind === 'seconds') heroics[heroic] = [heroics[heroic][0] + amount];
      else if (talent !== heroic) ((changes[talent] ??= {})[heroic] ??= {})[kind] = amount;
    }
  }
  return { heroics, changes: { ...changes, ...ROUNDABOUT_CHANGES } };
}

if (!process.argv[2]) throw new Error('Give the path of the unpacked game data.');
const root = process.argv[2];
const { heroics, changes } = build(existsSync(join(root, 'mods')) ? join(root, 'mods') : root);
const rows = (table, text) => Object.keys(table).sort().map((id) => `  ${id}: ${text(table[id])},`).join('\n');
const record = (o) => (typeof o === 'object' ? `{ ${Object.entries(o).map(([k, v]) => `${k}: ${record(v)}`).join(', ')} }` : o);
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

/** Talents that change how long a heroic takes, in seconds, or how many uses it holds. */
export const CHANGES = {
${rows(changes, record)}
};
`
);
console.log(`${Object.keys(heroics).length} heroics, ${Object.keys(changes).length} talents that change them`);
