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
 *
 * Z-01: a record of a tree with uncommitted changes also keeps the changes. `source.changes` names each changed path with its git status, and
 * the exact bytes `source.diffSha256` covers are written beside the record as `<record name>.changes` (named in `source.changesFile`): the git
 * diff (`source.trackedDiffBytes` bytes), then "\nuntracked <path>\n" and the bytes of each untracked file (`bytes` in its `changes` entry).
 * `verify` checks that file against the recorded hash. A clean tree has no changes file, and an old one beside the record is removed.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sourceChanges } from "./source-identity.mjs";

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

/** The record, and the exact changes bytes its `source.diffSha256` covers (null for a clean tree or no git tree). The tree is read once. */
export function recordBuild(root, outDir, changesFile = "build-identity.changes") {
  const artifacts = artifactHashes(outDir);
  const found = sourceChanges(root);
  const source = !found ? null : { commit: found.commit, changedFiles: found.changedFiles, diffSha256: found.diffSha256, changes: found.entries,
    ...(found.changedFiles ? { trackedDiffBytes: found.trackedDiffBytes, changesFile } : {}) };
  const record = { schema: BUILD_IDENTITY_SCHEMA, source, output: relative(root, outDir).split("\\").join("/"), files: artifacts.length,
    bytes: artifacts.reduce((n, a) => n + a.bytes, 0), buildTimeFields: BUILD_TIME_FIELDS, artifactsSha256: artifactsDigest(artifacts), artifacts };
  return { record, changesBytes: found && found.changedFiles ? found.bytes : null };
}

export function recordIdentity(root, outDir) {
  return recordBuild(root, outDir).record;
}

/**
 * Whether the changes file kept beside a record is the one the record's hash covers: "clean" (the record names no changes), "matches",
 * "missing" (the record names a file that is not in `recordDir`) or "mismatch" (its SHA-256 is not the recorded one).
 */
export function checkChangesFile(record, recordDir) {
  const source = record?.source;
  if (!source || !source.diffSha256) return { status: "clean" };
  const path = join(recordDir, source.changesFile ?? "");
  if (!source.changesFile || !existsSync(path)) return { status: "missing" };
  const sha256 = createHash("sha256").update(readFileSync(path)).digest("hex");
  return sha256 === source.diffSha256 ? { status: "matches", sha256 } : { status: "mismatch", sha256 };
}

/** Writes the record to `to` and, for a dirty tree, the changes beside it (a changes file left by an earlier build is removed first). */
export function writeBuildRecord(root, outDir, to) {
  const changesFile = to.replace(/^.*[\\/]/, "").replace(/\.json$/i, "") + ".changes";
  const changesTo = join(dirname(to), changesFile);
  const { record, changesBytes } = recordBuild(root, outDir, changesFile);
  rmSync(changesTo, { force: true });
  if (changesBytes) writeFileSync(changesTo, changesBytes);
  writeFileSync(to, JSON.stringify(record, null, 2) + "\n");
  return { record, to, changesTo: changesBytes ? changesTo : null };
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
    const { record, changesTo } = writeBuildRecord(root, outDir, to);
    const src = record.source;
    console.log(`Build identity: ${record.files} files, ${record.bytes} bytes, artifacts SHA-256 ${record.artifactsSha256}; source ${src ? src.commit.slice(0, 12) + (src.changedFiles ? ` with ${src.changedFiles} changed files (changes SHA-256 ${src.diffSha256.slice(0, 12)})` : " (clean)") : "not a git tree"}. Written to ${relative(root, to)}${changesTo ? ` with the changes in ${relative(root, changesTo)}` : ""}.`);
  } else if (command === "verify" && maybeFile) {
    const recordPath = resolve(root, maybeFile);
    const record = JSON.parse(readFileSync(recordPath, "utf8"));
    const result = compareToRecord(record, outDir);
    const changes = checkChangesFile(record, dirname(recordPath));
    console.log(JSON.stringify({ identical: result.identical, recorded: record.artifactsSha256, rebuilt: result.artifactsSha256, missing: result.missing.slice(0, 20), extra: result.extra.slice(0, 20), changed: result.changed.slice(0, 20), counts: { missing: result.missing.length, extra: result.extra.length, changed: result.changed.length }, changes: changes.status }, null, 2));
    process.exit(result.identical && changes.status !== "mismatch" ? 0 : 1);
  } else {
    console.error("usage: node scripts/build-identity.mjs record [--out dir] [--to file] | verify <identity.json> [--out dir]");
    process.exit(2);
  }
}
