import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findFights } from '../src/model/fights.js';
import { namesAboard } from '../src/model/vehicles.js';

const order = (loop, kind, link, more) => ({ loop, kind, link, slot: 0, ...more });
const aim = (loop, link) => order(loop, 'aim', link, { x: 5, y: 6 });

test('the numbers of a vehicle are told by how they lie together', () => {
  const pilot = { type: 'VolskayaVehicle', commands: [aim(1, 900), aim(2, 907), order(3, 'cast', 908), aim(4, 901)] };
  const gunner = { type: 'VolskayaVehicleGunner', commands: [aim(1, 901), aim(2, 910), aim(3, 909)] };
  const named = namesAboard([pilot, gunner]);
  assert.equal(named.VolskayaVehicle.get(900), 'VolskayaVehicleCharge');
  assert.equal(named.VolskayaVehicle.get(908), 'VolskayaVehicleTShield');
  assert.equal(named.VolskayaVehicle.has(901), false); // the gunner's
  assert.equal(named.VolskayaVehicleGunner.get(909), 'VolskayaVehicleSkyLaser');
});

test('one number alone tells nothing unless it is where it always was', () => {
  const dragon = (link) => namesAboard([{ type: 'VehicleDragon', commands: [aim(1, link)] }]).VehicleDragon;
  assert.equal(dragon(98).get(98), 'VehicleDragonFireBreath');
  assert.equal(dragon(300), undefined);
  assert.deepEqual(namesAboard([]), {});
});

test('aboard a vehicle its abilities are used and not those of the hero', () => {
  const names = new Map([[89, 'VehicleDragonPunt'], [98, 'VehicleDragonFireBreath']]);
  const ann = {
    team: 0, bodies: [{ deaths: [], rises: [] }], heroic: 400, names: new Map([[400, { id: 'Storm', kind: 'aim' }]]),
    seats: [{ from: 100, to: 1000, body: 0, names }],
    // A press while the flames aren't ready, one of a hero's number, and the flames again.
    commands: [aim(50, 98), aim(200, 98), aim(230, 98), aim(240, 400), aim(300, 98), aim(310, 89), aim(1000, 400)],
  };
  const { casts } = findFights([], [ann]);
  assert.deepEqual(casts.map((c) => [c.loop, c.ability, c.aboard ?? false]), [
    [200, 'VehicleDragonFireBreath', true], [300, 'VehicleDragonFireBreath', true],
    [310, 'VehicleDragonPunt', true], [1000, 'Storm', false],
  ]);
});
