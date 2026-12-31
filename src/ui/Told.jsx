// What an ability is called and does, with its numbers at the level of whoever used it.
import { usePlayer } from '../hooks.js';
import { abilityName, describe, describeTalent, heroName, heroicName, t, talentName } from '../text.js';
import { sideName } from '../view/names.js';

export const PALE = 'text-[color-mix(in_srgb,var(--team)_78%,#fff)]';
/** How every card on the map and under the top bar looks. */
export const CARD = 'border border-edge bg-[rgb(20_14_48/0.97)] px-3 py-2 text-[14px]/[1.3] sideways:px-2.5 sideways:py-1.5 sideways:text-[13px]/[1.25] motion-reduce:animate-none';
export const TITLE = 'font-head text-[17px]/[1.2] font-bold sideways:text-[15px]';

/** Lines of a description, as text.js has them. */
export const Lines = ({ lines }) => lines.map((parts, i) => (
  <p key={i} className="mt-1">
    {parts.map(({ text, lit }, j) => (lit ? <b key={j} className="font-semibold text-gold">{text}</b> : text))}
  </p>
));

/** `ability` or `talent` is the game's id for it. Without one, it is the heroic the player took. */
export default function Told({ player, ability, talent, level }) {
  usePlayer((s) => s.tips); // the descriptions may come in later than the match
  const heroic = ability || talent ? null : player.heroic;
  const lines = talent ? describeTalent(talent, level) : describe({ ability, talent: heroic?.name }, level);
  return (
    <>
      <div className={TITLE}>{talent ? talentName(talent) : heroic ? heroicName(heroic) : abilityName(ability)}</div>
      <div className={`${sideName(player.team)} dotted text-quiet`}>
        <span className={PALE}>{heroName(player)}</span>
        <span>{t('level')} {level}</span>
      </div>
      <Lines lines={lines} />
    </>
  );
}
