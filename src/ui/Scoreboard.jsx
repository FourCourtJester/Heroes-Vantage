// The scoreboard, set out like the one in the game: a line for each player and a column for each
// count. A click on a column's head sorts by it. A second page has the talents each player picked.
// Both follow the match, or with `final` show how it ended. Talents still to come are dim.
import { memo, useEffect, useState } from 'react';
import { useMoment, usePlayer } from '../hooks.js';
import { BLUE, RED, SIDES } from '../model/constants.js';
import { clockText, deathAt, killsAt, levelAt, picksAt, scoreAt, TALENTS } from '../model/moment.js';
import { COLUMNS, LATE } from '../model/score.js';
import { player as viewer } from '../player.js';
import { heroName, t, talentName } from '../text.js';
import { besideSlot } from '../view/cards.js';
import { monograms } from '../view/monogram.js';
import { seated } from '../view/names.js';
import { bests, nextSort, ranked } from '../view/tally.js';
import { Emblem, Icon } from './icons.jsx';
import { hues, painted } from './likeness.js';
import { Card } from './PortraitCard.jsx';
import Told from './Told.jsx';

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
const PAGE = '[grid-area:1/1]';
const TABLE = 'w-full border-separate border-spacing-x-0 border-spacing-y-[3px] low:border-spacing-y-[2px] sideways:border-spacing-y-px';
const HEAD = 'sticky top-0 z-2 bg-[#1b1440]';
const CORNER = 'h-(--head) w-(--name) max-w-(--name) min-w-(--name) p-0 pl-3 text-quiet upright:sticky upright:left-0 upright:z-1 upright:bg-[#1b1440] upright:pl-1.5';
const PALE = 'text-[color-mix(in_srgb,var(--team)_52%,#fff)]';

/** Whether the scoreboard shows the end of the match. It never does while spoilers are hidden. */
const useFinal = () => usePlayer((s) => s.final && s.spoilers);

/** Like useMoment, for the moment the scoreboard is about: the one on screen, or the end. */
function useShown(model, read) {
  const final = useFinal();
  return useMoment((loop) => read(final ? Math.max(loop, model.over) : loop));
}

/** Each player's line at that moment: {dead, and a figure or null for each column}. */
function useLines(model) {
  return JSON.parse(useShown(model, (loop) => JSON.stringify(scoreAt(model, loop).map(({ kills, takedowns, deaths, globes, totals }, i) => {
    const { bodies } = model.players[i];
    return {
      ...Object.fromEntries(LATE.map((key) => [key, totals?.[key] ?? null])),
      kills,
      assists: Math.max(0, takedowns - kills),
      deaths,
      globes,
      dead: loop < model.over && bodies.length > 0 && bodies.every((b) => deathAt(b.deaths, loop)),
    };
  }))));
}

/** A player's line on either page: who it is, then the cells. */
function Line({ player, initials, picture, dead, children }) {
  const picked = usePlayer((s) => player.bodies.includes(s.picked));
  const followed = usePlayer((s) => s.following && player.bodies.includes(s.picked));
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
      {children}
    </tr>
  );
}

const Row = memo(function Row({ line, best, ...who }) {
  const { dead, ...values } = JSON.parse(line);
  const most = JSON.parse(best);
  return (
    <Line {...who} dead={dead}>
      {COLUMNS.map((key) => (
        <td
          key={key}
          data-key={key}
          className={`${WIDTH(key)} ${SHADE[key] ?? ''} text-center text-[clamp(13px,calc(var(--line)*0.4),20px)] tabular-nums upright:text-[15px] ${values[key] === null ? 'text-quiet/45' : LATE.includes(key) && values[key] === most[key] ? 'font-bold text-white' : PALE}`}
        >
          {figure(key, values[key])}
        </td>
      ))}
    </Line>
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

function Players({ model, art, lines, names, open }) {
  const { players } = model;
  const over = useShown(model, (loop) => loop >= model.over);
  const sort = usePlayer((s) => s.sort);
  const [asked, ask] = useState(null); // the column whose head is pointed at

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
      <table className={TABLE}>
        <thead className={HEAD}>
          <tr>
            <td className={`${CORNER} text-[14px]/[1.2] upright:text-[11px]/[1.1] sideways:text-[0px]`}>
              {named && <b className="block font-bold text-text">{t(`score.${named}`)}</b>}
              {late && (!named || empty[named]) && <span className="block text-[13px]/[1.2] upright:text-[11px]/[1.1] sideways:text-[0px]">{!named && `${NONE} `}{t('score.late')}</span>}
            </td>
            {COLUMNS.map((key) => <Head key={key} name={key} sort={by} empty={empty[key]} ask={ask} />)}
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

const HEROICS = [10, 20]; // the levels at which a heroic is picked, or made better
const SLOT = 'mx-auto grid size-[calc(var(--line)-6px)] place-items-center rounded-[4px] border sideways:size-[calc(var(--line)-3px)]';

const Picks = memo(function Picks({ player, pictures, picked, dead, ask, asked, ...who }) {
  usePlayer((s) => s.talents); // the names may come in later than the page
  const spoilers = usePlayer((s) => s.spoilers);
  return (
    <Line {...who} player={player} dead={dead}>
      {TALENTS.map((level, tier) => {
        const had = tier < picked;
        const talent = had || spoilers ? player.talents[tier]?.name : null;
        const name = talent && talentName(talent);
        const picture = talent && pictures?.[talent];
        const point = (by) => (e) => ask({ index: player.index, tier, slot: { current: e.currentTarget }, by: by ?? e.pointerType });
        return (
          <td key={level} data-tier={level} className={`${HEROICS.includes(level) ? 'bg-white/[0.06]' : ''} p-0 text-center`}>
            {talent ? (
              <button
                type="button"
                data-had={had}
                className={`${SLOT} ${had ? '' : 'opacity-30 saturate-50 hover:opacity-75'} cursor-pointer transition-[opacity,filter] duration-500 motion-reduce:transition-none border-[color-mix(in_srgb,var(--team)_60%,#fff)] bg-ink bg-(image:--picture) bg-cover shadow-[0_0_6px_rgb(0_0_0/0.6)] hover:border-white hover:shadow-[0_0_9px_var(--team)]`}
                style={painted(picture)}
                aria-label={name ?? `${t('talents')} ${level}`}
                aria-describedby={asked === tier ? 'card-talent' : undefined}
                onPointerEnter={point()}
                onPointerLeave={(e) => { if (e.pointerType === 'mouse') ask(null); }}
                onFocus={(e) => { if (e.target.matches(':focus-visible')) point('key')(e); }}
                onBlur={() => ask((was) => (was?.by === 'key' ? null : was))}
              >
                {!picture && <Emblem name="heroic" className="size-[55%] fill-[color-mix(in_srgb,var(--team)_60%,#fff)]" />}
              </button>
            ) : (
              <i className={`${SLOT} border-white/10 bg-black/25`} aria-hidden="true" />
            )}
          </td>
        );
      })}
    </Line>
  );
});

function Talents({ model, art, lines, names, open }) {
  const { players, teams } = model;
  const locale = usePlayer((s) => s.locale);
  const told = usePlayer((s) => s.talents);
  const spoilers = usePlayer((s) => s.spoilers);
  const picked = JSON.parse(useShown(model, (loop) => JSON.stringify(players.map((p) => picksAt(p, loop)))));
  const levels = JSON.parse(useShown(model, (loop) => JSON.stringify(teams.map((team) => levelAt(team, loop)))));
  const [asked, ask] = useState(null); // {index, tier, slot, by}: the talent pointed at
  useEffect(() => { if (open) viewer.loadTalents(); }, [open, locale]);
  // A finger doesn't rest on a talent like a mouse: what it opened stays until it taps elsewhere.
  useEffect(() => {
    if (!asked || asked.by === 'mouse') return undefined;
    const close = (e) => ask((was) => (was?.slot.current.contains(e.target) ? was : null));
    addEventListener('pointerdown', close, true);
    return () => removeEventListener('pointerdown', close, true);
  }, [asked]);

  // With spoilers hidden, the time may have gone back to before it was picked.
  const talent = open && told && asked && (spoilers || asked.tier < picked[asked.index]) ? players[asked.index].talents[asked.tier].name : null;
  return (
    <div className={`talents ${PAGE} min-h-0 overflow-auto ${open ? '' : 'invisible'}`}>
      <table className={TABLE}>
        <thead className={HEAD}>
          <tr>
            <td className={`${CORNER} pr-3 text-right text-[14px]/[1.2] upright:pr-1.5 upright:text-[12px] sideways:text-[12px]`}>{t('level')}</td>
            {TALENTS.map((level) => (
              <th key={level} scope="col" className={`p-0 text-[clamp(16px,calc(var(--line)*0.46),22px)] font-bold tabular-nums ${HEROICS.includes(level) ? 'text-gold' : 'text-[#a08ff0]'}`}>{level}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {seated(model).map((player) => (
            <Picks
              key={player.index}
              player={player}
              initials={names[player.index]}
              picture={art?.players[player.index].face}
              pictures={art?.players[player.index].talents}
              picked={picked[player.index]}
              dead={lines[player.index].dead}
              ask={ask}
              asked={asked?.index === player.index && talent ? asked.tier : null}
            />
          ))}
        </tbody>
      </table>
      {talent && (
        <Card id="card-talent" portrait={asked.slot} beside={besideSlot} late={asked.by === 'touch'}>
          <Told player={players[asked.index]} talent={talent} level={Math.max(levels[players[asked.index].team], TALENTS[asked.tier])} />
        </Card>
      )}
    </div>
  );
}

function Side({ model, team }) {
  const level = useShown(model, (loop) => levelAt(model.teams[team], loop));
  const kills = useShown(model, (loop) => killsAt(model, team, loop));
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
  const clock = useShown(model, (loop) => clockText(loop - model.gates));
  return (
    <div className="foot grid grid-cols-[1fr_auto_1fr] items-center gap-[clamp(8px,2vw,36px)] pt-2 pb-5 low:pt-1 low:pb-4.5 upright:gap-2 upright:px-1.5 sideways:hidden">
      <Side model={model} team={BLUE} />
      <p className="text-center text-[clamp(13px,1.2vw,20px)]/[1.2] text-text">
        <span className="upright:block">{t('gameTime')}</span> <time className="font-bold text-white tabular-nums">{clock}</time>
      </p>
      <Side model={model} team={RED} />
    </div>
  );
}

const SHEETS = ['stats', 'talents'];
const BUTTON = 'long-hexagon relative grid h-8 min-w-[118px] place-items-center px-6 text-[15px] font-bold whitespace-nowrap before:long-hexagon before:absolute before:inset-[2px] before:-z-1 focus-visible:text-white focus-visible:underline focus-visible:outline-none isolate upright:h-[30px] upright:min-w-0 upright:px-[18px] upright:text-[14px] sideways:h-[26px] sideways:min-w-0 sideways:px-5 sideways:text-[13px]';
const OFF = 'bg-[#7d68dc] text-[#cfc4ff] before:bg-[#2b2060] hover:text-white hover:before:bg-[#3a2c80]';

/** Ticked, either page shows how the match ended. */
function Overview() {
  const final = useFinal();
  return (
    <button
      type="button"
      role="checkbox"
      className={`final absolute top-0 left-3 z-3 flex h-7 items-center gap-2 text-[14px] upright:left-2 sideways:left-2 sideways:h-5 sideways:text-[13px] ${final ? 'text-gold' : 'text-[#cfc4ff] hover:text-white'}`}
      aria-checked={final}
      title={t('about.overview')}
      onClick={() => viewer.set({ final: !final })}
    >
      <svg viewBox="0 0 16 16" className="size-4 flex-none" aria-hidden="true">
        <rect x="1" y="1" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" className={final ? 'fill-gold' : 'fill-black/30'} />
        {final && <path d="M4 8.4 7 11.2 12.2 5" fill="none" strokeWidth="2.2" className="stroke-ink" />}
      </svg>
      {t('overview')}
    </button>
  );
}

/** The pages of the scoreboard, across its lower edge. */
function Tabs({ sheets, sheet }) {
  return (
    <div className="tabs absolute bottom-0 left-1/2 z-3 flex -translate-x-1/2 translate-y-1/2 gap-1 upright:gap-0.5">
      {sheets.map((name) => (
        <button
          key={name}
          type="button"
          className={`${BUTTON} ${sheet === name ? 'bg-[#c3b4ff] text-white before:bg-linear-to-b before:from-[#7a5cff] before:to-[#43309c]' : OFF}`}
          aria-pressed={sheet === name}
          onClick={() => viewer.set({ sheet: name })}
        >
          {t(name)}
        </button>
      ))}
    </div>
  );
}

export default function Scoreboard({ model, art }) {
  // In some replays nobody ever picks a talent.
  const sheets = model.players.some((p) => p.talents.length) ? SHEETS : SHEETS.slice(0, 1);
  const asked = usePlayer((s) => s.sheet);
  const sheet = sheets.includes(asked) ? asked : sheets[0];
  const final = useFinal();
  const spoilers = usePlayer((s) => s.spoilers);
  const page = { model, art, lines: useLines(model), names: monograms(model.players.map(heroName)) };
  return (
    <section
      id="scoreboard"
      className={`pointer-events-auto absolute top-(--under,118px) bottom-[calc(var(--over)+16px)] left-1/2 my-auto flex h-max max-h-[calc(100%-var(--under,118px)-var(--over)-16px)] w-max max-w-[calc(100%-16px)] -translate-x-1/2 flex-col border ${final ? 'border-gold' : 'border-[#7d68dc]'} bg-linear-to-b from-[rgb(44_32_102/0.96)] to-[rgb(18_13_42/0.96)] px-3 pt-7 font-head font-semibold shadow-[0_0_26px_rgb(122_92_255/0.35)] [--head:46px] [--line:clamp(28px,calc((100vh-470px)/10),52px)] [--name:clamp(170px,19vw,330px)] [--slim:clamp(36px,3.2vw,58px)] [--wide:clamp(64px,6.6vw,112px)] low:[--head:38px] low:[--line:clamp(24px,calc((100vh-425px)/10),40px)] upright:px-1 upright:[--head:38px] upright:[--line:clamp(26px,calc((100vh-525px)/10),44px)] upright:[--name:132px] upright:[--wide:72px] sideways:top-1 sideways:bottom-[calc(var(--over)+13px)] sideways:max-h-[calc(100%-var(--over)-17px)] sideways:px-1.5 sideways:pt-5 sideways:pb-3 sideways:[--head:24px] sideways:[--line:22px]`}
      aria-label={t('scoreboard')}
    >
      <div className="grid min-h-0 flex-1">
        <Players {...page} open={sheet === 'stats'} />
        <Talents {...page} open={sheet === 'talents'} />
      </div>
      <Foot model={model} />
      {spoilers && <Overview />}
      <Tabs sheets={sheets} sheet={sheet} />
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
