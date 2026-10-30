import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import {
  APP_ENV_REL_PATH,
  mergeAppEnv,
  parseAppEnv,
  projectRoot,
  readAppEnv,
} from "./with-app-env.mjs";

const execFileAsync = promisify(execFile);
const WRAPPER = join(projectRoot(), "scripts/with-app-env.mjs");
const PRINT_FLAG = "process.stdout.write(String(process.env.VITE_AUTH_ENABLED));";

function makeWorkspace(appEnvJson) {
  const root = mkdtempSync(join(tmpdir(), "app-env-"));
  if (appEnvJson !== undefined) {
    mkdirSync(join(root, ".grok"), { recursive: true });
    writeFileSync(join(root, APP_ENV_REL_PATH), appEnvJson);
  }
  return root;
}

/**
 * Whether this OS identity lets an unprivileged process create symlinks.
 * Windows without Developer Mode denies `symlinkSync` with EPERM; the symlink
 * test is about `process.argv[1]` being realpathname-compared, not about
 * symlink privileges, so probe once in a temp dir and let callers skip
 * cleanly when the OS refuses rather than failing the suite.
 */
let symlinksPermitted;
function canCreateSymlinks() {
  if (symlinksPermitted === undefined) {
    const dir = mkdtempSync(join(tmpdir(), "app-env-link-probe-"));
    try {
      symlinkSync(dir, join(dir, "probe"), "dir");
      symlinksPermitted = true;
    } catch {
      symlinksPermitted = false;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return symlinksPermitted;
}

const SYMLINK_SKIP_REASON =
  "this OS denies symlink creation to unprivileged processes (EPERM)";

test("keeps VITE_-prefixed string entries", () => {
  assert.deepEqual(parseAppEnv('{"VITE_AUTH_ENABLED":"false"}'), {
    VITE_AUTH_ENABLED: "false",
  });
});

test("drops non-VITE keys, non-string values and malformed documents", () => {
  assert.deepEqual(parseAppEnv('{"DATABASE_URL":"postgres://x","VITE_N":1,"VITE_OK":"y"}'), {
    VITE_OK: "y",
  });
  assert.deepEqual(parseAppEnv("not json"), {});
  assert.deepEqual(parseAppEnv('["VITE_AUTH_ENABLED"]'), {});
  assert.deepEqual(parseAppEnv("null"), {});
});

test("a missing app-env.json is a clean no-op", () => {
  assert.deepEqual(readAppEnv(makeWorkspace()), {});
});

test("reads the app env from a workspace", () => {
  const root = makeWorkspace('{"VITE_AUTH_ENABLED":"false"}');
  assert.deepEqual(readAppEnv(root), { VITE_AUTH_ENABLED: "false" });
});

test("an explicit process-env override wins over the file", () => {
  const merged = mergeAppEnv(
    { VITE_AUTH_ENABLED: "false" },
    { VITE_AUTH_ENABLED: "true", PATH: "/usr/bin" },
  );
  assert.equal(merged.VITE_AUTH_ENABLED, "true");
  assert.equal(merged.PATH, "/usr/bin");
});

test("the template ships auth off", () => {
  assert.deepEqual(readAppEnv(projectRoot()), { VITE_AUTH_ENABLED: "false" });
});

test("vite loadEnv resolves the wrapped value", () => {
  // What `import.meta.env.VITE_AUTH_ENABLED` becomes: loadEnv prefix-matches
  // process.env, so the wrapper's merge has to land before Vite starts.
  // Do not `import { loadEnv } from "vite"` here — Vite 8 loads rolldown
  // native bindings that SIGSEGV the test worker under qemu-user.
  const root = makeWorkspace('{"VITE_AUTH_ENABLED":"false"}');
  const merged = mergeAppEnv(readAppEnv(root), { PATH: "/usr/bin" });
  assert.equal(merged.VITE_AUTH_ENABLED, "false");
});

test("the wrapped command runs with the app env applied", async () => {
  const { stdout } = await execFileAsync(process.execPath, [
    WRAPPER,
    process.execPath,
    "-e",
    PRINT_FLAG,
  ]);
  assert.equal(stdout, "false");
});

test("the wrapped command sees an explicit override, not the file value", async () => {
  const { stdout } = await execFileAsync(
    process.execPath,
    [WRAPPER, process.execPath, "-e", PRINT_FLAG],
    { env: { ...process.env, VITE_AUTH_ENABLED: "true" } },
  );
  assert.equal(stdout, "true");
});

test("the wrapper propagates the command's exit code", async () => {
  await assert.rejects(
    execFileAsync(process.execPath, [WRAPPER, process.execPath, "-e", "process.exit(3)"]),
    (err) => err.code === 3,
  );
});

test("a signal-killed command is never reported as success", async () => {
  // The wrapper's own SIGTERM handler must not swallow the re-raised signal:
  // a cancelled build reporting exit 0 is a silently passing gate.
  await assert.rejects(
    execFileAsync(process.execPath, [
      WRAPPER,
      process.execPath,
      "-e",
      "process.kill(process.pid, 'SIGTERM');setTimeout(() => {}, 1000);",
    ]),
    (err) => err.signal === "SIGTERM" || err.code !== 0,
  );
});

test("the CLI still runs when invoked through a symlinked path", {
  skip: canCreateSymlinks() ? false : SYMLINK_SKIP_REASON,
}, async () => {
  // node realpaths import.meta.url but not process.argv[1], so a raw comparison
  // turns the wrapper into a no-op that exits 0 without starting anything.
  const link = join(mkdtempSync(join(tmpdir(), "app-env-link-")), "scripts");
  symlinkSync(join(projectRoot(), "scripts"), link, process.platform === "win32" ? "junction" : "dir");
  const { stdout } = await execFileAsync(process.execPath, [
    join(link, "with-app-env.mjs"),
    process.execPath,
    "-e",
    PRINT_FLAG,
  ]);
  assert.equal(stdout, "false");
});

// ---------------------------------------------------------------- Z-01 and Q-11: source identity and build identity
import { execFileSync } from "node:child_process";
import { readFileSync as readFileSyncZ01 } from "node:fs";
import { sourceIdentity, sourceIdentityEnv } from "./source-identity.mjs";
import { artifactHashes, artifactsDigest, compareToRecord, recordIdentity } from "./build-identity.mjs";

function gitRepo() {
  const root = mkdtempSync(join(tmpdir(), "source-identity-"));
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: ["ignore", "pipe", "ignore"] });
  git("init", "-q"); git("config", "user.email", "z01@example.invalid"); git("config", "user.name", "Z01"); git("config", "core.autocrlf", "false");
  writeFileSync(join(root, "a.txt"), "one\n"); writeFileSync(join(root, ".gitignore"), "out/\n");
  git("add", "a.txt", ".gitignore"); git("commit", "-q", "-m", "first");
  return { root, git };
}

test("Z-01 a clean tree is its commit; any uncommitted change, tracked or not, gives a changes hash that names it", () => {
  const { root, git } = gitRepo();
  try {
    const commit = git("rev-parse", "HEAD").toString().trim();
    assert.deepEqual(sourceIdentity(root), { commit, changedFiles: 0, diffSha256: null });
    writeFileSync(join(root, "a.txt"), "two\n");
    const edited = sourceIdentity(root);
    assert.equal(edited.commit, commit); assert.equal(edited.changedFiles, 1); assert.match(edited.diffSha256, /^[0-9a-f]{64}$/);
    writeFileSync(join(root, "a.txt"), "three\n");
    assert.notEqual(sourceIdentity(root).diffSha256, edited.diffSha256, "a different change gives a different hash");
    writeFileSync(join(root, "a.txt"), "two\n");
    assert.equal(sourceIdentity(root).diffSha256, edited.diffSha256, "the same change gives the same hash");
    writeFileSync(join(root, "new.txt"), "untracked\n");
    const withNew = sourceIdentity(root);
    assert.equal(withNew.changedFiles, 2); assert.notEqual(withNew.diffSha256, edited.diffSha256, "an untracked file counts");
    mkdirSync(join(root, "out")); writeFileSync(join(root, "out", "bundle.js"), "x");
    assert.deepEqual(sourceIdentity(root), withNew, "ignored build output is not source");
    assert.deepEqual(sourceIdentityEnv(withNew), { VITE_XRAY_SOURCE_COMMIT: commit, VITE_XRAY_SOURCE_CHANGED_FILES: "2", VITE_XRAY_SOURCE_DIFF_SHA256: withNew.diffSha256 });
    assert.equal(sourceIdentity(mkdtempSync(join(tmpdir(), "not-git-"))), null, "outside a git tree there is no identity");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Z-01 the wrapper hands the source identity to the build as VITE_ variables, and an explicit value still wins", async () => {
  const print = "process.stdout.write(JSON.stringify({ c: process.env.VITE_XRAY_SOURCE_COMMIT, n: process.env.VITE_XRAY_SOURCE_CHANGED_FILES }));";
  const { stdout } = await execFileAsync(process.execPath, [WRAPPER, process.execPath, "-e", print], { cwd: projectRoot() });
  const seen = JSON.parse(stdout), expected = sourceIdentity(projectRoot());
  assert.equal(seen.c, expected.commit);
  assert.equal(seen.n, String(expected.changedFiles));
  const override = await execFileAsync(process.execPath, [WRAPPER, process.execPath, "-e", print], { cwd: projectRoot(), env: { ...process.env, VITE_XRAY_SOURCE_COMMIT: "f".repeat(40) } });
  assert.equal(JSON.parse(override.stdout).c, "f".repeat(40));
});

test("Q-11 a build record lists every artifact with its SHA-256, and a rebuild is compared file by file", () => {
  const { root } = gitRepo();
  try {
    const out = join(root, "out");
    mkdirSync(join(out, "static", "assets"), { recursive: true });
    writeFileSync(join(out, "static", "index.html"), "<html></html>"); writeFileSync(join(out, "static", "assets", "app.js"), "console.log(1)");
    const record = recordIdentity(root, out);
    assert.equal(record.files, 2);
    assert.deepEqual(record.artifacts.map((a) => a.path), ["static/assets/app.js", "static/index.html"]);
    assert.equal(record.artifactsSha256, artifactsDigest(artifactHashes(out)));
    assert.equal(record.source.changedFiles, 0, "build output is ignored, so the source is still clean");
    assert.deepEqual(compareToRecord(record, out), { identical: true, missing: [], extra: [], changed: [], artifactsSha256: record.artifactsSha256 });
    writeFileSync(join(out, "static", "assets", "app.js"), "console.log(2)");
    writeFileSync(join(out, "static", "extra.js"), "x");
    rmSync(join(out, "static", "index.html"));
    const diff = compareToRecord(record, out);
    assert.equal(diff.identical, false);
    assert.deepEqual([diff.changed, diff.extra, diff.missing], [["static/assets/app.js"], ["static/extra.js"], ["static/index.html"]]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("Q-11 the time a build ran (nitro.json date) is named in the record and left out of the hash; any other change still counts", () => {
  const { root } = gitRepo();
  try {
    const out = join(root, "out");
    mkdirSync(join(out, "static"), { recursive: true });
    writeFileSync(join(out, "static", "index.html"), "<html></html>");
    const nitro = (date, preset = "vercel") => JSON.stringify({ date, preset, framework: { name: "nitro" } }, null, 2) + "\n";
    writeFileSync(join(out, "nitro.json"), nitro("2026-10-29T12:08:16.093Z"));
    const record = recordIdentity(root, out);
    assert.deepEqual(record.buildTimeFields, { "nitro.json": ["date"] }, "the record says what it leaves out");
    const entry = record.artifacts.find((a) => a.path === "nitro.json");
    assert.deepEqual(entry.leftOut, ["date"]);
    writeFileSync(join(out, "nitro.json"), nitro("2026-10-29T13:24:24.506Z"));
    assert.equal(compareToRecord(record, out).identical, true, "a rebuild an hour later is the same build");
    writeFileSync(join(out, "nitro.json"), nitro("2026-10-29T13:24:24.506Z", "node-server"));
    assert.deepEqual(compareToRecord(record, out).changed, ["nitro.json"], "a different preset is a different build");
    writeFileSync(join(out, "nitro.json"), "{ not json");
    assert.deepEqual(compareToRecord(record, out).changed, ["nitro.json"], "a file that is not JSON is hashed whole, and differs");
  } finally { rmSync(root, { recursive: true, force: true }); }
});
