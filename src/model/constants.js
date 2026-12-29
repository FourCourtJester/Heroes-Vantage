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
