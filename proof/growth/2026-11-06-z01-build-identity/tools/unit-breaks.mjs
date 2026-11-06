// Z-01: break the new code one layer at a time and require exactly the matching unit tests to go red; restore each file byte for byte.
//
//   node unit-breaks.mjs        (from anywhere; writes unit-breaks.log next to this script's package)
//
// Each break edits one source file in place, runs scripts/build-identity-changes.test.mjs, records which tests failed, and puts the file back.
// The file is compared with its git blob afterwards (git hash-object), so a break that was not restored is reported and fails the run.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const logPath = join(import.meta.dirname, "..", "unit-breaks.log");
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const blob = (file) => git("hash-object", file);
// the test runner marks a failed test with a cross and its totals with an info sign; written as character codes so this file stays ASCII
const CROSS = String.fromCharCode(0x2716), INFO = String.fromCharCode(0x2139);
const SUITE = "scripts/build-identity-changes.test.mjs";
const T = {
  clean: "Z-01 a clean tree's record names no changes and has no changes file",
  paths: "Z-01 a dirty tree's record names every changed path with its git status",
  bytes: "Z-01 the changes bytes hash to the recorded diff SHA-256 and hold the diff and each untracked file",
  file: "Z-01 writing a record puts the changes file beside it, and the file is checked against the record",
  stale: "Z-01 writing a record of a clean tree leaves no changes file behind from an earlier dirty one",
  one: "Z-01 sourceChanges and sourceIdentity read one tree: same commit, count and hash; outside git there is nothing",
};
const breaks = [
  { name: "the record forgets to remove an earlier build's changes file", file: "scripts/build-identity.mjs",
    from: "  rmSync(changesTo, { force: true });\n", to: "", expect: [T.stale] },
  { name: "the check says the kept changes always match", file: "scripts/build-identity.mjs",
    from: 'return sha256 === source.diffSha256 ? { status: "matches", sha256 } : { status: "mismatch", sha256 };', to: 'return { status: "matches", sha256 };', expect: [T.file] },
  { name: "the changes file is not written", file: "scripts/build-identity.mjs",
    from: "  if (changesBytes) writeFileSync(changesTo, changesBytes);\n", to: "", expect: [T.file] },
  { name: "the record leaves the changed paths out", file: "scripts/build-identity.mjs",
    from: "changes: found.entries,", to: "changes: [],", expect: [T.paths] },
  { name: "a rename does not name where the file came from", file: "scripts/source-identity.mjs",
    from: "entry.from = parts[++i];", to: "++i;", expect: [T.paths] },
  { name: "an untracked file's bytes are left out of the kept changes (its name still counted)", file: "scripts/source-identity.mjs",
    from: "chunks.push(Buffer.from(`\\nuntracked ${entry.path}\\n`), body);", to: "chunks.push(Buffer.from(`\\nuntracked ${entry.path}\\n`));", expect: [T.bytes] },
  { name: "the tracked diff is dropped from the kept changes and the hash", file: "scripts/source-identity.mjs",
    from: 'const chunks = [git(["diff", "HEAD", "--binary"], true)];', to: 'const chunks = [Buffer.alloc(0)];', expect: [T.bytes] },
];

const log = [`Z-01 unit breaks at ${git("rev-parse", "HEAD")} (suite ${SUITE})`];
let failed = false;
const run = () => {
  const out = spawnSync(process.execPath, ["--test", SUITE], { cwd: repoRoot, encoding: "utf8", env: { ...process.env, NODE_OPTIONS: "" } }).stdout;
  const failedTests = new RegExp("^" + CROSS + " (Z-01 .*?) \\(\\d", "gm"), totals = new RegExp(INFO + " pass (\\d+)\\n" + INFO + " fail (\\d+)");
  return { red: [...out.matchAll(failedTests)].map((m) => m[1]).filter((v, k, all) => all.indexOf(v) === k), summary: (out.match(totals) ?? []).slice(1).join(" pass / ") + " fail" };
};
const base = run();
log.push(`baseline (nothing broken): red = [${base.red.join(" | ")}]  ${base.summary}`);
if (base.red.length) failed = true;
for (const b of breaks) {
  const path = join(repoRoot, b.file), before = blob(b.file), original = readFileSync(path);
  const text = original.toString("utf8");
  if (!text.includes(b.from)) { log.push(`FAIL ${b.name}: the line to break was not found in ${b.file}`); failed = true; continue; }
  writeFileSync(path, text.replace(b.from, b.to));
  let result;
  try { result = run(); } finally { writeFileSync(path, original); }
  const restored = blob(b.file) === before && git("diff", "--stat", "--", b.file) === "";
  const exact = result.red.length === b.expect.length && b.expect.every((t) => result.red.includes(t));
  if (!restored || !exact) failed = true;
  log.push(`${exact && restored ? "PASS" : "FAIL"} ${b.name} (${b.file}): red = [${result.red.map((t) => t.replace(/^Z-01 /, "")).join(" | ")}]; expected exactly [${b.expect.map((t) => t.replace(/^Z-01 /, "")).join(" | ")}]; restored byte for byte: ${restored}`);
}
log.push(failed ? "RESULT FAIL" : "RESULT PASS: every break turned exactly its tests red, and every file was restored");
writeFileSync(logPath, log.join("\n") + "\n");
console.log(log.join("\n"));
process.exitCode = failed ? 1 : 0;
