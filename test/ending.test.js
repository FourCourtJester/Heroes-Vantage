import assert from 'node:assert/strict';
import test from 'node:test';
import { ending } from '../src/ending.js';

test('the scoreboard comes once, after the victory has been up for a while', () => {
  const end = ending(1000);
  assert.deepEqual([false, true, true, true, true].map((over) => end.tick(over, 400)), [null, null, null, 'end', null]);
});

test('going back into the match takes it away again, and it ends anew', () => {
  const end = ending(1000);
  end.tick(true, 1000);
  assert.deepEqual([end.tick(false, 16), end.tick(false, 16), end.tick(true, 900), end.tick(true, 100)], ['back', null, null, 'end']);
});

test('a victory that was not up for long enough starts over', () => {
  const end = ending(1000);
  end.tick(true, 900);
  assert.equal(end.tick(false, 16), null);
  assert.equal(end.tick(true, 900), null);
});

test('another match does not go on from the last one', () => {
  const end = ending(1000);
  end.tick(true, 1000);
  end.reset();
  assert.equal(end.tick(false, 16), null);
});
