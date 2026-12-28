// Turns the game's own stat events into the lines the viewer announces.
import { FIXED } from './constants.js';
import { text } from '../decode/replay.js';

export function stats(event) {
  const out = { players: [] };
  for (const field of ['m_stringData', 'm_intData', 'm_fixedData']) {
    for (const { m_key, m_value } of event[field] || []) {
      const key = text(m_key);
      if (key === 'KillingPlayer') out.players.push(m_value);
      else if (field === 'm_stringData') out[key] = text(m_value);
      else out[key] = field === 'm_fixedData' ? m_value / FIXED : m_value;
    }
  }
  return out;
}

const team = (value) => (value === 1 || value === 2 ? value - 1 : null);
const temples = { 1: 'North temple', 2: 'Middle temple', 3: 'South temple' };

// Each entry returns [team, title, detail]. A null team is announced as neutral.
const LINES = {
  TributeCollected: (s) => [team(s.TeamID), 'Tribute collected'],
  RavenCurseActivated: (s) => [team(s.TeamID), 'Raven Lord’s curse', 'Enemy structures and minions are weakened'],
  GhostShipCaptured: (s) => [team(s.TeamID), 'Blackheart paid', 'The ghost ship opens fire'],
  DragonKnightActivated: () => [null, 'Dragon Knight unleashed'],
  GardenTerrorActivated: () => [null, 'Garden Terror awakened'],
  SoulEatersSpawned: (s) => [team(s.TeamID), 'Webweavers summoned'],
  SkyTempleActivated: (s) => [null, `${temples[s.TempleID] || 'Temple'} active`],
  SkyTempleCaptured: (s) => [team(s.TeamID), `${temples[s.TempleID] || 'Temple'} captured`],
  'Infernal Shrine Captured': (s) => [
    team(s['Winning Team']),
    'Shrine captured',
    `${s['Winning Score']} to ${s['Losing Score']}`,
  ],
  'Punisher Killed': (s) => [other(team(s['Owning Team of Punisher'])), 'Punisher slain'],
  BraxisHoldoutMapEventComplete: (s) => [
    s.TeamOrderProgress >= s.TeamChaosProgress ? 0 : 1,
    'Zerg wave released',
    `Blue ${percent(s.TeamOrderProgress)}, red ${percent(s.TeamChaosProgress)}`,
  ],
  VolskayaCapturePointSpawned: () => [null, 'Control point active'],
  VolskayaCapturePointComplete: (s) => [team(s.WinningTeam), 'Triglav Protector won'],
  WarheadJunctionNukesSpawned: (s) => [null, plural(s.NukeSpawnedCount, 'warhead', 'incoming')],
  WarheadJunctionNukeCollected: (s) => [team(s.OwningTeam), 'Warhead collected'],
  WarheadJunctionNukeFired: (s) => [team(s.OwningTeam), 'Warhead launched'],
  'Altar Captured': (s) => [team(s['Firing Team']), 'Altar captured', 'The core takes a volley'],
  'Six Town Event Start': (s) => [team(s['Owning Team']), 'All six towns held'],
  'Boss Duel Started': () => [null, 'The Immortals clash'],
  'Immortal Defeated': (s) => [
    team(s['Winning Team']),
    'Immortal victorious',
    `${percent(s['Immortal Power Percent'])} shields remain`,
  ],
};

// Objectives that leave no stat event but do create a unit.
export const SUMMONS = {
  UnderworldSummonedBoss: 'Grave Golem rises',
  Payload_Neutral: 'Payload ready',
};

const other = (t) => (t === null ? null : 1 - t);
const percent = (v) => `${Math.round(v <= 1.5 ? v * 100 : v)}%`;
const plural = (n, noun, rest) => `${n} ${noun}${n === 1 ? '' : 's'} ${rest}`;

export function objectiveLine(name, s) {
  const line = LINES[name]?.(s);
  if (!line) return null;
  const [side, title, detail = ''] = line;
  return { team: side, title, detail: /undefined|NaN/.test(detail) ? '' : detail };
}
