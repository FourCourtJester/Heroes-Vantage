// What a battleground is about, in the three lines the game itself shows while it loads:
// over the map until the gates open, in the menu and in the help.
import { useRef } from 'react';
import { useFrame, useMoment, usePlayer } from '../hooks.js';
import { LOOPS_PER_SECOND } from '../model/constants.js';
import { clamp } from '../model/maths.js';
import { goalPictures } from '../pack.js';
import { goalsOf, mapName } from '../text.js';

const FADE = 1.5 * LOOPS_PER_SECOND;

export function Goals({ map, className }) {
  const pictures = goalPictures(usePlayer((s) => s.pack), map);
  return (
    <ol className={`grid ${className}`}>
      {goalsOf(map).map(([title, text], i) => (
        <li key={i} className={pictures.some(Boolean) ? 'text-center' : ''}>
          {pictures[i] && <img src={pictures[i]} alt="" className="mx-auto mb-3 h-[clamp(64px,11vh,120px)] object-contain object-bottom upright:h-[72px] sideways:hidden" />}
          {title && <strong className="block font-head text-[1.15em]/[1.2] font-bold text-balance text-gold">{title}</strong>}
          <span className="mt-1 block text-balance">{text}</span>
        </li>
      ))}
    </ol>
  );
}

export default function Briefing({ model }) {
  const node = useRef(null);
  const before = useMoment((time) => time < model.gates);
  useFrame((time) => {
    if (node.current) node.current.style.opacity = clamp((model.gates - time) / FADE);
  });
  if (!before || !goalsOf(model.map).length) return null;
  return (
    <section ref={node} id="briefing" className="absolute top-1/2 left-1/2 w-[min(var(--column,840px),calc(100vw-24px))] -translate-1/2 border border-edge bg-panel px-7 pt-4 pb-5 text-[16px]/[1.35] upright:px-4 upright:text-[15px]/[1.3] sideways:w-[calc(100vw-2*var(--wing)-16px)] sideways:px-3 sideways:py-2 sideways:text-[12px]/[1.25]">
      <h2 className="mb-2.5 border-b border-edge pb-1.5 text-center font-head text-[24px]/[1.2] font-bold uppercase sideways:hidden">{mapName(model.map)}</h2>
      <Goals map={model.map} className="grid-flow-col auto-cols-fr gap-7 upright:grid-flow-row upright:gap-3 sideways:gap-3" />
    </section>
  );
}
