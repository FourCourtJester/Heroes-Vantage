// Decodes a replay off the main thread. Nothing read here is sent anywhere but the page.
import { ReplayError, openReplay } from './decode/replay.js';
import { buildModel } from './model/build.js';
import { inferTerrain } from './model/terrain.js';
import { paintTerrain } from './view/paint.js';

const STAGES = 5;
const protocols = new URL('../protocols/', import.meta.url);

async function loadJson(name) {
  const response = await fetch(new URL(name, protocols));
  if (!response.ok) throw new ReplayError(`${name}: ${response.status}`, 'error.load');
  return response.json();
}

self.onmessage = async ({ data: buffer }) => {
  try {
    postMessage({ stages: STAGES, stage: 1 });
    const replay = await openReplay(buffer, loadJson);
    postMessage({ stages: STAGES, stage: 2 });
    const model = buildModel(replay, (step) => {
      postMessage({ stages: STAGES, stage: step === 'orders' ? 3 : 4 });
    });
    postMessage({ stages: STAGES, stage: 5 });
    const terrain = inferTerrain(model);
    const ground = paintTerrain(terrain, model);
    postMessage({ model, bounds: terrain.bounds, ground }, [ground.pixels.buffer]);
  } catch (error) {
    console.error(error);
    postMessage({ error: error instanceof ReplayError ? error.key : 'error.read' });
  }
};
