import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aboutAt, coreAt, guardsOf } from '../src/model/about.js';
import { coreHealth } from '../src/model/shots.js';
import { placeCard } from '../src/view/cards.js';

const S = 16;
const model = (more = {}) => ({ gates: 38 * S, map: { id: 'DragonShire' }, structures: [], spans: [], ...more });
const building = (kind, team, more = {}) => ({ kind, team, x: 10, y: 10, born: 0, died: null, owners: [], ...more });
const site = (label, more = {}) => ({ kind: 'site', label, team: null, born: 0, died: null, owners: [], path: [0, 50, 60], ...more });

test('a building stands until it falls, and nothing tells that it will', () => {
  const fort = building('fort', 1, { died: 300 * S });
  assert.deepEqual(aboutAt(model(), fort, 299 * S).lines, [{ key: 'about.standing' }]);
  assert.deepEqual(aboutAt(model(), fort, 300 * S).lines, [{ key: 'about.fell', at: 300 * S }]);
});

test('a core tells how it stands, and that this is an estimate', () => {
  const core = building('core', 0, { died: 500 * S });
  const siege = { open: 200 * S, states: [{ loop: 300 * S, state: 'hurt' }, { loop: 400 * S, state: 'critical' }] };
  const played = model({ sieges: [siege, null] });
  const at = (seconds) => aboutAt(played, core, seconds * S);
  assert.deepEqual([199, 200, 300, 400, 500].map((s) => at(s).lines[0].key),
    ['about.shielded', 'about.whole', 'about.hurt', 'about.critical', 'about.fell']);
  assert.ok(!at(199).texts.includes('about.estimate'));
  assert.ok(at(200).texts.includes('about.estimate'));
  assert.equal(coreAt(played, core, 400 * S), null);
  assert.deepEqual(aboutAt(model(), core, 100 * S).lines, []);
});

test('a general of Alterac Pass goes by his name', () => {
  const played = model({ map: { id: 'AlteracPass' }, sieges: [{ open: 0, states: [] }, null] });
  const { title, lines, texts } = aboutAt(played, building('core', 0, { type: 'DrekThar' }), 100 * S);
  assert.equal(title, 'general.DrekThar');
  assert.deepEqual(lines, [{ key: 'about.whole' }]);
  assert.deepEqual(texts, ['about.estimate', 'about.core.alterac', 'about.general']);
});

test('a town that changes hands leaves one card, not two', () => {
  const lost = building('fort', 1, { died: 400 * S });
  const won = building('fort', 0, { born: 402 * S });
  const towers = model({ map: { id: 'TowersOfDoom' }, cores: [], structures: [lost, won] });
  assert.equal(aboutAt(towers, won, 401 * S), null);
  assert.equal(aboutAt(towers, lost, 401 * S).lines[0].key, 'about.fell');
  assert.equal(aboutAt(towers, lost, 402 * S), null);
  assert.deepEqual(aboutAt(towers, won, 402 * S).lines, [{ key: 'about.since', at: 402 * S }]);
});

test('every shot takes one from a core, which stands until it falls', () => {
  const structures = [building('core', 0, { x: 0 }), building('core', 1, { x: 200, died: 500 * S })];
  const [blue, red] = coreHealth({
    structures,
    loops: 600 * S,
    altars: [{ loop: 100 * S, team: 0, worth: 4 }, { loop: 480 * S, team: 0, worth: 50 }],
    bosses: [{ loop: 200 * S, team: 1 }],
    sappers: [{ loop: 300 * S, team: 1, x: 2, y: 10 }, { loop: 310 * S, team: 1, x: 90, y: 10 }],
  });
  assert.equal(blue.hits.at(-1).left, 40 - 4 - 1);
  assert.equal(red.hits[3].left, 36);
  assert.equal(red.hits.at(-1).left, 1);
  const played = model({ cores: [blue, red], structures });
  assert.equal(coreAt(played, structures[1], 99 * S), null);
  assert.deepEqual(coreAt(played, structures[1], 110 * S), { left: 36, max: 40 });
  assert.deepEqual(aboutAt(played, structures[1], 99 * S).health, { left: 40, max: 40 });
});

test('all six towns fire at the core without an altar', () => {
  const towns = Array.from({ length: 6 }, (_, i) => building('fort', 0, { x: 20 * i, born: i === 5 ? 100 * S : 0 }));
  const structures = [building('core', 0), building('core', 1), ...towns];
  const [, red] = coreHealth({ structures, altars: [], bosses: [], sappers: [], loops: 140 * S });
  assert.deepEqual(red.hits.map((h) => h.loop / S), [106, 112, 118, 124, 130, 136, 139]);
});

test('a camp counts down to its return', () => {
  const guards = guardsOf(['MercDefenderSiegeGiant', 'MercDefenderSiegeGiant']);
  assert.deepEqual(guards, [{ name: 'giant', count: 2 }]);
  const camp = { x: 1, y: 1, kind: null, boss: false, guards, captures: [{ loop: 100 * S, team: 0 }], up: [[65 * S, 100 * S]] };
  const at = (loop) => aboutAt(model(), camp, loop);
  assert.equal(at(70 * S).title, 'camp.siege');
  assert.equal(at(70 * S).lines[0].key, 'ready');
  assert.deepEqual(at(20 * S).lines[0], { key: 'respawns', wait: 45 * S });
  // The replay ends before it is back, which the card must not give away.
  assert.deepEqual(at(110 * S).lines[0], { key: 'respawns', wait: 167 * S });
  assert.deepEqual(at(110 * S).lines[1], { key: 'about.last', at: 100 * S, team: 0 });
  assert.ok(!at(300 * S).lines.some((l) => l.key === 'respawns'));
});

test('an objective tells what is announced about it, and only there', () => {
  const spans = [{ from: 100 * S, to: 130 * S, key: 'shrine.soon', emblem: 'shrine', until: 130 * S, x: 50, y: 60 }];
  const here = site('shrine');
  const there = site('shrine', { path: [0, 90, 60] });
  assert.deepEqual(aboutAt(model({ spans }), here, 110 * S).lines, [{ key: 'shrine.soon', wait: 20 * S }]);
  assert.deepEqual(aboutAt(model({ spans }), there, 110 * S).lines, []);
  assert.deepEqual(aboutAt(model({ spans }), here, 90 * S).lines, []);
});

test('a mine shaft says when the mines open, that they are open, and nothing in between', () => {
  const spans = [
    { from: 100 * S, to: 130 * S, key: 'mines.soon', emblem: 'mine', until: 130 * S },
    { from: 130 * S, to: 200 * S, key: 'mines', emblem: 'mine' },
  ];
  const at = (seconds) => aboutAt(model({ spans }), site('shaft', { kind: 'shaft' }), seconds * S).lines;
  assert.deepEqual(at(110), [{ key: 'mines.soon', wait: 20 * S }]);
  assert.deepEqual(at(150), [{ key: 'ready' }]);
  assert.deepEqual(at(210), []);
});

test('the undead of the mines, their skulls and their boss each say what they are for', () => {
  for (const [kind, label] of [['undead', 'undead'], ['pickup', 'skull'], ['titan', 'mines.boss']]) {
    const { title, lines, texts } = aboutAt(model(), site(label, { kind }), 10 * S);
    assert.deepEqual([title, lines, texts], [label, [], [`about.${label}`]]);
  }
});

test('a place that is held says since when', () => {
  const shrine = site('shrine.sun', { owners: [{ loop: 200 * S, team: 1 }] });
  const { team, lines } = aboutAt(model(), shrine, 210 * S);
  assert.equal(team, 1);
  assert.deepEqual(lines, [{ key: 'about.since', at: 200 * S }]);
});

test('a card stays between the top bar and the replay box, and off what it is about', () => {
  const box = { x0: 0, y0: 0, x1: 100, y1: 100 };
  const camera = (width, height, foot) => ({ width, height, inset: { bottom: 100 }, box, toScreen: () => [0, foot] });
  const wide = camera(1000, 700, 600);
  assert.deepEqual(placeCard({ x: 500, y: 400, r: 20 }, [200, 100], wide, 80), [400, 270]);
  assert.deepEqual(placeCard({ x: 500, y: 130, r: 20 }, [200, 100], wide, 80), [400, 160]);
  assert.equal(placeCard({ x: 5, y: 400, r: 20 }, [200, 100], wide, 80)[0], 6);
  assert.equal(placeCard({ x: 500, y: 40, r: 20 }, [200, 100], wide, 80), null);
  const [x, y] = placeCard({ x: 300, y: 180, r: 20 }, [200, 180], camera(700, 380, 300), 60);
  assert.ok(x >= 330 && y >= 60);
  assert.deepEqual(placeCard({ x: 100, y: 300, r: 10 }, [200, 100], camera(390, 844, 500), 140), [95, 510]);
});
