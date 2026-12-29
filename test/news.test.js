import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { LOOPS_PER_SECOND } from '../src/model/constants.js';
import { readObjectives } from '../src/model/objectives.js';
import { coresTally } from '../src/model/shots.js';
import { closest } from '../src/text.js';
import { BANNER_SECONDS, SLOTS, bannersAt, objectivesAt, planBanners } from '../src/view/alerts.js';
import { EMBLEMS } from '../src/view/emblems.js';
import { monograms } from '../src/view/monogram.js';

const file = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const index = JSON.parse(file('text/index.json'));
const codes = Object.keys(index.locales);
const tables = Object.fromEntries(codes.map((code) => [code, JSON.parse(file(`text/${code}.json`))]));
const { words } = tables.enUS;
const blanks = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();

test('every language has every word, map and hero, with the same blanks to fill', () => {
  assert.equal(codes.length, 12);
  for (const code of codes) {
    for (const part of ['words', 'maps', 'heroes', 'heroics']) {
      assert.deepEqual(Object.keys(tables[code][part]).sort(), Object.keys(tables.enUS[part]).sort(), `${code} ${part}`);
      for (const [key, value] of Object.entries(tables[code][part])) {
        assert.ok(value.trim(), `${code} ${key} is empty`);
        assert.equal(blanks(value), blanks(tables.enUS[part][key]), `${code} ${key}`);
        assert.doesNotMatch(value, /<|~|%[A-Za-z]/, `${code} ${key} still has the game's markup`);
      }
    }
  }
});

test('every word the page and the scripts ask for exists', () => {
  const asked = [];
  for (const dir of ['src', 'src/view', 'src/ui']) {
    for (const name of readdirSync(new URL(`../${dir}`, import.meta.url)).filter((n) => /\.jsx?$/.test(n))) {
      asked.push(...[...file(`${dir}/${name}`).matchAll(/\b(?:t|named)\('([^']+)'|\blabel="([^"]+)"/g)].map((m) => m[1] ?? m[2]));
    }
  }
  assert.ok(asked.length > 40, `only ${asked.length} words found`);
  for (const key of asked) assert.ok(key in words, `no words for ${key}`);
});

test('the language is the closest one the game speaks', () => {
  const pick = (...tags) => closest(tags, codes);
  assert.equal(pick('pt-PT'), 'ptBR');
  assert.equal(pick('es'), 'esES');
  assert.equal(pick('es-AR'), 'esMX');
  assert.equal(pick('zh-Hant-HK'), 'zhTW');
  assert.equal(pick('zh'), 'zhCN');
  assert.equal(pick('sv-SE', 'ko-KR'), 'koKR');
  assert.equal(pick('sv-SE'), 'enUS');
});

test('heroes with wide letters get two of them', () => {
  assert.deepEqual(monograms(['Raynor', 'Rayna', 'Ü-X']), ['Ray', 'Ran', 'ÜX']);
  assert.deepEqual(monograms(['제이나', '제이크', 'Рейнор']), ['제이', '제크', 'Рей']);
});

const news = (loop, team = 0, type = 'objective') => ({ loop, team, type });

test('banners keep their places, and the oldest gives way when all are taken', () => {
  const life = BANNER_SECONDS * LOOPS_PER_SECOND;
  const plan = planBanners([news(100), news(110), news(115, 1), news(120), news(125), news(126, 0, 'kill'), news(100 + 3 * life)], 1);
  assert.equal(SLOTS, 3);
  assert.deepEqual(plan.map((b) => [b.from, b.slot]), [[100, 0], [110, 1], [115, 0], [120, 2], [125, 0], [100 + 3 * life, 0]]);
  const up = (loop, rate = 1) => bannersAt(plan, loop, rate).map((b) => b.e.loop);
  assert.deepEqual(up(99), []);
  assert.deepEqual(up(121), [100, 110, 115, 120]);
  assert.deepEqual(up(125), [110, 115, 120, 125]);
  assert.equal(bannersAt(plan, 100, 1)[0].enter, 0);
  assert.equal(bannersAt(plan, 109, 1)[0].enter, 1);
  // Up for as long on the viewer's clock at a higher speed.
  const [fast] = planBanners([news(100)], 4);
  assert.equal(fast.to - fast.from, life * 4);
});

test('an objective says who holds what, what is left and how long to wait', () => {
  const spans = [
    { from: 0, to: 320, until: 320 },
    { from: 100, to: 900, marks: [[{ loop: 200, team: 0 }], [{ loop: 300, team: 1 }, { loop: 400, team: 0 }]] },
    { from: 100, to: 900, left: [150, 900], tally: [{ loop: 200, score: [1, 0] }] },
  ];
  assert.deepEqual(objectivesAt(spans, 0, 1).map((o) => o.wait), [20]);
  const [first, second] = objectivesAt(spans, 350, 1);
  assert.deepEqual([first.marks, first.team], [[0, 1], null]);
  assert.deepEqual([second.left, second.score], [[false, true], [1, 0]]);
  assert.equal(objectivesAt(spans, 400, 1)[0].team, 0);
  assert.ok(objectivesAt(spans, 401, 1)[0].fresh > objectivesAt(spans, 410, 1)[0].fresh);
  assert.deepEqual(objectivesAt(spans, 900, 1), []);
});

// The battlegrounds there was no full match of to check against, from what the game's scripts record.
const record = (loop, name, s) => ({ loop, name, s });
const unit = (type, born, died, team = null, x = 50, y = 50) => ({ type, born, died, team, x, y, owners: [] });
const read = (units, records) => {
  const out = readObjectives({ units, records, gates: 0, loops: 20000 });
  for (const { key, emblem, sub = [] } of [...out.spans, ...out.events]) {
    assert.ok(key in words, `no words for ${key}`);
    assert.ok(EMBLEMS.includes(emblem), `no emblem ${emblem}`);
    for (const part of sub) if (typeof part === 'string') assert.ok(part in words, `no words for ${part}`);
  }
  return { events: out.events.map((e) => [e.loop, e.team, e.key]), spans: out.spans };
};

test('Cursed Hollow counts tributes up to a curse, then starts again', () => {
  const units = [unit('RavenLordTributePreview', 900, 1000), unit('RavenLordTributeWarning', 1000, 1400), unit('RavenLordTribute', 1000, 1600)];
  const { events, spans } = read(units, [
    record(1600, 'TributeCollected', { TeamID: 2 }), record(4000, 'TributeCollected', { TeamID: 2 }),
    record(8000, 'TributeCollected', { TeamID: 2 }), record(8001, 'RavenCurseActivated', { TeamID: 2 }),
  ]);
  assert.deepEqual(events.at(-1), [8001, 1, 'cursed.0']);
  assert.deepEqual(spans.map((s) => [s.from, s.to, s.key]), [[900, 1400, 'tribute.soon'], [1400, 1600, 'tribute.up']]);
  assert.deepEqual(spans[0].tally.map((e) => e.score), [[0, 1], [0, 2], [0, 3], [0, 0]]);
});

test('a point and the beacons fill for whoever holds all of them, and keep what they have', () => {
  const held = (type, y, ...owners) => ({ ...unit(type, 1000, null, null, 50, y), owners: owners.map(([loop, team]) => ({ loop, team })) });
  const end = (spans, key) => {
    const span = spans.find((s) => s.key === key);
    assert.equal(span.unit, '%');
    assert.ok(span.tally.every((e) => e.loop >= span.from && e.loop <= span.to));
    return span.tally.at(-1);
  };
  // As in a real match: the game gave the losers 73%, and the winners took 831 loops in all.
  const point = held('ControlPointMinimapIconA', 50, [1500, 1], [1743, null], [1879, 0], [2493, null], [2589, 1]);
  const volskaya = read([point], [record(3177, 'VolskayaCapturePointComplete', { WinningTeam: 2 })]).spans;
  assert.deepEqual(end(volskaya, 'point'), { loop: 3177, score: [73, 100] });

  const beacons = [held('ZergHiveControlBeacon', 90, [1100, 0], [1500, null], [1600, 1]), held('ZergHiveControlBeacon', 10, [1200, 0], [1900, 1])];
  const camps = [unit('JungleCampIconUnit', 1000, null)];
  const braxis = read([...beacons, ...camps], [record(2535, 'BraxisHoldoutMapEventComplete', { TeamOrderProgress: 50, TeamChaosProgress: 100 })]).spans;
  assert.deepEqual(end(braxis, 'beacon'), { loop: 2500, score: [50, 100] });
  // Nobody has a bar yet, and nobody's is told before it is there.
  assert.deepEqual(objectivesAt(braxis, 1205, 1).map((o) => o.score), [[0, 0]]);
});

test('Infernal Shrines counts guardians for the team that slew them, up to forty', () => {
  const guard = (born, died, slainBy) => ({ ...unit('CursedShrineMinion', born, died), slainBy });
  const guards = [guard(1000, 1100, 0), guard(1000, 1050, 1), guard(1010, 1120, 0), guard(1020, 1130, null), guard(1030, 3000, 0)];
  const captured = record(2000, 'Infernal Shrine Captured', { 'Winning Team': 1, 'Winning Score': 40, 'Losing Score': 1 });
  const up = (more) => read([unit('DiabloShrine', 0, null), ...guards, ...more], [captured]).spans.find((s) => s.key === 'shrine.up').tally;
  assert.deepEqual(up([]), [{ loop: 1050, score: [0, 1] }, { loop: 1100, score: [1, 1] }, { loop: 1120, score: [2, 1] }]);
  assert.deepEqual(up(Array.from({ length: 45 }, (_, i) => guard(1200, 1300 + i, 0))).at(-1).score, [40, 1]);
});

test('the Webweavers come with the gems both teams had turned in', () => {
  const paid = (loop, TeamID) => record(loop, 'SoulEatersSpawned', { TeamID, TeamScore: 50, OpponentScore: 30 });
  const subs = (...records) => {
    const units = [unit('SoulEater', 4817, 5900, 1), unit('SoulEater', 4817, 5800, 1)];
    read(units, records);
    return readObjectives({ units, records, gates: 0, loops: 20000 }).events.map((e) => e.sub);
  };
  assert.deepEqual(subs(paid(4576, 2)), [['webweavers.gems', { score: [30, 50] }]]);
  assert.deepEqual(subs(paid(4576, 1)), [[]]);
  assert.deepEqual(subs(paid(2000, 2)), [[]]);
});

test('Sky Temple shows each temple until its last shot', () => {
  const { events, spans } = read([], [
    record(1000, 'SkyTempleActivated', { TempleID: 1 }), record(1000, 'SkyTempleActivated', { TempleID: 2 }),
    record(1300, 'SkyTempleCaptured', { TempleID: 1, TeamID: 1 }), record(1500, 'SkyTempleShotsFired', { TempleID: 1, TeamID: 1 }),
    record(2000, 'SkyTempleShotsFired', { TempleID: 1, TeamID: 1 }), record(5000, 'SkyTempleActivated', { TempleID: 1 }),
  ]);
  assert.deepEqual(events, [[1300, 0, 'temple.1']]);
  assert.deepEqual(spans.map((s) => [s.from, s.to, s.key]).slice(0, 1), [[1000, 2000, 'temple.1']]);
  assert.deepEqual(spans[0].tally, [{ loop: 1500, score: [1, 0] }, { loop: 2000, score: [2, 0] }]);
  assert.deepEqual(spans[1].tally, []);
});

test('Warhead Junction counts who picked up the warheads of each wave', () => {
  const picked = (loop, OwningTeam) => record(loop, 'WarheadJunctionNukeCollected', { OwningTeam });
  const heads = [unit('WarheadSingle', 1000, 1100), unit('WarheadDouble', 1000, 1300), unit('WarheadSingle', 5000, 5200)];
  const { spans } = read(heads, [picked(1100, 1), picked(1300, 2), picked(5200, 2)]);
  assert.deepEqual(spans.map((s) => s.tally.map((e) => [e.loop, ...e.score])), [[[1100, 1, 0], [1300, 1, 1]], [[5200, 0, 1]]]);
});

test('Towers of Doom scores what both cores have left', () => {
  const cores = [{ max: 40, hits: [{ loop: 900, left: 39 }] }, { max: 40, hits: [{ loop: 500, left: 39 }, { loop: 901, left: 38 }] }];
  assert.deepEqual(coresTally(cores).map((e) => [e.loop, ...e.score]), [[0, 40, 40], [500, 40, 39], [900, 39, 39], [901, 39, 38]]);
});

test('Tomb, Towers, Garden, Mines and Alterac announce for the right side', () => {
  const of = (units, records = []) => read(units, records).events;
  assert.deepEqual(of([unit('SoulEater', 500, 900, 0), unit('SoulEater', 500, 950, 0)]), [[500, 0, 'webweavers.0']]);
  assert.deepEqual(of([], [record(500, 'Altar Captured', { 'Firing Team': 2 })]), [[500, 1, 'altar']]);
  assert.deepEqual(of([unit('GardenTerror', 500, 900, 1), unit('GardenTerror', 505, 950, 1)]), [[500, 1, 'terror.1']]);
  assert.deepEqual(of([unit('UnderworldSummonedBoss', 500, 900, 0), unit('UnderworldSummonedBoss', 500, 800, 1)]), [[500, 0, 'golem.0'], [500, 1, 'golem.1']]);
  assert.deepEqual(of([unit('HordeCavalry', 500, 900, 1)]), [[500, 1, 'cavalry.1']]);
});

test('golems waiting to rise are a countdown and not a rising of their own', () => {
  const golem = (born, died, team, ...at) => unit('UnderworldSummonedBoss', born, died, team, ...at);
  const { events, spans } = read([golem(500, 980, 0, 0, 0), golem(500, 980, 1, 0, 0), golem(980, 1800, 0), golem(980, 1500, 1)], []);
  assert.deepEqual(events, [[980, 0, 'golem.0'], [980, 1, 'golem.1']]);
  assert.deepEqual(spans.map((s) => [s.from, s.to, s.key, s.team, s.until]), [
    [500, 980, 'golem', null, 980], [980, 1800, 'golem.0', 0, undefined], [980, 1500, 'golem.1', 1, undefined],
  ]);
});

test('the mines open half a minute after the golems lie down, and close just before they are called', () => {
  const golem = (born, died, team, ...at) => unit('UnderworldSummonedBoss', born, died, team, ...at);
  const body = (born, team) => unit('UnderworldSummonedBossBody', born, null, team);
  const units = [body(1000, 0), body(1000, 1), golem(3048, 3528, 0, 0, 0), golem(3048, 3528, 1, 0, 0), golem(3528, 4000, 0), golem(3528, 4000, 1), body(6000, 0), body(6000, 1)];
  const count = (TeamID, SkullCount) => record(3528, 'HauntedMinesGolemsSpawned', { TeamID, SkullCount });
  const { spans } = read(units, [count(1, 19), count(2, 55)]);
  assert.deepEqual(spans.filter((s) => /mines/.test(s.key)).map((s) => [s.from, s.to, s.key]), [
    [1000, 1480, 'mines.soon'], [1480, 3000, 'mines'], [6000, 6480, 'mines.soon'], [6480, 20000, 'mines'],
  ]);
  const golems = (records) => {
    const out = readObjectives({ units, records, gates: 0, loops: 20000 });
    return [out.spans.find((s) => s.key === 'golem').tally, ...out.events.map((e) => e.sub)];
  };
  const score = [19, 55];
  assert.deepEqual(golems([count(1, 19), count(2, 55)]), [[{ loop: 3048, score }], ['skulls', { score }], ['skulls', { score }]]);
  assert.deepEqual(golems([]), [undefined, [], []]);
});
