// The game's own way out: Esc stops the match and brings up a menu. Its first page is a list of
// what to do, and its second is what the battleground is about.
import { useEffect, useRef } from 'react';
import { usePlayer } from '../hooks.js';
import { player as viewer } from '../player.js';
import { goalsOf, mapName, t } from '../text.js';
import { Goals } from './Goals.jsx';
import Key from './Key.jsx';
import LanguagePicker from './LanguagePicker.jsx';
import { outside } from './outside.js';

const ITEM = 'flex min-h-[46px] w-full items-center justify-center border border-edge bg-hover px-4 py-2 text-center font-head text-[18px]/[1.2] font-semibold';
const PRESS = 'hover:border-accent hover:bg-accent';

/** One line of the list. It closes the menu before it does what it says, so the match goes on. The game's words can end in a key. */
const Item = ({ say, id, act = () => {}, stay = false }) => (
  <button
    type="button"
    id={id}
    className={`${ITEM} ${PRESS}`}
    onClick={() => {
      if (!stay) viewer.showMenu(null);
      act();
    }}
  >
    {t(say).replace(/\s*[(（].*/, '')}
  </button>
);

/** How loud the music, the voices or the effects are. The switch keeps the level for when they come back. */
const Loudness = ({ what, say, hotkey, onDone }) => {
  const { on, level } = usePlayer((state) => state[what]);
  return (
    <div className={`${ITEM} justify-between! gap-4`}>
      <label className="flex flex-none cursor-pointer items-center gap-3 text-left">
        <input id={`${what}-on`} type="checkbox" className="size-[18px] flex-none cursor-pointer accent-accent" checked={on} onChange={() => viewer.toggleSound(what)} />
        {t(say)}
        {hotkey && <Key>{hotkey}</Key>}
      </label>
      <input
        id={`${what}-level`}
        type="range"
        min="0"
        max="100"
        step="5"
        className={`w-[120px] min-w-[70px] cursor-pointer accent-accent ${on ? '' : 'opacity-40'}`}
        aria-label={t(say)}
        value={level}
        onChange={(e) => viewer.setLoudness(what, Number(e.target.value))}
        onPointerUp={onDone}
        onKeyUp={(e) => /^(Arrow|Home|End|Page)/.test(e.key) && onDone?.()}
      />
    </div>
  );
};

const List = ({ map, sounds }) => (
  <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
    <Item id="menu-back" say="menu.back" />
    {goalsOf(map).length > 0 && <Item id="menu-goals" say="objectives" stay act={() => viewer.showMenu('objectives')} />}
    <Item id="menu-scores" say="scoreboard" act={() => viewer.showScores(false, true)} />
    {sounds && (
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-2">
        <Loudness what="music" say="music" hotkey="Ctrl+M" />
        <Loudness what="voice" say="announcers" hotkey="Ctrl+S" onDone={() => viewer.trySound('voice')} />
        {sounds.effects?.fall && <Loudness what="effects" say="effects" onDone={() => viewer.trySound('effects')} />}
      </div>
    )}
    <label className={`${ITEM} mt-3 justify-between! gap-4`}>
      {t('language')}
      <LanguagePicker className="min-w-0 border border-edge bg-solid px-1.5 py-1 text-[16px] font-normal" />
    </label>
    <Item id="menu-leave" say="menu.leave" stay act={() => viewer.leave()} />
  </div>
);

export default function Menu({ page, map }) {
  const node = useRef(null);
  const goals = page === 'objectives';
  const sounds = usePlayer((state) => state.sounds);
  useEffect(() => {
    const dialog = node.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => node.current.focus(), [page]); // the arrows and Tab start from the top

  return (
    <dialog
      ref={node}
      id="menu"
      tabIndex={-1}
      aria-labelledby="menu-title"
      className={`pointer-events-auto m-auto max-h-[calc(100dvh-24px)] max-w-none overflow-y-auto overscroll-contain border border-edge bg-solid px-7 pt-4 pb-6 text-[17px]/[1.35] text-text outline-none backdrop:bg-void/60 upright:px-4 ${goals ? 'w-[min(var(--column,840px),calc(100vw-24px))]' : 'w-[min(440px,calc(100vw-24px))]'}`}
      onCancel={(e) => {
        e.preventDefault();
        viewer.showMenu(null);
      }}
      onClose={() => viewer.showMenu(null)}
      onClick={(e) => outside(e, node.current) && viewer.showMenu(null)}
    >
      <h2 id="menu-title" className="mb-4 border-b border-edge pb-2 text-center font-head text-[24px]/[1.2] font-bold uppercase">{goals ? mapName(map) : t('menu')}</h2>
      {goals ? (
        <>
          <Goals map={map} className="gap-7 min-[700px]:auto-cols-fr min-[700px]:grid-flow-col" />
          <div className="mx-auto mt-6 grid w-[min(340px,100%)]"><Item id="menu-back" say="menu.back" /></div>
        </>
      ) : <List map={map} sounds={sounds} />}
    </dialog>
  );
}
