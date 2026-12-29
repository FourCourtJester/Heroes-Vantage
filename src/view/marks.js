// The timeline's marks: what happened when, blue above the line and red below it.
import { RED } from '../model/constants.js';

export const EDGE = 6; // half the width of the seek bar's thumb, which stops short of both ends
const PAINT = { null: '#f3c65a', 0: '#46a6ff', 1: '#ff4d5e' };

/** Draws the bare line, and on it all that `model` holds unless `told` is false. */
export function drawMarks(canvas, model, told) {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w) return;
  const ratio = devicePixelRatio || 1;
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  const mid = h / 2;
  const at = (loop) => EDGE + (loop / model.loops) * (w - 2 * EDGE);
  ctx.fillStyle = '#4b3f86';
  ctx.fillRect(EDGE, mid - 1.5, w - 2 * EDGE, 3);
  if (!told) return;
  // Where the objective was being fought over.
  ctx.fillStyle = PAINT.null;
  for (const s of model.spans) {
    if (s.team === null && s.until === undefined) ctx.fillRect(at(s.from), mid - 1.5, Math.max(2, at(s.to) - at(s.from)), 3);
  }
  for (const e of model.events) {
    if (e.type === 'camp') continue;
    const x = at(e.loop);
    const up = e.team === RED ? 1 : -1;
    ctx.fillStyle = PAINT[e.team];
    if (e.type === 'kill') {
      ctx.globalAlpha = 0.8;
      ctx.fillRect(x - 0.75, up < 0 ? mid - 7 : mid + 2.5, 1.5, 4.5);
      ctx.globalAlpha = 1;
    } else if (e.type !== 'level' && e.type !== 'wipe') {
      const r = e.type === 'core' ? 5 : 3.4;
      const y = e.team === null ? mid : mid + up * 11.5;
      ctx.beginPath();
      if (e.type === 'building' || e.type === 'core') ctx.rect(x - r, y - r, r * 2, r * 2);
      else {
        ctx.moveTo(x, y - r - 1);
        ctx.lineTo(x + r + 1, y);
        ctx.lineTo(x, y + r + 1);
        ctx.lineTo(x - r - 1, y);
      }
      ctx.fill();
    }
  }
}

/** What lies within `reach` of a time on the line, or null. A kill gives way to the rest. */
export function eventNear(events, loop, reach) {
  let near = null;
  for (const e of events) {
    const far = Math.abs(e.loop - loop);
    if (e.type === 'camp' || far > reach) continue;
    const rank = far + (e.type === 'kill' ? reach * 0.6 : 0);
    if (!near || rank < near.rank) near = { rank, e };
  }
  return near?.e ?? null;
}
