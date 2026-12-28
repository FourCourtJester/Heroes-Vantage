// Every word on screen comes from text/<locale>.json, most of it the game's own wording.
// tools/build_text.mjs writes those files.
const folder = new URL('../text/', import.meta.url);
const FALLBACK = 'enUS';
const STORED = 'heroes-vantage-language';

let table = { words: {}, maps: {}, heroes: {} };
let titles = {};
export let locales = {};
export let locale = FALLBACK;

const load = async (name) => {
  const response = await fetch(new URL(`${name}.json`, folder));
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
  let stored = null;
  try {
    stored = localStorage.getItem(STORED);
  } catch {
    // Storage can be blocked; the browser's own language is then the only guide.
  }
  await useLocale(stored in locales ? stored : closest(navigator.languages, Object.keys(locales)), false);
}

export async function useLocale(code, remember = true) {
  table = await load(code);
  locale = code;
  document.documentElement.lang = `${code.slice(0, 2)}-${code.slice(2)}`;
  if (!remember) return;
  try {
    localStorage.setItem(STORED, code);
  } catch {
    // As above: the choice then lasts until the page closes.
  }
}

export function t(key, params = {}) {
  return (table.words[key] ?? key).replace(/\{(\w+)\}/g, (all, name) => params[name] ?? all);
}

/** Replays name heroes and maps in the language of whoever saved them, so go by id where there is one. */
export const heroName = (player) => table.heroes[player.heroId] ?? player.hero;
export const mapName = ({ id, title }) => table.maps[id] ?? table.maps[titles[title.toLowerCase()]] ?? title;

/** Fills in the words of the page itself. */
export function writePage(root = document) {
  for (const node of root.querySelectorAll('[data-text]')) node.textContent = t(node.dataset.text);
  for (const node of root.querySelectorAll('[data-label]')) {
    const words = node.dataset.label.split(' ').map((key) => t(key)).join(' · ');
    node.setAttribute('aria-label', words);
    if (node.matches('button, .language')) node.title = node.dataset.key ? `${words} (${node.dataset.key})` : words;
  }
}
