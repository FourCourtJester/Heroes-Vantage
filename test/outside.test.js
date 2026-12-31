import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outside } from '../src/ui/outside.js';

const dialog = { getBoundingClientRect: () => ({ left: 100, right: 300, top: 50, bottom: 250 }) };
const click = (clientX, clientY, target = dialog) => outside({ target, clientX, clientY }, dialog);

test('only a click around a dialog is outside it', () => {
  for (const at of [[99, 100], [300, 100], [200, 49], [200, 250]]) assert.ok(click(...at), `${at}`);
  for (const at of [[100, 100], [299, 249], [200, 50]]) assert.ok(!click(...at), `${at}: its own edge`);
  assert.ok(!click(0, 0, {}), 'a button in it, pressed with the keyboard');
});
