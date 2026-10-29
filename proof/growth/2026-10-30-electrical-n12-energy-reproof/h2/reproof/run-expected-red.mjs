import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const currentPin = "19ee645067289a553ddfc9fd1d1abbae9447a329";
const baseline = "6ae725d7df36eda02d2f30e1fa6071bdd59c6234";
const outputDir = resolve(root, "proof/growth/2026-10-30-electrical-n12-energy-reproof/h2/reproof");
const sourcePaths = ["src/studio/industries/electrical/energySystemCheck.ts", "src/studio/industries/electrical/electricalIssueText.ts"];
const testRuns = [
  { name: "N-12 calculation tests", args: ["--experimental-strip-types", "--test", "src/studio/industries/electrical/energySystemCheck.test.ts"] },
  { name: "N-12 solar issue wording test", args: ["--experimental-strip-types", "--test", "--test-name-pattern", "solar, battery and charging issues read as plain sentences too", "src/studio/industries/electrical/electricalIssueText.test.ts"] },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => execFileSync("git", args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });
assert.equal(git(["rev-parse", "HEAD"]).toString("utf8").trim(), currentPin, "expected-red must start at pinned integration");
execFileSync("git", ["merge-base", "--is-ancestor", baseline, currentPin], { cwd: root, stdio: "ignore" });

const originals = new Map(sourcePaths.map((path) => [path, readFileSync(resolve(root, path))]));
const before = sourcePaths.map((path) => {
  const bytes = originals.get(path);
  assert.deepEqual(bytes, git(["show", `${currentPin}:${path}`]), `${path} must match integration before red`);
  return { path, workingSha256: sha256(bytes) };
});
let results = [];
try {
  for (const path of sourcePaths) writeFileSync(resolve(root, path), git(["show", `${baseline}:${path}`]));
  results = testRuns.map((run) => {
    const result = spawnSync(process.execPath, run.args, { cwd: root, encoding: "utf8", windowsHide: true, shell: false });
    assert.equal(result.error, undefined, result.error?.message);
    return { name: run.name, args: run.args, status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
  });
} finally {
  for (const [path, bytes] of originals) writeFileSync(resolve(root, path), bytes);
}
const after = sourcePaths.map((path) => ({ path, workingSha256: sha256(readFileSync(resolve(root, path))) }));
assert.deepEqual(after, before, "temporary source baseline was not restored byte-for-byte");
const transcripts = results.map((run) => `RUN: ${run.name}\nCommand: node ${run.args.join(" ")}\nEXIT ${run.status}\n${run.stdout}${run.stderr}`).join("\n\n");
const failCounts = [...transcripts.matchAll(/(?:^#|^\u2139)\s+fail (\d+)$/gm)].map((match) => Number(match[1]));
assert.equal(failCounts.length, testRuns.length, `Missing TAP fail summary: ${transcripts}`);
assert.ok(failCounts.every((count) => count > 0), `Each targeted N-12 run should fail on the pre-fix source: ${transcripts}`);
assert.ok(!/\u2716 (?:the protection|a reused controls|controls I\/O|telecom|security|earthing|test record)/i.test(transcripts), `Unrelated electrical tests entered the expected-red run: ${transcripts}`);
const raw = [`Current integration pin: ${currentPin}`, `Temporary source baseline: ${baseline}`, "", transcripts, "SOURCE FILES RESTORED BYTE-FOR-BYTE"].join("\n");
const ascii = raw.replace(/[\u0080-\u{10ffff}]/gu, (character) => `\\u${character.codePointAt(0).toString(16).padStart(4, "0")}`);
writeFileSync(resolve(outputDir, "expected-red.log"), ascii, { encoding: "ascii", flag: "wx" });
writeFileSync(resolve(outputDir, "expected-red.json"), JSON.stringify({
  schema: "xray.n12-integration-expected-red/v2",
  currentIntegrationPin: currentPin,
  temporarySourceBaseline: git(["rev-parse", `${baseline}^{commit}`]).toString("utf8").trim(),
  sourcePaths,
  testRuns: results.map(({ name, args, status }) => ({ name, command: ["node", ...args].join(" "), exitCode: status })),
  failCounts,
  expectedRed: true,
  sourceFilesRestoredByteForByte: true,
  before,
  after,
  log: "proof/growth/2026-10-30-electrical-n12-energy-reproof/h2/reproof/expected-red.log",
}, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
console.log(`EXPECTED RED - ${failCounts.reduce((total, count) => total + count, 0)} targeted N-12 assertions fail on the pre-fix source; both source files restored byte-for-byte.`);
