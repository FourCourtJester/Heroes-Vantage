import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAltars } from '../src/model/altars.js';

const S = 16; // loops in a second
const GATES = 100;
const spots = [{ x: 0, y: 100 }, { x: 100, y: 100 }, { x: 0, y: 0 }, { x: 100, y: 0 }];
const first = GATES + 180 * S;

/** `stood` holds where each player was at every capture. */
const read = (taken, stood, worth = stood.map(() => null)) => readAltars({
  spots,
  taken,
  players: stood.map((_, i) => ({ team: i, worth: worth[i] })),
  gates: GATES,
  loops: 20000,
  distance: (who, loop, spot) => {
    const at = stood[who][taken.findIndex((t) => t.loop === loop)];
    return at && Math.hypot(at.x - spot.x, at.y - spot.y);
  },
});

test('altars wake three minutes after the gates, and 110 seconds after the last one fell', () => {
  const [a, b, c] = [first + 500, first + 700, first + 900];
  const rounds = read([a, b, c].map((loop, i) => ({ loop, team: i % 2, worth: 1 })), [
    [spots[0], spots[2], spots[3]],
    [spots[2], spots[1], spots[2]],
  ]);
  assert.deepEqual(rounds.map((r) => [r.from, r.to]), [[first, c], [c + 110 * S, 20000]]);
  // The set with all three, not the nearest one to whoever stood about.
  assert.deepEqual(rounds[0].altars.map(({ loop, team, x, y }) => [loop, team, x, y]), [[a, 0, 0, 100], [b, 1, 100, 100], [c, 0, 100, 0]]);
});

test('an altar is not placed when nobody near tells which one it was', () => {
  const far = { x: 50, y: 50 };
  const [round] = read([{ loop: first + 500, team: 0, worth: 1 }], [[far], [far]]);
  assert.equal(round.altars[0].x, undefined);
  assert.deepEqual(round.altars.map((a) => a.team), [0, null, null]);
});

test('what the players’ altars were worth in the end tells who took one', () => {
  const taken = [{ loop: first + 500, team: 0, worth: 1 }];
  const players = [{ team: 0, worth: 0 }, { team: 0, worth: 1 }];
  const at = [spots[0], spots[3]];
  const [round] = readAltars({
    spots, taken, players, gates: GATES, loops: 20000, distance: (who, _, spot) => Math.hypot(at[who].x - spot.x, at[who].y - spot.y),
  });
  assert.deepEqual([round.altars[0].x, round.altars[0].y], [100, 0], 'the player beside the first altar never took any');
});

test('a match that does not follow the known rules shows no altars', () => {
  assert.deepEqual(read([{ loop: first - 500, team: 0, worth: 1 }], [[null], [null]]), []);
});
