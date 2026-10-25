// Plan trace 3D view: an orbit or pan drag ends with a click event on the canvas, and the viewer's click handler picked whatever was under the release point, so turning the model
// changed the selection (found in the Chrome re-walk 23: a drag that started on a wall selected it on release). A press that travels further than a click must not select.
// Journey, real mouse events, desktop 1280x800 and tablet 834x1112, synthetic plan with a printed scale:
//   pick a wall through "Find a source element"; press on the model, drag across it and release over the roof: the wall must stay selected. A plain click on the same spot still selects the roof.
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
const outName = (red ? "drag-no-select-red" : "drag-no-select") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.orbit-drag-no-select/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/SourceModelViewer.tsx", "src/studio/pickAssist.ts"]) ?? "" }, runs: [], screenshots: [] };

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
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
    await page.waitForSelector("section.live-wireframe canvas", { timeout: 60_000 }); await page.waitForTimeout(1500);

    const canvas = page.locator("section.live-wireframe canvas").first();
    const selected = () => page.evaluate(() => { const k = [...document.querySelectorAll("footer .kicker")].find(e => e.textContent.trim() === "Traced object"); return k && k.nextElementSibling ? k.nextElementSibling.textContent.replace(/\s+/g, " ").trim() : ""; });
    const search = page.getByPlaceholder("Type a type, id, or layer");
    const pickWallBySearch = async () => { await search.scrollIntoViewIfNeeded(); await search.fill("wall"); await page.waitForTimeout(400); await page.locator('[aria-label="Matching source components"] button').first().click(); await page.waitForTimeout(400); return selected(); };

    // 1. A pixel over the roof (the first thing a click hits from the usual viewpoint): scan from the canvas centre outwards until a click selects the roof.
    await canvas.evaluate(el => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
    const box = await canvas.boundingBox();
    let B = null;
    for (const [fx, fy] of [[0.5, 0.52], [0.45, 0.55], [0.55, 0.5], [0.5, 0.58], [0.4, 0.5], [0.6, 0.56], [0.5, 0.46]]) {
      await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await page.waitForTimeout(60);
      const text = await selected();
      if (/:roof/.test(text)) { B = { x: box.x + box.width * fx, y: box.y + box.height * fy, text }; break; }
    }
    run.checks.push({ id: "a-pixel-over-the-roof-found", pass: B !== null, B });
    assert.ok(B, "a click over the model selects the roof");

    // 2. Pick a wall through the search box, then drag across the model and release over the roof.
    const wall = await pickWallBySearch();
    run.checks.push({ id: "a-wall-is-selected-through-search", pass: /mm wall/i.test(wall), wall });
    assert.match(wall, /mm wall/i);
    await canvas.evaluate(el => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
    const box2 = await canvas.boundingBox(), shift = box2.y - box.y;
    const end = { x: B.x, y: B.y + shift }, start = { x: end.x - 70, y: end.y + 5 };
    await page.mouse.move(start.x, start.y); await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(start.x + (end.x - start.x) * i / 10, start.y + (end.y - start.y) * i / 10);
    await page.mouse.up(); await page.waitForTimeout(400);
    const afterDrag = await selected();
    const bytes = await page.screenshot({ path: join(dir, "01-after-drag.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-after-drag.png`, label: "After a drag that ended over the roof: the wall is still the selected object", bytes: bytes.length, sha256: sha(bytes) });
    run.checks.push({ id: "a-drag-does-not-change-the-selection", pass: afterDrag === wall, before: wall, after: afterDrag, dragPx: Math.round(Math.hypot(end.x - start.x, end.y - start.y)) });
    assert.equal(afterDrag, wall, "a drag that ends over the roof leaves the selection alone: " + JSON.stringify({ wall, afterDrag }));

    // 3. A plain click on the same spot still selects the roof.
    await page.mouse.click(end.x, end.y); await page.waitForTimeout(400);
    const afterClick = await selected();
    run.checks.push({ id: "a-plain-click-still-selects", pass: /:roof/.test(afterClick), afterClick });
    assert.match(afterClick, /:roof/, "a plain click over the roof selects it: " + afterClick);
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Orbit drag no select ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
