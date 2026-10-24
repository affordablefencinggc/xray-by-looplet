// Checks > sub-tabs: on tablet the second sub-tab read "Evidence & expor" because the tab row had too little room beside a centred hint (found in the Chrome
// broad pass, re-walk 19). The tabs now take the room they need. Desktop 1280x800 and tablet 834x1112, real clicks. Run against a build WITHOUT the change (--expect-red).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const outName = (red ? "subtab-label-red" : "subtab-label") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.checks.subtab-label/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/workflowNavigation.css"]) ?? "" }, runs: [], screenshots: [] };

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(60_000);
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
    await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(1200);
    const m = await page.evaluate(() => {
      const c = document.querySelector(".workflow-context-controls");
      const cb = c.getBoundingClientRect();
      const tabs = [...c.querySelectorAll("button")].map(b => { const r = b.getBoundingClientRect(); return { text: b.textContent.trim(), cutOff: Math.round(Math.max(0, r.right - cb.right)), clientW: Math.round(r.width), scrollW: b.scrollWidth }; });
      return { controlsW: Math.round(cb.width), scrollOverflow: c.scrollWidth - c.clientWidth, tabs };
    });
    const whole = m.scrollOverflow <= 1 && m.tabs.every(t => t.cutOff <= 1 && t.scrollW <= t.clientW + 1);
    run.checks.push({ id: "every-sub-tab-is-shown-whole", pass: whole, ...m });
    const bytes = await page.screenshot({ path: join(dir, "01-checks-sub-tabs.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-checks-sub-tabs.png`, label: "Checks sub-tabs: both read in full", bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(whole, "both Checks sub-tabs are shown whole: " + JSON.stringify(m));
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Checks sub-tab label ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
