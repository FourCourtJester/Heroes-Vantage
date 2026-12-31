export const LOOPS_PER_SECOND = 16;
export const FIXED = 4096;
/** Hero tracks hold one position every STEP game loops. */
export const STEP = 4;
/** A tag packs a unit's index and how often that index has been reused. */
export const TAG_SPAN = 1 << 22;
export const BLUE = 0;
export const RED = 1;
/** The colour each team goes by, also as a class name. */
export const SIDES = ['blue', 'red'];
/** Controllers of each side's towers and minions. */
export const sideOf = (controller) =>
  controller === 11 ? BLUE : controller === 12 ? RED : null;

/** Seconds of warning before a hero's death. */
export const HERO_WARNING = 3;

/**
 * Abilities a hero has once a quest of theirs is done, with the button that uses each. A replay
 * doesn't tell when that is, so they count from the first time they are used.
 * `before` is the ability the game numbers right after it.
 */
export const EARNED = {
  JainaIceBlockActivate: { hero: 'Jaina', button: 'JainaImprovedIceBlockHotbar', before: 'JainaFrigidTransmission' },
};

/**
 * What a hero can do aboard a vehicle: the game's id for it -> the vehicle, its button, whether it is
 * aimed, the seconds until it is ready again, and how its number compares to that of the first one.
 * The Particle Cannon counts when it is fired, not when it is made ready.
 */
export const ABOARD = {
  VehicleDragonPunt: { vehicle: 'VehicleDragon', button: 'DragonKnightBullRush', aimed: true, every: 10, after: 0 },
  VehicleDragonFireBreath: { vehicle: 'VehicleDragon', button: 'DragonKnightFireBreath', aimed: true, every: 6, after: 9 },
  VolskayaVehicleCharge: { vehicle: 'VolskayaVehicle', button: 'VolskayaVehicleCharge', aimed: true, every: 8, after: 0 },
  VolskayaVehicleRocketFist: { vehicle: 'VolskayaVehicle', button: 'VolskayaVehicleRocketFist', aimed: true, every: 14, after: 7 },
  VolskayaVehicleTShield: { vehicle: 'VolskayaVehicle', button: 'VolskayaVehicleTShield', aimed: false, every: 16, after: 8 },
  VolskayaVehicleActivateParticleCannon: {
    vehicle: 'VolskayaVehicleGunner', button: 'VolskayaVehicleInitiateParticleCannon', aimed: true, every: 4, after: 1,
  },
  VolskayaVehicleTacticalStrikes: {
    vehicle: 'VolskayaVehicleGunner', button: 'VolskayaVehicleTacticalStrikes', aimed: true, every: 0.5, after: 10,
  },
  VolskayaVehicleSkyLaser: { vehicle: 'VolskayaVehicleGunner', button: 'VolskayaVehicleSkyLaser', aimed: true, every: 10, after: 9 },
};
