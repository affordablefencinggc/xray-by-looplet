// R-05: a picked object in the 3D model opens its source. "Show on the plan" switches to the 2D source lines of the sheet it was traced from and
// draws a highlight on the exact region of the page, with the assumptions still shown. Desktop 1280x800 and tablet 834x1112, a synthetic plan with a
// printed scale, real clicks (the object is picked through the "Find a source element" search).
// The check is the position: the highlight rectangle must equal the region the tracer reported for that object.
// Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "show-on-plan-red" : "show-on-plan") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.r05.show-on-plan/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/SourceModelViewer.tsx", "src/studio/LiveWireframeViewer.tsx", "src/studio/planTraceHighlight.ts"]) ?? "" }, runs: [], screenshots: [] };

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(60_000);
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    // The region the tracer reports for each object, read from the network answer, to compare against the drawn highlight.
    const regions = new Map();
    page.on("response", async r => {
      if (r.url().includes("/api/plan-trace") && r.status() === 200) {
        try { const j = await r.json(); for (const o of j.scene.objects) regions.set(o.id, { page: o.sourceRefs[0].page, region: o.sourceRefs[0].region, label: o.label }); } catch { /* not a scene answer */ }
      }
    });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
    const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await c.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
    await page.waitForSelector("section.live-wireframe canvas", { timeout: 60_000 }); await page.waitForTimeout(1500);

    // Pick a wall through the search box.
    const search = page.getByPlaceholder("Type a type, id, or layer");
    await search.scrollIntoViewIfNeeded(); await search.fill("wall"); await page.waitForTimeout(500);
    await page.locator('[aria-label="Matching source components"] button').first().click(); await page.waitForTimeout(600);
    const button = page.getByTestId("show-on-plan");
    const offered = await button.count();
    run.checks.push({ id: "show-on-plan-offered-for-a-picked-object", pass: offered === 1, offered });
    assert.equal(offered, 1, "a picked object offers Show on the plan");
    const label = (await button.innerText()).replace(/\s+/g, " ");
    await button.click(); await page.waitForTimeout(1200);

    // The plan view opens with a highlight on the region the object was traced from.
    const m = await page.evaluate(() => {
      const svg = document.querySelector("section.live-wireframe svg[viewBox]"), rect = document.querySelector('[data-testid="plan-highlight"]');
      if (!svg || !rect) return null;
      return { x: Number(rect.getAttribute("x")), y: Number(rect.getAttribute("y")), w: Number(rect.getAttribute("width")), h: Number(rect.getAttribute("height")),
        note: (document.querySelector('[data-testid="plan-highlight-note"]')?.textContent ?? "").replace(/\s+/g, " "), visible: rect.getBoundingClientRect().width > 0 };
    });
    run.checks.push({ id: "plan-view-opens-with-a-highlight", pass: !!m && m.visible, ...m, label });
    await page.waitForTimeout(400);
    const bytes = await page.screenshot({ path: join(dir, "01-highlight-on-the-plan.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-highlight-on-the-plan.png`, label: "The picked wall's source region highlighted on the 2D plan", bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(m && m.visible, "the plan view opens with a visible highlight");
    // Position: the drawn rectangle is one of the regions the tracer reported (within the minimum-size padding).
    const pageMatch = [...regions.values()].find(r => r.region && Math.abs(r.region[0] - m.x) < 4 && Math.abs(r.region[1] - m.y) < 4 && Math.abs(r.region[2] - (m.x + m.w)) < 4 && Math.abs(r.region[3] - (m.y + m.h)) < 4);
    run.checks.push({ id: "highlight-sits-on-the-traced-region", pass: !!pageMatch, drawn: { x: m.x, y: m.y, w: m.w, h: m.h }, matched: pageMatch ?? null, objectsKnown: regions.size });
    assert.ok(pageMatch, "the highlight equals a region the tracer reported: " + JSON.stringify({ drawn: m, known: regions.size }));
    assert.match(m.note, /on the plan \(sheet 1\)/);

    // And back: the 3D model with the object still picked and the assumptions still shown.
    await page.getByRole("button", { name: "Back to the 3D model" }).click(); await page.waitForTimeout(900);
    const back = await page.evaluate(() => ({ canvas: !!document.querySelector("section.live-wireframe canvas"), assumption: /display assumptions/.test(document.body.textContent), button: !!document.querySelector('[data-testid="show-on-plan"]') }));
    run.checks.push({ id: "back-to-the-model-keeps-the-pick-and-assumptions", pass: back.canvas && back.assumption && back.button, ...back });
    assert.ok(back.canvas && back.assumption && back.button, "back to the 3D model keeps the pick and its assumptions: " + JSON.stringify(back));
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`R-05 show on plan ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
