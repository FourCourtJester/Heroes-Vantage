import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { abilityOf, believed, heroicNumber, namesFor } from '../src/model/abilities.js';
import { findFights } from '../src/model/fights.js';

const TABLE = {
  heroes: { Ann: { Bolt: 'EffectTarget', Shout: 'EffectInstant' }, Bob: { Hook: 'EffectTarget' } },
  talents: {},
  heroics: { AnnHeroicBolt: ['Bolt'] },
  builds: { 100: [501, 502, 0], 101: 100, 102: [601, 602, 603] },
};
const aim = (link, loop = 0) => ({ kind: 'aim', link, slot: 0, loop, x: 1, y: 2 });
const press = (link, loop = 0) => ({ kind: 'cast', link, slot: 0, loop });

test('abilities go by the numbers of the version a match was played on', () => {
  assert.equal(namesFor(TABLE, [102]).Bob.get(603).id, 'Hook');
  assert.equal(namesFor(TABLE, [102]).Ann.get(501), undefined);
  assert.equal(namesFor(TABLE, [999, 101]).Ann.get(502).id, 'Shout'); // 101 is the same as 100
  assert.equal(namesFor(TABLE, [100]).Bob.size, 0); // not in the game yet
  assert.deepEqual(namesFor(TABLE, [undefined, 999]), {});
  assert.deepEqual(namesFor(null, [100]), {});
});

test('names that contradict how a hero was played are not believed', () => {
  const { Ann } = namesFor(TABLE, [100]);
  const fair = Array.from({ length: 30 }, () => aim(501));
  assert.equal(believed(Ann, fair), Ann);
  assert.equal(believed(Ann, [...fair, aim(502)]), Ann); // once is an oddity
  assert.equal(believed(Ann, [...fair, ...Array.from({ length: 10 }, () => aim(502))]).size, 0);
  assert.equal(believed(undefined, fair).size, 0);
});

test('an ability is only named where that is certain', () => {
  const { Ann } = namesFor(TABLE, [100]);
  assert.equal(abilityOf(Ann, aim(501)), 'Bolt');
  assert.equal(abilityOf(Ann, press(502)), 'Shout');
  assert.equal(abilityOf(Ann, aim(502)), undefined); // nobody aims a shout
  assert.equal(abilityOf(Ann, { ...press(502), slot: 1 }), undefined); // calling it off, say
  assert.equal(abilityOf(Ann, aim(777)), undefined);
});

test('the table knows which number the heroic taken has', () => {
  const { Ann } = namesFor(TABLE, [100]);
  assert.equal(heroicNumber(TABLE, Ann, { name: 'AnnHeroicBolt' }, []), 501);
  assert.equal(heroicNumber(TABLE, Ann, { name: 'Shout' }, []), 502);
  assert.equal(heroicNumber(TABLE, Ann, { name: 'Unheard' }, []), undefined);
  assert.equal(heroicNumber(TABLE, new Map(), { name: 'AnnHeroicBolt' }, []), undefined);
  assert.equal(heroicNumber(null, Ann, null, []), undefined);
});

test('what heroes use on the map comes with its name', () => {
  const names = namesFor(TABLE, [100]).Ann;
  const ann = { team: 0, bodies: [{ deaths: [] }], heroic: 502, names, commands: [aim(501, 100), press(502, 200), aim(777, 300)] };
  const { casts } = findFights([], [ann]);
  assert.deepEqual(casts.map((c) => [c.loop, c.ability, !!c.heroic]), [[100, 'Bolt', false], [200, 'Shout', true], [300, undefined, false]]);
});

test('every version in the table has a number for every ability it lists', () => {
  const table = JSON.parse(readFileSync(new URL('../abilities.json', import.meta.url)));
  const count = Object.values(table.heroes).flatMap(Object.keys).length;
  for (const [build, numbers] of Object.entries(table.builds)) {
    const list = typeof numbers === 'number' ? table.builds[numbers] : numbers;
    assert.equal(list?.length, count, build);
    assert.ok(list.every((n) => Number.isInteger(n) && n >= 0), build);
  }
  assert.ok(Object.values(table.heroics).flat().length > 150);
});
