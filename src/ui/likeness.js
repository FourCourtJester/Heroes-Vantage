// A hero's picture and colours, as the styles that `likeness` in styles.css is made of.
import { heroHue } from '../view/monogram.js';

export const painted = (picture) => (picture ? { '--picture': `url("${picture.src}")` } : undefined);

export function hues(player) {
  const hue = heroHue(player.heroId ?? player.hero);
  return { '--hue-lit': `hsl(${hue} 34% 34%)`, '--hue-dark': `hsl(${hue} 42% 13%)` };
}
