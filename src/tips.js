// What an ability does, in the game's words. text/tips/<locale>.json marks what the game lights up
// with [brackets], and writes a number that grows with the hero's level as `80~4`: 80 at level 1
// and 4 % more with every level, or `1.5~4~2` where two decimals are to be shown.
const GROWING = /(\d+(?:\.\d+)?)~(\d+(?:\.\d+)?)(?:~(\d))?/g;

/** A growing number at a level, as the game works it out. */
export const grown = (value, percent, level) => value * (1 + percent / 100) ** (level - 1);

/**
 * A description at a level, as lines of parts: [[{text, lit}]].
 * @param language a tag such as `de-DE`, for how numbers are written
 */
export function spelled(tip, level, language) {
  const number = (all, value, percent, places = 0) =>
    grown(Number(value), Number(percent), level).toLocaleString(language, { useGrouping: false, maximumFractionDigits: Number(places) });
  return tip
    .replace(GROWING, number)
    .split('\n')
    .map((line) => line.split(/(\[[^\]]*\])/).filter(Boolean).map((part) => (part[0] === '[' ? { text: part.slice(1, -1), lit: true } : { text: part, lit: false })));
}

/** The description of a heroic, by the talent that gives it, which often is that of the ability. */
export function tipOf({ abilities, heroics }, { ability, talent }) {
  if (!talent) return abilities[ability];
  const own = heroics[talent];
  return own?.[0] === '=' ? abilities[own.slice(1)] : own;
}
