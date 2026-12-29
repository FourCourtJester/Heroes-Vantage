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

test('Misha charges and comes back', () => {
  const him = { x: 50, y: 50 };
  const orders = [{ loop: 100, does: 'charge', x: 58, y: 50 }];
  const path = trail({ points: [0, 47, 50], end: 600, owner: () => him, orders });
  assert.ok(far(pathAt(path, 100 + 0.8 * S), { x: 58, y: 50 }) < 0.5);
  assert.ok(far(pathAt(path, 99), him) < 4.1);
  assert.ok(far(pathAt(path, 100 + 4 * S), him) < 4.1);
});

test('Misha waits where she is sent until she is called back', () => {
  const him = { x: 50, y: 50 };
  const orders = [
    { loop: 100, does: 'wait', x: 60, y: 50 },
    { loop: 300, does: 'charge', x: 60, y: 56 },
    { loop: 400, does: 'leave' }, // Rexxar's own errands are nothing to her
    { loop: 500, does: 'heel' },
  ];
  const path = trail({ points: [0, 47, 50], end: 800, owner: () => him, orders });
  assert.ok(far(pathAt(path, 100 + S), { x: 60, y: 50 }) > 4, 'it takes her a while');
  for (const loop of [160, 296, 360, 490]) assert.ok(far(pathAt(path, loop), { x: 60, y: 50 }) < 0.5, `waits at ${loop}`);
  assert.ok(far(pathAt(path, 560), him) < 4.2);
});

test('Misha is called off when Rexxar goes too far', () => {
  const orders = [{ loop: 0, does: 'wait', x: 50, y: 50 }];
  const path = trail({ points: [0, 48, 50], end: 600, owner: walking, orders });
  assert.ok(far(pathAt(path, 140), { x: 50, y: 50 }) < 0.5); // he is 17.5 away
  assert.ok(far(pathAt(path, 400), walking(400)) < 4.2);
});

test('Misha fights what she is set on until it falls, and what Rexxar attacks until he stops', () => {
  const him = { x: 50, y: 50 };
  const at = (loop) => (loop < 300 ? { x: 58, y: 50 + loop / 100 } : null);
  const path = (orders) => trail({ points: [0, 47, 50], end: 600, owner: () => him, orders });
  const set = path([{ loop: 100, does: 'fight', at }, { loop: 200, does: 'leave' }]);
  assert.ok(far(pathAt(set, 290), at(290)) < 1.8);
  assert.ok(far(pathAt(set, 400), him) < 4.2);
  const joined = path([{ loop: 100, does: 'join', at }, { loop: 200, does: 'leave' }]);
  assert.ok(far(pathAt(joined, 190), at(190)) < 1.8);
  assert.ok(far(pathAt(joined, 260), him) < 4.2);
});

test('Misha comes along when Rexxar takes the hearthstone', () => {
  const owner = (loop) => (loop < 200 ? { x: 100, y: 50 } : { x: 10, y: 50 });
  const path = trail({ points: [0, 98, 50], end: 400, owner });
  assert.ok(far(pathAt(path, 198), { x: 100, y: 50 }) < 4.1);
  assert.ok(far(pathAt(path, 204), { x: 10, y: 50 }) < 4.1);
  assert.ok(far(pathAt(path, 399), { x: 10, y: 50 }) < 4.1);
});
