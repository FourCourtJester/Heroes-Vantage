// The numbers in the game's descriptions. A description holds formulas over the game's own tables,
// such as "100*Behavior,JainaFrostbite,Duration", and a hero's levels raise some of those entries.
import { attributes, fieldsOf } from './catalog.mjs';

const ENTRY = /<(C[A-Z]\w+)(\s[^>]*?)?(\/>|>([\s\S]*?)<\/\1>)/g;
const CONST = /<const\s+([^>]*?)\/?>/g;
const LAYERS = [/(^|\/)core\.stormmod\//, /(^|\/)heroes\.stormmod\//, /(^|\/)heroesdata\.stormmod\//, /(^|\/)heromods\//, /(^|\/)heroes(map|brawl)mods\//];
const FAMILIES = ['Abil', 'Accumulator', 'Actor', 'Armor', 'Behavior', 'Button', 'Effect', 'Hero', 'Item', 'Mover', 'Talent', 'Unit', 'Validator', 'Weapon'];
const OPERATORS = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b };

// What the game takes a field for that no table fills in, where that isn't nothing.
const UNSAID = { modifyfraction: 1 };

/** To as many decimals as a description asks for, which is none unless it says so. */
export function rounded(value, asked = '') {
  const places = Number(asked.match(/pre[ci]+sion\s*=\s*["'](\d)/i)?.[1] ?? 0);
  return Number(value.toFixed(places));
}

const familyOf = (kind) => FAMILIES.find((family) => kind.startsWith(family, 1));
const placeOf = (place) => place.replace(/\[0\]/g, '').replace(/,AmountArray(\[\w+\])?$/i, ',Amount').toLowerCase();
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** Lays fields over earlier ones: an array grows or changes in one place, anything else is replaced. */
function lay(under, over) {
  const out = [...under];
  for (const field of over) {
    const { index, name } = field;
    const of = out.filter((f) => f.name === name);
    let at = null;
    if (index !== undefined) at = of.find((f) => f.index === index) ?? (/^\d+$/.test(index) && of[index]?.index === undefined ? of[index] : null);
    // Without an index, one of a kind takes the place of the earlier one, and several are a list.
    else if (!name.endsWith('Array') && of.length === 1 && under.includes(of[0]) && over.filter((f) => f.name === name).length === 1) [at] = of;
    if (field.removed === '1') {
      if (at) out.splice(out.indexOf(at), 1);
    } else if (at) out[out.indexOf(at)] = { ...at, ...field, inside: lay(at.inside, field.inside) };
    else out.push(field);
  }
  return out;
}

export class Numbers {
  constructor() {
    this.entries = new Map(); // "Effect,id" → {kind, parent, fields}
    this.defaults = new Map(); // kind → fields
    this.constants = new Map();
    this.scaling = new Map(); // "Effect,id,Amount" → how much a level adds, as a share
    this.laid = new Map();
    this.answers = new Map();
  }

  /** Files read later win. `quiet` files only add what isn't there yet. */
  add(xml, quiet = false) {
    const text = xml.replace(/<!--[\s\S]*?-->/g, '');
    for (const [, inner] of text.matchAll(CONST)) {
      const { id, value, evaluateAsExpression } = attributes(inner);
      if (!quiet || !this.constants.has(id)) this.constants.set(id, { value, formula: evaluateAsExpression === '1' });
    }
    for (const [, kind, inner = '', , body = ''] of text.matchAll(ENTRY)) {
      const family = familyOf(kind);
      if (!family) continue;
      const { id, parent, default: isDefault, ...more } = attributes(inner);
      const fields = [...Object.entries(more).map(([name, value]) => ({ name, value, inside: [] })), ...fieldsOf(body)];
      if (!id) {
        if (isDefault) this.defaults.set(kind, lay(this.defaults.get(kind) ?? [], fields));
        continue;
      }
      const key = `${family},${id}`.toLowerCase();
      const known = this.entries.get(key);
      if (!known) this.entries.set(key, { kind, family, parent, fields });
      else if (!quiet) {
        known.fields = lay(known.fields, fields);
        known.parent = parent ?? known.parent;
      }
    }
  }

  /** What an entry says about itself, over what it inherits. */
  fields(key) {
    if (this.laid.has(key)) return this.laid.get(key);
    const entry = this.entries.get(key);
    if (!entry) return null;
    this.laid.set(key, []); // so that an entry that is its own ancestor ends
    const under = (entry.parent && this.fields(`${entry.family},${entry.parent}`.toLowerCase())) ?? this.defaults.get(entry.kind) ?? [];
    const fields = lay(under, entry.fields);
    this.laid.set(key, fields);
    return fields;
  }

  /** Learns what every level adds, once all files are read. */
  learn() {
    for (const [key, { family }] of this.entries) {
      if (family !== 'Hero') continue;
      for (const row of this.fields(key).filter((f) => f.name === 'LevelScalingArray')) {
        for (const { inside } of row.inside.filter((f) => f.name === 'Modifications')) {
          const at = Object.fromEntries(inside.map((f) => [f.name, f.value]));
          this.scaling.set(placeOf(`${at.Catalog},${at.Entry},${at.Field}`), this.number(at.Value));
        }
      }
    }
  }

  number(value) {
    if (value === undefined) return NaN;
    if (value.startsWith('-$')) return -this.constant(value.slice(1));
    return value.startsWith('$') ? this.constant(value) : Number(value);
  }

  constant(id) {
    const known = this.constants.get(id);
    if (!known) return NaN;
    return known.formula ? this.prefixed(known.value) : this.number(known.value);
  }

  /** Constants are written as "*($A +($B 2))". */
  prefixed(text) {
    const tokens = text.match(/-?\$\w+|-?\d*\.?\d+|\w+|[-+*/]|[()]/g);
    const read = () => {
      const token = tokens.shift();
      if (tokens[0] !== '(') return this.number(token);
      tokens.shift();
      const of = [];
      while (tokens.length && tokens[0] !== ')') of.push(read());
      tokens.shift();
      if (token === 'negate') return -of[0];
      if (token === 'floor' || token === 'round') return Math[token](of[0]);
      if (token === 'min' || token === 'max') return Math[token](...of);
      return OPERATORS[token] ? of.reduce(OPERATORS[token]) : NaN;
    };
    return read();
  }

  /** The number at a place such as "Effect,JainaBlizzardDamage,Amount", for a hero of some level. */
  at(place, level) {
    const [family, id, path] = place.split(',').map((part) => part.trim());
    let fields = this.fields(`${family},${id}`.toLowerCase());
    if (!fields || !path) return NaN;
    let value;
    for (const step of path.split('.')) {
      const [, name, index] = step.match(/^(\w+)(?:\[(\w+)\])?/) ?? [];
      if (!name) return NaN;
      const of = fields.filter((f) => same(f.name, name));
      const found = index === undefined ? of.at(-1) : of.find((f) => f.index !== undefined && same(f.index, index)) ?? of[index];
      // A field is written either as an element or as an attribute of the one around it.
      const attribute = value?.around && Object.entries(value.around).find(([key]) => same(key, name))?.[1];
      if (!found && attribute === undefined) return UNSAID[name.toLowerCase()] ?? 0;
      value = { around: found, text: found?.value ?? attribute };
      fields = found?.inside ?? [];
    }
    const grows = this.scaling.get(placeOf(`${family},${id},${path}`)) ?? 0;
    return this.number(value.text) * (1 + grows) ** (level - 1);
  }

  /** Works out a formula. The game goes from left to right, whatever the operators are. */
  work(formula, level = 1) {
    // A formula inside a formula is rounded before the rest goes on.
    const inside = (all, inner, more) => String(rounded(this.work(inner, level), more));
    const text = formula.replace(/\[d\s+(?:ref|const)\s*=\s*'([^']*)'([^\]]*)\]/g, inside)
      .replace(/\$Behavior(?:Token|Stack)Count:\w+\$/g, '0') // what a quest has gathered so far
      .replace(/,\s*\./g, ',')
      .replace(/^\s*[*/]/, '')
      .replace(/(\d)\(/g, '$1*(');
    const tokens = text.match(/\$\w+|[A-Za-z]\w*\s*,\s*[\w@']+\s*,\s*\w+(?:\[\w+\])?(?:\.\w+(?:\[\w+\])?)*|\d*\.?\d+|[-+*/()]/g) ?? [];
    const one = () => {
      const token = tokens.shift();
      if (token === '-') return -one();
      if (token === '+') return one();
      if (token === '(') {
        const inner = all();
        tokens.shift();
        return inner;
      }
      if (token?.startsWith('$')) return this.constant(token);
      return token?.includes(',') ? this.at(token, level) : Number(token);
    };
    const all = () => {
      let sum = one();
      while (tokens.length && tokens[0] !== ')') {
        const operator = OPERATORS[tokens.shift()];
        if (!operator) return NaN;
        sum = operator(sum, one());
      }
      return sum;
    };
    return all();
  }

  /** A formula's value at level 1, and the share that every level adds to it. */
  told(formula) {
    if (!this.answers.has(formula)) this.answers.set(formula, this.#tell(formula));
    return this.answers.get(formula);
  }

  #tell(formula) {
    const [one, two] = [this.work(formula, 1), this.work(formula, 2)];
    const grows = one && Math.abs(two / one - 1) > 1e-9 ? two / one - 1 : 0;
    const steady = !grows || Math.abs(this.work(formula, 20) / (one * (1 + grows) ** 19) - 1) < 0.01;
    return { value: one, grows, steady };
  }
}

export async function readNumbers(source) {
  const numbers = new Numbers();
  const files = source.list(/\/gamedata\/.*\.xml$/);
  for (const [n, layer] of LAYERS.entries()) {
    for (const path of files.filter((f) => layer.test(f))) numbers.add((await source.read(path)).toString('utf8'), n === LAYERS.length - 1);
  }
  numbers.learn();
  return numbers;
}
