// The scoreboard, set out like the one in the game: a line for each player and a column for each
// count. A click on a column's head sorts by it.
import { Fragment, memo, useState } from 'react';
import { useMoment, usePlayer } from '../hooks.js';
import { BLUE, RED, SIDES } from '../model/constants.js';
import { clockText, deathAt, killsAt, levelAt, scoreAt, xpAt } from '../model/moment.js';
import { COLUMNS, LATE, SOURCES } from '../model/score.js';
import { player as viewer } from '../player.js';
import { heroName, t } from '../text.js';
import { monograms } from '../view/monogram.js';
import { seated } from '../view/names.js';
import { bests, nextSort, ranked } from '../view/tally.js';
import { Emblem, Icon } from './icons.jsx';
import { hues, painted } from './likeness.js';

const NONE = '–';
const written = (n) => (n === null ? NONE : new Intl.NumberFormat(document.documentElement.lang).format(n));

/** As in the game, whoever healed nobody has a dash for it and not a 0. */
const HEALS = ['healing', 'selfHealing'];
const figure = (key, n) => written(HEALS.includes(key) && n === 0 ? null : n);

// Small counts, then the large ones, and what the game leaves out at the end on a darker ground.
const WIDTH = (key) => (LATE.includes(key) ? 'w-(--wide) min-w-(--wide)' : 'w-(--slim) min-w-(--slim)');
const SHADE = {
  siegeDamage: 'bg-white/[0.045]',
  heroDamage: 'bg-white/[0.045]',
  damageTaken: 'bg-black/25',
  globes: 'bg-black/25',
};
const SPARE = 'w-9 min-w-9 bg-black/25 p-0 upright:w-8 upright:min-w-8 sideways:w-7 sideways:min-w-7'; // under the close button
const PAGE = '[grid-area:1/1]';
const PALE = 'text-[color-mix(in_srgb,var(--team)_52%,#fff)]';

/** Each player's line at the moment on screen: {dead, and a figure or null for each column}. */
function useLines(model) {
  return JSON.parse(useMoment((loop) => JSON.stringify(scoreAt(model, loop).map(({ kills, takedowns, deaths, globes, totals }, i) => {
    const { bodies } = model.players[i];
    return {
      ...Object.fromEntries(LATE.map((key) => [key, totals?.[key] ?? null])),
      kills,
      assists: Math.max(0, takedowns - kills),
      deaths,
      globes,
      dead: bodies.length > 0 && bodies.every((b) => deathAt(b.deaths, loop)),
    };
  }))));
}

const Row = memo(function Row({ player, initials, picture, line, best }) {
  const picked = usePlayer((s) => player.bodies.includes(s.picked));
  const followed = usePlayer((s) => s.following && player.bodies.includes(s.picked));
  const { dead, ...values } = JSON.parse(line);
  const most = JSON.parse(best);
  return (
    <tr
      className={`player ${SIDES[player.team]} ${picked ? 'picked bg-[color-mix(in_srgb,var(--team)_42%,transparent)]' : 'bg-[color-mix(in_srgb,var(--team-deep)_52%,transparent)] hover:bg-[color-mix(in_srgb,var(--team)_26%,transparent)]'} *:border-b *:border-b-[color-mix(in_srgb,var(--team)_38%,transparent)]`}
      onClick={(e) => viewer.clickHero(player, e.nativeEvent)}
    >
      <th scope="row" className="w-(--name) max-w-(--name) min-w-(--name) p-0 text-left upright:sticky upright:left-0 upright:z-1 upright:bg-solid">
        <button
          type="button"
          className="relative flex h-(--line) w-full items-center gap-2 pl-[5px] text-left before:absolute before:inset-y-0 before:left-0 before:z-1 before:w-[5px] before:bg-team before:shadow-[0_0_10px_1px_var(--team)] focus-visible:-outline-offset-2 upright:gap-1.5 upright:pl-[3px] upright:before:w-[3px] sideways:gap-1.5 sideways:pl-[3px] sideways:before:w-[3px]"
          title={t(followed ? 'follow.stop' : 'follow.start')}
        >
          <span
            className="relative h-full w-[calc(var(--line)*1.45)] flex-none overflow-hidden upright:w-(--line)"
            aria-hidden="true"
          >
            <i
              className={`likeness absolute inset-0 grid place-items-center text-[16px] not-italic mask-r-from-60% mask-r-to-100% sideways:text-[12px] ${dead ? 'brightness-[0.35] grayscale' : ''}`}
              style={{ ...hues(player), ...painted(picture) }}
            >
              {!picture && initials}
            </i>
            {dead && <Emblem name="wipe" className="absolute inset-0 m-auto h-[62%] fill-white drop-shadow-[0_0_3px_#000]" />}
          </span>
          <span className="min-w-0 flex-1 pr-1 sideways:flex sideways:items-baseline sideways:gap-1.5">
            <b className={`block truncate text-[clamp(14px,calc(var(--line)*0.38),20px)]/[1.15] font-bold ${picked ? 'text-white' : 'text-text'} [text-shadow:0_0_9px_var(--team),0_1px_2px_#000] sideways:max-w-[65%] sideways:flex-none`}>{heroName(player)}</b>
            <small className={`block truncate text-[clamp(11px,calc(var(--line)*0.27),14px)]/[1.15] font-semibold ${PALE}`}>{player.ai ? t('computer') : player.name}</small>
          </span>
          {dead && <span className="sr-only">{t('dead')}</span>}
        </button>
      </th>
      {COLUMNS.map((key) => (
        <td
          key={key}
          data-key={key}
          className={`${WIDTH(key)} ${SHADE[key] ?? ''} text-center text-[clamp(13px,calc(var(--line)*0.4),20px)] tabular-nums upright:text-[15px] ${values[key] === null ? 'text-quiet/45' : LATE.includes(key) && values[key] === most[key] ? 'font-bold text-white' : PALE}`}
        >
          {figure(key, values[key])}
        </td>
      ))}
      <td className={SPARE} />
    </tr>
  );
});

function Head({ name, sort, empty, ask }) {
  const sorted = sort?.key === name;
  const about = name !== 'globes' && t(`about.score.${name}`); // the game has no words for globes
  const title = [t(`score.${name}`), about, empty && t('score.late')].filter(Boolean).join('\n');
  return (
    <th scope="col" className={`${WIDTH(name)} p-0`} aria-sort={sorted ? (sort.up ? 'ascending' : 'descending') : undefined}>
      <button
        type="button"
        className={`group grid h-(--head) w-full content-center justify-items-center gap-[3px] focus-visible:-outline-offset-2 ${sorted ? 'text-white' : empty ? 'cursor-default text-[#6f62ad]' : 'text-[#a08ff0] hover:text-white'}`}
        aria-label={t(`score.${name}`)}
        aria-disabled={empty || undefined}
        title={title}
        onClick={() => { if (!empty) viewer.set({ sort: nextSort(sort, name) }); }}
        onPointerEnter={() => ask(name)}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') ask(null); }}
        onFocus={(e) => { if (e.target.matches(':focus-visible')) ask(name); }}
        onBlur={() => ask(null)}
      >
        <Icon name={name} className={`size-[clamp(18px,calc(var(--line)*0.54),27px)] fill-current ${sorted ? 'drop-shadow-[0_0_6px_#a08ff0]' : ''}`} />
        <i
          className={`h-[5px] w-[9px] bg-current [clip-path:polygon(0_0,100%_0,50%_100%)] ${sorted ? '' : empty ? 'opacity-0' : 'opacity-55'} ${sorted && sort.up ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
    </th>
  );
}

function Players({ model, art, open }) {
  const { players } = model;
  const lines = useLines(model);
  const over = useMoment((loop) => loop >= model.over);
  const sort = usePlayer((s) => s.sort);
  const [asked, ask] = useState(null); // the column whose head is pointed at
  const names = monograms(players.map(heroName));

  const empty = Object.fromEntries(COLUMNS.map((key) => [key, lines.every((line) => line[key] === null)]));
  // Back before the end, a column may have lost the figures it was sorted by.
  const by = sort && !empty[sort.key] ? sort : null;
  const order = ranked(seated(model).map((p) => players.indexOf(p)), lines, by);
  const most = LATE.map((key) => [key, bests(lines, players.map((p) => p.team), key)]);
  const best = [BLUE, RED].map((team) => JSON.stringify(Object.fromEntries(most.map(([key, of]) => [key, of[team]]))));

  const named = asked ?? by?.key;
  const late = !over && LATE.some((key) => empty[key]);
  return (
    <div className={`players ${PAGE} min-h-0 overflow-auto ${open ? '' : 'invisible'}`}>
      <table className="border-separate border-spacing-x-0 border-spacing-y-[3px] low:border-spacing-y-[2px] sideways:border-spacing-y-px">
        <thead className="sticky top-0 z-2 bg-[#1b1440]">
          <tr>
            <td className="h-(--head) w-(--name) max-w-(--name) min-w-(--name) p-0 pl-3 text-[14px]/[1.2] text-quiet upright:sticky upright:left-0 upright:z-1 upright:bg-[#1b1440] upright:pl-1.5 upright:text-[11px]/[1.1] sideways:text-[0px]">
              {named && <b className="block font-bold text-text">{t(`score.${named}`)}</b>}
              {late && (!named || empty[named]) && <span className="block text-[13px]/[1.2] upright:text-[11px]/[1.1] sideways:text-[0px]">{!named && `${NONE} `}{t('score.late')}</span>}
            </td>
            {COLUMNS.map((key) => <Head key={key} name={key} sort={by} empty={empty[key]} ask={ask} />)}
            <td className="p-0" />
          </tr>
        </thead>
        <tbody>
          {order.map((i) => (
            <Row
              key={i}
              player={players[i]}
              initials={names[i]}
              picture={art?.players[i].face}
              line={JSON.stringify(lines[i])}
              best={best[players[i].team]}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

const BAR = {
  blue: 'right-0 rounded-l-[3px]',
  red: 'left-0 rounded-r-[3px]',
};

function Sources({ model, open }) {
  const by = JSON.parse(useMoment((loop) => JSON.stringify(model.teams.map((team) => xpAt(team, loop) ?? null))));
  const longest = Math.max(1, ...by.flatMap((values) => values ?? []));
  const heading = 'min-w-[clamp(108px,12vw,210px)] px-2.5 text-center text-[clamp(15px,calc(var(--line)*0.4),20px)]/[1.1] font-semibold sideways:min-w-[84px] sideways:px-1.5 sideways:text-[13px]';
  const cell = 'relative h-[calc(var(--line)*1.25)] w-[clamp(110px,17vw,320px)] pb-2 align-bottom tabular-nums sideways:h-8';
  const lines = [
    { key: 'total', of: (values) => values.reduce((a, b) => a + b, 0) },
    ...SOURCES.map((key, i) => ({ key, of: (values) => values[i], bar: true })),
  ];
  return (
    <section className={`sources ${PAGE} place-self-center py-2 ${open ? '' : 'invisible'}`} aria-label={t('xp.title')}>
      <table>
        <thead>
          <tr>
            {[BLUE, RED].map((team) => (
              <Fragment key={team}>
                {team === RED && <td className={cell} />}
                <th scope="col" className={`${SIDES[team]} border-b-[3px] border-b-team pb-1 text-[clamp(14px,calc(var(--line)*0.36),18px)] font-semibold uppercase sideways:text-[13px] ${team === BLUE ? 'text-right' : 'text-left'}`}>{t(`team.${team}`)}</th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map(({ key, of, bar }) => {
            const side = (team) => {
              const value = by[team] && of(by[team]);
              return (
                <td className={`${SIDES[team]} ${cell} ${bar ? 'text-[clamp(17px,calc(var(--line)*0.45),23px)]/[1.2] sideways:text-[15px]' : 'text-[clamp(24px,calc(var(--line)*0.7),36px)]/[1.2] font-bold'} ${team === BLUE ? 'text-right' : ''}`}>
                  <span>{written(value)}</span>
                  {bar && <i className={`${BAR[SIDES[team]]} absolute bottom-[2px] h-[clamp(5px,calc(var(--line)*0.13),7px)] bg-team`} style={{ width: `${((value ?? 0) / longest) * 100}%` }} />}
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

function Side({ model, team }) {
  const level = useMoment((loop) => levelAt(model.teams[team], loop));
  const kills = useMoment((loop) => killsAt(model, team, loop));
  const blue = team === BLUE;
  return (
    <div className={`${SIDES[team]} flex items-center gap-[clamp(8px,1.4vw,26px)] ${blue ? 'justify-end text-right' : 'flex-row-reverse justify-end text-left'}`}>
      <p className={`text-[clamp(12px,1.1vw,18px)]/[1.2] ${PALE}`}>
        <b className="block font-bold uppercase">{t(`team.${team}`)}</b>
        {level !== null && t('atLevel', { level })}
      </p>
      <b className={`text-[clamp(24px,2.6vw,44px)] leading-none font-bold tabular-nums ${PALE} [text-shadow:0_0_14px_var(--team)]`}>{kills}</b>
      <Emblem name="swords" className="size-[clamp(18px,1.7vw,30px)] flex-none fill-team upright:hidden" />
    </div>
  );
}

function Foot({ model }) {
  const clock = useMoment((loop) => clockText(loop - model.gates));
  return (
    <div className="foot grid grid-cols-[1fr_auto_1fr] items-center gap-[clamp(8px,2vw,36px)] py-2 low:py-1 upright:gap-2 upright:px-1.5 sideways:hidden">
      <Side model={model} team={BLUE} />
      <p className="text-center text-[clamp(13px,1.2vw,20px)]/[1.2] text-text">
        <span className="upright:block">{t('gameTime')}</span> <time className="font-bold text-white tabular-nums">{clock}</time>
      </p>
      <Side model={model} team={RED} />
    </div>
  );
}

const SHEETS = { stats: 'stats', xp: 'xp.title' };

/** The pages of the scoreboard, on slanted buttons along its lower edge. */
function Sheets({ sheet }) {
  return (
    <div className="flex items-end justify-center before:h-[3px] before:flex-1 before:bg-linear-to-r before:from-transparent before:to-[#46a6ff] after:h-[3px] after:flex-1 after:bg-linear-to-l after:from-transparent after:to-[#ff4d5e] sideways:absolute sideways:top-1 sideways:left-1 sideways:z-3 sideways:before:hidden sideways:after:hidden">
      {Object.entries(SHEETS).map(([name, label]) => (
        <button
          key={name}
          type="button"
          className={`tab-shape -mx-1 min-w-[132px] px-7 py-1.5 text-[15px]/[1.2] font-bold focus-visible:-outline-offset-4 upright:px-5 low:py-1 sideways:min-w-0 sideways:px-4 sideways:text-[12px] ${sheet === name ? 'bg-linear-to-b from-[#7a5cff] to-[#43309c] text-white' : 'bg-[#2b2060] text-quiet hover:bg-[#3a2c80] hover:text-white'}`}
          aria-pressed={sheet === name}
          onClick={() => viewer.set({ sheet: name })}
        >
          {t(label)}
        </button>
      ))}
    </div>
  );
}

export default function Scoreboard({ model, art }) {
  const sourced = model.teams.some(({ xp }) => xp.length);
  const asked = usePlayer((s) => s.sheet);
  const sheet = sourced ? asked : 'stats';
  return (
    <section
      id="scoreboard"
      className="pointer-events-auto absolute top-(--under,118px) bottom-(--over) left-1/2 my-auto flex h-max max-h-[calc(100%-var(--under,118px)-var(--over))] w-max max-w-[calc(100%-16px)] -translate-x-1/2 flex-col border border-[#7d68dc] bg-linear-to-b from-[rgb(44_32_102/0.96)] to-[rgb(18_13_42/0.96)] px-3 pt-1 font-head font-semibold shadow-[0_0_26px_rgb(122_92_255/0.35)] [--head:46px] [--line:clamp(28px,calc((100vh-440px)/10),52px)] [--name:clamp(170px,19vw,330px)] [--slim:clamp(36px,3.2vw,58px)] [--wide:clamp(64px,6.6vw,112px)] low:[--head:38px] low:[--line:clamp(24px,calc((100vh-395px)/10),40px)] upright:px-1 upright:pt-[27px] upright:[--head:38px] upright:[--line:clamp(26px,calc((100vh-505px)/10),44px)] upright:[--name:132px] upright:[--wide:72px] sideways:top-1 sideways:bottom-[calc(var(--over)-14px)] sideways:max-h-[calc(100%-var(--over)+10px)] sideways:px-1.5 sideways:pb-1 sideways:[--head:28px] sideways:[--line:23px]"
      aria-label={t('scoreboard')}
    >
      <div className="grid min-h-0 flex-1">
        <Players model={model} art={art} open={sheet === 'stats'} />
        {sourced && <Sources model={model} open={sheet === 'xp'} />}
      </div>
      <Foot model={model} />
      {sourced && <Sheets sheet={sheet} />}
      <button
        type="button"
        className="absolute -top-px -right-px z-3 grid h-7 w-10 place-items-center bg-[#43309c] pl-2 text-[20px] leading-none text-white [clip-path:polygon(0_0,100%_0,100%_100%,14px_100%)] hover:bg-[#7a5cff] focus-visible:-outline-offset-2"
        aria-label={t('close')}
        title={t('close')}
        onClick={() => viewer.showScores(false, false)}
      >
        ×
      </button>
    </section>
  );
}
