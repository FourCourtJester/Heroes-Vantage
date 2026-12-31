import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countdown } from '../src/model/moment.js';
import { addTimers, timesOf } from '../src/model/respawn.js';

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
