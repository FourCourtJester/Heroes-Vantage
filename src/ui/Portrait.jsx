// One hero in the top bar: who it is, how they fare, and the heroic they took.
import { memo, useRef, useState } from 'react';
import { useFrame, useMoment, usePlayer } from '../hooks.js';
import { LOOPS_PER_SECOND } from '../model/constants.js';
import { clockText } from '../model/moment.js';
import { player as viewer } from '../player.js';
import { t } from '../text.js';
import { caption, heroicState, inFull, syllables } from '../view/names.js';
import { portraitAt } from '../view/portrait.js';
import HeroicCard from './HeroicCard.jsx';
import { Emblem, Icon } from './icons.jsx';
import { hues, painted } from './likeness.js';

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

/**
 * The badge of a heroic: its icon, or a star without one, and the seconds until it is back. It has
 * a card, so the empty title keeps the browser from putting up the portrait's as well.
 */
function Heroic({ picture, state, wait, ...rest }) {
  return (
    <span className={`ult ${state} absolute right-[-13%] bottom-[-5%] w-1/2 aspect-square rounded-full`} hidden={!state} title="" {...rest}>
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
  const [asked, setAsked] = useState(null); // what the heroic's card was opened with
  const set = useRef({});
  const picked = usePlayer((s) => player.bodies.includes(s.picked));
  const followed = usePlayer((s) => s.following && player.bodies.includes(s.picked));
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
  const title = `${inFull(player)}${seat > 10 ? '' : ` (${seat % 10})`}${missing.map((line) => `\n${line}`).join('')}\n${t(followed ? 'follow.stop' : 'follow.start')}`;

  return (
    <li ref={place} className="relative w-[clamp(40px,5.2vw,76px)] upright:min-w-0 upright:flex-[0_1_38px] sideways:h-[calc(var(--row)-2px)] sideways:w-full">
      <button
        type="button"
        className={`hero block w-full text-center focus-visible:outline-offset-0 sideways:flex sideways:h-full sideways:items-center sideways:gap-1 ${player.team ? 'sideways:flex-row-reverse sideways:text-right' : 'sideways:text-left'} ${picked ? 'picked relative z-1' : ''} ${dead ? 'dead' : ''}`}
        aria-label={label.filter(Boolean).join('. ')}
        aria-pressed={picked}
        aria-describedby={heroic && asked ? `heroic-${player.index}` : undefined}
        title={title}
        onFocus={(e) => e.target.matches(':focus-visible') && setAsked('key')}
        onBlur={() => setAsked(null)}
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
          <Heroic picture={pictures?.heroic} state={heroic} wait={cooldown} onPointerEnter={(e) => setAsked(e.pointerType)} onPointerLeave={() => setAsked(null)} />
        </span>
        <span
          className={`name mt-1 line-clamp-2 px-px font-head text-[clamp(11px,1vw,14px)] leading-[1.1] font-semibold text-balance wrap-anywhere upright:block upright:font-tight upright:text-ellipsis upright:whitespace-nowrap sideways:m-0 sideways:min-w-0 sideways:p-0 sideways:text-[12px] sideways:text-wrap ${theirs ? 'hyphens-manual' : 'hyphens-auto'} ${picked ? 'bg-white text-ink' : `text-shadow-[0_1px_3px_#000,0_0_6px_#000] ${dead ? 'text-quiet' : ''}`}`}
          translate={theirs ? 'no' : undefined}
        >
          {theirs ? syllables(name).flatMap((part, i) => [part, <wbr key={i} />]) : name}
        </span>
      </button>
      {heroic && asked && <HeroicCard id={`heroic-${player.index}`} player={player} portrait={place} late={asked === 'touch'} />}
      {followed && (
        <span className="followed pointer-events-none absolute -top-[3px] -right-[2px] z-2 grid size-6 place-items-center rounded-full bg-white text-ink upright:-top-2 upright:-right-1 upright:size-5">
          <Icon name="follow" className="size-[18px] fill-current upright:size-[15px]" />
        </span>
      )}
    </li>
  );
});
