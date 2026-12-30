// How the page follows the player.
import { useCallback, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { player } from './player.js';

/** One part of the player's state. `select` has to return the same thing for the same state. */
export const usePlayer = (select) => useSyncExternalStore(player.watchState, () => select(player.state));

/**
 * Something worked out from the time, for text and lists: a number or a string, as the
 * component is drawn again only when it differs from the frame before.
 */
export const useMoment = (select) => useSyncExternalStore(player.onFrame, () => select(player.time, player.state));

/** Whether the scoreboard shows the end of the match. It never does while spoilers are hidden. */
export const useFinal = () => usePlayer((s) => s.final && s.spoilers);

/** Like useMoment, for the moment the scoreboard is about: the one on screen, or the end. */
export function useShown(model, read) {
  const final = useFinal();
  return useMoment((loop) => read(final ? Math.max(loop, model.over) : loop));
}

/**
 * Runs `draw` with every frame, for what moves smoothly and so is set on elements directly.
 * It also runs whenever the component is drawn, so that nothing appears a frame late.
 */
export function useFrame(draw) {
  const latest = useRef(draw);
  useLayoutEffect(() => {
    latest.current = draw;
    draw(player.time, player.state);
  });
  useLayoutEffect(() => player.onFrame(() => latest.current(player.time, player.state)), []);
}

/** A ref that hands one element to the player, which measures it. */
export const usePart = (name) =>
  useCallback((node) => {
    player.parts[name] = node;
  }, [name]);
