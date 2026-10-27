import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const gateDir = resolve(root, "proof/growth/2026-10-27-electrical-loops/n12/h2/gates");
const logNames = [
  "typecheck.log",
  "source-tests.log",
  "planning-suites.log",
  "coverage-generate.log",
  "web-build.stdout.log",
  "web-build.stderr.log",
  "proof-expiry.log",
];
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const countLines = (value) => value.length === 0 ? 0 : value.split(/\r\n|\n|\r/).length - (/(?:\r\n|\n|\r)$/.test(value) ? 1 : 0);
const cap = JSON.parse(readFileSync(resolve(gateDir, "web-build-cap.json"), "utf8"));
writeFileSync(resolve(gateDir, "web-build.exit.txt"), String(cap.exitCode) + "\n", "utf8");
const entries = [];
for (const name of logNames) {
  const absolute = resolve(gateDir, name);
  const before = readFileSync(absolute);
  const original = before.toString("utf8");
  let normalized = original.replace(/[ \t]+(?=\r?$)/gm, "");
  const beforeLines = original.split(/\r\n|\n|\r/);
  const whitespaceTrimmedLines = normalized.split(/\r\n|\n|\r/);
  let trimmedWhitespaceLines = 0;
  for (let index = 0; index < beforeLines.length; index += 1) {
    if (beforeLines[index] !== whitespaceTrimmedLines[index]) trimmedWhitespaceLines += 1;
  }
  const trailingNewlines = normalized.match(/(?:\r\n|\n|\r)+$/)?.[0] ?? "";
  const newlinePieces = trailingNewlines.match(/\r\n|\n|\r/g) ?? [];
  const preservedEnding = newlinePieces.at(-1) ?? "";
  const collapsedTrailingBlankLines = Math.max(0, newlinePieces.length - 1);
  normalized = normalized.replace(/(?:\r\n|\n|\r)+$/, "") + preservedEnding;
  writeFileSync(absolute, normalized, "utf8");
  const after = readFileSync(absolute);
  const relative = absolute.slice(root.length + 1).replaceAll("\\", "/");
  entries.push({
    path: relative,
    beforeSha256: sha256(before),
    afterSha256: sha256(after),
    lineCountBefore: countLines(original),
    lineCountAfter: countLines(normalized),
    trimmedWhitespaceLines,
    collapsedTrailingBlankLines,
  });
}
const record = {
  schema: "xray.proof-log-normalization/v1",
  method: "trailing spaces and tabs removed; redundant terminal blank lines collapsed to one final newline when present; messages and line order preserved",
  entries,
};
writeFileSync(resolve(gateDir, "log-normalization.json"), JSON.stringify(record, null, 2) + "\n", "utf8");
console.log(JSON.stringify(entries.map(({ path, lineCountAfter, trimmedWhitespaceLines, collapsedTrailingBlankLines, afterSha256 }) => ({ path, lineCountAfter, trimmedWhitespaceLines, collapsedTrailingBlankLines, afterSha256 })), null, 2));
