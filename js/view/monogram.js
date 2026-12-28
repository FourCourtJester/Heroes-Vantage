// Hangul, kana and Chinese characters are about twice as wide as other letters.
const WIDE = /[\p{sc=Hangul}\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u;

const ARTICLE = /^(the|der|die|das|les?|la|los|las|el|il|i|o|os|a|as)\s+(?=\p{L})/iu;

/** Three letters per hero, or two wide ones, different for every hero in the match. */
export function monograms(heroes) {
  const used = new Map();
  return heroes.map((hero) => {
    if (used.has(hero)) return used.get(hero);
    const letters = [...hero.normalize('NFC').replace(ARTICLE, '')].filter((c) => /[\p{L}\p{N}]/u.test(c));
    const taken = new Set(used.values());
    const size = WIDE.test(hero) ? 2 : 3;
    let pick = letters.slice(0, size).join('');
    for (let i = size; taken.has(pick) && i < letters.length; i++) pick = letters.slice(0, size - 1).join('') + letters[i];
    used.set(hero, pick || '?');
    return used.get(hero);
  });
}

/** A steady hue for a hero, clear of the red and blue that mean teams. */
export function heroHue(hero) {
  let n = 7;
  for (const c of hero) n = (n * 31 + c.codePointAt(0)) >>> 0;
  const pick = (n * 47) % 175;
  return pick < 120 ? 45 + pick : 145 + pick;
}
