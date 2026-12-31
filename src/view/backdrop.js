// The battleground's own painting, dim behind the map.

const WIDE = 480; // it is out of focus back there, and drawing a small picture large does just that
const GLOW = 17; // how bright a painting is on average once dimmed, out of 255
const [FAINT, CLEAR] = [0.14, 0.5]; // what is left of a painting, from the snowy ones to those of the night

/** The painting as it lies behind the map, or null. `dark` is the colour it fades into. */
export function backdropOf(image, dark) {
  if (!image) return null;
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = Math.round((WIDE * image.height) / image.width);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1 - share(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/** How much of a picture to leave: the paintings differ a lot, and none may draw the eye off the map. */
export function share(dots) {
  let sum = 0;
  for (let i = 0; i < dots.length; i += 4) sum += 0.299 * dots[i] + 0.587 * dots[i + 1] + 0.114 * dots[i + 2];
  const mean = sum / (dots.length / 4);
  return Math.min(CLEAR, Math.max(FAINT, GLOW / (mean || 1)));
}
