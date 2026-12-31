// What the help lists. The words are ids for text.js, and the keys go by the names shortcuts.js has
// for them: test/help.test.js sees to it that none is missing here.

/** `icons` are the buttons that do it, `how` is what else does, and `needs` is what of the player's state it is nothing without. */
export const SECTIONS = [
  {
    title: 'controls',
    rows: [
      { say: ['play', 'pause'], icons: ['play'], keys: ['p', ' '] },
      { say: ['help.skip'], how: 'help.bar', keys: ['b', 'f', 'ArrowLeft', 'ArrowRight'] },
      { say: ['help.start'], keys: ['Ctrl+e'] },
      { say: ['slower', 'faster'], icons: ['slower', 'faster'], keys: ['-', '+'] },
    ],
  },
  {
    title: 'help.heroes',
    rows: [
      { say: ['help.pick'], how: 'help.click' },
      { say: ['inspect'], icons: ['glass'], keys: ['i'] },
      { say: ['help.follow'], how: 'help.twice', keys: ['l', 'c'] },
      { say: ['help.watch'], keys: ['1', '…', '9', '0'] },
      { say: ['help.all'], keys: ['e'] },
      { say: ['help.unpick'], how: 'help.ground', keys: ['Backspace', 'Escape'] },
    ],
  },
  {
    title: 'help.map',
    rows: [
      { say: ['help.zoom'], how: 'help.wheel', keys: ['PageDown', 'PageUp'] },
      { say: ['help.move'], how: 'help.drag' },
      { say: ['wholeMap'], keys: ['Home'] },
      { say: ['help.peek'], keys: ['z'] },
      { say: ['help.side'], icons: ['eye'], keys: ['v'] },
    ],
  },
  {
    title: 'help.screen',
    rows: [
      { say: ['menu'], icons: ['menu'], keys: ['Escape'] },
      { say: ['scoreboard'], icons: ['menu'], keys: ['Tab'] },
      { say: ['box.hide'], icons: ['chevron'], keys: ['t'] },
      { say: ['spoilers'], icons: ['spoilers'], keys: ['s'] },
      { say: ['music'], keys: ['Ctrl+m'], needs: 'sounds' },
      { say: ['announcers'], keys: ['Ctrl+s'], needs: 'sounds' },
      { say: ['fullscreen'], icons: ['full'], keys: ['Alt+Enter'] },
      { say: ['help'], icons: ['help'], keys: ['h'] },
    ],
  },
];

/** What the viewer draws, by the sign that ui/Help.jsx puts beside the words. */
export const SIGNS = ['card', 'panel', 'ability', 'heroic', 'lead', 'danger', 'marks', 'gold', 'guess'];

const CAPS = { ArrowLeft: '←', ArrowRight: '→', '-': '−', Escape: 'Esc', PageUp: 'Page Up', PageDown: 'Page Down' };

/** A key as it is written on it. `space` is the word for the space bar. */
export function keyCap(key, space) {
  if (key === ' ') return space;
  return CAPS[key] ?? key.replace(/(^|\+)([a-z])$/, (_, plus, letter) => plus + letter.toUpperCase());
}
