// Takes the announcer, the voices of the battlegrounds, their music and the fall of a fort from an installed game.
//
//   node tools/extract_sounds.mjs [the game's folder] [--variants 2]
//
// They go into public/sounds/, small enough for the site. The pictures are left as they are.
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkFfmpeg, takeSounds } from './extract/sounds.mjs';
import { USUAL, asLocal, openSource } from './extract/source.mjs';

const SITE = fileURLToPath(new URL('../public/sounds', import.meta.url));

export function options(args) {
  const found = { game: null, variants: 2 };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--variants') {
      found.variants = Number(args[++i]);
      if (!(Number.isInteger(found.variants) && found.variants > 0)) throw new Error('--variants needs a number after it, such as 1');
    } else if (args[i].startsWith('--')) throw new Error(`There is no option ${args[i]}`);
    else found.game = args[i];
  }
  return found;
}

async function main() {
  const { game, variants } = options(process.argv.slice(2));
  await checkFfmpeg(); // before the long part
  const folder = game ? asLocal(game) : USUAL.map((path) => asLocal(path)).find((path) => existsSync(path));
  if (!folder) throw new Error('The game is not in the usual places. Say where it is:\n\n  node tools/extract_sounds.mjs "path to Heroes of the Storm"');
  const source = await openSource(folder);
  try {
    console.log(`Using ${source.about}: ${folder}`);
    const { music, voice, effects, bytes, missing } = await takeSounds({ source, out: SITE, variants, say: (text) => console.log(`${text}…`) });
    console.log(`\nDone: ${music} pieces of music, ${voice} spoken lines and ${effects} effects, ${Math.round(bytes / 1e6)} MB, in ${resolve(SITE)}`);
    if (missing.length) console.log(`These could not be had:\n  ${missing.join('\n  ')}`);
  } finally {
    source.close?.();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
