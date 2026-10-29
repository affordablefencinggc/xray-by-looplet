// Re-run, unchanged, the I-10 journey and the B-10 harness on this branch's tip, against one dev server.
//   I-10: proof/growth/2026-10-29-exchange-i10/browser/i10-referenced-files.mjs writes into its own package; what it changed is copied into
//         proof/growth/2026-10-29-exchange-i10-bytes/reprove-I-10/ and the package is put back, so no tracked evidence is overwritten.
//   B-10: its harness (proof/growth/2026-10-29-reprove-B-10/browser/b10-corrupt-original.mjs) is copied unchanged into
//         proof/growth/2026-10-29-exchange-i10-bytes-reprove-B-10/browser/ and run there, so its outputs land in that package.
// Writes tests/reprove.json.   node reprove.mjs
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { startApp } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), out = join(root, "proof/growth/2026-10-29-exchange-i10-bytes/reprove-I-10");
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout.trim();
const lines = (t) => t.split(/\r?\n/).filter(Boolean);
if (git("status", "--porcelain", "--", "src", "scripts", "package.json")) throw Error("source tree not clean");
const results = [], tip = git("rev-parse", "HEAD");
const app = await startApp({ repoRoot: root });
try {
  // A fresh dev server compiles the app on its first page load, which takes longer than the B-10 harness allows: load it once first.
  const { chromium } = await import("playwright");
  const warm = await chromium.launch({ headless: true });
  const page = await warm.newPage();
  await page.goto(app.baseUrl, { timeout: 240000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 240000 });
  await warm.close();

  const pkg = "proof/growth/2026-10-29-exchange-i10", harness = pkg + "/browser/i10-referenced-files.mjs";
  const untrackedBefore = new Set(lines(git("ls-files", "--others", "--exclude-standard", "--", pkg)));
  const r = spawnSync(process.execPath, [harness, "--base=" + app.baseUrl], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1800000 });
  const modified = lines(git("diff", "--name-only", "--", pkg)), created = lines(git("ls-files", "--others", "--exclude-standard", "--", pkg)).filter((f) => !untrackedBefore.has(f));
  for (const file of [...modified, ...created]) { const to = join(out, file.slice(pkg.length + 1)); mkdirSync(dirname(to), { recursive: true }); cpSync(join(root, file), to); }
  if (modified.length) git("checkout", "--", ...modified);
  for (const file of created) rmSync(join(root, file), { force: true });
  results.push({ row: "I-10", harness, exit: r.status, last: lines((r.stdout ?? "") + (r.stderr ?? "")).slice(-1).join("").slice(0, 600), copied: [...modified, ...created] });
  console.log(JSON.stringify(results.at(-1)));

  const from = join(root, "proof/growth/2026-10-29-reprove-B-10/browser/b10-corrupt-original.mjs"), toDir = join(root, "proof/growth/2026-10-29-exchange-i10-bytes-reprove-B-10/browser");
  mkdirSync(toDir, { recursive: true }); cpSync(from, join(toDir, "b10-corrupt-original.mjs"));
  const b = spawnSync(process.execPath, [join(toDir, "b10-corrupt-original.mjs"), app.baseUrl], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1800000 });
  const bOut = ((b.stdout ?? "") + (b.stderr ?? "")).trim();
  writeFileSync(join(toDir, "b10-corrupt-original.log"), bOut + "\n");
  results.push({ row: "B-10", harness: "proof/growth/2026-10-29-exchange-i10-bytes-reprove-B-10/browser/b10-corrupt-original.mjs (copied unchanged from proof/growth/2026-10-29-reprove-B-10/browser/)", exit: b.status, last: bOut.split("\n").at(-1).slice(0, 600) });
  console.log(JSON.stringify(results.at(-1)));
} finally { app.stop(); }
writeFileSync(join(here, "reprove.json"), JSON.stringify({ tip, results }, null, 2) + "\n");
