import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trail } from '../src/model/misha.js';
import { pathAt } from '../src/model/moment.js';

const S = 16; // loops in a second
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const walking = (loop) => ({ x: 50 + loop / 8, y: 50 }); // two units a second

test('Misha keeps to Rexxar and is where the replay saw her', () => {
  const path = trail({ points: [0, 48, 50, 400, 100, 57, 800, 152, 50], end: 800, owner: walking });
  for (const [loop, x, y] of [[0, 48, 50], [400, 100, 57], [800, 152, 50]]) {
    assert.ok(far(pathAt(path, loop), { x, y }) < 1e-6, `at ${loop}`);
  }
  for (let loop = 0; loop <= 800; loop += 10) {
    assert.ok(far(pathAt(path, loop), walking(loop)) < 9, `on a leash at ${loop}`);
    if (loop) assert.ok(far(pathAt(path, loop), pathAt(path, loop - 10)) < 6, `no leap at ${loop}`);
  }
});

test('Misha runs at what she is sent at and comes back', () => {
  const him = { x: 50, y: 50 };
  const path = trail({ points: [0, 47, 50], end: 600, owner: () => him, orders: [{ loop: 100, x: 60, y: 50 }] });
  assert.ok(far(pathAt(path, 100 + 1.5 * S), { x: 60, y: 50 }) < 0.5);
  assert.ok(far(pathAt(path, 99), him) < 4.1);
  assert.ok(far(pathAt(path, 100 + 4 * S), him) < 4.1);
});

test('Misha comes along when Rexxar takes the hearthstone', () => {
  const owner = (loop) => (loop < 200 ? { x: 100, y: 50 } : { x: 10, y: 50 });
  const path = trail({ points: [0, 98, 50], end: 400, owner });
  assert.ok(far(pathAt(path, 198), { x: 100, y: 50 }) < 4.1);
  assert.ok(far(pathAt(path, 204), { x: 10, y: 50 }) < 4.1);
  assert.ok(far(pathAt(path, 399), { x: 10, y: 50 }) < 4.1);
});
