// The card of a heroic in the top bar. It opens under its portrait, or beside it where the
// portraits stand along the edges of the screen.
import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useMoment } from '../hooks.js';
import { levelAt } from '../model/moment.js';
import { player as viewer } from '../player.js';
import { besidePortrait } from '../view/cards.js';
import Told, { CARD } from './Told.jsx';

/** `portrait` is a ref to the portrait's element; `late` keeps a tap from flashing it up. */
export default function HeroicCard({ id, player, portrait, late }) {
  const node = useRef(null);
  const level = useMoment((time, { model }) => levelAt(model.teams[player.team], time));

  // With every render, as the words change with the level and may arrive late.
  useLayoutEffect(() => {
    const place = () => {
      const card = node.current;
      const at = besidePortrait(portrait.current.getBoundingClientRect(), [card.offsetWidth, card.offsetHeight], [innerWidth, innerHeight], viewer.low);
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
      className={`heroic-card absolute top-0 left-0 z-10 w-max max-w-[min(300px,calc(100vw-12px))] ${late ? 'animate-[appear_.15s_.35s_backwards]' : 'animate-[appear_.15s_.1s_backwards]'} ${CARD}`}
    >
      <Told player={player} level={level} />
    </div>,
    viewer.parts.hud
  );
}
