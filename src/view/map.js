// Draws one instant of the match onto the canvas.
import { aboutAt, coreAt } from '../model/about.js';
import { HERO_WARNING, LOOPS_PER_SECOND } from '../model/constants.js';
import { clamp } from '../model/maths.js';
import {
  campUp, doom, during, heroesAt, nextDeath, pathAt, recent, teamAt, trackAt, warning,
} from '../model/moment.js';
import { clarity, eyesAt } from '../model/sight.js';
import { siegeAt } from '../model/siege.js';
import { spottedAt, veil } from '../model/stealth.js';
import { backdropOf } from './backdrop.js';
import { nudges, placeLabels } from './crowd.js';
import { PATHS } from './emblems.js';
import { HEROIC, OMEN, TAU, burst, circle, crosshair, nova, omen, streak } from './effects.js';
import { abilityKey, abilityName, heroName, t } from '../text.js';
import { Fog } from './fog.js';
import { heroHue, monograms } from './monogram.js';

const TEAM = ['#46a6ff', '#ff4d5e'];
const TEAM_LIT = ['#b4dcff', '#ffbcc2'];
const TEAM_DEEP = ['#123a75', '#6d1626'];
const GOLD = '#f3c65a';
const VOID = 'rgb(11, 9, 26)';
const FONT = '"Heroes Metronic", "Saira Condensed", sans-serif';
const FIGHT_RATE = 4; // played faster than this, single abilities are only noise
const CAST_LOOPS = 10;
const HEROIC_LOOPS = 26;
const SHOWN_LOOPS = 24; // how long an ability's icon stays on whoever used it
const HEROIC_SHOWN_LOOPS = 48;
const THREAT_LOOPS = 16;
const CROWD_LOOPS = 2; // between the moments a marker's place in a crowd is averaged over
const AIM_UNITS = 12; // a streak shows a direction, so a far-off cursor need not be reached
const GHOST = 0.4; // how strongly the picked hero still shows where the fog hides them
const HEART = { hurt: '#ffcf5c', critical: '#ff6a2b' }; // what glows inside a damaged core
const SUMMON = { 1: [0.6, 2.6, 8], 2: [1.05, 4.6, 14], 3: [1.7, 7.5, 21] }; // how wide a summoned unit is, see size()
const SMALL = { minion: true, undead: true, catapult: true, merc: true };
const colour = (team) => (team === null ? GOLD : TEAM[team]);

export class MapView {
  constructor(canvas, camera) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.camera = camera;
    this.hover = null; // screen position of the pointer
    this.picked = null; // the hero body being followed by eye
    this.side = null; // the team whose view this is, or null to see everything
    this.fog = new Fog();
    this.heroes = [];
    this.marks = []; // everything else that has something to tell: {x, y, r, thing}
    this.signs = []; // and what lies on the heroes: the abilities they used
    this.widths = new Map();
  }

  /** `ground` is only there, painted by the worker, when `art` has no picture of it. */
  show(model, art, ground) {
    this.model = model;
    this.picked = null;
    const { image, scale, left, top } = art?.ground ?? { image: canvasOf(ground), scale: ground.scale, left: 0, top: model.size.h };
    this.ground = image;
    this.backdrop = backdropOf(art?.painting, VOID);
    this.scale = scale; // dots to a map cell
    this.corner = [left, top];
    this.faces = art?.players.map((p) => p.bodies) ?? null;
    this.misha = art?.misha ?? null;
    this.art = art;
    // An objective that opens somewhere is worth a ring there too.
    const opened = model.spans.filter((s) => s.x !== undefined).map((s) => ({ ...s, loop: s.from }));
    this.news = [...model.events, ...opened].sort((a, b) => a.loop - b.loop);
    this.name(model);
  }

  /**
   * `rate` is the playing speed; `calm` swaps movement in the effects for steady marks; `asked`
   * is what has its card up.
   */
  draw(loop, ratio, { rate = 1, calm = false, asked = null } = {}) {
    const { ctx, camera, model } = this;
    this.rate = rate;
    this.calm = calm;
    this.loop = loop;
    this.marks = [];
    this.signs = [];
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = VOID;
    ctx.fillRect(0, 0, camera.width, camera.height);
    ctx.lineJoin = 'round';
    ctx.imageSmoothingQuality = 'high';
    if (this.backdrop) fill(ctx, this.backdrop, camera.width, camera.height);
    const [left, top] = camera.toScreen(...this.corner);
    const k = camera.zoom / this.scale;
    ctx.drawImage(this.ground, left, top, this.ground.width * k, this.ground.height * k);

    this.sites(loop);
    this.shafts(loop);
    this.camps(loop);
    this.structures(loop);
    this.eyes = this.side === null ? null : eyesAt(model, this.side, loop);
    if (this.eyes) this.fog.draw(ctx, camera, this.eyes, model.walls);
    this.troops(loop);
    this.summons(loop);
    this.pings(loop);
    this.halo(this.markOf(asked));
    this.place(loop);
    this.bears(loop);
    this.casts(loop);
    this.tokens(loop);
    const { plain, heroic } = this.used(loop, asked);
    for (const use of plain) this.sign(use, asked);
    this.captions();
    for (const use of heroic) this.sign(use, asked);
  }

  /** How clearly the side being watched sees something of `team` at a spot, from 0 to 1. */
  sees(team, x, y, eyes = this.eyes) {
    return !eyes || team === this.side ? 1 : clarity(eyes, x, y, this.model.walls);
  }

  /** How clearly a hero shows to whoever is watching, from 0 to 1. */
  clearOf({ player: { team }, body, x, y, gone }, loop, eyes = this.eyes) {
    if (gone) return this.sees(team, x, y, eyes);
    const enemy = !!eyes && team !== this.side;
    const seen = enemy ? Math.max(this.sees(team, x, y, eyes), spottedAt(body, loop)) : 1;
    return seen * veil(body, loop, enemy);
  }

  /** The heartbeat of something about to be destroyed. */
  dying(end, loop, seconds, x, y, r) {
    const level = doom(end, loop, warning(seconds, this.rate));
    if (level) omen(this.ctx, x, y, r, level, (end - loop) / LOOPS_PER_SECOND / this.rate, this.calm);
  }

  /** Screen size for something `units` wide on the map, kept within a readable range. */
  size(units, min, max) {
    return clamp(units * this.camera.zoom, min, max);
  }

  sites(loop) {
    const { ctx, camera, model } = this;
    const r = this.size(4.2, 10, 52);
    const seen = [];
    for (const u of model.units) {
      if (u.born > loop) break;
      if (!(u.kind === 'site' || u.kind === 'watch') || (u.died !== null && u.died <= loop)) continue;
      const [x, y] = camera.toScreen(u.path[1], u.path[2]);
      // Two beacons on one spot are one place to the viewer.
      const team = teamAt(u, loop);
      if (seen.some((s) => Math.hypot(s[0] - x, s[1] - y) < r * 0.6)) continue;
      seen.push([x, y]);
      const c = team === null ? 'rgba(226, 216, 255, 0.75)' : TEAM[team];
      if (model.awake.some((p) => p.from <= loop && p.to > loop && Math.hypot(p.x - u.path[1], p.y - u.path[2]) < 1)) this.awake(x, y, r, loop);
      const size = u.kind === 'watch' ? r * 0.6 : r;
      this.marks.push({ x, y, r: size, thing: u });
      circle(ctx, x, y, size);
      ctx.fillStyle = team === null ? 'rgba(190, 170, 255, 0.10)' : `${TEAM[team]}30`;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = c;
      ctx.stroke();
      circle(ctx, x, y, size * 0.72);
      ctx.setLineDash([size * 0.28, size * 0.285]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (camera.zoom > 7) this.caption(t(u.label), x, y + size + 12, 'rgba(236, 233, 255, 0.85)', 12);
    }
  }

  /** The ways into the Haunted Mines and out again, lit while the mines are open. */
  shafts(loop) {
    const { ctx, camera, model } = this;
    const open = model.spans.some((s) => s.key === 'mines' && s.from <= loop && loop < s.to);
    const r = this.size(2.4, 8, 26);
    for (const u of model.units) {
      if (u.born > loop) break;
      if (u.kind !== 'shaft') continue;
      const [x, y] = camera.toScreen(u.path[1], u.path[2]);
      this.marks.push({ x, y, r, thing: u });
      if (open) this.awake(x, y, r, loop);
      ctx.globalAlpha = open ? 1 : 0.5;
      circle(ctx, x, y, r);
      ctx.fillStyle = open ? '#4a3510' : '#1b1730';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = open ? GOLD : '#a79fce';
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.strokeStyle = 'transparent';
      emblem(ctx, 'mine', x, y, r * 0.62);
      ctx.globalAlpha = 1;
      if (camera.zoom > 7) this.caption(t(u.label), x, y + r + 12, 'rgba(236, 233, 255, 0.85)', 12);
    }
  }

  /** Light round a spot that something can be taken from right now. */
  awake(x, y, r, loop) {
    const { ctx } = this;
    const beat = this.calm ? 0.5 : 0.5 + 0.5 * Math.sin((loop / LOOPS_PER_SECOND) * 3);
    const glow = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.7);
    glow.addColorStop(0, `rgba(255, 214, 110, ${0.4 + 0.2 * beat})`);
    glow.addColorStop(1, 'rgba(255, 214, 110, 0)');
    ctx.fillStyle = glow;
    circle(ctx, x, y, r * 1.7);
    ctx.fill();
  }

  camps(loop) {
    const { ctx, camera, model } = this;
    const r = this.size(1.7, 6, 15);
    for (const camp of model.camps) {
      const [x, y] = camera.toScreen(camp.x, camp.y);
      const up = campUp(camp, loop);
      const size = camp.boss ? r * 1.5 : r;
      this.marks.push({ x, y, r: size, thing: camp });
      ctx.globalAlpha = up ? 1 : 0.35;
      polygon(ctx, x, y, size, 4, 0);
      ctx.fillStyle = up ? '#4a3510' : '#1b1730';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = up ? GOLD : '#a79fce';
      ctx.stroke();
      if (up) {
        polygon(ctx, x, y, size * (camp.boss ? 0.5 : 0.36), 4, 0);
        ctx.fillStyle = GOLD;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  structures(loop) {
    const { ctx, camera, model } = this;
    for (const s of model.structures) {
      if (s.born > loop) continue;
      const [x, y] = camera.toScreen(s.x, s.y);
      if (x < -60 || y < -60 || x > camera.width + 60 || y > camera.height + 60) continue;
      const team = teamAt(s, loop);
      const wall = s.kind === 'wall' || s.kind === 'gate';
      if (!wall) this.marks.push({ x, y, r: s.kind === 'tower' || s.kind === 'well' ? this.size(1.1, 3.4, 13) : this.keepSize(s.kind), thing: s, edge: EDGES[s.kind] });
      if (s.died !== null && s.died <= loop) {
        this.rubble(s, x, y);
        continue;
      }
      ctx.fillStyle = team === null ? '#4a3d18' : TEAM_DEEP[team];
      ctx.strokeStyle = colour(team);
      if (wall) {
        const r = this.size(0.95, 1.6, 9);
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = colour(team);
        if (s.kind === 'gate') ctx.globalAlpha = 0.45;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        ctx.globalAlpha = 1;
      } else if (s.kind === 'tower') {
        const r = this.size(1.1, 3.4, 13);
        ctx.lineWidth = 1.4;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        ctx.strokeRect(x - r, y - r, r * 2, r * 2);
        this.dying(s.died, loop, 3, x, y, r);
      } else if (s.kind === 'well') {
        const r = this.size(1.1, 3.4, 13);
        circle(ctx, x, y, r);
        ctx.lineWidth = 1.4;
        ctx.fillStyle = '#0c2b2e';
        ctx.fill();
        ctx.stroke();
        circle(ctx, x, y, r * 0.4);
        ctx.fillStyle = '#7ff0d8';
        ctx.fill();
      } else {
        this.stronghold(s.kind, x, y, team, s.kind === 'core' ? siegeAt(model, s, loop) : null);
        this.dying(s.died, loop, 5, x, y, this.keepSize(s.kind));
        if (s.kind === 'core') this.health(coreAt(model, s, loop), x, y, this.keepSize(s.kind), team);
      }
    }
  }

  /** What a damaged core has left, under it. */
  health(state, x, y, r, team) {
    if (!state) return;
    const { ctx } = this;
    const [w, h] = [r * 2.2, Math.max(4, r * 0.18)];
    const [left, top] = [x - w / 2, y + r + 5];
    ctx.fillStyle = 'rgba(8, 5, 22, 0.85)';
    ctx.fillRect(left - 1.5, top - 1.5, w + 3, h + 3);
    ctx.fillStyle = TEAM[team];
    ctx.fillRect(left, top, w * (state.left / state.max), h);
    if (r > 22) this.caption(`${state.left} / ${state.max}`, x, top + h + 11, '#fff', 13);
  }

  keepSize(kind) {
    if (kind === 'core') return this.size(4.4, 15, 54);
    return kind === 'keep' ? this.size(2.9, 10, 36) : this.size(2.4, 8.5, 30);
  }

  /** `state` is how a core stands, if that can be told. */
  stronghold(kind, x, y, team, state) {
    const { ctx } = this;
    const c = colour(team);
    const r = this.keepSize(kind);
    // The light of a damaged core shows past the crowd around it.
    const [light, far] = HEART[state] ? [HEART[state], r * 2.8] : [c, r * 2];
    const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, far);
    glow.addColorStop(0, `${light}${HEART[state] ? 'aa' : '66'}`);
    glow.addColorStop(1, `${light}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(x - far, y - far, far * 2, far * 2);
    ctx.fillStyle = team === null ? '#4a3d18' : TEAM_DEEP[team];
    ctx.lineWidth = Math.max(1.6, r * 0.1);
    ctx.strokeStyle = c;
    if (kind === 'core') {
      EDGES.core(ctx, x, y, r);
      ctx.fill();
      ctx.stroke();
      if (state === 'shielded') shield(ctx, x, y, r * 0.62);
      else polygon(ctx, x, y, r * 0.5, 6, Math.PI / 6);
      ctx.fillStyle = HEART[state] ?? '#fff';
      ctx.shadowColor = HEART[state] ?? c;
      ctx.shadowBlur = r;
      ctx.fill();
      ctx.shadowBlur = 0;
      if (HEART[state]) cracks(ctx, x, y, r, state === 'critical' ? 4 : 2);
      return;
    }
    EDGES[kind](ctx, x, y, r);
    ctx.fill();
    ctx.stroke();
  }

  rubble(s, x, y) {
    if (s.kind === 'wall' || s.kind === 'gate') return;
    const { ctx } = this;
    const big = s.kind === 'fort' || s.kind === 'keep' || s.kind === 'core';
    const r = big ? this.size(1.6, 5, 20) : this.size(0.7, 2, 8);
    ctx.strokeStyle = 'rgba(8, 6, 20, 0.75)';
    ctx.lineWidth = Math.max(1.5, r * 0.34);
    ctx.beginPath();
    ctx.moveTo(x - r, y - r);
    ctx.lineTo(x + r, y + r);
    ctx.moveTo(x + r, y - r);
    ctx.lineTo(x - r, y + r);
    ctx.stroke();
  }

  troops(loop) {
    const { ctx, camera, model } = this;
    this.labels = []; // drawn last, clear of the heroes
    for (const u of model.units) {
      if (u.born > loop) break;
      if (u.kind === 'site' || u.kind === 'watch' || u.kind === 'shaft' || u.kind === 'misha' || u.kind === 'summon' || (u.died !== null && u.died <= loop)) continue;
      const at = pathAt(u.path, loop);
      const [x, y] = camera.toScreen(at.x, at.y);
      if (x < -60 || y < -60 || x > camera.width + 60 || y > camera.height + 60) continue;
      const team = teamAt(u, loop);
      const clear = u.plain ? 1 : this.sees(team, at.x, at.y);
      if (!clear) continue;
      ctx.globalAlpha = clear;
      const c = colour(team);
      const last = SMALL[u.kind] && doom(u.died, loop, warning(0.5, this.rate)) > 0;
      ctx.fillStyle = last ? OMEN : c;
      ctx.strokeStyle = 'rgba(8, 6, 20, 0.85)';
      ctx.lineWidth = 1;
      if (u.kind === 'minion' || u.kind === 'undead') {
        const r = this.size(0.45, 1.9, 6);
        if (u.kind === 'undead') {
          this.marks.push({ x, y, r, thing: u });
          if (!last) ctx.fillStyle = '#f4efff';
        }
        circle(ctx, x, y, r);
        ctx.fill();
        ctx.stroke();
      } else if (u.kind === 'catapult' || u.kind === 'merc') {
        polygon(ctx, x, y, this.size(0.95, 4, 12), ...(u.kind === 'merc' ? [3, 0] : [4, Math.PI / 4]));
        ctx.fill();
        ctx.stroke();
      } else if (u.kind === 'pickup') {
        const r = this.size(1.2, 5, 13);
        this.marks.push({ x, y, r, thing: u, edge: u.label === 'skull' ? EDGES.skull : EDGES.pickup });
        ctx.fillStyle = team === null ? '#e8dcff' : c;
        if (u.label === 'skull') emblem(ctx, 'wipe', x, y, r * 1.15);
        else {
          EDGES.pickup(ctx, x, y, r);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        // Wide enough to show round the marker of the hero riding it.
        const r = this.size(2.9, 14, 34) * (during(u.ridden, loop) ? 1.6 : 1);
        this.marks.push({ x, y, r, thing: u, edge: EDGES.titan });
        EDGES.titan(ctx, x, y, r);
        ctx.fillStyle = team === null ? '#4a3510' : TEAM_DEEP[team];
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = c;
        ctx.stroke();
        polygon(ctx, x, y, r * 0.45, 3, 0);
        ctx.fillStyle = c;
        ctx.fill();
        this.dying(u.died, loop, 4, x, y, r);
        this.labels.push(this.label(t(u.label), x, [y - r - 11, y + r + 12], GOLD, 14));
      }
    }
    ctx.globalAlpha = 1;
  }

  /** The letters on each marker, in the language now chosen. */
  name(model) {
    this.names = monograms(model.players.map(heroName));
  }

  /** Rings that spread from where something just happened. */
  pings(loop) {
    const { ctx, camera } = this;
    const life = 2 * LOOPS_PER_SECOND;
    for (const e of this.news) {
      if (e.loop > loop) break;
      const age = (loop - e.loop) / life;
      if (age >= 1 || e.x === undefined) continue;
      // Everyone hears of a camp or a building, but a body lies unseen in the fog.
      if (e.type === 'kill' && this.sees(1 - e.team, e.x, e.y) < 0.5) continue;
      const [x, y] = camera.toScreen(e.x, e.y);
      const reach = e.type === 'kill' ? 26 : 54;
      circle(ctx, x, y, 8 + reach * (1 - (1 - age) ** 2));
      ctx.globalAlpha = (1 - age) * 0.9;
      ctx.strokeStyle = colour(e.team);
      ctx.lineWidth = 3 * (1 - age) + 0.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  /** What the heroes summoned: plain hexagons in the colour of their side. */
  summons(loop) {
    const { ctx, camera, model } = this;
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(8, 6, 20, 0.85)';
    for (const u of model.units) {
      if (u.born > loop) break;
      if (u.kind !== 'summon' || (u.died !== null && u.died <= loop)) continue;
      const at = pathAt(u.path, loop);
      const [x, y] = camera.toScreen(at.x, at.y);
      if (x < -20 || y < -20 || x > camera.width + 20 || y > camera.height + 20) continue;
      const clear = this.sees(u.team, at.x, at.y);
      if (!clear) continue;
      const r = this.size(...SUMMON[u.size]);
      this.marks.push({ x, y, r, thing: u, edge: EDGES.hero });
      ctx.globalAlpha = clear;
      ctx.fillStyle = doom(u.died, loop, warning(0.5, this.rate)) > 0 ? OMEN : TEAM[u.team];
      polygon(ctx, x, y, r, 6, 0);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Misha, moved over a little where a hero's marker would hide her. */
  bears(loop) {
    const { ctx, camera, model } = this;
    const r = this.misha ? this.size(1.8, 9, 19) : this.size(1.5, 7, 16); // a face needs more room than a sign
    const glide = loop !== this.last && Math.abs(loop - this.last) < LOOPS_PER_SECOND;
    this.last = loop;
    const aside = new Map();
    for (const u of model.units) {
      if (u.born > loop) break;
      if (u.kind !== 'misha' || (u.died !== null && u.died <= loop)) continue;
      const at = pathAt(u.path, loop);
      const clear = this.sees(u.team, at.x, at.y);
      if (!clear) continue;
      const [x, y] = camera.toScreen(at.x, at.y);
      let [dx, dy] = clearOfAll(this.heroes, x, y, r);
      const before = glide && this.aside?.get(u);
      if (before) [dx, dy] = [before[0] + (dx - before[0]) * 0.15, before[1] + (dy - before[1]) * 0.15];
      aside.set(u, [dx, dy]);
      ctx.globalAlpha = clear;
      ctx.strokeStyle = 'rgba(8, 6, 20, 0.85)';
      ctx.fillStyle = doom(u.died, loop, warning(0.5, this.rate)) > 0 ? OMEN : colour(u.team);
      this.marks.push({ x: x + dx, y: y + dy, r: r * 1.1, thing: u, edge: EDGES.hero });
      if (this.misha) portrait(ctx, this.misha, x + dx, y + dy, r);
      else bear(ctx, x + dx, y + dy, r);
    }
    this.aside = aside;
    ctx.globalAlpha = 1;
  }

  /** Works out where every hero marker goes this instant. */
  place(loop) {
    const { camera } = this;
    const r = this.size(2.7, 13, 27);
    // The unseen take no room, or the others would give them away.
    const tokensAt = (when) => {
      const eyes = this.eyes && eyesAt(this.model, this.side, when);
      const seen = (h) => !h.gone && (h.body === this.picked || this.clearOf(h, when, eyes) > 0);
      return heroesAt(this.model, when).filter(seen).map((h) => {
        const [sx, sy] = camera.toScreen(h.x, h.y);
        return { key: h.body, sx, sy };
      });
    };
    const nudged = nudges(tokensAt, loop, CROWD_LOOPS * Math.sqrt(Math.max(1, this.rate)), r);
    this.heroes = heroesAt(this.model, loop).flatMap((h) => {
      const clear = Math.max(this.clearOf(h, loop), h.body === this.picked ? GHOST : 0);
      if (!clear) return [];
      const [x0, y0] = camera.toScreen(h.x, h.y);
      const [dx, dy] = (!h.gone && nudged.get(h.body)) || [0, 0];
      return { ...h, x0, y0, sx: x0 + dx, sy: y0 + dy, r, clear };
    });
    this.over = this.heroAt(this.hover);
    // Lower on screen is nearer the viewer, so it goes on top. The dead lie underneath, and
    // the heroes that matter most right now lie over the rest.
    const falling = (h) => doom(nextDeath(h.body.deaths, loop), loop, warning(HERO_WARNING, this.rate)) > 0;
    const rank = (h) => (h.gone ? 0 : h === this.over ? 4 : h.body === this.picked ? 3 : falling(h) ? 2 : 1);
    this.heroes.sort((a, b) => rank(a) - rank(b) || a.sy - b.sy);
  }

  shown([player, body]) {
    const wanted = this.model.players[player].bodies[body];
    return this.heroes.find((h) => h.body === wanted);
  }

  /** Abilities used a moment ago, as a streak towards where the player pointed. Heroics last. */
  casts(loop) {
    const { ctx, camera, model } = this;
    const stretch = Math.sqrt(Math.max(1, this.rate));
    const casts = recent(model.casts, loop, HEROIC_LOOPS * stretch);
    const plain = this.rate > FIGHT_RATE ? [] : casts.filter((c) => !c.heroic);
    const each = ({ by: [player, ...bodies], ...cast }) => bodies.map((body) => ({ ...cast, by: [player, body] }));
    for (const cast of [...plain, ...casts.filter((c) => c.heroic)].flatMap(each)) {
      const life = (cast.heroic ? HEROIC_LOOPS : CAST_LOOPS) * stretch;
      if (loop - cast.loop >= life) continue;
      const h = this.shown(cast.by);
      const at = h?.clear >= 0.5 && trackAt(h.body.track, model.step, cast.loop);
      if (!at) continue;
      const age = (loop - cast.loop) / life;
      const c = cast.heroic ? HEROIC : TEAM_LIT[h.player.team];
      let [x, y] = camera.toScreen(at.x, at.y);
      x += h.sx - h.x0;
      y += h.sy - h.y0;
      if (cast.heroic) nova(ctx, x, y, h.r, age, this.calm);
      else burst(ctx, x, y, h.r, age, c, this.calm);
      if (cast.x === undefined) continue;
      const target = cast.on && this.shown(cast.on);
      const to = target ? [target.sx, target.sy] : camera.toScreen(cast.x, cast.y);
      const far = Math.hypot(to[0] - x, to[1] - y);
      const most = AIM_UNITS * camera.zoom;
      const reached = target || far <= most;
      // Markers lie over streaks, so one aimed at a hero stops at the marker's edge.
      const length = target ? Math.max(0, far - h.r * 1.1) : Math.min(far, most);
      const tip = far ? [x + ((to[0] - x) / far) * length, y + ((to[1] - y) / far) * length] : to;
      streak(ctx, [x, y], tip, !!reached, age, c, h.r * (cast.heroic ? 1.8 : 1), this.calm);
      if (target && target.player.team === h.player.team && target !== h) burst(ctx, ...to, h.r, age, c, this.calm);
    }
  }

  /**
   * What each hero has just used, as an icon on their marker: the last ability to the right, and
   * a heroic, which stays longer, to the left. One whose card is up stays until that is closed.
   * Returns {plain, heroic}, as heroics are drawn over everything else.
   */
  used(loop, asked) {
    const { model } = this;
    const stretch = Math.sqrt(Math.max(1, this.rate));
    const latest = { plain: new Map(), heroic: new Map() }; // hero -> what is shown on them
    const show = (cast, life) => {
      const [player, ...bodies] = cast.by;
      for (const body of bodies) {
        const h = this.shown([player, body]);
        if (h && !h.gone && h.clear >= 0.5) latest[cast.heroic ? 'heroic' : 'plain'].set(h, { h, cast, age: loop - cast.loop, life });
      }
    };
    for (const cast of recent(model.casts, loop, HEROIC_SHOWN_LOOPS * stretch)) {
      if (!cast.heroic && (!abilityName(cast.ability) || this.rate > FIGHT_RATE)) continue;
      const life = (cast.heroic ? HEROIC_SHOWN_LOOPS : SHOWN_LOOPS) * stretch;
      if (loop - cast.loop < life) show(cast, life);
    }
    if (asked?.by && aboutAt(model, asked, loop)) show(asked, Infinity);
    return { plain: [...latest.plain.values()], heroic: [...latest.heroic.values()] };
  }

  /** The icon of an ability on whoever used it, or without the game's pictures, the key it is on. */
  sign({ h, cast, age, life }, asked) {
    const { ctx } = this;
    const { index, team } = h.player;
    const art = this.art?.players[index];
    const r = Math.max(9, h.r * 0.56) * (cast.heroic ? 1.2 : 1);
    const x = h.sx + h.r * (cast.heroic ? -0.86 : 0.86);
    const y = h.sy - h.r * 0.8;
    const size = r * (cast === asked ? 1 : this.popping(age));
    ctx.globalAlpha = (life === Infinity ? 1 : Math.min(1, (life - age) / (life * 0.3))) * h.clear;
    if (cast.heroic) {
      const glow = ctx.createRadialGradient(x, y, size * 0.8, x, y, size * 1.6);
      glow.addColorStop(0, `${HEROIC}b0`);
      glow.addColorStop(1, `${HEROIC}00`);
      ctx.fillStyle = glow;
      circle(ctx, x, y, size * 1.6);
      ctx.fill();
    }
    badge(ctx, cast.heroic ? art?.heroic : art?.abilities[cast.ability], x, y, size, cast === asked ? '#fff' : cast.heroic ? HEROIC : TEAM[team], () => {
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = 'transparent';
      const key = abilityKey(cast.ability);
      if (cast.heroic) return emblem(ctx, 'heroic', x, y, size * 0.72);
      if (!key) {
        polygon(ctx, x, y, size * 0.42, 4, 0);
        return ctx.fill();
      }
      ctx.font = `700 ${Math.round(size * 1.3)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(key, x, y + size * 0.08);
    });
    ctx.globalAlpha = 1;
    this.signs.push({ x, y, r, thing: cast });
  }

  /** A mark comes up a little too large and settles, unless the viewer wants things calm. */
  popping(age) {
    return this.calm ? 1 : 1 + 0.45 * Math.max(0, 1 - age / 5) ** 2;
  }

  tokens(loop) {
    const { ctx, model } = this;
    const aimedAt = new Map();
    const span = THREAT_LOOPS * Math.max(1, this.rate);
    if (this.rate <= FIGHT_RATE) {
      for (const t of recent(model.threats, loop, span)) aimedAt.set(model.players[t.on[0]].bodies[t.on[1]], t);
    }
    for (const h of this.heroes) {
      if (!h.gone) this.tether(h);
      if (!h.fell) continue; // the body a ghost leaves behind
      const [sx, sy] = this.camera.toScreen(h.fell.x, h.fell.y);
      this.fallen({ ...h, sx, sy, gone: h.fell.gone }, h.r);
    }
    for (const h of this.heroes) {
      if (h.gone) this.fallen(h, h.r);
      else {
        ctx.globalAlpha = h.clear * (h.ghost ? 0.6 : 1);
        this.token(h, h.r, h === this.over || h.body === this.picked);
        ctx.globalAlpha = 1;
      }
    }
    for (const h of this.heroes) {
      if (h.gone || h.ghost || h.clear < 0.5) continue;
      this.dying(nextDeath(h.body.deaths, loop), loop, HERO_WARNING, h.sx, h.sy, h.r);
      const threat = aimedAt.get(h.body);
      if (threat) crosshair(ctx, h.sx, h.sy, h.r, (loop - threat.loop) / span, TEAM[threat.team], this.calm);
    }
  }

  /** A thread back to where a hero really stands, once a crowd has pushed the marker off. */
  tether(h) {
    const { ctx } = this;
    const off = Math.hypot(h.sx - h.x0, h.sy - h.y0) / h.r;
    if (off < 0.4) return;
    ctx.globalAlpha = Math.min(1, (off - 0.4) * 2) * h.clear;
    ctx.strokeStyle = TEAM[h.player.team];
    ctx.fillStyle = TEAM[h.player.team];
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(h.sx, h.sy);
    ctx.lineTo(h.x0, h.y0);
    ctx.stroke();
    circle(ctx, h.x0, h.y0, Math.max(2, h.r * 0.13));
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** The names of the great creatures. Heroes carry none: their faces tell who they are. */
  captions() {
    const { ctx } = this;
    const alive = this.heroes.filter((h) => !h.gone);
    for (const { label, y, alpha } of placeLabels(this.labels, alive, alive[0]?.r ?? 0)) {
      ctx.globalAlpha = alpha;
      this.caption(label.text, label.x, y, label.fill, label.px);
    }
    ctx.globalAlpha = 1;
  }

  label(text, x, spots, fill, px) {
    const key = `${px} ${text}`;
    if (!this.widths.has(key)) {
      this.ctx.font = `600 ${px}px ${FONT}`;
      this.widths.set(key, this.ctx.measureText(text).width);
    }
    return { text, x, spots, fill, px, w: this.widths.get(key) + 4, h: px };
  }

  token(h, r, lit) {
    const { ctx } = this;
    const c = TEAM[h.player.team];
    hexagon(ctx, h.sx, h.sy + r * 0.16, r * 1.12);
    ctx.fillStyle = 'rgba(4, 2, 14, 0.55)';
    ctx.fill();
    const hue = heroHue(h.player.heroId ?? h.player.hero);
    const fill = ctx.createLinearGradient(0, h.sy - r, 0, h.sy + r);
    fill.addColorStop(0, `hsl(${hue} 34% 34%)`);
    fill.addColorStop(1, `hsl(${hue} 42% 13%)`);
    hexagon(ctx, h.sx, h.sy, r);
    ctx.fillStyle = fill;
    ctx.fill();
    const face = this.faces?.[h.player.index][h.player.bodies.indexOf(h.body)];
    if (face) {
      ctx.save();
      ctx.clip();
      cover(ctx, face, h.sx, h.sy, r * 1.05);
      ctx.restore();
      hexagon(ctx, h.sx, h.sy, r);
    }
    if (h.ghost) {
      ctx.fillStyle = 'rgba(120, 205, 235, 0.42)';
      ctx.fill();
      ctx.setLineDash([r * 0.32, r * 0.2]);
    }
    ctx.lineWidth = Math.max(2.5, r * 0.18);
    ctx.strokeStyle = c;
    ctx.stroke();
    ctx.setLineDash([]);
    hexagon(ctx, h.sx, h.sy, r * 1.12);
    ctx.lineWidth = lit ? 2.5 : 1;
    ctx.strokeStyle = lit ? '#fff' : 'rgba(6, 4, 18, 0.9)';
    ctx.stroke();
    if (!face) {
      ctx.fillStyle = '#fff';
      ctx.font = `700 ${Math.round(r * 0.92)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(h.body.label ? t(h.body.label).slice(0, 3) : this.names[h.player.index], h.sx, h.sy + r * 0.06, r * 1.7);
    }
    if (h.hearthing || h.riding) this.badge(h.hearthing ? 'hearth' : 'mount', h.sx + r * 0.82, h.sy + r * 0.78, Math.max(6.5, r * 0.48), c);
  }

  /** A badge on a hero: a horseshoe while mounted, a house while their hearthstone takes them home. */
  badge(kind, x, y, r, c) {
    const { ctx } = this;
    circle(ctx, x, y, r);
    ctx.fillStyle = '#120d24';
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * 0.16);
    ctx.strokeStyle = c;
    ctx.stroke();
    if (kind === 'hearth') {
      ctx.fillStyle = ctx.strokeStyle = GOLD;
      ctx.lineWidth = 0.2;
      emblem(ctx, 'hearth', x, y - r * 0.04, r * 0.66);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x - r * 0.34, y + r * 0.5);
    ctx.bezierCurveTo(x - r * 0.85, y - r * 0.75, x + r * 0.85, y - r * 0.75, x + r * 0.34, y + r * 0.5);
    ctx.lineWidth = Math.max(1.8, r * 0.3);
    ctx.lineCap = 'round';
    ctx.strokeStyle = GOLD;
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  fallen(h, r) {
    const { ctx } = this;
    ctx.globalAlpha = (1 - h.gone) ** 0.8 * h.clear;
    hexagon(ctx, h.sx, h.sy, r);
    ctx.fillStyle = '#171327';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = TEAM[h.player.team];
    ctx.stroke();
    skull(ctx, h.sx, h.sy, r * 0.62);
    ctx.globalAlpha = 1;
  }

  heroAt(point) {
    if (!point) return null;
    let best = null;
    let bestDist = Infinity;
    for (const h of this.heroes) {
      const d = Math.hypot(h.sx - point[0], h.sy - point[1]);
      if (!h.gone && d < h.r * 1.2 && d < bestDist) [best, bestDist] = [h, d];
    }
    return best;
  }

  /** What a pointer is on: {thing} with a card of its own, or else {hero}. */
  under(point, reach) {
    const on = ({ x, y, r }) => Math.hypot(x - point[0], y - point[1]) <= r + 2;
    const sign = point && this.signs.findLast(on);
    if (sign) return { hero: null, thing: sign.thing };
    const hero = this.heroAt(point);
    return { hero, thing: hero ? null : this.thingAt(point, reach) };
  }

  /** What has a card at a spot, or the nearest within `reach` pixels of it. */
  thingAt(point, reach = 6) {
    if (!point) return null;
    const near = [];
    for (const { x, y, r, thing } of this.marks) {
      const d = Math.hypot(x - point[0], y - point[1]);
      if (d < Math.max(r, 4) + reach) near.push([d, thing]);
    }
    near.sort((a, b) => a[0] - b[0]);
    return near.find(([, thing]) => aboutAt(this.model, thing, this.loop))?.[1] ?? null;
  }

  /** Picks out what is asked about: its own edge in white, or a ring round what is round. */
  halo(mark) {
    if (!mark) return;
    const { ctx } = this;
    const { x, y, r, edge } = mark;
    ctx.beginPath();
    if (edge) edge(ctx, x, y, r);
    else ctx.arc(x, y, r + 3, 0, TAU);
    ctx.lineWidth = edge ? Math.max(2.5, r * 0.13) : 2;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  }

  /** Where something was last drawn, or undefined if it is not to be seen. */
  markOf(thing) {
    return this.marks.find((m) => m.thing === thing) ?? this.signs.find((m) => m.thing === thing);
  }

  caption(label, x, y, fill, px) {
    const { ctx } = this;
    ctx.font = `600 ${px}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(8, 5, 22, 0.85)';
    ctx.strokeText(label, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(label, x, y);
  }
}

/** A round picture with a rim, or what `instead` draws where there is none. */
function badge(ctx, image, x, y, r, colour, instead) {
  ctx.save();
  circle(ctx, x, y, r);
  ctx.fillStyle = '#120d24';
  ctx.fill();
  ctx.clip();
  if (image) ctx.drawImage(image, x - r, y - r, r * 2, r * 2);
  else instead();
  ctx.restore();
  circle(ctx, x, y, r);
  ctx.lineWidth = Math.max(1.5, r * 0.16);
  ctx.strokeStyle = colour;
  ctx.stroke();
}

/** A picture over the whole screen, whatever its shape. */
function fill(ctx, image, width, height) {
  const k = Math.max(width / image.width, height / image.height);
  ctx.drawImage(image, (width - image.width * k) / 2, (height - image.height * k) / 2, image.width * k, image.height * k);
}

const shapes = {};

/** One of the viewer's own emblems, `r` to each side of a spot. */
function emblem(ctx, name, x, y, r) {
  const shape = (shapes[name] ??= new Path2D(PATHS[name]));
  ctx.save();
  ctx.translate(x - r, y - r);
  ctx.scale(r / 12, r / 12);
  ctx.lineWidth *= 24 / r;
  ctx.stroke(shape);
  ctx.fill(shape, 'evenodd');
  ctx.restore();
}

function polygon(ctx, x, y, r, sides, turn) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = turn - Math.PI / 2 + (i * TAU) / sides;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

/** The outline of a hero: point up, and a little over `r` to its corners, as a circle that wide would cover more. */
const hexagon = (ctx, x, y, r) => polygon(ctx, x, y, r * 1.1, 6, 0);

/** How far to move something `r` wide at a spot for the markers of the living to leave it in sight. */
function clearOfAll(heroes, x, y, r) {
  let [u, v] = [x, y];
  for (let round = 0; round < 6; round++) {
    for (const h of heroes) {
      if (h.gone) continue;
      const room = h.r * 1.1 + r;
      const away = Math.hypot(u - h.sx, v - h.sy);
      if (away >= room) continue;
      const [ax, ay] = away > 0.5 ? [(u - h.sx) / away, (v - h.sy) / away] : [0, 1];
      [u, v] = [h.sx + ax * room, h.sy + ay * room];
    }
  }
  return [u - x, v - y];
}

/** A face in a hexagon of the colour now set to fill with. */
function portrait(ctx, face, x, y, r) {
  hexagon(ctx, x, y, r * 1.1);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fill();
  ctx.save();
  hexagon(ctx, x, y, r * 0.9);
  ctx.fillStyle = '#140f26';
  ctx.fill();
  ctx.clip();
  cover(ctx, face, x, y, r);
  ctx.restore();
}

/** A bear's head in the colour now set to fill with. */
function bear(ctx, x, y, r) {
  ctx.lineWidth = Math.max(1.2, r * 0.14);
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(x + side * r * 0.68 + r * 0.4, y - r * 0.66);
    ctx.arc(x + side * r * 0.68, y - r * 0.66, r * 0.4, 0, TAU);
  }
  ctx.stroke();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.92, 0, 0, TAU);
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = 'rgba(8, 6, 20, 0.85)';
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(x + side * r * 0.4 + r * 0.14, y - r * 0.18);
    ctx.arc(x + side * r * 0.4, y - r * 0.18, r * 0.14, 0, TAU);
  }
  ctx.moveTo(x + r * 0.3, y + r * 0.32);
  ctx.ellipse(x, y + r * 0.32, r * 0.3, r * 0.22, 0, 0, TAU);
  ctx.fill();
}

/** A small heater shield: nothing gets at what stands behind it. */
function shield(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.45, y - r * 0.68, x + r * 0.85, y - r * 0.68);
  ctx.bezierCurveTo(x + r * 0.85, y + r * 0.25, x + r * 0.5, y + r * 0.75, x, y + r);
  ctx.bezierCurveTo(x - r * 0.5, y + r * 0.75, x - r * 0.85, y + r * 0.25, x - r * 0.85, y - r * 0.68);
  ctx.quadraticCurveTo(x - r * 0.45, y - r * 0.68, x, y - r);
  ctx.closePath();
}

const CRACKS = [[-1.1, 0.16], [1.9, -0.14], [0.35, 0.18], [3.3, -0.16]]; // from where, and which way each bends

/** Cracks from the rim of a core to its heart. */
function cracks(ctx, x, y, r, count) {
  ctx.beginPath();
  for (const [a, bend] of CRACKS.slice(0, count)) {
    for (const [far, turn] of [[0.98, 0], [0.76, bend], [0.6, -bend], [0.3, bend / 2]]) {
      const at = [x + Math.cos(a + turn) * r * far, y + Math.sin(a + turn) * r * far];
      if (far > 0.9) ctx.moveTo(...at);
      else ctx.lineTo(...at);
    }
  }
  ctx.strokeStyle = '#080514';
  ctx.lineWidth = Math.max(1.4, r * 0.09);
  ctx.stroke();
}

function battlement(ctx, x, y, r, teeth) {
  const w = r * 2;
  const cell = w / (teeth * 2 - 1);
  ctx.beginPath();
  ctx.moveTo(x - r, y + r * 0.85);
  ctx.lineTo(x - r, y - r * 0.85);
  for (let i = 0; i < teeth * 2 - 1; i++) {
    const tall = i % 2 === 0 ? y - r * 0.85 : y - r * 0.35;
    ctx.lineTo(x - r + i * cell, tall);
    ctx.lineTo(x - r + (i + 1) * cell, tall);
  }
  ctx.lineTo(x + r, y + r * 0.85);
  ctx.closePath();
}

// The outlines of what is not round.
const EDGES = {
  tower: (ctx, x, y, r) => ctx.rect(x - r, y - r, r * 2, r * 2),
  fort: (ctx, x, y, r) => battlement(ctx, x, y, r, 3),
  keep: (ctx, x, y, r) => battlement(ctx, x, y, r, 4),
  core: (ctx, x, y, r) => polygon(ctx, x, y, r, 6, Math.PI / 6),
  titan: (ctx, x, y, r) => polygon(ctx, x, y, r, 6, 0),
  hero: (ctx, x, y, r) => polygon(ctx, x, y, r, 6, 0),
  pickup: (ctx, x, y, r) => polygon(ctx, x, y, r, 4, 0),
  skull: (ctx, x, y, r) => {
    // All white, over a dark body: what the shape leaves open stays to be seen.
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = VOID;
    ctx.lineWidth = 1.5;
    emblem(ctx, 'wipe', x, y, r * 1.5);
    ctx.beginPath();
  },
};

/** What the worker painted, on a canvas of its own. */
function canvasOf({ width, height, pixels }) {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
  return canvas;
}

/** Fills the circle with a picture, cutting off what sticks out of its longer sides. */
function cover(ctx, image, x, y, r) {
  const k = (2 * r) / Math.min(image.width, image.height);
  ctx.drawImage(image, x - (image.width * k) / 2, y - (image.height * k) / 2, image.width * k, image.height * k);
}

function skull(ctx, x, y, r) {
  ctx.fillStyle = '#efeaff';
  circle(ctx, x, y - r * 0.15, r * 0.85);
  ctx.fill();
  ctx.fillRect(x - r * 0.45, y + r * 0.35, r * 0.9, r * 0.6);
  ctx.fillStyle = '#171327';
  for (const side of [-1, 1]) {
    circle(ctx, x + side * r * 0.36, y - r * 0.08, r * 0.24);
    ctx.fill();
  }
  ctx.fillRect(x - r * 0.06, y + r * 0.55, r * 0.12, r * 0.4);
}
