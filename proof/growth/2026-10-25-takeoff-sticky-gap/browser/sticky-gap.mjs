// Takeoff (measure): the sticky tool row stuck 12 px below the top of the scrolling column (the column has 12 px of padding), so a strip of the
// Rotate left / Rotate right buttons showed above it on desktop (found in the Chrome re-walk 18). The row now sticks at the very top.
// Desktop 1280x800 and tablet 834x1112, real mouse, a synthetic plan. Run against a build WITHOUT the change (--expect-red).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8080/";
const red = process.argv.includes("--expect-red");
const outName = (red ? "sticky-gap-red" : "sticky-gap") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.takeoff.sticky-gap/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/styles.css"]) ?? "" }, runs: [], screenshots: [] };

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
    const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await c.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await page.waitForSelector('.measure-document-preview[data-source-ready="true"] img.document-source-page', { timeout: 60_000 });
    await page.waitForTimeout(1500);
    // Scroll the plan into view, then compare the sticky row's top with the top of the column that scrolls, and look for any button showing above the row.
    const m = await page.evaluate(() => {
      const box = document.querySelector(".measure-document-preview");
      box.scrollIntoView({ block: "end" });
      const row = document.querySelector(".measure-tools").getBoundingClientRect();
      let col = null;
      for (let el = document.querySelector(".measure-tools").parentElement; el; el = el.parentElement) { if (["auto", "scroll"].includes(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) { col = el; break; } }
      const colTop = col ? col.getBoundingClientRect().top : document.querySelector(".workspace-central-content").getBoundingClientRect().top;
      const peeking = [...document.querySelectorAll(".measure-document-preview button")].filter(b => { const r = b.getBoundingClientRect(); return r.height > 4 && r.bottom > colTop + 1 && r.top < row.top - 1 && r.bottom > colTop && r.top < colTop + 40; }).map(b => b.textContent.trim().slice(0, 20));
      return { rowTop: Math.round(row.top), columnTop: Math.round(colTop), gap: Math.round(row.top - colTop), peeking, scrollingColumn: !!col };
    });
    await page.waitForTimeout(300);
    // The strip only exists where the measure column scrolls itself (desktop); on tablet the page scrolls and the row already sticks at the top.
    const clean = !m.scrollingColumn || (m.gap <= 1 && m.peeking.length === 0);
    run.checks.push({ id: "no-strip-above-the-sticky-row", pass: clean, ...m });
    const bytes = await page.screenshot({ path: join(dir, "01-sticky-row-top-edge.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-sticky-row-top-edge.png`, label: "The sticky tool row at the top edge: no cut-off buttons above it", bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(clean, "nothing shows above the sticky tool row: " + JSON.stringify(m));
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Takeoff sticky gap ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
