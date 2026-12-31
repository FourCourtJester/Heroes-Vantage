import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countdown, deathAt, lyingAt } from '../src/model/moment.js';
import { addTimers, raiseGhosts, timesOf } from '../src/model/respawn.js';

const match = (deaths, over, heroId = 'Jaina') => ({
  over,
  teams: [{ levels: [{ loop: 0, level: 1 }, { loop: 1000, level: 10 }] }],
  players: [{ team: 0, heroId, bodies: [{}], deaths }],
});

test('the times are those that fit who did come back', () => {
  assert.equal(timesOf([{ level: 10, wait: 24.1 }], 90000)[9], 24);
  assert.equal(timesOf([{ level: 10, wait: 15.4 }], 90000)[9], 15.5);
  assert.equal(timesOf([{ level: 14, wait: 36 }], 99000)[13], 36);
  assert.equal(timesOf([{ level: 10, wait: 3 }], 90000), null);
  assert.equal(timesOf([], 90000), null);
});

test('who the match ended for still gets the countdown the game had for them', () => {
  const last = { loop: 5000, until: Infinity };
  addTimers(match([{ loop: 2000, until: 2000 + 24 * 16 }, last], 5100), 90000);
  assert.deepEqual([last.due, last.lost], [5000 + 24 * 16, 5100]);
  assert.equal(last.until, Infinity);
  assert.equal(countdown(last, 5000), 24 * 16);
  assert.equal(countdown(last, 5099), 24 * 16 - 99);
  assert.equal(countdown(last, 5100), null); // the core has fallen, and nobody comes back
  assert.equal(countdown({ loop: 5, until: Infinity }, 9), null);
  assert.equal(countdown({ loop: 5, until: 25 }, 9), 16);
});

test('nothing is made up for who should have been back, or goes by rules of their own', () => {
  const back = { loop: 2000, until: 2000 + 24 * 16 };
  const early = { loop: 3000, until: Infinity };
  addTimers(match([back, early], 9000), 90000);
  assert.equal(early.due, undefined);
  const egg = { loop: 8990, until: Infinity };
  addTimers(match([back, egg], 9000, 'Murky'), 90000);
  assert.equal(egg.due, undefined);
});

test('Leoric walks on as a ghost and rises where he stands', () => {
  const names = new Map([[500, { id: 'LeoricGhastlySwing' }], [501, { id: 'LeoricSkeletalSwing' }]]);
  const others = match([{ loop: 2000, until: 2000 + 24 * 16 }], 9000);
  const death = (loop) => ({ loop, until: Infinity, x: 5, y: 5 });
  const ghost = { ...others.players[0], heroId: 'Leoric', deaths: [death(1000), death(2000), death(3000), death(8900)] };
  const raise = (commands) =>
    raiseGhosts(ghost, { ...others, players: [...others.players, ghost], commands, names, build: 90000, loops: 9000 });
  raise([
    { loop: 1010, kind: 'aim', link: 501 }, // pressed as he fell
    { loop: 1100, kind: 'aim', link: 500 }, // what only a ghost has
    { loop: 3200, kind: 'aim', link: 501 }, // draining brought him back early
  ]);
  assert.deepEqual(ghost.deaths.map((d) => d.until), [1000 + 24 * 16, 2000 + 24 * 16, 3200, Infinity]);
  raise([{ loop: 1080, kind: 'mount' }]);
  assert.equal(ghost.deaths[0].until, 1080);
});

test('a ghost is dead, but still somewhere', () => {
  const deaths = [{ loop: 100, until: 500, x: 1, y: 2, ghost: true }];
  assert.equal(deathAt(deaths, 300), deaths[0]);
  assert.equal(lyingAt(deaths, 300), null);
  assert.ok(lyingAt([{ ...deaths[0], ghost: false }], 300));
});
