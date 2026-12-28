// The panels around the map. Like the map, each is redrawn from the current time alone.
import { BLUE, HERO_WARNING, LOOPS_PER_SECOND, RED } from '../model/constants.js';
import { clockText, deathAt, doom, killsAt, levelAt, nextDeath, warning } from '../model/moment.js';
import { beat } from './effects.js';
import { heroHue, monograms } from './monogram.js';

const $ = (id) => document.getElementById(id);
const SIDE = ['blue', 'red'];
const sideName = (team) => (team === null ? 'neutral' : SIDE[team]);
const TOAST_SECONDS = 4;
const FEED_SECONDS = 7;
const SWORDS = 'M3 3l9 9-2 2-9-9zM21 3l-9 9 2 2 9-9zM7 14l3 3-4 4-3-3zM17 14l-3 3 4 4 3-3z';

const make = (tag, className, content) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
};
const write = (node, value) => {
  if (node.textContent !== value) node.textContent = value;
};

export class Hud {
  constructor(onHero) {
    this.onHero = onHero;
    $('notice').querySelector('button').addEventListener('click', () => ($('notice').hidden = true));
    this.shown = {};
  }

  show(model) {
    this.model = model;
    this.shown = {};
    this.last = finish(model);
    const names = monograms(model.players.map((p) => p.hero));
    const lists = SIDE.map((side) => document.querySelector(`.roster.${side}`));
    for (const list of lists) list.replaceChildren();
    this.slots = model.players.map((player, i) => {
      const button = make('button', 'hero');
      button.type = 'button';
      const hex = make('span', 'hex');
      const hue = heroHue(player.hero);
      hex.style.setProperty('--hue-lit', `hsl(${hue} 34% 34%)`);
      hex.style.setProperty('--hue-dark', `hsl(${hue} 42% 13%)`);
      const mark = make('b', '', names[i]);
      hex.append(mark);
      button.append(hex, make('span', 'name', player.hero));
      button.title = player.ai ? `${player.hero}, computer` : `${player.hero}, ${player.name}`;
      button.addEventListener('click', () => this.onHero(player));
      const item = make('li');
      item.append(button);
      lists[player.team].append(item);
      return { button, mark, name: names[i] };
    });
    write($('map-name'), model.map);
    write($('total'), clockText(model.loops - model.gates));
    const seek = $('seek');
    seek.max = model.loops;
    document.title = `${model.map} | Heroes Vantage`;
    const notice = $('notice');
    notice.hidden = !model.untestedBuild && !model.ordersLost;
    notice.querySelector('span').textContent = model.ordersLost
      ? 'Player orders in this replay could not be read to the end, so heroes may move in straight lines between known positions.'
      : `This replay is from a newer game version (${model.build}) than this viewer has been checked with. Some details may be wrong.`;
  }

  pick(body) {
    this.model.players.forEach((player, i) => {
      const on = body !== null && player.bodies.includes(body);
      this.slots[i].button.classList.toggle('picked', on);
    });
  }

  update(loop, rate, calm) {
    const { model } = this;
    const clock = clockText(loop - model.gates);
    write($('clock'), clock);
    write($('elapsed'), clock);
    const seek = $('seek');
    if (Number(seek.value) !== Math.round(loop)) seek.value = Math.round(loop);
    seek.setAttribute('aria-valuetext', clock);

    for (const team of [BLUE, RED]) {
      const side = document.querySelector(`#score .side.${SIDE[team]}`);
      write(side.querySelector('.level'), String(levelAt(model.teams[team], loop)));
      const kills = killsAt(model, team, loop);
      write(side.querySelector('.kills'), `${kills} ${kills === 1 ? 'kill' : 'kills'}`);
    }
    model.players.forEach((player, i) => {
      const { button, mark, name } = this.slots[i];
      const death = deathAt(player.deaths, loop);
      const dead = !!death && player.bodies.length === 1;
      const wait = dead && Number.isFinite(death.until) ? Math.ceil((death.until - loop) / LOOPS_PER_SECOND) : null;
      button.classList.toggle('dead', dead);
      const glow = dead || player.bodies.length > 1 ? 0 : this.omen(player, loop, rate, calm);
      button.style.setProperty('--omen', glow.toFixed(2));
      write(mark, wait === null ? name : String(wait));
      const label = `${player.hero}${dead ? (wait === null ? ', dead' : `, back in ${wait} seconds`) : ''}`;
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    });
    this.toasts(loop, rate);
    this.feed(loop, rate);
  }

  /** How brightly a portrait glows as its hero's death comes. */
  omen({ deaths }, loop, rate, calm) {
    const end = nextDeath(deaths, loop);
    const level = doom(end, loop, warning(HERO_WARNING, rate));
    if (!level) return 0;
    const pulse = calm ? 0.5 : (1 - beat((end - loop) / LOOPS_PER_SECOND / rate)) ** 2;
    return (0.35 + 0.65 * level) * pulse * 0.75;
  }

  /** Lines stay up for the same time on the wall clock however fast the match runs. */
  recent(loop, seconds, rate, want) {
    const from = loop - seconds * LOOPS_PER_SECOND * Math.max(1, rate);
    return this.model.events.filter((e) => e.loop <= loop && e.loop > from && want(e));
  }

  toasts(loop, rate) {
    const over = this.last && loop >= this.last.loop;
    const events = over
      ? [this.last]
      : this.recent(loop, TOAST_SECONDS, rate, (e) => e.type !== 'kill').slice(-2).reverse();
    this.render('toasts', events, (e) => {
      const toast = make('div', `toast ${sideName(e.team)}`);
      toast.append(make('strong', '', e.title));
      if (e.detail) toast.append(make('span', '', e.detail));
      return toast;
    });
  }

  feed(loop, rate) {
    const events = this.recent(loop, FEED_SECONDS, rate, (e) => e.type === 'kill').slice(-5);
    this.render('feed', events, (e) => {
      const { players } = this.model;
      const item = make('li');
      const killer = players[e.killer];
      const by = make('span', `by ${killer ? SIDE[killer.team] : ''}`, killer?.hero ?? 'Slain');
      item.append(by);
      if (e.assists) item.append(make('small', '', `+${e.assists}`));
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', SWORDS);
      icon.append(path);
      item.append(icon, make('span', `fell ${SIDE[players[e.victim].team]}`, players[e.victim].hero));
      return item;
    });
  }

  render(id, events, build) {
    const key = events.map((e) => this.model.events.indexOf(e)).join();
    if (this.shown[id] === key) return;
    this.shown[id] = key;
    $(id).replaceChildren(...events.map(build));
  }

  /** Marks above the rail are good news for blue, below it for red. */
  drawMarks(ratio) {
    const canvas = $('marks');
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !this.model) return;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    const mid = h / 2;
    const at = (loop) => 6 + (loop / this.model.loops) * (w - 12);
    ctx.fillStyle = '#4b3f86';
    ctx.fillRect(6, mid - 1.5, w - 12, 3);
    const paint = { null: '#f3c65a', 0: '#46a6ff', 1: '#ff4d5e' };
    for (const e of this.model.events) {
      if (e.type === 'camp') continue;
      const x = at(e.loop);
      const up = e.team === RED ? 1 : -1;
      ctx.fillStyle = paint[e.team];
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

  /** What is under the pointer on the timeline. */
  hint(x) {
    const hint = $('hint');
    if (x === null) {
      hint.hidden = true;
      return;
    }
    const w = $('timeline').clientWidth;
    const { model } = this;
    const loop = Math.max(0, Math.min(1, (x - 6) / (w - 12))) * model.loops;
    const reach = (5 / w) * model.loops;
    let near = null;
    for (const e of model.events) {
      if (e.type === 'camp') continue;
      const rank = Math.abs(e.loop - loop) + (e.type === 'kill' ? reach * 0.6 : 0);
      if (Math.abs(e.loop - loop) <= reach && (!near || rank < near.rank)) near = { rank, e };
    }
    const parts = [document.createTextNode(clockText((near?.e.loop ?? loop) - model.gates))];
    if (near) parts.push(document.createTextNode('  '), make('span', sideName(near.e.team), near.e.title));
    hint.replaceChildren(...parts);
    hint.hidden = false;
    const half = hint.offsetWidth / 2;
    hint.style.left = `${Math.max(half, Math.min(w - half, x))}px`;
  }
}

const finish = (model) => model.events.find((e) => e.type === 'core') ?? null;
