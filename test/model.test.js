import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tableFor } from '../js/decode/replay.js';
import { STEP } from '../js/model/constants.js';
import { buildTrack } from '../js/model/movement.js';
import { clockText, deathAt, heroesAt, pathAt, trackAt } from '../js/model/moment.js';
import { Camera } from '../js/view/camera.js';
import { monograms } from '../js/view/monogram.js';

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
  const orders = [{ loop: 0, x: 20, y: 0 }, { loop: 74, x: 20, y: 40 }];
  const track = buildTrack({ anchors, orders }, 160);
  near(at(track, 0), 0, 0);
  near(at(track, 160), 20, 20);
  // Round the corner, not across the diagonal.
  near(at(track, 76), 20, 0, 4);
});

test('a hero lies where they fell and comes back where they were next seen', () => {
  const deaths = [{ loop: 100, until: 300, x: 50, y: 50 }];
  const anchors = [
    { loop: 0, x: 50, y: 48, spawn: true },
    { loop: 100, x: 50, y: 50 },
    { loop: 300, x: 5, y: 5, spawn: true },
    { loop: 400, x: 8, y: 5 },
  ];
  const track = buildTrack({ anchors, deaths }, 400);
  const body = { label: '', deaths, track };
  const model = { step: STEP, players: [{ bodies: [body] }] };
  const [falling] = heroesAt(model, 110);
  near(falling, 50, 50);
  assert.ok(falling.gone > 0 && falling.gone < 1);
  assert.equal(heroesAt(model, 200).length, 0);
  assert.ok(deathAt(deaths, 299));
  assert.equal(deathAt(deaths, 300), null);
  near(heroesAt(model, 304)[0], 5, 5);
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
  camera.resize(1000, 700, { top: 100, bottom: 100 });
  camera.flyTo(camera.home(), 0, true);
  const before = camera.toMap(600, 400);
  camera.zoomAt(600, 400, 2);
  const after = camera.toMap(600, 400);
  assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 1e-6);
  const [, north] = camera.toScreen(100, 180);
  const [, south] = camera.toScreen(100, 0);
  assert.ok(north < south, 'north is up');
});

test('heroes in one match get different letters', () => {
  const names = monograms(['Kharazim', "Kel'Thuzad", 'Li Li', 'Li-Ming', 'Lt. Morales', 'Malfurion', 'Malthael', 'Lúcio', 'Cho', 'Gall']);
  assert.equal(new Set(names).size, 10);
});
