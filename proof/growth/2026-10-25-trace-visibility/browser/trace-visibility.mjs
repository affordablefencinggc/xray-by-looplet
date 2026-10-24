// Plan trace 3D view: show or hide walls, openings and roof. The roof covers the whole footprint from the usual viewpoint, so most clicks land on it and the
// openings below cannot be picked (the Chrome-walk chat clicked 870 times and never hit an opening). With the roof hidden, a click can no longer land on it.
// Desktop 1280x800 and tablet 834x1112, a synthetic plan with a printed scale, real clicks on the 3D canvas. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "trace-visibility-red" : "trace-visibility") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.trace.visibility/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/SourceModelViewer.tsx", "src/studio/planTraceVisibility.ts"]) ?? "" }, runs: [], screenshots: [] };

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
    await page.evaluate(() => { const s = document.querySelector("section.live-wireframe"); s.scrollTop = 0; });

    const group = page.getByTestId("trace-kinds");
    const offered = await group.count();
    run.checks.push({ id: "kind-toggles-offered", pass: offered === 1, offered });
    assert.equal(offered, 1, "the plan trace view offers Show toggles for the kinds of object");
    const kinds = await group.locator("button").allInnerTexts();
    assert.deepEqual(kinds.map(k => k.trim()), ["Walls", "Openings", "Roof"]);
    const summary = async () => (await page.locator("section.live-wireframe").innerText()).replace(/\s+/g, " ").match(/AUTOMATIC PLAN TRACE[^]*?(?= Isometric| Drag)/i)?.[0] ?? "";

    // Hide the roof: the parts line drops the roof and the roof button is no longer pressed.
    const before = await summary();
    await group.locator('button[data-kind="roof"]').click(); await page.waitForTimeout(700);
    const after = await summary();
    const pressed = await group.locator('button[data-kind="roof"]').getAttribute("aria-pressed");
    run.checks.push({ id: "hiding-the-roof-takes-it-out", pass: /roof 1/i.test(before) && !/roof/i.test(after) && pressed === "false", before, after, pressed });
    assert.ok(/roof 1/i.test(before), "before hiding, the roof is counted: " + before);
    assert.ok(!/roof/i.test(after), "after hiding, the roof is not counted: " + after);
    assert.equal(pressed, "false");

    // Click a grid over the model: with the roof hidden no click picks the roof, and some click picks a wall or an opening.
    const canvas = page.locator("section.live-wireframe canvas").first();
    await canvas.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
    const box = await canvas.boundingBox();
    const pickedKinds = new Set(); let clicks = 0;
    // A fine grid over the part of the canvas where the model sits (it is thin wireframe, so a coarse grid misses it); once something has been picked
    // keep clicking to 400 clicks so a roof hit would show up if the roof were still there.
    outer: for (let y = box.y + box.height * 0.34; y < box.y + box.height * 0.64; y += 8) for (let x = box.x + box.width * 0.36; x < box.x + box.width * 0.66; x += 8) {
      await page.mouse.click(x, y); clicks++;
      // Only the picked object's own line (the paragraph after the "Traced object" heading), not the assumptions text below it.
      const text = await page.evaluate(() => { const k = [...document.querySelectorAll("footer .kicker")].find(e => e.textContent.trim() === "Traced object"); return k && k.nextElementSibling ? k.nextElementSibling.textContent : ""; });
      const kind = /roof/i.test(text) && /page-\d+:roof/.test(text) ? "roof" : /mm opening/i.test(text) ? "opening" : /mm wall/i.test(text) ? "wall" : null;
      if (kind) pickedKinds.add(kind);
      if (pickedKinds.size > 0 && clicks > 400) break outer;
      if (clicks >= 900) break outer;
    }
    const picked = [...pickedKinds];
    run.checks.push({ id: "no-click-lands-on-the-hidden-roof", pass: !picked.includes("roof") && picked.length > 0, picked, clicks });
    const bytes = await page.screenshot({ path: join(dir, "01-roof-hidden.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-roof-hidden.png`, label: "The roof hidden: the walls and openings are visible and pickable", bytes: bytes.length, sha256: sha(bytes) });
    assert.ok(!picked.includes("roof"), "with the roof hidden no click lands on it: " + JSON.stringify(picked));
    assert.ok(picked.length > 0, "some click picks a wall or an opening: " + JSON.stringify({ picked, clicks }));

    // Hide the walls as well: only the openings are left, and one of them can be picked by a click on the canvas.
    await group.locator('button[data-kind="wall"]').click(); await page.waitForTimeout(700);
    await canvas.evaluate(el => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
    const onlyOpenings = new Set(); let clicks2 = 0;
    scan2: for (let fy = 0.3; fy < 0.7; fy += 0.012) for (let fx = 0.32; fx < 0.7; fx += 0.008) {
      // The box is read again for every click: the page can scroll while the view changes.
      const b = await canvas.boundingBox(); if (!b) continue;
      await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy); clicks2++;
      const text = await page.evaluate(() => { const k = [...document.querySelectorAll("footer .kicker")].find(e => e.textContent.trim() === "Traced object"); return k && k.nextElementSibling ? k.nextElementSibling.textContent : ""; });
      if (/mm opening/i.test(text)) { onlyOpenings.add("opening"); break scan2; }
      if (/mm wall/i.test(text) || (/roof/i.test(text) && /page-\d+:roof/.test(text))) { onlyOpenings.add("wrong:" + text.slice(0, 30)); break scan2; }
      if (clicks2 >= 2500) break scan2;
    }
    run.checks.push({ id: "an-opening-can-be-picked-with-walls-and-roof-hidden", pass: onlyOpenings.size === 1 && onlyOpenings.has("opening"), found: [...onlyOpenings], clicks: clicks2 });
    await page.screenshot({ path: join(dir, "02-only-openings.png") });
    assert.ok(onlyOpenings.has("opening") && onlyOpenings.size === 1, "with walls and roof hidden an opening can be picked by a click: " + JSON.stringify({ found: [...onlyOpenings], clicks2 }));
    await group.locator('button[data-kind="wall"]').click(); await page.waitForTimeout(500);

    // Show it again.
    await group.locator('button[data-kind="roof"]').click(); await page.waitForTimeout(700);
    const again = await summary();
    run.checks.push({ id: "showing-it-again-brings-it-back", pass: /roof 1/i.test(again), again });
    assert.ok(/roof 1/i.test(again), "showing the roof again counts it again: " + again);
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Trace visibility ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
