// Sorts the game's internal unit names into the few kinds the viewer draws.

const NOT_DRAWN =
  /Globe|Dummy|Missile|Blocker|Sconce|Tracker|Camera|Destroyed|Cocoon|Zerged|Preview|Warning|Icon(?!A$|B$|C$)/;

const STRUCTURES = [
  [/^\w*Core$|^VanndarStormpike$|^DrekThar$/, 'core'], // the two generals of Alterac Pass
  [/^Town.*TownHallL3/, 'keep'],
  [/^Town.*TownHall/, 'fort'],
  [/CannonTower/, 'tower'],
  [/Moonwell/, 'well'],
  [/^Town.*Gate/, 'gate'],
  [/^Town.*Wall/, 'wall'],
];

export function structureKind(type) {
  if (/Destroyed|Dummy|Blocker|Dead$/.test(type)) return null;
  for (const [pattern, kind] of STRUCTURES) if (pattern.test(type)) return kind;
  return null;
}

// Objective units: how they are drawn, and the key of the word on their label.
const OBJECTIVES = {
  DiabloShrine: ['site', 'shrine'],
  DragonShireShrineSun: ['site', 'shrine.sun'],
  DragonShireShrineMoon: ['site', 'shrine.moon'],
  DragonballCaptureBeacon: ['site', 'dragon'],
  VehicleDragon: ['titan', 'dragon'],
  LuxoriaTemple: ['site', 'temple'],
  ZergHiveControlBeacon: ['site', 'beacon'],
  ScoringAltar: ['site', 'altar'],
  SoulCage: ['site', 'gems'],
  ControlPointMinimapIconA: ['site', 'point'],
  ControlPointMinimapIconB: ['site', 'point'],
  ControlPointMinimapIconC: ['site', 'point'],
  VolskayaVehicle: ['titan', 'protector'],
  Payload_Neutral: ['titan', 'payload'],
  WarheadSingle: ['pickup', 'warhead'],
  WarheadDouble: ['pickup', 'warhead'],
  WarheadTriple: ['pickup', 'warhead'],
  WarheadDropped: ['pickup', 'warhead'],
  Seed: ['pickup', 'seed'],
  GardenTerror: ['titan', 'terror'],
  RavenLordTribute: ['site', 'tribute'],
  GhostShipBeacon: ['site', 'blackheart'],
  DocksPirateCaptain: ['site', 'blackheart'],
  DocksTreasureChest: ['pickup', 'chest'],
  UnderworldSummonedBoss: ['titan', 'golem'],
  UnderworldBoss: ['titan', 'mines.boss'],
  UnderworldMinion: ['undead', 'undead'],
  UnderworldRangedMinion: ['undead', 'undead'],
  ItemUnderworldPowerup: ['pickup', 'skull'],
  HoleLadderDown: ['shaft', 'shaft'],
  HoleLadderUp: ['shaft', 'shaft'],
  SoulEater: ['titan', 'webweaver'],
  AVMinimapIcon: ['site', 'prison'],
  AllianceCavalry: ['titan', 'cavalry.0'],
  HordeCavalry: ['titan', 'cavalry.1'],
  BossDuelBossHeaven: ['titan', 'immortal'],
  BossDuelBossHell: ['titan', 'immortal'],
  BossDuelLanerHeaven: ['titan', 'immortal'],
  BossDuelLanerHell: ['titan', 'immortal'],
  MercPunisherLaner: ['titan', 'punisher'],
  WatchTowerCaptureBeacon: ['watch', ''],
};

/** {kind, label} for a unit worth drawing, or null. */
export function classifyUnit(type) {
  const objective = OBJECTIVES[type];
  if (objective) return { kind: objective[0], label: objective[1] };
  if (NOT_DRAWN.test(type)) return null;
  if (/Defender/.test(type)) return { kind: 'camp', label: '' };
  if (/Minion$/.test(type) && !/^(Cursed|Shrine)/.test(type)) {
    return { kind: /Catapult/.test(type) ? 'catapult' : 'minion', label: '' };
  }
  if (/Catapult/.test(type)) return { kind: 'catapult', label: '' };
  if (/(GraveGolem|Archangel|SlimeBoss).*Laner/.test(type)) return { kind: 'boss', label: 'boss' };
  if (/^Merc|Laner|^Terran(Goliath|Raven|Hellbat)/.test(type)) {
    return { kind: 'merc', label: '' };
  }
  if (/^Zerg/.test(type)) return { kind: 'merc', label: '' };
  return null;
}

// What heroes call to their side, by how large it is drawn: 1 comes in swarms, 2 fights like a
// minion or better, 3 is a monster. Traps, walls, clouds and the like are left out.
const SUMMONS = [
  [3, /^(AbathurEvolvedMonstrosity|KerriganUltralisk|WitchDoctorGargantuan|RagnarosBigRag|KaelthasPhoenix|MedicMedivacDropship|LongboatRaidBoat|ZagaraNydusWorm|TychusLaserDrill)$/],
  [2, /^(AbathurLocust(Normal|BombardStrain)|AzmodanDemon(Lieutenant|Warrior)|DryadWispUnit|JainaWaterElemental|KelThuzadShade|MalfurionEntanglingRootsVengefulRootsTreant|Monk(Spirit|Earth|Air)Ally|MurkyRespawnEgg|MurkyPufferfish|NecromancerSkeletalMage|NovaHoloClone(Cloaked)?|SamuroMirrorImage|RexxarUnleashTheBoarsUnit|Probius(PhotonCannon|Pylon)|RaynorRaynorsBanshee|RehgarEarthbindTotem|TalentHealingWard|TinkerRockItTurret|VarianBannerOf\w+|XalatathVoidMinion|Zagara(Hydralisk|Mutalisk|DevouringMaw))$/],
  [1, /^(AnubarakBeetleSpitBeetle|ArthasArmyOfTheDeadGhoul|AzmodanDemonicInvasionDemonGrunt|NecromancerRaiseSkeleton\w*|WitchDoctorCorpseSpider|Zagara(Roach|Baneling|CreepTumor))$/],
];

/** How large something a hero summoned is drawn, from 1 to 3, or 0 for what isn't. */
export const summonSize = (type) => SUMMONS.find(([, pattern]) => pattern.test(type))?.[0] ?? 0;

export const MISHA = 'RexxarMisha';
export const VIKINGS = { HeroOlaf: 'olaf', HeroErik: 'erik', HeroBaleog: 'baleog' };
export const isHero = (type) => type.startsWith('Hero') && type !== 'HeroLostVikingsController';

/** What killing a hero counts for on the scoreboard, where the game makes it less than one. */
export const WORTH = { Murky: 0.25, LostVikings: 0.25 };

/** The game's own id for the hero a unit belongs to, which no language changes. */
export const heroId = (type) =>
  type in VIKINGS || type === 'HeroLostVikingsController' ? 'LostVikings' : type.replace(/^Hero/, '').replace(/^DVa(Mech|Pilot)$/, 'DVa');
