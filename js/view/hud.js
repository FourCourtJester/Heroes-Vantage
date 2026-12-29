// The panels around the map. Like the map, each is redrawn from the current time alone.
import { BLUE, LOOPS_PER_SECOND, RED } from '../model/constants.js';
import { clockText, killsAt, levelAt } from '../model/moment.js';
import { heroName, heroicName, mapName, t, writePage } from '../text.js';
import { SLOTS, bannerKind, bannersAt, objectivesAt, planBanners } from './alerts.js';
import { dressFace, heroicBadge, make, write } from './dom.js';
import { emblem } from './emblems.js';
import { monograms } from './monogram.js';
import { portraitAt, portraits } from './portrait.js';

const $ = (id) => document.getElementById(id);
const SIDE = ['blue', 'red'];
const sideName = (team) => (team === null ? 'neutral' : SIDE[team]);
const FEED_SECONDS = 7;

// The layers of a portrait, from the back.
const LAYERS = ['halo', 'rim', 'charge', 'face', 'tint', 'rise', 'wave'];

/** The players as they stand in the header, left to right; the number keys follow this order. */
export const seated = (model) => [BLUE, RED].flatMap((team) => model.players.filter((p) => p.team === team));

/**
 * What stands under a portrait: whoever plays the hero. Computers all go by one name, and a
 * portrait without its picture has only initials to tell the hero by, so those say the hero.
 */
export const caption = (player, pictured) => (pictured && !player.ai && player.name) || heroName(player);

/** Where a player's name may go on to a second line: between its words, or halfway along one. */
export const syllables = (name) =>
  name.split(/(?<=\p{Ll})(?=\p{Lu})|(?<=\p{L})(?=\d)/u).flatMap((word) => {
    const half = Math.ceil(word.length / 2);
    return word.length > 8 ? [word.slice(0, half), word.slice(half)] : [word];
  });

/** The hero, and who plays them. */
const inFull = (player) => `${heroName(player)}, ${player.ai ? t('computer') : player.name}`;

/** An event's headline. */
function headline(e, players) {
  if (e.type === 'kill') return t(e.key, { player: heroName(players[e.victim]) });
  return e.value === undefined ? t(e.key) : `${t(e.key)} ${e.value}`;
}

const scores = ([blue, red], unit = '') => {
  const node = make('span', 'tally');
  node.append(make('b', 'blue', `${blue}${unit}`), make('i', '', ':'), make('b', 'red', `${red}${unit}`));
  return node;
};

/** The line under a headline: words by key, a team by name, a score, or a plain value. */
function details(parts) {
  const line = make('span', 'sub');
  for (const part of parts) {
    if (typeof part === 'string') line.append(make('span', '', t(part)));
    else if (part.score) line.append(scores(part.score, part.unit));
    else if (part.value) line.append(make('span', '', part.value));
    else line.append(make('span', `team ${SIDE[part.team]}`, t(`team.${part.team}`)));
  }
  return line;
}

const padlock = () => $('lock').querySelector('svg').cloneNode(true);

const crest = (name) => {
  const node = make('span', 'crest');
  node.append(emblem(name));
  return node;
};

export class Hud {
  /** `onHero(player)` runs when a portrait is chosen, `onLock()` when its padlock is. */
  constructor(onHero, onLock) {
    this.onHero = onHero;
    this.onLock = onLock;
    $('notice').querySelector('button').addEventListener('click', () => ($('notice').hidden = true));
    this.shown = {};
    this.seen = null; // with spoilers hidden, how far the match has been watched
  }

  /** Also run again when the language changes. */
  show(model) {
    this.model = model;
    this.shown = {};
    this.plans = new Map();
    this.last = finish(model);
    const names = monograms(model.players.map(heroName));
    const seats = seated(model);
    const lists = SIDE.map((side) => document.querySelector(`.roster.${side}`));
    for (const list of lists) list.replaceChildren();
    this.slots = model.players.map((player, i) => {
      const button = make('button', 'hero');
      button.type = 'button';
      const hex = make('span', 'hex');
      const pictured = dressFace(hex, player);
      const name = pictured ? '' : names[i];
      const mark = make('b', '', name);
      const ult = heroicBadge(player);
      hex.append(...LAYERS.map((name) => make('i', name)), mark, ult);
      const under = make('span', 'name', caption(player, pictured));
      if (under.textContent === player.name) {
        under.translate = false;
        under.replaceChildren(...syllables(player.name).flatMap((part) => [part, make('wbr')]));
      }
      button.append(hex, under);
      const seat = seats.indexOf(player) + 1;
      const title = `${inFull(player)}${seat > 10 ? '' : ` (${seat % 10})`}`;
      button.addEventListener('click', () => this.onHero(player));
      const item = make('li');
      const lock = make('button', 'lock');
      lock.type = 'button';
      lock.dataset.label = 'lock';
      lock.dataset.key = 'L';
      lock.append(padlock());
      lock.addEventListener('click', () => this.onLock());
      item.append(button, lock);
      lists[player.team].append(item);
      return { button, lock, hex, mark, ult, name, title, set: {} };
    });
    for (const list of lists) writePage(list);
    this.heroes = portraits(model);
    const map = mapName(model.map);
    write($('map-name'), map);
    write($('total'), clockText(model.loops - model.gates));
    document.title = `${map} | Heroes Vantage`;
    const notice = $('notice');
    notice.hidden = !model.untestedBuild && !model.ordersLost;
    notice.querySelector('span').textContent = model.ordersLost
      ? t('notice.orders')
      : t('notice.newer', { build: model.build });
  }

  pick(body) {
    this.model.players.forEach((player, i) => {
      const on = body !== null && player.bodies.includes(body);
      this.slots[i].button.classList.toggle('picked', on);
      this.slots[i].button.setAttribute('aria-pressed', on);
    });
  }

  /** Shows whether the camera is held on whoever is picked. */
  lock(on) {
    for (const node of [$('lock'), ...this.slots.map((s) => s.lock)]) node.setAttribute('aria-pressed', on);
  }

  update(loop, rate, calm) {
    const { model } = this;
    const clock = clockText(loop - model.gates);
    write($('clock'), clock);
    write($('elapsed'), clock);
    const seek = $('seek');
    if (Number(seek.max) !== Math.ceil(this.end)) seek.max = Math.ceil(this.end);
    if (Number(seek.value) !== Math.round(loop)) seek.value = Math.round(loop);
    seek.setAttribute('aria-valuetext', clock);

    for (const team of [BLUE, RED]) {
      const side = document.querySelector(`#score .side.${SIDE[team]}`);
      write(side.querySelector('.level'), String(levelAt(model.teams[team], loop)));
      write(side.querySelector('.kills'), String(killsAt(model, team, loop)));
    }
    model.players.forEach((player, i) => {
      const slot = this.slots[i];
      const now = portraitAt(this.heroes[i], loop, rate, calm);
      slot.button.classList.toggle('dead', now.dead);
      write(slot.mark, now.wait === null ? slot.name : String(now.wait));
      this.paint(slot, now, calm);
      const ult = now.ult && this.heroicState(player.heroic, now.ult);
      const state = now.dead ? `, ${t('dead')}${now.wait === null ? '' : ` ${clockText(now.wait * LOOPS_PER_SECOND)}`}` : '';
      const label = [inFull(player) + state, ult].filter(Boolean).join('. ');
      if (slot.button.getAttribute('aria-label') !== label) slot.button.setAttribute('aria-label', label);
      const title = now.ult ? `${slot.title}\n${heroicName(player.heroic)}` : slot.title;
      if (slot.button.title !== title) slot.button.title = title;
    });
    this.objectives(loop, rate, calm);
    this.banners(loop, rate, calm);
    this.feed(loop, rate);
  }

  /** A heroic in words: its name, and whether it is ready or in how long. */
  heroicState(heroic, { ready, wait }) {
    const name = heroicName(heroic);
    if (ready) return `${name}, ${t('ready')}`;
    return wait === null ? name : `${name}, ${clockText(wait * LOOPS_PER_SECOND)}`;
  }

  /** Hands a portrait's state to the stylesheet, touching only what changed. */
  paint({ hex, ult, set }, now, calm) {
    const put = (name, value) => {
      const text = typeof value === 'number' ? value.toFixed(3) : value;
      if (set[name] === text) return;
      set[name] = text;
      hex.style.setProperty(name, text);
    };
    put('--back', now.back);
    put('--near', now.near);
    put('--tint', now.tint);
    put('--lit', now.lit);
    put('--wave', now.wave ?? 0);
    put('--wave-lit', now.wave === null ? 0 : 1 - now.wave);
    put('--wave-tint', now.waveTint);
    put('--charge', now.heroic);
    put('--turn', now.turn);
    put('--swell', now.swell);
    // Without movement, the gold covers the portrait at once and fades.
    put('--rise', now.level === null ? 0 : calm ? 0.6 : now.level);
    put('--rise-lit', now.level === null ? 0 : calm ? 0.6 * (1 - now.level) : Math.min(1, (1 - now.level) * 3));
    ult.hidden = now.ult === null;
    if (!now.ult) return;
    ult.classList.toggle('ready', now.ult.ready);
    ult.classList.toggle('spent', now.ult.known && !now.ult.ready);
    put('--ult', now.ult.back);
    write(ult.lastChild, now.ult.wait === null ? '' : String(now.ult.wait));
  }

  /** Lines stay up for the same time on the wall clock however fast the match runs. */
  recent(loop, seconds, rate, want) {
    const from = loop - seconds * LOOPS_PER_SECOND * Math.max(1, rate);
    return this.model.events.filter((e) => e.loop <= loop && e.loop > from && want(e));
  }

  banners(loop, rate, calm) {
    const { events, players } = this.model;
    if (!this.plans.has(rate)) this.plans.set(rate, planBanners(events, rate));
    const up = bannersAt(this.plans.get(rate), loop, rate);
    for (const team of [BLUE, RED]) {
      const mine = up.filter((b) => b.e.team === team);
      this.render(`news-${SIDE[team]}`, mine.map((b) => b.e), (e) => {
        const banner = make('div', `banner ${bannerKind(e)}`);
        const words = make('div', 'words');
        words.append(make('strong', '', headline(e, players)));
        if (e.sub.length) words.append(details(e.sub));
        banner.append(crest(e.emblem), words);
        return banner;
      });
      mine.forEach((b, i) => {
        const { style } = $(`news-${SIDE[team]}`).children[i];
        style.setProperty('grid-row', b.slot + 1);
        style.setProperty('opacity', Math.min(b.enter, b.leave));
        style.setProperty('--in', calm ? 1 : b.enter);
      });
    }
    const won = this.last && loop >= this.last.loop ? [this.last] : [];
    this.render('won', won, (e) => {
      const banner = make('div', `victory ${SIDE[e.team]}`);
      banner.append(crest(e.emblem), make('strong', '', headline(e, players)), details(e.sub));
      return banner;
    });
  }

  /** What the battleground's objective is doing, for as long as it does it. */
  objectives(loop, rate, calm) {
    const now = objectivesAt(this.model.spans, loop, rate).slice(0, SLOTS);
    const key = now.map((o) => this.model.spans.indexOf(o.span)).join();
    const box = $('objective');
    if (this.shown.objective !== key) {
      this.shown.objective = key;
      box.replaceChildren(...now.map(({ span, marks, left, score }) => {
        const pill = make('div', 'pill');
        const words = make('span', 'words', t(span.key));
        if (span.until !== undefined) words.append(' ', make('time'));
        pill.append(crest(span.emblem), words);
        if (marks || left) {
          const pips = make('span', 'pips');
          pips.append(...(marks ?? left).map(() => make('i')));
          pill.append(pips);
        }
        if (score) pill.append(scores(score));
        return pill;
      }));
    }
    now.forEach((o, i) => {
      const pill = box.children[i];
      const name = `pill ${sideName(o.team)}`;
      if (pill.className !== name) pill.className = name;
      pill.style.setProperty('--fresh', calm ? 0 : o.fresh.toFixed(3));
      if (o.wait !== null) write(pill.querySelector('time'), clockText(o.wait * LOOPS_PER_SECOND));
      pill.querySelectorAll('.pips i').forEach((pip, n) => {
        const kind = o.marks ? sideName(o.marks[n]) : o.left[n] ? 'there' : 'gone';
        if (pip.className !== kind) pip.className = kind;
      });
      if (o.score) pill.querySelectorAll('.tally b').forEach((b, team) => write(b, String(o.score[team])));
    });
  }

  feed(loop, rate) {
    const events = this.recent(loop, FEED_SECONDS, rate, (e) => e.type === 'kill').slice(-5);
    this.render('feed', events, (e) => {
      const { players } = this.model;
      const item = make('li');
      const killer = players[e.killer];
      if (killer) item.append(make('span', SIDE[killer.team], heroName(killer)));
      if (e.assists) item.append(make('small', '', `+${e.assists}`));
      item.append(emblem('swords'), make('span', SIDE[players[e.victim].team], heroName(players[e.victim])));
      return item;
    });
  }

  render(id, events, build) {
    const key = events.map((e) => this.model.events.indexOf(e)).join();
    if (this.shown[id] === key) return;
    this.shown[id] = key;
    $(id).replaceChildren(...events.map(build));
  }

  /** Where the timeline ends: with the match, or with what has been watched of it. */
  get end() {
    return this.seen ?? this.model.loops;
  }

  /**
   * With spoilers hidden the timeline reaches only as far as `seen`, and carries no marks:
   * where the handle stood on a longer one would tell how much of the match is left.
   */
  watched(seen) {
    const changed = (seen === null) !== (this.seen === null);
    this.seen = seen;
    if (!changed) return;
    $('total').hidden = seen !== null;
    this.hint(null);
    this.drawMarks(devicePixelRatio || 1);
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
    if (this.seen !== null) return;
    // Where the objective was being fought over.
    ctx.fillStyle = '#f3c65a';
    for (const s of this.model.spans) {
      if (s.team === null && s.until === undefined) ctx.fillRect(at(s.from), mid - 1.5, Math.max(2, at(s.to) - at(s.from)), 3);
    }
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
    const loop = Math.max(0, Math.min(1, (x - 6) / (w - 12))) * this.end;
    const reach = (5 / w) * model.loops;
    let near = null;
    for (const e of this.seen === null ? model.events : []) {
      if (e.type === 'camp') continue;
      const rank = Math.abs(e.loop - loop) + (e.type === 'kill' ? reach * 0.6 : 0);
      if (Math.abs(e.loop - loop) <= reach && (!near || rank < near.rank)) near = { rank, e };
    }
    const parts = [document.createTextNode(clockText((near?.e.loop ?? loop) - model.gates))];
    if (near) parts.push(document.createTextNode('  '), make('span', sideName(near.e.team), headline(near.e, model.players)));
    hint.replaceChildren(...parts);
    hint.hidden = false;
    const half = hint.offsetWidth / 2;
    hint.style.left = `${Math.max(half, Math.min(w - half, x))}px`;
  }
}

const finish = (model) => model.events.find((e) => e.type === 'core') ?? null;
