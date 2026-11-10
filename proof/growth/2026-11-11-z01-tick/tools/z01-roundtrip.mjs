// Z-01: a build record of a dirty tree keeps the dirty diff, and a reader holding only the record and its changes file can rebuild the tree identity.
//
//   node z01-roundtrip.mjs                       green run: the committed scripts
//   node z01-roundtrip.mjs --expect-red=<name>   one deliberate break of the scripts (see BREAKS), restored byte for byte afterwards
//
// The subject is a scratch git repository holding the two real scripts (scripts/source-identity.mjs and scripts/build-identity.mjs, copied from this
// working tree and compared with git's blob hash). The tree is made dirty in every way a tree can be: an edited tracked text file (with a CRLF line),
// an edited tracked binary file, a deleted tracked file, a staged rename, a staged new file, and two untracked files (one with a space in its name,
// one binary). Then the REAL CLI (`node scripts/build-identity.mjs record|verify`) is run in it, and the result is read back by code that is not the
// scripts': tools/measure-tree.mjs (a separate implementation of the identity definition, copied unchanged from the 2026-10-29 package) and git itself.
// Finally a clean clone at the recorded commit gets only the record's kept changes (git apply for the diff, plain writes for the untracked files) and
// is measured again: it must be the recorded identity.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join } from "node:path";
import { measureTree } from "./measure-tree.mjs";

const repoRoot = join(import.meta.dirname, "..", "..", "..", "..");
const packageDir = join(import.meta.dirname, "..");
const redArg = (process.argv.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ownGit = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const SCRIPTS = ["scripts/source-identity.mjs", "scripts/build-identity.mjs"];

const C = {
  commit: "the record's commit is the scratch repository's HEAD",
  count: "the record counts the changed files the independent measurer found",
  hash: "the record's diff SHA-256 is the independent measurer's",
  kept: "the changes file beside the record hashes to the recorded diff SHA-256",
  paths: "the record names the same changed paths and statuses the independent measurer found",
  diff: "the changes file starts with the tree's own git diff, byte for byte",
  verify: "verify accepts the record and finds its changes file matching",
  rebuilt: "a clean checkout of the recorded commit plus the kept changes measures as the recorded identity",
  files: "every changed file in the rebuilt tree equals the original, and the deleted file is gone",
  tamper: "one changed byte in the kept changes makes verify fail",
  clean: "a record of a clean checkout names no changes and leaves no changes file",
};
const BREAKS = {
  "untracked-bodies": { file: "scripts/source-identity.mjs", from: "chunks.push(Buffer.from(`\\nuntracked ${entry.path}\\n`), body);", to: "chunks.push(Buffer.from(`\\nuntracked ${entry.path}\\n`));",
    why: "the kept changes leave out what the untracked files hold", red: [C.hash, C.rebuilt, C.files] },
  "no-paths": { file: "scripts/build-identity.mjs", from: "changes: found.entries,", to: "changes: [],",
    why: "the record does not name the changed files", red: [C.count, C.paths, C.rebuilt, C.files] },
  "accept-any": { file: "scripts/build-identity.mjs", from: 'return sha256 === source.diffSha256 ? { status: "matches", sha256 } : { status: "mismatch", sha256 };', to: 'return { status: "matches", sha256 };',
    why: "verify accepts whatever changes file it finds", red: [C.tamper] },
  "no-file": { file: "scripts/build-identity.mjs", from: "  if (changesBytes) writeFileSync(changesTo, changesBytes);\n", to: "",
    why: "the changes file is not written beside the record", red: [C.kept, C.diff, C.verify, C.rebuilt, C.files, C.tamper] },
};
const brk = redArg ? BREAKS[redArg] : null;
if (redArg && !brk) { console.error("unknown break " + redArg + "; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }

const base = join(repoRoot, "node_modules", ".cache", "w-tmp", `z01-roundtrip-${process.pid}`);
rmSync(base, { recursive: true, force: true }); mkdirSync(base, { recursive: true });
const checks = [];
const check = (id, fn) => {
  try { const detail = fn(); checks.push({ id, name: C[id], ok: detail === true || detail === undefined || (detail && detail.ok !== false), detail: typeof detail === "object" && detail ? detail : undefined }); }
  catch (error) { checks.push({ id, name: C[id], ok: false, error: String(error?.message ?? error).split("\n")[0].slice(0, 300) }); }
};
const git = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, encoding: "buffer", maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`git ${args.slice(0, 2).join(" ")} failed (${r.status}): ${r.stderr.toString("utf8").trim().slice(0, 240)}`);
  return r.stdout;
};
const gitText = (cwd, ...args) => git(cwd, ...args).toString("utf8").trim();
const node = (cwd, ...args) => spawnSync(process.execPath, args, { cwd, encoding: "utf8" });
const write = (dir, rel, bytes) => { mkdirSync(join(dir, rel, ".."), { recursive: true }); writeFileSync(join(dir, rel), bytes); };
const binary = (n, step) => Buffer.from(Array.from({ length: n }, (_, i) => (i * step + 3) % 256));

const originals = new Map();
let evidenceExtra = {};
try {
  if (brk) {
    const p = join(repoRoot, brk.file), text = readFileSync(p, "utf8");
    if (!text.includes(brk.from)) throw new Error("the line to break was not found in " + brk.file);
    originals.set(brk.file, { path: p, bytes: readFileSync(p), blob: ownGit("hash-object", brk.file) });
    writeFileSync(p, text.replace(brk.from, brk.to));
  }
  // ---- the scratch repository with the real scripts
  const s1 = join(base, "clone1");
  mkdirSync(s1, { recursive: true });
  git(s1, "init", "-q"); git(s1, "config", "user.email", "z01@example.invalid"); git(s1, "config", "user.name", "Z01"); git(s1, "config", "core.autocrlf", "false");
  for (const rel of SCRIPTS) { mkdirSync(join(s1, "scripts"), { recursive: true }); copyFileSync(join(repoRoot, rel), join(s1, rel)); }
  write(s1, ".gitignore", "out/\n");
  write(s1, "fixtures/a.txt", "alpha\nbeta\n"); write(s1, "fixtures/b.txt", "bee\n"); write(s1, "fixtures/c.txt", "sea\n");
  write(s1, "fixtures/logo.bin", binary(300, 5));
  git(s1, "add", "."); git(s1, "commit", "-q", "-m", "base");
  const commit = gitText(s1, "rev-parse", "HEAD");
  write(s1, "out/static/index.html", "<html>synthetic</html>"); write(s1, "out/static/app.js", "console.log('synthetic')");
  // ---- dirty it every way
  write(s1, "fixtures/a.txt", "alpha\r\nbeta\ngamma added\r\n");                       // tracked, edited, with a CRLF line
  write(s1, "fixtures/logo.bin", binary(300, 11));                                    // tracked binary, edited
  rmSync(join(s1, "fixtures/b.txt"));                                                 // tracked, deleted
  git(s1, "mv", "fixtures/c.txt", "fixtures/d.txt");                                  // tracked, renamed and staged
  write(s1, "fixtures/e.txt", "staged new file\n"); git(s1, "add", "fixtures/e.txt"); // new, staged
  write(s1, "fixtures/new note.txt", "untracked, with a space in its name\n");        // untracked
  write(s1, "fixtures/untracked.bin", binary(777, 13));                               // untracked binary
  const independent = measureTree(s1);
  const ownDiff = git(s1, "diff", "HEAD", "--binary");

  // ---- the real CLI
  const recDir = join(base, "record"); mkdirSync(recDir, { recursive: true });
  const to = join(recDir, "build-identity.json");
  const recorded = node(s1, "scripts/build-identity.mjs", "record", "--out", "out", "--to", to);
  if (recorded.status !== 0) throw new Error("record failed: " + recorded.stderr.slice(0, 300));
  const record = JSON.parse(readFileSync(to, "utf8"));
  const sidecar = join(recDir, "build-identity.changes");
  const kept = existsSync(sidecar) ? readFileSync(sidecar) : null;
  evidenceExtra = { commit, independent: { changedFiles: independent.changedFiles, diffSha256: independent.diffSha256, entries: independent.entries },
    recordSource: { ...record.source, changes: undefined, changeCount: record.source?.changes?.length }, keptBytes: kept?.length ?? null, keptSha256: kept ? sha256(kept) : null, recordCliOutput: recorded.stdout.trim().slice(0, 400) };

  check("commit", () => record.source.commit === commit && independent.commit === commit);
  check("count", () => record.source.changedFiles === independent.changedFiles && record.source.changes.length === independent.changedFiles);
  check("hash", () => record.source.diffSha256 === independent.diffSha256);
  check("kept", () => kept !== null && sha256(kept) === record.source.diffSha256);
  check("paths", () => {
    const want = independent.entries.map((e) => `${e.code}|${e.path}`).sort(), got = record.source.changes.map((e) => `${e.status}|${e.path}`).sort();
    return { ok: JSON.stringify(want) === JSON.stringify(got), want, got };
  });
  check("diff", () => kept !== null && Buffer.compare(kept.subarray(0, record.source.trackedDiffBytes), ownDiff) === 0 && record.source.trackedDiffBytes === ownDiff.length);
  const verified = node(s1, "scripts/build-identity.mjs", "verify", to, "--out", "out");
  check("verify", () => { const out = JSON.parse(verified.stdout); return { ok: verified.status === 0 && out.identical === true && out.changes === "matches", exit: verified.status, changes: out.changes }; });

  // ---- a clean clone of the recorded commit plus the kept changes
  const s2 = join(base, "clone2");
  git(base, "clone", "-q", "-c", "core.autocrlf=false", s1, s2); git(s2, "config", "user.email", "z01@example.invalid"); git(s2, "config", "user.name", "Z01");
  write(s2, "out/static/index.html", "<html>synthetic</html>"); write(s2, "out/static/app.js", "console.log('synthetic')");
  const cleanTo = join(base, "record-clean", "build-identity.json"); mkdirSync(join(base, "record-clean"), { recursive: true });
  const cleanRun = node(s2, "scripts/build-identity.mjs", "record", "--out", "out", "--to", cleanTo);
  check("clean", () => {
    const r = JSON.parse(readFileSync(cleanTo, "utf8"));
    return { ok: cleanRun.status === 0 && r.source.commit === commit && r.source.changedFiles === 0 && r.source.diffSha256 === null && r.source.changes.length === 0 && !existsSync(join(base, "record-clean", "build-identity.changes")) };
  });
  let rebuilt = null;
  check("rebuilt", () => {
    if (!kept) throw new Error("there is no changes file to rebuild from");
    const patch = join(base, "kept-diff.patch");
    writeFileSync(patch, kept.subarray(0, record.source.trackedDiffBytes));
    if (record.source.trackedDiffBytes) git(s2, "apply", "--index", "--binary", patch);
    let cursor = record.source.trackedDiffBytes;
    for (const entry of record.source.changes.filter((e) => e.status === "??").sort((a, b) => (a.path < b.path ? -1 : 1))) {
      const marker = Buffer.from(`\nuntracked ${entry.path}\n`);
      if (Buffer.compare(kept.subarray(cursor, cursor + marker.length), marker) !== 0) throw new Error("the changes file does not hold the expected untracked entry for " + entry.path);
      cursor += marker.length;
      write(s2, entry.path, kept.subarray(cursor, cursor + entry.bytes)); cursor += entry.bytes;
    }
    if (cursor !== kept.length) throw new Error(`the changes file has ${kept.length - cursor} bytes the record does not account for`);
    rebuilt = measureTree(s2);
    return { ok: rebuilt.commit === commit && rebuilt.changedFiles === record.source.changedFiles && rebuilt.diffSha256 === record.source.diffSha256, rebuilt: { changedFiles: rebuilt.changedFiles, diffSha256: rebuilt.diffSha256 } };
  });
  check("files", () => {
    const problems = [];
    for (const e of independent.entries) {
      const a = join(s1, e.path), b = join(s2, e.path), deleted = e.code.includes("D");
      if (deleted) { if (existsSync(a) || existsSync(b)) problems.push("deleted file still present: " + e.path); continue; }
      if (!existsSync(a) || !existsSync(b) || Buffer.compare(readFileSync(a), readFileSync(b)) !== 0) problems.push("differs: " + e.path);
    }
    if (existsSync(join(s2, "fixtures/c.txt"))) problems.push("the rename's old path is still present");
    return { ok: problems.length === 0, problems };
  });
  // tamper last: one changed byte in the kept changes
  if (kept) {
    const bad = Buffer.from(kept); bad[bad.length - 3] ^= 1; writeFileSync(sidecar, bad);
    const tampered = node(s1, "scripts/build-identity.mjs", "verify", to, "--out", "out");
    writeFileSync(sidecar, kept);
    check("tamper", () => { const out = JSON.parse(tampered.stdout); return { ok: tampered.status === 1 && out.changes === "mismatch", exit: tampered.status, changes: out.changes }; });
  } else check("tamper", () => { throw new Error("there is no changes file to tamper with"); });
} catch (error) {
  checks.push({ id: "run", name: "the run itself", ok: false, error: String(error?.stack ?? error).split("\n").slice(0, 3).join(" | ").slice(0, 400) });
} finally {
  for (const [file, o] of originals) { writeFileSync(o.path, o.bytes); evidenceExtra.restored = { [file]: ownGit("hash-object", file) === o.blob && ownGit("diff", "--stat", "--", file) === "" }; }
  if (!process.env.Z01_KEEP) rmSync(base, { recursive: true, force: true });
}

const failed = checks.filter((c) => !c.ok).map((c) => c.id);
const expectedRed = brk ? brk.red.map((name) => Object.keys(C).find((k) => C[k] === name)) : [];
const exact = failed.length === expectedRed.length && expectedRed.every((id) => failed.includes(id));
const evidence = {
  schema: "xray.z01.roundtrip/v1", mode: brk ? "red" : "green", break: redArg || null, breakWhy: brk?.why ?? null, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: ownGit("rev-parse", "HEAD"), changes: ownGit("status", "--porcelain", "--", ...SCRIPTS) },
  ...evidenceExtra, checks, failed, expectedRed, result: brk ? (exact && evidenceExtra.restored?.[brk.file] ? "RED AS EXPECTED" : "UNEXPECTED") : (failed.length ? "FAIL" : "PASS"),
};
const outFile = join(packageDir, "tools", `z01-roundtrip${brk ? "-red-" + redArg : ""}.json`);
writeFileSync(outFile, JSON.stringify(evidence, null, 2) + "\n");
for (const c of checks) console.log(`${c.ok ? "ok  " : "RED "} ${c.id.padEnd(8)} ${c.name}${c.error ? "  -- " + c.error : ""}`);
console.log(`${evidence.result}: failed [${failed.join(", ")}]${brk ? `; expected [${expectedRed.join(", ")}]; restored: ${JSON.stringify(evidenceExtra.restored)}` : ""} -> ${outFile}`);
process.exitCode = brk ? (evidence.result === "RED AS EXPECTED" ? 0 : 1) : (failed.length ? 1 : 0);
