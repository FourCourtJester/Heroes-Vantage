// Decodes a replay off the main thread. Nothing read here is sent anywhere but the page.
import { ReplayError, openReplay, text } from './decode/replay.js';
import { buildModel } from './model/build.js';
import { groundToPaint } from './model/terrain.js';
import { groundFor, openPack } from './pack.js';
import { paintTerrain } from './view/paint.js';

const STAGES = 4; // up to the match being ready

async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw new ReplayError(`${url}: ${response.status}`, 'error.load');
  return response.json();
}

// The build looks for these addresses, to know which files the page needs.
const loadProtocol = (file) => read(new URL(`../protocols/${file.replace(/\.json$/, '')}.json`, import.meta.url));
const loadAbilities = () => read(new URL('../abilities.json', import.meta.url)).catch(() => null); // a match plays without the names

let match = null; // {model, terrain} of the replay that was opened

async function open(buffer) {
  postMessage({ stages: STAGES, stage: 1 });
  const naming = loadAbilities();
  const replay = await openReplay(buffer, loadProtocol);
  const map = { title: text(replay.details.m_title).trim(), file: replay.mapFile };
  postMessage({ stages: STAGES, stage: 2, map });
  const walls = await groundFor(await openPack(), map);
  const report = (step) => postMessage({ stages: STAGES, stage: step === 'orders' ? 3 : 4 });
  const model = buildModel(replay, report, walls, await naming);
  match = { model, terrain: groundToPaint(model) };
  postMessage({ model, bounds: match.terrain.bounds });
}

/** Paints the ground of that replay, for a page without the game's picture of it. */
function paint() {
  const ground = paintTerrain(match.terrain, match.model);
  postMessage({ ground }, [ground.pixels.buffer]);
}

self.onmessage = async ({ data }) => {
  try {
    await (data === 'paint' ? paint() : open(data));
  } catch (error) {
    console.error(error);
    postMessage({ error: error instanceof ReplayError ? error.key : 'error.read' });
  }
};
