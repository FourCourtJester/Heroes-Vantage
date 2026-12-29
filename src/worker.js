// Decodes a replay off the main thread. Nothing read here is sent anywhere but the page.
import { ReplayError, openReplay, text } from './decode/replay.js';
import { buildModel } from './model/build.js';
import { groundToPaint } from './model/terrain.js';
import { groundFor, openPack } from './pack.js';
import { paintTerrain } from './view/paint.js';

const STAGES = 5;

async function loadAbilities() {
  try {
    const response = await fetch(new URL('../abilities.json', import.meta.url));
    return response.ok ? await response.json() : null;
  } catch {
    return null; // the match plays as well without the names
  }
}

async function loadJson(file) {
  const name = file.replace(/\.json$/, '');
  const response = await fetch(new URL(`../protocols/${name}.json`, import.meta.url));
  if (!response.ok) throw new ReplayError(`${file}: ${response.status}`, 'error.load');
  return response.json();
}

self.onmessage = async ({ data: buffer }) => {
  try {
    postMessage({ stages: STAGES, stage: 1 });
    const naming = loadAbilities();
    const replay = await openReplay(buffer, loadJson);
    const map = { title: text(replay.details.m_title).trim(), file: replay.mapFile };
    postMessage({ stages: STAGES, stage: 2, map });
    const walls = await groundFor(await openPack(), map);
    const report = (step) => postMessage({ stages: STAGES, stage: step === 'orders' ? 3 : 4 });
    const model = buildModel(replay, report, walls, await naming);
    postMessage({ stages: STAGES, stage: 5 });
    const terrain = groundToPaint(model);
    const ground = paintTerrain(terrain, model);
    postMessage({ model, bounds: terrain.bounds, ground }, [ground.pixels.buffer]);
  } catch (error) {
    console.error(error);
    postMessage({ error: error instanceof ReplayError ? error.key : 'error.read' });
  }
};
