// A square with the picture of an ability or a talent on it, which says what it is to whoever
// points at it, taps it or gets to it with the keyboard.
import { useEffect, useId, useRef, useState } from 'react';
import { usePlayer, useShown } from '../hooks.js';
import { levelAt, TALENTS } from '../model/moment.js';
import { t, talentName } from '../text.js';
import { besideSlot } from '../view/cards.js';
import { Emblem } from './icons.jsx';
import { painted } from './likeness.js';
import { Card } from './PortraitCard.jsx';
import Told from './Told.jsx';

const SHAPE = 'grid place-items-center rounded-[4px] border';
const LOOK = `${SHAPE} relative cursor-pointer border-[color-mix(in_srgb,var(--team)_60%,#fff)] bg-ink bg-(image:--picture) bg-cover shadow-[0_0_6px_rgb(0_0_0/0.6)] hover:border-white hover:shadow-[0_0_9px_var(--team)]`;

/** A talent still to come is told as it will be when it is picked. */
function What({ player, what, least, ...rest }) {
  const model = usePlayer((s) => s.model);
  const level = useShown(model, (loop) => levelAt(model.teams[player.team], loop));
  if (what?.talent && !talentName(what.talent)) return null;
  return <Card {...rest} beside={besideSlot}><Told player={player} level={Math.max(level, least)} {...what} /></Card>;
}

/** `what` is the {ability} or {talent} it is for; with neither, it is the heroic the player took. */
export function Slot({ player, what, least = 1, picture, className, children, ...rest }) {
  const node = useRef(null);
  const [by, ask] = useState(null); // what opened its card: 'mouse', 'touch', 'key', …
  const id = useId();
  // A finger doesn't rest on it like a mouse: what it opened stays until it taps elsewhere.
  useEffect(() => {
    if (!by || by === 'mouse') return undefined;
    const close = (e) => { if (!node.current.contains(e.target)) ask(null); };
    addEventListener('pointerdown', close, true);
    return () => removeEventListener('pointerdown', close, true);
  }, [by]);

  return (
    <button
      ref={node}
      type="button"
      className={`${LOOK} ${className}`}
      style={painted(picture)}
      aria-describedby={by ? id : undefined}
      onPointerEnter={(e) => ask(e.pointerType)}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') ask(null); }}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) ask('key'); }}
      onBlur={() => ask((was) => (was === 'key' ? null : was))}
      {...rest}
    >
      {!picture && <Emblem name="heroic" className="size-[55%] fill-[color-mix(in_srgb,var(--team)_60%,#fff)]" />}
      {children}
      {by && <What id={id} portrait={node} player={player} what={what} least={least} late={by === 'touch'} />}
    </button>
  );
}

/** The talent of one tier: dim as long as it isn't picked, and with spoilers hidden not there until then. */
export function TalentSlot({ player, tier, had, pictures, className }) {
  usePlayer((s) => s.talents); // the names may come in later than the pictures
  const talent = usePlayer((s) => (had || s.spoilers ? player.talents[tier]?.name : null));
  if (!talent) return <i className={`${SHAPE} ${className} border-white/10 bg-black/25`} aria-hidden="true" />;
  return (
    <Slot
      player={player}
      what={{ talent }}
      least={TALENTS[tier]}
      picture={pictures?.[talent]}
      data-had={had}
      aria-label={talentName(talent) ?? `${t('talents')} ${TALENTS[tier]}`}
      className={`${className} ${had ? '' : 'opacity-30 saturate-50 hover:opacity-75'} transition-[opacity,filter] duration-500 motion-reduce:transition-none`}
    />
  );
}
