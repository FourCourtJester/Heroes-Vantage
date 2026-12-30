// The map under the pointer: drag to pan, pinch or wheel to zoom, click a hero to go there,
// double-click one to stay with them, click anything else to keep its card.
import { clamp } from './model/maths.js';
import { player } from './player.js';
import { twice } from './twice.js';

const FINGER = 18; // pixels by which a fingertip may miss what it is after
const STILL = 4; // pixels a press may travel and still count as a click

/** @returns what stops watching again */
export function watchPointer(canvas) {
  const { camera, map } = player;
  const pointers = new Map();
  let travelled = 0;
  let first = null; // the hero of the last click, who has moved on by the second of a double one
  const second = twice();

  const off = new AbortController();
  const on = (type, listener, options) => canvas.addEventListener(type, listener, { signal: off.signal, ...options });

  on('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) travelled = 0;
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
      } else if (travelled > STILL) {
        player.letGo();
        camera.panBy(dx, dy);
        canvas.toggleAttribute('data-dragging', true);
      }
      pointers.set(e.pointerId, spot);
    }
    map.hover = e.pointerType === 'touch' ? null : spot;
    canvas.toggleAttribute('data-target', !!(({ hero, thing }) => hero ?? thing)(map.under(map.hover)));
    player.redraw();
  });

  for (const type of ['pointerup', 'pointercancel']) {
    on(type, (e) => {
      const click = type === 'pointerup' && pointers.size === 1 && travelled <= STILL;
      const spot = [e.clientX, e.clientY];
      const { hero, thing } = click ? map.under(spot, e.pointerType === 'touch' ? FINGER : undefined) : {};
      pointers.delete(e.pointerId);
      canvas.toggleAttribute('data-dragging', false);
      if (!click) return;
      if (second(e) && first) return player.follow(first);
      first = hero?.body;
      const owner = thing?.player === undefined ? null : player.state.model.players[thing.player]; // of what a hero summoned
      if (owner) return player.goToHero(owner);
      if (player.state.about?.pinned || thing) player.ask(thing);
      else if (!hero) player.unpick();
      if (hero) player.goTo(hero.body);
    });
  }

  on('pointerleave', () => {
    map.hover = null;
    player.redraw();
  });

  on('wheel', (e) => {
    e.preventDefault();
    const lines = e.deltaMode === 1 ? 30 : 1;
    // A pinch on a trackpad comes as a wheel with Ctrl held, in much smaller steps.
    const power = e.ctrlKey ? clamp(e.deltaY, -30, 30) * 0.01 : e.deltaY * lines * 0.0016;
    player.zoomBy(Math.exp(-power), e.clientX, e.clientY);
  }, { passive: false });

  // Safari tells of that pinch in events of its own. It sends them for fingers on a screen as well,
  // which the pointers above have seen to.
  let scale = 1;
  on('gesturestart', (e) => {
    e.preventDefault();
    scale = 1;
  });
  on('gesturechange', (e) => {
    e.preventDefault();
    if (!pointers.size) player.zoomBy(e.scale / scale, e.clientX, e.clientY);
    scale = e.scale;
  });

  return () => off.abort();
}
