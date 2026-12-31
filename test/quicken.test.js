import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOPS_PER_SECOND } from '../src/model/constants.js';
import { BASICS, COOLDOWNS } from '../src/model/cooldowns.js';
import { findKit, spentTimes } from '../src/model/heroics.js';
import { quickenings } from '../src/model/quicken.js';

const at = (seconds) => seconds * LOOPS_PER_SECOND;
const cast = (ability, ...times) => times.map((s) => ({ loop: at(s), ability }));

/** How long an ability was away after each use of it, in seconds, as [from, until]. */
function away(id, uses, { talents = [], takedowns = [], given = {} } = {}) {
  const sorted = uses.flat().sort((a, b) => a.loop - b.loop);
  const sooner = quickenings(sorted, talents, takedowns.map(at), (a) => a in BASICS && !given[a]);
  const { spent } = findKit(sorted, talents, given, sooner).find((k) => k.id === id);
  return spent.map((s) => [s.loop, s.until].map((loop) => Math.round((loop / LOOPS_PER_SECOND) * 10) / 10));
}

test('an ability that resets another one does so only with its talent, from when that is picked', () => {
  const uses = [cast('DemonHunterHungeringArrow', 100, 200), cast('DemonHunterVault', 102, 203)];
  const [wait] = BASICS.DemonHunterHungeringArrow;
  assert.deepEqual(away('DemonHunterHungeringArrow', uses), [[100, 100 + wait], [200, 200 + wait]]);
  const talents = [{ name: 'DemonHunterMasteryRepeatingArrowVault', loop: at(150) }];
  assert.deepEqual(away('DemonHunterHungeringArrow', uses, { talents }), [[100, 100 + wait], [200, 203]]);
});

test('Rewind brings back the basic abilities, not those of other talents', () => {
  const uses = [cast('MuradinThunderclap', 100), cast('Stoneform', 100), cast('TalentRewind', 101)];
  assert.deepEqual(away('MuradinThunderclap', uses, { given: { Stoneform: 'x' } }), [[100, 101]]);
  assert.ok(away('Stoneform', uses, { given: { Stoneform: 'x' } })[0][1] > 101);
});

test('Verdant Spheres count for the next ability alone', () => {
  const [wait] = BASICS.KaelthasLivingBomb;
  const bomb = 'KaelthasLivingBomb';
  // The bomb it is spent on is ready again at once, so it was never away.
  assert.deepEqual(away(bomb, [cast('KaelthasVerdantSpheres', 100), cast(bomb, 101, 102)]), [[102, 102 + wait]]);
  const other = [cast('KaelthasVerdantSpheres', 100), cast('KaelthasFlamestrike', 101), cast(bomb, 102)];
  assert.deepEqual(away(bomb, other), [[102, 102 + wait]]);
});

test('time goes faster for an ability while a spell lasts, whichever of them came first', () => {
  const jet = 'FirebatJetPropulsion';
  const given = { FirebatNeuralStimpack: 'FirebatNeuralStimpack' };
  const [cooldown] = BASICS[jet];
  assert.equal(cooldown, 10);
  // One second as usual, then nine at twice the speed.
  assert.deepEqual(away(jet, [cast(jet, 100), cast('FirebatNeuralStimpack', 101)], { given }), [[100, 105.5]]);
  assert.deepEqual(away(jet, [cast(jet, 103), cast('FirebatNeuralStimpack', 100)], { given }), [[103, 111]]);
});

test('takedowns bring back what the game says they do, heroics too', () => {
  const talent = 'ArthasHeroicAbilityArmyoftheDead';
  const sooner = quickenings([], [], [at(110), at(120)], () => false);
  const [span] = spentTimes({ name: talent, loop: 0 }, [], [{ loop: at(100) }], sooner(talent));
  assert.equal((span.until - span.loop) / LOOPS_PER_SECOND, COOLDOWNS[talent][0] - 12);
  assert.deepEqual(away('WizardArcaneOrb', [cast('WizardArcaneOrb', 100)], { takedowns: [90, 103] }), [[100, 103]]);
});
