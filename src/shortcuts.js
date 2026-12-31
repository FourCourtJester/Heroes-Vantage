// The keyboard: the game's own keys for watching a replay, and a few of a browser's habits.
import { toggleFull } from './fullscreen.js';
import { keyName } from './keys.js';
import { player } from './player.js';

// The game hides the timeline with Ctrl+T, which a browser keeps for itself, so here it is T alone.
export const KEYS = {
  p: () => player.togglePlaying(),
  ' ': () => player.togglePlaying(),
  k: () => player.togglePlaying(),
  b: () => player.skip(-1),
  f: () => player.skip(1),
  ArrowLeft: () => player.skip(-1),
  ArrowRight: () => player.skip(1),
  '-': () => player.shiftRate(-1),
  '=': () => player.shiftRate(1),
  '+': () => player.shiftRate(1),
  'Ctrl+e': () => player.seekStart(),
  t: () => player.toggleBox(),
  s: () => player.toggleSpoilers(),
  'Ctrl+m': () => player.toggleSound('music'),
  'Ctrl+s': () => player.toggleSound('voice'),
  e: () => player.watchAll(),
  v: () => player.nextSide(),
  Backspace: () => player.unpick(),
  c: () => player.toggleFollow(),
  l: () => player.toggleFollow(),
  i: () => player.toggleInspect(),
  z: () => player.stepBack(),
  Home: () => player.goHome(),
  PageUp: () => player.zoomBy(1 / 1.25),
  PageDown: () => player.zoomBy(1.25),
  'Alt+Enter': toggleFull,
  h: () => player.toggleHelp(),
  '?': () => player.toggleHelp(),
  F1: () => player.toggleHelp(),
  Escape: () => player.escape(),
};
for (let seat = 0; seat < 10; seat++) KEYS[(seat + 1) % 10] = () => player.watch(seat);

// The rest act once, however long they are held.
const REPEATS = ['b', 'f', 'ArrowLeft', 'ArrowRight', '-', '=', '+', 'PageUp', 'PageDown'];

// These work under the help and the menu too.
const ANYWHERE = ['h', '?', 'F1', 'Ctrl+m', 'Ctrl+s'];

/** @returns what stops watching again */
export function watchKeys() {
  let touring = false; // the keyboard is moving through the controls
  const off = new AbortController();
  const on = (type, listener) => addEventListener(type, listener, { signal: off.signal });

  on('keydown', (e) => {
    const { model, landing, cover, pinned, help, menu } = player.state;
    if (!model || landing || (cover && !cover.lifting) || e.target.closest?.('select')) return;
    const key = keyName(e);
    // The help and the menu lie over everything and have the keyboard to themselves, but for a few. The browser
    // closes them with Esc, but not with the same press that brought the menu up.
    if ((help || menu) && !ANYWHERE.includes(key)) {
      if (e.repeat && key === 'Escape') e.preventDefault();
      return;
    }
    if (key === 'Tab') {
      // Tab holds the scoreboard up, as in the game. Shift+Tab steps into the controls, and
      // from there Tab moves on as it does on any page, until the keyboard leaves them again.
      if (e.shiftKey) touring = true;
      if (touring) return;
      e.preventDefault();
      if (!e.repeat) player.showScores(true, pinned);
      return;
    }
    // Space on a focused button already presses that button.
    if (key === ' ' && e.target.closest?.('button')) return;
    if (!KEYS[key]) return;
    e.preventDefault();
    if (!e.repeat || REPEATS.includes(key)) KEYS[key]();
  });
  on('keyup', (e) => {
    if (e.key === 'Tab' && player.state.held) player.showScores(false, false);
  });
  on('blur', () => player.state.held && player.showScores(false, player.state.pinned));
  on('pointerdown', () => (touring = false));
  on('focusout', (e) => {
    if (!e.relatedTarget) touring = false;
  });
  // A button clicked with the mouse gives the keyboard back, so its keys work as before.
  on('click', (e) => e.detail && e.target.closest?.('#hud button')?.blur());

  // Any of these wakes the pointer and the controls.
  for (const type of ['pointermove', 'pointerdown', 'keydown']) on(type, player.stir);
  return () => off.abort();
}
