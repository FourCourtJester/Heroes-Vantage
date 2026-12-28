// The state of one scoreboard portrait at one instant, as plain numbers. The stylesheet
// turns them into rings and light. Like the map, it depends on nothing but the time.
import { HERO_WARNING, LOOPS_PER_SECOND } from '../model/constants.js';
import { deathAt, doom, latest, nextDeath, warning } from '../model/moment.js';
import { RECHARGE } from '../model/wells.js';
import { HEROIC, OMEN, beat } from './effects.js';

const RETURN_SECONDS = 1.2;
const LEVEL_SECONDS = 1.4;
const HEROIC_SECONDS = 2.2;
const DRINK_SECONDS = 1.2;
const REBIRTH_WARNING = 3;
const WHITE = '#ffffff';
const VIOLET = '#b46bff'; // deeper than on the map, to hold up over any face
const WATER = '#7ff0d8';

const clamp = (t) => Math.max(0, Math.min(1, t));
const out = (t) => 1 - (1 - clamp(t)) ** 3;

/**
 * How far through its `seconds` on screen something that began at `loop` is, or null when
 * it is over. Fast playback stretches it, so that it lasts as long to the viewer.
 */
function ageOf(began, loop, seconds, rate) {
  if (began === undefined || began > loop) return null;
  const age = (loop - began) / (seconds * LOOPS_PER_SECOND * Math.max(1, rate));
  return age < 1 ? age : null;
}

/**
 * @param hero one of `portraits`: what happens to a hero in the match, each list sorted by
 *   loop. `deaths` is null for a player with several heroes, and `drinks` is null when they
 *   are not known. `wellsUntil` is when the team's last healing well falls.
 * @returns
 *   dead, wait: lying dead, and the seconds until they return (null when they don't)
 *   back: how much of the wait is over; near: 0 to 1 over its last seconds
 *   tint, lit: a colour over the face, and how strong
 *   wave, waveTint: a ring thrown outwards, 0 to 1 (null for none)
 *   heroic, turn: light running round the rim, how strong and how far round
 *   level: gold rising through the portrait, 0 to 1 (null for none)
 *   swell: how far the portrait has grown, 0 to 1
 *   well: how full the healing-well drop is, or null to show none
 */
export function portraitAt(hero, loop, rate, calm) {
  const state = {
    dead: false, wait: null, back: 0, near: 0, tint: WHITE, lit: 0, wave: null, waveTint: WHITE,
    heroic: 0, turn: 0, level: null, swell: 0, well: null,
  };
  const deaths = hero.deaths ?? [];
  const death = deathAt(deaths, loop);
  const tint = (colour, lit) => lit > state.lit && Object.assign(state, { tint: colour, lit });
  const wave = (colour, age) => !calm && Object.assign(state, { waveTint: colour, wave: age });

  if (hero.drinks && loop < hero.wellsUntil) {
    const drink = latest(hero.drinks, loop);
    state.well = drink ? clamp((loop - drink.loop) / RECHARGE) : 1;
    const age = ageOf(drink?.loop, loop, DRINK_SECONDS, rate);
    if (age !== null && !death) tint(WATER, 0.6 * (1 - age));
  }

  state.level = ageOf(latest(hero.levels, loop)?.loop, loop, LEVEL_SECONDS, rate);

  if (death) {
    state.dead = true;
    if (Number.isFinite(death.until)) {
      const left = death.until - loop;
      state.wait = Math.ceil(left / LOOPS_PER_SECOND);
      state.back = clamp((loop - death.loop) / (death.until - death.loop));
      state.near = clamp(1 - left / warning(REBIRTH_WARNING, rate));
      // One soft beat for each of the last seconds.
      if (state.near && !calm) state.swell = 0.45 * (1 - beatOf(left)) ** 2;
    }
    return state;
  }

  const heroic = ageOf(latest(hero.heroics, loop)?.loop, loop, HEROIC_SECONDS, rate);
  if (heroic !== null) {
    state.heroic = clamp((1 - heroic) * 1.6);
    state.turn = calm ? 0 : out(heroic) * 2.5;
    tint(VIOLET, 0.92 * (1 - clamp(heroic * 2.6)) ** 1.5);
    if (heroic < 0.45) wave(HEROIC, heroic / 0.45);
    if (!calm) state.swell = (1 - clamp(heroic * 1.6)) ** 2;
  }

  const back = ageOf(latest(deaths, loop)?.until, loop, RETURN_SECONDS, rate);
  if (back !== null) {
    tint(WHITE, 0.95 * (1 - back) ** 2);
    wave(WHITE, back);
  }

  const end = nextDeath(deaths, loop);
  const danger = doom(end, loop, warning(HERO_WARNING, rate));
  if (danger) {
    const pulse = calm ? 0.5 : (1 - beat((end - loop) / LOOPS_PER_SECOND / rate)) ** 2;
    tint(OMEN, (0.35 + 0.65 * danger) * pulse * 0.92);
  }
  return state;
}

/** How far through the current second of a countdown it is. */
const beatOf = (left) => 1 - ((left / LOOPS_PER_SECOND) % 1 || 1);

/** What `portraitAt` needs to know about each player, gathered once a match. */
export function portraits(model) {
  return model.players.map((player, i) => {
    const wells = model.structures.filter((s) => s.kind === 'well' && s.team === player.team);
    return {
      deaths: player.bodies.length === 1 ? player.deaths : null,
      drinks: wells.length ? player.drinks : null,
      wellsUntil: Math.max(...wells.map((s) => s.died ?? Infinity)),
      heroics: model.casts.filter((c) => c.heroic && c.by[0] === i),
      levels: model.teams[player.team].levels.filter((l) => l.level > 1),
    };
  });
}
