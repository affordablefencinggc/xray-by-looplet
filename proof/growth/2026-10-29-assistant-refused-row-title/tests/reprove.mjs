// Re-run, unchanged, the harness of the ticked row this change expires (X-08 lists toolReceipt.ts), against one dev server.
// The harness writes into its own package; what it changed is copied into
// proof/growth/2026-10-29-assistant-refused-row-title/reprove-X-08/ and the package is put back, so no tracked evidence is overwritten.
//   node reprove.mjs   (writes tests/reprove.json)
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { startApp } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), out = join(root, "proof/growth/2026-10-29-assistant-refused-row-title/reprove-X-08");
const runs = [{ row: "X-08", pkg: "proof/growth/2026-10-22-x08-understandable-reversible", harness: "browser/x08-understandable-reversible.mjs" }];
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout.trim();
const lines = (t) => t.split(/\r?\n/).filter(Boolean);
if (git("status", "--porcelain", "--", "src")) throw Error("source tree not clean");
const results = [];
const app = await startApp({ repoRoot: root });
try {
  for (const { row, pkg, harness } of runs) {
    const untrackedBefore = new Set(lines(git("ls-files", "--others", "--exclude-standard", "--", pkg)));
    const r = spawnSync(process.execPath, [pkg + "/" + harness, app.baseUrl], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1800000 });
    const modified = lines(git("diff", "--name-only", "--", pkg)), created = lines(git("ls-files", "--others", "--exclude-standard", "--", pkg)).filter((f) => !untrackedBefore.has(f));
    for (const file of [...modified, ...created]) { const to = join(out, file.slice(pkg.length + 1)); mkdirSync(dirname(to), { recursive: true }); cpSync(join(root, file), to); }
    if (modified.length) git("checkout", "--", ...modified);
    for (const file of created) rmSync(join(root, file), { force: true });
    const result = { row, harness: pkg + "/" + harness, tip: git("rev-parse", "HEAD"), exit: r.status, last: lines((r.stdout ?? "") + (r.stderr ?? "")).slice(-1).join("").slice(0, 600), copied: [...modified, ...created] };
    results.push(result);
    console.log(JSON.stringify(result));
  }
} finally { app.stop(); }
mkdirSync(out, { recursive: true });
writeFileSync(join(here, "reprove.json"), JSON.stringify({ results }, null, 2) + "\n");
