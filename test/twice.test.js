import assert from 'node:assert/strict';
import { test } from 'node:test';
import { twice } from '../src/twice.js';

const click = (timeStamp, clientX = 100, clientY = 100) => ({ timeStamp, clientX, clientY });

test('two clicks soon after each other in one place are a double click', () => {
  const second = twice();
  assert.equal(second(click(0)), false);
  assert.equal(second(click(250, 110, 95)), true);
  assert.equal(second(click(400)), false, 'a third starts over');
  assert.equal(second(click(500)), true);
});

test('two clicks far apart in time or place are two clicks', () => {
  const second = twice();
  second(click(0));
  assert.equal(second(click(600)), false);
  assert.equal(second(click(700, 160)), false);
  assert.equal(second(click(900, 160)), true, 'the later of them can still be the first of two');
});
