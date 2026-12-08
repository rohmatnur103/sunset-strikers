// main.ts -- hands the Sunset Strikers entry in. Copies game/ and
// screenshots/ from beside this file into the output directory (or
// /output, or MAKEFUN_OUTPUT_DIR when set) and writes /output/dossier.json
// with buildDossier from vendor/makefun-game.ts. Node 22, standard
// library only, no network, deterministic: two runs write the same bytes.
import { cpSync, mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The competition's caps, from RULES.txt: dossier text at most 160 KiB,
// at most 4 screenshots of 256 KiB each, game/ at most 993 files and
// 48 MiB, every path at most 1000 bytes.
const CAPS = {
  text_max_bytes: 163840,
  screenshot_max_bytes: 262144,
  screenshot_max_count: 4,
  game_max_files: 993,
  game_max_bytes: 50331648,
  path_max_bytes: 1000,
};

function countFiles(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += 1;
    if (entry.isDirectory()) total += countFiles(join(dir, entry.name));
  }
  return total;
}

function main(): void {
  const root = dirname(fileURLToPath(import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const gameDir = join(root, 'game');
  const shotsDir = join(root, 'screenshots');

  if (!existsSync(gameDir)) {
    console.error('main.ts: game/ not found beside main.ts');
    process.exit(1);
  }
  if (!existsSync(shotsDir)) {
    console.error('main.ts: screenshots/ not found beside main.ts');
    process.exit(1);
  }

  mkdirSync(outDir, { recursive: true });
  cpSync(gameDir, join(outDir, 'game'), { recursive: true });
  cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: ${err.message}`);
      process.exit(1);
    }
    throw err;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(
    `main.ts: copied ${countFiles(gameDir)} game files, wrote ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`,
  );
}

main();
