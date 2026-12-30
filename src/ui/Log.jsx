// Everything one player did and went through, with the time of each. It keeps up with the match:
// the last thing that happened is picked out, and the list scrolls along with it.
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useMoment, usePlayer } from '../hooks.js';
import { LOOPS_PER_SECOND } from '../model/constants.js';
import { entryAt, logOf } from '../model/log.js';
import { clockText } from '../model/moment.js';
import { player as viewer } from '../player.js';
import { heroName, t } from '../text.js';
import { drawingOf, entryWords } from '../view/log.js';
import { sideName } from '../view/names.js';
import { Emblem, Icon } from './icons.jsx';
import { painted } from './likeness.js';
import { PALE } from './Told.jsx';

const DOWN = 0.62; // how far down the list the last thing stands: what led up to it matters more
const JUMP = 5 * LOOPS_PER_SECOND; // no match runs this far in one frame: somebody moved the time
const TINT = {
  kill: 'text-gold', death: 'text-[#ff8d97]', talent: 'text-[#c9b8ff]', quest: 'text-gold',
  camp: 'text-[#9fe0b4]', boss: 'text-[#9fe0b4]', building: 'text-[#9fe0b4]', core: 'text-[#9fe0b4]', objective: 'text-[#9fe0b4]',
};

const Entry = memo(function Entry({ entry, model, player, pictures, at }) {
  const { text, by, on } = entryWords(entry, model, player);
  const { icon, emblem } = drawingOf(entry);
  const picture = entry.kind === 'talent' ? pictures?.talents[entry.name]
    : entry.kind === 'cast' ? pictures?.abilities[entry.ability] ?? (entry.heroic ? pictures?.heroic : null) : null;
  const drawn = 'size-[17px] fill-current';
  return (
    <li>
      <button
        type="button"
        data-at={at}
        aria-current={at === 'now' || undefined}
        className={`grid w-full cursor-pointer grid-cols-[3.1em_24px_1fr] items-center gap-2 border-l-3 py-[3px] pr-2 pl-2 text-left hover:bg-white/10 ${at === 'now' ? 'border-gold bg-white/[0.13] text-white' : 'border-transparent'} ${at === 'later' ? 'opacity-45 hover:opacity-90' : ''}`}
        onClick={() => viewer.relive(entry.loop, entry.body === null ? null : player.bodies[entry.body])}
      >
        <time className="text-right font-head text-[14px] font-semibold tabular-nums text-quiet">{clockText(entry.loop - model.gates)}</time>
        {picture ? (
          <i className="size-6 rounded-[3px] bg-(image:--picture) bg-cover" style={painted(picture)} />
        ) : (
          <span className={`grid size-6 place-items-center ${TINT[entry.kind] ?? 'text-quiet'}`}>
            {icon ? <Icon name={icon} className={drawn} /> : <Emblem name={emblem} className={drawn} />}
          </span>
        )}
        <span className={`min-w-0 wrap-anywhere ${TINT[entry.kind] ?? ''}`}>
          {by && <span className="text-quiet">{by}: </span>}
          {text}
          {on && <span className={`${sideName(on.team)} ${PALE}`}> › {heroName(on)}</span>}
        </span>
      </button>
    </li>
  );
});

export default function Log({ model, player, pictures }) {
  usePlayer((s) => s.talents); // the names of the talents may come in later
  const spoilers = usePlayer((s) => s.spoilers);
  const log = useMemo(() => logOf(model, player.index), [model, player]);
  const now = useMoment((loop) => entryAt(log, loop));
  const [loose, setLoose] = useState(false); // the viewer scrolls through it, so it stays where it is
  const list = useRef(null);
  const last = useRef(null);
  const release = () => setLoose(true);

  // Whoever moves the time wants to see what goes on then.
  useFrame((loop) => {
    if (loose && last.current !== null && Math.abs(loop - last.current) > JUMP) setLoose(false);
    last.current = loop;
  });
  const shown = useRef(null);
  useLayoutEffect(() => {
    if (loose) return;
    const row = list.current.children[now];
    const top = row ? row.offsetTop - list.current.clientHeight * DOWN : 0;
    const near = shown.current !== null && Math.abs(now - shown.current) < 12;
    list.current.scrollTo({ top, behavior: near && !viewer.calm.matches ? 'smooth' : 'instant' });
    shown.current = now;
  }, [now, loose, log, spoilers]);

  const rows = spoilers ? log : log.slice(0, now + 1);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ol
        ref={list}
        tabIndex={-1}
        aria-label={t('log')}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain py-1 text-[14px]/[1.25] [scrollbar-width:thin]"
        onClick={() => setLoose(false)}
        onWheel={release}
        onTouchMove={release}
        onPointerDown={(e) => { if (e.target === list.current) release(); }}
      >
        {rows.map((entry, i) => (
          <Entry key={i} entry={entry} model={model} player={player} pictures={pictures} at={i === now ? 'now' : i < now ? 'before' : 'later'} />
        ))}
      </ol>
      {rows.length === 0 && <p className="absolute inset-0 grid place-items-center text-quiet">{t('log.empty')}</p>}
      {loose && (
        <button
          type="button"
          className="absolute bottom-2 left-1/2 -translate-x-1/2 border border-edge bg-solid px-3 py-1 text-[13px] font-semibold whitespace-nowrap shadow-[0_2px_10px_#000] hover:border-hover"
          onClick={() => setLoose(false)}
        >
          {t('log.now')}
        </button>
      )}
    </div>
  );
}
