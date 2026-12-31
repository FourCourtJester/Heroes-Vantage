// Builds text/: every word the viewer shows, in the twelve languages the game speaks.
//
//   node tools/build_text.mjs <game data>
//
// <game data> is an unpacked copy of the game's text, such as a clone of
// https://github.com/jamiephan/HeroesOfTheStorm_Gamedata; its text and its tables are read.
// Words come from the game wherever it has them, so the viewer says what the game says.
// The rest are in tools/own_words.mjs.
// text/tips/ has what each ability does, apart from the rest as only a replay needs it, and
// text/talents/ what each talent is called and does, which only the scoreboard needs.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { attributes, readCatalog } from './extract/catalog.mjs';
import { readNumbers, rounded } from './extract/numbers.mjs';
import { openSource } from './extract/source.mjs';
import { ABOARD, EARNED } from '../src/model/constants.js';
import { OWN, UNTRANSLATED } from './own_words.mjs';

export const LOCALES = {
  deDE: 'Deutsch', enUS: 'English', esES: 'Español (España)', esMX: 'Español (Latinoamérica)',
  frFR: 'Français', itIT: 'Italiano', koKR: '한국어', plPL: 'Polski', ptBR: 'Português (Brasil)',
  ruRU: 'Русский', zhCN: '简体中文', zhTW: '繁體中文',
};

const CORE = 'core.stormmod';
const GAME = 'heroesdata.stormmod';
const map = (name) => `heroesmapmods/battlegroundmapmods/${name}.stormmod`;
const coop = (name) => `heroesbrawlmods/brawlmapmods/coop/${name}.stormmod`;
const lane = (name) => `heroesbrawlmods/brawlmapmods/onelane/${name}.stormmod`;

// Our name for a text: the game's name for it, by the file that has it.
const FROM_GAME = {
  [CORE]: {
    abilities: 'UI/HeroSelectPanel/Abilities',
    quests: 'UI/ScreenHero/QuestsButton',
    hide: 'UI/Hide',
    play: 'UI/ReplayPlay',
    pause: 'UI/ReplayPause',
    slower: 'UI/ReplayDecSpeed',
    faster: 'UI/ReplayIncSpeed',
    fullscreen: 'UI/Fullscreen',
    language: 'UI/Language',
    loading: 'UI/Loading',
    scoreboard: 'UI/HelpControl_Scoreboard_Name',
    time: 'UI/VictoryPanelTimeHeading',
    computer: 'AI/Name/Computer',
    atLevel: 'UI/ScoreScreen/Level',
    gameTime: 'UI/ScreenScore/GameTime',
    defeated: 'UI/PlayerMessage/WasDefeated',
    fog: 'UI/HelpGameMechanic_FogofWar_Name',
    menu: 'UI/GameMenu',
    'menu.back': 'UI/GameMenuReturn_Control',
    'menu.leave': 'UI/GameMenuQuitReplay_Control',
    objectives: 'UI/Objectives',
    music: 'UI/Music',
    announcers: 'UI/ScreenStore/AnnouncerPackButton',
  },
  [GAME]: {
    hearth: 'Button/Name/Hearthstone',
    globe: 'Unit/Name/RegenGlobe',
    'quest.done': 'Param/Value/lib_UIUI_607B6246',
    close: 'UI/Wheel/Close',
    'team.0': 'UI/HeroLeaderPanel/BlueTeam',
    'team.1': 'UI/HeroLeaderPanel/RedTeam',
    'wins.0': 'Param/Value/lib_UIUI_33023126',
    'wins.1': 'Param/Value/lib_UIUI_E8B2497B',
    kills: 'ScoreValue/Name/SoloKill',
    level: 'ScoreValue/Name/Level',
    teamLevel: 'ScoreValue/Name/TeamLevel',
    heroic: 'UI/HeroicAbility',
    ready: 'UI/ArenaHeroSelect/PlayerReadyButton',
    'score.kills': 'ScoreValue/Name/SoloKill',
    'score.assists': 'ScoreValue/Name/Assists',
    'score.deaths': 'ScoreValue/Name/Deaths',
    'score.globes': 'ScoreValue/Name/RegenGlobes',
    'score.heroDamage': 'ScoreValue/Name/HeroDamage',
    'score.siegeDamage': 'ScoreValue/Name/SiegeDamage',
    'score.healing': 'ScoreValue/Name/Healing',
    'score.selfHealing': 'ScoreValue/Name/SelfHealing',
    'score.damageTaken': 'ScoreValue/Name/DamageTaken',
    'score.xp': 'ScoreValue/Name/ExperienceContribution',
    'about.score.kills': 'ScoreValue/Tooltip/SoloKill',
    'about.score.assists': 'ScoreValue/Tooltip/Assists',
    'about.score.deaths': 'ScoreValue/Tooltip/Deaths',
    'about.score.heroDamage': 'ScoreValue/Tooltip/HeroDamage',
    'about.score.siegeDamage': 'ScoreValue/Tooltip/SiegeDamage',
    'about.score.healing': 'ScoreValue/Tooltip/Healing',
    'about.score.selfHealing': 'ScoreValue/Tooltip/SelfHealing',
    'about.score.damageTaken': 'ScoreValue/Tooltip/DamageTaken',
    'about.score.xp': 'ScoreValue/Tooltip/ExperienceContribution',
    stats: 'UI/HeroLeaderPanel/StatsToggleButton',
    talents: 'UI/HeroLeaderPanel/TalentsToggleButton',
    'xp.camps': 'UI/XPContribution/Mercenaries',
    dead: 'Param/Value/lib_UIUI_5CE53894',
    fort: 'Unit/Name/TownTownHallL2',
    keep: 'Unit/Name/TownTownHallL3',
    core: 'Unit/Name/KingsCore',
    boss: 'Param/Value/lib_UIUI_E8CBF858',
    'camp.taken': 'Param/Value/lib_MapM_724F28A8',
    'camp.siege': 'Param/Value/lib_MapM_15277F20',
    'camp.bruiser': 'Param/Value/lib_MapM_90B4C6A7',
    'camp.boss': 'Param/Value/lib_MapM_3BE90BC3',
    'camp.doubloon': 'Param/Value/lib_MapM_311EBDDD',
    'camp.sapper': 'Param/Value/lib_MapM_8D86B383',

    tribute: 'Unit/Name/RavenLordTribute',
    'tribute.soon': 'Param/Value/lib_UIUI_EA41E137',
    'tribute.up': 'Param/Value/lib_UIUI_6A9FCB78',
    'cursed.0': 'Param/Value/lib_UIUI_51946936',
    'cursed.1': 'Param/Value/lib_UIUI_9C28BA95',
    dragon: 'Param/Value/lib_MapM_C1C93EA8',
    'shrine.sun': 'Unit/Name/DragonShireShrineSun',
    'shrine.moon': 'Unit/Name/DragonShireShrineMoon',
    'terror.0': 'Param/Value/lib_UIUI_5CE5C89B',
    'terror.1': 'Param/Value/lib_UIUI_497DCACF',
    terror: 'Unit/Name/VehiclePlantHorror',
    'golem.0': 'Param/Value/lib_UIUI_57C6D82D',
    'golem.1': 'Param/Value/lib_UIUI_114C2761',
    golem: 'Param/Value/lib_MapM_8C0F57BC',
    'mines.soon': 'UI/MapMechanics/MinesOpen',
    'mines.boss': 'Unit/Name/UnderworldBoss',
  undead: 'Unit/Name/UnderworldMinion',
    skull: 'Unit/Name/ItemUnderworldPowerup',
    shaft: 'Unit/Name/HoleLadderDown',
    'temple.1': 'Param/Value/lib_UIUI_3E1DF626',
    'temple.2': 'Param/Value/lib_UIUI_5799501A',
    'temple.3': 'Param/Value/lib_UIUI_696AB2FD',

    // What the cards on the map tell of a thing; see src/model/about.js.
    tower: 'Unit/Name/TownCannonTowerL2',
    well: 'Unit/Name/TownMoonwellL2',
    watch: 'Minimap/Tooltip/WatchTower',
    'about.core': 'UI/ARAM/ObjectiveDescription',
    'about.keep': 'LoadingScreen/Help11',
    'about.fort': 'LoadingScreen/Help12',
    'about.camp': 'Param/Value/lib_MapM_FEC29940',
    'about.camp.shots': 'Param/Value/lib_MapM_F93FF8F2',
    'guard.giant': 'Unit/Name/MercDefenderSiegeGiant',
    'guard.knight': 'Unit/Name/MercDefenderMeleeKnight',
    'guard.mage': 'Unit/Name/MercDefenderRangedMage',
    'about.guard.knight': 'Button/Tooltip/MercMeleeKnight',
    'about.guard.mage': 'Actor/InfoText/MercDefenderRangedMage',
    'about.guard.sapper': 'Actor/InfoText/MercGoblinSapper',
    'about.guard.shaman': 'Actor/InfoText/MercSummonerLaner',
    olaf: 'Unit/Name/HeroOlaf',
    baleog: 'Unit/Name/HeroBaleog',
    erik: 'Unit/Name/HeroErik',
  },
  'heroesbrawlmods/brawlmapmods/coop/deadmansstand.stormmod': {
    'core.lost': 'Param/Value/lib_PEB1_C68D61AD',
    wipe: 'Param/Value/lib_PEB1_362DF7D1',
  },
  [map('volskayadata')]: { 'guard.trooper': 'Unit/Name/MercSiegeTrooperDefender' },
  [map('alteracpass')]: {
    'general.VanndarStormpike': 'Unit/Name/VanndarStormpike',
    'general.DrekThar': 'Unit/Name/DrekThar',
    'about.general': 'Alterac/General/TIP/Info',
  },
  'heroesbrawlmods/arenamodemods/trialgrounds.stormmod': { point: 'CapturePoint' },
  'heroes.stormmod/base.stormmaps/maps/heroes/singleplayermaps/startingexperience/tutorial01.stormmap': {
    'about.watch': 'Param/Value/DB7185A9',
  },
  'heroes.stormmod/base.stormmaps/maps/heroes/singleplayermaps/startingexperience/tutorialmapmechanics.stormmap': {
    'lane.top': 'Param/Value/55B57A74',
    'lane.middle': 'Param/Value/3D4242A8',
    'lane.bottom': 'Param/Value/29840A3F',
  },
};

const loading = (id) => `UI/MapLoadingScreen/${id}`;

// The rest of the map words are looked for in every file, since maps share them unevenly.
const ANYWHERE = {
  seed: 'Unit/Name/ItemSeedPickup',
  immortal: 'Param/Value/lib_MLBD_67C84773',
  'immortal.soon': 'Param/Value/lib_MLBD_3E1E4069',
  'immortal.up': 'Param/Value/lib_MLBD_D4A013BF',
  'immortal.0': 'Param/Value/lib_MLBD_89ACF292',
  'immortal.1': 'Param/Value/lib_MLBD_DA8FD50D',
  'chest.up': 'UI/MapMechanics/BlackheartsbBay/ChestsSpawned',
  chest: 'Param/Value/lib_BBAY_50ADFB20',
  blackheart: 'Unit/Name/DocksPirateCaptain',
  ship: 'Unit/Name/JungleBattleship',
  'beacon.soon': 'Param/Value/lib_SCHO_6639B1F4',
  beacon: 'Param/Value/lib_SCHO_63EB6567',
  swarm: 'Param/Value/lib_SCHO_3B6609ED',
  'zerg.0': 'Param/Value/lib_SCHO_DB948499',
  'zerg.1': 'Param/Value/lib_SCHO_D5905265',
  shrine: 'Unit/Name/DiabloShrine',
  'shrine.soon': 'Param/Value/lib_MSHE_BF00F160',
  'shrine.up': 'Param/Value/lib_MSHE_37BAA147',
  punisher: 'Unit/Name/MercPunisherLaner',
  'punisher.arcane': 'Param/Value/lib_MSHE_97D2F91E',
  'punisher.bombard': 'Param/Value/lib_MSHE_3352DCC5',
  'punisher.frozen': 'Param/Value/lib_MSHE_A5510C71',
  temple: 'Unit/Name/LuxoriaTemple',
  'temple.up': 'Param/Value/lib_MLCP_3A942881',
  gems: 'Unit/Name/SoulCage',
  webweaver: 'Unit/Name/SoulEater',
  'webweavers.gems': 'Param/Value/lib_MSOC_A3064F0E',
  'webweavers.0': 'Param/Value/lib_MSOC_E8FAF7E1',
  'webweavers.1': 'Param/Value/lib_MSOC_A62679E1',
  altar: 'Param/Value/lib_MTOD_C5A84577',
  'altar.soon': 'Param/Value/lib_MTOD_F838B570',
  'point.soon': 'UI/MapMechanic/Volskaya/ControlPointWillUnlock',
  protector: 'Unit/Name/VolskayaVehicle',
  warhead: 'Param/Value/lib_MSC2_D074B31F',
  'warhead.soon': 'Param/Value/lib_MSC2_3C95646A',
  'warhead.up': 'Param/Value/lib_MSC2_696D42C5',
  nuke: 'Unit/Name/MapMechanicNuke',
  payload: 'Param/Value/lib_HaDa_22363606',
  'payload.soon': 'Unit/Name/PayloadSpawningWarningUnit',
  prison: 'Param/Value/lib_MMAP_9B9D6F6C',
  'cavalry.0': 'Unit/Name/AllianceCavalry',
  'cavalry.1': 'Unit/Name/HordeCavalry',

  'guard.sapper': 'Unit/Name/MercGoblinSapperDefender',
  'guard.horseman': 'Unit/Name/MercHorsemanDefender',
  'guard.shaman': 'Unit/Name/MercSummonerDefender',
  'guard.hound': 'Unit/Name/MercSummonerDefenderMinion',
  'guard.sentinel': 'Unit/Name/MercDefenderSentinel',
  'guard.impaler': 'Unit/Name/MercSiegeTrooperDefender',
  respawns: 'Param/Expression/lib_MDNC_564704B7',
  'about.altar': loading('TowersofDoom/Description2'),
  'about.town': loading('TowersofDoom/Description3'),
  'about.core.towers': loading('TowersofDoom/Description1'),
  'about.shrine.sun': loading('Dragonshire/Description1'),
  'about.shrine.moon': loading('Dragonshire/Description1'),
  'about.dragon': loading('Dragonshire/Description2'),
  'about.dragon.out': loading('Dragonshire/Description3'),
  'about.tribute': loading('CursedHollow/Description2'),
  'about.temple': loading('SkyTemple/Description2'),
  'about.shrine': loading('InfernalShrines/Description2'),
  'about.punisher.out': loading('InfernalShrines/Description3'),
  'about.immortal.out': loading('BattlefieldOfEternity/Description3'),
  'about.gems': loading('TombOfTheSpiderQueen/Description2'),
  'about.webweaver.out': loading('TombOfTheSpiderQueen/Description3'),
  'about.point': loading('Volskaya/Description1'),
  'about.protector.out': loading('Volskaya/Description2'),
  'about.beacon': loading('HoldOut/Description1'),
  'about.payload.out': loading('Hanamura/Description2'),
  'about.blackheart': loading('BlackheartsBay/Description3'),
  'about.chest': loading('BlackheartsBay/Description1'),
  'about.seed': loading('GardenOfTerror/Description2'),
  'about.terror.out': loading('GardenOfTerror/Description3'),
  mines: 'Param/Value/lib_MHtM_4D4729AD',
  'about.shaft': loading('HauntedMines/Description1'),
  'about.mines.boss': loading('HauntedMines/Description2'),
  'about.undead': 'Button/Tooltip/UnderworldMinion',
  'about.skull': loading('HauntedMines/Description3'),
  'about.golem.out': loading('HauntedMines/Description3'),
  'about.prison': loading('AlteracValley/Description1'),
  'about.cavalry.out': loading('AlteracValley/Description2'),
  'about.core.alterac': loading('AlteracValley/Description3'),
  'about.warhead': loading('WarheadJunction/Description2'),
};

// Map names by the id we give them: the files' own names for the same map vary.
const MAPS = {
  AlteracPass: [map('alteracpass'), 'DocInfo/Name'],
  BattlefieldOfEternity: [GAME, loading('BattlefieldOfEternity')],
  BlackheartsBay: [GAME, loading('BlackheartsBay')],
  BraxisHoldout: [GAME, loading('BraxisHoldout')],
  CursedHollow: [GAME, loading('CursedHollow')],
  DragonShire: [GAME, loading('Dragonshire')],
  GardenOfTerror: [GAME, loading('GardenOfTerror')],
  Hanamura: [GAME, loading('Hanamura')],
  HauntedMines: [GAME, loading('HauntedMines')],
  InfernalShrines: [GAME, loading('InfernalShrines')],
  SkyTemple: [GAME, loading('SkyTemple')],
  TombOfTheSpiderQueen: [GAME, loading('TombOfTheSpiderQueen')],
  TowersOfDoom: [map('towersofdoom'), loading('TowersofDoom')],
  Volskaya: [GAME, loading('Volskaya')],
  WarheadJunction: [GAME, loading('WarheadJunction')],
  IndustrialDistrict: [lane('industrialdistrict'), 'DocInfo/Name'],
  LostCavern: [GAME, loading('LostCavern')],
  SilverCity: [lane('silvercity'), loading('SilverCity')],
  BlackheartsRevenge: [GAME, loading('BlackheartsRevenge')],
  DeadmansStand: [coop('deadmansstand'), loading('DeadmansStand')],
  DeadmansStandHeroic: [coop('deadmansstand'), loading('DeadmansStandHeroic')],
  EscapeFromBraxis: [coop('escapefrombraxis'), loading('EscapeFromBraxis')],
  EscapeFromBraxisHeroic: [coop('escapefrombraxis'), loading('EscapeFromBraxisHeroic')],
  GardenArena: [GAME, loading('GardenofTerrorArena')],
  PunisherArena: [GAME, loading('PunisherArena')],
  TempleArena: [GAME, loading('SkyTempleArena')],
};

// Where a battleground's loading screen goes by another name than its title.
const GOALS = {
  AlteracPass: loading('AlteracValley'),
  BraxisHoldout: loading('HoldOut'),
  GardenArena: loading('GardenOfTerrorArena'),
};

/** The game's own markup: styles, line breaks and colours, none of which are ours. */
const plain = (value) =>
  value
    .replace(/\s*[(（]<h\/>\w[)）]/gi, '') // the letter that picks it in the game's menu
    .replace(/-<[nN]\s*\/?>(?=\p{Ll})/gu, '\u00ad') // a word broken over two lines
    .replace(/([-/])<n\s*\/?>/gi, '$1\u200b')
    .replace(/<n\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/%(\w+)%/g, '{$1}')
    .replace(/~(\w+)~/g, '{$1}')
    .replace(/\s+/g, ' ')
    .replace(/\s*[:：]\s*$/, '')
    .replace(/\s*[(（]\s*(Ctrl|Control) ?\+ ?\w\s*[)）]\s*$/i, '') // the game's shortcut, not ours
    .trim();

/** Some names carry "(Mod)" in one wording or another, and some a stray capital. */
const mapTitle = (value) =>
  value.replace(/\s*[(（][^)）]*[)）]\s*$/, '').replace(/ Of (The )?/g, (m) => m.toLowerCase());

function readStrings(path) {
  const out = new Map();
  for (const line of readFileSync(path, 'utf8').replace(/^\ufeff+/, '').split(/\r?\n/)) {
    const cut = line.indexOf('=');
    if (cut > 0 && !out.has(line.slice(0, cut))) out.set(line.slice(0, cut), line.slice(cut + 1));
  }
  return out;
}

/** The heroic abilities by the talent that brings them, each with its button. */
function heroicButtons(catalog) {
  const buttons = { TracerPulseBomb: 'TracerPulseBomb' }; // hers from the start
  for (const id of catalog.ids('CHero')) {
    const tier = id === 'Varian' ? '2' : '4';
    for (const { Talent, Tier } of id === 'Tracer' ? [] : catalog.all('CHero', id, 'TalentTreeArray')) {
      if (Tier === tier) buttons[Talent] = catalog.value('CTalent', Talent, 'Face') ?? Talent;
    }
  }
  return buttons;
}

/** Every talent with its button. Those no hero has any more are still in older replays. */
function talentButtons(catalog) {
  const current = new Set(catalog.ids('CHero').flatMap((id) => catalog.all('CHero', id, 'TalentTreeArray')).map(({ Talent }) => Talent));
  return [...catalog.ids('CTalent')].map((id) => ({ id, button: catalog.value('CTalent', id, 'Face') ?? id, current: current.has(id) }));
}

/** The abilities that abilities.json can tell apart, and those of vehicles, each with its button. */
function abilityButtons(catalog) {
  const { heroes, talents } = JSON.parse(readFileSync(new URL('../abilities.json', import.meta.url), 'utf8'));
  const buttons = {};
  for (const [hero, abilities] of Object.entries(heroes)) {
    const own = new Map(catalog.all('CHero', hero, 'HeroAbilArray').map(({ Abil, Button }) => [Abil, Button]));
    for (const id of Object.keys(abilities)) {
      const talent = talents[id];
      buttons[id] = own.get(id) ?? EARNED[id]?.button ?? (talent && (catalog.value('CTalent', talent, 'Face') ?? talent)) ?? id;
    }
  }
  for (const [id, { button }] of Object.entries(ABOARD)) buttons[id] = button;
  return buttons;
}

/** What each hero has that is never cast and so is no ability above, as buttons: {hero: [button]}. */
function passives(catalog) {
  const { heroes } = JSON.parse(readFileSync(new URL('../abilities.json', import.meta.url), 'utf8'));
  return Object.fromEntries(Object.entries(heroes).map(([hero, abilities]) => [
    hero, catalog.all('CHero', hero, 'HeroAbilArray').filter(({ Abil, Button }) => Button && !Abil && !abilities[Button]).map(({ Button }) => Button),
  ]));
}

// On the keys for what a hero carries, where the game puts what talents give, with no talent to it.
const CARRIED = ['DeathwingFormSwitch'];
// Heroics that no talent gives: they have these besides the one they pick.
const EXTRA = ['DeathwingCataclysm', 'DVaPilotBigShot'];

/**
 * Everything each hero casts besides the heroic they pick, in the game's own order: {hero: [[ability, talent]]},
 * with the talent that gives it, or none where everyone who plays the hero has it.
 * `keys` tells the key of each, and the rest what the game calls them.
 */
function kitsOf(catalog, { heroes, talents: givers }, keys, { heroes: players, abilities: named, talents: talentNamed }) {
  return Object.fromEntries(Object.keys(heroes).filter((hero) => players[hero]).map((hero) => {
    const picks = catalog.all('CHero', hero, 'TalentTreeArray').map(({ Talent }) => Talent);
    const ids = [...new Set(catalog.all('CHero', hero, 'HeroAbilArray').map(({ Abil }) => Abil?.split(',')[0]))].filter((id) => named[id]);
    const heroics = ids.filter((id) => keys[id] === 'R' && !EXTRA.includes(id)).map((id) => id.replace(/Newer$/, ''));
    // Of what shares a key the first shows until one is used, and D.Va starts out in her mech.
    return [hero, ids.sort((a, b) => /^DVaPilot/.test(a) - /^DVaPilot/.test(b)).flatMap((id) => {
      if (/Cancel$|CooldownDisplay$/.test(id) || heroics.some((heroic) => id.startsWith(heroic))) return [];
      const talent = givers[id] ?? picks.find((pick) => pick === id || talentNamed[pick] === named[id]);
      if (talent) return [[id, talent]];
      return keys[id] || CARRIED.includes(id) ? [[id]] : [];
    })];
  }).filter(([, kit]) => kit.length));
}

const nameEntry = (catalog, button) => catalog.value('CButton', button, 'Name') ?? `Button/Name/${button}`;
const tipEntry = (catalog, button) => catalog.value('CButton', button, 'Tooltip') ?? `Button/Tooltip/${button}`;

const questLine = (text = '') => text.split('\n').findIndex((line) => /^\[ ?(Repeatable )?Quest: ?\]/.test(line));

const KEYS = { Ability1: 'Q', Ability2: 'W', Ability3: 'E', Heroic: 'R', Trait: 'D', Mount: 'Z' };

/** The key each ability is on as the game comes. */
async function abilityKeys(source, ids) {
  const keys = {};
  for (const path of source.list(/\/gamedata\/.*\.xml$|data\.xml$/)) {
    for (const [, inner] of (await source.read(path)).toString('utf8').matchAll(/<LayoutButtons ([^>]*)>/g)) {
      const { AbilCmd = '', Slot } = attributes(inner);
      const id = AbilCmd.split(',')[0];
      if (KEYS[Slot] && ids.has(id)) keys[id] ??= KEYS[Slot];
    }
  }
  return keys;
}

/** The one of a word's `forms` that agrees with what comes `before` it, by the game's rules. */
function agreeing(rule, forms, before, locale) {
  if (rule === 'plural') {
    const said = /(\d+(?:[.,]\d+)?)(?:~[\d.~]+)?\D*$/.exec(before)?.[1].replace(',', '.');
    const kind = new Intl.PluralRules(locale.slice(0, 2)).select(Number(said ?? 2));
    return forms[{ one: 0, few: 1, many: 2 }[kind] ?? 1] ?? forms.at(-1);
  }
  // In Korean by the sound the word before ends on: a consonant (`l` is one of its own) or not.
  const last = before.trimEnd().at(-1) ?? '';
  const l = /[178]/.test(last) || (/\p{Script=Hangul}/u.test(last) && (last.charCodeAt(0) - 0xac00) % 28 === 8);
  const closed = l || /[036]/.test(last) || (/\p{Script=Hangul}/u.test(last) && (last.charCodeAt(0) - 0xac00) % 28 > 0);
  return forms[closed && !(l && forms[1] === '로') ? 0 : 1];
}

/** The game's colours are at times opened twice or never closed: [brackets] always come in pairs. */
function paired(text) {
  return text.split('\n').map((line) => {
    let open = false;
    const even = line.replace(/[[\]]/g, (mark) => {
      if ((mark === '[') === open) return '';
      open = !open;
      return mark;
    });
    return open ? even.replace(/\[([^[]*)$/, '$1') : even;
  }).join('\n');
}

/**
 * What an ability does, with a line break for each of the game's and [brackets] around what it
 * colours. A number that grows with the hero is given as `80~4`, for 80 at level 1 and 4% more
 * with each level, and as `1.5~4~2` where it is to be shown to 2 decimals. The others are done.
 */
function tip(value, numbers, locale) {
  const lost = [];
  // Some entries are written as a cell of a table, in quotes that double those inside.
  const text = value
    .replace(/^"(.*)"$/s, (all, inside) => inside.replaceAll('""', '"'))
    .replace(/ ?»(?=\s*\/>)/g, '"') // French quotes have found their way into the markup
    .replace(/<d\s+(?:ref|const)\s*=\s*"([^"]*)"([^>]*)>/gi, (all, formula, more) => {
      const { value: base, grows, steady } = numbers.told(formula);
      if (!Number.isFinite(base) || !steady) lost.push(formula);
      // None falls with the level: a shield measured against the health beside it grows along with it.
      if (!(grows > 0)) return rounded(base, more).toLocaleString(`${locale.slice(0, 2)}-${locale.slice(2)}`, { useGrouping: false, maximumFractionDigits: 4 });
      const places = /pre[ci]+sion\s*=\s*"([1-9])/i.exec(more)?.[1];
      return `${Number(base.toFixed(4))}~${Number((grows * 100).toFixed(3))}${places ? `~${places}` : ''}`;
    })
    .replace(/<lang\s+rule="(\w+)"[^>]*>([^<]*)<\/lang>/gi, (all, rule, forms, at, whole) =>
      agreeing(rule, forms.split(',').map((form) => form.replaceAll('|c|', ',')), whole.slice(0, at).replace(/<[^>]*>/g, ''), locale))
    .replace(/<\/?n\s*\/?>/gi, '\n')
    .replace(/<(?=[\d<])/g, '') // a bracket too many before a number
    .replace(/<c\s[^>]*>/gi, '[')
    .replace(/<\/c>/gi, ']')
    .replace(/<[^>]*>/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .replace(/\[\s*\]/g, '')
    .trim();
  return { text: paired(text), lost };
}

async function build(root) {
  const source = await openSource(root);
  const catalog = await readCatalog(source);
  const numbers = await readNumbers(source);
  const heroicOnes = heroicButtons(catalog);
  const abilityOnes = abilityButtons(catalog);
  const talentOnes = talentButtons(catalog);
  const keys = await abilityKeys(source, new Set(Object.keys(abilityOnes)));
  for (const folder of ['tips', 'talents']) mkdirSync(new URL(`../text/${folder}/`, import.meta.url), { recursive: true });
  const mods = existsSync(join(root, 'mods')) ? join(root, 'mods') : root;
  const cache = new Map();
  const strings = (mod, locale) => {
    const path = join(mods, mod, `${locale.toLowerCase()}.stormdata/localizeddata/gamestrings.txt`);
    if (!cache.has(path)) cache.set(path, existsSync(path) ? readStrings(path) : new Map());
    return cache.get(path);
  };
  const folder = 'heroesmapmods/battlegroundmapmods';
  const mapMods = [GAME, ...readdirSync(join(mods, folder)).map((name) => `${folder}/${name}`)];
  const heroMods = [GAME, ...readdirSync(join(mods, 'heromods')).map((name) => `heromods/${name}`)];

  const titles = {};
  const missing = [];
  const quests = {}; // a talent or an ability -> the line of its description that the quest starts on
  const traits = {}; // hero -> what they always have with a quest to it
  let kits;
  // English first, which is where the quests are looked up.
  for (const locale of new Set(['enUS', ...Object.keys(LOCALES)])) {
    const words = {};
    const put = (key, value) => {
      // What a column counts has the column's name in the line above, which is on the card already.
      const said = key.startsWith('about.score.') ? value?.split(/<n\s*\/?>/i).at(-1) : value;
      const text = UNTRANSLATED[key]?.[locale] ?? (said === undefined ? '' : plain(said));
      if (text) words[key] = text;
      else missing.push(`${locale} ${key}`);
    };
    for (const [mod, keys] of Object.entries(FROM_GAME)) {
      for (const [key, name] of Object.entries(keys)) put(key, strings(mod, locale).get(name));
    }
    for (const [key, name] of Object.entries(ANYWHERE)) {
      put(key, mapMods.map((mod) => strings(mod, locale).get(name)).find((v) => v && plain(v)));
    }
    for (const [key, row] of Object.entries(OWN)) put(key, row[Object.keys(LOCALES).indexOf(locale)]);

    const maps = {};
    for (const [id, [mod, name]] of Object.entries(MAPS)) {
      const value = strings(mod, locale).get(name);
      const title = UNTRANSLATED[`map ${id}`]?.[locale] ?? (value && mapTitle(plain(value)));
      if (!title) missing.push(`${locale} map ${id}`);
      else {
        maps[id] = title;
        titles[title.toLowerCase()] = id;
      }
    }
    // What the game tells of a battleground while it loads.
    const goals = {};
    for (const [id, [mod, name]] of Object.entries(MAPS)) {
      const line = (part) => plain(strings(mod, locale).get(`${GOALS[id] ?? name}/${part}`) ?? '');
      const told = [1, 2, 3].map((n) => [line(`Title${n}`), line(`Description${n}`)]).filter(([, text]) => text);
      if (told.length) goals[id] = told;
      else missing.push(`${locale} goals ${id}`);
    }
    const heroes = {};
    for (const mod of heroMods) {
      for (const [name, value] of strings(mod, locale)) {
        const id = /^Hero\/Name\/(\w+)$/.exec(name)?.[1];
        if (id && !/^_|^(Random|TestHero|UnknownHero|AbathurSymbiote|GreymaneWorgen|DeathwingWorldBreaker|HeroJunkrat|ChoGallBundleProduct)$/.test(id)) heroes[id] ??= plain(value);
      }
    }
    const said = (name) => heroMods.map((mod) => strings(mod, locale).get(name)).find(Boolean);
    const told = (button, whose, current = true) => {
      const value = said(tipEntry(catalog, button));
      if (!value) return;
      const { text, lost } = tip(value, numbers, locale);
      // Better nothing than a hole in a sentence.
      if (lost.length) missing.push(...(current ? lost : []).map((formula) => `${locale} number for ${whose}: ${formula}`));
      else return text;
    };
    const heroics = {};
    // Abilities the game has since dropped have no name in it, and go without.
    const abilities = {};
    const tips = { heroics: {}, abilities: {} };
    for (const [id, button] of Object.entries(abilityOnes)) {
      const value = said(nameEntry(catalog, button));
      if (value) abilities[id] = plain(value);
      tips.abilities[id] = told(button, id);
    }
    if (locale === 'enUS') {
      for (const [hero, buttons] of Object.entries(passives(catalog))) {
        const own = buttons.filter((button) => questLine(told(button, button, false)) >= 0);
        if (own.length) traits[hero] = own;
      }
    }
    for (const id of Object.values(traits).flat()) {
      const value = said(nameEntry(catalog, id));
      if (value) abilities[id] = plain(value);
      else missing.push(`${locale} trait ${id}`);
      tips.abilities[id] = told(id, id);
    }
    const same = new Map(Object.entries(tips.abilities).map(([id, text]) => [text, id]));
    for (const [talent, button] of Object.entries(heroicOnes)) {
      const value = said(nameEntry(catalog, button));
      if (value) heroics[talent] = plain(value);
      else missing.push(`${locale} heroic ${talent}`);
      const text = told(button, talent);
      tips.heroics[talent] = same.has(text) ? `=${same.get(text)}` : text;
      if (!text) missing.push(`${locale} what ${talent} does`);
    }
    const talents = { names: {}, tips: {} };
    for (const { id, button, current } of talentOnes) {
      const value = said(nameEntry(catalog, button));
      const text = value && told(button, id, current);
      if (value) talents.names[id] = plain(value);
      if (text) talents.tips[id] = text;
      if (current && !text) missing.push(`${locale} ${value ? 'what' : 'talent'} ${id}`);
    }
    if (locale === 'enUS') {
      for (const [id, text] of [...Object.entries(tips.abilities), ...Object.entries(talents.tips)]) {
        const line = questLine(text);
        if (line >= 0) quests[id] = line;
      }
      kits = kitsOf(catalog, JSON.parse(readFileSync(new URL('../abilities.json', import.meta.url), 'utf8')), keys, { heroes, abilities, talents: talents.names });
    }
    const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
    writeFileSync(
      new URL(`../text/${locale}.json`, import.meta.url),
      `${JSON.stringify({ words, maps, goals, heroes: sorted(heroes), heroics: sorted(heroics), abilities: sorted(abilities) }, null, 1)}\n`
    );
    writeFileSync(
      new URL(`../text/tips/${locale}.json`, import.meta.url),
      `${JSON.stringify({ abilities: sorted(tips.abilities), heroics: sorted(tips.heroics) }, null, 1)}\n`
    );
    writeFileSync(
      new URL(`../text/talents/${locale}.json`, import.meta.url),
      `${JSON.stringify({ names: sorted(talents.names), tips: sorted(talents.tips) }, null, 1)}\n`
    );
  }
  for (const [hero, kit] of Object.entries(kits)) {
    const own = kit.filter(([id, talent]) => !talent && id in quests).map(([id]) => id);
    if (own.length) traits[hero] = [...(traits[hero] ?? []), ...own];
  }
  writeFileSync(new URL('../text/index.json', import.meta.url), `${JSON.stringify({ locales: LOCALES, titles, keys, kits, traits, quests: Object.fromEntries(Object.entries(quests).sort()) }, null, 1)}\n`);
  return missing;
}

if (!process.argv[2]) throw new Error('Give the path of the unpacked game text.');
const missing = await build(process.argv[2]);
if (missing.length) {
  console.error(`Not found:\n${missing.join('\n')}`);
  process.exitCode = 1;
}
