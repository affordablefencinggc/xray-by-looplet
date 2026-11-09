// Q-11: applies ONE temporary source break (exact string replacement, the old text must occur exactly once) or restores the file byte for byte from a backup taken before the break.
// The breaks are never committed. Each break's prediction is in predictions-q11.md and predictions-q11-amendments.md, written before any red run.
//   node apply-break.mjs apply <name> <backup dir>      writes the break, prints the git blob hash of the file before and after
//   node apply-break.mjs restore <name> <backup dir>    copies the backup back and prints the blob hash (must equal the one printed by apply "before")
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dirname, "..", "..", "..", "..");
const BREAKS = {
  "A1-hash-of-other-bytes": { file: "src/studio/exportLog.ts", from: "new TextEncoder().encode(data)", to: 'new TextEncoder().encode(data + " ")' },
  "A2-size-off-by-one": { file: "src/studio/exportLog.ts", from: "bytes: bytes.length }", to: "bytes: bytes.length + 1 }" },
  "A3-out-of-date-never-reported": { file: "src/studio/exportLog.ts", from: "if (now > entry.revision)", to: "if (false)" },
  "A4-build-commit-shown-wrong": { file: "src/studio/sourceIdentityLabel.ts", from: "full: `Commit ${commit}`", to: 'full: `Commit ${commit.replace(/.$/, "0")}`' },
  "B1-one-source-byte": { file: "src/studio/sourceIdentityLabel.ts", from: "was not recorded (it was not built through", to: "was not recorded (it was not built throughh" },
};
const [mode, name, backupDir] = process.argv.slice(2);
const b = BREAKS[name];
if (!b || !backupDir || !["apply", "restore"].includes(mode)) { console.error(`usage: node apply-break.mjs apply|restore <${Object.keys(BREAKS).join("|")}> <backup dir>`); process.exit(2); }
const path = join(root, b.file), backup = join(backupDir, `${name}.orig`);
const blob = () => execFileSync("git", ["hash-object", path], { cwd: root, encoding: "utf8" }).trim();
if (mode === "apply") {
  mkdirSync(backupDir, { recursive: true });
  if (existsSync(backup)) { console.error(`backup ${backup} already exists: a break may still be applied`); process.exit(3); }
  const before = blob(); copyFileSync(path, backup);
  const text = readFileSync(path, "utf8"); const n = text.split(b.from).length - 1;
  if (n !== 1) { console.error(`the old text occurs ${n} times in ${b.file}, expected exactly 1`); process.exit(4); }
  writeFileSync(path, text.replace(b.from, () => b.to));
  console.log(JSON.stringify({ name, file: b.file, from: b.from, to: b.to, blobBefore: before, blobAfter: blob() }));
} else {
  if (!existsSync(backup)) { console.error(`no backup ${backup}`); process.exit(3); }
  copyFileSync(backup, path);
  console.log(JSON.stringify({ name, file: b.file, restoredBlob: blob() }));
}
