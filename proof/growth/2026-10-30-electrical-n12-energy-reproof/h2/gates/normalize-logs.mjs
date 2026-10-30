import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";

const root = process.cwd();
const archiveRoot = "C:/Users/danie/AppData/Local/Temp/codex-b-n12-diagnostics-2026-10-30/ascii-normalization-raw";
const gateRoot = "proof/growth/2026-10-30-electrical-n12-energy-reproof/h2/gates";
const entries = [
  { input: "proof/growth/2026-10-30-electrical-n12-energy-reproof/h0/expected-red-unfiltered-superseded.log", output: "proof/growth/2026-10-30-electrical-n12-energy-reproof/h0/expected-red-unfiltered-superseded.log", archive: "n12-expected-red-unfiltered-superseded.log" },
  { input: `${gateRoot}/source-tests.raw.log`, output: `${gateRoot}/source-tests.log`, archive: "n12-source-tests-raw.log", removeInput: true },
  { input: `${gateRoot}/planning-governance.raw.log`, output: `${gateRoot}/planning-governance.log`, archive: "n12-planning-governance-raw.log", removeInput: true },
  { input: `${gateRoot}/proof-expiry-default.raw.log`, output: `${gateRoot}/proof-expiry-default.log`, archive: "n12-proof-expiry-default-raw.log", removeInput: true },
  { input: `${gateRoot}/proof-expiry-register.raw.log`, output: `${gateRoot}/proof-expiry-register.log`, archive: "n12-proof-expiry-register-raw.log", removeInput: true },
  { input: `${gateRoot}/build.stdout.log`, output: `${gateRoot}/build.stdout.log`, archive: "n12-build-stdout-raw.log" },
  { input: `${gateRoot}/build.stderr.log`, output: `${gateRoot}/build.stderr.log`, archive: "n12-build-stderr-raw.log" },
  { input: `${gateRoot}/build-run.raw.log`, output: `${gateRoot}/build-run.log`, archive: "n12-build-run-raw.log", removeInput: true },
  { input: "proof/growth/2026-10-30-electrical-n12-energy-reproof/h1/dev-server.stdout.log", output: "proof/growth/2026-10-30-electrical-n12-energy-reproof/h1/dev-server.stdout.log", archive: "n12-dev-server-stdout-raw.log" },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const asciiText = (text) => {
  let result = text
    .replace(/\u2714|\u2713/g, "PASS")
    .replace(/\u2716|\u2717/g, "FAIL")
    .replace(/\u2139/g, "INFO")
    .replace(/\u26a0/gi, "WARN")
    .replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "")
    .replace(/\r\n/g, "\n");
  result = result.replace(/[^\x00-\x7f]/g, (character) => `\\u${character.codePointAt(0).toString(16).padStart(4, "0")}`);
  assert.ok(!/[^\x00-\x7f]/.test(result), "normalization left non-ASCII text");
  return result;
};

mkdirSync(archiveRoot, { recursive: true });
const manifest = [];
for (const entry of entries) {
  const source = resolve(root, entry.input);
  const target = resolve(root, entry.output);
  const archive = resolve(archiveRoot, entry.archive);
  assert.ok(source.startsWith(root + sep), `${entry.input} must stay under the checkout`);
  assert.ok(target.startsWith(root + sep), `${entry.output} must stay under the checkout`);
  assert.ok(archive.startsWith(resolve(archiveRoot) + sep), `${entry.archive} must stay in the raw archive`);
  const sourceExists = existsSync(source);
  let bytes;
  if (existsSync(archive)) {
    bytes = readFileSync(archive);
    if (sourceExists && source !== target) assert.equal(sha256(readFileSync(source)), sha256(bytes), `${entry.archive} exists with different source bytes`);
  } else {
    assert.ok(sourceExists, `${entry.input} is missing and has no preserved raw archive`);
    bytes = readFileSync(source);
    copyFileSync(source, archive);
  }
  const rawHash = sha256(bytes);
  const normalized = Buffer.from(asciiText(bytes.toString("utf8")), "ascii");
  writeFileSync(target, normalized);
  if (entry.removeInput && source !== target && sourceExists) {
    assert.ok(source.startsWith(root + sep), `refusing to remove a path outside the checkout: ${entry.input}`);
    unlinkSync(source);
  }
  manifest.push({ source: entry.input, normalized: entry.output, rawArchive: archive, rawBytes: bytes.length, rawSha256: rawHash, normalizedBytes: normalized.length, normalizedSha256: sha256(normalized) });
}
const manifestPath = resolve(root, `${gateRoot}/log-normalization.json`);
writeFileSync(manifestPath, JSON.stringify({ schema: "xray.ascii-log-normalization/v1", archiveRoot, entries: manifest }, null, 2) + "\n", "ascii");
console.log(`PASS normalized ${manifest.length} proof logs to ASCII; raw inputs preserved at ${archiveRoot}.`);
