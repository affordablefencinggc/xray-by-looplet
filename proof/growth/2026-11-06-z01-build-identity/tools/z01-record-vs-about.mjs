// Z-01: the build record, the changes kept beside it and what the running app shows about itself say the same thing about the same build.
//
//   node z01-record-vs-about.mjs --phase=dirty|clean --record=<build-identity.json> --about=<About evidence .json> --expected=<measure-tree .json> --out=<result .json>
//                                [--tamper=changes-file|record-hash]
//
// phase dirty (run while the tree is still the dirty one the build was made from):
//   About (read from the page by the browser harness at each size) == the record == the kept changes == the independent measurement of the tree.
// phase clean (run after the two synthetic changes were put back, so the tree is clean again):
//   the record and its kept changes still say what was uncommitted; the kept diff still applies to a clean checkout of the recorded commit
//   (git apply --check, nothing written); the untracked file's bytes are in the kept changes.
// --tamper edits a COPY of the stored evidence (one byte of the kept changes, or the recorded hash) and requires the matching checks to fail.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { measureTree } from "./measure-tree.mjs";

const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) ?? "").slice(name.length + 3);
const phase = arg("phase"), tamper = arg("tamper");
const repoRoot = resolve(arg("repo") || join(import.meta.dirname, "..", "..", "..", ".."));
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();

let recordPath = resolve(arg("record"));
const about = JSON.parse(readFileSync(resolve(arg("about")), "utf8"));
const expected = JSON.parse(readFileSync(resolve(arg("expected")), "utf8"));
const scratch = mkdtempSync(join(tmpdir(), "z01-checker-"));
let record = JSON.parse(readFileSync(recordPath, "utf8"));
let keptPath = join(dirname(recordPath), record.source?.changesFile ?? "build-identity.changes");
if (tamper) {
  // a copy of the evidence, never the evidence itself
  const copyJson = join(scratch, "build-identity.json"), copyKept = join(scratch, "build-identity.changes");
  const kept = readFileSync(keptPath);
  if (tamper === "changes-file") { const bad = Buffer.from(kept); bad[bad.length - 5] ^= 1; writeFileSync(copyKept, bad); writeFileSync(copyJson, readFileSync(recordPath)); }
  else if (tamper === "record-hash") { const doc = JSON.parse(readFileSync(recordPath, "utf8")); doc.source.diffSha256 = (doc.source.diffSha256[0] === "0" ? "1" : "0") + doc.source.diffSha256.slice(1); writeFileSync(copyJson, JSON.stringify(doc, null, 2)); writeFileSync(copyKept, kept); }
  else throw new Error("unknown tamper " + tamper);
  recordPath = copyJson; keptPath = copyKept; record = JSON.parse(readFileSync(recordPath, "utf8"));
}
const kept = existsSync(keptPath) ? readFileSync(keptPath) : null;
const checks = [];
const check = (id, name, fn) => {
  try { const r = fn(); checks.push({ id, name, ok: r === true || (r && r.ok === true), ...(r && typeof r === "object" ? r : {}) }); }
  catch (error) { checks.push({ id, name, ok: false, error: String(error?.message ?? error).split("\n")[0].slice(0, 300) }); }
};
const cleanText = (t) => String(t ?? "");
const runs = about.runs ?? [];

if (phase === "dirty") {
  for (const run of runs) {
    const size = run.name;
    const shown = (cleanText(run.found?.full).match(/^Commit ([0-9a-f]{40}); (\d+) changed files?; changes SHA-256 ([0-9a-f]{64})$/) ?? []);
    check(`R1-${size}`, `${size}: the changes SHA-256 About shows is the record's`, () => ({ ok: shown[3] === record.source.diffSha256, about: shown[3], record: record.source.diffSha256 }));
    check(`R2-${size}`, `${size}: the changed-file count About shows is the record's, and the number of changes it names`, () => ({ ok: Number(shown[2]) === record.source.changedFiles && record.source.changedFiles === record.source.changes.length, about: Number(shown[2]), record: record.source.changedFiles, named: record.source.changes.length }));
    check(`R3-${size}`, `${size}: the commit About shows is the record's`, () => ({ ok: shown[1] === record.source.commit, about: shown[1], record: record.source.commit }));
    check(`R4-${size}`, `${size}: the kept changes hash to the SHA-256 About shows`, () => ({ ok: kept !== null && sha256(kept) === shown[3], kept: kept && sha256(kept), about: shown[3] }));
  }
  check("R5", "the record names the same changed paths and statuses the independent measurement found", () => {
    const want = expected.entries.map((e) => `${e.code}|${e.path}`).sort(), got = record.source.changes.map((e) => `${e.status}|${e.path}`).sort();
    return { ok: JSON.stringify(want) === JSON.stringify(got), want, got };
  });
  check("R6", "the kept changes hold what the two files hold now: the appended line of the tracked file and the whole untracked file", () => {
    const tracked = readFileSync(join(repoRoot, expected.entries.find((e) => e.code === " M").path), "utf8").trimEnd().split("\n").at(-1);
    const untrackedEntry = expected.entries.find((e) => e.code === "??"), body = readFileSync(join(repoRoot, untrackedEntry.path));
    const text = kept.toString("utf8");
    return { ok: text.includes("\n+" + tracked + "\n") && text.includes(`\nuntracked ${untrackedEntry.path}\n${body.toString("utf8")}`) && record.source.changes.find((e) => e.status === "??").bytes === body.length, trackedLine: tracked };
  });
  check("R9", "the independent measurement of the tree now is the one the build started from (nothing changed since)", () => {
    const now = measureTree(repoRoot);
    return { ok: now.commit === expected.commit && now.changedFiles === expected.changedFiles && now.diffSha256 === expected.diffSha256 && now.diffSha256 === record.source.diffSha256 };
  });
  check("R10", "verify finds the kept changes matching (the CLI, on this record)", () => {
    const r = spawnSync(process.execPath, [join(repoRoot, "scripts/build-identity.mjs"), "verify", recordPath], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 28 });
    const out = JSON.parse(r.stdout);
    return { ok: r.status === 0 && out.changes === "matches", exit: r.status, changes: out.changes };
  });
} else if (phase === "clean") {
  check("R11", "the tree is clean again (independent measurement), so the record is the only place that still says what was uncommitted", () => {
    const now = measureTree(repoRoot);
    return { ok: now.changedFiles === 0 && now.commit === record.source.commit, changedFiles: now.changedFiles };
  });
  check("R12", "the record still names both uncommitted files", () => ({ ok: record.source.changes.length === 2 && record.source.changes.some((e) => e.status === " M") && record.source.changes.some((e) => e.status === "??"), changes: record.source.changes.map((e) => `${e.status}|${e.path}`) }));
  check("R13", "the kept changes still hash to the recorded diff SHA-256", () => ({ ok: kept !== null && sha256(kept) === record.source.diffSha256 }));
  check("R14", "the kept diff applies cleanly to a clean checkout of the recorded commit (git apply --check, nothing written)", () => {
    const patch = join(scratch, "kept-diff.patch");
    writeFileSync(patch, kept.subarray(0, record.source.trackedDiffBytes));
    const r = spawnSync("git", ["apply", "--check", "--binary", patch], { cwd: repoRoot, encoding: "utf8" });
    return { ok: git("rev-parse", "HEAD") === record.source.commit && r.status === 0, headIsRecordedCommit: git("rev-parse", "HEAD") === record.source.commit, exit: r.status, stderr: r.stderr.trim().slice(0, 200) };
  });
  check("R15", "the untracked file is in the kept changes byte for byte, at the length the record gives", () => {
    const entry = record.source.changes.find((e) => e.status === "??");
    const marker = Buffer.from(`\nuntracked ${entry.path}\n`), at = kept.indexOf(marker);
    if (at < 0) return { ok: false, why: "marker not found" };
    const body = kept.subarray(at + marker.length, at + marker.length + entry.bytes);
    return { ok: at === record.source.trackedDiffBytes && at + marker.length + entry.bytes === kept.length && /^Z-01 2026-11-06 synthetic untracked file/.test(body.toString("utf8")), bodySha256: sha256(body) };
  });
  check("R16", "verify (the CLI) still finds the kept changes matching", () => {
    const r = spawnSync(process.execPath, [join(repoRoot, "scripts/build-identity.mjs"), "verify", recordPath], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 28 });
    const out = JSON.parse(r.stdout);
    return { ok: out.changes === "matches", exit: r.status, changes: out.changes, artifacts: out.identical };
  });
} else throw new Error("--phase=dirty|clean");

const failed = checks.filter((c) => !c.ok).map((c) => c.id);
const expectedRed = phase === "clean"
  ? (tamper ? ["R13", "R16"] : [])
  : tamper === "changes-file" ? runs.flatMap((r) => [`R4-${r.name}`]).concat(["R6", "R10"]) : tamper === "record-hash" ? runs.flatMap((r) => [`R1-${r.name}`]).concat(["R9", "R10"]) : [];
const result = { schema: "xray.z01.record-vs-about/v1", phase, tamper: tamper || null, record: { commit: record.source.commit, changedFiles: record.source.changedFiles, diffSha256: record.source.diffSha256, changes: record.source.changes, artifactsSha256: record.artifactsSha256, files: record.files },
  keptBytes: kept?.length ?? null, keptSha256: kept ? sha256(kept) : null, about: runs.map((r) => ({ size: r.name, thisCopy: r.found?.thisCopy, full: r.found?.full })), checks, failed, expectedRed,
  result: tamper ? (failed.length === expectedRed.length && expectedRed.every((id) => failed.includes(id)) ? "RED AS EXPECTED" : "UNEXPECTED") : (failed.length ? "FAIL" : "PASS") };
rmSync(scratch, { recursive: true, force: true });
mkdirSync(dirname(resolve(arg("out"))), { recursive: true });
writeFileSync(resolve(arg("out")), JSON.stringify(result, null, 2) + "\n");
for (const c of checks) console.log(`${c.ok ? "ok  " : "RED "} ${c.id.padEnd(14)} ${c.name}${c.error ? " -- " + c.error : ""}`);
console.log(`${result.result}: failed [${failed.join(", ")}]${tamper ? `; expected [${expectedRed.join(", ")}]` : ""}`);
process.exitCode = tamper ? (result.result === "RED AS EXPECTED" ? 0 : 1) : (failed.length ? 1 : 0);
