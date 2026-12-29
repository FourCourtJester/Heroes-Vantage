import { t } from '../text.js';

/** What a button is called, from one or more words, and the key that does the same. */
export const named = (...words) => words.map((word) => t(word)).join(' · ');

/** A button without words on it: they are for screen readers, and for whoever rests on it. */
export default function IconButton({ label, team, hotkey, children, ...rest }) {
  const name = team === undefined ? t(label) : named(label, `team.${team}`);
  return (
    <button type="button" aria-label={name} title={hotkey ? `${name} (${hotkey})` : name} {...rest}>
      {children}
    </button>
  );
}
