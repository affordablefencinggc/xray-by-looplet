// Break the journal fix on purpose, one line at a time, and list which tests go red. The file is restored byte for byte after every break (SHA-256 compared).
//   node tests/mutate-journal.mjs            from the repository root
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const file = join(root, "src/studio/persistence/recoveryJournal.ts");
const test = "src/studio/persistence/recoveryJournal.test.ts";
const sha = (b) => createHash("sha256").update(b).digest("hex");
const original = readFileSync(file);
const breaks = [
  { id: "undo-on-refused-write-off", find: "    if (unchanged) undoStaging(input.storage, wrote, earlier);", replace: "    if (false && unchanged) undoStaging(input.storage, wrote, earlier);" },
  { id: "undo-on-dropped-write-off", find: "    if (landed === previous) undoStaging(input.storage, wrote, earlier);", replace: "    if (false && landed === previous) undoStaging(input.storage, wrote, earlier);" },
  { id: "commit-rollback-off", find: "    try { recoverStoredJournal(storage); } catch { /* best effort */ }", replace: "    /* rollback removed */" },
  { id: "undo-ignores-other-writers-journal", find: "    if (storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY) === wrote.journal) {", replace: "    if (true) {" },
  { id: "undo-when-another-writer-interfered", find: "    if (landed === previous) undoStaging(input.storage, wrote, earlier);", replace: "    undoStaging(input.storage, wrote, earlier);" },
  { id: "undo-without-checking-the-record", find: "    if (unchanged) undoStaging(input.storage, wrote, earlier);", replace: "    undoStaging(input.storage, wrote, earlier);" },
  { id: "before-image-first", find: "    if (storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY) === wrote.journal) {\n      if (previous.journal === null) storage.removeItem(RECOVERY_JOURNAL_STORAGE_KEY);\n      else storage.setItem(RECOVERY_JOURNAL_STORAGE_KEY, previous.journal);\n    }\n", replace: "    if (storage.getItem(RECOVERY_BEFORE_STORAGE_KEY) === wrote.before) storage.removeItem(RECOVERY_BEFORE_STORAGE_KEY);\n    if (storage.getItem(RECOVERY_JOURNAL_STORAGE_KEY) === wrote.journal) {\n      if (previous.journal === null) storage.removeItem(RECOVERY_JOURNAL_STORAGE_KEY);\n      else storage.setItem(RECOVERY_JOURNAL_STORAGE_KEY, previous.journal);\n    }\n" },
];
const run = () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", test], { cwd: root, encoding: "utf8", windowsHide: true });
  const out = r.stdout + r.stderr;
  const failed = [...out.matchAll(/^\s*✖ (.+?) \(\d/gm)].map((m) => m[1]);
  const pick = (name) => Number((out.match(new RegExp(`ℹ ${name} (\\d+)`)) ?? [])[1] ?? NaN);
  return { tests: pick("tests"), pass: pick("pass"), fail: pick("fail"), failed: [...new Set(failed)] };
};
const results = [];
try {
  results.push({ id: "unbroken", ...run() });
  for (const b of breaks) {
    const text = original.toString("utf8");
    if (text.split(b.find).length - 1 !== 1) throw new Error(`${b.id}: anchor must occur exactly once`);
    writeFileSync(file, text.replace(b.find, () => b.replace));
    results.push({ id: b.id, replaced: b.find.trim().split("\n")[0], ...run() });
    writeFileSync(file, original);
    if (sha(readFileSync(file)) !== sha(original)) throw new Error(`${b.id}: not restored`);
  }
} finally { writeFileSync(file, original); }
const restored = sha(readFileSync(file)) === sha(original);
console.log(JSON.stringify({ file: "src/studio/persistence/recoveryJournal.ts", sha256: sha(original), restored, results }, null, 2));
process.exitCode = restored ? 0 : 1;
