import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { findKit } from '../src/model/heroics.js';
import { wholeKit } from '../src/model/kit.js';

const json = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const { keys, kits, traits, quests } = json('text/index.json');
const keyOf = (id) => keys[id];
const kitFor = (hero, { talents = [], kit } = {}) =>
  wholeKit({ talents: talents.map((name, i) => ({ name, loop: (i + 1) * 100 })), kit }, kits[hero], keyOf);
const layout = (kit) => kit.map(({ hotkey, id }) => `${hotkey} ${id}`);

test('a hero has all their abilities from the start, used or not, each on its key', () => {
  assert.deepEqual(layout(kitFor('Jaina')), ['Q JainaFrostbolt', 'W JainaBlizzard', 'E JainaConeOfCold']);
  assert.deepEqual([...new Set(kitFor('Deathwing').map((k) => k.hotkey))], ['Q', 'W', 'E', '1', 'Z', 'R']);
});

test('what a talent gives is there from when it is picked', () => {
  const none = kitFor('LostVikings');
  assert.deepEqual(layout(none), ['Z LostVikingsGoGoGo']);
  const some = kitFor('LostVikings', { talents: ['LostVikingsMasteryVikingBribery', 'LostVikingsMasterySpinToWin'] });
  assert.deepEqual(some.map(({ hotkey, loop }) => [hotkey, loop]), [['Q', 200], ['E', 100], ['Z', 0]]);
});

test('what has no key of its own goes on the number keys in the order it came', () => {
  const all = [['A', 'Late'], ['B', 'Early'], ['C']];
  const player = { talents: [{ name: 'Early', loop: 5 }, { name: 'Late', loop: 9 }], kit: [] };
  assert.deepEqual(layout(wholeKit(player, all, (id) => ({ C: 'W' })[id])), ['W C', '1 B', '2 A']);
});

test('what was used keeps its uses, and of a computer player nothing is claimed', () => {
  const use = { id: 'JainaBlizzard', loop: 0, uses: [{ loop: 7 }], spent: [{ loop: 7, until: 90, sure: true }] };
  const kit = kitFor('Jaina', { kit: [use] });
  assert.deepEqual(kit.find((k) => k.id === 'JainaBlizzard').uses, use.uses);
  assert.deepEqual(kit.find((k) => k.id === 'JainaFrostbolt').spent, []);
  assert.ok(kitFor('Jaina', { kit: [] }).every((k) => k.spent === null));
});

test('every hero has a kit, and nobody more than one quest from the start', () => {
  for (const hero of Object.keys(json('text/enUS.json').heroes)) if (json('abilities.json').heroes[hero]) assert.ok(kits[hero], hero);
  for (const [hero, ids] of Object.entries(traits)) {
    assert.equal(ids.length, 1, hero);
    assert.ok(ids[0] in quests, hero);
  }
  assert.deepEqual(traits.Jaina, ['JainaTraitFrostbite']);
});

test('the quests from the start have their pictures', () => {
  const { heroes } = json('public/pack/manifest.json');
  for (const [hero, [id]] of Object.entries(traits)) assert.ok(heroes[hero].abilities.some((a) => a.id === id && a.icon), hero);
});

test('what a quest unlocks counts from its first use', () => {
  const uses = [900, 2400].map((loop) => ({ ability: 'JainaIceBlockActivate', loop }));
  assert.equal(findKit(uses, [], {})[0].loop, 900);
});
