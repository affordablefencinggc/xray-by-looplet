import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const gateDir = import.meta.dirname;
const repoRoot = resolve(gateDir, "..", "..", "..", "..");
mkdirSync(gateDir, { recursive: true });
const planningFiles = execFileSync("git", ["ls-files", "planning/*.test.mjs", "planning/**/*.test.mjs"], { cwd: repoRoot, encoding: "utf8" }).split(/\r?\n/).filter(Boolean);
const commands = [
  { name: "source-tests", command: "node scripts/run-src-tests.mjs", required: true },
  { name: "typecheck", command: "npx tsc --noEmit", required: true },
  { name: "build", command: "npm run build", required: true },
  { name: "planning", command: "node --test " + planningFiles.join(" "), required: true },
  { name: "proof-expiry-default", command: "node scripts/proof-expiry.mjs", required: false },
  { name: "proof-expiry-register", command: "node scripts/proof-expiry.mjs --register", required: false }
];
const results = [];
for (const item of commands) {
  const startedAt = new Date().toISOString();
  const run = spawnSync(item.command, [], { cwd: repoRoot, encoding: "utf8", shell: true, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  const stdout = run.stdout ?? "";
  const stderr = run.stderr ?? "";
  const exitCode = typeof run.status === "number" ? run.status : 1;
  const log = [
    "command: " + item.command,
    "started_at: " + startedAt,
    "exit_code: " + exitCode,
    "",
    stdout,
    stderr ? "\nSTDERR\n" + stderr : ""
  ].join("\n");
  writeFileSync(join(gateDir, item.name + ".log"), log, "utf8");
  results.push({ name: item.name, command: item.command, exitCode, required: item.required, error: run.error ? run.error.message : null });
  console.log(item.name + " exit " + exitCode + (run.error ? " (" + run.error.message + ")" : ""));
}
const summary = { sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim(), planningFiles, results };
writeFileSync(join(gateDir, "summary.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
if (results.some(result => result.required && result.exitCode !== 0)) process.exit(1);
