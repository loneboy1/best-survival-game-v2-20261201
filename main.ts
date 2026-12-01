// WHITEOUT — the entrypoint the grader runs (Node 22, standard library only).
// It hands the game in: copy this directory's game/ and screenshots/ to the
// output directory and write /output/dossier.json with the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync, lstatSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: more than 4 screenshots or one over 256 KiB, more than
// 993 files in game/ or 48 MiB of game files in all, or a path under game/ over
// 1000 bytes, is refused — so check the same limits here and say why.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(listProblems(out).join('\n'));
  process.exitCode = 1;
}

// Walk the output the way the scorer would and name every file that breaks a cap.
function listProblems(dir: string): string[] {
  const problems: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  try {
    for (const name of readdirSync(shotsDir)) {
      const p = join(shotsDir, name);
      if (lstatSync(p).isFile() && statSync(p).size > 262144) {
        problems.push(`  screenshots/${name} is ${statSync(p).size} bytes, over the 262144-byte cap`);
      }
    }
  } catch { problems.push('  screenshots/ cannot be read'); }
  let files = 0;
  let bytes = 0;
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) {
        files += 1;
        bytes += statSync(p).size;
        if (p.length > 1000) problems.push(`  path over 1000 bytes: ${p}`);
      } else {
        problems.push(`  game/${p} is not a plain file`);
      }
    }
  };
  try { walk(join(dir, 'game')); } catch { problems.push('  game/ cannot be read'); }
  if (files > 993) problems.push(`  game/ holds ${files} files, over the 993 cap`);
  if (bytes > 50331648) problems.push(`  game/ holds ${bytes} bytes, over the 48 MiB cap`);
  return problems;
}
