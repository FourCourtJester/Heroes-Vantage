// The cards of a portrait in the top bar: who it is, and the heroic they took. They open under the
// portrait, or beside it where the portraits stand along the edges of the screen.
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useMoment } from '../hooks.js';
import { levelAt } from '../model/moment.js';
import { player as viewer } from '../player.js';
import { heroName, t } from '../text.js';
import { besidePortrait } from '../view/cards.js';
import { sideName } from '../view/names.js';
import Key from './Key.jsx';
import Told, { CARD, PALE, TITLE } from './Told.jsx';

const useLevel = (player) => useMoment((time, { model }) => levelAt(model.teams[player.team], time));

/** `portrait` is a ref to the portrait's element, `beside` finds the place next to it; `late` keeps a tap from flashing it up. */
export function Card({ id, portrait, beside = besidePortrait, late, children }) {
  const node = useRef(null);

  // The words change with the level and may arrive late, and the card's size with them.
  useLayoutEffect(() => {
    const place = () => {
      const card = node.current;
      const at = beside(portrait.current.getBoundingClientRect(), [card.offsetWidth, card.offsetHeight], [innerWidth, innerHeight], viewer.low);
      card.style.translate = `${Math.round(at[0])}px ${Math.round(at[1])}px`;
    };
    place();
    const resized = new ResizeObserver(place);
    resized.observe(node.current);
    return () => resized.disconnect();
  });

  return createPortal(
    <div
      ref={node}
      id={id}
      role="tooltip"
      className={`portrait-card absolute top-0 left-0 z-10 w-max max-w-[min(300px,calc(100vw-12px))] ${late ? 'animate-[appear_.15s_.35s_backwards]' : 'animate-[appear_.15s_.1s_backwards]'} ${CARD}`}
    >
      {children}
    </div>,
    viewer.parts.hud
  );
}

export function HeroicCard({ player, ...rest }) {
  const level = useLevel(player);
  return <Card {...rest}><Told player={player} level={level} /></Card>;
}

/** Who plays which hero. `hotkey` goes to them, `missing` has a line for each of their heroes who is down, and `hint` says what a click does. */
export function PlayerCard({ player, hotkey, missing, hint, ...rest }) {
  const level = useLevel(player);
  const named = !player.ai && player.name;
  return (
    <Card {...rest}>
      <div className={`${TITLE} flex items-start justify-between gap-3`}>
        <span className="min-w-0 wrap-anywhere" translate={named ? 'no' : undefined}>{named || heroName(player)}</span>
        {hotkey !== null && <Key>{hotkey}</Key>}
      </div>
      <div className={`${sideName(player.team)} dotted text-quiet`}>
        <span className={PALE}>{named ? heroName(player) : t('computer')}</span>
        <span>{t('level')} {level}</span>
      </div>
      {missing.map((line) => <div key={line}>{line}</div>)}
      <div className="mt-1 text-[13px]/[1.25] text-quiet">{hint}</div>
    </Card>
  );
}
