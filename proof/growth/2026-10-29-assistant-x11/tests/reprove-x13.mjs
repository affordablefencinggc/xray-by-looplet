// Re-run X-13's own harness, unchanged, on this branch (workPacketRuntime.ts changed for X-11). The harness writes into its own package;
// what it changed is copied into proof/growth/2026-10-29-assistant-reprove-X-13/ and its package is put back, so X-13's tracked evidence
// is never overwritten.
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { startApp } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", "..");
const pkg = "proof/growth/2026-10-22-x13-automation-provenance", harness = pkg + "/browser/x13-automation-provenance.mjs", out = join(root, "proof/growth/2026-10-29-assistant-reprove-X-13");
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout.trim();
const lines = (t) => t.split(/\r?\n/).filter(Boolean);
const untrackedBefore = new Set(lines(git("ls-files", "--others", "--exclude-standard", "--", pkg)));
const app = await startApp({ repoRoot: root });
let result;
try {
  const r = spawnSync(process.execPath, [harness, app.baseUrl], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1500000 });
  result = { row: "X-13", harness, tip: git("rev-parse", "HEAD"), exit: r.status, last: lines((r.stdout ?? "") + (r.stderr ?? "")).slice(-2).join(" | ").slice(0, 600) };
} finally { app.stop(); }
const modified = lines(git("diff", "--name-only", "--", pkg)), created = lines(git("ls-files", "--others", "--exclude-standard", "--", pkg)).filter((f) => !untrackedBefore.has(f));
for (const file of [...modified, ...created]) { const to = join(out, file.slice(pkg.length + 1)); mkdirSync(dirname(to), { recursive: true }); cpSync(join(root, file), to); }
if (modified.length) git("checkout", "--", ...modified);
for (const file of created) rmSync(join(root, file), { force: true });
writeFileSync(join(out, "reprove.json"), JSON.stringify({ ...result, copied: [...modified, ...created] }, null, 2) + "\n");
console.log(JSON.stringify(result));
