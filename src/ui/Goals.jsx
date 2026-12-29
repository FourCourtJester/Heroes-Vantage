// What a battleground is about, in the three lines the game itself shows while it loads:
// over the map until the gates open, and in the help.
import { useRef } from 'react';
import { useFrame, useMoment } from '../hooks.js';
import { LOOPS_PER_SECOND } from '../model/constants.js';
import { clamp } from '../model/maths.js';
import { goalsOf, mapName } from '../text.js';

const FADE = 1.5 * LOOPS_PER_SECOND;

export const Goals = ({ goals, className }) => (
  <ol className={`grid ${className}`}>
    {goals.map(([title, text], i) => (
      <li key={i}>
        {title && <strong className="block font-head text-[1.15em]/[1.2] font-bold text-balance text-gold">{title}</strong>}
        <span className="mt-1 block text-pretty">{text}</span>
      </li>
    ))}
  </ol>
);

export default function Briefing({ model }) {
  const node = useRef(null);
  const before = useMoment((time) => time < model.gates);
  useFrame((time) => {
    if (node.current) node.current.style.opacity = clamp((model.gates - time) / FADE);
  });
  const goals = goalsOf(model.map);
  if (!before || !goals.length) return null;
  return (
    <section ref={node} id="briefing" className="absolute top-1/2 left-1/2 w-[min(840px,calc(100vw-24px))] -translate-1/2 border border-edge bg-panel px-7 pt-4 pb-5 text-[16px]/[1.35] upright:px-4 upright:text-[15px]/[1.3] sideways:w-[calc(100vw-2*var(--wing)-16px)] sideways:px-3 sideways:py-2 sideways:text-[12px]/[1.25]">
      <h2 className="mb-2.5 border-b border-edge pb-1.5 text-center font-head text-[24px]/[1.2] font-bold uppercase sideways:hidden">{mapName(model.map)}</h2>
      <Goals goals={goals} className="grid-flow-col auto-cols-fr gap-7 upright:grid-flow-row upright:gap-3 sideways:gap-3" />
    </section>
  );
}
