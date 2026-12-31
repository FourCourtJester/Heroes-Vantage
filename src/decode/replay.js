// Opens a .StormReplay and yields its events. Runs in a worker or in Node; the
// caller supplies loadJson(name), which resolves a file from protocols/.
import { MPQArchive } from './vendor/mpq.js';
import { BitPackedDecoder, VersionedDecoder } from './vendor/decoder.js';

const HEADER_BUILD = 96477; // the header layout is the same in every build
/** Newest build watched all the way through. Raise it after checking a newer replay. */
const CHECKED_BUILD = 98858;

export class ReplayError extends Error {
  /** @param key what to tell the viewer, as a key into the text tables */
  constructor(message, key = 'error.replay') {
    super(message);
    this.key = key;
  }
}

/** Newest table that is not newer than the replay's build. */
export function tableFor(index, build) {
  let best = index.tables[0][1];
  for (const [from, table] of index.tables) {
    if (from > build) break;
    best = table;
  }
  return best;
}

/** The SHA-256 of the map file the match was played on, which is also that file's name. */
function mapFile({ m_cacheHandles: files }) {
  const last = files?.at(-1); // four letters, a region, then the hash
  return last?.length === 40 ? Array.from(last.slice(8), (byte) => byte.toString(16).padStart(2, '0')).join('') : null;
}

export async function openReplay(buffer, loadJson) {
  let archive;
  try {
    archive = new MPQArchive(buffer);
  } catch {
    throw new ReplayError('Not a complete replay archive.');
  }
  const index = await loadJson('index.json');
  const headerTable = await loadJson(`${tableFor(index, HEADER_BUILD)}.json`);
  const header = new VersionedDecoder(archive.userData, headerTable.typeinfos).instance(
    headerTable.replay_header_typeid
  );
  const build = header.m_version.m_baseBuild;
  const table = await loadJson(`${tableFor(index, build)}.json`);

  const member = (name) => {
    const bytes = archive.readFile(name);
    if (!bytes) throw new ReplayError(`The replay is incomplete: ${name} is missing.`);
    return bytes;
  };
  const details = new VersionedDecoder(member('replay.details'), table.typeinfos).instance(
    table.game_details_typeid
  );
  return {
    build,
    untestedBuild: build > Math.max(CHECKED_BUILD, index.newest) ? build : null,
    version: header.m_version,
    loops: header.m_elapsedGameLoops,
    details,
    mapFile: mapFile(details),
    trackerEvents: () =>
      events(
        new VersionedDecoder(member('replay.tracker.events'), table.typeinfos),
        table,
        table.tracker_eventid_typeid,
        table.tracker_event_types,
        false
      ),
    gameEvents: () =>
      events(
        new BitPackedDecoder(member('replay.game.events'), table.typeinfos),
        table,
        table.game_eventid_typeid,
        table.game_event_types,
        true
      ),
  };
}

function* events(decoder, table, eventIdType, eventTypes, hasUser) {
  let loop = 0;
  while (!decoder.done()) {
    const delta = decoder.instance(table.svaruint32_typeid);
    loop += Object.values(delta)[0] ?? 0;
    const user = hasUser ? decoder.instance(table.replay_userid_typeid) : null;
    const id = decoder.instance(eventIdType);
    const type = eventTypes[id];
    if (!type) throw new ReplayError(`Unknown event ${id} at game loop ${loop}.`, 'error.read');
    const event = decoder.instance(type[0]);
    decoder.byteAlign();
    event.name = type[1].slice(type[1].lastIndexOf('.') + 1);
    event.loop = loop;
    if (hasUser) event.userId = user?.m_userId ?? null;
    yield event;
  }
}

const utf8 = new TextDecoder();
export const text = (value) =>
  value instanceof Uint8Array ? utf8.decode(value) : String(value ?? '');
