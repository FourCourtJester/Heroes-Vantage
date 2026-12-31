// When the match is over, and for how long the victory has stood there. The time can jump either
// way, so it is told apart from the clock alone.
export const VICTORY_MS = 5500; // the victory has the screen to itself

/** `tick` tells 'end' once the victory has been up long enough, 'back' when the match goes on after that. */
export function ending(wait = VICTORY_MS) {
  let left = wait;
  return {
    reset() {
      left = wait;
    },
    tick(over, elapsed) {
      const ended = left <= 0;
      if (!over) {
        left = wait;
        return ended ? 'back' : null;
      }
      if (ended) return null;
      left -= elapsed;
      return left <= 0 ? 'end' : null;
    },
  };
}
