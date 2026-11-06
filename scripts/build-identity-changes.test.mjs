// Z-01: the build record keeps the dirty diff itself, not only a fingerprint of it.
//
// A record that says "2 changed files, SHA-256 x" tells a reader THAT the tree was dirty but not which files, and once the tree is cleaned or
// committed the hash points at nothing. These tests hold the record to: the changed paths named with their git status, and the exact bytes the
// hash covers kept beside the record, so the hash can be re-derived and the changes read back.
//
// Written before the code: run against the unchanged scripts they fail (sourceChanges and the record's `changes` do not exist yet).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import * as sourceIdentityModule from "./source-identity.mjs";
import * as buildIdentityModule from "./build-identity.mjs";

const recordDirs = [];
const recordDir = () => { const dir = mkdtempSync(join(tmpdir(), "z01-record-")); recordDirs.push(dir); return dir; };
after(() => { for (const dir of recordDirs) rmSync(dir, { recursive: true, force: true }); });
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function scratchRepo() {
  const root = mkdtempSync(join(tmpdir(), "z01-changes-"));
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: ["ignore", "pipe", "ignore"] });
  git("init", "-q"); git("config", "user.email", "z01@example.invalid"); git("config", "user.name", "Z01"); git("config", "core.autocrlf", "false");
  writeFileSync(join(root, "a.txt"), "one\n"); writeFileSync(join(root, "b.txt"), "bee\n"); writeFileSync(join(root, "c.txt"), "sea\n");
  writeFileSync(join(root, ".gitignore"), "out/\n");
  git("add", "a.txt", "b.txt", "c.txt", ".gitignore"); git("commit", "-q", "-m", "first");
  const out = join(root, "out");
  mkdirSync(join(out, "static"), { recursive: true });
  writeFileSync(join(out, "static", "index.html"), "<html></html>");
  return { root, git, out };
}
const dirty = ({ root, git }) => {
  writeFileSync(join(root, "a.txt"), "two\n");                 // modified, not staged
  writeFileSync(join(root, "new.txt"), "untracked body\n");    // untracked
  rmSync(join(root, "b.txt"));                                 // deleted, not staged
  git("mv", "c.txt", "d.txt");                                 // renamed, staged
  writeFileSync(join(root, "e.txt"), "staged new\n"); git("add", "e.txt"); // added, staged
};

test("Z-01 a clean tree's record names no changes and has no changes file", () => {
  const repo = scratchRepo();
  try {
    const made = buildIdentityModule.recordBuild(repo.root, repo.out);
    assert.deepEqual(made.record.source.changes, []);
    assert.equal(made.record.source.changesFile, undefined);
    assert.equal(made.changesBytes, null);
    assert.equal(made.record.source.diffSha256, null);
    assert.equal(buildIdentityModule.checkChangesFile(made.record, repo.root).status, "clean");
  } finally { rmSync(repo.root, { recursive: true, force: true }); }
});

test("Z-01 a dirty tree's record names every changed path with its git status", () => {
  const repo = scratchRepo();
  try {
    dirty(repo);
    const { record } = buildIdentityModule.recordBuild(repo.root, repo.out);
    const byPath = Object.fromEntries(record.source.changes.map((c) => [c.path, c]));
    assert.equal(record.source.changedFiles, 5);
    assert.deepEqual(Object.keys(byPath).sort(), ["a.txt", "b.txt", "d.txt", "e.txt", "new.txt"]);
    assert.equal(byPath["a.txt"].status, " M");
    assert.equal(byPath["b.txt"].status, " D");
    assert.equal(byPath["d.txt"].status, "R ");
    assert.equal(byPath["d.txt"].from, "c.txt", "a rename names where the file came from");
    assert.equal(byPath["e.txt"].status, "A ");
    assert.equal(byPath["new.txt"].status, "??");
    assert.equal(byPath["new.txt"].bytes, Buffer.byteLength("untracked body\n"), "an untracked file records how many bytes of it the hash covers");
    assert.equal(record.source.changes.length, record.source.changedFiles, "the list and the count agree");
  } finally { rmSync(repo.root, { recursive: true, force: true }); }
});

test("Z-01 the changes bytes hash to the recorded diff SHA-256 and hold the diff and each untracked file", () => {
  const repo = scratchRepo();
  try {
    dirty(repo);
    const identity = sourceIdentityModule.sourceIdentity(repo.root);
    const { record, changesBytes } = buildIdentityModule.recordBuild(repo.root, repo.out);
    assert.ok(Buffer.isBuffer(changesBytes));
    assert.equal(sha256(changesBytes), record.source.diffSha256, "the kept bytes are exactly what the hash covers");
    assert.equal(record.source.diffSha256, identity.diffSha256, "and it is the same hash the build was handed");
    const text = changesBytes.toString("utf8");
    assert.match(text, /-one\n\+two\n/, "the tracked change is in the bytes");
    assert.ok(text.includes("\nuntracked new.txt\nuntracked body\n"), "the untracked file's path and bytes are in the bytes");
    assert.equal(record.source.trackedDiffBytes + 1 + "untracked new.txt\n".length + Buffer.byteLength("untracked body\n"), changesBytes.length, "the split between the diff and the untracked files is recorded");
  } finally { rmSync(repo.root, { recursive: true, force: true }); }
});

test("Z-01 writing a record puts the changes file beside it, and the file is checked against the record", () => {
  const repo = scratchRepo();
  try {
    dirty(repo);
    const dir = recordDir(), to = join(dir, "build-identity.json");
    const written = buildIdentityModule.writeBuildRecord(repo.root, repo.out, to);
    assert.equal(written.record.source.changesFile, "build-identity.changes");
    const changesPath = join(dir, "build-identity.changes");
    assert.ok(existsSync(changesPath));
    const record = JSON.parse(readFileSync(to, "utf8"));
    assert.equal(sha256(readFileSync(changesPath)), record.source.diffSha256);
    assert.deepEqual(buildIdentityModule.checkChangesFile(record, dir), { status: "matches", sha256: record.source.diffSha256 });
    // the kept changes are tampered with: one byte
    const bytes = readFileSync(changesPath); bytes[bytes.length - 2] ^= 1; writeFileSync(changesPath, bytes);
    assert.equal(buildIdentityModule.checkChangesFile(record, dir).status, "mismatch");
    // the kept changes are gone
    rmSync(changesPath);
    assert.equal(buildIdentityModule.checkChangesFile(record, dir).status, "missing");
  } finally { rmSync(repo.root, { recursive: true, force: true }); }
});

test("Z-01 writing a record of a clean tree leaves no changes file behind from an earlier dirty one", () => {
  const repo = scratchRepo();
  try {
    const dir = recordDir(), to = join(dir, "build-identity.json");
    writeFileSync(join(dir, "build-identity.changes"), "stale changes from an earlier build");
    const written = buildIdentityModule.writeBuildRecord(repo.root, repo.out, to);
    assert.equal(written.record.source.changedFiles, 0);
    assert.equal(existsSync(join(dir, "build-identity.changes")), false, "a stale changes file would describe a build it does not belong to");
  } finally { rmSync(repo.root, { recursive: true, force: true }); }
});

test("Z-01 sourceChanges and sourceIdentity read one tree: same commit, count and hash; outside git there is nothing", () => {
  const repo = scratchRepo();
  try {
    dirty(repo);
    const changes = sourceIdentityModule.sourceChanges(repo.root), identity = sourceIdentityModule.sourceIdentity(repo.root);
    assert.deepEqual({ commit: changes.commit, changedFiles: changes.changedFiles, diffSha256: changes.diffSha256 }, identity);
    assert.equal(sourceIdentityModule.sourceChanges(mkdtempSync(join(tmpdir(), "not-git-"))), null);
  } finally { rmSync(repo.root, { recursive: true, force: true }); }
});
