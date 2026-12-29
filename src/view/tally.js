// How the lines of the scoreboard are ordered, and which of its figures stand out.

/**
 * The lines, given as indices in the order of the seats, sorted by one column: the most first, or
 * with `up` the fewest. Lines with the same figure keep their order, and those without one come
 * last. As long as the column has no figures at all, nothing moves.
 */
export function ranked(seats, rows, sort) {
  if (!sort) return seats;
  const of = (i) => rows[i][sort.key];
  return seats
    .map((i, place) => ({ i, place }))
    .sort((a, b) => (of(a.i) === null) - (of(b.i) === null) || (of(b.i) - of(a.i)) * (sort.up ? -1 : 1) || a.place - b.place)
    .map(({ i }) => i);
}

/** What a click on a column's head leads to: the most first, then the fewest, then the teams again. */
export function nextSort(sort, key) {
  if (sort?.key !== key) return { key, up: false };
  return sort.up ? null : { key, up: true };
}

/** The highest figure each of the two teams has in a column, or null where there is none above 0. */
export function bests(rows, teams, key) {
  return [0, 1].map((team) => Math.max(0, ...rows.map((row, i) => (teams[i] === team && row[key]) || 0)) || null);
}
