// Reads the game's own tables to learn which picture belongs to which hero, unit, talent and map.
import { ABOARD, EARNED } from '../../src/model/constants.js';

const KINDS = ['CHero', 'CTalent', 'CButton', 'CActorUnit', 'CMap'];
const ENTRY = new RegExp(`<(${KINDS.join('|')})(\\s[^>]*?)?(/>|>([\\s\\S]*?)</\\1>)`, 'g');
const FIELD = /<(\/?)([\w.]+)((?:\s+[\w:.]+\s*=\s*"[^"]*")*)\s*(\/?)>/g;

export const attributes = (text = '') => Object.fromEntries([...text.matchAll(/([\w:.]+)\s*=\s*"([^"]*)"/g)].map((m) => [m[1], m[2]]));

/** The fields directly inside an entry, each with what is directly inside it. */
export function fieldsOf(body) {
  const fields = [];
  const open = [];
  for (const [, closing, name, inner, single] of body.matchAll(FIELD)) {
    if (closing) {
      open.pop();
      continue;
    }
    const field = { name, ...attributes(inner), inside: [] };
    if (!open.length) fields.push(field);
    else open.at(-1).inside.push(field);
    if (!single) open.push(field);
  }
  return fields;
}

export class Catalog {
  constructor() {
    this.kinds = Object.fromEntries(KINDS.map((kind) => [kind, new Map()]));
    this.defaults = Object.fromEntries(KINDS.map((kind) => [kind, []]));
  }

  /** Files read later win, as they do in the game. `quiet` files only add what isn't there yet. */
  add(xml, quiet = false) {
    for (const [, kind, inner, , body = ''] of xml.replace(/<!--[\s\S]*?-->/g, '').matchAll(ENTRY)) {
      const { id, parent, default: isDefault, unitName } = attributes(inner);
      const fields = fieldsOf(body);
      if (!id) {
        if (isDefault) this.defaults[kind].push(...fields);
        continue;
      }
      const known = this.kinds[kind].get(id);
      if (!known) this.kinds[kind].set(id, { id, parent, unitName, fields, abstract: Boolean(isDefault) });
      else if (!quiet) {
        known.fields.push(...fields);
        known.parent = parent ?? known.parent;
        known.unitName = unitName ?? known.unitName;
      }
    }
  }

  ids(kind) {
    return [...this.kinds[kind].values()].filter((e) => !e.abstract).map((e) => e.id);
  }

  /** What an entry says in a field, or what it inherits. */
  value(kind, id, field) {
    const seen = new Set();
    let entry = this.kinds[kind].get(id);
    let found;
    while (entry && !found && !seen.has(entry)) {
      seen.add(entry);
      found = entry.fields.findLast((f) => f.name === field && (f.value ?? f.Image));
      entry = this.kinds[kind].get(entry.parent);
    }
    found ??= this.defaults[kind].findLast((f) => f.name === field && f.value);
    return (found?.value ?? found?.Image)?.replace(/##id##/g, id) ?? null;
  }

  all(kind, id, field) {
    return this.kinds[kind].get(id)?.fields.filter((f) => f.name === field) ?? [];
  }
}

export function readCatalog(source) {
  // The order the game loads them in. A map's own files only fill gaps, so that
  // a brawl that dresses a hero up does not change them everywhere.
  const layers = [/(^|\/)core\.stormmod\//, /(^|\/)heroes\.stormmod\//, /(^|\/)heroesdata\.stormmod\//, /(^|\/)heromods\//, /(^|\/)heroes(map|brawl)mods\//];
  const files = source.list(/\/gamedata\/.*\.xml$/);
  return (async () => {
    const catalog = new Catalog();
    for (const [n, layer] of layers.entries()) {
      for (const path of files.filter((f) => layer.test(f))) {
        const xml = (await source.read(path)).toString('utf8');
        if (KINDS.some((kind) => xml.includes(`<${kind} `))) catalog.add(xml, n === layers.length - 1);
      }
    }
    return catalog;
  })();
}

const HERO = {
  portrait: 'Portrait',
  select: 'SelectScreenButtonImage',
  party: 'PartyFrameImage',
  score: 'ScoreScreenImage',
  loading: 'LoadingScreenImage',
  draft: 'DraftScreenPortrait',
};
const UNIT = {
  portrait: 'HeroIcon',
  icon: 'UnitIcon',
  group: 'GroupIcon',
  minimap: 'MinimapIcon',
  minimapAlly: 'MinimapIconAlly',
  minimapEnemy: 'MinimapIconEnemy',
};
const PLACEHOLDER = /btn-missing|storm_temp|\$|##/i;
const isPicture = (path) => path && /\.(dds|tga|png)$/i.test(path) && !PLACEHOLDER.test(path);

function pictures(catalog, kind, id, wanted) {
  const found = {};
  for (const [name, field] of Object.entries(wanted)) {
    const path = catalog.value(kind, id, field);
    if (isPicture(path)) found[name] = path;
  }
  return found;
}

/** Everything the game shows as a picture that a replay can name, by the name the replay uses. */
export function wantedArt(catalog) {
  const buttonIcon = (id) => {
    const path = catalog.value('CButton', id, 'Icon');
    return isPicture(path) ? path : null;
  };
  const heroes = {};
  const talents = {};
  for (const id of catalog.ids('CHero')) {
    const tree = catalog.all('CHero', id, 'TalentTreeArray');
    if (!tree.length) continue; // figures of the tutorials and of the brawls
    heroes[id] = {
      ...pictures(catalog, 'CHero', id, HERO),
      talents: tree.filter((t) => t.Talent).map((t) => [t.Talent, Number(t.Tier), Number(t.Column)]),
      abilities: catalog.all('CHero', id, 'HeroAbilArray').flatMap((a) => {
        const icon = a.Button && buttonIcon(a.Button);
        const heroic = a.inside.some((f) => f.name === 'Flags' && f.index === 'Heroic' && f.value === '1');
        return icon ? [{ id: a.Abil ?? a.Button, heroic, icon }] : [];
      }),
    };
    for (const [ability, { hero, button }] of Object.entries(EARNED)) {
      if (hero === id && buttonIcon(button)) heroes[id].abilities.push({ id: ability, heroic: false, icon: buttonIcon(button) });
    }
  }
  for (const id of catalog.ids('CTalent')) {
    const icon = buttonIcon(catalog.value('CTalent', id, 'Face') ?? id);
    if (icon) talents[id] = { icon };
  }
  const vehicles = {};
  for (const [id, { button }] of Object.entries(ABOARD)) if (buttonIcon(button)) vehicles[id] = { icon: buttonIcon(button) };
  const units = {};
  for (const id of catalog.ids('CActorUnit')) {
    const found = pictures(catalog, 'CActorUnit', id, UNIT);
    const name = catalog.kinds.CActorUnit.get(id).unitName ?? id;
    if (Object.keys(found).length && !/##/.test(name)) units[name] = { ...found, ...units[name] };
  }
  const maps = {};
  const mapNames = {}; // what the loading screens call them
  for (const id of catalog.ids('CMap')) {
    const path = catalog.value('CMap', id, 'DraftIntroImage');
    if (isPicture(path)) maps[id] = path;
    mapNames[id] = catalog.value('CMap', id, 'DraftIntroMapName') ?? null;
  }
  return { heroes, talents, vehicles, units, maps, mapNames };
}
