// Re-run another row's browser harness unchanged on this branch as a regression, against this worker's own server (warmed first, because a
// fresh dev server compiles on its first load). The harness writes into its own package; this script copies what it changed into
// tests/regression-<row>/ here and puts that package back (tracked files from git; only the files this run created are removed), so the other
// row's tracked evidence is never overwritten.
//   node regression.mjs <row> <harness path relative to the repository>
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { startApp } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
const [row, harness] = process.argv.slice(2);
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), pkg = harness.split("/").slice(0, 3).join("/");
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout.trim();
const lines = (text) => text.split(/\r?\n/).filter(Boolean);
const untracked = () => lines(git("ls-files", "--others", "--exclude-standard", "--", pkg));
const untrackedBefore = new Set(untracked());
const app = await startApp({ repoRoot: root });
let result;
try {
  const b = await chromium.launch({ headless: true }); const p = await b.newPage();
  await p.goto(app.baseUrl, { timeout: 240000 }); await p.waitForSelector('[data-hydration-status="ready"]', { timeout: 240000 }); await b.close();
  const r = spawnSync(process.execPath, [harness, app.baseUrl], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1500000 });
  result = { row, harness, tip: git("rev-parse", "HEAD"), exit: r.status, last: lines((r.stdout ?? "") + (r.stderr ?? "")).slice(-3).join(" | ").slice(0, 600) };
} finally { app.stop(); }
const modified = lines(git("diff", "--name-only", "--", pkg)), created = untracked().filter((f) => !untrackedBefore.has(f)), changed = [...modified, ...created];
const out = join(here, "regression-" + row);
for (const file of changed) { const to = join(out, file.slice(pkg.length + 1)); mkdirSync(dirname(to), { recursive: true }); cpSync(join(root, file), to); }
if (modified.length) git("checkout", "--", ...modified);
for (const file of created) rmSync(join(root, file), { force: true });
writeFileSync(join(here, "regression-" + row + ".json"), JSON.stringify({ ...result, copied: changed }, null, 2) + "\n");
console.log(JSON.stringify(result));
