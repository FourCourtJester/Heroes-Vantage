// The help: every key, what the mouse or a finger does instead, and how to read what is drawn.
import { useEffect, useRef } from 'react';
import { usePlayer } from '../hooks.js';
import { player as viewer } from '../player.js';
import { goalsOf, mapName, t } from '../text.js';
import { SECTIONS, SIGNS, keyCap } from '../view/help.js';
import { named } from './IconButton.jsx';
import Key from './Key.jsx';
import { Goals } from './Goals.jsx';
import { Emblem, Icon } from './icons.jsx';
import { outside } from './outside.js';

const HEADING = 'mb-1.5 border-b border-edge pb-1 font-head text-[17px]/[1.2] font-bold text-gold';

function Row({ say, icons = [], how, keys = [] }) {
  const typed = !how && !icons.length; // no way to it but its key
  return (
    <div className={`flex min-h-[34px] items-center justify-between gap-4 py-[3px] ${typed ? 'pointer-coarse:hidden' : ''}`}>
      <dt className="min-w-0">
        {named(...say)}
        {how && <span className="block text-[13px]/[1.25] text-quiet">{t(how)}</span>}
      </dt>
      <dd className="flex flex-none items-center gap-1">
        {icons.map((icon) => <Icon key={icon} name={icon} className="size-[18px] fill-quiet" />)}
        <span className="flex items-center gap-1 pl-1 pointer-coarse:hidden">
          {keys.map((key) => (key === '…' ? <span key={key}>…</span> : <Key key={key} always>{keyCap(key, t('help.space'))}</Key>))}
        </span>
      </dd>
    </div>
  );
}

// As the map, the portraits and the timeline draw them.
const DRAWN = {
  card: <span className="grid h-[18px] w-[24px] content-center gap-[3px] border border-edge px-1"><i className="h-[2px] bg-white" /><i className="h-[2px] w-2/3 bg-quiet" /></span>,
  panel: <Icon name="glass" className="size-[20px] fill-white" />,
  ability: <span className="relative size-[24px] rounded-full border-2 border-[#46a6ff] bg-ink"><i className="absolute -right-1.5 -bottom-1 size-[14px] rounded-full border border-white bg-accent" /></span>,
  heroic: <span className="ult ready grid size-[24px] place-items-center rounded-full"><i className="grid size-[20px] place-items-center rounded-full bg-[#43246b]"><Emblem name="heroic" className="w-[72%] fill-white" /></i></span>,
  lead: <span className="grid h-[24px] w-[28px] place-items-center bg-linear-to-b from-gold/45 to-transparent font-head text-[17px]/none font-bold text-gold">10</span>,
  danger: <span className="size-[22px] animate-pulse rounded-full border-[3px] border-[#ffa53a] bg-[#ffa53a]/30 motion-reduce:animate-none" />,
  marks: (
    <svg viewBox="0 0 30 26" className="w-[30px]">
      <path d="M0 11.500h30v3H0z" fill="#4b3f86" />
      <path d="M6 0l4.500 4.500L6 9 1.500 4.500zM24 6h1.500v5H24z" className="fill-[#46a6ff]" />
      <path d="M12 18h7v7h-7zM27 15h1.500v5H27z" className="fill-[#ff4d5e]" />
    </svg>
  ),
  gold: <span className="h-[4px] w-[28px] bg-gold" />,
  guess: <svg viewBox="0 0 24 18" className="w-[24px] fill-none stroke-quiet stroke-[2.500]"><path d="M2 6q5-6 10-2t10-2M2 15q5-6 10-2t10-2" /></svg>,
};

export default function Help({ map }) {
  const state = usePlayer((s) => s);
  const node = useRef(null);
  useEffect(() => {
    const dialog = node.current;
    dialog.showModal();
    dialog.focus(); // and not its button, so that the arrows scroll
    return () => dialog.close(); // which gives the keyboard back to where it was
  }, []);

  return (
    <dialog
      ref={node}
      id="help"
      tabIndex={-1}
      aria-labelledby="help-title"
      className="pointer-events-auto m-auto max-h-[calc(100dvh-24px)] w-[min(940px,calc(100vw-16px))] max-w-none overflow-y-auto overscroll-contain border border-edge bg-solid p-0 text-[15px]/[1.3] text-text outline-none backdrop:bg-void/60"
      onCancel={(e) => {
        e.preventDefault();
        viewer.toggleHelp(false);
      }}
      onClose={() => viewer.toggleHelp(false)}
      onClick={(e) => outside(e, node.current) && viewer.toggleHelp(false)}
    >
      <div className="px-6 pb-5 upright:px-4">
        <header className="sticky top-0 z-1 -mx-6 flex items-center justify-between bg-solid px-6 pt-3 pb-2 upright:-mx-4 upright:px-4">
          <h2 id="help-title" className="font-head text-[24px]/[1.2] font-bold">{t('help')}</h2>
          <button type="button" className="-mr-2 flex h-10 items-center gap-2 px-2.5 text-[28px]/none hover:bg-hover" aria-label={t('close')} onClick={() => viewer.toggleHelp(false)}><Key>Esc</Key>×</button>
        </header>
        <div className="grid gap-x-10 gap-y-4 min-[700px]:grid-cols-2">
          {SECTIONS.map(({ title, rows }) => (
            <section key={title}>
              <h3 className={HEADING}>{t(title)}</h3>
              <dl>{rows.filter(({ needs }) => !needs || state[needs]).map((row) => <Row key={row.say[0]} {...row} />)}</dl>
            </section>
          ))}
          <section className="min-[700px]:col-span-2">
            <h3 className={HEADING}>{t('help.signs')}</h3>
            <ul className="grid gap-x-10 gap-y-2.5 pt-1 min-[700px]:grid-cols-2">
              {SIGNS.map((sign) => (
                <li key={sign} className="flex items-center gap-3">
                  <span className="grid w-[32px] flex-none place-items-center" aria-hidden="true">{DRAWN[sign]}</span>
                  {t(`help.${sign}`)}
                </li>
              ))}
            </ul>
          </section>
          {goalsOf(map).length > 0 && (
            <section className="min-[700px]:col-span-2">
              <h3 className={HEADING}>{mapName(map)}</h3>
              <Goals map={map} className="gap-x-8 gap-y-2.5 pt-1 min-[700px]:auto-cols-fr min-[700px]:grid-flow-col" />
            </section>
          )}
        </div>
      </div>
    </dialog>
  );
}
