// Small helpers for the panels that are built from page elements.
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

/** Gives a portrait its hero's colours. */
export function tintFace(node, player) {
  const hue = heroHue(player.heroId ?? player.hero);
  node.style.setProperty('--hue-lit', `hsl(${hue} 34% 34%)`);
  node.style.setProperty('--hue-dark', `hsl(${hue} 42% 13%)`);
}
