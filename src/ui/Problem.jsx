// What went wrong with a replay, and over a match also how far the next one has been read.
import { usePlayer } from '../hooks.js';
import { player as viewer } from '../player.js';
import { t } from '../text.js';
import IconButton from './IconButton.jsx';
import { Icon } from './icons.jsx';
import Key from './Key.jsx';

/** A `file` this page may not read can still be downloaded, as Discord's can. */
export default function Problem({ words, file, close, className }) {
  return (
    <div
      id="problem"
      role="alert"
      className={words ? `flex items-center gap-3 border border-alarm max-sm:flex-wrap bg-[#4a1022] px-4 py-3 text-left text-[17px]/[1.35] font-bold text-text ${className}` : ''}
    >
      {words && (
        <>
          <Icon name="warning" className="size-[26px] flex-none fill-alarm" />
          <span className="min-w-0 flex-1">{words}</span>
        </>
      )}
      {file && <a href={file} target="_blank" rel="noopener noreferrer" className="pointer-events-auto flex-none bg-alarm text-center max-sm:w-full px-4 py-2 font-head text-void no-underline hover:bg-text">{t('link.download')}</a>}
      {close && <IconButton label="close" bare className="-mr-2 flex h-10 flex-none items-center gap-2 px-2 text-[26px]/none hover:bg-white/10" onClick={close}><Key>Esc</Key>×</IconButton>}
    </div>
  );
}

/** Opening another replay leaves the match alone until that one has been read, so this is said over it. */
export function Opening({ status }) {
  const problem = usePlayer((s) => s.problem);
  const link = usePlayer((s) => s.link);
  const reading = usePlayer((s) => s.busy && !s.cover);
  const place = 'absolute bottom-(--over) left-1/2 z-10 -translate-x-1/2 shadow-[0_6px_24px_rgb(0_0_0/0.6)]';
  if (reading) return <p id="opening" role="status" className={`${place} border border-edge bg-solid px-5 py-2.5 text-[17px] tabular-nums`}>{status}</p>;
  return problem && (
    <Problem words={t(problem)} file={problem === 'error.link' && link} close={() => viewer.forgive()} className={`${place} w-[min(640px,calc(100vw-24px))]`} />
  );
}
