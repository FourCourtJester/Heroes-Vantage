import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keyName } from '../src/keys.js';
import { Camera } from '../src/view/camera.js';

test('the digit row is the players on every layout', () => {
  assert.equal(keyName({ key: '1', code: 'Digit1' }), '1');
  assert.equal(keyName({ key: '&', code: 'Digit1' }), '1'); // French
  assert.equal(keyName({ key: '1', code: 'Digit1', shiftKey: true }), '1');
  assert.equal(keyName({ key: '-', code: 'Digit6' }), '6');
  assert.equal(keyName({ key: '4', code: 'Numpad4' }), '4');
  assert.equal(keyName({ key: '+', code: 'NumpadAdd' }), '+');
});

test('letters go by what is typed, or by their place where that is no Latin letter', () => {
  assert.equal(keyName({ key: 'E', code: 'KeyE', shiftKey: true }), 'e');
  assert.equal(keyName({ key: 'z', code: 'KeyY' }), 'z'); // German
  assert.equal(keyName({ key: '?', code: 'Minus', shiftKey: true }), '?'); // German too
  assert.equal(keyName({ key: 'у', code: 'KeyE' }), 'e'); // Russian
  assert.equal(keyName({ key: 'Process', code: 'KeyT' }), 't'); // while a word is composed
});

test('a key held with Ctrl, Alt or Meta is another key', () => {
  assert.equal(keyName({ key: 'e', code: 'KeyE', ctrlKey: true }), 'Ctrl+e');
  assert.equal(keyName({ key: 'Enter', code: 'Enter', altKey: true }), 'Alt+Enter');
  assert.equal(keyName({ key: '1', code: 'Digit1', metaKey: true }), 'Meta+1');
  assert.equal(keyName({ key: 'Home', code: 'Home' }), 'Home');
  assert.equal(keyName({ key: ' ', code: 'Space' }), ' ');
});

test('a camera on its way to the whole map ends on all of it, whatever room is made meanwhile', () => {
  const camera = new Camera();
  camera.box = { x0: 0, y0: 0, x1: 200, y1: 150 };
  camera.resize(1000, 800, { top: 0, bottom: 100, side: 0 });
  Object.assign(camera, { x: 20, y: 20, zoom: camera.home().zoom * 3 });
  camera.flyTo(camera.home(), 0);
  camera.update(10);
  assert.ok(camera.isHome());
  camera.resize(1000, 800, { top: 0, bottom: 0, side: 0 });
  camera.update(1e6);
  const { x, y, zoom } = camera.home();
  assert.deepEqual([camera.x, camera.y, camera.zoom], [x, y, zoom]);
});
