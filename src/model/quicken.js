// What brings an ability back before its cooldown is over, as the game's texts state it. Only
// what a replay records can count: abilities used, and takedowns. Whatever goes by hits, basic
// attacks or damage taken is not in there, so those abilities may be ready sooner than shown.

import { LOOPS_PER_SECOND } from './constants.js';

/** Stands for the takedowns among the things that happen, next to the ids of abilities. */
export const TAKEDOWN = 'takedown';

const CHROMIE = ['ChromieSandBlast', 'ChromieDragonsBreath', 'ChromieTimeTrap'];
const DEVOURING = 'ZagaraHeroicAbilityDevouringMaw';
const ARMY = 'ArthasHeroicAbilityArmyoftheDead';
const KAELTHAS = ['KaelthasFlamestrike', 'KaelthasLivingBomb', 'KaelthasGravityLapse'];
const UTHER = ['UtherHolyLight', 'UtherHolyRadiance', 'UtherHammerOfJustice'];
const WIZARD = [
  'WizardMagicMissiles', 'WizardArcaneOrb', 'WizardTeleport', 'WizardHeroicAbilityDisintegrate', 'WizardHeroicAbilityWaveOfForce',
];

/**
 * on     what does it: the id of an ability, or a takedown
 * by     the talent it takes, if any
 * of     the abilities it is about: basic ones by their id, heroics by their talent; if none are
 *        named, all of the hero's basic abilities
 * and one of
 * to     they are ready within this many seconds; with `during`, also when used in that time
 * less   they are ready this many seconds sooner
 * faster how much faster they come back `during` that many seconds: 1 is twice as fast
 * next   the same `to` or `less`, for the next of the abilities named here that is used after it
 */
const RULES = [
  { on: 'TalentRewind', to: 0 },
  { on: 'AlarakHastyBargain', to: 0 },
  { on: 'AnduinFlashHealInnerFocus', of: ['AnduinFlashHeal'], to: 0 },
  { on: TAKEDOWN, of: [ARMY], less: 6 },
  { on: 'ChromieTemporalLoop', of: CHROMIE, faster: 5, during: 3 },
  { on: 'ChromieTemporalLoop', by: 'ChromieTemporalLoopStuckInALoop', of: CHROMIE, faster: 2, during: 3 },
  { on: 'ChromieBlessingOfTheBronze', faster: 0.35, during: 8 },
  { on: 'DemonHunterVault', by: 'DemonHunterMasteryRepeatingArrowVault', of: ['DemonHunterHungeringArrow'], to: 0 },
  { on: 'DiabloOverpower', by: 'DiabloTalentDominationOverpower', of: ['DiabloShadowCharge'], to: 0 },
  { on: TAKEDOWN, by: 'FalstadMasteryLightningRodChargedUp', of: ['FalstadLightningRod'], to: 0 },
  { on: TAKEDOWN, by: 'FenixWarpConduit', of: ['FenixWarp'], to: 0 },
  { on: TAKEDOWN, by: 'FenixWarpWarfare', of: ['FenixWarp'], to: 0 },
  { on: 'FirebatNeuralStimpack', faster: 1, during: 5 },
  { on: 'GallTwilightFrenzy', of: ['GallShadowflame', 'GallDreadOrb'], to: 2, during: 6 },
  { on: TAKEDOWN, by: 'HanzoNinjaAssassin', of: ['HanzoNaturalAgilityButton'], to: 0 },
  { on: 'IcyVeins', faster: 2, during: 5 },
  { on: 'KaelthasVerdantSpheres', of: ['KaelthasLivingBomb'], to: 0, next: KAELTHAS },
  { on: TAKEDOWN, of: ['KelThuzadShiftingMalice'], to: 0 },
  { on: 'L90ETCMoshPit', by: 'L90ETCMasteryMoshPitTourBus', of: ['L90ETCPowerslide'], to: 0 },
  { on: 'MaievSpiritOfVengeanceShadowOrbVengeance', of: ['MaievSpiritOfVengeance'], to: 0 },
  { on: 'MalfurionInnervate', by: 'MalfurionRevitalizeInnervateTalent', faster: 0.5, during: 5 },
  { on: 'MalthaelTormentedSouls', of: ['MalthaelWraithStrike'], to: 0 },
  { on: 'MalthaelTormentedSouls', of: ['MalthaelWraithStrike'], to: 2, during: 4 },
  { on: TAKEDOWN, by: 'OrpheaEngulfingOblivion', of: ['OrpheaDread'], to: 5 },
  { on: 'OrpheaFinalToccata', of: ['OrpheaShadowWaltz'], to: 0, during: 5 },
  { on: 'StukovWeightedPustuleReactiveBallistospores', of: ['StukovBioKillSwitch'], to: 0 },
  { on: TAKEDOWN, of: ['SylvanasWitheringFire'], to: 0 },
  { on: 'TychusRunAndGun', by: 'TychusCombatTactician', of: ['TychusMinigunActive'], less: 4 },
  { on: 'UtherBenediction', of: UTHER, less: 10, next: UTHER },
  { on: TAKEDOWN, of: WIZARD, to: 0 },
  { on: TAKEDOWN, by: 'ZagaraMasteryTyrantMaw', of: [DEVOURING], less: 25 },
  { on: 'ZaryaUnyieldingDefender', of: ['ZaryaPersonalBarrier', 'ZaryaShieldAlly'], to: 0 },
];

const loops = (seconds) => seconds === undefined ? undefined : seconds * LOOPS_PER_SECOND;

/**
 * Everything that brings the abilities of one player back sooner.
 * @param uses all of their casts, sorted, heroics too
 * @param talents [{loop, name}]
 * @param takedowns the loops of them, sorted
 * @param isBasic tells whether an ability of theirs is one of the hero's basic ones
 * @returns a function that has it for one ability, by its id or its talent:
 *   {spurs: [{loop, to?, less?}], spells: [{loop, end, to?, faster?}], eased: Map of the loop of
 *   a use to {to?, less?}}, all in loops
 */
export function quickenings(uses, talents, takedowns, isBasic) {
  const things = Map.groupBy(uses, (u) => u.ability);
  things.set(TAKEDOWN, takedowns.map((loop) => ({ loop })));
  const found = RULES.flatMap((rule) => {
    const from = rule.by ? talents.find((t) => t.name === rule.by)?.loop : 0;
    const when = (things.get(rule.on) ?? []).filter((u) => u.loop >= from);
    return when.length ? [{ rule, when }] : [];
  });

  return (id) => {
    const spurs = [];
    const spells = [];
    const eased = new Map();
    for (const { rule, when } of found) {
      if (rule.of ? !rule.of.includes(id) : !isBasic(id)) continue;
      const cut = { to: loops(rule.to), less: loops(rule.less) };
      for (const { loop } of when) {
        if (rule.next) {
          const use = uses.find((u) => u.loop >= loop && rule.next.includes(u.ability));
          if (use?.ability === id) eased.set(use.loop, cut);
        } else if (rule.during) {
          spells.push({ loop, end: loop + loops(rule.during), to: cut.to, faster: rule.faster });
        } else spurs.push({ loop, ...cut });
      }
    }
    return { spurs: spurs.sort((a, b) => a.loop - b.loop), spells, eased };
  };
}
