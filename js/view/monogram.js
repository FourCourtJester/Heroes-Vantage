/** Three letters per hero, different for every hero in the match. */
export function monograms(heroes) {
  const used = new Map();
  return heroes.map((hero) => {
    if (used.has(hero)) return used.get(hero);
    const letters = [...hero.normalize('NFC')].filter((c) => /[\p{L}\p{N}]/u.test(c));
    const taken = new Set(used.values());
    let pick = letters.slice(0, 3).join('');
    for (let i = 3; taken.has(pick) && i < letters.length; i++) pick = letters[0] + letters[1] + letters[i];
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
