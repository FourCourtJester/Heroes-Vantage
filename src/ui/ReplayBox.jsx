// What runs the match, and the tab that puts it away and brings it back.
import { useEffect, useState } from 'react';
import { canFill, toggleFull } from '../fullscreen.js';
import { useMoment, usePart, usePlayer } from '../hooks.js';
import { clockText } from '../model/moment.js';
import { RATES, player as viewer } from '../player.js';
import { t } from '../text.js';
import { Icon } from './icons.jsx';
import IconButton from './IconButton.jsx';
import Key from './Key.jsx';
import LanguagePicker from './LanguagePicker.jsx';
import Timeline from './Timeline.jsx';

const SLIDE = 'duration-300 ease-[ease]';
const LIT = 'hover:bg-[rgb(156_134_255/0.22)]';
const CELL = `h-10 w-10 place-items-center ${LIT} upright:w-8 upright:max-[480px]:w-7 sideways:w-9`;

const TELL = 6000; // how long the tab says how to get the box back, in milliseconds

const Control = ({ className = `grid ${CELL}`, ...props }) => <IconButton className={className} {...props} />;

/** Always there. While the box is away it says what the box would: that it is paused, or the pace. */
function Tab() {
  const boxUp = usePlayer((s) => s.boxUp);
  const rate = usePlayer((s) => s.rate);
  const playing = usePlayer((s) => s.playing);
  const [telling, setTelling] = useState(!boxUp);
  useEffect(() => {
    setTelling(!boxUp);
    if (boxUp) return undefined;
    const quiet = setTimeout(setTelling, TELL, false);
    return () => clearTimeout(quiet);
  }, [boxUp]);
  const small = 'size-[13px] fill-quiet group-hover:fill-white';
  return (
    <IconButton
      ref={usePart('tab')}
      id="tab"
      label={boxUp ? 'box.hide' : 'box.show'}
      hotkey="T"
      aria-controls="replay-box"
      className={`group absolute bottom-[calc(var(--gap)+var(--box,88px)-1px)] left-1/2 flex min-w-[104px] -translate-x-1/2 items-center justify-center gap-1.5 px-[26px] pt-2.5 transition-[bottom] before:absolute before:inset-[10px_0_0] before:-z-1 before:tab-shape before:bg-[linear-gradient(var(--color-edge),var(--color-edge))] before:bg-size-[100%_1px] before:bg-top before:bg-no-repeat before:bg-panel hover:before:bg-hover hover:before:bg-none ${SLIDE} ${boxUp ? 'h-[30px]' : 'h-[38px]'}`}
      onClick={() => viewer.toggleBox()}
    >
      {!boxUp && !playing && <Icon name="pause" className={small} />}
      {!boxUp && rate !== 1 && <span id="pace" className="font-head text-[16px]/none font-bold text-gold">{rate}×</span>}
      {!boxUp && (
        <span
          id="way-back"
          className={`grid transition-[grid-template-columns,opacity,margin] ${SLIDE} ${telling ? 'grid-cols-[1fr]' : '-mr-1.5 grid-cols-[0fr] opacity-0 group-hover:mr-0 group-hover:grid-cols-[1fr] group-hover:opacity-100'}`}
        >
          <span className="flex min-w-0 items-center gap-2 overflow-hidden text-[15px]/none whitespace-nowrap">
            <Key>T</Key>
            {t('box.show')}
          </span>
        </span>
      )}
      <Icon name="chevron" className={`${small} transition-transform ${SLIDE} ${boxUp ? '' : 'rotate-180'}`} />
    </IconButton>
  );
}

function Clock({ model }) {
  const spoilers = usePlayer((s) => s.spoilers);
  const elapsed = useMoment((time) => clockText(time - model.gates));
  return (
    <div className="font-head text-[17px]/none font-semibold whitespace-nowrap tabular-nums upright:grid upright:gap-[3px] upright:text-[14px] sideways:-order-1 sideways:grid sideways:min-w-[38px] sideways:gap-[3px] sideways:text-[14px]">
      <span id="elapsed">{elapsed}</span>
      {spoilers && <span id="total" className="text-quiet before:content-['_/_'] upright:before:content-none sideways:before:content-none">{clockText(model.loops - model.gates)}</span>}
    </div>
  );
}

function Pace() {
  const rate = usePlayer((s) => s.rate);
  const playing = usePlayer((s) => s.playing);
  const pace = 'grid h-10 w-10 place-items-center enabled:hover:bg-[rgb(156_134_255/0.22)] disabled:cursor-default disabled:opacity-35 upright:w-9 sideways:w-9';
  return (
    <div className="relative flex items-center gap-1 upright:justify-center upright:gap-0 sideways:-order-2 sideways:gap-0">
      <Control id="slower" label="slower" hotkey="-" className={pace} disabled={rate === RATES[0]} onClick={() => viewer.shiftRate(-1)}><Icon name="slower" /></Control>
      <Control
        id="play"
        label={playing ? 'pause' : 'play'}
        hotkey="P"
        className={`grid h-10 w-12 place-items-center ${LIT}`}
        onClick={() => viewer.togglePlaying()}
      >
        <Icon name={playing ? 'pause' : 'play'} className="size-[30px] fill-current" />
      </Control>
      <Control id="faster" label="faster" hotkey="+" className={pace} disabled={rate === RATES.at(-1)} onClick={() => viewer.shiftRate(1)}><Icon name="faster" /></Control>
      <output id="rate" htmlFor="slower faster" className="absolute left-[calc(100%+8px)] font-head text-[18px]/none font-bold text-gold upright:static upright:min-w-7 sideways:static sideways:min-w-[30px] sideways:text-[16px]">{rate}×</output>
    </div>
  );
}

function Tools() {
  const pinned = usePlayer((s) => s.pinned);
  const scores = usePlayer((s) => s.held || s.pinned);
  return (
    <div className="flex justify-end gap-[2px] upright:gap-0 sideways:gap-0">
      <label className={`relative grid ${CELL} focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-white`} title={t('language')}>
        <Icon name="globe" />
        <LanguagePicker className="pointer-events-auto absolute inset-0 size-full cursor-pointer bg-solid text-[16px] opacity-0" />
      </label>
      <Control id="scores" label="scoreboard" aria-expanded={scores} aria-controls="scoreboard" onClick={() => viewer.showScores(false, !pinned)}><Icon name="table" /></Control>
      <Control id="open" label="another" onClick={() => viewer.parts.file.click()}><Icon name="folder" /></Control>
      <Control id="home" label="wholeMap" hotkey="Z" onClick={() => viewer.goHome()}><Icon name="whole" /></Control>
      {canFill && <Control id="full" label="fullscreen" hotkey="Alt+Enter" className={`hidden ${CELL} min-[361px]:grid`} onClick={toggleFull}><Icon name="full" /></Control>}
      <Control
        id="helper"
        label="help"
        hotkey="H"
        aria-haspopup="dialog"
        onClick={(e) => {
          if (e.detail) e.currentTarget.blur(); // or closing the help would give it the keyboard
          viewer.toggleHelp(true);
        }}
      >
        <Icon name="help" />
      </Control>
      <Control id="tuck" label="box.hide" hotkey="T" className={`grid ${CELL} upright:max-[480px]:hidden`} onClick={() => viewer.toggleBox()}><Icon name="tuck" /></Control>
    </div>
  );
}

export default function ReplayBox({ model }) {
  const boxUp = usePlayer((s) => s.boxUp);
  const spoilers = usePlayer((s) => s.spoilers);
  return (
    <>
      <Tab />
      <section
        ref={usePart('box')}
        id="replay-box"
        className={`pointer-events-auto absolute bottom-(--gap) left-1/2 w-[min(880px,calc(100%-24px))] -translate-x-1/2 border border-edge bg-panel px-4 py-2 transition-[translate,visibility] upright:px-2 upright:py-1.5 sideways:flex sideways:w-[calc(100%-8px)] sideways:items-center sideways:gap-2.5 sideways:px-1.5 sideways:py-0 ${SLIDE} ${boxUp ? '' : 'invisible translate-y-[calc(100%+var(--gap))]'}`}
        aria-label={t('controls')}
        inert={!boxUp}
      >
        <div className="track flex items-center gap-1.5 sideways:min-w-0 sideways:flex-1">
          <Timeline model={model} />
          <IconButton
            id="spoilers"
            label="spoilers"
            hotkey="S"
            aria-pressed={!spoilers}
            className={`grid h-[30px] w-[34px] flex-none place-items-center ${spoilers ? LIT : 'bg-white'}`}
            onClick={() => viewer.toggleSpoilers()}
          >
            <Icon name="spoilers" className={`size-[21px] ${spoilers ? 'fill-quiet' : 'fill-ink'}`} />
          </IconButton>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center upright:grid-cols-[auto_1fr_auto] sideways:contents">
          <Clock model={model} />
          <Pace />
          <Tools />
        </div>
      </section>
    </>
  );
}
