// Draws one instant of the match onto the canvas.
import { LOOPS_PER_SECOND } from '../model/constants.js';
import { campUp, heroesAt, pathAt, teamAt } from '../model/moment.js';
import { heroHue, monograms } from './monogram.js';

const TEAM = ['#46a6ff', '#ff4d5e'];
const TEAM_DEEP = ['#123a75', '#6d1626'];
const GOLD = '#f3c65a';
const VOID = 'rgb(11, 9, 26)';
const FONT = '"Saira Condensed", sans-serif';
const TAU = Math.PI * 2;
const colour = (team) => (team === null ? GOLD : TEAM[team]);

export class MapView {
  constructor(canvas, camera) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.camera = camera;
    this.hover = null; // screen position of the pointer
    this.heroes = [];
  }

  show(model, ground) {
    this.model = model;
    this.ground = document.createElement('canvas');
    this.ground.width = ground.width;
    this.ground.height = ground.height;
    this.ground.getContext('2d').putImageData(new ImageData(ground.pixels, ground.width, ground.height), 0, 0);
    this.scale = ground.scale;
    this.names = monograms(model.players.map((p) => p.hero));
  }

  draw(loop, ratio) {
    const { ctx, camera } = this;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = VOID;
    ctx.fillRect(0, 0, camera.width, camera.height);
    const [left, top] = camera.toScreen(0, this.model.size.h);
    ctx.imageSmoothingQuality = 'high';
    const k = camera.zoom / this.scale;
    ctx.drawImage(this.ground, left, top, this.ground.width * k, this.ground.height * k);

    this.sites(loop);
    this.camps(loop);
    this.structures(loop);
    this.troops(loop);
    this.pings(loop);
    this.tokens(loop);
  }

  /** Screen size for something `units` wide on the map, kept within a readable range. */
  size(units, min, max) {
    return Math.max(min, Math.min(max, units * this.camera.zoom));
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
      const size = u.kind === 'watch' ? r * 0.6 : r;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, TAU);
      ctx.fillStyle = team === null ? 'rgba(190, 170, 255, 0.10)' : `${TEAM[team]}30`;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = c;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, size * 0.72, 0, TAU);
      ctx.setLineDash([size * 0.28, size * 0.285]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (camera.zoom > 7) this.caption(u.label, x, y + size + 12, 'rgba(236, 233, 255, 0.85)', 12);
    }
  }

  camps(loop) {
    const { ctx, camera, model } = this;
    const r = this.size(1.7, 6, 15);
    for (const camp of model.camps) {
      const [x, y] = camera.toScreen(camp.x, camp.y);
      const up = campUp(camp, loop);
      const size = camp.boss ? r * 1.5 : r;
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
      if (s.died !== null && s.died <= loop) {
        this.rubble(s, x, y);
        continue;
      }
      ctx.fillStyle = team === null ? '#4a3d18' : TEAM_DEEP[team];
      ctx.strokeStyle = colour(team);
      if (s.kind === 'wall' || s.kind === 'gate') {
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
      } else if (s.kind === 'well') {
        const r = this.size(1.1, 3.4, 13);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.lineWidth = 1.4;
        ctx.fillStyle = '#0c2b2e';
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, r * 0.4, 0, TAU);
        ctx.fillStyle = '#7ff0d8';
        ctx.fill();
      } else {
        this.stronghold(s.kind, x, y, team);
      }
    }
  }

  stronghold(kind, x, y, team) {
    const { ctx } = this;
    const c = colour(team);
    const r = kind === 'core' ? this.size(4.4, 15, 54) : kind === 'keep' ? this.size(2.9, 10, 36) : this.size(2.4, 8.5, 30);
    const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2);
    glow.addColorStop(0, `${c}66`);
    glow.addColorStop(1, `${c}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
    ctx.fillStyle = team === null ? '#4a3d18' : TEAM_DEEP[team];
    ctx.lineWidth = Math.max(1.6, r * 0.1);
    ctx.strokeStyle = c;
    if (kind === 'core') {
      polygon(ctx, x, y, r, 6, Math.PI / 6);
      ctx.fill();
      ctx.stroke();
      polygon(ctx, x, y, r * 0.5, 6, Math.PI / 6);
      ctx.fillStyle = '#fff';
      ctx.shadowColor = c;
      ctx.shadowBlur = r;
      ctx.fill();
      ctx.shadowBlur = 0;
      return;
    }
    battlement(ctx, x, y, r, kind === 'keep' ? 4 : 3);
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
    this.labels = []; // drawn last, so that heroes never cover a boss's name
    for (const u of model.units) {
      if (u.born > loop) break;
      if (u.kind === 'site' || u.kind === 'watch' || (u.died !== null && u.died <= loop)) continue;
      const at = pathAt(u.path, loop);
      const [x, y] = camera.toScreen(at.x, at.y);
      if (x < -60 || y < -60 || x > camera.width + 60 || y > camera.height + 60) continue;
      const team = teamAt(u, loop);
      const c = colour(team);
      ctx.fillStyle = c;
      ctx.strokeStyle = 'rgba(8, 6, 20, 0.85)';
      ctx.lineWidth = 1;
      if (u.kind === 'minion') {
        ctx.beginPath();
        ctx.arc(x, y, this.size(0.45, 1.9, 6), 0, TAU);
        ctx.fill();
        ctx.stroke();
      } else if (u.kind === 'catapult' || u.kind === 'merc') {
        polygon(ctx, x, y, this.size(0.95, 4, 12), ...(u.kind === 'merc' ? [3, 0] : [4, Math.PI / 4]));
        ctx.fill();
        ctx.stroke();
      } else if (u.kind === 'pickup') {
        polygon(ctx, x, y, this.size(1.2, 5, 13), 4, 0);
        ctx.fillStyle = team === null ? '#e8dcff' : c;
        ctx.fill();
        ctx.stroke();
      } else {
        const r = this.size(2.9, 14, 34);
        polygon(ctx, x, y, r, 6, 0);
        ctx.fillStyle = team === null ? '#4a3510' : TEAM_DEEP[team];
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = c;
        ctx.stroke();
        polygon(ctx, x, y, r * 0.45, 3, 0);
        ctx.fillStyle = c;
        ctx.fill();
        this.labels.push([u.label, x, y - r - 11]);
      }
    }
  }

  /** Rings that spread from where something just happened. */
  pings(loop) {
    const { ctx, camera, model } = this;
    const life = 2 * LOOPS_PER_SECOND;
    for (const e of model.events) {
      if (e.loop > loop) break;
      const age = (loop - e.loop) / life;
      if (age >= 1 || e.x === undefined) continue;
      const [x, y] = camera.toScreen(e.x, e.y);
      const reach = e.type === 'kill' ? 26 : 54;
      ctx.beginPath();
      ctx.arc(x, y, 8 + reach * (1 - (1 - age) ** 2), 0, TAU);
      ctx.globalAlpha = (1 - age) * 0.9;
      ctx.strokeStyle = colour(e.team);
      ctx.lineWidth = 3 * (1 - age) + 0.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  tokens(loop) {
    const { ctx, camera } = this;
    const r = this.size(2.7, 13, 27);
    this.heroes = heroesAt(this.model, loop).map((h) => {
      const [x, y] = camera.toScreen(h.x, h.y);
      return { ...h, sx: x, sy: y, r };
    });
    spread(this.heroes.filter((h) => !h.gone), r);
    // Lower on screen is nearer the viewer, so it goes on top; the dead lie underneath.
    this.heroes.sort((a, b) => (b.gone > 0) - (a.gone > 0) || a.sy - b.sy);
    const over = this.heroAt(this.hover);
    for (const h of this.heroes) {
      if (h.gone) this.fallen(h, r);
      else this.token(h, r, h === over);
    }
    for (const h of this.heroes) {
      if (h.gone || !(camera.zoom > 8 || h === over)) continue;
      this.caption(h.body.label || h.player.hero, h.sx, h.sy + r + 12, '#fff', 13);
    }
    for (const [label, x, y] of this.labels) this.caption(label, x, y, GOLD, 14);
  }

  token(h, r, lit) {
    const { ctx } = this;
    const c = TEAM[h.player.team];
    ctx.beginPath();
    ctx.arc(h.sx, h.sy + r * 0.16, r * 1.1, 0, TAU);
    ctx.fillStyle = 'rgba(4, 2, 14, 0.55)';
    ctx.fill();
    const hue = heroHue(h.player.hero);
    const fill = ctx.createLinearGradient(0, h.sy - r, 0, h.sy + r);
    fill.addColorStop(0, `hsl(${hue} 34% 34%)`);
    fill.addColorStop(1, `hsl(${hue} 42% 13%)`);
    ctx.beginPath();
    ctx.arc(h.sx, h.sy, r, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = Math.max(2.5, r * 0.18);
    ctx.strokeStyle = c;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(h.sx, h.sy, r * 1.1, 0, TAU);
    ctx.lineWidth = lit ? 2 : 1;
    ctx.strokeStyle = lit ? '#fff' : 'rgba(6, 4, 18, 0.9)';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.round(r * 0.92)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(h.body.label ? h.body.label.slice(0, 3) : this.names[h.player.index], h.sx, h.sy + r * 0.06, r * 1.7);
    if (h.riding) this.saddle(h.sx + r * 0.82, h.sy + r * 0.78, Math.max(6.5, r * 0.48), c);
  }

  /** A horseshoe badge: this hero is mounted. */
  saddle(x, y, r, c) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = '#120d24';
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, r * 0.16);
    ctx.strokeStyle = c;
    ctx.stroke();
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
    ctx.globalAlpha = (1 - h.gone) ** 0.8;
    ctx.beginPath();
    ctx.arc(h.sx, h.sy, r, 0, TAU);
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

  caption(label, x, y, fill, px) {
    const { ctx } = this;
    ctx.font = `600 ${px}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(8, 5, 22, 0.85)';
    ctx.strokeText(label, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(label, x, y);
  }
}

/** Eases overlapping tokens apart so that a brawl stays readable. */
function spread(tokens, r) {
  const home = tokens.map((t) => [t.sx, t.sy]);
  const gap = r * 1.75;
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < tokens.length; i++) {
      for (let j = i + 1; j < tokens.length; j++) {
        const [a, b] = [tokens[i], tokens[j]];
        let dx = b.sx - a.sx;
        let dy = b.sy - a.sy;
        let d = Math.hypot(dx, dy);
        if (d >= gap) continue;
        if (d < 0.01) {
          [dx, dy, d] = [Math.cos(i + j * 2.4), Math.sin(i + j * 2.4), 1];
        }
        const push = (gap - Math.min(d, gap)) / 4;
        a.sx -= (dx / d) * push;
        a.sy -= (dy / d) * push;
        b.sx += (dx / d) * push;
        b.sy += (dy / d) * push;
      }
    }
  }
  tokens.forEach((t, i) => {
    const dx = t.sx - home[i][0];
    const dy = t.sy - home[i][1];
    const d = Math.hypot(dx, dy);
    const most = r * 1.5;
    if (d > most) {
      t.sx = home[i][0] + (dx / d) * most;
      t.sy = home[i][1] + (dy / d) * most;
    }
  });
}

function polygon(ctx, x, y, r, sides, turn) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = turn - Math.PI / 2 + (i * TAU) / sides;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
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

function skull(ctx, x, y, r) {
  ctx.fillStyle = '#efeaff';
  ctx.beginPath();
  ctx.arc(x, y - r * 0.15, r * 0.85, 0, TAU);
  ctx.fill();
  ctx.fillRect(x - r * 0.45, y + r * 0.35, r * 0.9, r * 0.6);
  ctx.fillStyle = '#171327';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * r * 0.36, y - r * 0.08, r * 0.24, 0, TAU);
    ctx.fill();
  }
  ctx.fillRect(x - r * 0.06, y + r * 0.55, r * 0.12, r * 0.4);
}
