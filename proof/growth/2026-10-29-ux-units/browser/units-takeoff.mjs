// U-11 delivery 1 browser journey: a unit choice, metric by default, imperial as an option (w-services, 2026-10-29).
// Headless installed Chrome, a fresh on-disk profile per viewport, desktop 1280x800 and tablet 834x1112. Real file
// chooser, real mouse picks on the drawing, real clicks and typing.
// Fixture reused unchanged: proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf
// (page 1 has a labelled 400 pt line = 4.00 m).
// 1. Calibrate page 1 on the 4 m line (metric, as before) and measure it as Run 01. Add the takeoff item "Boundary
//    fence" with a 10% allowance and assign the run. Everything reads metres (4.00 m, 4.40 m).
// 2. Settings > Measurement > Units: choose Imperial. Takeoff now reads 13' 1 1/2" for the run (run list, Trace
//    details, measurements table, item total) and 14' 5 1/4" with the allowance. The stored run is still 4 m.
// 3. Type a pack size of 20' for the item. It is stored as 6.096 m, and the purchase line reads in feet and inches.
// 4. Reload: imperial is kept on this device. The summary CSV downloads with metric values and unit-named headers.
// 5. Back to Metric: 4.00 m again.
// Hand-checked: 4 m = 157.480 in = 13 ft 1.480 in -> nearest 1/16 = 13' 1 1/2". 4.4 m = 173.228 in = 14 ft 5.228 in
// -> x16 = 83.6 -> 84/16 = 5 1/4 -> 14' 5 1/4". 20 ft = 6.096 m. One pack of 6.096 m covers 4.4 m: buy 1 x 20' 0" =
// 20' 0" (6.096 - 4.4 = 1.696 m = 66.772 in = 5 ft 6.772 in -> x16 = 108.4 -> 108/16 = 6 3/4 -> 5' 6 3/4" left over).
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8131/";
const expectRed = process.argv.includes("--expect-red");
const runsName = expectRed ? "runs-red" : "runs";
const fixtureRel = "proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf";
const pdf = readFileSync(join(repoRoot, fixtureRel)), sha = (v) => createHash("sha256").update(v).digest("hex"), pdfSha = sha(pdf);
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const ENDS = [{ fx: 100 / 600, fy: 400 / 800 }, { fx: 500 / 600, fy: 400 / 800 }];
const RUN_FT = `13' 1 1/2"`, ORDER_FT = `14' 5 1/4"`;
const evidence = {
  schema: "xray.ux.units-takeoff/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixtureRel, bytes: pdf.length, sha256: pdfSha },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "real file chooser, Playwright locator clicks, page.mouse picks on the drawing canvas, keyboard typing; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;
const SHOW = `(el) => { for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
  if (getComputedStyle(p).overflowY === "visible" || p.scrollHeight <= p.clientHeight) continue;
  const box = p.getBoundingClientRect(), at = el.getBoundingClientRect(); p.scrollTop += at.top - box.top - (box.height - Math.min(at.height, box.height)) / 2; } }`;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-units-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const shot = async (file, label) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const bring = (locator) => locator.evaluate((el, show) => (0, eval)(show)(el), SHOW);
  const pagePoint = async (f) => {
    const img = page.locator(".measure-document-preview img.document-source-page").first();
    await bring(img); await page.waitForTimeout(300);
    const r = await img.boundingBox();
    return { x: r.x + r.width * f.fx, y: r.y + r.height * f.fy };
  };
  const tap = async (p) => { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(350); };
  const button = (name) => page.getByRole("button", { name, exact: true }).first();
  const store = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState();
    return { runs: s.job.runs.map((r) => ({ label: r.label, lengthM: r.lengthM ?? null })), items: (s.job.takeoffItems ?? []).map((t) => ({ name: t.name, packSize: t.packSize ?? null })) }; });
  const text = (locator) => locator.innerText().then((t) => t.replace(/\s+/g, " ").trim());
  const runRow = page.locator("li", { hasText: "Run 01 · sheet 1" }).first();
  const itemRow = page.locator("table.takeoff-items-table tr", { has: page.locator('input[aria-label="Name of Boundary fence"]') }).first();
  const measurementRow = page.locator('section[aria-label="Measurements on this drawing"] tr', { hasText: "Run 01" }).first();
  const trace = page.locator("dl", { hasText: "Net run" }).first();
  const openSettingsUnits = async () => {
    await button("Settings").click();
    const aside = page.locator("aside.workspace-settings");
    await aside.getByRole("button", { name: "Measurement", exact: true }).click();
    return aside.locator("fieldset.unit-choice");
  };

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button("Open drawing").click()]);
  await chooser.setFiles({ name: "synthetic-two-sheet.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async (w) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === w && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }).click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30_000 });

  // 1. Metric, as before.
  await page.getByLabel("Known distance", { exact: true }).fill("4");
  await button("Pick two points").click();
  for (const f of ENDS) await tap(await pagePoint(f));
  await button("Lock scale").click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
  await page.getByRole("button", { name: /^Run/ }).first().click();
  for (const f of ENDS) await tap(await pagePoint(f));
  await button("Finish trace").click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1);
  const form = page.locator('form[aria-label="Add a takeoff item"]');
  await form.getByLabel("Item name").fill("Boundary fence");
  await form.getByLabel("Waste %").fill("10");
  await form.getByRole("button", { name: "Add item", exact: true }).click();
  await measurementRow.locator("select").first().selectOption({ label: "Boundary fence" });
  await page.waitForTimeout(800);
  const metric = { run: await text(runRow), item: await text(itemRow), measurement: await text(measurementRow), trace: await text(trace) };
  await bring(itemRow); await page.waitForTimeout(300);
  await shot("01-metric.png", "Metric (default): Run 01 and Boundary fence in metres");
  assert.match(metric.run, /4\.00 m/); assert.match(metric.item, /4\.00 m/); assert.match(metric.item, /4\.40 m/); assert.match(metric.trace, /4\.00 m/);
  check("metric-default", metric);

  // 2. Choose Imperial in Settings.
  const units = await openSettingsUnits();
  await bring(units); await page.waitForTimeout(300);
  await shot("02-settings-units.png", "Settings > Measurement > Units: Metric chosen by default");
  assert.equal(await units.getByRole("radio", { name: /^Metric/ }).isChecked(), true);
  await units.getByRole("radio", { name: /^Imperial/ }).click();
  await page.waitForTimeout(500);
  await shot("03-settings-imperial.png", "Imperial chosen");
  await page.locator("aside.workspace-settings").getByRole("button", { name: /Close/ }).first().click().catch(async () => { await page.keyboard.press("Escape"); });
  await page.waitForTimeout(800);
  const imperial = { run: await text(runRow), item: await text(itemRow), measurement: await text(measurementRow), trace: await text(trace) };
  await bring(itemRow); await page.waitForTimeout(300);
  await shot("04-imperial-takeoff.png", "Imperial: the run and the item in feet and inches");
  run.imperial = imperial;
  assert.ok(imperial.run.includes(RUN_FT), `run list: ${imperial.run}`);
  assert.ok(imperial.trace.includes(RUN_FT), `trace: ${imperial.trace}`);
  assert.ok(imperial.measurement.includes(RUN_FT), `measurement: ${imperial.measurement}`);
  assert.ok(imperial.item.includes(RUN_FT) && imperial.item.includes(ORDER_FT), `item: ${imperial.item}`);
  assert.match(imperial.item, /Length \(ft-in\)/);
  const stored = await store();
  assert.equal(stored.runs[0].lengthM === null ? 4 : Math.round(stored.runs[0].lengthM * 1000) / 1000, 4, "the run is still stored in metres");
  check("imperial-display", { ...imperial, stored });

  // 3. Type a pack size in feet.
  const pack = itemRow.getByLabel("Stock length or pack size for Boundary fence");
  await pack.click();
  await page.keyboard.type("20'");
  await page.keyboard.press("Tab");
  await page.waitForFunction(async () => ((await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems ?? []).some((t) => t.packSize));
  await page.waitForTimeout(500);
  const afterPack = await store();
  const packLine = await text(itemRow.locator(".takeoff-purchase"));
  await bring(itemRow); await page.waitForTimeout(300);
  await shot("05-pack-in-feet.png", "Pack size typed as 20' and stored in metres");
  assert.ok(Math.abs(afterPack.items[0].packSize - 6.096) < 1e-9, `stored pack ${afterPack.items[0].packSize}`);
  assert.equal(packLine, `Buy 1 x 20' 0" = 20' 0" (5' 6 3/4" left over)`);
  check("pack-typed-in-feet", { stored: afterPack.items[0], packLine });

  // 4. Reload: kept on this device. Export stays metric.
  await page.reload();
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  await page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }).click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(1000);
  const reloaded = await text(itemRow);
  assert.ok(reloaded.includes(RUN_FT), `after reload: ${reloaded}`);
  const [download] = await Promise.all([page.waitForEvent("download"), button("Download summary CSV").click()]);
  const csvPath = join(runDir, "takeoff-summary.csv");
  await download.saveAs(csvPath);
  const csv = readFileSync(csvPath, "utf8").replace(/^﻿/, "").trim().split(/\r\n/);
  const footer = await text(page.locator('section[aria-label="Takeoff items"] footer .takeoff-muted').last());
  await bring(page.getByRole("button", { name: "Download summary CSV" })); await page.waitForTimeout(300);
  await shot("06-after-reload-export.png", "After reload: still imperial; the download stays metric");
  assert.match(csv[0], /"Quantity \(m or m2 or ea per Unit\)"/);
  const all = csv.find((line) => line.includes('"all"'));
  const cells = all.split(",").map((c) => c.replaceAll('"', ""));
  const head = csv[0].split(",").map((c) => c.replaceAll('"', ""));
  const cell = (name) => Number(cells[head.indexOf(name)]);
  assert.ok(Math.abs(cell("Quantity (m or m2 or ea per Unit)") - 4) < 0.01 && Math.abs(cell("OrderQuantity (m or m2 or ea per Unit)") - 4.4) < 0.01 && cells[head.indexOf("Unit")] === "m", `item total row: ${all}`);
  assert.ok(Math.abs(cell("PackSize (m or m2 or ea per Unit)") - 6.096) < 1e-9, `pack in the CSV: ${all}`);
  assert.match(footer, /^Downloads stay metric whatever the screen shows/);
  check("kept-and-export-metric", { reloaded, header: csv[0], totalRow: all, footer });

  // 5. Back to metric.
  const units2 = await openSettingsUnits();
  await units2.getByRole("radio", { name: /^Metric/ }).click();
  await page.locator("aside.workspace-settings").getByRole("button", { name: /Close/ }).first().click().catch(async () => { await page.keyboard.press("Escape"); });
  await page.waitForTimeout(800);
  const back = await text(itemRow);
  await bring(itemRow); await page.waitForTimeout(300);
  await shot("07-back-to-metric.png", "Back to metric: 4.00 m");
  assert.match(back, /4\.00 m/);
  check("back-to-metric", { back });
  await context.close();
}

for (const spec of RUNS) {
  try { await runOne(spec); }
  catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    await currentContext?.close().catch(() => {});
  }
}
evidence.finishedAt = new Date().toISOString();
evidence.result = expectRed ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, expectRed ? "units-takeoff-red.json" : "units-takeoff.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.map((c) => c.id) })), browserErrors: evidence.browserErrors }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
