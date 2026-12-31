// What just happened and what is going on: each side's banners, which run from its own edge
// toward the objective in the middle. And the victory at the end.
import { memo, useMemo, useRef } from 'react';
import { useFrame, useMoment, usePlayer } from '../hooks.js';
import { BLUE, LOOPS_PER_SECOND, RED, SIDES } from '../model/constants.js';
import { clockText } from '../model/moment.js';
import { player as viewer } from '../player.js';
import { t } from '../text.js';
import { SLOTS, bannerKind, bannersAt, objectivesAt, planBanners } from '../view/alerts.js';
import { headline, sideName } from '../view/names.js';
import { Emblem } from './icons.jsx';

const Crest = ({ name, className, icon }) => (
  <span className={`crest grid flex-none place-items-center hexagon ${className}`}>
    <Emblem name={name} className={icon} />
  </span>
);

const PALE = 'text-[color-mix(in_srgb,var(--team)_78%,#fff)]';

const Tally = ({ score: [blue, red], unit = '' }) => (
  <span className="tally whitespace-nowrap tabular-nums">
    <b className={`blue ${PALE}`}>{blue}{unit}</b>
    <i className="mx-[3px] not-italic text-quiet">:</i>
    <b className={`red ${PALE}`}>{red}{unit}</b>
  </span>
);

/** The line under a headline: words by key, a team by name, a score, or a plain value. */
function Details({ parts, className }) {
  if (!parts.length) return null;
  return (
    <span className={`sub dotted overflow-hidden font-head font-semibold text-ellipsis whitespace-nowrap text-[#ece8ff] ${className}`}>
      {parts.map((part, i) => {
        if (typeof part === 'string') return <span key={i}>{t(part)}</span>;
        if (part.score) return <Tally key={i} {...part} />;
        if (part.value) return <span key={i}>{part.value}</span>;
        return <span key={i} className={`${SIDES[part.team]} ${PALE}`}>{t(`team.${part.team}`)}</span>;
      })}
    </span>
  );
}

// How the two sides mirror each other, and the two sizes a banner comes in.
const NEWS = {
  blue: {
    list: 'justify-items-end upright:justify-items-start sideways:justify-items-start',
    banner: 'translate-x-[calc((var(--in,1)-1)*40px)]',
    words: 'point-right -ml-[26px] bg-linear-to-r pr-[22px] pl-9 upright:-ml-[17px] upright:pr-3.5 upright:pl-[22px] sideways:-ml-[15px] sideways:pr-3.5 sideways:pl-5',
  },
  red: {
    list: 'upright:justify-items-end sideways:justify-items-end',
    banner: 'flex-row-reverse translate-x-[calc((1-var(--in,1))*40px)]',
    words: 'point-left -mr-[26px] bg-linear-to-l pr-9 pl-[22px] text-right upright:-mr-[17px] upright:pr-[22px] upright:pl-3.5 sideways:-mr-[15px] sideways:pr-5 sideways:pl-3.5',
  },
};
const SIZE = {
  full: {
    banner: 'min-h-[58px] upright:min-h-[50px]',
    crest: 'h-[58px] w-[52px] upright:h-[38px] upright:w-[34px]',
    icon: 'size-8 upright:size-[21px]',
    words: 'min-h-[50px]',
    title: 'text-[19px] upright:text-[15px]',
    sub: 'text-[14px]/[1.2] upright:text-[12px]',
  },
  minor: {
    banner: 'min-h-11',
    crest: 'h-[42px] w-[38px]',
    icon: 'size-[22px]',
    words: 'min-h-9',
    title: 'text-[16px] upright:text-[14px]',
    sub: 'text-[13px]/[1.1]',
  },
};

const Banner = memo(function Banner({ event, players, ref }) {
  const side = NEWS[SIDES[event.team]];
  const size = SIZE[bannerKind(event)];
  return (
    <div ref={ref} className={`banner ${side.banner} ${size.banner} col-start-1 flex w-max max-w-[min(440px,100%)] min-w-[min(312px,100%)] items-center self-start upright:w-[min(312px,100%)] upright:min-w-0 drop-shadow-[0_2px_5px_rgb(6_4_18/0.7)] sideways:min-h-10 sideways:w-[min(210px,100%)] sideways:min-w-0`}>
      <Crest
        name={event.emblem}
        className={`${size.crest} relative z-1 bg-linear-to-b from-team to-team-deep sideways:h-[34px] sideways:w-[30px]`}
        icon={`${size.icon} fill-white sideways:size-[19px]`}
      />
      <div className={`${side.words} ${size.words} flex min-w-0 flex-1 flex-col justify-center py-1 from-team-deep to-[rgb(18_13_40/0.94)] sideways:min-h-[34px]`}>
        <strong className={`${size.title} font-head leading-[1.02] font-bold text-balance wrap-anywhere uppercase sideways:text-[14px]`}>{headline(event, players)}</strong>
        <Details parts={event.sub} className={`${size.sub} sideways:text-[11px]/[1.1]`} />
      </div>
    </div>
  );
});

function News({ team, model, plans }) {
  const nodes = useRef(new Map());
  const upNow = () => {
    const { rate } = viewer.state;
    if (!plans.has(rate)) plans.set(rate, planBanners(model.events, rate));
    return bannersAt(plans.get(rate), viewer.time, rate).filter((b) => b.e.team === team);
  };
  const key = useMoment(() => upNow().map((b) => model.events.indexOf(b.e)).join());
  useFrame(() => {
    for (const { e, slot, enter, leave } of upNow()) {
      const style = nodes.current.get(e)?.style;
      if (!style) continue; // it comes with this frame, and is placed as it does
      style.gridRow = slot + 1;
      style.opacity = Math.min(enter, leave);
      style.setProperty('--in', viewer.calm.matches ? 1 : enter);
    }
  });
  return (
    <div id={`news-${SIDES[team]}`} className={`${SIDES[team]} ${NEWS[SIDES[team]].list} grid auto-rows-[minmax(62px,auto)] gap-y-1 upright:auto-rows-[minmax(54px,auto)] sideways:auto-rows-[minmax(42px,auto)]`}>
      {key && key.split(',').map((index) => {
        const event = model.events[index];
        const keep = (node) => {
          nodes.current.set(event, node);
          return () => nodes.current.delete(event);
        };
        return <Banner key={index} event={event} players={model.players} ref={keep} />;
      })}
    </div>
  );
}

const PIP = 'size-[11px] rotate-45 scale-85';
const HOLLOW = 'shadow-[inset_0_0_0_1.5px_var(--color-quiet)]';
const PIPS = {
  blue: 'blue bg-team',
  red: 'red bg-team',
  neutral: HOLLOW,
  there: 'bg-gold',
  gone: `${HOLLOW} opacity-45`,
};

/** One objective, in one line that lasts as long as it does. */
function Pill({ model, span }) {
  const pill = useRef(null);
  const now = () => objectivesAt(model.spans, viewer.time, viewer.state.rate).find((o) => o.span === span);
  useFrame(() => pill.current.style.setProperty('--fresh', viewer.calm.matches ? 0 : (now()?.fresh ?? 0).toFixed(3)));
  const team = useMoment(() => sideName(now()?.team ?? null));
  const wait = useMoment(() => now()?.wait ?? null);
  const pips = useMoment(() => {
    const { marks, left } = now() ?? {};
    return (marks?.map(sideName) ?? left?.map((there) => (there ? 'there' : 'gone')) ?? []).join(' ');
  });
  const score = useMoment(() => now()?.score?.join(':') ?? '');
  return (
    <div ref={pill} className={`pill ${team} relative flex min-h-[34px] max-w-full items-center gap-2 border-b-2 border-team bg-panel py-[3px] pr-4 pl-1.5 font-head text-[15px]/[1.1] font-semibold shadow-[0_0_calc(var(--fresh,0)*26px)_calc(var(--fresh,0)*3px)_var(--team)] sideways:min-h-[30px] sideways:gap-1.5 sideways:py-[2px] sideways:pr-2.5 sideways:pl-1 sideways:text-[13px] sideways:leading-none`}>
      <Crest name={span.emblem} className="h-7 w-[25px] bg-team sideways:h-6 sideways:w-[21px]" icon="size-[17px] fill-ink" />
      <span className="words min-w-0 wrap-anywhere uppercase">
        {t(span.key)}
        {wait !== null && <> <time className="font-bold whitespace-nowrap text-gold tabular-nums">{clockText(wait * LOOPS_PER_SECOND)}</time></>}
      </span>
      {pips && (
        <span className="pips flex flex-none gap-1">
          {pips.split(' ').map((kind, i) => <i key={i} className={`${kind} ${PIP} ${PIPS[kind]}`} />)}
        </span>
      )}
      {score && <Tally score={score.split(':')} unit={span.unit} />}
    </div>
  );
}

function Objectives({ model }) {
  const key = useMoment((time, { rate }) =>
    objectivesAt(model.spans, time, rate).slice(0, SLOTS).map((o) => model.spans.indexOf(o.span)).join());
  return (
    <div id="objective" className="grid justify-items-center gap-1 upright:col-span-full upright:row-start-1 upright:min-h-[34px] sideways:absolute sideways:bottom-[calc(100%+10px)] sideways:left-[calc(50%+40px)] sideways:h-[33px] sideways:max-w-[calc(50%-44px)] sideways:items-center">
      {key && key.split(',').map((index) => <Pill key={index} model={model} span={model.spans[index]} />)}
    </div>
  );
}

/** Who won, across the whole screen until the scoreboard takes over. */
export function Victory({ model, covered }) {
  const last = useMemo(() => model.events.find((e) => e.type === 'core') ?? null, [model]);
  const won = useMoment((time) => !!last && time >= last.loop);
  const ended = usePlayer((s) => s.ended);
  if (!won || ended) return null;
  return (
    <div id="won" className={`victory ${SIDES[last.team]} absolute inset-0 grid place-items-center overflow-hidden ${covered ? 'invisible' : ''}`}>
      <i className="absolute inset-0 animate-dawn bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--team)_38%,transparent),transparent_70%)]" />
      <div className="relative grid w-full justify-items-center py-6 sideways:py-3">
        <i className="absolute inset-0 animate-unroll bg-[linear-gradient(90deg,transparent,var(--team-deep)_26%,var(--team-deep)_74%,transparent)] opacity-90" />
        <i className="absolute inset-x-0 top-0 h-[3px] animate-unroll bg-[linear-gradient(90deg,transparent,var(--team)_30%,#fff_50%,var(--team)_70%,transparent)]" />
        <i className="absolute inset-x-0 bottom-0 h-[3px] animate-unroll bg-[linear-gradient(90deg,transparent,var(--team)_30%,#fff_50%,var(--team)_70%,transparent)]" />
        <div className="relative -mt-[78px] grid place-items-center sideways:-mt-[46px]">
          <i className="rays absolute size-[420px] animate-rays rounded-full sideways:size-[240px]" />
          <i className="absolute size-[130px] animate-burst hexagon-rim bg-white opacity-0" />
          <Crest name={last.emblem} className="relative h-[124px] w-[110px] animate-land bg-linear-to-b from-team to-team-deep sideways:h-[72px] sideways:w-16" icon="size-[74px] fill-white sideways:size-[42px]" />
        </div>
        <strong className="relative mt-3 animate-spread px-6 text-center font-head text-[clamp(38px,6.4vw,104px)] leading-none font-bold text-balance text-white uppercase [text-shadow:0_0_34px_var(--team),0_3px_10px_#000] sideways:mt-1 sideways:text-[34px]">
          {headline(last, model.players)}
        </strong>
        <Details parts={last.sub} className="relative mt-2 animate-late text-[clamp(17px,1.7vw,26px)]/[1.2] sideways:mt-0.5 sideways:text-[14px]" />
      </div>
    </div>
  );
}

export default function Alerts({ model, covered }) {
  const plans = useMemo(() => new Map(), [model]);
  return (
    <div id="alerts" className={`absolute inset-x-2 top-(--under,118px) grid grid-cols-[minmax(0,1fr)_clamp(268px,26vw,360px)_minmax(0,1fr)] items-start gap-x-2.5 upright:inset-x-1 upright:grid-cols-2 upright:gap-1.5 sideways:inset-x-(--wing) sideways:grid-cols-2 sideways:gap-1.5 ${covered ? 'invisible' : ''}`}>
      <News team={BLUE} model={model} plans={plans} />
      <Objectives model={model} />
      <News team={RED} model={model} plans={plans} />
    </div>
  );
}
