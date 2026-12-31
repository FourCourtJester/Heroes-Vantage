// What is to be heard of a match, and when: the game's announcer as the gates open and when a core
// falls, and in between for forts and keeps, the voice of the battleground at its objectives, and the
// music by the level of the teams.
import { LOOPS_PER_SECOND } from './constants.js';
import { levelAt } from './moment.js';

/** The music of a battleground by the name the game's soundtracks have for it. */
export const MUSIC = {
  AlteracPass: 'AlteracPass',
  BattlefieldOfEternity: 'BoE',
  BlackheartsBay: 'Docks',
  BraxisHoldout: 'BraxisHoldout',
  CursedHollow: 'RavensCourt',
  DragonShire: 'Dragonshire',
  GardenOfTerror: 'GardenOfTerror',
  Hanamura: 'Hanamura',
  HauntedMines: 'HauntedMines',
  InfernalShrines: 'Shrines',
  SkyTemple: 'SkyTemple',
  TombOfTheSpiderQueen: 'LuxCrypt_Court',
  TowersOfDoom: 'Towers',
  Volskaya: 'Volskaya',
  WarheadJunction: 'WarheadJunction',
  SilverCity: 'SilverCity',
  BlackheartsRevenge: 'PullParty',
};
/** The battleground whose music any other one gets, as the game's own scripts have it. */
export const COMMON = 'CursedHollow';
/** Its pieces: one before the gates open, and one for as long as neither team is past a level. */
export const PIECES = ['intro', 'one', 'ten', 'twenty'];

const START = ['Default_GameStart00'];
const END = [['Default_Ending_Blue00'], ['Default_Ending_Red00']];
/** By the team that brought it down. */
const FALLEN = {
  fort: ['Default_OutpostDestroy_Blue00', 'Default_OutpostDestroy_Red00'],
  keep: ['Default_KeepDestroy_Blue00', 'Default_KeepDestroy_Red00'],
};
/** Sounds that nobody speaks, by what they are for: a fort or a keep that crumbles. */
export const EFFECTS = { fall: ['UI_Game_Fort_Death01', 'UI_Game_Fort_Death02', 'UI_Game_Fort_Death03'] };

const lines = (speaker, ...numbers) => numbers.map((n) => `${speaker}_${String(n).padStart(3, '0')}`);
const raven = (...n) => lines('CreepVO_RavenKing', ...n);
const lady = (...n) => lines('CreepVO_LadyofThorns', ...n);
const ghost = (...n) => lines('CreepVO_GhostShip', ...n);
const necromancer = (...n) => lines('CreepVO_Necromancer', ...n);
const queen = (...n) => lines('SoulCageVO_Spider', ...n);
const demon = (...n) => lines('ShrinesVO_Demon', ...n);
const angel = (...n) => lines('ShrinesVO_Angel', ...n);
const volskaya = (...n) => lines('VolskayaIndustriesVO_Volskaya', ...n);
const adjutant = (...n) => lines('NukeVO_Adjutant', ...n);
const marine = (...n) => lines('HoldoutVO_Marine', ...n);
const athena = (...n) => lines('HanamuraVO_Athena', ...n);
const luxoria = (...n) => lines('CapturePointsVO_Luxoria', ...n);

/**
 * What is said as each of model.spans begins, by its key, and at each of model.events, by its key
 * and an exclamation mark. Of several lines the next is said each time. {blue, red} are for the
 * team it happens to, and {left, right} for the one whose side the viewer is on, as each has a
 * lord of its own; without a side it is the one on the left.
 */
export const LINES = {
  // Cursed Hollow
  'tribute.soon': raven(67, 68, 69),
  'tribute.up': raven(72, 73, 74, 77),
  'cursed!': raven(82, 83),
  // Dragon Shire. The dragon has the one key for the shrines and for whoever takes it.
  dragon: lady(292, 333, 334, 335),
  'dragon!': lines('CreepVO_DragonKnight', 308, 314, 315),
  // Blackheart's Bay
  'chest.up': ghost(183, 184, 234, 239),
  'ship!': ghost(202, 207, 86),
  // Battlefield of Eternity
  'immortal.soon': [...lines('BoE_Heaven_Angel', 5, 1, 2), ...lines('BoE_Heaven_Demon', 62)],
  // Infernal Shrines
  'shrine.soon': [...demon(15), ...angel(49), ...demon(16), ...angel(50)],
  'shrine.up': [...angel(43), ...demon(18)],
  'punisher.arcane!': { blue: demon(32), red: demon(29) },
  'punisher.bombard!': { blue: demon(33), red: demon(30) },
  'punisher.frozen!': { blue: demon(34), red: demon(31) },
  // Garden of Terror
  'terror!': lines('CreepVO_GardensDay', 397, 398),
  // Haunted Mines
  'mines.soon': necromancer(261, 263, 331),
  mines: necromancer(264, 266, 328),
  golem: necromancer(268, 269, 270, 332),
  // Tomb of the Spider Queen
  'webweavers!': { blue: queen(79, 80, 81), red: queen(66, 67, 68) },
  // Sky Temple
  temple: luxoria(8, 9, 11, 12),
  // Towers of Doom
  'altar.soon': { left: lines('FieldofSlaughter_RavenKing', 1, 2, 40), right: lines('FieldofSlaughter_Necromancer', 13, 41) },
  altar: { left: lines('FieldofSlaughter_RavenKing', 45, 38, 44), right: lines('FieldofSlaughter_Necromancer', 15, 14, 48) },
  // Braxis Holdout
  'beacon.soon': marine(8, 9, 10, 11),
  beacon: marine(6, 14, 16, 13),
  'swarm!': [...marine(24), ...lines('HoldoutVO_Adjutant', 39)],
  // Warhead Junction
  'warhead.soon': adjutant(26, 27, 28, 52),
  'warhead.up': adjutant(29, 31, 55, 56),
  'nuke!': { blue: adjutant(121, 122), red: adjutant(125, 126) },
  // Volskaya Foundry
  'point.soon': volskaya(6, 7, 8, 9, 10),
  point: volskaya(11, 12, 13, 14, 15),
  'protector!': { blue: volskaya(53), red: volskaya(52) },
  // Hanamura
  'payload.soon': athena(14, 25),
  payload: athena(1, 20, 48, 52),
  // Alterac Pass
  prison: { left: lines('AlteracValleyVO_Vanndar', 20, 19, 25), right: lines('AlteracValleyVO_DrekThar', 34, 35) },
};

/** Every line there is a use for, for the script that takes them out of the game. */
export const spoken = () => [
  ...new Set([START, ...END, ...Object.values(FALLEN), ...Object.values(LINES).flatMap((of) => (Array.isArray(of) ? [of] : Object.values(of)))].flat()),
];

const APART = 5 * LOOPS_PER_SECOND; // two of the same within this are one, such as temples waking together

/** The forts and keeps that fall in a match, in order. */
export const fallsOf = ({ structures, over }) =>
  structures.filter((s) => FALLEN[s.kind] && s.died !== null && s.died < over).sort((a, b) => a.died - b.died);

/** The lines of a match in order, as {loop, say}, where `say` has one for the left and one for the right. */
export function cuesOf(model) {
  const moments = [
    ...model.spans.filter((s) => s.team === null).map((s) => ({ loop: s.from, key: s.key, team: null })),
    ...model.events.filter((e) => e.type === 'objective').map((e) => ({ loop: e.loop, key: `${e.key}!`, team: e.team })),
  ].sort((a, b) => a.loop - b.loop);

  const cues = [{ loop: model.gates, say: [START[0], START[0]] }];
  const said = new Map(); // key -> {at, count}
  for (const { loop, key: full, team } of moments) {
    const key = LINES[full] ? full : full.replace(/\..*?(?=!|$)/, '');
    if (!LINES[key] || loop <= model.gates) continue;
    // Not every match begins with the same line, and one match is the same however often it is watched.
    const { at = -Infinity, count = model.loops } = said.get(key) ?? {};
    const again = loop - at < APART;
    said.set(key, { at: loop, count: again ? count : count + 1 });
    if (again) continue;
    const { blue, red, left = LINES[key], right = left } = LINES[key];
    const both = blue ? [team === 1 ? red : blue] : [left, right];
    const [one, other = one] = both.map((of) => of[count % of.length]);
    cues.push({ loop, say: [one, other] });
  }
  for (const { kind, team, died } of fallsOf(model)) {
    const line = FALLEN[kind][1 - team];
    cues.push({ loop: died, say: [line, line] });
  }
  cues.sort((a, b) => a.loop - b.loop);
  const end = model.events.find((e) => e.type === 'core');
  if (end) cues.push({ loop: end.loop, say: [END[end.team][0], END[end.team][0]], last: true });
  return cues;
}

/** Which of PIECES goes with a moment: the game changes over once either team gets to level 10, and again at 20. */
export function pieceAt({ teams, gates }, loop) {
  if (loop < gates) return 'intro';
  const level = Math.max(...teams.map((team) => levelAt(team, loop)));
  return level >= 20 ? 'twenty' : level >= 10 ? 'ten' : 'one';
}
