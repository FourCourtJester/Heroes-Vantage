// Double clicks and double taps, told by time and place. The browser's own count can't serve:
// it starts over on some touch screens, and between the two clicks the map glides away.
const TWICE_MS = 400;
const NEAR = 24; // pixels; a finger seldom lands on the same spot

/** @returns a function that says of each click whether it completes a double one */
export function twice() {
  let last = null;
  return ({ timeStamp, clientX, clientY }) => {
    const second =
      !!last && timeStamp - last.timeStamp < TWICE_MS && Math.hypot(clientX - last.clientX, clientY - last.clientY) < NEAR;
    last = second ? null : { timeStamp, clientX, clientY };
    return second;
  };
}
