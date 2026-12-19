// Hands Lantern Post to the grader: copies game/ and screenshots/ into the
// output directory and writes the dossier the judge reads. The output root
// itself is never removed or chmodded — in the sandbox it is a mount point.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync, chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const botDir = process.env.MAKEFUN_BOT_DIR || here;

function clearContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

function makeReadable(dir: string): void {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      chmodSync(path, 0o755);
      makeReadable(path);
    } else {
      chmodSync(path, 0o644);
    }
  }
}

for (const part of ["game", "screenshots"]) {
  if (!existsSync(join(botDir, part))) throw new Error("missing " + part + "/ beside main.ts");
}

clearContents(outDir);
cpSync(join(botDir, "game"), join(outDir, "game"), { recursive: true });
cpSync(join(botDir, "screenshots"), join(outDir, "screenshots"), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, "dossier.json"), dossier);
makeReadable(join(outDir, "game"));
makeReadable(join(outDir, "screenshots"));
chmodSync(join(outDir, "dossier.json"), 0o644);
console.log("Lantern Post handed in: dossier " + dossier.length + " bytes.");
