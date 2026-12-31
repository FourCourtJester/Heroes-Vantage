// What the match announces. News sits on the side of the team it favours, blue on the left
// and red on the right, and what the objective is doing now sits between them.
// The plans below are functions of the time alone, so seeking back shows the same thing.
import { LOOPS_PER_SECOND } from '../model/constants.js';
import { easeOut } from '../model/maths.js';

export const BANNER_SECONDS = 5;
export const SLOTS = 3;
const ENTER = 0.35;
const LEAVE = 0.45;
const FRESH = 1.6; // seconds an objective glows after it changes

/** Seconds on the viewer's clock: a banner is up equally long however fast the match runs. */
const stretch = (rate) => LOOPS_PER_SECOND * Math.max(1, rate);

export const bannerKind = (e) => (e.type === 'camp' || e.type === 'level' ? 'minor' : 'full');

/**
 * Gives every banner of a match a place in its side's column. The first one up keeps its place;
 * with every place taken, the oldest gives way.
 */
export function planBanners(events, rate) {
  const life = BANNER_SECONDS * stretch(rate);
  const taken = [[], []];
  const plan = [];
  for (const e of events) {
    if (e.type === 'kill' || e.type === 'core' || e.team === null) continue;
    const side = taken[e.team];
    let slot = 0;
    while (slot < SLOTS && side[slot] && side[slot].to > e.loop) slot++;
    if (slot === SLOTS) {
      slot = side.reduce((best, item, i) => (item.e.loop < side[best].e.loop ? i : best), 0);
      side[slot].to = e.loop;
    }
    side[slot] = { e, slot, from: e.loop, to: e.loop + life };
    plan.push(side[slot]);
  }
  return plan;
}

/** Banners up at a moment, with how far each has come in (0 to 1) or gone out again. */
export function bannersAt(plan, loop, rate) {
  const unit = stretch(rate);
  return plan
    .filter((b) => b.from <= loop && b.to > loop)
    .map((b) => {
      const enter = easeOut((loop - b.from) / (ENTER * unit));
      const leave = Math.min(1, (b.to - loop) / (LEAVE * unit));
      return { ...b, enter, leave };
    });
}

/** Objectives under way at a moment, and what there is to say about each. */
export function objectivesAt(spans, loop, rate) {
  return spans
    .filter((s) => s.from <= loop && s.to > loop)
    .map((s) => {
      const marks = s.marks?.map((owners) => owners.filter((o) => o.loop <= loop).at(-1)?.team ?? null);
      const changed = [s.from, ...(s.marks ?? []).flat().map((o) => o.loop), ...(s.left ?? [])];
      const last = Math.max(...changed.filter((l) => l <= loop));
      return {
        span: s,
        wait: s.until === undefined ? null : Math.max(0, Math.ceil((s.until - loop) / LOOPS_PER_SECOND)),
        marks,
        left: s.left?.map((l) => l > loop),
        score: s.tally ? s.tally.filter((e) => e.loop <= loop).at(-1)?.score ?? [0, 0] : null,
        // One holder of everything there is to hold owns the whole line.
        team: s.team ?? (marks?.length && marks.every((m) => m === marks[0]) ? marks[0] : null),
        fresh: Math.max(0, 1 - (loop - last) / (FRESH * stretch(rate))),
      };
    });
}
