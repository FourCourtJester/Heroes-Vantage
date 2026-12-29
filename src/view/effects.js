// The passing effects of a fight. Each takes an `age` or `level` from 0 to 1 worked out
// from the match time, so they pause and rewind like everything else. `calm` is for viewers
// who asked for less motion.
import { easeOut } from '../model/maths.js';

export const TAU = Math.PI * 2;

/** Starts a path that is a whole circle, to fill or to draw. */
export function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}
export const OMEN = '#ffa53a'; // about to die, whichever the side
export const HEROIC = '#d3a0ff'; // a heroic ability, whichever the side
const BEATS = 1.8; // a second; slow enough not to flicker

/** A streak from a hero to where they aimed. `end` marks a spot that was really reached. */
export function streak(ctx, from, to, end, age, colour, r, calm) {
  const [head, tail] = calm ? [1, 0] : [easeOut(age * 2.4), easeOut((age - 0.2) / 0.8)];
  const at = (t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  const [x0, y0] = at(tail);
  const [x1, y1] = at(head);
  const fade = Math.min(1, (1 - age) * 2);
  if (Math.hypot(x1 - x0, y1 - y0) > 1) {
    const paint = ctx.createLinearGradient(x0, y0, x1, y1);
    paint.addColorStop(0, `${colour}00`);
    paint.addColorStop(end ? 1 : 0.6, colour);
    if (!end) paint.addColorStop(1, `${colour}00`);
    ctx.lineCap = 'round';
    ctx.strokeStyle = paint;
    ctx.globalAlpha = fade * 0.5;
    ctx.lineWidth = r * 0.42;
    line(ctx, x0, y0, x1, y1);
    ctx.globalAlpha = fade;
    ctx.lineWidth = Math.max(1.4, r * 0.11);
    line(ctx, x0, y0, x1, y1);
    ctx.lineCap = 'butt';
  }
  if (end && head > 0.9) {
    ctx.globalAlpha = fade * 0.9;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1.2, r * 0.1);
    ring(ctx, to[0], to[1], r * (calm ? 0.5 : 0.25 + 0.6 * easeOut(age)));
  }
  ctx.globalAlpha = 1;
}

/** A ring thrown off by a hero using an ability. */
export function burst(ctx, x, y, r, age, colour, calm) {
  ctx.globalAlpha = 0.85 * (1 - age) ** 1.5;
  ctx.strokeStyle = colour;
  ctx.lineWidth = r * 0.2 * (1 - age) + 0.6;
  ring(ctx, x, y, r * (calm ? 1.25 : 1.1 + 0.35 * easeOut(age)));
  ctx.globalAlpha = 1;
}

/** The much bigger burst of a heroic ability: a flash, then two rings that spread. */
export function nova(ctx, x, y, r, age, calm) {
  const reach = r * (calm ? 2.2 : 1.4 + 2 * easeOut(age));
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, reach);
  glow.addColorStop(0, HEROIC);
  glow.addColorStop(1, `${HEROIC}00`);
  ctx.fillStyle = glow;
  ctx.globalAlpha = 0.75 * (1 - age) ** 1.4;
  circle(ctx, x, y, reach);
  ctx.fill();
  ctx.strokeStyle = HEROIC;
  for (const late of calm ? [0] : [0, 0.22]) {
    const t = (age - late) / (1 - late);
    if (t < 0) continue;
    ctx.globalAlpha = (1 - t) ** 1.2;
    ctx.lineWidth = r * 0.28 * (1 - t) + 1;
    ring(ctx, x, y, r * (calm ? 1.5 : 1.1 + 2.1 * easeOut(t)));
  }
  ctx.globalAlpha = 1;
}

/** Four corners that snap in on a hero the enemy is aiming at, then fade. */
export function crosshair(ctx, x, y, r, age, colour, calm) {
  const reach = r * (calm ? 1.25 : 1.25 + 0.4 * (1 - easeOut(age * 4)));
  ctx.globalAlpha = Math.min(1, (1 - age) * 2);
  for (const [paint, extra] of [['rgba(6, 4, 18, 0.8)', 2.4], [colour, 0]]) {
    ctx.strokeStyle = paint;
    ctx.lineWidth = Math.max(2, r * 0.15) + extra;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * TAU) / 4;
      ctx.beginPath();
      ctx.arc(x, y, reach, a - 0.34, a + 0.34);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

/** How far through a heartbeat it is, `seconds` of viewing time before the end. */
export const beat = (seconds) => 1 - ((seconds * BEATS) % 1);

/** A heartbeat that grows stronger as the end comes. */
export function omen(ctx, x, y, r, level, seconds, calm) {
  const phase = calm ? 0.35 : beat(seconds);
  const strength = 0.45 + 0.55 * level;
  ctx.fillStyle = OMEN;
  ctx.globalAlpha = strength * (calm ? 0.35 : 0.75 * (1 - phase) ** 2);
  circle(ctx, x, y, r);
  ctx.fill();
  ctx.globalAlpha = strength * (1 - phase ** 2);
  ctx.strokeStyle = OMEN;
  ctx.lineWidth = Math.max(2, r * 0.26 * (1 - phase * 0.6));
  ring(ctx, x, y, r * (1.1 + easeOut(phase) * (0.6 + 0.5 * level)));
  ctx.globalAlpha = 1;
}

function ring(ctx, x, y, r) {
  circle(ctx, x, y, r);
  ctx.stroke();
}

function line(ctx, x0, y0, x1, y1) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}
