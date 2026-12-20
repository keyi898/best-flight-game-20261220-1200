// FROSTLINE hand-in program.
//
// Copies the static game and its screenshots from this repository to the
// output directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere),
// then writes dossier.json exactly as the kit library builds it, under the
// caps this competition publishes: 160 KiB of source text and at most four
// screenshots of 256 KiB each. Deterministic: no clock, no randomness, and
// the copy preserves file bytes, so two runs write identical output.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(outputDir, { recursive: true });
for (const part of ["game", "screenshots"]) {
  cpSync(join(repoDir, part), join(outputDir, part), { recursive: true });
}

const dossierBytes = buildDossier(repoDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(join(outputDir, "dossier.json"), dossierBytes);

console.log(
  "FROSTLINE hand-in complete: game/, screenshots/ and dossier.json (" +
    dossierBytes.length +
    " bytes) in " +
    outputDir,
);
