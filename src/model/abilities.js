// What a player's abilities are called. A replay only numbers them, and the numbers change with
// every version of the game; abilities.json, by tools/build_abilities.mjs, has them version by version.
const DOUBT = 0.1; // the most of a hero's uses that may contradict the table before it isn't believed
const NONE = new Map();
const uses = (order) => (order.kind === 'aim' || order.kind === 'cast') && order.slot === 0;

/**
 * @param table what abilities.json holds
 * @param versions the numbers a match's version goes by, best first
 * @returns hero id -> Map(number -> {id, kind}), empty for a version the table hasn't got
 */
export function namesFor(table, versions) {
  let list = table?.builds[versions.find((v) => v in table.builds)];
  if (typeof list === 'number') list = table.builds[list]; // the same as in an earlier version
  if (!list) return {};
  let i = 0;
  return Object.fromEntries(
    Object.entries(table.heroes).map(([hero, abilities]) => {
      const numbered = Object.entries(abilities).map(([id, kind]) => [list[i++], { id, kind }]);
      return [hero, new Map(numbered.filter(([number]) => number))];
    })
  );
}

/** The number of the heroic a player took, or undefined where the table can't say. */
export function heroicNumber(table, names, taken, orders) {
  const ids = [table?.heroics[taken?.name] ?? taken?.name].flat();
  const numbers = [...names].filter(([, { id }]) => ids.includes(id)).map(([number]) => number);
  return numbers.find((number) => orders.some((o) => uses(o) && o.link === number)) ?? numbers[0];
}

/** Whether an order can't have been this ability, as it was aimed and the ability never is. */
const absurd = ({ kind }, order) => order.kind === 'aim' && /Instant$/.test(kind);

/** The names of a hero's abilities if they agree with how the player used them, or else none. */
export function believed(names = NONE, orders) {
  const named = orders.filter((o) => uses(o) && names.has(o.link));
  const wrong = named.filter((o) => absurd(names.get(o.link), o));
  return wrong.length > named.length * DOUBT ? NONE : names;
}

/** The ability an order used, or undefined where that isn't certain. */
export function abilityOf(names, order) {
  const found = uses(order) ? names.get(order.link) : undefined;
  return found && !absurd(found, order) ? found.id : undefined;
}
