// What abilities do: that every language tells all of it, and that numbers grow as in the game.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { aboutAt } from '../src/model/about.js';
import { spelled, tipOf } from '../src/tips.js';
import { besidePortrait, besideRow, besideSlot } from '../src/view/cards.js';
import { Numbers, rounded } from '../tools/extract/numbers.mjs';

const json = (name) => JSON.parse(readFileSync(new URL(`../text/${name}.json`, import.meta.url)));
const { locales, keys } = json('index');
const tips = Object.fromEntries(Object.keys(locales).map((code) => [code, json(`tips/${code}`)]));
const words = (lines) => lines.map((parts) => parts.map((p) => p.text).join('')).join('\n');

test('numbers grow with the level, and the rest stays', () => {
  const tip = 'Deals [80~4] damage over [3] seconds.\nHeals [1.5~4~2].';
  assert.equal(words(spelled(tip, 1, 'en-US')), 'Deals 80 damage over 3 seconds.\nHeals 1.5.');
  assert.equal(words(spelled(tip, 20, 'en-US')), 'Deals 169 damage over 3 seconds.\nHeals 3.16.');
  assert.equal(words(spelled(tip, 20, 'de-DE')), 'Deals 169 damage over 3 seconds.\nHeals 3,16.');
  assert.deepEqual(spelled(tip, 1, 'en-US')[0][1], { text: '80', lit: true });
});

test('a heroic is told by its talent, or by the ability that gives', () => {
  const some = { abilities: { A: 'does a' }, heroics: { T: '=A', U: 'does u' } };
  assert.equal(tipOf(some, { talent: 'T' }), 'does a');
  assert.equal(tipOf(some, { talent: 'U' }), 'does u');
  assert.equal(tipOf(some, { ability: 'A' }), 'does a');
  assert.equal(tipOf(some, { ability: 'gone' }), undefined);
  assert.equal(tipOf(some, { talent: 'gone' }), undefined);
});

test('every language tells of the same abilities, in full', () => {
  const { abilities, heroics } = tips.enUS;
  assert.ok(Object.keys(abilities).length > 700 && Object.keys(heroics).length > 150);
  for (const [code, told] of Object.entries(tips)) {
    assert.deepEqual(Object.keys(told.abilities).sort(), Object.keys(abilities).sort(), code);
    assert.deepEqual(Object.keys(told.heroics).sort(), Object.keys(heroics).sort(), code);
    for (const [id, tip] of [...Object.entries(told.abilities), ...Object.entries(told.heroics)]) {
      if (tip[0] === '=') {
        assert.ok(told.abilities[tip.slice(1)], `${code} ${id}`);
        continue;
      }
      const text = words(spelled(tip, 20, 'en-US'));
      assert.ok(text.trim(), `${code} ${id} is empty`);
      assert.doesNotMatch(text, /[~[\]<>]|NaN|undefined|Infinity/, `${code} ${id}`);
    }
  }
});

test('every talent there is today has a name and is told in every language', () => {
  const { heroes } = JSON.parse(readFileSync(new URL('../public/pack/manifest.json', import.meta.url)));
  const today = Object.values(heroes).flatMap((hero) => (hero.talents ?? []).map(([id]) => id));
  assert.ok(today.length > 1900);
  const known = Object.keys(json('talents/enUS').names).sort();
  for (const code of Object.keys(locales)) {
    const { names, tips: told } = json(`talents/${code}`);
    assert.deepEqual(Object.keys(names).sort(), known, code); // older ones too
    for (const id of today) assert.ok(names[id] && told[id], `${code} ${id}`);
    for (const [id, tip] of Object.entries(told)) assert.doesNotMatch(words(spelled(tip, 20, 'en-US')), /[~[\]<>]|NaN|undefined|Infinity/, `${code} ${id}`);
  }
});

test('the card of a talent keeps off it, and on the screen', () => {
  const slot = (left, top) => ({ left, right: left + 40, top, bottom: top + 40 });
  assert.deepEqual(besideSlot(slot(500, 100), [300, 200], [1920, 1080]), [370, 144]);
  assert.deepEqual(besideSlot(slot(500, 900), [300, 200], [1920, 1080]), [370, 696]);
  assert.deepEqual(besideSlot(slot(200, 180), [300, 200], [844, 390]), [244, 180]);
  assert.deepEqual(besideSlot(slot(700, 180), [300, 200], [844, 390]), [396, 180]);
});

test('keys are single letters', () => {
  assert.ok(Object.keys(keys).length > 500);
  for (const [id, key] of Object.entries(keys)) assert.match(key, /^[A-Z]$/, id);
});

test('the card of an ability comes and goes with its use', () => {
  const model = { players: [{ team: 1 }], teams: [{ levels: [] }, { levels: [{ loop: 0, level: 1 }, { loop: 500, level: 7 }] }] };
  const cast = { loop: 600, by: [0, 0], ability: 'A' };
  assert.equal(aboutAt(model, cast, 599), null);
  assert.deepEqual(aboutAt(model, cast, 610).used, { player: 0, ability: 'A', level: 7 });
  assert.equal(aboutAt(model, { ...cast, heroic: true }, 610).used.ability, null);
  assert.equal(aboutAt(model, cast, 5000), null);
});

test('the card of a heroic opens under its portrait, or beside it', () => {
  const portrait = { left: 1850, right: 1910, top: 5, bottom: 95 };
  const [x, y] = besidePortrait(portrait, [300, 200], [1920, 1080], false);
  assert.ok(x + 300 <= 1920 && y >= 95);
  const [left, top] = besidePortrait({ left: 780, right: 844, top: 330, bottom: 380 }, [300, 200], [844, 390], true);
  assert.ok(left + 300 <= 780 && top + 200 <= 390);
});

test('the numbers in a description come from the tables of the game', () => {
  const numbers = new Numbers();
  numbers.add(`<Catalog><const id="$Hit" value="40"/>
    <CEffectDamage id="Base"><Amount value="10"/></CEffectDamage>
    <CEffectDamage id="Bolt" parent="Base"><Amount value="$Hit"/></CEffectDamage>
    <CBehaviorBuff id="Slow"><Duration value="2.5"/></CBehaviorBuff>
    <CHero id="Mage"><LevelScalingArray><Modifications><Catalog value="Effect"/><Entry value="Bolt"/><Field value="Amount"/><Value value="0.04"/></Modifications></LevelScalingArray></CHero></Catalog>`);
  numbers.learn();
  assert.equal(numbers.work('Behavior,Slow,Duration'), 2.5);
  // The game works from left to right, whatever the signs.
  assert.equal(numbers.work('1+1*3'), 6);
  const hit = numbers.told('Effect,Bolt,Amount*2');
  assert.equal(hit.value, 80);
  assert.ok(Math.abs(hit.grows - 0.04) < 1e-9 && hit.steady);
  assert.equal(numbers.told('Effect,Base,Amount').grows, 0);
  assert.equal(rounded(2.456), 2);
  assert.equal(rounded(2.456, 'precision="1"'), 2.5);
});

test('the tip of a row stands before it, or over or under it where there is no room', () => {
  const row = (left) => ({ left, right: left + 1000, top: 400, bottom: 452 });
  assert.deepEqual(besideRow(row(330), [200, 32], [1920, 1080]), [120, 410]);
  assert.deepEqual(besideRow(row(20), [200, 32], [1040, 1080]), [420, 456]);
});
