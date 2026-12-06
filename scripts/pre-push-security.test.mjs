import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  parsePushLines,
  scanChangedPathsForForbiddenFiles,
  scanDiffForSecrets,
} from "./pre-push-security.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("pre-push scanner blocks leaked API tokens and private keys without false-positiving benign words", () => {
  const fakeSk = ["sk", "proj", "a1b2c3d4e5f6g7h8i9j0k1l2"].join("-");
  const fakeGhp = ["ghp", "1234567890abcdef1234567890"].join("_");
  const fakeFc = ["fc", "0123456789abcdef0123456789abcdef"].join("-");
  const fakePem = ["-----BEGIN", "PRIVATE KEY-----"].join(" ");

  const badDiff = [
    "+++ b/src/demo.ts",
    `+const a = "${fakeSk}";`,
    `+const b = "${fakeGhp}";`,
    `+const c = "${fakeFc}";`,
    `+${fakePem}`,
  ].join("\n");

  const findings = scanDiffForSecrets(badDiff);
  assert.equal(findings.length, 4);

  // Benign hyphenated identifiers like W-11-risk-register-blocked-mitigation must NOT false-positive
  const cleanDiff = [
    "+++ b/proof/growth/sample.json",
    '+  "id": "W-11-risk-register-blocked-mitigation",',
    '+  "note": "desk-height-adjustment-check-2026"',
  ].join("\n");
  assert.deepEqual(scanDiffForSecrets(cleanDiff), []);
});

test("pre-push scanner blocks .env and private key files while allowing .env.example", () => {
  const bad = scanChangedPathsForForbiddenFiles([
    ".env",
    ".env.local",
    "certs/signing.pem",
    "src/lib/workspaceAccounts.server.ts",
    ".env.example",
  ]);
  assert.deepEqual(
    bad.map((f) => f.file),
    [".env", ".env.local", "certs/signing.pem"],
  );
});

test("parsePushLines skips delete-only zero SHA refs", () => {
  const parsed = parsePushLines(
    `refs/heads/old ${"0".repeat(40)} refs/heads/old ${"a".repeat(40)}\nrefs/heads/feat ${"b".repeat(40)} refs/heads/feat ${"c".repeat(40)}\n`,
  );
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].localRef, "refs/heads/feat");
});

test(".githooks/pre-push uses LF endings, blocks direct push to main, and passes on current feature commit", () => {
  const hookBytes = fs.readFileSync(path.join(repoRoot, ".githooks", "pre-push"), "utf8");
  assert.equal(hookBytes.includes("\r\n"), false, ".githooks/pre-push must use LF line endings for Git Bash");

  const headSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
  const prevSha = execFileSync("git", ["rev-parse", "HEAD~1"], { cwd: repoRoot, encoding: "utf8" }).trim();

  // Locate Git Bash sh.exe on Windows or sh on POSIX
  const shCandidates = [
    "C:\\Program Files\\Git\\bin\\sh.exe",
    "C:\\Program Files\\Git\\usr\\bin\\sh.exe",
    "sh",
  ];
  const shExe = shCandidates.find((c) => c === "sh" || fs.existsSync(c));
  assert.ok(shExe, "Git sh executable must be available");

  // 1. Direct push to main MUST be blocked
  const mainRun = spawnSync(shExe, [".githooks/pre-push"], {
    cwd: repoRoot,
    input: `refs/heads/main ${headSha} refs/heads/main ${prevSha}\n`,
    encoding: "utf8",
  });
  assert.notEqual(mainRun.status, 0, "Direct push to main must exit non-zero");
  assert.match(mainRun.stdout + mainRun.stderr, /Refusing direct push to main/i);

  // 2. Clean feature-branch push passes all 3 security checks
  const featRun = spawnSync(shExe, [".githooks/pre-push"], {
    cwd: repoRoot,
    input: `refs/heads/feature/p09-local-queue-dec04 ${headSha} refs/heads/feature/p09-local-queue-dec04 ${prevSha}\n`,
    encoding: "utf8",
  });
  assert.equal(featRun.status, 0, `Feature branch pre-push failed:\n${featRun.stdout}\n${featRun.stderr}`);
  assert.match(featRun.stdout, /pre-push security checks passed/i);
});
