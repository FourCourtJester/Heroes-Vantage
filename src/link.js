// Replays by link. The page fetches the file itself, so it only works where the site that has it
// lets other pages read its files: nothing here can pass it on.

const RAW = [
  // The page about a file on GitHub, and the file itself.
  [/^https:\/\/github\.com\/([^/]+\/[^/]+)\/(?:blob|raw)\/(.+)$/, 'https://raw.githubusercontent.com/$1/$2'],
  [/^https:\/\/(?:www\.)?dropbox\.com\/(.+)$/, 'https://dl.dropboxusercontent.com/$1'],
];

/** The address of the file a pasted text leads to, or null if it is no link. */
export function linkIn(text) {
  const words = text.trim();
  if (!/^https?:\/\/\S+$/i.test(words) || !URL.canParse(words)) return null;
  const url = new URL(words);
  url.protocol = 'https:'; // a secure page may read nothing else
  url.hash = '';
  return RAW.reduce((address, [page, file]) => address.replace(page, file), url.href);
}

/** The bytes at an address. What goes wrong has the `key` of the words for it. */
export async function readLink(address) {
  let response;
  try {
    response = await fetch(address, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch (cause) {
    throw Object.assign(new Error(`${address} could not be read`, { cause }), { key: 'error.link' });
  }
  if (!response.ok) throw Object.assign(new Error(`${address}: ${response.status}`), { key: 'error.gone' });
  return response.arrayBuffer();
}
