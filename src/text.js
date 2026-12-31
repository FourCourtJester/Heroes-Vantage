// Every word on screen comes from text/<locale>.json, most of it the game's own wording.
// tools/build_text.mjs writes those files.
import { recall, remember } from './store.js';
import { spelled, tipOf } from './tips.js';

const FALLBACK = 'enUS';

let table = { words: {}, maps: {}, goals: {}, heroes: {}, heroics: {}, abilities: {} };
let titles = {};
let keys = {}; // ability -> the key it is on
let traits = {}; // hero -> what they have from the start that comes with a quest
let kits = {}; // hero -> [ability, the talent that gives it] for all they cast besides their heroics
let quests = {}; // the talents and abilities that come with a quest -> the line of their text it starts on
let tips = null; // what abilities do, once that is loaded
let talents = null; // what talents are called and do, once that is
export let locales = {};
export let locale = FALLBACK;

const read = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
};
// The build looks for these addresses, to know which files the page needs.
const load = (name) => read(new URL(`../text/${name}.json`, import.meta.url));
const loadTips = (code) => read(new URL(`../text/tips/${code}.json`, import.meta.url));
const loadTalents = (code) => read(new URL(`../text/talents/${code}.json`, import.meta.url));
const language = () => `${locale.slice(0, 2)}-${locale.slice(2)}`;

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
  ({ locales, titles, keys, kits, traits, quests } = await load('index'));
  const stored = recall('language');
  await chooseLocale(stored in locales ? stored : closest(navigator.languages, Object.keys(locales)), false);
}

export async function chooseLocale(code, keep = true) {
  table = await load(code);
  locale = code;
  if (tips?.code !== code) tips = null;
  if (talents?.code !== code) talents = null;
  document.documentElement.lang = language();
  if (keep) remember('language', code);
}

/** Loads what the abilities do, which only a match needs. Returns the language it is in. */
export async function wantTips() {
  const code = locale;
  if (tips?.code === code) return code;
  const loaded = await loadTips(code);
  if (code === locale) tips = { code, ...loaded };
  return code;
}

/** The same for the talents, which only their page of the scoreboard needs. */
export async function wantTalents() {
  const code = locale;
  if (talents?.code === code) return code;
  const loaded = await loadTalents(code);
  if (code === locale) talents = { code, ...loaded };
  return code;
}

export function t(key, params = {}) {
  return (table.words[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => params[name] ?? all);
}

/** Replays name heroes and maps in the language of whoever saved them, so go by id where there is one. */
export const heroName = (player) => table.heroes[player.heroId] ?? player.hero;
export const heroicName = ({ name }) => table.heroics[name] ?? t('heroic');
/** What the game calls an ability, or undefined for one that is no longer in it. */
export const abilityName = (id) => table.abilities[id];
/** The key an ability is on, such as `Q`, or undefined for one that has none of its own. */
export const abilityKey = (id) => keys[id];
/** What an ability does at a level, as `spelled` has it, or nothing where that isn't known (yet). */
export function describe(which, level) {
  const tip = tips && tipOf(tips, which);
  return tip ? spelled(tip, level, language()) : [];
}
/** What a talent is called, or undefined as long as that isn't known. */
export const talentName = (id) => talents?.names[id];
/** What it does at a level, like `describe`. */
export const describeTalent = (id, level) => (talents?.tips[id] ? spelled(talents.tips[id], level, language()) : []);
/** All a hero can cast besides the heroics, as [ability, the talent that gives it], if it takes one. */
export const kitOf = (hero) => kits[hero] ?? [];
/** What a hero has with a quest to it from the start, without a talent. */
export const traitsOf = (hero) => traits[hero] ?? [];
/** The quest that an ability or a talent comes with, and what it is worth, like `describe`; or nothing. */
export function questOf({ ability, talent }, level) {
  const from = quests[ability ?? talent];
  if (from === undefined) return [];
  return (talent ? describeTalent(talent, level) : describe({ ability }, level)).slice(from);
}
export const mapName = ({ id, title }) => table.maps[id] ?? table.maps[titles[title.toLowerCase()]] ?? title;

/** What a battleground is about: [title, text] for each of the game's lines, or none. */
export const goalsOf = ({ id, title }) => table.goals[id] ?? table.goals[titles[title.toLowerCase()]] ?? [];
