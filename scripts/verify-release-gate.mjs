#!/usr/bin/env node
/**
 * #46 One-command Pre-Release Gate for X-Ray by Looplet.
 * Executes all canonical verification checks sequentially and writes a
 * SHA-256 checksummed JSON receipt to `proof/growth/release-gate-receipt.json`
 * (or `--out <path>`).
 *
 * Usage:
 *   node scripts/verify-release-gate.mjs
 *   node scripts/verify-release-gate.mjs --out proof/growth/release-gate-receipt.json
 *   node scripts/verify-release-gate.mjs --restart-preview
 */
import { createHash } from "node:crypto";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  runPrePushSecurityCheck,
  scanChangedPathsForForbiddenFiles,
  scanDiffForSecrets,
} from "./pre-push-security.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

function parseArgs(argv) {
  let outPath = path.join(REPO_ROOT, "proof", "growth", "release-gate-receipt.json");
  let restartPreview = false;
  let keepPreview = true;
  let previewPort = Number(process.env.PREVIEW_PORT || 8080);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--out" && argv[i + 1]) {
      outPath = path.resolve(REPO_ROOT, argv[i + 1]);
      i += 1;
    } else if (arg === "--restart-preview") {
      restartPreview = true;
    } else if (arg === "--no-keep-preview") {
      keepPreview = false;
    } else if (arg === "--port" && argv[i + 1]) {
      previewPort = Number(argv[i + 1]) || 8080;
      i += 1;
    }
  }
  return { outPath, restartPreview, keepPreview, previewPort };
}

function runGit(args) {
  return execFileSync("git", args, {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
}

function runCommandStep(label, command, args, options = {}) {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const env = { ...process.env, ...(options.env ?? {}) };
  if (options.unsetEnv) {
    for (const k of options.unsetEnv) delete env[k];
  }
  const useShell = Boolean(options.shell ?? (process.platform === "win32" && /\.(cmd|bat)$/i.test(command)));
  console.log(`\n=== [Gate Step] ${label} ===`);
  const res = spawnSync(command, args, {
    cwd: REPO_ROOT,
    env,
    encoding: "utf8",
    shell: useShell,
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  const durationMs = Date.now() - t0;
  const stdout = res.stdout ?? "";
  const stderr = res.stderr ?? "";
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
  if (res.error) console.error(res.error);

  const ok = res.status === 0 && !res.error;
  const tail = (stdout + "\n" + stderr)
    .trim()
    .split(/\r?\n/)
    .slice(-12)
    .join("\n");
  return {
    name: label,
    ok,
    status: res.status ?? (res.error ? 1 : 0),
    startedAt,
    durationMs,
    summary: tail,
  };
}

function resolveSecurityPushLine() {
  const branch = runGit(["rev-parse", "--abbrev-ref", "HEAD"]).trim() || "HEAD";
  const headSha = runGit(["rev-parse", "HEAD"]).trim();
  const candidates = [
    ["merge-base", "HEAD", `origin/${branch}`],
    ["merge-base", "HEAD", "origin/main"],
    ["merge-base", "HEAD", "main"],
    ["rev-parse", "HEAD~1"],
  ];
  let baseSha = "";
  for (const args of candidates) {
    try {
      const candidate = runGit(args).trim();
      if (candidate && /^[0-9a-f]{40}$/i.test(candidate) && candidate !== headSha) {
        baseSha = candidate;
        break;
      }
    } catch {
      // try next candidate
    }
  }
  if (!baseSha) {
    baseSha = "0".repeat(40);
  }
  const ref = branch === "HEAD" ? "refs/heads/detached" : `refs/heads/${branch}`;
  return {
    branch,
    headSha,
    baseSha,
    pushLine: `${ref} ${headSha} ${ref} ${baseSha}\n`,
  };
}

function runSecurityGateStep() {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  console.log("\n=== [Gate Step] 6. Pre-push security & working-tree secret scan ===");

  const { branch, headSha, baseSha, pushLine } = resolveSecurityPushLine();
  const commitScan = runPrePushSecurityCheck({ pushLines: pushLine, cwd: REPO_ROOT });

  if (commitScan.checkedRefs <= 0) {
    return {
      name: "6. Pre-push security & working-tree secret scan",
      ok: false,
      status: 1,
      startedAt,
      durationMs: Date.now() - t0,
      summary: `checkedRefs was ${commitScan.checkedRefs} (expected > 0).`,
    };
  }

  // Also scan staged, unstaged, and untracked working-tree changes
  const stagedPaths = runGit(["diff", "--cached", "--name-only", "--diff-filter=AM"])
    .split(/\r?\n/)
    .filter(Boolean);
  const unstagedPaths = runGit(["diff", "--name-only", "--diff-filter=AM"])
    .split(/\r?\n/)
    .filter(Boolean);
  const untrackedPaths = runGit(["ls-files", "--others", "--exclude-standard"])
    .split(/\r?\n/)
    .filter(Boolean);

  const allDirtyPaths = [...new Set([...stagedPaths, ...unstagedPaths, ...untrackedPaths])];
  const workingForbidden = scanChangedPathsForForbiddenFiles(allDirtyPaths);

  const stagedDiff = runGit([
    "diff",
    "--cached",
    "--unified=0",
    "--",
    ".",
    ":!*.png",
    ":!*.jpg",
    ":!*.pdf",
    ":!*.zip",
  ]);
  const unstagedDiff = runGit([
    "diff",
    "--unified=0",
    "--",
    ".",
    ":!*.png",
    ":!*.jpg",
    ":!*.pdf",
    ":!*.zip",
  ]);

  let untrackedSyntheticDiff = "";
  for (const relPath of untrackedPaths) {
    if (/\.(png|jpg|jpeg|webp|pdf|zip|woff2?|ttf|wasm|bin|exe|dll|pyd)$/i.test(relPath)) continue;
    const absPath = path.join(REPO_ROOT, relPath);
    try {
      const stat = fs.statSync(absPath);
      if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;
      const content = fs.readFileSync(absPath, "utf8");
      const lines = content
        .split(/\r?\n/)
        .map((line) => `+${line}`)
        .join("\n");
      untrackedSyntheticDiff += `+++ b/${relPath.replaceAll("\\", "/")}\n${lines}\n`;
    } catch {
      // ignore unreadable or binary files
    }
  }

  const workingSecrets = [
    ...scanDiffForSecrets(stagedDiff),
    ...scanDiffForSecrets(unstagedDiff),
    ...scanDiffForSecrets(untrackedSyntheticDiff),
  ];

  const forbiddenFiles = [...commitScan.forbiddenFiles, ...workingForbidden];
  const secretFindings = [...commitScan.secretFindings, ...workingSecrets];
  const ok = commitScan.ok && forbiddenFiles.length === 0 && secretFindings.length === 0;

  for (const f of forbiddenFiles) {
    console.error(`  [FORBIDDEN FILE] ${f.file} (${f.label})`);
  }
  for (const s of secretFindings) {
    console.error(`  [SECRET MATCH] ${s.file}: ${s.label}`);
  }
  const msg = ok
    ? `Security scan passed: branch=${branch}, checkedRefs=${commitScan.checkedRefs}, head=${headSha.slice(0, 9)}, base=${baseSha.slice(0, 9)}, dirtyFilesScanned=${allDirtyPaths.length}, findings=0.`
    : `Security scan failed: ${forbiddenFiles.length} forbidden file(s), ${secretFindings.length} secret match(es).`;
  console.log(msg);

  return {
    name: "6. Pre-push security & working-tree secret scan",
    ok,
    status: ok ? 0 : 1,
    startedAt,
    durationMs: Date.now() - t0,
    checkedRefs: commitScan.checkedRefs,
    dirtyFilesScanned: allDirtyPaths.length,
    forbiddenFiles,
    secretFindings,
    summary: msg,
  };
}

function probeHealth(port) {
  return new Promise((resolve) => {
    const req = http.request(
      { host: "127.0.0.1", port, path: "/api/health", method: "GET", timeout: 2500 },
      (res) => {
        res.resume();
        resolve((res.statusCode ?? 500) < 500);
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.on("error", () => resolve(false));
    req.end();
  });
}

function stopExistingPreviewOnPort(port) {
  if (process.platform !== "win32") return;
  try {
    const psCmd = `Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $p = Get-CimInstance Win32_Process -Filter ("ProcessId = " + $_.OwningProcess); if ($p -and $p.CommandLine -match 'preview-built\\.mjs') { Stop-Process -Id $_.OwningProcess -Force } }`;
    spawnSync("powershell", ["-NoProfile", "-Command", psCmd], {
      cwd: REPO_ROOT,
      windowsHide: true,
      encoding: "utf8",
    });
  } catch {
    // ignore
  }
}

async function ensurePreviewServer(port, forceRestart, keepRunning) {
  if (forceRestart) {
    stopExistingPreviewOnPort(port);
    await new Promise((r) => setTimeout(r, 400));
  }
  const alreadyUp = await probeHealth(port);
  if (alreadyUp) {
    console.log(`Reusing built preview server on http://127.0.0.1:${port}/`);
    return { startedByGate: false, child: null };
  }

  console.log(`Starting built preview server on http://127.0.0.1:${port}/ ...`);
  const child = spawn(process.execPath, ["scripts/preview-built.mjs", "--no-supervise"], {
    cwd: REPO_ROOT,
    env: { ...process.env, PREVIEW_HOST: "127.0.0.1", PREVIEW_PORT: String(port) },
    detached: keepRunning,
    stdio: keepRunning ? "ignore" : ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  if (keepRunning) {
    child.unref();
  }

  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (await probeHealth(port)) {
      console.log(`Built preview server ready on http://127.0.0.1:${port}/`);
      return { startedByGate: true, child };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Built preview server did not become healthy on http://127.0.0.1:${port}/ within 20s`);
}

async function main() {
  const { outPath, restartPreview, keepPreview, previewPort } = parseArgs(process.argv.slice(2));
  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
  const tscBin = path.join(
    REPO_ROOT,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsc.cmd" : "tsc",
  );
  const pythonCmd = process.env.PYTHON || "python";

  const steps = [];
  const startedAt = new Date().toISOString();
  let previewHandle = null;

  try {
    // 1a. Python tests (facade & landscape studies)
    steps.push(
      runCommandStep(
        "1a. Python tests (xray.test_facade_study, xray.test_study_landscape)",
        pythonCmd,
        ["-B", "-m", "unittest", "-v", "xray.test_facade_study", "xray.test_study_landscape"],
        { env: { PYTHONPATH: path.join(REPO_ROOT, "engine", "python") } },
      ),
    );
    if (!steps.at(-1).ok) throw new Error(`Gate failed at ${steps.at(-1).name}`);

    // 1b. Full Python discovery (including all test_service*.py suites)
    steps.push(
      runCommandStep(
        "1b. Python full test discovery (engine/python/xray)",
        pythonCmd,
        ["-B", "-m", "unittest", "discover", "-s", "engine/python/xray", "-t", "engine/python", "-p", "test_*.py"],
        { env: { PYTHONPATH: path.join(REPO_ROOT, "engine", "python") } },
      ),
    );
    if (!steps.at(-1).ok) throw new Error(`Gate failed at ${steps.at(-1).name}`);

    // 2. npm run test:src
    steps.push(runCommandStep("2. Unit tests (npm run test:src)", npmCmd, ["run", "test:src"]));
    if (!steps.at(-1).ok) throw new Error(`Gate failed at ${steps.at(-1).name}`);

    // 3. tsc --noEmit (with VITE_AUTH_ENABLED unset)
    steps.push(
      runCommandStep("3. Typecheck (tsc --noEmit)", tscBin, ["--noEmit"], {
        unsetEnv: ["VITE_AUTH_ENABLED"],
      }),
    );
    if (!steps.at(-1).ok) throw new Error(`Gate failed at ${steps.at(-1).name}`);

    // 4. Banned dependencies
    steps.push(
      runCommandStep("4. Banned dependencies check", process.execPath, [
        "scripts/check-banned-dependencies.mjs",
      ]),
    );
    if (!steps.at(-1).ok) throw new Error(`Gate failed at ${steps.at(-1).name}`);

    // 5. Build bootstrap integrity
    steps.push(
      runCommandStep("5. Build bootstrap integrity check", process.execPath, [
        "scripts/check-build-bootstrap-integrity.mjs",
      ]),
    );
    if (!steps.at(-1).ok) throw new Error(`Gate failed at ${steps.at(-1).name}`);

    // 6. Pre-push security & working-tree secret scan
    steps.push(runSecurityGateStep());
    if (!steps.at(-1).ok) throw new Error(`Gate failed at ${steps.at(-1).name}`);

    // 7. Production build (VITE_AUTH_ENABLED=false)
    steps.push(
      runCommandStep("7. Production build (VITE_AUTH_ENABLED=false npm run build)", npmCmd, ["run", "build"], {
        env: { VITE_AUTH_ENABLED: "false" },
      }),
    );
    if (!steps.at(-1).ok) throw new Error(`Gate failed at ${steps.at(-1).name}`);

    // 8. Built preview + browser-smoke
    const t0Preview = Date.now();
    // Restart preview after fresh build so 8080 always serves the newly built output
    previewHandle = await ensurePreviewServer(previewPort, restartPreview || true, keepPreview);
    const smokeStep = runCommandStep(
      `8. Built preview browser-smoke (http://127.0.0.1:${previewPort}/)`,
      process.execPath,
      ["scripts/browser-smoke.mjs", `http://127.0.0.1:${previewPort}/`, "screenshots/smoke.png"],
    );
    smokeStep.previewDurationMs = Date.now() - t0Preview;
    steps.push(smokeStep);
    if (!smokeStep.ok) throw new Error(`Gate failed at ${smokeStep.name}`);
  } finally {
    if (previewHandle?.startedByGate && previewHandle.child && !keepPreview) {
      try {
        previewHandle.child.kill("SIGTERM");
      } catch {
        // ignore
      }
    }
  }

  const gitHead = runGit(["rev-parse", "HEAD"]).trim();
  const gitBranch = runGit(["rev-parse", "--abbrev-ref", "HEAD"]).trim();
  const dirtyCount = runGit(["status", "--porcelain"]).split(/\r?\n/).filter(Boolean).length;

  const receiptCore = {
    schema: "xray.release-gate-receipt/v1",
    startedAt,
    completedAt: new Date().toISOString(),
    ok: steps.every((s) => s.ok),
    repoRoot: REPO_ROOT,
    git: { branch: gitBranch, headSha: gitHead, dirtyFiles: dirtyCount },
    previewUrl: `http://127.0.0.1:${previewPort}/`,
    steps,
    checksumAlgorithm: "sha256",
    canonicalPayloadNote: "SHA-256 over JSON.stringify(receipt without receiptSha256)",
  };
  const receiptSha256 = createHash("sha256")
    .update(JSON.stringify(receiptCore))
    .digest("hex");
  const receipt = { ...receiptCore, receiptSha256 };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(receipt, null, 2) + "\n", "utf8");
  console.log(`\nRelease gate receipt written to ${outPath} (sha256: ${receiptSha256})`);
  process.exit(receipt.ok ? 0 : 1);
}

main().catch((err) => {
  console.error("\nRelease gate failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
