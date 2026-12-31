import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkIn, readLink } from '../src/link.js';

test('a link is told from other text', () => {
  assert.equal(linkIn(' https://cdn.example.com/a/b.StormReplay?ex=1&hm=2 \n'), 'https://cdn.example.com/a/b.StormReplay?ex=1&hm=2');
  assert.equal(linkIn('http://example.com/a#top'), 'https://example.com/a');
  for (const text of ['', 'gg', 'see https://example.com/a', 'file:///C:/a.StormReplay', 'https://']) assert.equal(linkIn(text), null, text);
});

test('a page about a file leads to the file', () => {
  assert.equal(linkIn('https://github.com/me/games/blob/main/a%20b.StormReplay'), 'https://raw.githubusercontent.com/me/games/main/a%20b.StormReplay');
  assert.equal(linkIn('https://www.dropbox.com/scl/fi/x/a.StormReplay?rlkey=k&dl=0'), 'https://dl.dropboxusercontent.com/scl/fi/x/a.StormReplay?rlkey=k&dl=0');
});

test('what goes wrong with a link has words of its own', async (t) => {
  const fetched = t.mock.method(globalThis, 'fetch', async () => new Response('gone', { status: 404 }));
  await assert.rejects(readLink('https://example.com/a'), { key: 'error.gone' });
  fetched.mock.mockImplementation(async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(readLink('https://example.com/a'), { key: 'error.link' });
  fetched.mock.mockImplementation(async () => new Response('MPQ'));
  assert.equal((await readLink('https://example.com/a')).byteLength, 3);
});
