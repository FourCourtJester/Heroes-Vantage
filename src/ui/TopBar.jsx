// Five heroes, the score, five heroes.
import { useMemo } from 'react';
import { useMoment, usePart, usePlayer } from '../hooks.js';
import { BLUE, RED, SIDES } from '../model/constants.js';
import { clockText, killsAt, levelAt, talentLead } from '../model/moment.js';
import { player as viewer } from '../player.js';
import { heroName, mapName, t } from '../text.js';
import { monograms } from '../view/monogram.js';
import { seated } from '../view/names.js';
import { portraits } from '../view/portrait.js';
import { Emblem, Icon } from './icons.jsx';
import IconButton from './IconButton.jsx';
import Portrait from './Portrait.jsx';

const PLACE = {
  blue: 'justify-end sideways:left-0 sideways:justify-start',
  red: 'sideways:right-0',
};

function Roster({ team, model, heroes, art, part }) {
  const names = monograms(model.players.map(heroName));
  const seats = seated(model);
  return (
    <ol
      ref={part}
      className={`roster ${SIDES[team]} ${PLACE[SIDES[team]]} flex min-w-0 flex-1 gap-[clamp(2px,0.25vw,4px)] pt-[3px] upright:gap-px sideways:absolute sideways:top-[38px] sideways:w-(--wing) sideways:flex-col sideways:gap-[2px] sideways:px-1 sideways:pt-0`}
      aria-label={t(`team.${team}`)}
    >
      {seats.filter((p) => p.team === team).map((player) => (
        <Portrait
          key={player.index}
          player={player}
          seat={seats.indexOf(player) + 1}
          hero={heroes[player.index]}
          initials={names[player.index]}
          pictures={art?.players[player.index]}
        />
      ))}
    </ol>
  );
}

const SIDE_PLACE = {
  blue: 'sideways:left-0 sideways:bg-linear-to-r',
  red: 'sideways:right-0 sideways:flex-row-reverse sideways:bg-linear-to-l',
};

/** A team's level and kills, and the button for watching with that team's eyes. */
function Side({ team, model }) {
  const level = useMoment((time) => levelAt(model.teams[team], time));
  const kills = useMoment((time) => killsAt(model, team, time));
  const ahead = useMoment((time) => talentLead(model, time) === team);
  const seeing = usePlayer((s) => s.side === team);
  return (
    <div className={`${SIDES[team]} ${SIDE_PLACE[SIDES[team]]} ${ahead ? 'ahead from-gold/45' : 'from-team-deep'} flex min-w-[clamp(44px,5vw,68px)] flex-col items-center justify-center bg-linear-to-b to-transparent px-1.5 pt-2 pb-1.5 sideways:absolute sideways:top-0 sideways:h-[34px] sideways:w-(--wing) sideways:flex-row sideways:justify-start sideways:gap-2 sideways:px-2 sideways:py-0`}>
      <span className={`level font-head text-[clamp(22px,2.5vw,32px)] leading-none font-bold sideways:text-[24px] ${ahead ? 'text-gold' : ''}`} aria-label={t('teamLevel')}>{level}</span>
      <span className="flex items-center gap-1 text-team">
        <Emblem name="swords" className="size-[11px] fill-current" />
        <span className="kills font-head text-[16px]/[1.2] font-semibold" aria-label={t('kills')}>{kills}</span>
      </span>
      <IconButton
        id={`see-${team}`}
        label="fog"
        team={team}
        hotkey="V"
        aria-pressed={seeing}
        className={`relative mt-[2px] grid h-5 w-[34px] place-items-center after:absolute after:-inset-x-1.5 after:-top-1 after:-bottom-2.5 hover:text-white sideways:m-0 sideways:size-7 sideways:after:-inset-y-[3px] ${seeing ? 'bg-team text-white' : 'text-quiet'}`}
        onClick={() => viewer.setSide(seeing ? null : team)}
      >
        <Icon name="eye" className="size-5 fill-current" />
      </IconButton>
    </div>
  );
}

function Score({ model }) {
  const clock = useMoment((time) => clockText(time - model.gates));
  return (
    <div id="score" className="-mt-1 flex cut-below items-stretch border border-t-0 border-edge bg-panel [--cut:14px] upright:-order-1 upright:mx-[20%] upright:mt-0 upright:flex-[1_0_60%] upright:justify-center sideways:contents">
      <Side team={BLUE} model={model} />
      <div className="flex min-w-[clamp(78px,9vw,132px)] flex-col items-center justify-center px-[clamp(8px,1.2vw,18px)] pt-2 pb-1.5 upright:flex-1 sideways:min-w-[72px] sideways:bg-panel sideways:px-2 sideways:pt-[5px] sideways:pb-1">
        <time id="clock" className="font-head text-[clamp(24px,2.7vw,36px)] leading-none font-bold tabular-nums sideways:text-[24px]">{clock}</time>
        <span id="map-name" className="text-center font-head text-[13px]/[1.3] font-semibold text-quiet sideways:absolute sideways:top-0 sideways:right-[calc(50%+44px)] sideways:flex sideways:h-[33px] sideways:max-w-[calc(50%-60px-var(--wing))] sideways:items-center sideways:text-right sideways:leading-[1.1]">{mapName(model.map)}</span>
      </div>
      <Side team={RED} model={model} />
    </div>
  );
}

/** `covered` where the scoreboard needs its room. */
export default function TopBar({ model, art, covered }) {
  const heroes = useMemo(() => portraits(model), [model]);
  return (
    <header
      ref={usePart('top')}
      id="top"
      className={`absolute top-0 left-1/2 grid w-max max-w-full -translate-x-1/2 grid-cols-[1fr_auto_1fr] items-start gap-[clamp(5px,0.75vw,14px)] px-[clamp(8px,1.2vw,22px)] pt-1 pb-1.5 upright:flex upright:w-full upright:flex-wrap upright:gap-1 upright:px-1 upright:pt-0 sideways:flex sideways:w-full sideways:justify-center sideways:p-0 ${covered ? 'sideways:invisible' : ''}`}
    >
      {/* One sheet of glass behind it all, cut like the score. */}
      <div className="absolute inset-0 -z-1 cut-below [background:linear-gradient(var(--color-edge),var(--color-edge))_bottom/100%_1px_no-repeat,linear-gradient(rgb(20_15_46/0.78),rgb(20_15_46/0.56))] backdrop-blur-[5px] [--cut:18px] upright:[clip-path:none] sideways:hidden" />
      <Roster team={BLUE} model={model} heroes={heroes} art={art} part={usePart('roster')} />
      <Score model={model} />
      <Roster team={RED} model={model} heroes={heroes} art={art} />
    </header>
  );
}
