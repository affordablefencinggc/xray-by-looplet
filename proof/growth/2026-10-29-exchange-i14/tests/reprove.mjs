// Re-run the ticked rows this branch expires, each with its own harness unchanged (copied from the w-reprove package of 2026-10-29 into
// proof/growth/2026-10-29-exchange-reprove-<row>/browser), against this branch's tip on this worker's own server. Writes tests/reprove.json.
//   node reprove.mjs D-03 D-07 ...
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { startApp } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", "..");
const HARNESS = { "D-03": "d03-add-duplicate.mjs", "D-07": "d07-title-blocks.mjs", "D-08": "d08-viewport-scales.mjs", "D-13": "d13-issue-sets.mjs", "D-15": "d15-chrome-audit.mjs" };
const rows = process.argv.slice(2);
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" }).stdout.trim();
const dirty = git("status", "--porcelain", "--", "src", "scripts", "package.json");
if (dirty) throw Error("the tree must be clean so the re-proof is of the committed tip: " + dirty);
const results = [], tip = git("rev-parse", "HEAD");
const app = await startApp({ repoRoot: root });
try {
  // A fresh dev server compiles the app on its first page load, which takes longer than the 20 s the row harnesses allow: load it once first.
  const { chromium } = await import("playwright");
  const warm = await chromium.launch({ headless: true });
  const page = await warm.newPage();
  await page.goto(app.baseUrl, { timeout: 240000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 240000 });
  await warm.close();
  for (const row of rows) {
    const from = join(root, "proof/growth/2026-10-29-reprove-" + row, "browser"), to = join(root, "proof/growth/2026-10-29-exchange-reprove-" + row, "browser");
    if (!existsSync(to)) { mkdirSync(to, { recursive: true }); for (const f of readdirSync(from).filter((f) => f.endsWith(".mjs"))) cpSync(join(from, f), join(to, f)); }
    const script = join("proof/growth/2026-10-29-exchange-reprove-" + row, "browser", HARNESS[row]);
    const r = spawnSync(process.execPath, [script, app.baseUrl], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1500000 });
    const out = ((r.stdout ?? "") + (r.stderr ?? "")).trim();
    writeFileSync(join(to, HARNESS[row].replace(/\.mjs$/, ".log")), out + "\n");
    results.push({ row, script, exit: r.status, last: out.split("\n").at(-1).slice(0, 400) });
    console.log(row, "exit", r.status, "|", out.split("\n").at(-1).slice(0, 300));
  }
} finally { app.stop(); }
writeFileSync(join(here, "reprove.json"), JSON.stringify({ tip, results }, null, 2) + "\n");
