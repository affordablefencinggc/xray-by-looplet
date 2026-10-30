import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, sep } from "node:path";

const root = process.cwd();
const archiveRoot = "C:/Users/danie/AppData/Local/Temp/codex-b-n12-diagnostics-2026-10-30/ascii-normalization-raw";
const base = "proof/growth/2026-10-30-electrical-n12-energy-reproof";
const gate = `${base}/h2/reproof/gates`;
const entries = [
  { input: `${gate}/source-tests.raw.log`, output: `${gate}/source-tests.log`, archive: "n12-wave26-source-tests-raw.log" },
  { input: `${gate}/planning-governance.raw.log`, output: `${gate}/planning-governance.log`, archive: "n12-wave26-planning-raw.log" },
  { input: `${gate}/tsc-exact.raw.log`, output: `${gate}/tsc-diagnostics.raw.log`, archive: "n12-wave26-tsc-raw.log" },
  { input: `${gate}/proof-expiry-default.raw.log`, output: `${gate}/proof-expiry-default.log`, archive: "n12-wave26-expiry-default-raw.log" },
  { input: `${gate}/proof-expiry-register.raw.log`, output: `${gate}/proof-expiry-register.log`, archive: "n12-wave26-expiry-register-raw.log" },
  { input: `${gate}/build.stdout.log`, output: `${gate}/build.stdout.log`, archive: "n12-wave26-build-stdout-raw.log" },
  { input: `${gate}/build.stderr.log`, output: `${gate}/build.stderr.log`, archive: "n12-wave26-build-stderr-raw.log" },
  { input: `${gate}/build-run.raw.log`, output: `${gate}/build-run.log`, archive: "n12-wave26-build-run-raw.log" },
  { input: `${base}/h2/reproof/dev-server.stdout.log`, output: `${base}/h2/reproof/dev-server.stdout.log`, archive: "n12-wave26-dev-server-stdout-raw.log" },
  { input: `${base}/h2/reproof/dev-server.stderr.log`, output: `${base}/h2/reproof/dev-server.stderr.log`, archive: "n12-wave26-dev-server-stderr-raw.log" },
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const normalize = (value) => value.replace(/\u2714|\u2713/g, "PASS").replace(/\u2716|\u2717/g, "FAIL").replace(/\u2139/g, "INFO").replace(/\u26a0/gi, "WARN").replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "").replace(/\r\n/g, "\n").replace(/[^\x00-\x7f]/g, (character) => `\\u${character.codePointAt(0).toString(16).padStart(4, "0")}`);
mkdirSync(archiveRoot, { recursive: true });
const manifest = [];
for (const entry of entries) {
  const input = resolve(root, entry.input);
  const output = resolve(root, entry.output);
  const archive = resolve(archiveRoot, entry.archive);
  assert.ok(input.startsWith(root + sep) && output.startsWith(root + sep), "proof inputs and outputs must stay under the clone");
  assert.ok(archive.startsWith(resolve(archiveRoot) + sep), "raw archive path must stay in the diagnostic folder");
  assert.ok(existsSync(input), `missing ${entry.input}`);
  const bytes = readFileSync(input);
  if (existsSync(archive)) assert.equal(sha256(readFileSync(archive)), sha256(bytes), `${entry.archive} has different raw bytes`);
  else copyFileSync(input, archive);
  const text = normalize(bytes.toString("utf8"));
  assert.ok(!/[^\x00-\x7f]/.test(text), `non-ASCII output at ${entry.output}`);
  const normalized = Buffer.from(text, "ascii");
  writeFileSync(output, normalized);
  manifest.push({ source: entry.input, normalized: entry.output, rawArchive: archive, rawBytes: bytes.length, rawSha256: sha256(bytes), normalizedBytes: normalized.length, normalizedSha256: sha256(normalized) });
}
const tscOutput = resolve(root, `${gate}/tsc-diagnostics.raw.log`);
const tscEnvelope = `COMMAND=npx tsc --noEmit\n${readFileSync(tscOutput, "ascii").toString()}EXIT_CODE=${readFileSync(resolve(root, `${gate}/tsc.exit.txt`), "ascii").trim()}\n`;
writeFileSync(resolve(root, `${gate}/tsc-exact.log`), tscEnvelope, "ascii");
const rawTsc = readFileSync(resolve(archiveRoot, "n12-wave26-tsc-raw.log"));
manifest.push({ source: `${gate}/tsc-exact.raw.log`, normalized: `${gate}/tsc-exact.log`, rawArchive: resolve(archiveRoot, "n12-wave26-tsc-raw.log"), rawBytes: rawTsc.length, rawSha256: sha256(rawTsc), normalizedBytes: Buffer.byteLength(tscEnvelope), normalizedSha256: sha256(Buffer.from(tscEnvelope, "ascii")) });
writeFileSync(resolve(root, `${gate}/log-normalization.json`), JSON.stringify({ schema: "xray.ascii-log-normalization/v1", archiveRoot, entries: manifest }, null, 2) + "\n", "ascii");
console.log(`PASS normalized ${manifest.length} current-pin logs to ASCII; raw inputs preserved at ${archiveRoot}.`);
