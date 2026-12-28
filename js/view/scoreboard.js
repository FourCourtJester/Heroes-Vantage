// The scoreboard over the map: what each player has done, and where each team's experience
// came from. Like the rest of the page, it depends on nothing but the time.
import { BLUE, RED } from '../model/constants.js';
import { deathAt, scoreAt, xpAt } from '../model/moment.js';
import { SOURCES } from '../model/score.js';
import { heroName, t } from '../text.js';
import { dressFace, make, write } from './dom.js';
import { monograms } from './monogram.js';

const SIDE = ['blue', 'red'];
export const LIVE = ['kills', 'assists', 'deaths', 'globes'];
export const FINAL = ['heroDamage', 'siegeDamage', 'healing', 'damageTaken', 'xp'];
const NOT_RECORDED = '–';

export class Scoreboard {
  constructor(node, onHero) {
    this.node = node;
    this.onHero = onHero;
  }

  /** Also run again when the language changes. */
  show(model) {
    this.model = model;
    const number = new Intl.NumberFormat(document.documentElement.lang);
    this.number = (n) => (n === null ? NOT_RECORDED : number.format(n));
    this.node.replaceChildren(this.makeTable(), this.makeSources());
  }

  makeTable() {
    const { players } = this.model;
    const names = monograms(players.map(heroName));
    const table = make('table', 'players');
    const heads = make('tr');
    const corner = make('td');
    heads.append(corner);
    for (const key of [...LIVE, ...FINAL]) {
      const head = make('th', FINAL.includes(key) ? 'final' : '', t(`score.${key}`));
      head.scope = 'col';
      heads.append(head);
    }
    const top = make('thead');
    top.append(heads);
    table.append(top);

    this.rows = [];
    for (const team of [BLUE, RED]) {
      const body = make('tbody', SIDE[team]);
      const title = make('th', 'team', t(`team.${team}`));
      title.colSpan = 1 + LIVE.length + FINAL.length;
      title.scope = 'rowgroup';
      const heading = make('tr');
      heading.append(title);
      body.append(heading);
      players.forEach((player, i) => {
        if (player.team !== team) return;
        const row = make('tr', 'player');
        const who = make('th');
        who.scope = 'row';
        const button = make('button');
        button.type = 'button';
        const chip = make('span', 'chip', names[i]);
        chip.setAttribute('aria-hidden', 'true');
        if (dressFace(chip, player)) chip.textContent = '';
        const words = make('span', 'who');
        words.append(make('b', '', heroName(player)), make('small', '', player.ai ? t('computer') : player.name));
        button.append(chip, words);
        button.addEventListener('click', () => this.onHero(player));
        who.append(button);
        const cells = Object.fromEntries([...LIVE, ...FINAL].map((key) => [key, make('td', FINAL.includes(key) ? 'final' : '')]));
        row.append(who, ...Object.values(cells));
        body.append(row);
        this.rows[i] = { row, cells };
      });
      table.append(body);
    }
    const frame = make('div', 'scroll');
    frame.append(table);
    return frame;
  }

  makeSources() {
    const box = make('section', 'sources');
    box.append(make('h2', '', t('xp.title')));
    const table = make('table');
    const heads = make('tr');
    const teams = [BLUE, RED].map((team) => {
      const head = make('th', SIDE[team], t(`team.${team}`));
      head.scope = 'col';
      return head;
    });
    heads.append(teams[0], make('td'), teams[1]);
    const line = (key, bars) => {
      const row = make('tr', bars ? '' : 'total');
      const name = make('th', '', t(`xp.${key}`));
      name.scope = 'row';
      const sides = SIDE.map((side) => {
        const cell = make('td', side);
        const value = make('span');
        const bar = bars ? make('i') : null;
        cell.append(value, ...(bar ? [bar] : []));
        return { cell, value, bar };
      });
      row.append(sides[0].cell, name, sides[1].cell);
      return { row, sides };
    };
    this.total = line('total', false);
    this.sources = SOURCES.map((key) => line(key, true));
    const body = make('tbody');
    body.append(this.total.row, ...this.sources.map(({ row }) => row));
    const top = make('thead');
    top.append(heads);
    table.append(top, body);
    box.append(table);
    box.hidden = !this.model.teams.some(({ xp }) => xp.length);
    return box;
  }

  pick(body) {
    this.model.players.forEach((player, i) => {
      this.rows[i].row.classList.toggle('picked', body !== null && player.bodies.includes(body));
    });
  }

  update(loop) {
    const { model, number } = this;
    const scores = scoreAt(model, loop);
    this.node.classList.toggle('over', scores.some(({ totals }) => totals));
    scores.forEach(({ kills, takedowns, deaths, globes, totals }, i) => {
      const { row, cells } = this.rows[i];
      const values = { kills, assists: Math.max(0, takedowns - kills), deaths, globes, ...totalsOf(totals) };
      for (const [key, cell] of Object.entries(cells)) write(cell, number(values[key]));
      row.classList.toggle('dead', model.players[i].bodies.length === 1 && !!deathAt(model.players[i].bodies[0].deaths, loop));
    });

    const by = model.teams.map((team) => xpAt(team, loop));
    const longest = Math.max(1, ...by.flatMap((values) => values ?? []));
    for (const team of [BLUE, RED]) {
      const values = by[team];
      write(this.total.sides[team].value, number(values && values.reduce((a, b) => a + b, 0)));
      this.sources.forEach(({ sides }, i) => {
        write(sides[team].value, number(values && values[i]));
        sides[team].bar.style.setProperty('--part', values ? values[i] / longest : 0);
      });
    }
  }
}

const totalsOf = (totals) => Object.fromEntries(FINAL.map((key) => [key, totals?.[key] ?? null]));
