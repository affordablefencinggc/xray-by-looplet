// Plan trace 3D view, picking. Two defects, measured the same way on both builds (real clicks, desktop 1280x800 and tablet 834x1112, synthetic plan with a printed scale):
//  1. A part hidden with the Walls / Openings / Roof toggles still sat in the click's way: the nearest hit was the hidden roof, the pick was dropped, and the walls and openings under it
//     could be picked only where the roof is not (a scan needed 273 to 486 clicks to find one wall). Hidden parts must be passed over.
//  2. An opening is a box about 25 x 8 px, so a click a few pixels off picked nothing. A click that misses now picks the nearest object within 12 px.
// Each probe first clicks a reset object, so a miss leaves that object selected and a hit changes the selection. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "pick-assist-red" : "pick-assist") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const MIN_BAND = 24, MIN_WALL_HITS = 60, GRID = { cols: 24, rows: 14 };
const pdf = readFileSync(join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.pick-assist/v1", baseUrl, mode: red ? "red" : "green", minBand: MIN_BAND, minWallHits: MIN_WALL_HITS, grid: GRID, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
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
    const group = page.getByTestId("trace-kinds");
    const canvas = page.locator("section.live-wireframe canvas").first();
    const selected = () => page.evaluate(() => { const k = [...document.querySelectorAll("footer .kicker")].find(e => e.textContent.trim() === "Traced object"); return k && k.nextElementSibling ? k.nextElementSibling.textContent.replace(/\s+/g, " ").trim() : ""; });
    const clickAt = async (x, y) => { await page.mouse.click(x, y); await page.waitForTimeout(25); return selected(); };
    // The first pixel (scanning the middle of the canvas) whose click selects something that matches `kind`, up to `cap` clicks; `skip` lists texts to pass over.
    const scanFor = async (kind, cap, skip = []) => {
      const box = await canvas.boundingBox(); let n = 0;
      for (let y = box.y + box.height * 0.3; y < box.y + box.height * 0.7; y += 4) for (let x = box.x + box.width * 0.3; x < box.x + box.width * 0.7; x += 4) {
        const text = await clickAt(x, y); n++;
        if (kind.test(text) && !skip.includes(text)) return { text, x, y, clicks: n };
        if (n >= cap) return null;
      }
      return null;
    };

    // 1. Roof hidden: walls under it can be picked. Count the grid points whose click selects something other than the reset wall.
    await group.locator('button[data-kind="roof"]').click(); await page.waitForTimeout(700);
    await canvas.evaluate(el => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(500);
    const reset = await scanFor(/mm wall/i, 1500);
    run.checks.push({ id: "a-wall-can-be-picked-with-the-roof-hidden", pass: reset !== null, clicksToFirstWall: reset ? reset.clicks : null });
    assert.ok(reset, "with the roof hidden a wall can be picked (found within 1500 clicks)");
    const box1 = await canvas.boundingBox();
    const picked = new Set(); let wallHits = 0, roofHits = 0;
    for (let r = 0; r < GRID.rows; r++) for (let q = 0; q < GRID.cols; q++) {
      const x = box1.x + box1.width * (0.3 + 0.4 * (q + 0.5) / GRID.cols), y = box1.y + box1.height * (0.3 + 0.4 * (r + 0.5) / GRID.rows);
      await clickAt(reset.x, reset.y);
      const text = await clickAt(x, y);
      if (text && text !== reset.text) { picked.add(text); if (/mm wall/i.test(text)) wallHits++; if (/roof/i.test(text) && /:roof/.test(text)) roofHits++; }
    }
    const shot1 = await page.screenshot({ path: join(dir, "01-roof-hidden.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-roof-hidden.png`, label: "Roof hidden", bytes: shot1.length, sha256: sha(shot1) });
    run.checks.push({ id: "grid-clicks-under-a-hidden-roof-pick-the-walls", pass: wallHits >= MIN_WALL_HITS && roofHits === 0, wallHits, roofHits, distinctObjects: picked.size, probes: GRID.rows * GRID.cols });
    assert.equal(roofHits, 0, "no click lands on the hidden roof");
    assert.ok(wallHits >= MIN_WALL_HITS, `at least ${MIN_WALL_HITS} of ${GRID.rows * GRID.cols} grid clicks over the model pick a wall with the roof hidden (measured ${wallHits})`);

    // 2. Walls hidden too: only the openings are left. Two different openings, found by scanning.
    await group.locator('button[data-kind="wall"]').click(); await page.waitForTimeout(700);
    const found = [];
    const first = await scanFor(/mm opening/i, 3000); if (first) found.push(first);
    const second = first ? await scanFor(/mm opening/i, 3000, [first.text]) : null; if (second) found.push(second);
    run.checks.push({ id: "two-openings-found", pass: found.length === 2, found: found.map(f => ({ text: f.text, clicks: f.clicks })) });
    assert.equal(found.length, 2, "two different openings can be found by scanning with walls and roof hidden: " + JSON.stringify(found));
    const [A, B] = found;

    // 2. Does a click at (x, y) select opening A? Reset to B first, so a miss leaves B selected.
    const selects = async (x, y) => { const reset = await clickAt(B.x, B.y); if (reset !== B.text) return null; return (await clickAt(x, y)) === A.text; };
    // The column through A: first refine its centre (mean of the hits in a small neighbourhood), then measure the band of rows that select A.
    const hitsNear = [];
    for (let dy = -12; dy <= 12; dy += 3) for (let dx = -12; dx <= 12; dx += 3) { if (await selects(A.x + dx, A.y + dy)) hitsNear.push([A.x + dx, A.y + dy]); }
    assert.ok(hitsNear.length > 0, "the neighbourhood of the found pixel selects the opening");
    const cx = Math.round(hitsNear.reduce((s, p) => s + p[0], 0) / hitsNear.length), cy = Math.round(hitsNear.reduce((s, p) => s + p[1], 0) / hitsNear.length);
    const rows = [];
    for (let dy = -30; dy <= 30; dy++) if (await selects(cx, cy + dy)) rows.push(dy);
    const band = rows.length ? rows[rows.length - 1] - rows[0] + 1 : 0;
    const bytes = await page.screenshot({ path: join(dir, "01-openings-only.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-openings-only.png`, label: "Walls and roof hidden: only the three openings are drawn", bytes: bytes.length, sha256: sha(bytes) });
    run.checks.push({ id: "band-of-rows-that-select-an-opening", pass: band >= MIN_BAND, band, minBand: MIN_BAND, column: cx, centreRow: cy, firstRow: rows[0], lastRow: rows[rows.length - 1] });
    assert.ok(band >= MIN_BAND, `the band of rows through an opening that selects it is at least ${MIN_BAND} px tall (measured ${band}, rows ${rows[0]} to ${rows[rows.length - 1]})`);

    // 3. A click that clearly hits is unchanged: the centre of the band still selects the same opening.
    const centreOk = await selects(cx, cy);
    run.checks.push({ id: "a-direct-hit-still-selects-it", pass: centreOk === true });
    assert.equal(centreOk, true);
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Pick assist ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
