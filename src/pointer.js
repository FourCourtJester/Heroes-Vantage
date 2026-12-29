// The map under the pointer: drag to pan, pinch or wheel to zoom, click a hero to go there,
// hold one to stay there.
import { player } from './player.js';

const HOLD_MS = 400; // how long a press on a hero is before it holds the camera on them
const STILL = 4; // pixels a press may travel and still count as a click

/** @returns what stops watching again */
export function watchPointer(canvas) {
  const { camera, map } = player;
  const pointers = new Map();
  let travelled = 0;
  let holding = 0; // the timer of a press that may become a hold
  let kept = false; // it did, so the rest of the press does nothing

  const off = new AbortController();
  const on = (type, listener, options) => canvas.addEventListener(type, listener, { signal: off.signal, ...options });

  on('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    clearTimeout(holding);
    if (pointers.size > 1) return;
    travelled = 0;
    kept = false;
    const hero = e.button === 0 && map.heroAt([e.clientX, e.clientY]);
    if (!hero) return;
    holding = setTimeout(() => {
      if (travelled > STILL) return;
      kept = true;
      player.setLock(true);
      player.goTo(hero.body);
    }, HOLD_MS);
  });

  on('pointermove', (e) => {
    const spot = [e.clientX, e.clientY];
    const before = pointers.get(e.pointerId);
    if (before) {
      const [dx, dy] = [spot[0] - before[0], spot[1] - before[1]];
      travelled += Math.hypot(dx, dy);
      if (pointers.size === 2) {
        const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
        const was = Math.hypot(before[0] - other[0], before[1] - other[1]);
        const is = Math.hypot(spot[0] - other[0], spot[1] - other[1]);
        if (!camera.trail) camera.panBy(dx / 2, dy / 2);
        if (was > 0) camera.zoomAt((spot[0] + other[0]) / 2, (spot[1] + other[1]) / 2, is / was);
      } else if (travelled > STILL && !kept) {
        player.letGo();
        camera.panBy(dx, dy);
        canvas.toggleAttribute('data-dragging', true);
      }
      pointers.set(e.pointerId, spot);
    }
    map.hover = e.pointerType === 'touch' ? null : spot;
    canvas.toggleAttribute('data-hero', !!map.heroAt(map.hover));
    player.redraw();
  });

  for (const type of ['pointerup', 'pointercancel']) {
    on(type, (e) => {
      clearTimeout(holding);
      const click = type === 'pointerup' && pointers.size === 1 && travelled <= STILL && !kept;
      const hero = click && map.heroAt([e.clientX, e.clientY]);
      pointers.delete(e.pointerId);
      canvas.toggleAttribute('data-dragging', false);
      if (hero) player.goTo(hero.body);
      else if (click) player.unpick();
    });
  }

  on('pointerleave', () => {
    map.hover = null;
    player.redraw();
  });

  on('wheel', (e) => {
    e.preventDefault();
    const lines = e.deltaMode === 1 ? 30 : 1;
    player.zoomBy(Math.exp(-e.deltaY * lines * 0.0016), e.clientX, e.clientY);
  }, { passive: false });

  return () => {
    clearTimeout(holding);
    off.abort();
  };
}
