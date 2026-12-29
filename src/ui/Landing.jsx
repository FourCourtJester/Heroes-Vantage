// The way in: a replay to choose, and what the viewer may want settled before it starts.
import { useEffect, useRef, useState } from 'react';
import { usePart, usePlayer } from '../hooks.js';
import { player as viewer } from '../player.js';
import { t } from '../text.js';
import { SupportIcon } from './icons.jsx';
import LanguagePicker from './LanguagePicker.jsx';

/** Phones may gray out every file whose ending they don't know, so there any file can be chosen. */
const TOUCH = matchMedia('(pointer: coarse)').matches;

const HOME = 'https://github.com/FourCourtJester/Heroes-Vantage';
// The names are the same in every language.
const SUPPORT = [
  ['GitHub Sponsors', 'https://github.com/sponsors/FourCourtJester', 'heart', 'text-[#ff8fc4]'],
  ['Ko-fi', 'https://ko-fi.com/fourcourtjester', 'mug', 'text-[#ffb35c]'],
];
// By then there are no words in any other language to say it with.
const BROKEN = 'Part of this page did not load. Check your connection and reload the page.';
const SMALL = 'mt-2 text-[15px] text-quiet';

/** A replay can be dropped at any time, a match running or not. */
function useDrop() {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const off = new AbortController();
    const on = (type, listener) => addEventListener(type, listener, { signal: off.signal });
    on('dragover', (e) => {
      e.preventDefault();
      setOver(true);
    });
    on('dragleave', (e) => {
      if (!e.relatedTarget) setOver(false);
    });
    on('drop', (e) => {
      e.preventDefault();
      setOver(false);
      viewer.open(e.dataTransfer.files[0]);
    });
    return () => off.abort();
  }, []);
  return over;
}

function Support() {
  return (
    <p id="support" className="mt-6 flex flex-wrap justify-center gap-3 sideways:mt-3">
      {SUPPORT.map(([name, href, icon, tint]) => (
        <a key={name} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 border border-edge bg-void/60 px-4 py-1.5 text-[16px] text-text no-underline hover:bg-accent/40">
          <SupportIcon name={icon} className={`size-[16px] fill-current ${tint}`} />
          {name}
        </a>
      ))}
    </p>
  );
}

/** For a page that came without the game's pictures: a folder of them to choose. */
function Pack({ away }) {
  const pack = usePlayer((s) => s.pack);
  const folder = useRef(null);
  if (pack && !pack.kept) return null;
  const button = 'border border-edge px-4 py-1.5 text-[15px] hover:bg-accent/30';
  const words = 'mx-auto my-2 max-w-[34em] text-pretty';
  return (
    <details id="pack" className={`mt-5 text-[15px] text-quiet ${away}`}>
      <summary className="cursor-pointer text-link">{t('pack.add')}</summary>
      {pack ? (
        <div id="pack-kept">
          <p className={words}>{t('pack.kept')}</p>
          <button id="pack-drop" type="button" className={button} onClick={() => viewer.dropPack()}>{t('pack.drop')}</button>
        </div>
      ) : (
        <div id="pack-none">
          <p className={words}>{t('pack.about')} <a className="text-link underline" href={`${HOME}#use-the-games-own-pictures`}>{t('pack.how')}</a></p>
          <button id="pack-choose" type="button" className={button} onClick={() => folder.current.click()}>{t('pack.choose')}</button>
          <input
            ref={folder}
            id="pack-folder"
            type="file"
            webkitdirectory=""
            multiple
            hidden
            onChange={(e) => {
              const files = [...e.target.files];
              e.target.value = '';
              viewer.keepPack(files);
            }}
          />
        </div>
      )}
    </details>
  );
}

export default function Landing({ status }) {
  const { broken, busy, front, landing, locale, problem, spoilers } = usePlayer((s) => s);
  const over = useDrop();
  const away = busy ? 'pointer-events-none opacity-40' : '';
  const ready = locale || broken; // nothing is legible until the words are in
  return (
    <main
      id="landing"
      hidden={!landing}
      className={`night fixed inset-0 flex flex-col items-center justify-between gap-6 overflow-auto p-6 sideways:gap-3 sideways:px-6 sideways:py-3 ${ready ? '' : 'invisible'}`}
    >
      {front && (
        <div aria-hidden="true" className="fixed inset-0 animate-appear">
          <img key={front} src={front} alt="" className="size-full object-cover" />
          <i className="absolute inset-0 bg-[linear-gradient(90deg,rgb(11_9_26/0.3),rgb(11_9_26/0.84)_calc(50%-340px),rgb(11_9_26/0.84)_calc(50%+340px),rgb(11_9_26/0.3))]" />
        </div>
      )}
      <div className="relative m-auto w-[min(640px,100%)] text-center">
        <h1 className="font-head text-[clamp(32px,11vw,84px)]/[0.95] font-bold whitespace-nowrap sideways:text-[44px]">Heroes Vantage</h1>
        <p className="mx-auto mt-3 mb-8 max-w-[24em] text-[20px] text-balance sideways:mt-1 sideways:mb-3 sideways:max-w-none sideways:text-[17px]">{t('lead')}</p>
        <label
          id="drop"
          htmlFor="file"
          className={`group grid cursor-pointer justify-items-center gap-2 border-2 border-dashed px-5 py-[30px] has-[+#file:focus-visible]:outline-2 has-[+#file:focus-visible]:outline-offset-3 has-[+#file:focus-visible]:outline-white sideways:py-3 ${over ? 'border-white bg-accent/30' : 'border-edge bg-void/45'} ${away}`}
        >
          <span className="bg-accent px-7 py-2.5 font-head text-[22px]/[1.2] font-bold group-hover:bg-[#7f64ff]">{t('choose')}</span>
          <span className="text-quiet">{t('drop')}</span>
        </label>
        <input
          ref={usePart('file')}
          id="file"
          type="file"
          accept={TOUCH ? undefined : '.StormReplay'}
          className="absolute size-px opacity-0"
          onChange={(e) => {
            const [file] = e.target.files;
            e.target.value = '';
            viewer.open(file);
          }}
        />
        <label className="mt-[18px] inline-flex cursor-pointer items-start gap-2.5 text-left text-[15px] text-quiet sideways:mt-2.5">
          <input id="spoilers-first" type="checkbox" className="mt-[2px] size-[18px] flex-none accent-accent" checked={!spoilers} onChange={() => viewer.toggleSpoilers()} />
          <span><b className="font-bold text-text">{t('spoilers')}</b> {t('spoilers.about')}</span>
        </label>
        <p id="status" role="status" className="mt-4 min-h-[1.45em] text-[18px] sideways:mt-1.5">{status}</p>
        <p id="problem" role="alert" className="text-[#ffb3ba] not-empty:mb-4">{broken ? BROKEN : problem && t(problem)}</p>
        <p className={SMALL}>{t('private')}</p>
        <p className={SMALL}>
          {t('where')}
          <br />
          <span className="wrap-anywhere text-text">Documents\Heroes of the Storm\Accounts\…\Replays\Multiplayer</span>
        </p>
        <Support />
        <Pack away={away} />
      </div>
      <footer className="relative text-center text-[14px] text-quiet">
        <label>{t('language')} <LanguagePicker className="border border-edge bg-solid px-1.5 py-1 text-inherit" /></label>
        <p className="mt-3">{t('fan')} <a className="text-link underline" href={HOME}>{t('source')}</a></p>
        <p>Heroes of the Storm © Blizzard Entertainment, Inc.</p>
      </footer>
    </main>
  );
}
