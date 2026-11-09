// The one journey-level break of the wall-solids fix (prediction: predictions-journey-break.md): modelCheck.ts never pushes the new finding.
// Exact string replacement (the old text must occur once), backup outside the repository, blob hash before and after.
//   node journey-break.mjs apply <backup dir>     |     node journey-break.mjs restore <backup dir>
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const FILE = "src/studio/architect/modelCheck.ts", FROM = "if (solids) issues.push(", TO = "if (false && solids) issues.push(";
const [mode, backupDir] = process.argv.slice(2);
if (!["apply", "restore"].includes(mode) || !backupDir) { console.error("usage: node journey-break.mjs apply|restore <backup dir>"); process.exit(2); }
const path = join(root, FILE), backup = join(backupDir, "modelCheck.ts.orig");
const blob = () => execFileSync("git", ["hash-object", path], { cwd: root, encoding: "utf8" }).trim();
if (mode === "apply") {
  mkdirSync(backupDir, { recursive: true });
  if (existsSync(backup)) { console.error("a backup already exists: a break may still be applied"); process.exit(3); }
  const before = blob(); copyFileSync(path, backup);
  const text = readFileSync(path, "utf8"), n = text.split(FROM).length - 1;
  if (n !== 1) { console.error(`the old text occurs ${n} times`); process.exit(4); }
  writeFileSync(path, text.replace(FROM, () => TO));
  console.log(JSON.stringify({ file: FILE, from: FROM, to: TO, blobBefore: before, blobWithBreak: blob() }));
} else {
  if (!existsSync(backup)) { console.error("no backup"); process.exit(3); }
  copyFileSync(backup, path);
  console.log(JSON.stringify({ file: FILE, restoredBlob: blob() }));
}
