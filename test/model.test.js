import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tableFor } from '../src/decode/replay.js';
import { LOOPS_PER_SECOND, STEP } from '../src/model/constants.js';
import { COOLDOWNS } from '../src/model/cooldowns.js';
import { buildTrack } from '../src/model/movement.js';
import { findFights } from '../src/model/fights.js';
import { findHeroic, spentTimes, takenHeroic } from '../src/model/heroics.js';
import { allDown, clockText, deathAt, doom, heroesAt, nextDeath, pathAt, recent, trackAt, whereIs } from '../src/model/moment.js';
import { carryGall, ordersFor } from '../src/model/build.js';
import { Selection } from '../src/model/selection.js';
import { onSameFloor, pairShafts, throughShafts } from '../src/model/shafts.js';
import { nameAttacks, nameLinks } from '../src/model/orders.js';
import { makeRouter } from '../src/model/router.js';
import { RAYS, clarity, eyesAt, outline, plainInFog, reachOf } from '../src/model/sight.js';
import { anchorsAboard, findStints, seatGunners, vehiclePath, whoClimbed, without } from '../src/model/vehicles.js';
import { isWall, nearestOpen, readWalls } from '../src/model/walls.js';
import { cloakAt, findStealth, spottedAt, veil } from '../src/model/stealth.js';
import { groundToPaint } from '../src/model/terrain.js';
import { RECHARGE, findDrinks } from '../src/model/wells.js';
import { Camera } from '../src/view/camera.js';
import { nudges, placeLabels, settle } from '../src/view/crowd.js';
import { monograms } from '../src/view/monogram.js';
import { portraitAt, readiness } from '../src/view/portrait.js';

const at = (track, loop) => trackAt(track, STEP, loop);
const near = (p, x, y, slack = 0.6) =>
  assert.ok(Math.hypot(p.x - x, p.y - y) <= slack, `expected about (${x}, ${y}), got (${p.x}, ${p.y})`);

test('a build uses the newest table that is not newer than it', () => {
  const index = { newest: 30, tables: [[10, 10], [20, 10], [30, 30]] };
  assert.equal(tableFor(index, 25), 10);
  assert.equal(tableFor(index, 30), 30);
  assert.equal(tableFor(index, 99), 30);
});

test('a hero follows move orders and still meets every recorded position', () => {
  const anchors = [{ loop: 0, x: 0, y: 0, spawn: true }, { loop: 160, x: 20, y: 20 }];
  const commands = [{ loop: 0, kind: 'go', x: 20, y: 0 }, { loop: 74, kind: 'go', x: 20, y: 40 }];
  const { track } = buildTrack({ anchors, commands }, 160);
  near(at(track, 0), 0, 0);
  near(at(track, 160), 20, 20);
  // Round the corner, not across the diagonal.
  near(at(track, 76), 20, 0, 4);
});

test('a hero without orders waits for the gates, then walks to the lane at a walking pace', () => {
  const anchors = [{ loop: 0, x: 10, y: 10, spawn: true }, { loop: 1200, x: 110, y: 10 }];
  const { track } = buildTrack({ anchors, gates: 600 }, 1200);
  const x = (loop) => track[Math.floor(loop / STEP) * 2];
  assert.equal(x(590), 10);
  const speed = ((x(840) - x(680)) / 160) * 16;
  assert.ok(speed > 4 && speed < 5, `walks at ${speed} a second`);
  assert.equal(x(1100), 110);
  const late = buildTrack({ anchors, gates: 1000 }, 1200).track; // has to hurry
  assert.ok(Math.abs(late[Math.floor(1200 / STEP) * 2] - 110) < 0.01);
});

test('a hero lies where they fell and comes back where they were next seen', () => {
  const deaths = [{ loop: 100, until: 300, x: 50, y: 50 }];
  const anchors = [
    { loop: 0, x: 50, y: 48, spawn: true },
    { loop: 100, x: 50, y: 50 },
    { loop: 300, x: 5, y: 5, spawn: true },
    { loop: 400, x: 8, y: 5 },
  ];
  const { track, rides } = buildTrack({ anchors, deaths }, 400);
  const body = { label: '', deaths, track, rides };
  const model = { step: STEP, players: [{ bodies: [body] }] };
  const [falling] = heroesAt(model, 110);
  near(falling, 50, 50);
  assert.ok(falling.gone > 0 && falling.gone < 1);
  assert.equal(heroesAt(model, 200).length, 0);
  assert.ok(deathAt(deaths, 299));
  assert.equal(deathAt(deaths, 300), null);
  near(heroesAt(model, 304)[0], 5, 5);
  // A ghost leaves a body behind and is still there himself.
  deaths[0].ghost = true;
  const [ghost] = heroesAt(model, 110);
  assert.deepEqual([ghost.ghost, ghost.gone, ghost.fell.x], [true, 0, deaths[0].x]);
  assert.equal(heroesAt(model, 200)[0].fell, undefined);
});

test('a mounted hero covers more ground, until an ability throws them off', () => {
  const anchors = [{ loop: 0, x: 0, y: 0, spawn: true }];
  const go = { loop: 0, kind: 'go', x: 500, y: 0 };
  const walk = buildTrack({ anchors, commands: [go] }, 320);
  const commands = [go, { loop: 16, kind: 'mount' }, { loop: 160, kind: 'cast' }];
  const ride = buildTrack({ anchors, commands }, 320);
  assert.deepEqual(walk.rides, []);
  assert.deepEqual(ride.rides, [[34, 160]]);
  const speed = ({ track }, from, to) => (at(track, to).x - at(track, from).x) / (to - from);
  assert.ok(Math.abs(speed(ride, 60, 120) / speed(walk, 60, 120) - 1.3) < 0.01);
  assert.ok(Math.abs(speed(ride, 200, 300) / speed(walk, 200, 300) - 1) < 0.01);
  const body = { label: '', deaths: [], ...ride };
  const riding = (loop) => heroesAt({ step: STEP, players: [{ bodies: [body] }] }, loop)[0].riding;
  assert.deepEqual([33, 34, 159, 160].map(riding), [false, true, true, false]);
});

test('a hero walks round a wall', () => {
  const [w, h] = [60, 60];
  // Open ground, but for a block in the middle of the way.
  const cells = Float32Array.from({ length: w * h }, (_, i) => (i % w >= 24 && i % w < 36 && i / w < 20 ? 0 : 1));
  const route = makeRouter({ w, h, cells });
  assert.equal(route(5, 5, 20, 20), null);
  const { track } = buildTrack(
    { anchors: [{ loop: 0, x: 10, y: 10 }], commands: [{ loop: 0, kind: 'go', x: 50, y: 10 }], route },
    640
  );
  near(at(track, 640), 50, 10);
  for (let loop = 0; loop <= 640; loop += STEP) {
    const p = at(track, loop);
    assert.ok(p.x < 24 || p.x > 36 || p.y >= 19, `inside the wall at (${p.x}, ${p.y})`);
  }
});

test('mounting up is found again after a patch renumbers the abilities', () => {
  const cast = (link) => ({ loop: 0, kind: 'cast', link });
  const inputs = Array.from({ length: 10 }, (_, i) => [cast(131), cast(135), cast(200 + i)]);
  nameLinks(inputs, 99999);
  for (const commands of inputs) assert.deepEqual(commands.map((c) => c.kind), ['mount', 'hearth', 'cast']);
});

test('a teleport is never drawn as a slide', () => {
  const track = Float32Array.of(0, 0, 90, 0);
  assert.equal(trackAt(track, STEP, 3).x, 0);
  assert.equal(trackAt(track, STEP, 4).x, 90);
});

test('unit paths interpolate and hold at both ends', () => {
  const path = Float32Array.of(10, 0, 0, 20, 10, 0);
  assert.equal(pathAt(path, 0).x, 0);
  assert.equal(pathAt(path, 15).x, 5);
  assert.equal(pathAt(path, 99).x, 10);
});

test('the clock counts up to the gates opening', () => {
  assert.equal(clockText(-160), '-0:10');
  assert.equal(clockText(0), '0:00');
  assert.equal(clockText(16 * 754), '12:34');
});

test('the camera keeps the point under the pointer when zooming', () => {
  const camera = new Camera();
  camera.box = { x0: 0, y0: 0, x1: 200, y1: 180 };
  camera.resize(1000, 700, { top: 100, bottom: 100, side: 0 });
  camera.flyTo(camera.home(), 0, true);
  const before = camera.toMap(600, 400);
  camera.zoomAt(600, 400, 2);
  const after = camera.toMap(600, 400);
  assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 1e-6);
  const [, north] = camera.toScreen(100, 180);
  const [, south] = camera.toScreen(100, 0);
  assert.ok(north < south, 'north is up');
});

test('the whole battleground stays clear of what stands around it', () => {
  const camera = new Camera();
  camera.box = { x0: 0, y0: 0, x1: 200, y1: 100 };
  for (const [width, height] of [[600, 400], [900, 300]]) {
    camera.resize(width, height, { top: 40, bottom: 60, side: 120 });
    camera.flyTo(camera.home(), 0, true);
    const [left, top] = camera.toScreen(0, 100);
    const [right, bottom] = camera.toScreen(200, 0);
    assert.ok(left > 119.9 && right < width - 119.9 && top > 39.9 && bottom < height - 59.9);
  }
});

test('heroes in one match get different letters', () => {
  const names = monograms(['Kharazim', "Kel'Thuzad", 'Li Li', 'Li-Ming', 'Lt. Morales', 'Malfurion', 'Malthael', 'Lúcio', 'Cho', 'Gall']);
  assert.equal(new Set(names).size, 10);
});

test('letters come from the name itself and not from its article', () => {
  assert.deepEqual(monograms(['The Lost Vikings', 'The Butcher', 'Les Vikings perdus', 'El Carnicero', 'Li Li']), ['Los', 'But', 'Vik', 'Car', 'LiL']);
});

test('an attack made on the move is not taken for an ability', () => {
  const shots = Array.from({ length: 12 }, (_, i) => ({
    loop: i * 8, kind: 'aim', link: 137, slot: 0, x: 1, y: 1, foe: i % 2 ? true : undefined,
  }));
  const heal = Array.from({ length: 12 }, (_, i) => ({
    loop: i * 8, kind: 'aim', link: 300, slot: 0, x: 1, y: 1, foe: i % 3 ? false : undefined,
  }));
  const bear = shots.map((c) => ({ ...c, link: 150, pet: 'Focus' })); // Rexxar's orders to Misha
  const commands = [...shots, ...heal, ...bear];
  nameAttacks(commands);
  assert.ok(bear.every((c) => c.kind === 'aim'));
  assert.deepEqual([shots[0].kind, shots[1].kind], ['fight', 'follow']);
  assert.ok(heal.every((c) => c.kind === 'aim'));
});

test('abilities and threats name the heroes involved, once per attempt', () => {
  const [ours, theirs] = [{}, {}];
  const heroes = [
    { player: 0, body: 0, parts: [{ unit: ours }] },
    { player: 1, body: 0, parts: [{ unit: theirs }] },
  ];
  const aim = (loop, unit) => ({ loop, kind: 'aim', link: 200, slot: 0, x: 3, y: 4, unit });
  const { casts, threats } = findFights(heroes, [
    {
      team: 0, bodies: [{ deaths: [{ loop: 200, until: 400 }] }],
      commands: [aim(10, theirs), aim(14, theirs), aim(60, ours), aim(250, theirs)],
    },
    { team: 1, bodies: [{ deaths: [] }], commands: [{ loop: 30, kind: 'follow', x: 0, y: 0, unit: ours }] },
  ]);
  // The repeat at 14 is the same attempt, and at 250 the caster is dead.
  assert.deepEqual(casts, [
    { loop: 10, by: [0, 0], x: 3, y: 4, on: [1, 0] },
    { loop: 60, by: [0, 0], x: 3, y: 4, on: [0, 0] },
  ]);
  assert.deepEqual(threats.map((t) => [t.loop, ...t.on, t.team]), [[10, 1, 0, 0], [30, 0, 0, 1], [250, 1, 0, 0]]);
  assert.deepEqual(recent(casts, 60, 10).map((c) => c.loop), [60]);
  assert.deepEqual(recent(casts, 59, 10), []);
});

test('a warning grows until the death and stops with it', () => {
  const deaths = [{ loop: 100, until: 200 }, { loop: 500, until: 600 }];
  assert.equal(nextDeath(deaths, 50), 100);
  assert.equal(nextDeath(deaths, 100), 500);
  assert.equal(nextDeath(deaths, 500), null);
  assert.equal(doom(100, 51, 48), 0);
  assert.equal(doom(100, 76, 48), 0.5);
  assert.equal(doom(100, 100, 48), 0);
  assert.equal(doom(null, 0, 48), 0);
});

test('markers in a crowd come apart without straying far', () => {
  const r = 20;
  const home = [[100, 100], [103, 101], [98, 104], [105, 96], [101, 107]];
  const tokens = home.map(([sx, sy]) => ({ sx, sy }));
  settle(tokens, r);
  for (const [i, a] of tokens.entries()) {
    assert.ok(Math.hypot(a.sx - home[i][0], a.sy - home[i][1]) <= r * 2.2 + 0.01);
    for (const b of tokens.slice(i + 1)) assert.ok(Math.hypot(a.sx - b.sx, a.sy - b.sy) > r * 1.6);
  }
});

test('markers glide past each other instead of trading places at once', () => {
  const r = 20;
  const tokensAt = (loop) => [{ key: 'a', sx: loop * 5, sy: 0 }, { key: 'b', sx: -loop * 5, sy: 1 }];
  let last = null;
  for (let loop = -20; loop <= 20; loop += 0.25) {
    const [dx, dy] = nudges(tokensAt, loop, 2, r).get('a');
    if (last) assert.ok(Math.hypot(dx - last[0], dy - last[1]) < r * 0.2);
    last = [dx, dy];
  }
});

test('a name moves to its other spot when a hero covers the first', () => {
  const label = { x: 100, spots: [132, 69], w: 50, h: 13 };
  const alone = placeLabels([label], [], 20);
  assert.deepEqual(alone.map((p) => [p.y, p.alpha]), [[132, 1]]);
  const crowded = placeLabels([label], [{ sx: 100, sy: 140 }], 20);
  assert.deepEqual(crowded.map((p) => p.y), [69]);
});

const every = (link, from, wait, count) =>
  Array.from({ length: count }, (_, i) => ({ loop: (from + i * wait) * LOOPS_PER_SECOND, kind: 'cast', link }));
const picks = (first, ...seconds) =>
  seconds.map((t, i) => ({ loop: t * LOOPS_PER_SECOND, name: i ? 'Talent' : first }));

test('the heroic is the slow ability first used after the fourth talent', () => {
  const commands = [
    ...every(300, 10, 9, 60), ...every(301, 12, 14, 40),
    ...every(303, 405, 12, 20), // another new ability, but used all the time
    ...every(302, 420, 80, 5),
    ...every(304, 700, 80, 3), // came with a later talent
  ].sort((a, b) => a.loop - b.loop);
  assert.equal(findHeroic(commands, picks('Hero', 5, 100, 200, 400, 600)), 302);
  assert.equal(findHeroic(commands, picks('Hero', 5, 100, 200)), null);
});

test('Tracer has her heroic from the start: the lesser used of the two abilities she aims', () => {
  const aim = (link, count) => every(link, 60, 20, count).map((c) => ({ ...c, kind: 'aim' }));
  const talents = picks('TracerTalent', 5, 100, 200, 400, 600);
  const commands = [...aim(848, 100), ...aim(855, 18), ...every(851, 60, 9, 100), ...aim(500, 30)];
  assert.equal(findHeroic(commands, talents), 855);
  assert.equal(findHeroic(aim(848, 100), talents), null);
  assert.equal(findHeroic([], talents), null);
});

test('a heroic saved until after the next talent is still found', () => {
  const press = (link, ...seconds) => seconds.map((t) => ({ kind: 'cast', link, loop: t * 16 }));
  const basics = [300, 301].flatMap((link) => press(link, ...Array.from({ length: 10 }, (_, i) => 10 + i * 9)));
  const talents = [5, 100, 200, 400, 600].map((t) => ({ loop: t * 16, name: 'Hero' }));
  const late = press(302, 700, 900);
  assert.equal(findHeroic([...basics, ...late], talents), 302);
  // A cancel button turns up first, but is not worth a wait; a far number is someone else's.
  assert.equal(findHeroic([...basics, ...press(304, 650), ...late], talents), 302);
  assert.equal(findHeroic([...basics, ...press(900, 650, 800)], talents), null);
});

test('an ability used again long before the heroic could be is something else', () => {
  const press = (link, ...seconds) => seconds.map((t) => ({ kind: 'cast', link, loop: t * 16 }));
  const basics = [300, 301].flatMap((link) => press(link, ...Array.from({ length: 10 }, (_, i) => 10 + i * 9)));
  const talents = [5, 100, 200, 400, 600].map((t) => ({ loop: t * 16, name: 'LostVikingsHeroicAbilityPlayAgain' }));
  assert.equal(COOLDOWNS.LostVikingsHeroicAbilityPlayAgain[0], 100);
  assert.equal(findHeroic([...basics, ...press(302, 700, 736)], talents), null);
  assert.equal(findHeroic([...basics, ...press(302, 700, 736), ...press(303, 800, 910)], talents), 303);
});

test('a selection follows clicks, groups and what drops out of it', () => {
  const chosen = new Selection();
  const pick = (mask, tags, group = 10) =>
    chosen.read({ name: 'SSelectionDeltaEvent', m_controlGroupId: group, m_delta: { m_removeMask: mask, m_addUnitTags: tags } });
  const key = (index, update, mask = { None: null }) =>
    chosen.read({ name: 'SControlGroupUpdateEvent', m_controlGroupIndex: index, m_controlGroupUpdate: update, m_mask: mask });
  assert.deepEqual(chosen.tags, []);
  pick({ None: null }, [30, 10, 20]);
  assert.deepEqual(chosen.tags, [10, 20, 30]);
  key(1, 0); // kept under 1
  pick({ OneIndices: [0, 2] }, []);
  assert.deepEqual(chosen.tags, [20]);
  key(2, 0);
  pick({ ZeroIndices: [] }, [10]);
  assert.deepEqual(chosen.tags, [10]);
  key(2, 1); // 20 is joined by 10
  key(1, 2);
  assert.deepEqual(chosen.tags, [10, 20, 30]);
  pick({ Mask: [3, 5] }, []); // the first and the third go
  assert.deepEqual(chosen.tags, [20]);
  key(2, 2);
  assert.deepEqual(chosen.tags, [10, 20]);
  key(1, 3);
  key(1, 2);
  assert.deepEqual(chosen.tags, []);
});

test('each Viking follows the orders given while he was selected, or his vehicle was', () => {
  const [olaf, erik, cannon] = [{}, {}, {}];
  const body = (unit) => ({ parts: [{ unit }] });
  const orders = [[10, olaf, erik], [20, erik], [30, olaf], [40, cannon], [50, olaf]].map(([loop, ...to]) => ({ loop, to }));
  const loops = (...args) => ordersFor(...args).map((c) => c.loop);
  assert.deepEqual(loops(body(olaf), [], orders), [10, 30, 50]);
  assert.deepEqual(loops(body(erik), [], orders), [10, 20]);
  assert.deepEqual(loops(body(olaf), [{ unit: cannon, from: 25, to: 45 }], orders), [10, 40, 50]);
});

test('Gall goes wherever his own Cho goes', () => {
  const player = (heroId, team) => ({ heroId, team, bodies: [{ label: heroId, fixes: [heroId, team], track: [team], rides: [], homes: [], hearths: [] }] });
  const players = [player('Cho', 1), player('Gall', 0), player('Cho', 0)];
  carryGall(players);
  assert.deepEqual(players[1].bodies[0], { ...players[2].bodies[0], label: 'Gall' });
  const alone = [player('Gall', 0)];
  carryGall(alone);
  assert.deepEqual(alone[0].bodies[0].track, [0]);
});

test('an ability of several Vikings comes from each who is alive', () => {
  const units = [{}, {}, {}];
  const heroes = units.map((unit, body) => ({ player: 0, body, parts: [{ unit }] }));
  const deaths = [[], [{ loop: 50, until: 300 }], []];
  const cast = (loop, ...to) => ({ loop, kind: 'aim', link: 200, slot: 0, x: 3, y: 4, to: to.map((i) => units[i]) });
  const { casts } = findFights(heroes, [
    { team: 0, bodies: deaths.map((list) => ({ deaths: list })), commands: [cast(10, 0, 1, 2), cast(100, 0, 1), cast(200, 2), cast(250, 1)] },
  ]);
  assert.deepEqual(casts.map((c) => [c.loop, ...c.by]), [[10, 0, 0, 1, 2], [100, 0, 0], [200, 0, 2]]);
});

test('heroes go down to the mines and back by the ladders', () => {
  const place = (x, y) => ({ x, y });
  const shafts = pairShafts({ top: [place(50, 90), place(50, 60)], bottom: [place(60, 5), place(60, 35)] });
  assert.deepEqual(shafts.map((s) => [s.top.y, s.bottom.y]), [[90, 35], [60, 5]]);
  assert.deepEqual(pairShafts({ top: [], bottom: [] }), []);
  const anchors = [{ loop: 0, ...place(50, 100) }, { loop: 200, ...place(60, 25) }, { loop: 300, ...place(50, 110), spawn: true }];
  const route = throughShafts(anchors, shafts);
  assert.deepEqual(route.map((a) => [a.loop, a.y]), [[0, 100], [100, 90], [101, 35], [200, 25], [300, 110]]);
  assert.equal(throughShafts(anchors, shafts, () => true).length, 3);
  assert.equal(throughShafts(anchors, []), anchors);
  // One more click on the ladder after taking it is no wish to go back.
  const clicks = [[50, 50, 90], [110, 50, 90], [120, 60, 25]].map(([loop, x, y]) => ({ loop, x, y }));
  assert.deepEqual(onSameFloor([...clicks, { loop: 150 }], route, shafts).map((c) => c.loop), [50, 120, 150]);
  const { track } = buildTrack({ anchors, commands: clicks, shafts }, 320);
  for (let loop = 0; loop < 300; loop += STEP) assert.ok(at(track, loop).y > 80 || at(track, loop).y < 40, `between the floors at ${loop}`);
});

test('pressing a heroic again straight away is still one use', () => {
  const presses = [100, 130, 600].map((loop) => ({ loop, kind: 'cast', link: 302 }));
  const { casts } = findFights([], [{ team: 0, bodies: [{ deaths: [] }], commands: presses, heroic: 302 }]);
  assert.deepEqual(casts.filter((c) => c.heroic).map((c) => c.loop), [100, 600]);
});

test('a heroic is away for as long as the game says, or until its next use', () => {
  const at = (seconds) => seconds * LOOPS_PER_SECOND;
  const uses = (...seconds) => seconds.map((s) => ({ loop: at(s) }));
  const spans = (name, talents, casts) =>
    spentTimes({ name, loop: at(100) }, talents, casts)?.map((s) => [s.loop / LOOPS_PER_SECOND, s.until / LOOPS_PER_SECOND]);
  const army = 'ArthasHeroicAbilityArmyoftheDead';
  const [seconds] = COOLDOWNS[army];
  assert.deepEqual(spans(army, [], uses(200, 400)), [[200, 200 + seconds], [400, 400 + seconds]]);
  // Whatever brought it back early, being used again proves that it was ready.
  assert.deepEqual(spans(army, [], uses(200, 230)), [[200, 230], [230, 230 + seconds]]);
  // A talent that shortens it counts from the moment it is picked.
  const talent = { name: 'ArthasMasteryLegionOfNorthrendArmyoftheDead', loop: at(300) };
  assert.deepEqual(spans(army, [talent], uses(200, 400)).map(([a, b]) => b - a), [seconds, seconds - 30]);
  // One that can be saved up is only away once the last of them is used.
  const [stored, [wait, holds]] = Object.entries(COOLDOWNS).find(([, [, max, first]]) => max === 2 && first === 2);
  assert.equal(holds, 2);
  assert.deepEqual(spans(stored, [], uses(200, 201)), [[201, 200 + wait]]);
  assert.equal(spentTimes({ name: 'AlwaysAtWork', loop: 0 }, [], []), null);
});

test('the heroic taken is the fourth pick, or what Tracer has from the start', () => {
  assert.equal(takenHeroic(picks('Hero', 5, 100, 200)), null);
  assert.equal(takenHeroic(picks('Hero', 5, 100, 200, 400)).loop, 400 * LOOPS_PER_SECOND);
  const taken = takenHeroic(picks('TracerTalent', 5));
  assert.deepEqual(taken, { name: 'TracerPulseBomb', loop: 0 });
  // Hers comes back by the damage she deals, so nobody can say when.
  assert.ok(spentTimes(taken, [], [{ loop: 50 }, { loop: 60, again: true }]).every((s) => s.loop === 50 && !s.sure));
});

test('a portrait shows a heroic once it is taken: ready, or how long until it is', () => {
  const heroic = { name: 'x', loop: 400, spent: [{ loop: 800, until: 1600, sure: true }, { loop: 2000, until: 2400, sure: false }] };
  assert.equal(readiness(null, 500), null);
  assert.equal(readiness(heroic, 399), null);
  assert.deepEqual(readiness(heroic, 400), { known: true, ready: true, back: 1, wait: null });
  assert.deepEqual(readiness(heroic, 1200), { known: true, ready: false, back: 0.5, wait: 25 });
  assert.equal(readiness(heroic, 1600).ready, true);
  assert.deepEqual(readiness(heroic, 2100), { known: true, ready: false, back: 0, wait: null });
  // Nothing is claimed about a player whose uses can't be told.
  assert.deepEqual(readiness({ ...heroic, spent: null }, 900), { known: false, ready: false, back: 1, wait: null });
});

test('a drink needs the hero to reach their own well', () => {
  const { track } = buildTrack({ anchors: [{ loop: 0, x: 0, y: 0, spawn: true }] }, 4000);
  const click = (loop, x, team = 0) => ({ loop, kind: 'follow', x, y: 0, unit: { structure: 'well', team } });
  const drinks = (...commands) => findDrinks(commands, { team: 0, deaths: [] }, track, STEP).map((d) => d.loop);
  assert.deepEqual(drinks(click(100, 2)), [100]);
  assert.deepEqual(drinks(click(100, 40)), []);
  assert.deepEqual(drinks(click(100, 2, 1)), []);
  assert.deepEqual(drinks(click(100, 2), click(140, 2), click(100 + RECHARGE, 2)), [100, 100 + RECHARGE]);
});

test('a portrait counts down to the return, then flashes', () => {
  const hero = {
    deaths: [{ loop: 1000, until: 1320 }, { loop: 5000, until: Infinity }],
    heroic: { name: 'x', loop: 400, spent: [] }, heroics: [{ loop: 700 }], levels: [{ loop: 200, level: 2 }],
  };
  const look = (loop, rate = 1, calm = false) => portraitAt(hero, loop, rate, calm);
  assert.equal(look(100).ult, null);
  assert.equal(look(400).ult.ready, true);
  assert.equal(look(199).level, null);
  assert.ok(look(205).level > 0);
  assert.ok(look(702).heroic > 0 && look(702).lit > 0);
  assert.equal(look(699).heroic, 0);
  assert.equal(look(2000).lit, 0);
  assert.ok(look(990, 1, true).lit > look(960, 1, true).lit);

  assert.deepEqual([look(1000).dead, look(1000).wait, look(1000).back], [true, 20, 0]);
  assert.equal(look(1160).back, 0.5);
  assert.equal(look(1160).near, 0);
  assert.ok(look(1310).near > 0.5);
  assert.equal(look(1320).dead, false);
  assert.ok(look(1321).lit > 0.5 && look(1321).wave > 0);
  // Someone who never returns has no countdown.
  assert.deepEqual([look(5100).dead, look(5100).wait, look(5100).back], [true, null, 0]);
  // Less motion: no thrown rings and no growing, but the state still shows.
  assert.deepEqual([look(702, 1, true).wave, look(702, 1, true).swell], [null, 0]);
  assert.ok(look(702, 1, true).heroic > 0);
});

test('a portrait of several heroes tells who is down, and is dead only when all are', () => {
  const parties = [[{ loop: 100, until: 420 }], [{ loop: 200, until: 520 }], [{ loop: 300, until: 460 }, { loop: 900, until: Infinity }]];
  const deaths = allDown(parties.map((d) => ({ deaths: d })));
  assert.deepEqual(deaths, [{ loop: 300, until: 420 }]);
  const look = (loop) => portraitAt({ deaths, parties, heroic: null, heroics: [], levels: [] }, loop, 1, false);
  assert.deepEqual(look(50).down, []);
  assert.deepEqual([look(260).dead, look(260).down], [false, [{ body: 0, wait: 10 }, { body: 1, wait: 17 }]]);
  assert.deepEqual([look(340).dead, look(340).wait, look(340).down], [true, 5, []]);
  assert.deepEqual(look(950).down, [{ body: 2, wait: null }]);
});

test('a team sees round its own heroes, buildings and minions only', () => {
  const still = (x) => Array.from({ length: 40 }, () => [x, 50]).flat();
  const hero = (team, x, deaths = []) => ({ team, bodies: [{ label: null, deaths, track: still(x) }] });
  const model = {
    step: STEP,
    players: [hero(0, 20, [{ loop: 40, until: 80, x: 20, y: 50 }]), hero(1, 60)],
    structures: [{ team: 0, born: 0, died: 30, owners: [], x: 90, y: 50, reach: 10 }],
    units: [
      { team: 0, born: 0, died: null, owners: [], path: [0, 120, 50], reach: 8 },
      { team: 0, born: 0, died: null, owners: [], path: [0, 150, 50], reach: 0 },
    ],
  };
  const sees = (loop, x) => clarity(eyesAt(model, 0, loop), x, 50);
  assert.equal(sees(20, 31), 1);
  assert.equal(sees(20, 60), 0, 'the enemy hero gives no sight');
  assert.equal(sees(20, 90), 1);
  assert.equal(sees(39, 90), 0, 'a fallen building sees nothing');
  assert.equal(sees(20, 127), 1);
  assert.equal(sees(20, 150), 0, 'an objective marker sees nothing');
  assert.ok(sees(44, 20) > 0 && sees(44, 20) < 1, 'sight closes gradually on death');
  assert.equal(sees(60, 20), 0);
  assert.equal(sees(100, 20), 1);
  const edge = [12.2, 12.6, 13].map((d) => sees(20, 20 + d));
  assert.ok(edge[0] > edge[1] && edge[1] > edge[2] && edge[2] > 0, 'the edge is soft');
});

/** A battleground of 60 by 40 with one wall, 4 thick and 30 tall, standing on its lower edge. */
function walled() {
  const [w, h] = [60, 40];
  const bytes = new Uint8Array(w * h);
  for (let y = 0; y < 30; y++) bytes.fill(0xff, y * w + 28, y * w + 32);
  return { bytes, size: { w, h }, walls: readWalls(bytes, { w, h }) };
}

test('the walls of a battleground are read to half a unit', () => {
  const { bytes, size, walls } = walled();
  assert.equal(readWalls(bytes, { w: 59, h: 40 }), null, 'made for another map');
  assert.deepEqual([27.9, 28.1, 31.9, 32.1].map((x) => isWall(walls, x, 5)), [false, true, true, false]);
  assert.equal(isWall(walls, -1, 5), true);
  // Only the quarter with the higher x and lower y is wall, and only the opposite one blocks sight.
  const one = readWalls([0b0100_0010], { w: 1, h: 1 });
  assert.deepEqual([[...one.solid], [...one.opaque]], [[0, 1, 0, 0], [0, 0, 1, 0]]);
  near(nearestOpen(walls, 29, 5, 4), 27.75, 5, 0.3);
  assert.deepEqual(nearestOpen(walls, 10, 5, 4), { x: 10, y: 5 });
  assert.equal(nearestOpen(walls, 30, 5, 1), null, 'too far in');
  assert.ok(size.w * 2 === walls.w && size.h * 2 === walls.h);
});

test('a hero goes round the game’s own walls and never stops inside one', () => {
  const { size, walls } = walled();
  const route = makeRouter({ ...size, cells: new Uint8Array(size.w * size.h) }, walls);
  const go = (x, y) =>
    buildTrack({ anchors: [{ loop: 0, x: 10, y: 10 }], commands: [{ loop: 0, kind: 'go', x, y }], route, walls }, 960).track;
  const across = go(50, 10);
  near(at(across, 960), 50, 10);
  for (let loop = 0; loop <= 960; loop += STEP) {
    const p = at(across, loop);
    assert.ok(!isWall(walls, p.x, p.y), `inside the wall at (${p.x}, ${p.y})`);
  }
  near(at(go(29, 10), 960), 27.75, 10, 0.8); // sent into the wall, a hero stops beside it
});

test('nobody sees through a wall', () => {
  const { walls } = walled();
  const eyes = [{ x: 24, y: 10, reach: 12, open: 1 }];
  assert.ok(clarity(eyes, 34, 10) > 0);
  assert.equal(clarity(eyes, 34, 10, walls), 0);
  assert.equal(clarity(eyes, 24, 18, walls), 1);
  assert.equal(clarity(eyes, 28.5, 10, walls), 1, 'the face of the wall shows');
  assert.equal(outline(eyes[0], walls).length, RAYS);
  assert.equal(outline({ x: 5, y: 35, reach: 4, open: 1 }, walls), null, 'nothing in the way');
});

test('how far things see, and what fog hides', () => {
  assert.equal(reachOf('TownCannonTowerL2'), 10);
  assert.equal(reachOf('TownCannonTowerL2Standalone'), 8);
  assert.equal(reachOf('FootmanMinion'), 8);
  assert.equal(plainInFog('minion', 'FootmanMinion'), false);
  assert.equal(plainInFog('merc', 'ZergZergling'), false);
  assert.equal(plainInFog('boss', 'TerranArchangelLaner'), true);
});

test('a vehicle waits for its rider, then the two move as one', () => {
  const rider = {};
  const dragon = {
    type: 'VehicleDragon', died: 900,
    points: [0, 50, 50, 560, 60, 50, 720, 80, 50, 900, 90, 50],
    owners: [{ loop: 100, player: null }, { loop: 480, player: rider }],
  };
  const [stint, ...rest] = findStints([dragon], 2000);
  assert.deepEqual([stint.player, stint.from, stint.to, rest.length], [rider, 480, 900, 0]);
  const aboard = anchorsAboard(stint);
  assert.deepEqual([aboard[0].loop, aboard[0].x, aboard.length], [480, 50, 4]);
  const { track } = buildTrack({ anchors: [{ loop: 0, x: 45, y: 50, spawn: true }, ...aboard] }, 2000);
  const path = vehiclePath(dragon.points, [{ ...stint, track }]);
  near(pathAt(path, 470), 50, 50, 0.01);
  for (const loop of [480, 560, 640, 720, 900]) near(pathAt(path, loop), at(track, loop).x, at(track, loop).y, 0.01);
  near(pathAt(path, 720), 80, 50, 0.01);
  assert.deepEqual(without([[0, 100], [450, 500], [600, 700], [880, 950]], [stint]), [[0, 100], [450, 480], [900, 950]]);
});

test('a gunner goes where the driver goes', () => {
  const seat = (type, from, to, x) => ({ unit: { type }, from, to, track: new Float32Array(22).fill(x) });
  const gunner = seat('VolskayaVehicleGunner', 8, 40, 1);
  seatGunners([seat('VolskayaVehicle', 0, 20, 5), gunner]);
  assert.deepEqual([4, 8, 20, 24].map((loop) => at(gunner.track, loop).x), [1, 5, 5, 1]);
});

test('the Viking in a vehicle is the one who was beside it and not seen elsewhere since', () => {
  const unit = { type: 'VehicleDragon', points: [100, 50, 50, 700, 60, 90, 900, 60, 120] };
  const stint = { unit, from: 480, to: 1000 };
  const at = (...places) => ({ deaths: [], anchors: places.map(([loop, x, y]) => ({ loop, x, y })) });
  const beside = at([470, 51, 50], [1010, 60, 121]);
  const farOff = at([470, 150, 50], [1010, 60, 121]);
  const stayed = at([470, 52, 50], [720, 52, 50], [1010, 60, 118]);
  assert.equal(whoClimbed([farOff, beside, stayed], stint), 1);
  assert.equal(whoClimbed([beside, beside], stint), -1);
  assert.equal(whoClimbed([{ ...beside, deaths: [{ loop: 400, until: 600 }] }, stayed], stint), -1);
});

test('a bush hides what is in it and behind it from those outside, and nothing from those inside', () => {
  const size = { w: 60, h: 40 };
  const bytes = new Uint8Array(2 * size.w * size.h);
  for (let i = 0; i < size.w * size.h; i++) if (i % size.w >= 28 && i % size.w < 32) bytes[size.w * size.h + i] = 1;
  const walls = readWalls(bytes, size);
  assert.equal(isWall(walls, 30, 10), false, 'bushes stop nobody');
  const sees = (from, to) => clarity([{ x: from, y: 10, reach: 12, open: 1 }], to, 10, walls) > 0;
  assert.equal(sees(24, 27), true);
  assert.equal(sees(24, 30), false);
  assert.equal(sees(24, 34), false);
  assert.equal(sees(29, 31), true);
  assert.equal(sees(30, 24), true);
});

test('an enemy who clicks on a hero has seen them, and Nova slips away when left in peace', () => {
  const body = { player: 0, body: 0, parts: [{ unit: 7 }] };
  const hero = (heroId, team, commands) => ({ heroId, team, bodies: 1, talents: [], commands });
  const [nova] = findStealth([body], [
    hero('Nova', 0, [{ loop: 400, kind: 'follow', unit: 9, foe: true }]),
    hero('Raynor', 1, [{ loop: 200, kind: 'follow', unit: 7, foe: true }]),
    hero('Tassadar', 0, [{ loop: 300, kind: 'aim', unit: 7, link: 200 }]),
  ]);
  assert.deepEqual(nova.spotted, [{ loop: 200 }], 'a friend’s shield gives nobody away');
  assert.deepEqual([100, 200, 210, 300].map((loop) => spottedAt(nova, loop)), [0, 1, 1, 0]);
  assert.deepEqual([100, 200, 260, 390, 401, 460].map((loop) => cloakAt(nova, loop)), [1, 0, 1, 1, 0, 1]);
  const walks = { ...nova, track: Float32Array.from({ length: 400 }, (_, i) => (i % 2 ? 0 : Math.min(i / 2, 100))) };
  assert.ok(veil(walks, 100, true) < veil(walks, 100, false), 'her own side sees her better');
  assert.equal(veil(walks, 201, true), 1);
  assert.equal(veil(walks, 700, true), 0, 'nothing shows of her when she stands still');
  assert.ok(!findStealth([body], [hero('Valeera', 0, [])])[0].cloak);
});

test('the walls settle how far the painted ground goes', () => {
  const size = { w: 100, h: 40 };
  const track = new Float32Array(400);
  for (let i = 0; i < 200; i++) track.set([5 + (i % 20), 20], i * 2);
  const bytes = new Uint8Array(size.w * size.h);
  for (let i = 0; i < bytes.length; i++) if (i % size.w >= 30 && i % size.w < 40) bytes[i] = 0xff;
  const model = { size, step: STEP, loops: 800, players: [{ team: 0, bodies: [{ fixes: [], track }] }], structures: [], units: [], lanes: [], camps: [], teams: [] };
  const paint = (walls) => {
    const { w, cells, worn } = groundToPaint({ ...model, walls });
    return (x) => [cells[20 * w + x] > 0.5, worn[20 * w + x] > 0.5];
  };
  const alone = paint(null);
  const walled = paint(readWalls(bytes, size));
  assert.deepEqual(walled(15), [true, true]);
  assert.deepEqual(walled(27), [true, true], 'nobody went there, but nothing is in the way');
  assert.deepEqual(alone(27)[1], false);
  assert.deepEqual(walled(31), [true, false], 'the wall is wild rock');
  assert.deepEqual(walled(36), [false, false]);
  assert.deepEqual(walled(60), [false, false], 'the far side of the wall');
});

const watching = () => {
  const camera = new Camera();
  camera.box = { x0: 0, y0: 0, x1: 200, y1: 200 };
  camera.resize(1000, 800, { top: 0, bottom: 0, side: 0 });
  return camera;
};

test('a camera that follows glides over, then moves exactly as its hero does', () => {
  const camera = watching();
  assert.ok(camera.follow({ x: 40, y: 60 }, 0));
  assert.ok(camera.follow({ x: 41, y: 60 }, 200), 'still on its way');
  assert.ok(!camera.follow({ x: 42, y: 61 }, 1000), 'there');
  near(camera, 42, 61, 1e-9);
  assert.equal(camera.zoom, camera.jumpZoom());
  camera.follow({ x: 43, y: 62 }, 1016);
  near(camera, 43, 62, 1e-9);
});

test('a camera that follows glides again when its hero jumps, unless motion is unwelcome', () => {
  const camera = watching();
  camera.follow({ x: 40, y: 60 }, 0, true);
  near(camera, 40, 60, 1e-9);
  assert.ok(camera.follow({ x: 140, y: 60 }, 16));
  near(camera, 40, 60, 1e-9);
  assert.ok(!camera.follow({ x: 140, y: 60 }, 1000));
  near(camera, 140, 60, 1e-9);
  camera.follow({ x: 20, y: 20 }, 1016, true);
  near(camera, 20, 20, 1e-9);
});

test('zooming keeps whoever is followed in the middle, and keeps the zoom', () => {
  const camera = watching();
  camera.follow({ x: 40, y: 60 }, 0, true);
  const before = camera.zoom;
  camera.zoomAt(10, 10, 1.25);
  camera.follow({ x: 40, y: 60 }, 16);
  near(camera, 40, 60, 1e-9);
  assert.ok(Math.abs(camera.zoom - before * 1.25) < 1e-9);
  camera.release();
  assert.equal(camera.trail, null);
});

test('a dead hero is where they fell until they return', () => {
  const body = { track: buildTrack({ anchors: [{ loop: 0, x: 5, y: 5, spawn: true }], commands: [] }, 160).track, deaths: [{ loop: 64, until: 128, x: 9, y: 9 }] };
  near(whereIs(body, STEP, 32), 5, 5);
  near(whereIs(body, STEP, 100), 9, 9);
});
