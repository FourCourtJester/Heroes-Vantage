// Who just killed whom.
import { useMoment } from '../hooks.js';
import { LOOPS_PER_SECOND, SIDES } from '../model/constants.js';
import { heroName, t } from '../text.js';
import { Emblem } from './icons.jsx';

const FEED_SECONDS = 7; // on the wall clock, however fast the match runs
const LINES = 5;

const Name = ({ player }) => <span className={`${SIDES[player.team]} text-team`}>{heroName(player)}</span>;

export default function Feed({ model, covered }) {
  const { events, players } = model;
  const key = useMoment((loop, { rate }) => {
    const from = loop - FEED_SECONDS * LOOPS_PER_SECOND * Math.max(1, rate);
    return events.flatMap((e, i) => (e.type === 'kill' && e.loop <= loop && e.loop > from ? [i] : [])).slice(-LINES).join();
  });
  return (
    <ol
      id="feed"
      className={`absolute top-(--under,118px) right-3 grid justify-items-end gap-1 max-[1120px]:top-[calc(var(--under,118px)+204px)] upright:top-auto upright:right-1 upright:bottom-(--over) sideways:top-auto sideways:right-[calc(var(--wing)+4px)] sideways:bottom-[calc(var(--over)-12px)] ${covered ? 'invisible' : ''}`}
      aria-label={t('kills')}
    >
      {key && key.split(',').map((index) => {
        const { killer, victim, assists } = events[index];
        return (
          <li key={index} className="flex items-center gap-2 bg-panel px-2.5 py-[3px] font-head text-[15px]/[1.3] font-semibold sideways:px-2 sideways:py-px sideways:text-[13px]">
            {players[killer] && <Name player={players[killer]} />}
            {!!assists && <small className="text-[13px] text-quiet">+{assists}</small>}
            <Emblem name="swords" className="size-3.5 fill-quiet" />
            <Name player={players[victim]} />
          </li>
        );
      })}
    </ol>
  );
}
