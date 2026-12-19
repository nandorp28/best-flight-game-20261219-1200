// EMBERBASIN hand-in program: copies game/ and screenshots/ to the output
// directory and writes dossier.json with the kit's buildDossier.
import { copyFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

function copyTreeSorted(sourceDir: string, targetDir: string): number {
  mkdirSync(targetDir, { recursive: true });
  let copied = 0;
  const entries = readdirSync(sourceDir).sort();
  for (const entry of entries) {
    const sourcePath = join(sourceDir, entry);
    const targetPath = join(targetDir, entry);
    if (statSync(sourcePath).isDirectory()) {
      copied += copyTreeSorted(sourcePath, targetPath);
    } else {
      copyFileSync(sourcePath, targetPath);
      copied += 1;
    }
  }
  return copied;
}

mkdirSync(outputDir, { recursive: true });
const gameFiles = copyTreeSorted(join(repoDir, "game"), join(outputDir, "game"));
const shotFiles = copyTreeSorted(join(repoDir, "screenshots"), join(outputDir, "screenshots"));

// Caps from the bounty rules: 160 KiB of source text in the dossier and at
// most four screenshots of 256 KiB each.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
};
const dossier = buildDossier(outputDir, DOSSIER_CAPS);
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log(`EMBERBASIN: copied ${gameFiles} game files, ${shotFiles} screenshots, dossier ${dossier.length} bytes`);
