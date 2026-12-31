// The panel for one player: their abilities, their quests and the log of what they did.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { LOOPS_PER_SECOND as S } from '../src/model/constants.js';
import { findKit } from '../src/model/heroics.js';
import { entryAt, logOf } from '../src/model/log.js';
import { Camera } from '../src/view/camera.js';
import { EMBLEMS } from '../src/view/emblems.js';
import { chooseLocale, wantTalents } from '../src/text.js';
import { drawingOf, entryWords } from '../src/view/log.js';

const json = (name) => JSON.parse(readFileSync(new URL(`../text/${name}.json`, import.meta.url)));
const icons = readFileSync(new URL('../src/ui/icons.jsx', import.meta.url), 'utf8').replace(/\s+/g, ' ');
const { locales, quests, traits } = json('index');

const still = (x, y) => Float32Array.from(Array.from({ length: 200 }, () => [x, y]).flat());
const body = (x, y, more) => ({ label: 'x', deaths: [], homes: [], track: still(x, y), ...more });
const player = (index, team, bodies, more) => ({
  index, team, bodies, name: `P${index}`, hero: 'Raynor', heroId: 'Raynor', talents: [], quests: [], deaths: [], drinks: null, globes: null, ...more,
});
const match = (players, more) => ({ players, casts: [], events: [], units: [], spans: [], step: 16, over: 3000, ...more });
const kinds = (log) => log.map((e) => [e.loop, e.kind]);

test('a log holds what they did and what happened to them, in order', () => {
  const death = { loop: 900, until: 1200, killer: 1, killers: [1] };
  const me = player(0, 0, [body(50, 50, { deaths: [death], homes: [400] })], {
    talents: [{ loop: 100, name: 'T' }], deaths: [death], drinks: [{ loop: 500 }],
    globes: [{ loop: 600 }, { loop: 600 + S }, { loop: 600 + 2 * S }, { loop: 800 }],
  });
  const mate = player(2, 0, [body(90, 90)]);
  const foe = player(1, 1, [body(50, 52)], {
    deaths: [{ loop: 700, killer: 0, killers: [0] }, { loop: 1500, killer: 2, killers: [0, 2] }, { loop: 1600, killer: 2, killers: [2] }],
  });
  const model = match([me, foe, mate], {
    casts: [
      { loop: 300, by: [0, 0], ability: 'A', on: [1, 0] },
      { loop: 310, by: [0, 0], ability: 'A', again: true },
      { loop: 320, by: [1, 0], ability: 'B' },
    ],
    events: [
      { loop: 1300, type: 'camp', team: 0, key: 'camp.siege', x: 52, y: 50 },
      { loop: 1400, type: 'camp', team: 1, key: 'camp.siege', x: 52, y: 50 },
      { loop: 1450, type: 'camp', team: 0, key: 'camp.siege', x: 90, y: 90 },
    ],
  });
  const log = logOf(model, 0);
  assert.deepEqual(kinds(log), [
    [100, 'talent'], [300, 'cast'], [400, 'hearth'], [500, 'drink'], [600, 'globe'], [700, 'kill'], [800, 'globe'],
    [900, 'death'], [1200, 'return'], [1300, 'camp'], [1500, 'assist'],
  ]);
  assert.equal(log[4].count, 3, 'globes in quick succession are one entry');
  assert.equal(logOf(model, 0), log, 'worked out once');
  assert.deepEqual(kinds(logOf(model, 2)), [[1450, 'camp'], [1500, 'kill'], [1600, 'kill']]);
  assert.ok(log.every((e) => e.body === null));
});

test('a player with several heroes has it told of which', () => {
  const me = player(0, 0, [body(10, 10), body(20, 20, { homes: [50] })]);
  assert.equal(logOf(match([me]), 0)[0].body, 1);
});

test('the entry of a moment is the last one there was', () => {
  const log = [10, 20, 20, 30].map((loop) => ({ loop }));
  assert.deepEqual([5, 10, 19, 20, 29, 99].map((loop) => entryAt(log, loop)), [-1, 0, 0, 2, 2, 3]);
  assert.equal(entryAt([], 5), -1);
});

test('the kit has each basic ability once, from when it was had', () => {
  const uses = [
    { loop: 100, ability: 'A' }, { loop: 200, ability: 'B' }, { loop: 210, ability: 'B', again: true },
    { loop: 300, ability: 'H', heroic: true }, { loop: 400, ability: 'A' }, { loop: 410 },
  ];
  const kit = findKit(uses, [{ loop: 150, name: 'Gives' }], { B: 'Gives' });
  assert.deepEqual(kit.map(({ id, loop, uses: own }) => [id, loop, own.map((u) => u.loop)]), [['A', 0, [100, 400]], ['B', 150, [200]]]);
});

test('every quest starts on a line of its text in every language', () => {
  assert.ok(Object.keys(quests).length > 140);
  for (const code of Object.keys(locales)) {
    const told = { ...json(`tips/${code}`).abilities, ...json(`talents/${code}`).tips };
    for (const [id, line] of Object.entries(quests)) assert.ok(told[id]?.split('\n')[line], `${code} ${id}`);
    for (const id of Object.values(traits).flat()) assert.ok(json(code).abilities[id], `${code} ${id}`);
  }
});

test('a panel moves whoever is looked at aside, and back', () => {
  const camera = new Camera();
  camera.box = { x0: 0, y0: 0, x1: 200, y1: 200 };
  camera.resize(400, 800, { top: 100, bottom: 100, side: 0 });
  const at = { x: 100, y: 100 };
  const seen = () => camera.toScreen(at.x, at.y).map(Math.round);
  camera.lookAt(at, 0, true);
  assert.deepEqual(seen(), [200, 400]);
  camera.shift({ x: 0, y: -150 }, 0, true);
  assert.deepEqual(seen(), [200, 250]);
  camera.follow(at, 0, true);
  assert.deepEqual(seen(), [200, 250]);
  camera.shift({ x: 0, y: 0 }, 1000);
  camera.follow(at, 1000);
  assert.deepEqual(seen(), [200, 250], 'glides from where it was');
  camera.follow(at, 9000);
  assert.deepEqual(seen(), [200, 400]);
});

test('every entry has words and a drawing', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => ({ ok: true, json: async () => JSON.parse(readFileSync(url)) }));
  globalThis.document = { documentElement: {} };
  t.after(() => delete globalThis.document);
  await chooseLocale('enUS', false);
  await wantTalents();
  const me = player(0, 0, [body(50, 50)], { heroic: { name: 'RaynorHeroicAbilityHyperion' } });
  const model = match([me, player(1, 1, [body(50, 50)])]);
  const say = (entry) => {
    const { icon, emblem } = drawingOf(entry);
    assert.ok(icon ? icons.includes(` ${icon}: `) : EMBLEMS.includes(emblem), `${entry.kind} ${icon ?? emblem}`);
    return entryWords({ body: null, ...entry }, model, me).text;
  };
  assert.equal(say({ kind: 'cast', ability: null, heroic: true, on: null }), 'Hyperion');
  assert.equal(say({ kind: 'kill', victim: 1 }), 'Killed Raynor');
  assert.match(say({ kind: 'talent', name: 'gone', tier: 2 }), /^Level 7: /);
  assert.match(say({ kind: 'globe', count: 3 }), / ×3$/);
  for (const entry of [{ kind: 'death', killer: 1 }, { kind: 'death', killer: -1 }, { kind: 'return' }, { kind: 'hearth' }, { kind: 'drink' }, { kind: 'assist', victim: 1 }, { kind: 'camp', key: 'camp.siege' }]) {
    assert.ok(say(entry) && !/undefined|\{/.test(say(entry)), entry.kind);
  }
});
