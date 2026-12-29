import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { lastBlow } from '../src/model/build.js';
import { killsAt, scoreAt, talentLead, xpAt } from '../src/model/moment.js';
import { COLUMNS, LATE, SOURCES, readTotals, settleKills, xpSample } from '../src/model/score.js';
import { bests, nextSort, ranked } from '../src/view/tally.js';

const death = (loop, killers, killer = -1, alone = false) => ({ loop, killers, killer, alone });
const player = (team, deaths = [], more = {}) => ({ team, deaths, worth: 1, globes: [], totals: null, ...more });

test('the scoreboard counts up to the moment shown, and back down again', () => {
  const model = {
    over: 1000,
    players: [player(0, [], { globes: [{ loop: 50 }, { loop: 300 }] }), player(0), player(1, [death(100, [0, 1], 0), death(400, [1], 1)])],
  };
  const at = (loop) => scoreAt(model, loop).map((r) => [r.kills, r.takedowns, r.deaths, r.globes]);
  assert.deepEqual(at(99), [[0, 0, 0, 1], [0, 0, 0, 0], [0, 0, 0, 0]]);
  assert.deepEqual(at(400), [[1, 1, 0, 2], [1, 2, 0, 0], [0, 0, 2, 0]]);
  assert.deepEqual(at(99), [[0, 0, 0, 1], [0, 0, 0, 0], [0, 0, 0, 0]]);
  assert.equal(killsAt(model, 0, 400), 2);
  assert.equal(killsAt(model, 1, 400), 0);
});

test('what the game only counts at the end is not shown before it', () => {
  const totals = { kills: 3, takedowns: 5, deaths: 1, heroDamage: 900 };
  const model = { over: 1000, players: [player(0, [], { totals, globes: null })] };
  const [before] = scoreAt(model, 999);
  assert.deepEqual([before.kills, before.totals, before.globes], [0, null, null]);
  const [after] = scoreAt(model, 1000);
  assert.deepEqual([after.kills, after.takedowns, after.totals.heroDamage], [3, 5, 900]);
});

test('some heroes are worth a quarter of a kill, and a lonely death is worth none', () => {
  const small = player(1, [1, 2, 3, 4].map((loop) => death(loop, [0], 0)), { worth: 0.25 });
  const model = { over: 1000, players: [player(0), small, player(1, [death(5, [], -1, true)])] };
  assert.equal(killsAt(model, 0, 3), 0);
  assert.equal(killsAt(model, 0, 4), 1);
  assert.equal(killsAt(model, 0, 5), 1);
});

test('a kill goes to whoever struck last, just before the death is written down', () => {
  const [ann, bob, cat] = [{ team: 0 }, { team: 0 }, { team: 1 }];
  const ctx = { players: [ann, bob, cat], byId: new Map([[1, ann], [2, bob], [6, cat]]) };
  const fell = (id) => ({ team: 1, heroes: [{ kills: new Map([[100, 1], [499, id]]) }] });
  assert.deepEqual(lastBlow(ctx, fell(2), { loop: 500, killers: [0, 1] }), { killer: 1, alone: false });
  // A tower finished it: two helped, so nobody can be named, but it was not a lonely death.
  assert.deepEqual(lastBlow(ctx, fell(11), { loop: 500, killers: [0, 1] }), { killer: -1, alone: false });
  assert.equal(lastBlow(ctx, fell(11), { loop: 500, killers: [1] }).killer, 1);
});

test('the final totals say whose kill it was when a tower landed the last blow', () => {
  const game = (kills, deaths, extra = {}) => {
    const by = kills.map((n) => ({ team: 0, worth: 1, deaths: [], totals: { kills: n } }));
    const fallen = { team: 1, worth: 1, totals: { kills: 0 }, ...extra,
      deaths: deaths.map(([killer, ...killers]) => ({ killer, killers, alone: !killers.length && killer < 0 })) };
    const players = [...by, fallen];
    settleKills(players);
    return fallen.deaths.map((d) => d.killer);
  };
  // The first can only be player 0's, as the second takes the one kill player 1 is short of.
  assert.deepEqual(game([2, 1, 0], [[0, 0], [-1, 0, 1], [-1, 1, 2]]), [0, 0, 1]);
  assert.deepEqual(game([1, 1], [[-1, 0, 1], [-1, 0, 1]]), [-1, -1]); // either way round
  assert.deepEqual(game([1, 0], [[-1, 0, 1], [-1]]), [0, -1]); // nobody had a hand in the other
  assert.deepEqual(game([3, 0], [[-1, 0, 1]]), [-1]); // the totals do not add up
  assert.deepEqual(game([1, 0], [[-1, 0, 1]], { heroId: 'DVa' }), [-1]);
});

test('team experience grows evenly between two counts', () => {
  const xp = [{ loop: 100, by: [10, 0, 0, 0, 100] }, { loop: 200, by: [30, 8, 0, 0, 200] }];
  assert.deepEqual(xpAt({ xp }, 50), [5, 0, 0, 0, 50]);
  assert.deepEqual(xpAt({ xp }, 150), [20, 4, 0, 0, 150]);
  assert.deepEqual(xpAt({ xp }, 900), [30, 8, 0, 0, 200]);
  assert.equal(xpAt({ xp: [] }, 50), null);
  assert.equal(xpSample(1, { MinionXP: 3 }), null);
});

test('final totals skip the seats nobody played from', () => {
  const bytes = (s) => new TextEncoder().encode(s);
  const values = (...all) => all.map((v) => (v === null ? [] : [{ m_value: v }]));
  const event = { m_instanceList: [
    { m_name: bytes('Takedowns'), m_values: values(4, null, 7) },
    { m_name: bytes('Healing'), m_values: values(0, null, 90) },
  ] };
  const rows = readTotals(event, 2);
  assert.deepEqual(rows.map((r) => [r.takedowns, r.healing, r.xp]), [[4, 0, null], [7, 90, null]]);
  assert.equal(readTotals(event, 3), null);
  assert.equal(readTotals(null, 2), null);
});

test('every column and source has a name', () => {
  const { words } = JSON.parse(readFileSync(new URL('../text/enUS.json', import.meta.url)));
  for (const key of [...COLUMNS.map((k) => `score.${k}`), ...LATE.map((k) => `about.score.${k}`), 'score.late']) assert.ok(words[key], key);
  for (const key of ['title', 'total', ...SOURCES].map((k) => `xp.${k}`)) assert.ok(words[key], key);
});

test('a team leads in talents only while the other has yet to reach the same ones', () => {
  const levels = (...list) => ({ levels: list.map(([loop, level]) => ({ loop, level })) });
  const model = { teams: [levels([0, 1], [100, 4], [300, 5], [500, 7]), levels([0, 1], [200, 4], [400, 7])] };
  const seen = [0, 100, 200, 300, 400, 500].map((loop) => talentLead(model, loop));
  assert.deepEqual(seen, [null, 0, null, null, 1, null]);
  assert.equal(talentLead({ teams: [levels([0, 22]), levels([0, 20])] }, 0), null);
});

test('the scoreboard sorts by a column, with ties in the order of the seats', () => {
  const rows = [5, 9, null, 5, 0].map((kills) => ({ kills }));
  const seats = [3, 0, 1, 2, 4];
  assert.deepEqual(ranked(seats, rows, null), seats);
  assert.deepEqual(ranked(seats, rows, { key: 'kills', up: false }), [1, 3, 0, 4, 2]);
  assert.deepEqual(ranked(seats, rows, { key: 'kills', up: true }), [4, 3, 0, 1, 2]);
  assert.deepEqual(ranked(seats, rows.map(() => ({ kills: null })), { key: 'kills', up: true }), seats);
});

test('clicks on a column go from the most to the fewest and back to the teams', () => {
  const first = nextSort(null, 'xp');
  const second = nextSort(first, 'xp');
  assert.deepEqual([first, second, nextSort(second, 'xp')], [{ key: 'xp', up: false }, { key: 'xp', up: true }, null]);
  assert.deepEqual(nextSort(second, 'kills'), { key: 'kills', up: false });
});

test('the best of each team, if anyone has done anything', () => {
  const rows = [4, 9, null, 0].map((healing) => ({ healing }));
  assert.deepEqual(bests(rows, [0, 0, 1, 1], 'healing'), [9, null]);
});
