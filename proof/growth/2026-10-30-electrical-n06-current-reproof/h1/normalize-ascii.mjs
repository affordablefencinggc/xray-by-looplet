import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const root = process.cwd();
const h1Root = resolve(root, "proof/growth/2026-10-30-electrical-n06-current-reproof/h1");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const walk = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const path = join(directory, entry.name);
  return entry.isDirectory() ? walk(path) : [path];
});
const logs = walk(h1Root).filter((path) => path.toLowerCase().endsWith(".log"));
const manifest = [];
for (const path of logs) {
  const bytes = readFileSync(path);
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const relativePath = relative(h1Root, path).replaceAll("\\", "/");
  let escaped = 0;
  const ascii = text.replace(/[^\x00-\x7F]/gu, (character) => {
    escaped += 1;
    return `\\u{${character.codePointAt(0).toString(16).toUpperCase()}}`;
  });
  const normalized = Buffer.from(ascii, "ascii");
  assert.ok(normalized.every((byte) => byte <= 0x7f), `non-ASCII byte after normalization: ${relativePath}`);
  writeFileSync(path, normalized);
  manifest.push({ file: relativePath, inputBytes: bytes.length, inputSha256: sha256(bytes), escapedCodePoints: escaped, normalizedBytes: normalized.length, normalizedSha256: sha256(normalized) });
}
const output = { schema: "xray.ascii-log-normalization/v1", method: "Non-ASCII Unicode code points are written as lossless \\u{HEX} escapes; committed logs and hashes are ASCII.", files: manifest };
const manifestBytes = Buffer.from(JSON.stringify(output, null, 2) + "\n", "ascii");
assert.ok(manifestBytes.every((byte) => byte <= 0x7f));
writeFileSync(resolve(h1Root, "log-normalization.json"), manifestBytes);
console.log(JSON.stringify({ result: "PASS", files: manifest.length, escapedCodePoints: manifest.reduce((sum, item) => sum + item.escapedCodePoints, 0), manifest: relative(root, resolve(h1Root, "log-normalization.json")) }, null, 2));
