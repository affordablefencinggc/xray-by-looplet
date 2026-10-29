#!/usr/bin/env node
/**
 * Z-01 and Q-11: the identity of a finished build, and a check that another build reproduces it.
 *
 *   node scripts/build-identity.mjs record [--out .vercel/output] [--to <file>]    write <file> (default <out>/../build-identity.json)
 *   node scripts/build-identity.mjs verify <identity.json> [--out .vercel/output]   exit 1 unless every artifact matches, byte for byte
 *
 * The record names the source (commit, number of uncommitted changed files, SHA-256 of those changes: scripts/source-identity.mjs) and every
 * file the build wrote, with its size and SHA-256, plus one SHA-256 over that whole list. The record itself is written next to the output,
 * never inside it, so it is not one of its own artifacts.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sourceIdentity } from "./source-identity.mjs";

export const BUILD_IDENTITY_SCHEMA = "xray.build-identity/v1";

/**
 * Fields a build writes that say when it ran, not what it built. Each is left out of that file's hash (the file is hashed as its JSON
 * with the field removed), and the record names them. Two builds of one commit in one folder differ only here (Q-11, measured 2026-10-29:
 * nitro.json "date"). A file that is not JSON is hashed whole.
 */
export const BUILD_TIME_FIELDS = Object.freeze({ "nitro.json": Object.freeze(["date"]) });

function hashArtifact(path, bytes) {
  const fields = BUILD_TIME_FIELDS[path];
  if (fields) {
    try {
      const doc = JSON.parse(bytes.toString("utf8"));
      if (doc && typeof doc === "object" && !Array.isArray(doc)) {
        for (const field of fields) delete doc[field];
        return { sha256: createHash("sha256").update(JSON.stringify(doc)).digest("hex"), leftOut: [...fields] };
      }
    } catch { /* not JSON: hashed whole below */ }
  }
  return { sha256: createHash("sha256").update(bytes).digest("hex") };
}

/** Every file under `dir`, as forward-slash paths relative to it, in a stable order, with size and SHA-256. */
export function artifactHashes(dir) {
  const files = [];
  const walk = (current) => {
    for (const name of readdirSync(current).sort()) {
      const path = join(current, name), stat = statSync(path);
      if (stat.isDirectory()) walk(path);
      else if (stat.isFile()) files.push(path);
    }
  };
  walk(dir);
  return files.map((file) => {
    const bytes = readFileSync(file), path = relative(dir, file).split("\\").join("/");
    return { path, bytes: bytes.length, ...hashArtifact(path, bytes) };
  }).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/** One SHA-256 over the artifact list (path, size and hash of each, in order). */
export function artifactsDigest(artifacts) {
  const hash = createHash("sha256");
  for (const a of artifacts) hash.update(`${a.path}\n${a.bytes}\n${a.sha256}\n`);
  return hash.digest("hex");
}

export function recordIdentity(root, outDir) {
  const artifacts = artifactHashes(outDir);
  return { schema: BUILD_IDENTITY_SCHEMA, source: sourceIdentity(root), output: relative(root, outDir).split("\\").join("/"), files: artifacts.length,
    bytes: artifacts.reduce((n, a) => n + a.bytes, 0), buildTimeFields: BUILD_TIME_FIELDS, artifactsSha256: artifactsDigest(artifacts), artifacts };
}

/** What differs between a recorded build and the files now in `outDir`: missing, extra and changed paths. */
export function compareToRecord(record, outDir) {
  const now = new Map(artifactHashes(outDir).map((a) => [a.path, a]));
  const was = new Map(record.artifacts.map((a) => [a.path, a]));
  const missing = [...was.keys()].filter((path) => !now.has(path));
  const extra = [...now.keys()].filter((path) => !was.has(path));
  const changed = [...was.keys()].filter((path) => now.has(path) && now.get(path).sha256 !== was.get(path).sha256);
  return { identical: !missing.length && !extra.length && !changed.length, missing, extra, changed, artifactsSha256: artifactsDigest([...now.values()].sort((a, b) => (a.path < b.path ? -1 : 1))) };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const [command, maybeFile] = process.argv.slice(2);
  const option = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
  const outDir = resolve(root, option("--out", ".vercel/output"));
  if (!existsSync(outDir)) { console.error(`No build output at ${outDir}. Run the build first.`); process.exit(2); }
  if (command === "record") {
    const to = resolve(root, option("--to", join(dirname(outDir), "build-identity.json")));
    const record = recordIdentity(root, outDir);
    writeFileSync(to, JSON.stringify(record, null, 2) + "\n");
    const src = record.source;
    console.log(`Build identity: ${record.files} files, ${record.bytes} bytes, artifacts SHA-256 ${record.artifactsSha256}; source ${src ? src.commit.slice(0, 12) + (src.changedFiles ? ` with ${src.changedFiles} changed files (changes SHA-256 ${src.diffSha256.slice(0, 12)})` : " (clean)") : "not a git tree"}. Written to ${relative(root, to)}.`);
  } else if (command === "verify" && maybeFile) {
    const record = JSON.parse(readFileSync(resolve(root, maybeFile), "utf8"));
    const result = compareToRecord(record, outDir);
    console.log(JSON.stringify({ identical: result.identical, recorded: record.artifactsSha256, rebuilt: result.artifactsSha256, missing: result.missing.slice(0, 20), extra: result.extra.slice(0, 20), changed: result.changed.slice(0, 20), counts: { missing: result.missing.length, extra: result.extra.length, changed: result.changed.length } }, null, 2));
    process.exit(result.identical ? 0 : 1);
  } else {
    console.error("usage: node scripts/build-identity.mjs record [--out dir] [--to file] | verify <identity.json> [--out dir]");
    process.exit(2);
  }
}
