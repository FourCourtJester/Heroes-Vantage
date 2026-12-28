// Decodes a replay off the main thread. Nothing read here is sent anywhere but the page.
import { ReplayError, openReplay } from './decode/replay.js';
import { buildModel } from './model/build.js';
import { inferTerrain } from './model/terrain.js';
import { paintTerrain } from './view/paint.js';

const protocols = new URL('../protocols/', import.meta.url);

async function loadJson(name) {
  const response = await fetch(new URL(name, protocols));
  if (!response.ok) throw new ReplayError('A file this page needs did not load. Check your connection and try again.');
  return response.json();
}

self.onmessage = async ({ data: buffer }) => {
  try {
    postMessage({ stage: 'Opening the replay' });
    const replay = await openReplay(buffer, loadJson);
    postMessage({ stage: 'Reading the match' });
    const model = buildModel(replay, (step) => {
      postMessage({ stage: step === 'orders' ? 'Reading player orders' : 'Tracing hero paths' });
    });
    postMessage({ stage: 'Charting the battleground' });
    const terrain = inferTerrain(model);
    const ground = paintTerrain(terrain, model);
    postMessage({ model, bounds: terrain.bounds, ground }, [ground.pixels.buffer]);
  } catch (error) {
    if (!(error instanceof ReplayError)) console.error(error);
    postMessage({
      error: error instanceof ReplayError
        ? error.message
        : 'This replay could not be read. The file may be damaged, or come from a game version this viewer does not know.',
    });
  }
};
