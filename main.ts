// BotArena entry point: stage the static game + screenshots into the output
// directory, then emit the make.fun dossier describing exactly what was staged.
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// Depth-first copy of a directory tree; plain files and subdirectories only.
function stageTree(from: string, to: string): number {
  mkdirSync(to, { recursive: true });
  let staged = 0;
  const pending: Array<[string, string]> = [[from, to]];
  while (pending.length > 0) {
    const [srcDir, dstDir] = pending.pop()!;
    for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
      const src = join(srcDir, entry.name);
      const dst = join(dstDir, entry.name);
      if (entry.isDirectory()) {
        mkdirSync(dst, { recursive: true });
        pending.push([src, dst]);
      } else if (entry.isFile()) {
        copyFileSync(src, dst);
        staged++;
      } else {
        throw new Error(`refusing to stage non-file entry: ${src}`);
      }
    }
  }
  return staged;
}

mkdirSync(outDir, { recursive: true });
const gameFiles = stageTree(join(repoRoot, 'game'), join(outDir, 'game'));
const shotFiles = stageTree(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log(`BotArena staged: ${gameFiles} game files, ${shotFiles} screenshots, dossier.json ${dossier.length} bytes -> ${outDir}`);
