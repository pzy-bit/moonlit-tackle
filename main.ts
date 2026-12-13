// Moonlit Tackle — Lantern Lake hand-in program (Node 22, standard library only).
// The game itself is the static site under game/ (open game/index.html through
// any static server; it plays offline with no network requests). This program
// hands the entry in: it copies game/ and the real screenshots in
// screenshots/ to /output and writes /output/dossier.json using the kit's
// vendored buildDossier, exactly as the grader rebuilds it. For a local run,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// To play: node serve.ts, then open the printed address.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps from the competition rules: a small static game, 3-4 screenshots of at
// most 256 KiB each, and a dossier the judge can read whole.
const caps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });

// Copy only real screenshot images: a stray dotfile (such as .gitkeep) in the
// output would fail the grader's run, so filter by extension.
const shotsOut = join(out, 'screenshots');
mkdirSync(shotsOut, { recursive: true });
const shotsIn = join(here, 'screenshots');
if (existsSync(shotsIn)) {
  for (const name of readdirSync(shotsIn)) {
    if (/\.(png|jpe?g)$/i.test(name)) cpSync(join(shotsIn, name), join(shotsOut, name));
  }
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('Moonlit Tackle handed in: game/, screenshots/ and dossier.json written to', out);
} catch (err) {
  console.error('dossier refused:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
}
