import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTrack } from '../src/model/movement.js';
import { share } from '../src/view/backdrop.js';

const HALL = { x: 0, y: 0 };
const at = (loop, x, more) => ({ loop, x, y: 0, ...more });
const press = (loop) => ({ loop, kind: 'hearth' });
const hearths = (hero) => buildTrack({ hall: HALL, anchors: [at(0, 100), at(800, 0)], ...hero }, 1600).hearths;

test('the hearth sign lasts from the button press until the hero is home', () => {
  const [[from, to], ...more] = hearths({ commands: [press(200)] });
  assert.equal(from, 200);
  assert.ok(Math.abs(to - 304) <= 8, `home at ${to}`);
  assert.deepEqual(more, []);
});

test('an order breaks the hearthstone off', () => {
  const commands = [press(200), { loop: 240, kind: 'move', x: 90, y: 0 }];
  assert.deepEqual(hearths({ anchors: [at(0, 100), at(800, 90)], commands }), [[200, 240]]);
});

test('so does a hit', () => {
  assert.deepEqual(hearths({ anchors: [at(0, 100), at(250, 100, { struck: true }), at(800, 100)], commands: [press(200)] }), [[200, 250]]);
});

test('there is no hearth sign at home', () => {
  assert.deepEqual(hearths({ anchors: [at(0, 2), at(800, 2)], commands: [press(200)] }), []);
});

test('a bright painting is dimmed more than a dark one, and none is left as it is', () => {
  const grey = (n) => share([n, n, n, 255]);
  assert.equal(grey(0), 0.5);
  assert.ok(grey(60) > grey(100));
  assert.equal(grey(255), 0.14);
});
