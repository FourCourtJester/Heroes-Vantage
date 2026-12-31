export const canFill = document.fullscreenEnabled;

export function toggleFull() {
  if (document.fullscreenElement) document.exitFullscreen();
  // Esc then brings up the menu, where the browser lets it. Held down, it still leaves full screen.
  else document.documentElement.requestFullscreen().then(() => navigator.keyboard?.lock?.(['Escape'])).catch(() => {});
}
