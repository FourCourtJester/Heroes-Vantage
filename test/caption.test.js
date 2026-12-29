import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caption, syllables } from '../src/view/names.js';

test('a portrait is captioned with its player, or its hero where that says more', () => {
  const player = { index: 0, hero: 'Tracer', heroId: 'Tracer', name: 'Somebody', ai: false };
  const hero = caption({ ...player, ai: true }, true);
  assert.equal(caption(player, true), 'Somebody');
  assert.notEqual(hero, 'Somebody');
  assert.equal(caption(player, false), hero);
  assert.equal(caption({ ...player, name: '' }, true), hero);
});

test('a long name breaks between its words, or in the middle', () => {
  assert.deepEqual(syllables('DragonSlayer99'), ['Dragon', 'Slayer', '99']);
  assert.deepEqual(syllables('Lightbringer'), ['Lightb', 'ringer']);
  assert.deepEqual(syllables('Ana'), ['Ana']);
  assert.equal(syllables('ÉclairDuNord').join(''), 'ÉclairDuNord');
});
