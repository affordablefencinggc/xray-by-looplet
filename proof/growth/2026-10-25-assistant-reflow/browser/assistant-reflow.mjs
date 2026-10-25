// Live assistant, desktop: opening it docks it into the right-hand column. Drawings, Design and Visualise have no column of their own, so the panel ran over the
// right 400 px of their content and hid working controls (Chrome re-walk 21). The content must make room instead.
// Desktop 1280x800 (the docked mode) is asserted. Tablet 834x1112 is recorded only: there the assistant is a floating, movable panel, and what it covers is reported, not fixed.
// A synthetic plan with a printed scale, real clicks. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "assistant-reflow-red" : "assistant-reflow") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800, docked: true }, { name: "tablet-834x1112", width: 834, height: 1112, docked: false }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.assistant.reflow/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/WorkspaceRails.tsx", "src/studio/assistantRail.css", "src/studio/assistantRailMode.ts"]) ?? "" }, runs: [], screenshots: [] };

// Controls that sit in the right part of each screen's content, by accessible name.
const screens = [
  { tab: "Drawings", controls: [{ role: "button", name: "Add drawing" }, { role: "button", name: "Sheet controls" }], record: [{ text: /^\s*Rotate right\s*$/ }] },
  { tab: "Takeoff", controls: [], record: [{ text: /^\s*Scope\s*$/ }] },
  { tab: "Design", controls: [{ role: "button", name: "Review drawing register" }, { role: "button", name: "Apply printed scale" }], record: [{ text: /^\s*Scope\s*$/ }] },
  { tab: "Visualise", controls: [{ role: "button", name: "2D source lines" }, { role: "button", name: "Regenerate from current PDF" }], record: ["Isometric", "Plan", "Solid", "Fit", "PNG"].map(name => ({ role: "button", name })) },
];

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

    // For each named control: where it is, and whether a click on its centre reaches it (and not the assistant panel).
    const probe = async (controls) => {
      const panel = await page.evaluate(() => { const p = document.querySelector(".live-assistant-panel"), r = p ? p.getBoundingClientRect() : null; return r ? { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) } : null; });
      const layoutRight = await page.evaluate(() => { const l = document.querySelector(".studio-layout"); return l ? Math.round(l.getBoundingClientRect().right) : null; });
      const found = [];
      for (const { name, text } of controls) {
        const label = String(name ?? text);
        const loc = text ? page.locator("button").filter({ hasText: text }) : page.getByRole("button", { name, exact: typeof name === "string" });
        let visible = null;
        for (let k = 0; k < await loc.count(); k++) if (await loc.nth(k).isVisible()) { visible = loc.nth(k); break; }
        if (!visible) { found.push({ name: label, present: false }); continue; }
        found.push({ name: label, present: true, ...(await visible.evaluate(el => {
          const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y);
          const onScreen = x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight;
          return { onScreen, reachable: onScreen && !!top && (el === top || el.contains(top)), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) };
        })) });
      }
      return { panel, layoutRight, found };
    };

    for (const screen of screens) {
      await page.getByRole("button", { name: screen.tab, exact: true }).first().click();
      if (screen.tab === "Visualise") {
        await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
        await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
        await page.waitForSelector("section.live-wireframe canvas", { timeout: 60_000 });
      }
      await page.waitForTimeout(1200);
      const layoutClosed = await page.evaluate(() => Math.round(document.querySelector(".studio-layout").getBoundingClientRect().right));
      await page.getByRole("button", { name: /Live assistant/ }).last().click(); await page.waitForTimeout(1400);
      const open = await probe(screen.controls);
      const bytes = await page.screenshot({ path: join(dir, `${screen.tab.toLowerCase()}-assistant-open.png`) });
      evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/${screen.tab.toLowerCase()}-assistant-open.png`, label: `${screen.tab} with the Live assistant open`, bytes: bytes.length, sha256: sha(bytes) });
      const covered = open.found.filter(f => !f.present || !f.reachable).map(f => f.name);
      const recorded = screen.record.length ? (await probe(screen.record)).found : [];
      run.checks.push({ id: `${screen.tab}-recorded-controls`, pass: true, note: "recorded, not asserted: what the open panel covers among the controls near the plan or canvas", panel: open.panel, coveredAmongRecorded: recorded.filter(f => !f.present || !f.reachable).map(f => f.name), recorded });
      if (vp.docked && screen.controls.length) {
        const right = open.panel ? open.panel.left : null;
        const clear = open.layoutRight !== null && right !== null && open.layoutRight <= right + 1;
        run.checks.push({ id: `${screen.tab}-content-makes-room`, pass: clear && covered.length === 0, layoutRightClosed: layoutClosed, layoutRightOpen: open.layoutRight, panelLeft: right, covered, found: open.found });
        assert.ok(clear, `${screen.tab}: the content ends at or before the panel (content right ${open.layoutRight}, panel left ${right})`);
        assert.deepEqual(covered, [], `${screen.tab}: no named control is hidden or unreachable`);
      } else if (!vp.docked) {
        run.checks.push({ id: `${screen.tab}-floating-panel-recorded`, pass: true, note: "floating panel; coverage recorded, not asserted", panel: open.panel, covered, found: open.found });
      }
      await page.getByRole("button", { name: "Collapse live assistant" }).click(); await page.waitForTimeout(900);
      if (vp.docked && screen.controls.length) {
        const layoutAfter = await page.evaluate(() => Math.round(document.querySelector(".studio-layout").getBoundingClientRect().right));
        run.checks.push({ id: `${screen.tab}-content-returns-when-closed`, pass: layoutAfter === layoutClosed, layoutClosed, layoutAfter });
        assert.equal(layoutAfter, layoutClosed, `${screen.tab}: closing the assistant gives the width back`);
      }
    }
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Assistant reflow ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
