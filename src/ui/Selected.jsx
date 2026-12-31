// The panel on whatever was clicked. For a hero it has two pages: how they stand, with what they
// can use, their quests and their talents; and the log of everything they did.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame, useMoment, usePlayer } from '../hooks.js';
import { LOOPS_PER_SECOND } from '../model/constants.js';
import { wholeKit } from '../model/kit.js';
import { clockText, countdown, deathAt, latest, levelAt, picksAt, scoreAt, TALENTS } from '../model/moment.js';
import { RECHARGE } from '../model/wells.js';
import { player as viewer } from '../player.js';
import { abilityKey, abilityName, heroicName, heroName, kitOf, questOf, t, talentName, traitsOf } from '../text.js';
import { inFull, sideName } from '../view/names.js';
import { readiness } from '../view/portrait.js';
import { Pinned } from './About.jsx';
import { Icon } from './icons.jsx';
import IconButton from './IconButton.jsx';
import { hues, painted } from './likeness.js';
import Log from './Log.jsx';
import { Slot, TalentSlot } from './Slot.jsx';
import { useTip } from './Tip.jsx';
import { Lines, PALE, TITLE } from './Told.jsx';

const FRAME = 'pointer-events-auto absolute top-(--under) left-3 flex w-[340px] max-h-[calc(100%-var(--under)-var(--over)-14px)] flex-col border border-edge bg-[rgb(20_14_48/0.95)] shadow-[0_6px_24px_rgb(0_0_0/0.5)] '
  + 'upright:inset-x-1.5 upright:top-auto upright:bottom-(--over) upright:w-auto upright:max-h-[38%] sideways:left-[calc(var(--wing)+4px)] sideways:w-[290px] sideways:max-h-[calc(100%-var(--under)-var(--over))]';
const HEAD = 'font-head text-[13px] font-semibold tracking-wide text-quiet uppercase';
const SQUARE = 'size-[42px]';
const TOOL = 'grid size-7 flex-none cursor-pointer place-items-center text-quiet hover:text-white';
const seconds = (loops) => Math.ceil(loops / LOOPS_PER_SECOND);

const Close = ({ onClick }) => <IconButton label="close" className={TOOL} onClick={onClick}><Icon name="close" className="size-3.5 fill-current" /></IconButton>;

/** Something to use: dark while it comes back, with the seconds that takes on it. */
function Ability({ player, use, ability, picture, hotkey }) {
  const shade = useRef(null);
  usePlayer((s) => s.locale);
  const state = useMoment((loop) => {
    const at = readiness(use, loop);
    if (!at) return '';
    return at.ready ? 'ready' : at.known ? `${at.wait ?? 'spent'}` : 'unknown';
  });
  useFrame((loop) => shade.current?.style.setProperty('--back', readiness(use, loop)?.back ?? 1));
  if (!state) return null;
  const name = ability ? abilityName(ability) : heroicName(player.heroic);
  const wait = Number(state) || null;
  const cooling = wait || state === 'spent';
  return (
    <Slot
      player={player}
      what={ability && { ability }}
      picture={picture}
      className={`${SQUARE} ${state === 'ready' ? 'shadow-[0_0_8px_#b46bff]!' : ''}`}
      aria-label={wait ? `${name}, ${wait}` : state === 'ready' ? `${name}, ${t('ready')}` : name}
      data-state={state}
    >
      {cooling && <i ref={shade} className="absolute inset-0 rounded-[3px] bg-[conic-gradient(rgb(10_6_30/0.45)_calc(var(--back,0)*1turn),rgb(10_6_30/0.85)_0)]" />}
      {wait && <em className="absolute inset-0 grid place-items-center font-head text-[19px] font-bold text-white not-italic tabular-nums text-shadow-[0_0_3px_#000,0_1px_2px_#000]">{wait}</em>}
      {hotkey && <kbd className="absolute right-0 bottom-0 bg-black/75 px-[3px] font-head text-[11px]/[13px] font-bold text-white">{hotkey}</kbd>}
    </Slot>
  );
}

/** What a player can use besides the heroic, of what still has a name in the game. */
const usable = (player) => wholeKit(player, kitOf(player.heroId), abilityKey).filter(({ id }) => abilityName(id));

/** What shares a key, as the parts of a combo or the forms of a hero do, takes turns: the last one used shows. */
function Key({ player, uses, pictures }) {
  const now = useMoment((loop) => {
    const last = uses.map((use) => (use.loop > loop ? -2 : latest(use.uses, loop)?.loop ?? -1));
    return last.indexOf(Math.max(...last));
  });
  const use = uses[now];
  return <Ability key={use.id} player={player} use={use} ability={use.id} picture={pictures?.abilities[use.id] ?? pictures?.talents[use.from]} hotkey={use.hotkey} />;
}

function Fountain({ drinks }) {
  const wait = useMoment((loop) => {
    const last = drinks.findLast((d) => d.loop <= loop);
    return last && last.loop + RECHARGE > loop ? seconds(last.loop + RECHARGE - loop) : 0;
  });
  return (
    <p className="flex items-center gap-2">
      <Icon name="well" className={`size-4 ${wait ? 'fill-quiet' : 'fill-[#7fe3ff]'}`} />
      <span>{t('well')}</span>
      <b className={`ml-auto font-head tabular-nums ${wait ? 'text-gold' : 'text-[#9fe0b4]'}`}>{wait ? clockText(wait * LOOPS_PER_SECOND) : t('ready')}</b>
    </p>
  );
}

function Quest({ player, what, use, level, model }) {
  const had = useMoment((loop) => (use.loop <= loop ? 1 : 0));
  const done = player.quests.find((q) => q.name === what.talent);
  const over = useMoment((loop) => (done && done.loop <= loop ? 1 : 0));
  const lines = questOf(what, level);
  if (!had || !lines.length) return null;
  return (
    <li className="mt-1.5 border-l-2 border-gold/60 pl-2 text-[13px]/[1.3] text-quiet">
      <b className="font-head text-[15px]/[1.2] font-bold text-text">{what.talent ? talentName(what.talent) : abilityName(what.ability)}</b>
      {!!over && <span className="ml-2 font-bold text-gold">{t('quest.done')} {clockText(done.loop - model.gates)}</span>}
      <Lines lines={lines} />
    </li>
  );
}

function Quests({ model, player, kit }) {
  usePlayer((s) => s.tips);
  usePlayer((s) => s.talents);
  const level = useMoment((loop) => levelAt(model.teams[player.team], loop));
  useMoment((loop) => [...kit, ...player.talents].filter((use) => use.loop <= loop).length);
  const own = traitsOf(player.heroId);
  const all = [
    ...own.map((id) => ({ use: { loop: 0 }, what: { ability: id } })),
    // What a talent gives is told with that talent, below.
    ...kit.filter(({ id, loop }) => !loop && !own.includes(id)).map((use) => ({ use, what: { ability: use.id } })),
    ...player.talents.map((use) => ({ use, what: { talent: use.name } })),
  ];
  if (!all.some(({ use, what }) => use.loop <= viewer.time && questOf(what, level).length)) return null;
  return (
    <section>
      <h3 className={HEAD}>{t('quests')}</h3>
      <ul>{all.map(({ use, what }) => <Quest key={what.ability ?? what.talent} model={model} player={player} use={use} what={what} level={level} />)}</ul>
    </section>
  );
}

function Talents({ player, pictures }) {
  const picked = useMoment((loop) => picksAt(player, loop));
  return (
    <section>
      <h3 className={HEAD}>{t('talents')}</h3>
      <ul className="mt-1 grid grid-cols-7 justify-between gap-1.5">
        {TALENTS.map((level, tier) => (
          <li key={level} className="text-center">
            <TalentSlot player={player} tier={tier} had={tier < picked} pictures={pictures} className="aspect-square w-full" />
            <span className={`font-head text-[13px]/[1.3] font-semibold tabular-nums ${tier < picked ? 'text-text' : 'text-quiet/60'}`}>{level}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Of computer players the replay only notes the heroic: the rest is there, but not how it stands. */
function Abilities({ player, kit, pictures }) {
  return (
    <section>
      <h3 className={HEAD}>{t('abilities')}</h3>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {[...Map.groupBy(kit, ({ hotkey }) => hotkey)].map(([key, uses]) => <Key key={key} player={player} uses={uses} pictures={pictures} />)}
        {player.heroic && <Ability player={player} use={player.heroic} picture={pictures?.heroic} hotkey="R" />}
      </div>
      <p className="mt-1.5 text-[12px]/[1.25] text-quiet">{t('estimated')}</p>
    </section>
  );
}

function Overview({ model, player, pictures }) {
  const kit = usable(player);
  return (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-3 py-2.5 text-[14px]/[1.3] [scrollbar-width:thin]">
      <Abilities player={player} kit={kit} pictures={pictures} />
      {player.drinks && <Fountain drinks={player.drinks} />}
      <Talents player={player} pictures={pictures?.talents} />
      <Quests model={model} player={player} kit={kit} />
    </div>
  );
}

/** One of the counts below: a picture says what it is of, and a tip its name. */
function Count({ of, children }) {
  const name = t(`score.${of}`);
  const [on, tip] = useTip({ title: name });
  return (
    <span className="inline-flex items-center gap-1" {...on}>
      <Icon name={of} className="size-3.5 fill-quiet" />
      <span className="sr-only">{name}</span>
      <b className="font-head font-bold tabular-nums">{children}</b>
      {tip}
    </span>
  );
}

/** Kills, assists and deaths so far. */
function Tally({ model, player }) {
  const counts = useMoment((loop) => {
    const { kills, takedowns, deaths } = scoreAt(model, loop)[player.index];
    return [kills, takedowns - kills, deaths].join();
  }).split(',');
  return ['kills', 'assists', 'deaths'].map((key, i) => <Count key={key} of={key}>{counts[i]}</Count>);
}

/** Who plays them, with all of the name in a tip where it was cut short. */
function PlayerName({ children }) {
  const [on, tip] = useTip({ title: children });
  const enter = (e) => { if (e.currentTarget.scrollWidth > e.currentTarget.clientWidth) on.onPointerEnter(e); };
  return <span className={`truncate ${PALE}`} translate="no" {...on} onPointerEnter={enter}>{children}{tip}</span>;
}

/** The heroes of a player with several, to go from one to the next. */
function Bodies({ bodies, picked }) {
  return (
    <div className="flex border-t border-edge">
      {bodies.map((body) => (
        <button key={body.label} type="button" aria-pressed={body === picked} className="flex-1 cursor-pointer py-1 text-[14px] font-semibold text-quiet hover:text-white aria-pressed:bg-white/10 aria-pressed:text-white" onClick={() => viewer.goTo(body)}>
          {t(body.label)}
        </button>
      ))}
    </div>
  );
}

const PAGES = [['overview', Overview], ['log', Log]];

function Hero({ model, player, body, pictures }) {
  const page = usePlayer((s) => s.page);
  const locale = usePlayer((s) => s.locale);
  const level = useMoment((loop) => levelAt(model.teams[player.team], loop));
  // The seconds until they return, 'dead' where nobody can say, 'lost' once the match is over.
  const down = useMoment((loop) => {
    const death = deathAt(body.deaths, loop);
    if (!death) return null;
    const left = countdown(death, loop);
    return left ? seconds(left) : loop < model.over ? 'dead' : 'lost';
  });
  useEffect(() => { viewer.loadTalents(); }, [locale]);
  const node = useRef(null);
  useCover(node);
  const several = player.bodies.length > 1;
  const Page = PAGES.find(([name]) => name === page)[1];
  return (
    <section ref={node} id="selected" aria-label={inFull(player)} className={`${sideName(player.team)} ${FRAME}`}>
      <header className="flex items-center gap-2.5 border-l-3 border-team py-2 pr-1.5 pl-2.5">
        <button type="button" className="flex-none cursor-pointer" aria-label={inFull(player)} onClick={(e) => viewer.clickHero(player, e.nativeEvent)}>
          <span className="hexagon grid size-[46px] place-items-center bg-team">
            <i className={`hexagon likeness size-[42px] ${down ? 'brightness-50 grayscale' : ''}`} style={{ ...hues(player), ...painted(several ? pictures?.bodies?.[player.bodies.indexOf(body)] ?? pictures?.face : pictures?.face) }} />
          </span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <b className={`${TITLE} truncate`}>{heroName(player)}</b>
            <span className="flex-none text-[13px] text-quiet">{t('level')} {level}</span>
          </div>
          <div className="flex items-center gap-2.5 text-[14px]">
            {!player.ai && player.name && <PlayerName>{player.name}</PlayerName>}
            {down ? <span className="truncate font-semibold text-gold">{down > 0 ? t('respawns', { A: clockText(down * LOOPS_PER_SECOND) }) : t(down)}</span> : <span className="flex flex-none gap-2.5 sideways:hidden"><Tally model={model} player={player} /></span>}
          </div>
        </div>
        <Close onClick={() => viewer.showPane(false)} />
      </header>
      {several && <Bodies bodies={player.bodies} picked={body} />}
      <div role="tablist" className="grid grid-cols-2 border-y border-edge">
        {PAGES.map(([name]) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={name === page}
            className="cursor-pointer border-b-2 border-transparent py-1 font-head text-[15px] font-bold text-quiet hover:text-white aria-selected:border-gold aria-selected:bg-white/[0.07] aria-selected:text-white"
            onClick={() => viewer.openPage(name)}
          >
            {t(name)}
          </button>
        ))}
      </div>
      <div role="tabpanel" className={`flex min-h-0 flex-col ${page === 'log' ? 'h-[520px]' : ''}`}>
        <Page key={player.index} model={model} player={player} pictures={pictures} />
      </div>
    </section>
  );
}

/** Lets the view keep whoever the panel is about clear of it. */
function useCover(node) {
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => viewer.cover(node.current.getBoundingClientRect()));
    watch.observe(node.current);
    return () => { watch.disconnect(); viewer.cover(null); };
  }, [node]);
}

export default function Selected({ model, art }) {
  const paneUp = usePlayer((s) => s.paneUp);
  const picked = usePlayer((s) => s.picked);
  const thing = usePlayer((s) => (s.about?.pinned ? s.about.thing : null));
  if (thing) {
    return (
      <section id="selected" className={`${FRAME} flex-row! items-start overflow-y-auto py-2 pr-1.5 pl-3 text-[14px]/[1.35]`}>
        <div className="min-w-0 flex-1"><Pinned model={model} thing={thing} /></div>
        <Close onClick={() => viewer.ask(null)} />
      </section>
    );
  }
  const player = paneUp && picked && model.players.find((p) => p.bodies.includes(picked));
  return player ? <Hero model={model} player={player} body={picked} pictures={art?.players[player.index]} /> : null;
}
