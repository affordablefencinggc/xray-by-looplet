// A plan set whose roof pitch is on another sheet (an elevations or notes sheet): the tracer builds the roof on the plan sheet and cites the notes sheet beside it.
// The server's result check used to demand that every reference of every object be on the selected plan sheet, so the whole 3D model was refused ("Python trace result does not
// match the active document and selected sheet") and the person saw no model at all. Daniel's own plan failed this way.
// Synthetic two-sheet fixture, desktop 1280x800 and tablet 834x1112, real clicks. Run against a build WITHOUT the change (--expect-red).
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
const outName = (red ? "roof-note-sheet-red" : "roof-note-sheet") + ".json";
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const pdf = readFileSync(join(packageDir, "fixture", "Synthetic-Plan-With-Roof-Note-Sheet.pdf"));
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.trace.roof-note-sheet/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/lib/planTrace.server.ts"]) ?? "" }, runs: [], screenshots: [] };

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(90_000);
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    let apiStatus = null; page.on("response", r => { if (r.url().includes("/api/plan-trace")) apiStatus = r.status(); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
    const [c] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await c.setFiles({ name: "Synthetic-Plan-With-Roof-Note-Sheet.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForTimeout(3500);
    await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
    await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
    await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const state = await page.evaluate(() => {
      const s = document.querySelector("section.live-wireframe");
      return { status: s?.getAttribute("data-live-status"), canvas: !!s?.querySelector("canvas"), text: [...document.querySelectorAll("section.live-wireframe .live-wireframe-status, section.live-wireframe .live-wireframe-notice")].map(e => e.textContent.replace(/\s+/g, " ").trim().slice(0, 160)),
        parts: (document.querySelector('section[aria-label^="Automatic plan trace"] header')?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 120) };
    });
    const mismatch = state.text.some(t => /does not match the active document/.test(t));
    const bytes = await page.screenshot({ path: join(dir, "01-visualise.png") });
    evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/01-visualise.png`, label: "Visualise after opening a plan whose roof pitch is on sheet 2", bytes: bytes.length, sha256: sha(bytes) });
    run.checks.push({ id: "the-model-is-built-not-refused", pass: state.canvas && !mismatch && apiStatus === 200, apiStatus, mismatch, ...state });
    assert.equal(apiStatus, 200, "the plan trace answered 200, not 422: " + JSON.stringify({ apiStatus, text: state.text }));
    assert.ok(!mismatch, "the model is not refused as a mismatched document: " + JSON.stringify(state.text));
    assert.ok(state.canvas, "the 3D canvas is drawn: " + JSON.stringify(state));
    assert.match(state.parts, /roof 1/i, "the roof is part of the model: " + state.parts);

    // The roof says where its pitch came from.
    const search = page.getByPlaceholder("Type a type, id, or layer");
    await search.scrollIntoViewIfNeeded(); await search.fill("roof"); await page.waitForTimeout(500);
    const roofButton = page.locator('[aria-label="Matching source components"] button').first();
    const roofText = (await roofButton.innerText()).replace(/\s+/g, " ");
    await roofButton.click(); await page.waitForTimeout(600);
    const note = await page.evaluate(() => document.body.textContent.replace(/\s+/g, " ").match(/15\.0[^.]{0,80}source sheet \d/i)?.[0] ?? null);
    run.checks.push({ id: "roof-names-its-pitch-and-the-sheet-it-was-read-from", pass: /15\.0/.test(roofText) && !!note, roofText, note });
    assert.match(roofText, /15\.0/, "the roof label carries the pitch read from the notes sheet: " + roofText);
    assert.ok(note, "the roof's assumption says the pitch was read from a source sheet");
    assert.deepEqual(errors, [], "no page errors");
    await context.close();
  }
} finally {
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n");
  await browser.close();
}
console.log(`Roof note sheet ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
