// What stands in front of everything while a replay opens: the battleground's name over the
// painting the game itself shows there, when the viewer has it.
import { usePlayer } from '../hooks.js';
import { mapName } from '../text.js';

export default function Cover({ status }) {
  const cover = usePlayer((s) => s.cover);
  const progress = usePlayer((s) => s.progress);
  if (!cover) return null;
  const { map, painting, lifting } = cover;
  const part = progress?.stages ? progress.stage / progress.stages : 1;
  return (
    <div id="cover" className={`night fixed inset-0 z-1 flex flex-col items-center justify-end transition-opacity duration-500 ease-[ease] ${lifting ? 'pointer-events-none opacity-0' : ''}`}>
      {painting && <img key={painting.image.src} src={painting.image.src} alt="" className="absolute inset-0 size-full animate-appear object-cover" />}
      <div className="relative grid w-full justify-items-center gap-1.5 bg-[linear-gradient(transparent,rgb(11_9_26/0.9)_70%)] px-6 pt-[90px] pb-[clamp(20px,6vh,56px)] text-center">
        <strong className="font-head text-[clamp(34px,6vw,72px)]/none font-bold text-balance uppercase [text-shadow:0_2px_12px_#000]">{mapName(map)}</strong>
        <p role="status" className="min-h-[1.45em] text-[17px] tabular-nums">{status}</p>
        <i className="mt-1.5 h-1 w-[min(420px,80%)] bg-white/20"><i className="block h-full bg-gold" style={{ width: `${part * 100}%` }} /></i>
      </div>
    </div>
  );
}
