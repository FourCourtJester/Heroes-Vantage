// One hero in the top bar: who it is, how they fare, and the heroic they took.
import { memo, useRef, useState } from 'react';
import { useFrame, useMoment, usePlayer } from '../hooks.js';
import { LOOPS_PER_SECOND } from '../model/constants.js';
import { clockText } from '../model/moment.js';
import { player as viewer } from '../player.js';
import { t } from '../text.js';
import { caption, heroicState, inFull } from '../view/names.js';
import { portraitAt } from '../view/portrait.js';
import { Emblem, Icon } from './icons.jsx';
import IconButton from './IconButton.jsx';
import { hues, painted } from './likeness.js';
import { HeroicCard, PlayerCard } from './PortraitCard.jsx';

// From the back. styles.css draws each of them from the variables set below.
const LAYERS = ['halo', 'rim', 'charge', 'face', 'tint', 'rise', 'wave'];

/** What a portrait shows at one moment, as the variables of its layers. */
function layers(now, calm) {
  const rising = now.level !== null;
  return {
    '--back': now.back,
    '--near': now.near,
    '--tint': now.tint,
    '--lit': now.lit,
    '--wave': now.wave ?? 0,
    '--wave-lit': now.wave === null ? 0 : 1 - now.wave,
    '--wave-tint': now.waveTint,
    '--charge': now.heroic,
    '--turn': now.turn,
    '--swell': now.swell,
    // Without movement, the gold covers the portrait at once and fades.
    '--rise': !rising ? 0 : calm ? 0.6 : now.level,
    '--rise-lit': !rising ? 0 : calm ? 0.6 * (1 - now.level) : Math.min(1, (1 - now.level) * 3),
    '--ult': now.ult?.back ?? 0,
  };
}

/** The badge of a heroic: its icon, or a star without one, and the seconds until it is back. */
function Heroic({ picture, state, wait, ...rest }) {
  return (
    <span className={`ult ${state} absolute right-[-13%] bottom-[-5%] w-1/2 aspect-square rounded-full`} hidden={!state} {...rest}>
      <i className="absolute inset-[2px] grid place-items-center rounded-full" style={painted(picture)}>
        {!picture && <Emblem name="heroic" className="w-[72%] fill-white" />}
      </i>
      <em className="absolute inset-0 grid place-items-center font-head font-bold not-italic text-[clamp(11px,0.85vw,16px)] leading-none tabular-nums text-white text-shadow-[0_0_3px_#000,0_1px_2px_#000]">{wait}</em>
    </span>
  );
}

/** Those of a player's heroes who are down while the others fight on, and when they return. */
function Fallen({ down, bodies, pictures }) {
  return (
    <span className="absolute bottom-[-5%] left-[-13%] flex w-1/2 flex-col-reverse gap-[2px]" hidden={!down.length}>
      {down.map(({ body, wait }) => (
        <span key={body} className="fallen relative aspect-square rounded-full">
          <i className="absolute inset-[2px] rounded-full" style={painted(pictures?.[body])} />
          <em className={`absolute inset-0 grid place-items-center font-head font-bold not-italic leading-none tabular-nums text-shadow-[0_0_3px_#000,0_0_3px_#000,0_1px_2px_#000] ${wait === null ? 'text-[10px] text-white' : 'text-[clamp(12px,0.85vw,16px)] text-gold'}`}>
            {wait ?? t(bodies[body].label).slice(0, 3)}
          </em>
        </span>
      ))}
    </span>
  );
}

export default memo(function Portrait({ player, seat, hero, initials, pictures }) {
  const hex = useRef(null);
  const place = useRef(null);
  const [asked, setAsked] = useState(null); // {card, by}: which card is open, and what opened it
  const set = useRef({});
  const picked = usePlayer((s) => player.bodies.includes(s.picked));
  const followed = usePlayer((s) => s.following && player.bodies.includes(s.picked));
  const open = usePlayer((s) => s.paneUp && !s.about?.pinned && player.bodies.includes(s.picked));
  const now = () => portraitAt(hero, viewer.time, viewer.state.rate, viewer.calm.matches);

  useFrame(() => {
    const at = layers(now(), viewer.calm.matches);
    for (const name in at) {
      const value = typeof at[name] === 'number' ? at[name].toFixed(3) : at[name];
      if (set.current[name] === value) continue;
      set.current[name] = value;
      hex.current.style.setProperty(name, value);
    }
  });

  const dead = useMoment(() => now().dead);
  const wait = useMoment(() => now().wait);
  const fallen = JSON.parse(useMoment(() => JSON.stringify(now().down)));
  // '' before there is a heroic to show, 'plain' when nothing is known of its cooldown.
  const heroic = useMoment(() => {
    const { ult } = now();
    return !ult ? '' : ult.ready ? 'ready' : ult.known ? 'spent' : 'plain';
  });
  const cooldown = useMoment(() => now().ult?.wait ?? null);

  const name = caption(player, !!pictures?.face);
  const theirs = name === player.name;
  const state = dead ? `, ${t('dead')}${wait === null ? '' : ` ${clockText(wait * LOOPS_PER_SECOND)}`}` : '';
  const missing = fallen.map((f) => `${t(player.bodies[f.body].label)}, ${t('dead')}${f.wait === null ? '' : ` ${clockText(f.wait * LOOPS_PER_SECOND)}`}`);
  const label = [inFull(player) + state, ...missing, heroic && heroicState(player.heroic, { ready: heroic === 'ready', wait: cooldown })];

  const up = asked && (asked.card === 'heroic' && heroic ? 'heroic' : 'player');
  const card = { id: `card-${player.index}`, player, portrait: place, late: asked?.by === 'touch' };
  const ask = (card) => (e) => setAsked({ card, by: e.pointerType });

  return (
    <li ref={place} className="group relative w-[clamp(40px,5.2vw,76px)] upright:min-w-0 upright:flex-[0_1_38px] sideways:h-[calc(var(--row)-2px)] sideways:w-full">
      <button
        type="button"
        className={`hero block w-full text-center focus-visible:outline-offset-0 sideways:flex sideways:h-full sideways:items-center sideways:gap-1 ${player.team ? 'sideways:flex-row-reverse sideways:text-right' : 'sideways:text-left'} ${picked ? 'picked relative z-1' : ''} ${dead ? 'dead' : ''}`}
        aria-label={label.filter(Boolean).join('. ')}
        aria-pressed={picked}
        aria-describedby={up === 'heroic' ? card.id : undefined}
        onFocus={(e) => e.target.matches(':focus-visible') && setAsked({ card: 'heroic', by: 'key' })}
        onBlur={() => setAsked(null)}
        onPointerEnter={ask('player')}
        onPointerLeave={() => setAsked(null)}
        onClick={(e) => viewer.clickHero(player, e.nativeEvent)}
      >
        <span
          ref={hex}
          className="hex relative mx-auto grid aspect-[0.9] w-[min(88%,64px)] place-items-center sideways:m-0 sideways:h-full sideways:w-auto sideways:flex-none"
          style={{ ...hues(player), ...painted(pictures?.face) }}
        >
          {LAYERS.map((layer) => (
            <i key={layer} className={layer} />
          ))}
          <b className={`relative font-head text-[clamp(15px,1.9vw,25px)] leading-none font-bold whitespace-nowrap text-shadow-[0_1px_3px_rgb(6_4_18/0.8)] sideways:text-[17px] ${dead ? 'text-gold' : ''}`}>
            {wait ?? (pictures?.face ? '' : initials)}
          </b>
          <Fallen down={fallen} bodies={player.bodies} pictures={pictures?.bodies} />
          <Heroic picture={pictures?.heroic} state={heroic} wait={cooldown} onPointerEnter={ask('heroic')} onPointerLeave={ask('player')} />
        </span>
        <span
          className={`name mt-1 block truncate px-0.5 font-head text-[clamp(11px,1vw,14px)] leading-[1.1] font-semibold upright:font-tight sideways:m-0 sideways:min-w-0 sideways:p-0 sideways:text-[12px] text-shadow-[0_1px_3px_#000,0_0_6px_#000] ${dead && !picked ? 'text-quiet' : ''}`}
          translate={theirs ? 'no' : undefined}
        >
          {name}
        </span>
      </button>
      {up === 'heroic' && <HeroicCard {...card} />}
      {up === 'player' && <PlayerCard {...card} hotkey={seat > 10 ? null : seat % 10} missing={missing} hint={t(followed ? 'follow.stop' : 'follow.start')} />}
      <IconButton
        label="inspect"
        hotkey={picked ? 'I' : null}
        aria-pressed={open}
        className={`inspect absolute -top-[3px] -left-[2px] z-2 grid size-6 cursor-pointer place-items-center rounded-full border border-edge ${open ? 'bg-white text-ink' : 'bg-solid text-text hover:bg-white hover:text-ink'} ${picked ? '' : 'invisible group-focus-within:visible group-hover:visible'}`}
        onClick={() => viewer.inspect(player)}
      >
        <Icon name="glass" className="size-[15px] fill-current" />
      </IconButton>
      {followed && (
        <span className="followed pointer-events-none absolute -top-[3px] -right-[2px] z-2 grid size-6 place-items-center rounded-full bg-white text-ink upright:-top-2 upright:-right-1 upright:size-5">
          <Icon name="follow" className="size-[18px] fill-current upright:size-[15px]" />
        </span>
      )}
    </li>
  );
});
