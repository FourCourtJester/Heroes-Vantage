// What the viewer remembers between visits. Storage can be blocked, and a choice then
// lasts until the page closes.
const PREFIX = 'heroes-vantage-';

export function recall(name) {
  try {
    return localStorage.getItem(PREFIX + name);
  } catch {
    return null;
  }
}

export function remember(name, value) {
  try {
    localStorage.setItem(PREFIX + name, value);
  } catch {
    // As above.
  }
}
