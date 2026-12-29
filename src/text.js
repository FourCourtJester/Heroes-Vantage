// Every word on screen comes from text/<locale>.json, most of it the game's own wording.
// tools/build_text.mjs writes those files.
import { recall, remember } from './store.js';

const FALLBACK = 'enUS';

let table = { words: {}, maps: {}, heroes: {}, heroics: {}, abilities: {} };
let titles = {};
export let locales = {};
export let locale = FALLBACK;

const load = async (name) => {
  const response = await fetch(new URL(`../text/${name}.json`, import.meta.url));
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.json();
};

/** The locale of the game closest to what the browser asks for. */
export function closest(wanted, codes) {
  for (const tag of wanted) {
    const [language, ...rest] = tag.split('-');
    const same = codes.filter((code) => code.startsWith(language.toLowerCase()));
    if (!same.length) continue;
    const has = (...parts) => rest.some((part) => parts.includes(part.toUpperCase()));
    if (language === 'zh') return has('TW', 'HK', 'MO', 'HANT') ? 'zhTW' : 'zhCN';
    if (language === 'es') return !rest.length || has('ES') ? 'esES' : 'esMX';
    return same[0];
  }
  return FALLBACK;
}

/** Loads the languages there are, then the one this viewer last chose or their browser prefers. */
export async function startText() {
  ({ locales, titles } = await load('index'));
  const stored = recall('language');
  await chooseLocale(stored in locales ? stored : closest(navigator.languages, Object.keys(locales)), false);
}

export async function chooseLocale(code, keep = true) {
  table = await load(code);
  locale = code;
  document.documentElement.lang = `${code.slice(0, 2)}-${code.slice(2)}`;
  if (keep) remember('language', code);
}

export function t(key, params = {}) {
  return (table.words[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => params[name] ?? all);
}

/** Replays name heroes and maps in the language of whoever saved them, so go by id where there is one. */
export const heroName = (player) => table.heroes[player.heroId] ?? player.hero;
export const heroicName = ({ name }) => table.heroics[name] ?? t('heroic');
/** What the game calls an ability, or undefined for one that is no longer in it. */
export const abilityName = (id) => table.abilities[id];
export const mapName = ({ id, title }) => table.maps[id] ?? table.maps[titles[title.toLowerCase()]] ?? title;
