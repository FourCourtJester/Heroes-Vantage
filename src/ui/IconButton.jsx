import { t } from '../text.js';
import { useTip } from './Tip.jsx';

/** What a button is called, from one or more words. */
export const named = (...words) => words.map((word) => t(word)).join(' · ');

/** A button without words on it: they are for screen readers, and in its tip. `bare` where it says enough itself. */
export default function IconButton({ label, team, hotkey, bare, children, ...rest }) {
  const name = team === undefined ? t(label) : named(label, `team.${team}`);
  const [on, tip] = useTip({ title: !bare && name, hotkey });
  return (
    <>
      <button type="button" aria-label={name} {...on} {...rest}>{children}</button>
      {tip}
    </>
  );
}
