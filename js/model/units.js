// Sorts the game's internal unit names into the few kinds the viewer draws.

const NOT_DRAWN =
  /Globe|Dummy|Missile|Blocker|Sconce|Tracker|Camera|Destroyed|Cocoon|Zerged|Preview|Warning|Icon(?!A$|B$|C$)/;

const STRUCTURES = [
  [/^\w*Core$/, 'core'],
  [/^Town.*TownHallL3/, 'keep'],
  [/^Town.*TownHall/, 'fort'],
  [/CannonTower/, 'tower'],
  [/Moonwell/, 'well'],
  [/^Town.*Gate/, 'gate'],
  [/^Town.*Wall/, 'wall'],
];

export function structureKind(type) {
  if (/Destroyed|Dummy|Blocker/.test(type)) return null;
  for (const [pattern, kind] of STRUCTURES) if (pattern.test(type)) return kind;
  return null;
}

// Objective units: how they are drawn and what the viewer calls them.
const OBJECTIVES = {
  DiabloShrine: ['site', 'Shrine'],
  DragonShireShrineSun: ['site', 'Sun Shrine'],
  DragonShireShrineMoon: ['site', 'Moon Shrine'],
  DragonballCaptureBeacon: ['site', 'Dragon Knight'],
  VehicleDragon: ['titan', 'Dragon Knight'],
  LuxoriaTemple: ['site', 'Temple'],
  ZergHiveControlBeacon: ['site', 'Beacon'],
  ScoringAltar: ['site', 'Altar'],
  SoulCage: ['site', 'Turn-in'],
  ControlPointMinimapIconA: ['site', 'Control Point'],
  ControlPointMinimapIconB: ['site', 'Control Point'],
  ControlPointMinimapIconC: ['site', 'Control Point'],
  VolskayaVehicle: ['titan', 'Triglav Protector'],
  Payload_Neutral: ['titan', 'Payload'],
  WarheadSingle: ['pickup', 'Warhead'],
  WarheadDouble: ['pickup', 'Warhead'],
  WarheadTriple: ['pickup', 'Warhead'],
  WarheadDropped: ['pickup', 'Warhead'],
  Seed: ['pickup', 'Seeds'],
  GardenTerror: ['titan', 'Garden Terror'],
  RavenLordTribute: ['site', 'Tribute'],
  GhostShipBeacon: ['site', 'Blackheart'],
  DocksPirateCaptain: ['site', 'Blackheart'],
  DocksTreasureChest: ['pickup', 'Treasure Chest'],
  UnderworldSummonedBoss: ['titan', 'Grave Golem'],
  AVMinimapIcon: ['site', 'Capture Point'],
  AllianceCavalry: ['titan', 'Cavalry'],
  HordeCavalry: ['titan', 'Cavalry'],
  BossDuelBossHeaven: ['titan', 'Immortal'],
  BossDuelBossHell: ['titan', 'Immortal'],
  BossDuelLanerHeaven: ['titan', 'Immortal'],
  BossDuelLanerHell: ['titan', 'Immortal'],
  MercPunisherLaner: ['titan', 'Punisher'],
  WatchTowerCaptureBeacon: ['watch', 'Watchtower'],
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
  if (/(GraveGolem|Archangel|SlimeBoss).*Laner/.test(type)) return { kind: 'boss', label: 'Boss' };
  if (/^Merc|Laner|^Terran(Goliath|Raven|Hellbat)/.test(type)) {
    return { kind: 'merc', label: '' };
  }
  if (/^Zerg/.test(type)) return { kind: 'merc', label: '' };
  return null;
}

export const VIKINGS = { HeroOlaf: 'Olaf', HeroErik: 'Erik', HeroBaleog: 'Baleog' };
export const isHero = (type) => type.startsWith('Hero') && type !== 'HeroLostVikingsController';
