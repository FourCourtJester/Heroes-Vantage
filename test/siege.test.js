import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EFFORT, lifeOf, openedAt, siegeAt, sieges } from '../src/model/siege.js';
import { structureKind } from '../src/model/units.js';

const S = 16;
const CORE = { shield: 1 / 3, heals: false };
const GENERAL = { shield: 0, heals: true };
const town = (kind, y, died = null) => ({ kind, team: 0, x: 40, y, born: 0, died: died && died * S, owners: [], type: '' });
const every = (seconds, heroes) => Array(seconds).fill(heroes);

test('a core opens with the last town of one lane', () => {
  const towns = [
    town('fort', 10, 100), town('fort', 50, 200), town('fort', 90),
    town('keep', 12, 400), town('keep', 50, 300), town('keep', 88, 250),
  ];
  assert.equal(openedAt(towns, 0), 300 * S);
  assert.equal(openedAt(towns.map((t) => ({ ...t, died: t.kind === 'keep' ? null : 5 })), 0), Infinity);
  assert.equal(openedAt([], 0), 0);
});

test('its shield goes first and comes back, and its life does not', () => {
  const fifth = every(Math.round(EFFORT / 5), 1);
  assert.equal(lifeOf(fifth, false, CORE).at(-1), 1);
  const poked = lifeOf([...fifth, ...every(90, 0), ...fifth, ...every(90, 0)], false, CORE);
  assert.equal(poked.at(-1), 1);
  const hurt = lifeOf([...every(Math.round(EFFORT / 2), 1), ...every(200, 0)], false, CORE);
  assert.ok(hurt.at(-1) < 0.8 && hurt.at(-1) > 0.7);
});

test('a core that fell has nothing left then, and one that held always has', () => {
  for (const heroes of [0.5, 5]) {
    const life = lifeOf(every(40, heroes), true, CORE);
    assert.ok(life.at(-1) < 0.01 && life.at(-6) > 0.01, `${heroes}`);
  }
  assert.ok(lifeOf(every(100, 5), false, CORE).at(-1) > 0);
  assert.equal(lifeOf(every(30, 0), true, CORE).at(-1), 1); // given up, not brought down
});

test('a siege long before the last one is not made to bring it down', () => {
  const life = lifeOf([...every(30, 1), ...every(100, 0), ...every(20, 1)], true, CORE);
  assert.ok(life[40] > 0.8);
  assert.ok(life.at(-1) < 0.01);
});

test('a general heals when he is left alone', () => {
  const life = lifeOf([...every(40, 1), ...every(80, 0)], false, GENERAL);
  assert.ok(life[39] < 0.5);
  assert.equal(life.at(-1), 1);
});

const match = (type, attacked, towns = []) => {
  const core = { kind: 'core', team: 0, x: 0, y: 0, born: 0, died: null, owners: [], type };
  const track = [];
  for (let i = 0; i <= 300; i++) track.push(5, 5);
  const bodies = [{ born: 0, track, deaths: [] }];
  const model = { structures: [core, ...towns], units: [], loops: 300 * S, step: S, players: [{ team: 1, bodies }] };
  return { core, model: { ...model, sieges: sieges(model, [attacked.map((s) => s * S)]) } };
};

test('a core is safe until it opens, and then as hurt as heroes made it', () => {
  const lane = [{ ...town('keep', 0, 100), x: 300 }];
  const { core, model } = match('KingsCore', Array.from({ length: 60 }, (_, i) => 100 + i), lane);
  assert.equal(siegeAt(model, core, 99 * S), 'shielded');
  assert.equal(siegeAt(model, core, 101 * S), 'whole');
  const names = model.sieges[0].states.map((s) => s.state);
  assert.deepEqual(names, ['hurt', 'critical']);
  assert.equal(siegeAt(model, core, 299 * S), 'critical'); // it stands, and stays broken
  assert.equal(siegeAt({ ...model, sieges: undefined }, core, 200 * S), null);
});

test('the generals of Alterac Pass are cores who are never safe, and harder to hurt with a keep standing', () => {
  assert.equal(structureKind('VanndarStormpike'), 'core');
  assert.equal(structureKind('DrekThar'), 'core');
  const told = Array.from({ length: 50 }, (_, i) => 100 + i);
  const bare = match('DrekThar', told);
  const kept = match('DrekThar', told, [{ ...town('keep', 0), x: 300 }]);
  assert.equal(siegeAt(bare.model, bare.core, 0), 'whole');
  const since = ({ model }) => model.sieges[0].states.find((s) => s.state === 'hurt').loop;
  assert.ok(since(kept) >= since(bare));
});
