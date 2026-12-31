import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SECTIONS, SIGNS, keyCap } from '../src/view/help.js';

// What the player asks of a browser before there is a match.
globalThis.document ??= {};
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
const { KEYS } = await import('../src/shortcuts.js');

const rows = SECTIONS.flatMap((section) => section.rows);

// A second way to a key that is listed, or one of the players between 1 and 9.
const UNSAID = ['k', '=', '?', 'F1', '2', '3', '4', '5', '6', '7', '8'];

test('the help lists every key there is, and none besides', () => {
  // Esc is there twice: it lets go of the hero picked out, and brings up the menu when there is none.
  const listed = rows.flatMap((row) => row.keys ?? []).filter((key) => key !== '…' && key !== 'Tab');
  assert.deepEqual([...listed, ...UNSAID].sort(), [...Object.keys(KEYS), 'Escape'].sort());
});

test('the help has words in every language', () => {
  const ids = ['help', 'help.signs', 'help.space', ...SIGNS.map((sign) => `help.${sign}`),
    ...SECTIONS.map(({ title }) => title), ...rows.flatMap(({ say, how }) => (how ? [...say, how] : say))];
  for (const locale of ['deDE', 'enUS', 'esES', 'esMX', 'frFR', 'itIT', 'koKR', 'plPL', 'ptBR', 'ruRU', 'zhCN', 'zhTW']) {
    const text = readFileSync(new URL(`../text/${locale}.json`, import.meta.url), 'utf8');
    for (const id of ids) assert.ok(text.includes(`"${id}": "`), `${locale} ${id}`);
  }
});

test('every battleground of the usual modes is explained in every language', () => {
  for (const locale of ['deDE', 'enUS', 'esES', 'esMX', 'frFR', 'itIT', 'koKR', 'plPL', 'ptBR', 'ruRU', 'zhCN', 'zhTW']) {
    const { goals } = JSON.parse(readFileSync(new URL(`../text/${locale}.json`, import.meta.url), 'utf8'));
    const whole = Object.values(goals).filter((lines) => lines.length === 3 && lines.every(([title, text]) => title && text));
    assert.equal(whole.length, 17, locale);
  }
});

test('keys are written as they are on the keyboard', () => {
  assert.deepEqual(['p', 'Ctrl+e', 'Alt+Enter', ' ', 'ArrowLeft', '-', 'Home'].map((key) => keyCap(key, 'Space')),
    ['P', 'Ctrl+E', 'Alt+Enter', 'Space', '←', '−', 'Home']);
});
