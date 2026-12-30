// The card on whatever the pointer rests on: what it is, how it stands, and what
// the game says about it, or what an ability does. The map says where it is drawn.
import { useMemo, useRef } from 'react';
import { useFrame, useMoment, usePlayer } from '../hooks.js';
import { aboutAt } from '../model/about.js';
import { LOOPS_PER_SECOND } from '../model/constants.js';
import { clockText } from '../model/moment.js';
import { player as viewer } from '../player.js';
import { heroName, t } from '../text.js';
import { placeCard } from '../view/cards.js';
import { sideName } from '../view/names.js';
import Told, { CARD, PALE, TITLE } from './Told.jsx';

const Whose = ({ team }) => <span className={`${sideName(team)} ${PALE}`}>{t(`team.${team}`)}</span>;

/** `at` is a time of the match, `wait` how long is still to go. */
function Line({ line: { key, at, wait, team, count }, gates }) {
  const left = wait === undefined ? null : clockText(wait);
  const words = t(key, { time: at === undefined ? '' : clockText(at - gates), A: left });
  return (
    <li className="dotted">
      <span>
        {count > 1 && <>{count} × </>}
        {words}
        {left !== null && key !== 'respawns' && <> <time className="font-bold whitespace-nowrap text-gold">{left}</time></>}
      </span>
      {(team === 0 || team === 1) && <Whose team={team} />}
    </li>
  );
}

function Health({ left, max, team }) {
  return (
    <div className={`${sideName(team)} flex items-center gap-2 font-head font-bold tabular-nums`}>
      <div className="h-2 flex-1 bg-black/60"><div className="h-full bg-team" style={{ width: `${(left / max) * 100}%` }} /></div>
      <span>{left} / {max}</span>
    </div>
  );
}

/** What there is to say about something at this moment, as `aboutAt` has it, or null. */
function useAbout(model, thing) {
  // As text, so that it is only drawn again when it would say something else.
  const told = useMoment((time) => {
    const about = aboutAt(model, thing, time);
    for (const line of about?.lines ?? []) if (line.wait !== undefined) line.wait = Math.ceil(line.wait / LOOPS_PER_SECOND) * LOOPS_PER_SECOND;
    return JSON.stringify(about);
  });
  return useMemo(() => JSON.parse(told), [told]);
}

function Facts({ model, about: { title, owner, team, health, lines, texts, used } }) {
  return (
    <>
      {used ? (
        <Told player={model.players[used.player]} ability={used.ability} level={used.level} />
      ) : (
        <div className={`dotted ${TITLE}`}>
          <span>{title ? t(title) : heroName(model.players[owner])}</span>
          {team !== null && <Whose team={team} />}
        </div>
      )}
      {health && <Health {...health} team={team} />}
      {lines.length > 0 && <ul className="mt-0.5">{lines.map((line, i) => <Line key={i} line={line} gates={model.gates} />)}</ul>}
      {texts.map((key) => <p key={key} className="mt-1 text-quiet">{t(key)}</p>)}
    </>
  );
}

/** The same for the panel, which something stays in once it was clicked. */
export function Pinned({ model, thing }) {
  const about = useAbout(model, thing);
  return about && <Facts model={model} about={about} />;
}

function Card({ model, thing }) {
  const node = useRef(null);
  const about = useAbout(model, thing);

  useFrame(() => {
    const { map, camera, parts } = viewer;
    const mark = map.markOf(thing);
    const card = node.current;
    if (!card) return;
    const at = mark && placeCard(mark, [card.offsetWidth, card.offsetHeight], camera, parts.top.offsetHeight);
    card.style.visibility = at ? '' : 'hidden';
    if (at) card.style.translate = `${Math.round(at[0])}px ${Math.round(at[1])}px`;
  });

  if (!about) return null;
  return (
    <div
      ref={node}
      id="about"
      role="tooltip"
      className={`absolute top-0 left-0 w-max ${about.used ? 'max-w-[300px]' : 'max-w-[270px]'} animate-[appear_.15s_.1s_backwards] sideways:max-w-[330px] ${CARD}`}
    >
      <Facts model={model} about={about} />
    </div>
  );
}

let last = 0;
const numbers = new WeakMap();
const numberOf = (thing) => numbers.get(thing) ?? numbers.set(thing, ++last).get(thing);

export default function About({ model }) {
  const thing = usePlayer((s) => (s.about && !s.about.pinned ? s.about.thing : null));
  // A new card for another thing, so that it fades in there.
  return thing && <Card key={numberOf(thing)} model={model} thing={thing} />;
}
