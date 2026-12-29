// The scoreboard over the map: what each player has done, and where each team's experience
// came from. It is up between the top bar and the controls.
import { Fragment } from 'react';
import { useMoment, usePlayer } from '../hooks.js';
import { BLUE, RED, SIDES } from '../model/constants.js';
import { deathAt, scoreAt, xpAt } from '../model/moment.js';
import { FINAL, LIVE, SOURCES } from '../model/score.js';
import { player as viewer } from '../player.js';
import { heroName, t } from '../text.js';
import { monograms } from '../view/monogram.js';
import { hues, painted } from './likeness.js';

const NOT_RECORDED = '–';
const written = (n) => (n === null ? NOT_RECORDED : new Intl.NumberFormat(document.documentElement.lang).format(n));

/** What the whole table says at a moment, as one string, so that it is drawn only as that changes. */
const useScores = (model) =>
  JSON.parse(useMoment((loop) => JSON.stringify(scoreAt(model, loop).map(({ kills, takedowns, deaths, globes, totals }, i) => {
    const { bodies } = model.players[i];
    return {
      dead: bodies.length > 0 && bodies.every((b) => deathAt(b.deaths, loop)),
      values: { kills, assists: Math.max(0, takedowns - kills), deaths, globes },
      totals: totals && Object.fromEntries(FINAL.map((key) => [key, totals[key] ?? null])),
    };
  }))));

function Row({ player, initials, picture, score, over }) {
  const picked = usePlayer((s) => player.bodies.includes(s.picked));
  const followed = usePlayer((s) => s.following && player.bodies.includes(s.picked));
  const { dead, values, totals } = score;
  return (
    <tr className={`player ${picked ? 'picked bg-hover' : 'hover:bg-hover'} group border-t border-l-4 border-t-edge/35 border-l-team`}>
      <th scope="row" className={`text-left font-semibold upright:sticky upright:left-0 ${picked ? 'upright:bg-[#302760]' : 'upright:bg-[#17113a] upright:group-hover:bg-[#302760]'}`}>
        <button
          type="button"
          className="flex w-[232px] items-center gap-[9px] py-[2px] pr-2 pl-1.5 text-left focus-visible:-outline-offset-2 max-[1420px]:w-[186px] low:py-px upright:w-[148px] upright:gap-1.5 upright:px-1 upright:py-[2px] sideways:w-[190px] sideways:gap-1.5 sideways:px-1 sideways:py-0"
          title={t(followed ? 'follow.stop' : 'follow.start')}
          onClick={(e) => viewer.clickHero(player, e.nativeEvent)}
        >
          <span
            className={`chip grid h-[34px] w-8 flex-none place-items-center hexagon likeness font-head text-[13px] leading-none font-bold low:h-[31px] low:w-[29px] upright:h-7 upright:w-[26px] upright:text-[11px] sideways:h-[23px] sideways:w-[21px] sideways:text-[10px] ${dead ? 'opacity-50' : ''}`}
            style={{ ...hues(player), ...painted(picture) }}
            aria-hidden="true"
          >
            {!picture && initials}
          </span>
          <span className={`who grid min-w-0 leading-[1.12] *:truncate sideways:grid-cols-[auto_1fr] sideways:items-baseline sideways:gap-1.5 ${dead ? 'opacity-50' : ''}`}>
            <b className={`text-[17px] font-bold low:text-[16px]/[1.05] upright:text-[15px] sideways:text-[15px] ${picked ? 'text-white' : ''}`}>{heroName(player)}</b>
            <small className="font-sans text-[13px]/[1.15] font-medium text-quiet upright:text-[12px] sideways:text-[12px]">{player.ai ? t('computer') : player.name}</small>
          </span>
        </button>
      </th>
      {[...LIVE, ...(over ? FINAL : [])].map((key) => (
        <td key={key} data-key={key} className="px-1.5 text-center text-[19px] leading-none tabular-nums max-[1420px]:px-[2px] max-[1420px]:text-[18px] upright:px-[3px] upright:text-[17px] sideways:text-[16px]">
          {written(key in values ? values[key] : totals?.[key] ?? null)}
        </td>
      ))}
    </tr>
  );
}

const HEAD = {
  live: 'w-[76px] max-[1420px]:w-[62px] upright:w-[46px] upright:min-w-[46px] sideways:w-[52px]',
  final: 'final w-[92px] max-[1420px]:w-20 upright:w-[74px] upright:min-w-[74px] sideways:w-[66px]',
};

function Players({ model, art }) {
  const { players } = model;
  const names = monograms(players.map(heroName));
  const scores = useScores(model);
  const over = scores.some(({ totals }) => totals); // the match is, so the last columns are known
  const columns = [...LIVE, ...(over ? FINAL : [])];
  return (
    <div className="max-w-full overflow-x-auto">
      <table className="players">
        <thead>
          <tr>
            <td />
            {columns.map((key) => (
              <th
                key={key}
                scope="col"
                className={`${HEAD[FINAL.includes(key) ? 'final' : 'live']} px-[5px] pb-1.5 text-center align-bottom text-[13px]/[1.1] font-semibold wrap-break-word text-quiet uppercase hyphens-auto max-[1420px]:px-[2px] max-[1420px]:text-[12px] upright:pb-[5px] upright:text-[11px] sideways:pb-[2px] sideways:text-[11px] sideways:leading-none`}
              >
                {t(`score.${key}`)}
              </th>
            ))}
          </tr>
        </thead>
        {[BLUE, RED].map((team) => (
          <tbody key={team} className={SIDES[team]}>
            <tr>
              <th
                scope="rowgroup"
                colSpan={1 + columns.length}
                className={`team border-l-4 border-l-team bg-linear-to-r from-team-deep to-transparent bg-clip-padding px-2.5 pt-[5px] pb-[3px] text-left text-[15px]/[1.2] font-semibold uppercase sideways:py-px sideways:text-[13px] ${team === RED ? 'border-t-8 border-t-transparent sideways:border-t-[3px]' : ''}`}
              >
                {t(`team.${team}`)}
              </th>
            </tr>
            {players.map((player, i) => player.team === team && (
              <Row key={i} player={player} initials={names[i]} picture={art?.players[i].face} score={scores[i]} over={over} />
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

const BAR = {
  blue: 'right-0 rounded-l-[3px]',
  red: 'left-0 rounded-r-[3px]',
};

function Sources({ model }) {
  const by = JSON.parse(useMoment((loop) => JSON.stringify(model.teams.map((team) => xpAt(team, loop) ?? null))));
  if (!model.teams.some(({ xp }) => xp.length)) return null;
  const longest = Math.max(1, ...by.flatMap((values) => values ?? []));
  const heading = 'min-w-[108px] px-2.5 text-center text-[15px]/[1.1] font-semibold sideways:min-w-[84px] sideways:px-1.5 sideways:text-[13px]';
  const cell = 'relative h-[38px] w-[118px] pb-2 align-bottom tabular-nums max-[1420px]:w-[108px] sideways:h-8 sideways:w-[84px]';
  const lines = [
    { key: 'total', of: (values) => values.reduce((a, b) => a + b, 0) },
    ...SOURCES.map((key, i) => ({ key, of: (values) => values[i], bar: true })),
  ];
  return (
    <section className="sources upright:mt-2.5">
      <h2 className="pt-1 pb-2 text-center text-[15px]/[1.2] uppercase sideways:pt-[2px] sideways:pb-1 sideways:text-[13px]">{t('xp.title')}</h2>
      <table>
        <thead>
          <tr>
            {[BLUE, RED].map((team) => (
              <Fragment key={team}>
                {team === RED && <td className={cell} />}
                <th scope="col" className={`${SIDES[team]} border-b-[3px] border-b-team pb-1 text-[14px] font-semibold uppercase sideways:text-[13px] ${team === BLUE ? 'text-right' : 'text-left'}`}>{t(`team.${team}`)}</th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map(({ key, of, bar }) => {
            const side = (team) => {
              const value = by[team] && of(by[team]);
              return (
                <td className={`${SIDES[team]} ${cell} ${bar ? 'text-[17px]/[1.2] sideways:text-[15px]' : 'text-[24px]/[1.2] font-bold'} ${team === BLUE ? 'text-right' : ''}`}>
                  <span>{written(value)}</span>
                  {bar && <i className={`${BAR[SIDES[team]]} absolute bottom-[2px] h-[5px] bg-team`} style={{ width: `${((value ?? 0) / longest) * 100}%` }} />}
                </td>
              );
            };
            return (
              <tr key={key} className={bar ? '' : 'total'}>
                {side(BLUE)}
                <th scope="row" className={`${heading} ${bar ? 'text-quiet' : 'text-text'}`}>{t(`xp.${key}`)}</th>
                {side(RED)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export default function Scoreboard({ model, art }) {
  return (
    <section
      id="scoreboard"
      className="pointer-events-auto absolute top-(--under,118px) bottom-(--over) left-1/2 my-auto flex h-max max-h-[calc(100%-var(--under,118px)-var(--over))] w-max max-w-[calc(100%-16px)] -translate-x-1/2 flex-wrap justify-center gap-x-7 overflow-auto border border-edge bg-[rgb(20_15_46/0.95)] px-[18px] pt-3 pb-3.5 font-head font-semibold max-[1420px]:gap-x-5 max-[1420px]:px-3.5 low:py-2 upright:px-1.5 upright:pt-2 upright:pb-2.5 sideways:top-1 sideways:bottom-[calc(var(--over)-14px)] sideways:max-h-[calc(100%-var(--over)+10px)] sideways:gap-x-3.5 sideways:px-2 sideways:pt-1 sideways:pb-1.5"
      aria-label={t('scoreboard')}
    >
      <Players model={model} art={art} />
      <Sources model={model} />
    </section>
  );
}
