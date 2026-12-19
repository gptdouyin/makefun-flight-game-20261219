// Aurora Runway — Dawn Patrol (make.fun entry, Node 22, standard library only).
//
// Hand-in program for the "Make the best flight game" bounty. It copies this
// repository's game/ and screenshots/ into the output directory and writes
// dossier.json — the summary the judge reads — with the vendored make.fun
// dossier library. The game itself is plain static files under game/: a dawn
// flight over a valley of patchwork fields, a lake and snow-capped peaks,
// eight glowing rings to thread, and a landing back on the home strip.
//
// Run it locally (outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game locally with any static server, e.g.:
//   python3 -m http.server --directory game 8765   then open http://localhost:8765

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps for this competition: the dossier's text budget, at most 4
// screenshots of at most 256 KiB each, and game/ within the platform's file
// and byte limits (game/ shares the output cap with screenshots/ and
// dossier.json, so it stays well inside).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): number {
  mkdirSync(to, { recursive: true });
  let files = 0;
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) files += copyTree(src, dst);
    else if (entry.isFile()) {
      cpSync(src, dst);
      files += 1;
    }
  }
  return files;
}

mkdirSync(outDir, { recursive: true });
const gameFiles = copyTree(join(here, 'game'), join(outDir, 'game'));
let shotFiles = 0;
if (existsSync(join(here, 'screenshots'))) {
  shotFiles = copyTree(join(here, 'screenshots'), join(outDir, 'screenshots'));
} else {
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const bytes = statSync(join(outDir, 'dossier.json')).size;
  console.log(
    `Aurora Runway: copied ${gameFiles} game files and ${shotFiles} screenshots, ` +
    `wrote dossier.json (${bytes} bytes). Clear skies, pilot.`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Aurora Runway: dossier refused — ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
