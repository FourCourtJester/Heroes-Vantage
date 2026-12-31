// The seek bar, with what happened marked on it. With spoilers hidden it carries no marks and
// reaches only as far as the match has been watched, so it does not tell how long that lasts. Its
// handle would then sit at the end and mean nothing, so it is not shown.
import { useLayoutEffect, useRef, useState } from 'react';
import { useFrame, usePlayer } from '../hooks.js';
import { clamp } from '../model/maths.js';
import { clockText } from '../model/moment.js';
import { player as viewer } from '../player.js';
import { t } from '../text.js';
import { EDGE, drawMarks, eventNear } from '../view/marks.js';
import { headline, sideName } from '../view/names.js';

const REACH = 5; // pixels to either side of the pointer in which it finds something

function Hint({ model, spoilers, x, width }) {
  const node = useRef(null);
  const loop = clamp((x - EDGE) / (width - 2 * EDGE)) * viewer.end;
  const near = spoilers ? eventNear(model.events, loop, (REACH / width) * model.loops) : null;
  useLayoutEffect(() => {
    const half = node.current.offsetWidth / 2;
    node.current.style.left = `${clamp(x, half, width - half)}px`;
  });
  return (
    <div ref={node} id="hint" className="pointer-events-none absolute bottom-[calc(100%+12px)] -translate-x-1/2 border border-edge bg-solid px-2.5 py-1 font-head text-[14px]/[1.3] font-semibold whitespace-nowrap" aria-hidden="true">
      {clockText((near?.loop ?? loop) - model.gates)}
      {near && <>{'  '}<span className={`${sideName(near.team)} ${near.team === null ? '' : 'text-team'}`}>{headline(near, model.players)}</span></>}
    </div>
  );
}

export default function Timeline({ model }) {
  const spoilers = usePlayer((s) => s.spoilers);
  const marks = useRef(null);
  const seek = useRef(null);
  const [over, setOver] = useState(null); // {x, width} while the pointer is on it

  useLayoutEffect(() => {
    const draw = () => drawMarks(marks.current, model, spoilers);
    draw();
    const resized = new ResizeObserver(draw);
    resized.observe(marks.current);
    return () => resized.disconnect();
  }, [model, spoilers]);

  useFrame((time) => {
    const bar = seek.current;
    const [max, value] = [Math.ceil(viewer.end), Math.round(time)];
    if (Number(bar.max) !== max) bar.max = max;
    if (Number(bar.value) !== value) bar.value = value;
    const clock = clockText(time - model.gates);
    if (bar.getAttribute('aria-valuetext') !== clock) bar.setAttribute('aria-valuetext', clock);
  });

  const point = (e) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    setOver({ x: e.clientX - left, width });
  };
  return (
    <div id="timeline" className="relative h-[34px] min-w-0 flex-1" onPointerMove={point} onPointerLeave={() => setOver(null)}>
      <canvas ref={marks} id="marks" className="absolute inset-0 size-full" aria-hidden="true" />
      <input
        ref={seek}
        id="seek"
        type="range"
        min="0"
        step="1"
        className={`seeker absolute inset-0 m-0 size-full ${spoilers ? '' : '[--handle:transparent]'}`}
        aria-label={t('time')}
        title={t('time')}
        onInput={(e) => viewer.seek(Number(e.currentTarget.value))}
      />
      {over && <Hint model={model} spoilers={spoilers} {...over} />}
    </div>
  );
}
