// Annotation pass for the 48 double-encoded lines in historical proof artifacts.
//
// The artifacts are never modified. This script:
//   1. scans tracked text files for double-encoding signatures;
//   2. proves every hit is an exact cp1252 inverse (repair then forward-corrupt);
//   3. checks that affected JSON files still parse after decoding;
//   4. writes a decoded reading view, a hash manifest, and one annotation note per
//      affected directory.
//
// Usage: node decode.mjs --write   (regenerate the annotation artifacts)
//        node decode.mjs --check   (verify the committed annotation and originals)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const write = process.argv.includes("--write");

const CP1252_HIGH = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86,
  0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
  0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};
const BYTE_TO_CP1252 = new Map(
  Object.entries(CP1252_HIGH).map(([code, byte]) => [byte, String.fromCodePoint(Number(code))]),
);
// Built from code points so this verifier never embeds the corruption it detects.
const SIGNATURE = new RegExp(
  [
    "\\u00C3.", // A-tilde followed by any
    "\\u00C2.", // A-circumflex followed by any
    "\\u00E2\\u20AC", // a-circumflex + euro
    "\\u00E2\\u2030", // a-circumflex + per-mille
    "\\u00F0\\u0178", // eth + Y-diaeresis
    "\\u00C5.", // A-ring followed by any
    "\\u00C6\\u2019", // AE + right quote
  ].join("|"),
  "u",
);

function forwardCorrupt(text) {
  let out = "";
  for (const byte of Buffer.from(text, "utf8")) out += BYTE_TO_CP1252.get(byte) ?? String.fromCharCode(byte);
  return out;
}

function repairSegment(text) {
  const bytes = [];
  for (const char of text) {
    const code = char.codePointAt(0);
    if (CP1252_HIGH[code] !== undefined) bytes.push(CP1252_HIGH[code]);
    else if (code < 0x100) bytes.push(code);
    else return null;
  }
  const decoded = Buffer.from(bytes).toString("utf8");
  return decoded.includes("\uFFFD") ? null : decoded;
}

const sha256 = (text) => createHash("sha256").update(text, "utf8").digest("hex");

const EXT = new Set([
  ".md", ".json", ".txt", ".ts", ".tsx", ".mjs", ".js", ".css", ".html",
  ".yml", ".yaml", ".ps1", ".sh", ".patch", ".csv", ".svg",
]);

const listed = execFileSync("git", ["ls-files", "-z"], { cwd: root, maxBuffer: 512 * 1024 * 1024 })
  .toString("utf8")
  .split("\0")
  .filter(Boolean);

const hits = [];
let scanned = 0;
for (const file of listed) {
  const dot = file.lastIndexOf(".");
  if (dot < 0 || !EXT.has(file.slice(dot).toLowerCase())) continue;
  let buffer;
  try { buffer = readFileSync(join(root, file)); } catch { continue; }
  if (buffer.subarray(0, 8192).includes(0)) continue;
  scanned += 1;
  const lines = buffer.toString("utf8").split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    if (!SIGNATURE.test(lines[index])) continue;
    hits.push({ file, line: index + 1, text: lines[index] });
  }
}

if (scanned < 12000) throw new Error(`unexpectedly few text files scanned: ${scanned}`);
if (hits.length !== 48) throw new Error(`expected the recorded 48 corrupted lines, found ${hits.length}`);
const affected = [...new Set(hits.map((hit) => hit.file))];
if (affected.length !== 10) throw new Error(`expected 10 affected files, found ${affected.length}`);

// A line may carry the fault more than once. Decode until no corruption
// signature remains, then prove that applying forwardCorrupt exactly `passes`
// times reproduces the committed original byte for byte.
function decodeLine(text) {
  let current = text;
  let passes = 0;
  while (SIGNATURE.test(current)) {
    const next = repairSegment(current);
    if (next === null || next === current) return null;
    current = next;
    passes += 1;
    if (passes > 4) return null;
  }
  if (passes === 0) return null;
  let reconstructed = current;
  for (let index = 0; index < passes; index += 1) reconstructed = forwardCorrupt(reconstructed);
  return reconstructed === text ? { text: current, passes } : null;
}

const decoded = new Map();
let multiPassLines = 0;
for (const hit of hits) {
  const result = decodeLine(hit.text);
  if (result === null) throw new Error(`${hit.file}:${hit.line} is not an exact cp1252 inverse at every layer`);
  if (result.passes > 1) multiPassLines += 1;
  decoded.set(`${hit.file}:${hit.line}`, result);
}

// Affected JSON artifacts must remain valid JSON after decoding their lines.
// One artifact carries a UTF-8 BOM, which JSON.parse rejects; strip it on both
// sides so the comparison is like with like.
const stripBom = (text) => text.replace(/^\uFEFF/, "");
const jsonFiles = affected.filter((file) => file.endsWith(".json"));
for (const file of jsonFiles) {
  const text = readFileSync(join(root, file), "utf8");
  const decodedText = text
    .split(/\r?\n/)
    .map((line) => (SIGNATURE.test(line) ? decodeLine(line)?.text ?? line : line))
    .join("\n");
  try { JSON.parse(stripBom(text)); } catch (error) { throw new Error(`${file}: original JSON does not parse: ${error.message}`); }
  try { JSON.parse(stripBom(decodedText)); } catch (error) { throw new Error(`${file}: decoded JSON does not parse: ${error.message}`); }
}

const byFile = affected.map((file) => ({
  file,
  sha256: sha256(readFileSync(join(root, file), "utf8")),
  hits: hits.filter((hit) => hit.file === file).map((hit) => ({
    line: hit.line,
    chars: hit.text.length,
    sha256: sha256(hit.text),
    decodedSha256: sha256(decoded.get(`${hit.file}:${hit.line}`).text),
    passes: decoded.get(`${hit.file}:${hit.line}`).passes,
  })),
}));

const manifest = {
  note: "Bindings for the double-encoded historical proof lines. The artifacts are unchanged; decoded text lives in decoded-lines.json.",
  method: "cp1252 inverse applied until no signature remains; forwardCorrupt applied `passes` times reproduces the original line",
  generatedAt: "2026-10-21",
  totals: { files: affected.length, lines: hits.length, multiPassLines },
  files: byFile,
};

const decodedLines = {
  note: "Reading aid only. The historical artifacts are authoritative and were not modified.",
  files: affected.map((file) => ({
    file,
    lines: hits.filter((hit) => hit.file === file).map((hit) => {
      const entry = decoded.get(`${hit.file}:${hit.line}`);
      return { line: hit.line, passes: entry.passes, decoded: entry.text };
    }),
  })),
};

function markdownView() {
  const out = [
    "# Decoded view of the 48 double-encoded historical lines",
    "",
    "Reading aid only. Every listed artifact is byte-unchanged and remains authoritative.",
    "The repair is the cp1252 inverse, verified line by line by `decode.mjs --check`.",
    "Very long lines are truncated here; the full decoded text is in `decoded-lines.json`.",
    "",
  ];
  for (const file of affected) {
    out.push(`## \`${file}\``, "");
    for (const hit of hits.filter((entry) => entry.file === file)) {
      const entry = decoded.get(`${file}:${hit.line}`);
      const note = entry.passes > 1 ? ` (decoded through ${entry.passes} encoding layers)` : "";
      const shown = entry.text.length > 400 ? `${entry.text.slice(0, 400)} ... [truncated; full line in decoded-lines.json]` : entry.text;
      out.push(`Line ${hit.line}${note}:`, "", "```", shown, "```", "");
    }
  }
  return out.join("\n");
}

function directoryNote(dir, files) {
  const count = hits.filter((hit) => files.includes(hit.file)).length;
  const list = files.map((file) => {
    const lines = hits.filter((hit) => hit.file === file).map((hit) => hit.line).join(", ");
    return `- \`${file.split("/").pop()}\` (line${lines.includes(",") ? "s" : ""} ${lines})`;
  });
  return [
    "# Encoding annotation - 2026-10-21",
    "",
    `This directory holds ${files.length} file${files.length === 1 ? "" : "s"} with ${count} line${count === 1 ? "" : "s"} of double-encoded text: UTF-8 bytes were decoded as cp1252 before being saved as UTF-8.`,
    "",
    "The artifacts are **unchanged and remain authoritative**. This note does not rewrite delivered evidence.",
    "",
    ...list,
    "",
    "Human-readable decoded text, the exact-inverse method and the hashes binding the originals:",
    "`proof/growth/2026-10-21-historical-evidence-encoding-annotation/steps/HISTORICAL-EVIDENCE-ENCODING-ANNOTATION.md`.",
    "",
    "Do not repair these files in place; a byte rewrite would falsify what was delivered.",
    "",
  ].join("\n");
}

const noteDirs = [...new Set(affected.map((file) => dirname(file)))];
const notes = noteDirs.map((dir) => ({
  path: join(dir, "ENCODING-ANNOTATION.md"),
  body: directoryNote(dir, affected.filter((file) => dirname(file) === dir)),
}));

if (write) {
  writeFileSync(join(here, "manifest.json"), JSON.stringify(manifest, null, 1) + "\n", "utf8");
  writeFileSync(join(here, "decoded-lines.json"), JSON.stringify(decodedLines, null, 1) + "\n", "utf8");
  writeFileSync(join(here, "decoded-lines.md"), markdownView(), "utf8");
  writeFileSync(
    join(here, "verify-summary.txt"),
    JSON.stringify({
      scanned,
      affectedFiles: affected.length,
      affectedLines: hits.length,
      exactInverse: hits.length,
      multiPassLines,
      decodedJsonFilesParse: jsonFiles.length,
      noteFiles: notes.length,
    }, null, 1) + "\n",
    "utf8",
  );
  for (const note of notes) writeFileSync(join(root, note.path), note.body, "utf8");
  console.log(`wrote annotation for ${hits.length} lines in ${affected.length} files; ${notes.length} directory notes`);
}

if (process.argv.includes("--check")) {
  const problems = [];
  const check = (condition, message) => { if (!condition) problems.push(message); };
  check(existsSync(join(here, "manifest.json")), "manifest.json is missing");
  check(existsSync(join(here, "decoded-lines.json")), "decoded-lines.json is missing");
  const committedManifest = JSON.parse(readFileSync(join(here, "manifest.json"), "utf8"));
  check(committedManifest.totals.files === affected.length, "manifest file count drifted");
  check(committedManifest.totals.lines === hits.length, "manifest line count drifted");
  for (const entry of committedManifest.files) {
    const current = byFile.find((file) => file.file === entry.file);
    check(Boolean(current), `manifest names an unknown file: ${entry.file}`);
    if (!current) continue;
    check(current.sha256 === entry.sha256, `${entry.file}: file hash drifted from the manifest`);
    check(current.hits.length === entry.hits.length, `${entry.file}: hit count drifted`);
    for (const hit of entry.hits) {
      const currentHit = current.hits.find((candidate) => candidate.line === hit.line);
      check(Boolean(currentHit), `${entry.file}:${hit.line} is no longer a corrupted hit`);
      if (!currentHit) continue;
      check(currentHit.sha256 === hit.sha256, `${entry.file}:${hit.line} original line hash drifted`);
      check(currentHit.decodedSha256 === hit.decodedSha256, `${entry.file}:${hit.line} decoded hash drifted`);
      check(currentHit.passes === hit.passes, `${entry.file}:${hit.line} pass count drifted`);
    }
  }
  for (const note of notes) {
    const path = join(root, note.path);
    check(existsSync(path), `${note.path} is missing`);
    if (existsSync(path)) {
      const text = readFileSync(path, "utf8");
      check(!SIGNATURE.test(text), `${note.path} contains corrupted text`);
      check(text.includes("unchanged and remain authoritative"), `${note.path} lacks the preservation statement`);
    }
  }
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log(`check passed: ${hits.length} lines in ${affected.length} files, ${notes.length} directory notes, originals unchanged`);
}
