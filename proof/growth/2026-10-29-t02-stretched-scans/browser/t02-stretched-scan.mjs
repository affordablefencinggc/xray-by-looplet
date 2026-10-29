// T-02: a scanned sheet stretched down the page is measured with one scale across and one down.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, a fresh browser context each (no profile folder is left behind).
// The synthetic PDF (fixture/Synthetic-T02-Stretched-Scan.pdf) draws a 5.00 m x 5.00 m room 200 pt across but 206 pt down, with
// a 5.00 m dimension each way. Under test, with real pointer events on the sheet and real clicks and typing:
//   - the person picks the dimension across (5 m), then "Pick a second reference" and the dimension down (5 m);
//   - the two conflict (3%); the panel offers "Lock with separate scales across and down" and names both scales; the person
//     chooses it; the locked panel shows both scales and says which tools take one scale and are not given this sheet;
//   - a run along the room's diagonal reads 7.07 m (one scale would read 7.18 m or 6.97 m), and the room traced as an area
//     reads 25.00 m2 with a 20.00 m boundary (one scale: 25.75 or 24.27 m2);
//   - two takeoff items carry 7.07 m and 25.00 m2; after a reload the scales and the figures are unchanged.
//   node t02-stretched-scan.mjs <base url> [--expect-red] [--tag=name]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { DIAGONAL, DIM_ACROSS, DIM_DOWN, OUTER, PAGE, ROOM_M, expected } from "../fixture/geometry.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8137/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const runsDir = red ? `runs-red${tag ? "-" + tag : ""}` : "runs";
const resultPath = join(browserDir, red ? `t02-red${tag ? "-" + tag : ""}.json` : "t02.json");
const pdf = readFileSync(join(packageDir, "fixture", "Synthetic-T02-Stretched-Scan.pdf"));
const sha = (v) => createHash("sha256").update(v).digest("hex");
const pdfSha = sha(pdf);
const EXPECT = expected();
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const TOL = 0.002; // a tapped point can land a pixel off; 0.2%, far tighter than the 1.5% and 3% that one scale would be off
const within = (a, b) => Math.abs(a - b) <= Math.max(0.005, Math.abs(b) * TOL);
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const clean = (t) => String(t ?? "").replace(/\s+/g, " ").trim();
const evidence = {
  schema: "xray.t02.stretched-scan/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { name: "Synthetic-T02-Stretched-Scan.pdf", bytes: pdf.length, sha256: pdfSha, expected: EXPECT },
  input: "Playwright page.mouse (CDP Input.dispatchMouseEvent) for every point on the sheet; locator clicks and typing for controls",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(browser, spec) {
  const runDir = join(packageDir, runsDir, spec.name); mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage(); page.setDefaultTimeout(30_000);
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail = {}, pass = true) => { run.checks.push({ id, pass, ...detail }); if (!pass) throw Error(`${spec.name}: ${id}: ${JSON.stringify(detail)}`); };
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate((e) => e.scrollIntoView({ block: "start" })); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsDir}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const studio = () => page.evaluate(async () => {
    const s = (await import("/src/studio/store.ts")).useStudio.getState();
    const area = (s.job.annotations ?? []).find((a) => a.kind === "area");
    return { calibration: { locked: s.currentCalibration.locked, axisScales: s.currentCalibration.axisScales ?? null, candidates: s.currentCalibration.candidates.map((c) => c.id), conflict: s.currentCalibration.conflict },
      runs: s.job.runs.map((r) => ({ id: r.id, label: r.label, lengthM: r.lengthM })), area: area ? { id: area.id, label: area.label } : null, calibrationError: s.calibrationError, traceError: s.traceError };
  });
  const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
  const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
  const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
  const tapAll = async (pts) => { await focusSheet(); for (const pt of pts) await tap(pt); };
  const finish = async () => { await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(450); };
  const panel = page.locator("section.calibration-panel");
  const editor = page.locator("section.source-area-editor");

  await page.goto(baseUrl); await settle();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-T02-Stretched-Scan.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async (expected) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 60_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();

  // 1. The first reference: the dimension across, 5 m.
  await page.getByPlaceholder("e.g. 5.4").fill(String(ROOM_M));
  await panel.getByRole("button", { name: "Pick two points", exact: true }).click();
  await tapAll(DIM_ACROSS);
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.candidates.length === 1);
  let st = await studio();
  check("first-reference", { candidates: st.calibration.candidates }, JSON.stringify(st.calibration.candidates) === JSON.stringify(["manual-sheet-0"]) && st.calibration.conflict === null);
  await shot("01-first-reference.png", "The dimension across picked as the first reference (5 m over 200 pt); the panel offers Pick a second reference", panel);

  // 2. The second reference: the dimension down, 5 m. The two conflict, and the panel offers separate scales.
  await page.getByPlaceholder("e.g. 5.4").fill(String(ROOM_M));
  await panel.getByRole("button", { name: "Pick a second reference", exact: true }).click();
  await tapAll(DIM_DOWN);
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.candidates.length === 2);
  st = await studio();
  const offer = clean(await panel.locator(".calibration-axes-offer").innerText());
  check("second-reference-conflicts-and-offers-separate-scales", { candidates: st.calibration.candidates, conflict: st.calibration.conflict, offer },
    JSON.stringify(st.calibration.conflict?.candidateIds) === JSON.stringify(["manual-sheet-0", "manual-sheet-0-second"])
    && /^If this is a scanned sheet stretched across or down, the two references give separate scales: across 1 unit = 0\.025 m, down 1 unit = 0\.024272 m \(3% apart\)\.$/.test(offer));
  const lockScale = panel.getByRole("button", { name: "Lock scale", exact: true });
  check("one-scale-not-lockable-while-they-conflict", { lockScaleDisabled: await lockScale.isDisabled() }, await lockScale.isDisabled());
  await shot("02-conflict-offer.png", "The second reference (5 m over 206 pt) conflicts by 3%; the panel names both scales and offers Lock with separate scales across and down", panel.locator(".calibration-conflict", { has: page.locator(".calibration-axes-offer") }));

  // 3. The person chooses separate scales.
  await panel.getByRole("button", { name: "Lock with separate scales across and down", exact: true }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
  st = await studio();
  const lockedScales = clean(await panel.locator(".calibration-locked-scale").innerText());
  const note = clean(await panel.locator("[data-stretched-sheet-note]").innerText());
  check("locked-with-both-scales", { axisScales: st.calibration.axisScales, lockedScales, note },
    within(st.calibration.axisScales?.x ?? 0, 0.025) && within(st.calibration.axisScales?.y ?? 0, ROOM_M / 206)
    && lockedScales === "Locked scales across 1 unit = 0.025 m, down 1 unit = 0.024272 m"
    && note === "Takeoff lengths, areas and perimeters on this sheet use both scales. The automatic plan trace and the fencing bill of materials take one scale, so they are not given this sheet. A circle or arc drawn here has no single diameter or radius.");
  await shot("03-locked-separate-scales.png", "Locked with separate scales: across 1 unit = 0.025 m, down 1 unit = 0.024272 m, and which tools take one scale", panel.locator(".calibration-footer"));

  // 4. A run along the room's diagonal.
  await page.getByRole("button", { name: /^Run/ }).first().click();
  await tapAll(DIAGONAL); await finish();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1);
  st = await studio();
  const runM = st.runs[0].lengthM;
  check("diagonal-run-uses-both-scales", { runM, expected: EXPECT.diagonalM, acrossOnly: EXPECT.acrossOnly.diagonalM, downOnly: EXPECT.downOnly.diagonalM },
    within(runM, EXPECT.diagonalM) && !within(runM, EXPECT.acrossOnly.diagonalM) && !within(runM, EXPECT.downOnly.diagonalM));
  await shot("04-diagonal-run.png", "A run along the room's diagonal: 7.07 m (one scale would give 7.18 m or 6.97 m)", page.locator(".measure-document-preview"));

  // 5. The room traced as an area, classified as a room.
  await page.getByRole("button", { name: /^Area/ }).first().click();
  await tapAll(OUTER); await finish();
  await editor.waitFor();
  await editor.getByLabel("Source area", { exact: true }).selectOption({ index: 1 });
  await editor.getByLabel("Measurement family", { exact: true }).selectOption("room-area");
  await editor.getByRole("button", { name: "Apply area basis", exact: true }).click();
  await page.waitForFunction(() => document.querySelector("[data-testid=source-area-result]")?.getAttribute("data-family") === "room-area");
  const quantities = await page.evaluate(async () => {
    const { measureSourceArea, measureSourcePerimeter } = await import("/src/studio/sourceAreaMeasurement.ts");
    const s = (await import("/src/studio/store.ts")).useStudio.getState();
    const area = (s.job.annotations ?? []).find((a) => a.kind === "area");
    return { area: measureSourceArea(s.job, area, true), perimeter: measureSourcePerimeter(s.job, area, true) };
  });
  const shownArea = Number(clean(await editor.locator("[data-testid=source-area-result] dd").nth(1).innerText()).replace(/[^\d.]/g, ""));
  check("room-area-uses-both-scales", { areaM2: quantities.area.value, shownArea, formula: quantities.area.formula, perimeterM: quantities.perimeter.value, expected: { areaM2: EXPECT.areaM2, perimeterM: EXPECT.perimeterM }, acrossOnly: EXPECT.acrossOnly.areaM2, downOnly: EXPECT.downOnly.areaM2 },
    within(quantities.area.value, EXPECT.areaM2) && within(shownArea, EXPECT.areaM2) && within(quantities.perimeter.value, EXPECT.perimeterM)
    && !within(quantities.area.value, EXPECT.acrossOnly.areaM2) && !within(quantities.area.value, EXPECT.downOnly.areaM2) && /across x .* down/.test(quantities.area.formula));
  await shot("05-room-area.png", "The room traced and classified: 25.00 m2 with a 20.00 m boundary (one scale would give 25.75 or 24.27 m2)", editor);

  // 6. Two takeoff items carry the figures.
  const section = page.locator('section[aria-label="Takeoff items"]');
  for (const [name, kind] of [["Diagonal brace", "length"], ["Floor", "area"]]) {
    await section.getByPlaceholder("e.g. Boundary fence").fill(name);
    await section.locator('select:has(option[value="area"])').first().selectOption(kind);
    await section.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
  }
  await section.locator(`select[aria-label="Item for ${st.runs[0].label}"]`).selectOption({ label: "Diagonal brace" }); await page.waitForTimeout(300);
  await section.locator('select[aria-label^="Item for Area"]').first().selectOption({ label: "Floor" }); await page.waitForTimeout(300);
  const itemTotals = () => section.locator("table.takeoff-items-table").first().evaluate((table) => Object.fromEntries([...table.querySelectorAll("tbody tr")].map((tr) => [tr.querySelector("input.takeoff-item-name")?.value, tr.querySelector("td.takeoff-number strong")?.textContent?.trim()])));
  const totals = await itemTotals();
  check("item-totals", { totals }, totals["Diagonal brace"] === EXPECT.diagonalM.toFixed(2) && totals.Floor === EXPECT.areaM2.toFixed(2));
  await shot("06-item-totals.png", "Takeoff items: Diagonal brace 7.07 m, Floor 25.00 m2", section.locator("table.takeoff-items-table").first());

  // 7. After a reload, the scales and the figures are unchanged.
  await page.reload(); await settle();
  await page.waitForFunction(async (expected) => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === expected, pdfSha, { timeout: 60_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  st = await studio();
  const afterTotals = await itemTotals();
  check("kept-after-reload", { axisScales: st.calibration.axisScales, runM: st.runs[0]?.lengthM, afterTotals },
    st.calibration.locked && within(st.calibration.axisScales?.y ?? 0, ROOM_M / 206) && within(st.runs[0]?.lengthM ?? 0, EXPECT.diagonalM)
    && JSON.stringify(afterTotals) === JSON.stringify(totals) && clean(await panel.locator(".calibration-locked-scale").innerText()) === lockedScales);
  await shot("07-after-reload.png", "After a reload: still locked with both scales; the run and the items unchanged", panel.locator(".calibration-footer"));
  await context.close();
}

let failure = null;
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of RUNS) {
    try { await runOne(browser, spec); } catch (error) { failure ??= error; evidence.runs.at(-1).failure = clean(error instanceof Error ? error.message : error); }
  }
  if (!failure && evidence.browserErrors.length) failure = Error(`browser errors: ${evidence.browserErrors.slice(0, 3).join(" | ")}`);
} finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : "PASS";
if (failure) evidence.failure = clean(failure instanceof Error ? failure.message : failure).slice(0, 1200);
writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
if (red) { console.log(failure ? `T-02 red run failed as expected: ${evidence.failure}` : "T-02 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`T-02 PASS: ${evidence.runs.map((r) => `${r.name} ${r.checks.length} checks`).join("; ")}, ${evidence.runs.reduce((a, r) => a + r.screenshots.length, 0)} captures`);
