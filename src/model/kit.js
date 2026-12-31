// What a player can use, whether or not they ever did: all that their hero comes with, and what
// their talents gave them, each on its key.

const ORDER = 'QWED123456789ZR';
const placeOf = ({ hotkey }) => (hotkey ? ORDER.indexOf(hotkey) : ORDER.length);

/**
 * @param player one of the model's, whose `kit` is what they used
 * @param all everything their hero has, as [ability, the talent that gives it] in the game's order
 * @param keyOf tells the key an ability is on, if it has one of its own
 * @returns `kit` completed, with a `hotkey` and the talent it came `from`, in the order of the keys
 */
export function wholeKit(player, all, keyOf) {
  const used = new Map((player.kit ?? []).map((use) => [use.id, use]));
  const spent = used.size ? [] : null; // of a computer player's nothing is known
  const had = all.flatMap(([id, from]) => {
    const pick = from && player.talents.find((talent) => talent.name === from);
    const use = used.get(id);
    used.delete(id);
    if (!use && from && !pick) return [];
    return [{ id, uses: [], spent, ...use, loop: pick?.loop ?? use?.loop ?? 0, from }];
  });
  // What isn't in the list is part of something else, unless it has a key or a talent brought it.
  const rest = [...used.values()].filter(({ id, loop }) => keyOf(id) || loop > 0);
  const whole = [...had, ...rest].map((use) => ({ ...use, hotkey: keyOf(use.id) }));
  // The number keys go to what has no key of its own, in the order it came.
  whole.filter((use) => !use.hotkey).sort((a, b) => a.loop - b.loop).forEach((use, i) => { use.hotkey = `${i + 1}`; });
  return whole.sort((a, b) => placeOf(a) - placeOf(b));
}
