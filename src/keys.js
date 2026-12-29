// Keyboard events by name, the same on every keyboard layout.

const ROW = { Minus: '-', Equal: '=' };

/**
 * The name a key press goes by: a digit, a lower-case letter, or the browser's own name for
 * the key, after Ctrl+, Alt+ or Meta+ if one is down. Players sit on the digits, so the digit
 * row counts as digits even where they need Shift, and the letters of a keyboard that types
 * Cyrillic or Hangul are found by their place.
 */
export function keyName({ key, code = '', shiftKey, ctrlKey, altKey, metaKey }) {
  const down = `${ctrlKey ? 'Ctrl+' : ''}${altKey ? 'Alt+' : ''}${metaKey ? 'Meta+' : ''}`;
  if (/^\d$/.test(key)) return down + key;
  if (/^Digit\d$/.test(code) && !shiftKey) return down + code.at(-1);
  if (key.length > 1 && key !== 'Process') return down + key;
  if (/^Key[A-Z]$/.test(code) && !/^[a-z]$/i.test(key)) return down + code.at(-1).toLowerCase();
  if (code in ROW && !/^[-+=?]$/.test(key)) return down + ROW[code];
  return down + key.toLowerCase();
}
