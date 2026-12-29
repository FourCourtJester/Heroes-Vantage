// Small helpers for the panels that are built from page elements.
import { emblem } from './emblems.js';
import { heroHue } from './monogram.js';

export const make = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};

export const write = (node, value) => {
  if (node.textContent !== value) node.textContent = value;
};

let pictures = null;

/** The pictures for the match now showing, if there are any. */
export const usePictures = (art) => (pictures = art);

/** The badge of a player's heroic: its icon or, without one, a drawn star. */
export function heroicBadge(player) {
  const node = make('span', 'ult');
  const picture = pictures?.players[player.index].heroic;
  if (picture) node.style.setProperty('--picture', `url("${picture.src}")`);
  const icon = make('i');
  if (!picture) icon.append(emblem('heroic'));
  node.append(icon, make('em'));
  return node;
}

/** Gives a portrait its hero's picture or, without one, its colours. True if there was a picture. */
export function dressFace(node, player) {
  const picture = pictures?.players[player.index].face;
  const hue = heroHue(player.heroId ?? player.hero);
  node.style.setProperty('--hue-lit', `hsl(${hue} 34% 34%)`);
  node.style.setProperty('--hue-dark', `hsl(${hue} 42% 13%)`);
  if (picture) node.style.setProperty('--picture', `url("${picture.src}")`);
  node.classList.toggle('pictured', !!picture);
  return !!picture;
}
